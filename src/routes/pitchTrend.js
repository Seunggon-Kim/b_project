// 투수의 시즌별 구종 추이입니다(2026-10-05).
//
// 선수 분석 화면의 "시즌별 구종" 선 그래프 카드가 부릅니다. 지표·타자 손·
// 카운트를 화면에서 고르므로, 한 투수의 2016~올해 공을 (시즌, 구종, 타자 손,
// 카운트)로 묶은 합계를 한 번에 주고 화면이 나눕니다. 평균은 화면이 합쳐서
// 나누므로 합과 개수로 줍니다.
//
//     GET /players/65933/pitch_trend
//     → { player_id, rows: [ { season, pitch_type, bat_side, cnt, n, pa, ab, h, ... } ],
//         values: [ { season, pitch_type, n_l, rv_l, n_r, rv_r } ] }
//
// 공 기준은 구사율(/players/:id/usage)과 같습니다. 정규시즌, 구종이 있는 공,
// px 가 없어도 셉니다. values 는 /players/:id/pitch_values 와 같은 값을 모든
// 시즌에 걸쳐 줍니다(카운트별 값은 없음). 집계는 MySQL 이 합니다(CPU 10ms).
//
// ?by=count 는 볼카운트 12가지(bc)로도 나눕니다. ?by=month·?by=game 은 거기에
// 월·경기까지 나누고, 행이 수천 개라 키 목록과 값 배열로 줍니다(2026-10-11).
//
//     GET /players/65933/pitch_trend?by=game
//     → { player_id, cols: ['season', 'game_date', 'game_id', 'pitch_type', ..., 'bc'],
//         rows: [ [2026, 20261009, '20261009HTNC02026', '포크', ...], ... ] }
//
// 구종 가치는 (시즌, 구종, 타자 손) 합계 표만 있어 월·경기 응답에는 values·zones 가 없습니다.
import { json, dbError } from '../lib/respond.js';
import { regularSeasonSql } from '../lib/gametype.js';
import { pbpLastSeason, seasonDateRange } from '../lib/pbpseasons.js';
import { robustPlayerLookup } from './players.js';
import { movementCacheControl } from './movementAvg.js';

export const PITCH_TREND_FIRST_SEASON = 2016;

const list = (xs) => xs.map((x) => `'${x}'`).join(', ');

// 타석 결과 분류입니다. 운영 2016~ 정규시즌에 나오는 값 25가지(2026-10-05
// 확인)를 모두 덮습니다. 띄어쓰기만 다른 표기도 함께 둡니다.
const B1 = ['안타', '내야안타', '번트 안타'];
const BB = ['볼넷', '고의4구', '자동 고의4구', '고의 4구', '자동 고의 4구'];
const SO = ['삼진', '낫아웃 출루', '낫아웃 다른 주자 수비'];
const HBP = ['몸에 맞는 볼', '몸에 맞는 공'];
// wOBA 분모의 SF 입니다. KBO 공식 기록 sacrifice_fly 합과 맞습니다(2019 505 = 501 + 실책 4).
const SF = ['희생플라이', '희생플라이 실책'];
const SAC = ['희생번트', '희생번트 실책', '희생번트 야수선택', '희생플라이', '희생플라이 실책'];
const CI = ['타격방해'];
const HIT = [...B1, '2루타', '3루타', '홈런'];

const PA = "pbp.pa_result IS NOT NULL AND pbp.pa_result <> ''";
const inPa = (xs) => `pbp.pa_result IN (${list(xs)})`;
const count = (cond) => `SUM(CASE WHEN ${cond} THEN 1 ELSE 0 END)`;

// 타자 손은 arsenal 과 같은 규칙입니다(src/routes/players.js ARSENAL_EXPR).
const BAT_SIDE = "CASE pbp.stands WHEN '좌' THEN 'L' WHEN '우' THEN 'R' "
  + "WHEN '양' THEN (CASE pbp.throws WHEN '우' THEN 'L' WHEN '좌' THEN 'R' END) END";
// 타자 화면(?role=batter)은 같은 칸(bat_side)에 상대 투수의 손을 넣습니다(2026-12-20).
const PIT_SIDE = "CASE pbp.throws WHEN '좌' THEN 'L' WHEN '우' THEN 'R' END";

// 던지기 전 카운트. 원천에 드물게 있는 볼 4·스트라이크 3 은 3·2 로 봅니다.
const B = 'LEAST(pbp.balls, 3)';
const S = 'LEAST(pbp.strikes, 2)';
const CNT = 'CASE WHEN pbp.balls IS NULL OR pbp.strikes IS NULL THEN NULL '
  + `WHEN ${B} = 3 AND ${S} = 2 THEN 'full' `
  + `WHEN ${S} > ${B} THEN 'ahead' `
  + `WHEN ${B} > ${S} THEN 'behind' `
  + "ELSE 'even' END";
// 타자 화면은 유리·불리를 타자 기준으로 뒤집습니다(볼이 많으면 타자 유리, 2026-12-20).
const CNT_BATTER = CNT.replace("THEN 'ahead'", "THEN 'tmp'").replace("THEN 'behind'", "THEN 'ahead'")
  .replace("THEN 'tmp'", "THEN 'behind'");

// 던지기 전 볼카운트 12가지('0-0' ~ '3-2'). cnt 와 같은 자르기를 씁니다(2026-10-05).
const BC = 'CASE WHEN pbp.balls IS NULL OR pbp.strikes IS NULL THEN NULL '
  + `ELSE CONCAT(${B}, '-', ${S}) END`;

const PFX = 'pbp.pfx_x IS NOT NULL AND pbp.pfx_z IS NOT NULL';
const LOC = 'pbp.px IS NOT NULL AND pbp.pz IS NOT NULL';

// 선구(Plate Discipline) 개수입니다(2026-10-05). 화면이 비율을 계산합니다.
// 공 결과 분류(운영 2016~ 정규시즌 7가지 모두 덮음). 그 밖의 결과(고의 볼,
// 피치클락 위반, 빈 값)는 어느 개수에도 넣지 않습니다. 번트 시도도 스윙입니다(Savant).
const SWING = ['타격', '파울', '헛스윙', '번트파울', '번트헛스윙'];
const WHIFF = ['헛스윙', '번트헛스윙'];
const CONTACT = ['타격', '파울', '번트파울'];
const LOOK = ['스트라이크'];
const BALL = ['볼'];
const res = (xs) => `pbp.pitch_result IN (${list(xs)})`;
const PD = res([...SWING, ...LOOK, ...BALL]);
const SW = res(SWING);
const CT = res(CONTACT);

// 존은 투구 분포 화면(arsenal gameZone·attackZone)과 같은 규칙입니다. 폭은
// 홈플레이트 17인치 + 공 반지름 = 20인치(10/12 ft). 높이는 그 공의 sz_top·sz_bot
// (둘 다 있고 top > bot), 아니면 3.5·1.5 ft. 실수 나눗셈은 e0 로 DOUBLE 로 둡니다
// (MySQL div_precision_increment=4 로 DECIMAL 이 잘리지 않게).
const SZ_OK = 'pbp.sz_top IS NOT NULL AND pbp.sz_bot IS NOT NULL AND pbp.sz_top > pbp.sz_bot';
const TOP = `(CASE WHEN ${SZ_OK} THEN pbp.sz_top ELSE 3.5e0 END)`;
const BOT = `(CASE WHEN ${SZ_OK} THEN pbp.sz_bot ELSE 1.5e0 END)`;
const HALF_W = '(10e0 / 12e0)';
const IN_ZONE = `${LOC} AND ABS(pbp.px) <= 10e0 / 12e0 AND pbp.pz >= ${BOT} AND pbp.pz <= ${TOP}`;
const OUT_ZONE = `${LOC} AND NOT (ABS(pbp.px) <= 10e0 / 12e0 AND pbp.pz >= ${BOT} AND pbp.pz <= ${TOP})`;
// 엣지(Savant Edge%, Tango Shadow): 존 가장자리에서 안쪽·바깥쪽 1/3 띠.
const EDGE_R = `GREATEST(ABS(pbp.px) / ${HALF_W}, ABS(pbp.pz - (${TOP} + ${BOT}) / 2e0) / ((${TOP} - ${BOT}) / 2e0))`;
const EDGE = `${LOC} AND ${EDGE_R} >= 0.67e0 AND ${EDGE_R} < 1.33e0`;
const FIRST = 'pbp.balls = 0 AND pbp.strikes = 0';
// Meatball(Gameday Zone 5): 존을 가로·세로 셋으로 나눈 한가운데 칸(arsenal gameZone 과 같음).
const MEATBALL = `${LOC} AND ABS(pbp.px) <= 10e0 / 12e0 / 3e0 `
  + `AND pbp.pz >= ${BOT} + (${TOP} - ${BOT}) / 3e0 AND pbp.pz <= ${TOP} - (${TOP} - ${BOT}) / 3e0`;
// 존별 성적(zoneStats.js)이 같은 분류·존 규칙을 쓰도록 내보냅니다(2026-12-30).
export const ZONE_PARTS = {
  B1, BB, SO, HBP, SF, HIT, PA, PD, SW, WH: res(WHIFF), LOC, IN_ZONE, TOP, BOT, HALF_W, BAT_SIDE, PIT_SIDE, count, inPa,
  AB: `${PA} AND pbp.pa_result NOT IN (${list([...BB, ...HBP, ...SAC, ...CI])})`,
  BBE: `${PA} AND pbp.pa_result NOT IN (${list([...SO, ...BB, ...HBP, ...CI])})`,
};

// VAA(수직 진입각)는 play_by_play.vaa(MySQL 생성 칸, migration/mysql/pbp_vaa.sql)입니다.
// 해석 근거(야구공작소 2025-02-24, 포심·투심만 분석)가 있는 직구·투심만 셉니다(evan 2026-12-18).
// 원천 이름 싱커도 화면에서 투심과 합치므로 함께 셉니다.
const VAA_TYPES = ['직구', '투심', '싱커'];
const VAA_OK = `pbp.pitch_type IN (${list(VAA_TYPES)}) AND pbp.vaa IS NOT NULL`;
// 합은 MySQL 에서 소수 셋째 자리로 맞춥니다(응답을 줄이고 Worker 계산을 없앰).
const sumIf = (cond, col) => `ROUND(COALESCE(SUM(CASE WHEN ${cond} THEN ${col} END), 0), 3)`;

// 묶는 단위(?by)입니다. bc 는 볼카운트 12가지, period 는 시즌 뒤에 붙는 열(이름, 식)입니다.
// 월·경기 단위도 볼카운트로 나눕니다(화면이 by=count 와 같은 함수로 더함, 2026-10-11).
// 경기는 날짜가 아니라 경기 ID 로 나눕니다(더블헤더는 같은 날 두 경기).
const MODES = {
  season: { bc: false, period: [] },
  count: { bc: true, period: [] },
  month: { bc: true, period: [['month', 'CAST(MOD(FLOOR(pbp.game_date / 100), 100) AS SIGNED)']] },
  game: { bc: true, period: [['game_date', 'CAST(pbp.game_date AS SIGNED)'], ['game_id', 'pbp.gameID']] },
};

// 묶는 값은 (투수 ID, 첫 시즌 첫날, 올해 다음 해 첫날)입니다.
// role 은 'pitcher'(던진 공, 기본) 또는 'batter'(상대한 공, 2026-12-20)입니다.
const groupedSql = (mode, role = 'pitcher') => `
  SELECT CAST(FLOOR(pbp.game_date / 10000) AS SIGNED) AS season,${MODES[mode].period.map(([k, e]) => `
         ${e} AS ${k},`).join('')}
         pbp.pitch_type AS pitch_type,
         ${role === 'batter' ? PIT_SIDE : BAT_SIDE} AS bat_side,
         ${role === 'batter' ? CNT_BATTER : CNT} AS cnt,
         COUNT(*) AS n,
         ${count(PA)} AS pa,
         ${count(ZONE_PARTS.AB)} AS ab,
         ${count(inPa(HIT))} AS h,
         ${count(inPa(B1))} AS b1,
         ${count(inPa(['2루타']))} AS b2,
         ${count(inPa(['3루타']))} AS b3,
         ${count(inPa(['홈런']))} AS hr,
         ${count(ZONE_PARTS.BBE)} AS bbe,
         ${count(inPa(BB))} AS bb,
         ${count(inPa(SO))} AS so,
         ${sumIf('pbp.speed > 0', 'pbp.speed')} AS spd_sum,
         ${count('pbp.speed > 0')} AS spd_n,
         ${sumIf(PFX, 'pbp.pfx_x')} AS pfx_x_sum,
         ${sumIf(PFX, 'pbp.pfx_z')} AS pfx_z_sum,
         ${count(PFX)} AS pfx_n,
         ${sumIf(LOC, 'pbp.px')} AS px_sum,
         ${sumIf(LOC, 'pbp.pz')} AS pz_sum,
         ${count(LOC)} AS loc_n,
         ${count(PD)} AS pd_n,
         ${count(SW)} AS sw,
         ${count(res(WHIFF))} AS wh,
         ${count(CT)} AS ct,
         ${count(res(LOOK))} AS cs,
         ${count(`${PD} AND ${IN_ZONE}`)} AS z_n,
         ${count(`${PD} AND ${OUT_ZONE}`)} AS o_n,
         ${count(`${SW} AND ${IN_ZONE}`)} AS z_sw,
         ${count(`${SW} AND ${OUT_ZONE}`)} AS o_sw,
         ${count(`${CT} AND ${IN_ZONE}`)} AS z_ct,
         ${count(`${CT} AND ${OUT_ZONE}`)} AS o_ct,
         ${count(`${PD} AND ${EDGE}`)} AS edge_n,
         ${count(`${PD} AND ${FIRST}`)} AS fp_n,
         ${count(`${PD} AND ${FIRST} AND NOT ${res(BALL)}`)} AS fp_str,
         ${count(inPa(HBP))} AS hbp,
         ${count(inPa(SF))} AS sf,
         ${count(`${PD} AND ${MEATBALL}`)} AS mb_n,
         ${count(`${SW} AND ${MEATBALL}`)} AS mb_sw,
         ${sumIf(VAA_OK, 'pbp.vaa')} AS vaa_sum,
         ${count(VAA_OK)} AS vaa_n${MODES[mode].bc ? `,
         ${BC} AS bc` : ''}
  FROM play_by_play pbp
  WHERE pbp.${role === 'batter' ? 'batter_ID' : 'pitcher_ID'} = ? AND pbp.game_date >= ? AND pbp.game_date < ?
  AND ${regularSeasonSql('pbp')}
  AND pbp.pitch_type IS NOT NULL
  AND pbp.pitch_type NOT IN ('', '-', 'null')
  GROUP BY season, ${MODES[mode].period.map(([k]) => `${k}, `).join('')}pbp.pitch_type, bat_side, cnt${MODES[mode].bc ? ', bc' : ''}`;

/**
 * 응답 rows 의 키입니다. 질의 열과 JSON 배열도 이 순서입니다.
 * hbp·sf 는 wOBA 용입니다(2026-10-05). vaa_sum·vaa_n 은 직구·투심의 VAA 합과
 * 공 수입니다(2026-12-18, 다른 구종은 0). `?by=count` 이면 끝에 bc 가 붙습니다.
 */
export const TREND_KEYS = ['season', 'pitch_type', 'bat_side', 'cnt', 'n', 'pa', 'ab', 'h',
  'b1', 'b2', 'b3', 'hr', 'bbe', 'bb', 'so', 'spd_sum', 'spd_n', 'pfx_x_sum', 'pfx_z_sum',
  'pfx_n', 'px_sum', 'pz_sum', 'loc_n',
  'pd_n', 'sw', 'wh', 'ct', 'cs', 'z_n', 'o_n', 'z_sw', 'o_sw', 'z_ct', 'o_ct',
  'edge_n', 'fp_n', 'fp_str', 'hbp', 'sf', 'mb_n', 'mb_sw', 'vaa_sum', 'vaa_n'];

/** `?by=count` 의 키입니다. 기본 키 뒤에 bc('0-0' ~ '3-2')가 붙습니다. */
export const TREND_COUNT_KEYS = [...TREND_KEYS, 'bc'];

/** `?by=month` 의 키입니다. by=count 키의 season 뒤에 month(경기 날짜의 월, 정수)가 붙습니다. */
export const TREND_MONTH_KEYS = ['season', 'month', ...TREND_COUNT_KEYS.slice(1)];

/** `?by=game` 의 키입니다. season 뒤에 game_date(YYYYMMDD 정수)·game_id 가 붙습니다. */
export const TREND_GAME_KEYS = ['season', 'game_date', 'game_id', ...TREND_COUNT_KEYS.slice(1)];

const KEYS_OF = { season: TREND_KEYS, count: TREND_COUNT_KEYS, month: TREND_MONTH_KEYS, game: TREND_GAME_KEYS };

const orderOf = (mode) => `season, ${MODES[mode].period.map(([k]) => `${k}, `).join('')}`
  + `pitch_type, bat_side, cnt${MODES[mode].bc ? ', bc' : ''}`;

/** 보통 질의(묶은 글자를 못 풀 때 물러서는 길)입니다. */
const plainSql = (mode, role) => `${groupedSql(mode, role)}
  ORDER BY ${orderOf(mode)}
`;

// 묶은 결과 한 칸의 최대 길이입니다(by=count 로 공이 가장 많은 투수도 20만 바이트 안팎).
const TREND_JSON_MAX = 8 * 1024 * 1024;

/**
 * MySQL 이 묶은 행을 JSON 배열로 이어 글자 한 칸으로 줍니다. 행마다 칸을
 * 해석하면(약 300행 x 23칸) Worker CPU 를 많이 써서, arsenal 처럼 한 번의
 * JSON.parse 로 받습니다. GROUP_CONCAT 의 ORDER BY 는 순서가 보장됩니다.
 */
const jsonSql = (mode, role) => `
  SELECT /*+ SET_VAR(group_concat_max_len = ${TREND_JSON_MAX}) */
    COUNT(*) AS n,
    GROUP_CONCAT(JSON_ARRAY(${KEYS_OF[mode].map((k) => `g.${k}`).join(', ')})
                 ORDER BY ${orderOf(mode).split(', ').map((k) => `g.${k}`).join(', ')} SEPARATOR ',') AS j
  FROM (${groupedSql(mode, role)}) AS g
`;

/**
 * 월·경기 단위는 시즌마다 한 행(n, j)으로 받습니다. JSON_ARRAY 가 넣는 ', ' 는
 * MySQL 이 ',' 로 줄입니다(응답 약 20% 감소). Worker 에서 줄이면 1MB 글자에
 * 15~60ms 가 들었습니다(2026-10-11). 값 글자(구종·카운트·경기 ID)에는 ', ' 가 없습니다.
 */
const seasonJsonSql = (mode, role) => `
  SELECT /*+ SET_VAR(group_concat_max_len = ${TREND_JSON_MAX}) */
    g.season AS season,
    COUNT(*) AS n,
    REPLACE(GROUP_CONCAT(JSON_ARRAY(${KEYS_OF[mode].map((k) => `g.${k}`).join(', ')})
                 ORDER BY ${orderOf(mode).split(', ').map((k) => `g.${k}`).join(', ')} SEPARATOR ','), ', ', ',') AS j
  FROM (${groupedSql(mode, role)}) AS g
  GROUP BY g.season
  ORDER BY g.season
`;

export const PITCH_TREND_SQL = plainSql('season');
export const PITCH_TREND_JSON_SQL = jsonSql('season');
export const PITCH_TREND_COUNT_SQL = plainSql('count');
export const PITCH_TREND_COUNT_JSON_SQL = jsonSql('count');
export const PITCH_TREND_MONTH_SQL = plainSql('month');
export const PITCH_TREND_MONTH_JSON_SQL = seasonJsonSql('month');
export const PITCH_TREND_GAME_SQL = plainSql('game');
export const PITCH_TREND_GAME_JSON_SQL = seasonJsonSql('game');

export const PITCH_TREND_VALUES_SQL = `
  SELECT season, pitch_type, stands, n, rv
  FROM pitch_run_value
  WHERE pitcher_ID = ?
  ORDER BY season, pitch_type, stands
`;

// 공격 존별 투수 가치입니다(2026-10-06). 같은 공 가치를 스윙·테이크로 나눠 둔 swing_take 를
// 합칩니다(2026-12-31, 따로 두던 존 표와 공 수가 같고 가치는 0.0004점 안에서 같음). 위치 없는 공은 어느 존에도 없어 네 존 합이 values(All)와
// 조금 다를 수 있습니다.
export const PITCH_TREND_ZONES_SQL = `
  SELECT season, zone, SUM(n_sw + n_tk) AS n, SUM(rv_sw + rv_tk) AS rv
  FROM swing_take
  WHERE role = 'P' AND player_id = ?
  GROUP BY season, zone
`;

// 타자 화면(?role=batter)의 구종·존 가치입니다(2026-12-20, batter_pitch_run_value.py 가 매일 계산).
// 같은 공·같은 계산이고 부호는 타자 쪽(득점을 만들면 +)입니다. throws(상대 투수 손)를 stands
// 자리에 넣어 shapeTrendValues 가 그대로 n_l·rv_l(좌투 상대)·n_r·rv_r(우투 상대)로 묶습니다.
export const BATTER_TREND_VALUES_SQL = `
  SELECT season, pitch_type, throws AS stands, n, rv
  FROM batter_pitch_run_value
  WHERE batter_ID = ?
  ORDER BY season, pitch_type, stands
`;

export const BATTER_TREND_ZONES_SQL = `
  SELECT season, zone, SUM(n_sw + n_tk) AS n, SUM(rv_sw + rv_tk) AS rv
  FROM swing_take
  WHERE role = 'B' AND player_id = ?
  GROUP BY season, zone
`;

const ZONE_ORDER = { heart: 0, shadow: 1, chase: 2, waste: 3 };

/** 존 행을 시즌, heart·shadow·chase·waste 순으로, rv 는 소수 첫째 자리로 냅니다. */
export function shapeTrendZones(rows) {
  return (rows || [])
    .map((r) => ({ season: Number(r.season), zone: r.zone, n: Number(r.n), rv: round(r.rv, 1) }))
    .sort((a, b) => (a.season - b.season) || ((ZONE_ORDER[a.zone] ?? 9) - (ZONE_ORDER[b.zone] ?? 9)));
}

function round(v, d) {
  const k = 10 ** d;
  const r = Math.round(Number(v) * k) / k;
  return Object.is(r, -0) ? 0 : r;
}

// 글자 키입니다. 나머지(season, n 부터)는 숫자입니다(합은 MySQL 이 이미 반올림).
const TEXT_KEYS = new Set(['pitch_type', 'bat_side', 'cnt', 'bc', 'game_id']);

function rowOf(keys, get) {
  const out = {};
  for (let i = 0; i < keys.length; i += 1) {
    const v = get(i);
    out[keys[i]] = TEXT_KEYS.has(keys[i]) ? (v === undefined ? null : v) : Number(v);
  }
  return out;
}

/** 보통 질의의 행(객체)을 응답 행으로 바꿉니다. */
export function shapeTrendRows(rows, keys = TREND_KEYS) {
  return (rows || []).map((r) => rowOf(keys, (i) => r[keys[i]]));
}

/**
 * PITCH_TREND_JSON_SQL 의 한 행(n, j)을 응답 행으로 바꿉니다. 행 수가 다르거나
 * 글자가 JSON 이 아니면(잘렸으면) null 입니다. 부르는 쪽이 보통 질의로 읽습니다.
 */
export function trendFromJson(row, keys = TREND_KEYS) {
  if (!row) return null;
  const n = Number(row.n);
  if (row.j === null || row.j === undefined) return n === 0 ? [] : null;
  if (typeof row.j !== 'string') return null;
  let arrs;
  try {
    arrs = JSON.parse(`[${row.j}]`);
  } catch {
    return null;
  }
  if (arrs.length !== n) return null;
  return arrs.map((a) => rowOf(keys, (i) => a[i]));
}

/**
 * 월·경기 단위의 묶은 글자를 풀지 않고 그대로 rows 배열 글자로 씁니다
 * (`cols` 순서의 값 배열). 경기 단위는 수천 행이라 행마다 객체를 만들면 Worker
 * CPU 가 100ms 를 넘습니다(2026-10-11 스테이징). 배열 사이는 '],[' 이고 배열
 * 안에는 배열이 없으므로 그 수로 행 수를 맞춥니다. 잘렸거나 수가 다르면 null 입니다.
 */
export function trendArrayText(row) {
  if (!row) return null;
  const n = Number(row.n);
  if (row.j === null || row.j === undefined) return n === 0 ? '' : null;
  const j = row.j;
  if (typeof j !== 'string' || j[0] !== '[' || j[j.length - 1] !== ']') return null;
  let seps = 0;
  for (let i = j.indexOf('],['); i !== -1; i = j.indexOf('],[', i + 3)) seps += 1;
  if (seps + 1 !== n) return null;
  return j;
}

/** 구종 가치 표의 행을 (시즌, 구종)마다 L/R 한 줄로 합칩니다. */
export function shapeTrendValues(rows) {
  const by = new Map();
  for (const r of rows || []) {
    const key = `${r.season}\u0000${r.pitch_type}`;
    if (!by.has(key)) {
      by.set(key, { season: Number(r.season), pitch_type: r.pitch_type, n_l: 0, rv_l: 0, n_r: 0, rv_r: 0 });
    }
    const acc = by.get(key);
    if (r.stands === 'L') { acc.n_l += Number(r.n); acc.rv_l += Number(r.rv); }
    else { acc.n_r += Number(r.n); acc.rv_r += Number(r.rv); }
  }
  return [...by.values()]
    .map((a) => ({ ...a, rv_l: round(a.rv_l, 1), rv_r: round(a.rv_r, 1) }))
    .sort((a, b) => (a.season - b.season)
      || (a.pitch_type < b.pitch_type ? -1 : a.pitch_type > b.pitch_type ? 1 : 0));
}

const SQL_OF = {
  season: [PITCH_TREND_JSON_SQL, PITCH_TREND_SQL],
  count: [PITCH_TREND_COUNT_JSON_SQL, PITCH_TREND_COUNT_SQL],
  month: [PITCH_TREND_MONTH_JSON_SQL, PITCH_TREND_MONTH_SQL],
  game: [PITCH_TREND_GAME_JSON_SQL, PITCH_TREND_GAME_SQL],
};

// 타자 화면(?role=batter): 그 타자가 상대한 공을 같은 키로 묶습니다(2026-12-20).
export const BATTER_SQL_OF = {
  season: [jsonSql('season', 'batter'), plainSql('season', 'batter')],
  count: [jsonSql('count', 'batter'), plainSql('count', 'batter')],
  month: [seasonJsonSql('month', 'batter'), plainSql('month', 'batter')],
  game: [seasonJsonSql('game', 'batter'), plainSql('game', 'batter')],
};

export async function pitchTrend(request, env, ctx, params) {
  // ?by=count 일 때만 볼카운트 12가지로 나눕니다(행 약 2.6배, CPU 약 2배).
  // 기본 응답은 가볍게 둡니다(Workers 무료 CPU 10ms, evan 2026-10-05).
  // ?by=month·game 은 볼카운트에 월·경기까지 나눕니다(2026-10-11). 구종 가치는
  // 시즌 합계 표만 있어 월·경기로 나눌 수 없으므로 values·zones 를 싣지 않습니다.
  const q = new URL(request.url).searchParams;
  const by = q.get('by');
  if (by !== null && !['count', 'month', 'game'].includes(by)) {
    return json({ detail: "by 는 'count'·'month'·'game' 만 받습니다" }, 400);
  }
  // ?role=batter 는 타자가 상대한 공입니다(bat_side 칸 = 상대 투수 손, 유리·불리 = 타자 기준).
  // 타자 응답의 values·zones 는 타자 쪽 구종 가치 표(batter_pitch_run_value)와 swing_take 합입니다(2026-12-20).
  const role = q.get('role');
  if (role !== null && role !== 'batter') return json({ detail: "role 은 'batter' 만 받습니다" }, 400);
  const mode = by || 'season';
  const keys = KEYS_OF[mode];
  const [jsonQ, plainQ] = (role === 'batter' ? BATTER_SQL_OF : SQL_OF)[mode];
  try {
    const db = env.MYSQL;
    const player = await robustPlayerLookup(db, params.id);
    if (!player) return json({ detail: 'Player not found' }, 404);
    const last = pbpLastSeason();
    const from = seasonDateRange(PITCH_TREND_FIRST_SEASON).from;
    const to = seasonDateRange(last).to;
    const pid = Number(player.player_id);
    const binds = [pid, from, to];
    if (mode === 'month' || mode === 'game') {
      const parts = (await db.prepare(jsonQ).bind(...binds).all()).results.map(trendArrayText);
      let text = parts.includes(null) ? null : parts.filter((t) => t !== '').join(',');
      if (text === null) {
        console.warn('pitch_trend: GROUP_CONCAT 결과를 못 풀어 보통 질의로 읽습니다', pid, mode);
        const plain = shapeTrendRows((await db.prepare(plainQ).bind(...binds).all()).results, keys);
        text = plain.map((r) => JSON.stringify(keys.map((k) => r[k]))).join(',');
      }
      const body = `{"player_id":${JSON.stringify(params.id)},"cols":${JSON.stringify(keys)},"rows":[${text}]}`;
      // 헤더는 json() 과 같습니다(src/lib/respond.js).
      const res = new Response(body, {
        headers: { 'content-type': 'application/json; charset=utf-8', 'access-control-allow-origin': '*' },
      });
      res.headers.set('cache-control', movementCacheControl(last));
      return res;
    }
    let rows = trendFromJson(await db.prepare(jsonQ).bind(...binds).first(), keys);
    if (!rows) {
      // 응답은 같고 CPU 만 더 듭니다. tail 에서 보이게 남깁니다.
      console.warn('pitch_trend: GROUP_CONCAT 결과를 못 풀어 보통 질의로 읽습니다', pid);
      rows = shapeTrendRows((await db.prepare(plainQ).bind(...binds).all()).results, keys);
    }
    const batter = role === 'batter';
    const values = await db.prepare(batter ? BATTER_TREND_VALUES_SQL : PITCH_TREND_VALUES_SQL).bind(pid).all();
    const zones = await db.prepare(batter ? BATTER_TREND_ZONES_SQL : PITCH_TREND_ZONES_SQL).bind(pid).all();
    const res = json({
      player_id: params.id,
      rows,
      values: shapeTrendValues(values.results),
      zones: shapeTrendZones(zones.results),
    });
    // 올 시즌 공이 매일 늘어 하루 캐시입니다(movement_avg 의 올해 규칙).
    res.headers.set('cache-control', movementCacheControl(last));
    return res;
  } catch (err) {
    return dbError(err);
  }
}
