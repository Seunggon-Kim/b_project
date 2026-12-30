// 선수의 존별 성적입니다(2026-12-30).
//
// 선수 분석 화면의 '존별 성적' 카드(Savant Zone Charts 모양)가 부릅니다. 2016~올해
// 정규시즌 공 가운데 위치(px·pz)가 있는 공을 (시즌, 상대 손, 존 칸)으로 묶은 개수입니다.
// 끝의 여섯 칸(n_sw·rv_sw·n_tk·rv_tk·n_ct·rv_ct)은 스윙·테이크·컨택의 공 수와 Run Value 합이고,
// 미리 계산한 표 zone_run_value(data_collection/zone_run_value.py)에서 붙입니다(구종이 없는 공은 빠짐).
// 비율은 화면이 계산합니다(js/player-analytics/zonechart.js).
//
//     GET /players/65933/zones              투수가 던진 공(side = 타자 손)
//     GET /players/52605/zones?role=batter  타자가 상대한 공(side = 투수 손)
//     → { player_id, cols: ['season', 'side', 'zone', 'n', …], rows: [[2026, 'R', 1, 40, …], …] }
//
// zone 은 Savant 게임데이 존입니다(포수 시점). 1~9 는 존 안 3×3(1 = 왼쪽 위), 11~14 는
// 존 밖을 가운데 선으로 나눈 네 귀퉁이입니다. 투구 분포 화면(arsenal.js gameZone)과 같은 규칙입니다.
// 타석 결과는 타석을 끝낸 공의 칸에 셉니다. 위치가 없는 공(자동 고의4구 등)은 빠집니다.
import { json, dbError } from '../lib/respond.js';
import { regularSeasonSql } from '../lib/gametype.js';
import { pbpLastSeason, seasonDateRange } from '../lib/pbpseasons.js';
import { robustPlayerLookup } from './players.js';
import { movementCacheControl } from './movementAvg.js';
import { PITCH_TREND_FIRST_SEASON, ZONE_PARTS, trendArrayText } from './pitchTrend.js';

const P = ZONE_PARTS;

// arsenal.js gameZone 과 경계까지 같습니다(왼쪽·가운데 경계는 가운데 칸, 위아래 경계도 가운데 칸).
const COL = `(CASE WHEN pbp.px < -${P.HALF_W} / 3e0 THEN 0 WHEN pbp.px <= ${P.HALF_W} / 3e0 THEN 1 ELSE 2 END)`;
const ROW = `(CASE WHEN pbp.pz > ${P.TOP} - (${P.TOP} - ${P.BOT}) / 3e0 THEN 0 `
  + `WHEN pbp.pz >= ${P.BOT} + (${P.TOP} - ${P.BOT}) / 3e0 THEN 1 ELSE 2 END)`;
const ZONE = `CASE WHEN ${P.IN_ZONE} THEN ${ROW} * 3 + ${COL} + 1 `
  + `ELSE (CASE WHEN pbp.pz > (${P.TOP} + ${P.BOT}) / 2e0 THEN 11 ELSE 13 END) + (CASE WHEN pbp.px < 0 THEN 0 ELSE 1 END) END`;

const COUNTS = [
  ['n', 'COUNT(*)'],
  ['pd_n', P.count(P.PD)],
  ['sw', P.count(P.SW)],
  ['wh', P.count(P.WH)],
  ['pa', P.count(P.PA)],
  ['ab', P.count(P.AB)],
  ['h', P.count(P.inPa(P.HIT))],
  ['b1', P.count(P.inPa(P.B1))],
  ['b2', P.count(P.inPa(['2루타']))],
  ['b3', P.count(P.inPa(['3루타']))],
  ['hr', P.count(P.inPa(['홈런']))],
  ['bbe', P.count(P.BBE)],
  ['bb', P.count(P.inPa(P.BB))],
  ['so', P.count(P.inPa(P.SO))],
  ['hbp', P.count(P.inPa(P.HBP))],
  ['sf', P.count(P.inPa(P.SF))],
];
const RV_KEYS = ['n_sw', 'rv_sw', 'n_tk', 'rv_tk', 'n_ct', 'rv_ct'];
export const ZONE_KEYS = ['season', 'side', 'zone', ...COUNTS.map(([k]) => k), ...RV_KEYS];

/** 묶는 값은 (선수 ID, 첫 시즌 첫날, 올해 다음 해 첫날)입니다. */
export const zoneSql = (role) => `
  SELECT CAST(FLOOR(pbp.game_date / 10000) AS SIGNED) AS season,
         ${role === 'batter' ? P.PIT_SIDE : P.BAT_SIDE} AS side,
         CAST(${ZONE} AS SIGNED) AS zone,
         ${COUNTS.map(([k, e]) => `${e} AS ${k}`).join(',\n         ')}
  FROM play_by_play pbp
  WHERE pbp.${role === 'batter' ? 'batter_ID' : 'pitcher_ID'} = ? AND pbp.game_date >= ? AND pbp.game_date < ?
  AND ${regularSeasonSql('pbp')}
  AND ${P.LOC}
  GROUP BY season, side, zone`;

const col = (k) => (RV_KEYS.includes(k) ? `COALESCE(ROUND(z.${k}, 3), 0)` : `g.${k}`);
// 표의 side 는 손을 모르면 빈 글자입니다(기본 키라 NULL 이 없음). 묶는 값은 zoneSql 의 셋 뒤에 선수 ID 하나입니다.
const joined = (role) => `(${zoneSql(role)}) AS g
  LEFT JOIN zone_run_value AS z ON z.role = '${role === 'batter' ? 'B' : 'P'}' AND z.player_id = ?
    AND z.season = g.season AND z.side = COALESCE(g.side, '') AND z.zone = g.zone`;

/** 행을 JSON 배열로 이은 글자 한 칸입니다(Worker CPU 를 줄이려고, pitchTrend.js 와 같은 방법). */
export const zoneJsonSql = (role) => `
  SELECT /*+ SET_VAR(group_concat_max_len = 1048576) */
    COUNT(*) AS n,
    REPLACE(GROUP_CONCAT(JSON_ARRAY(${ZONE_KEYS.map(col).join(', ')}) ORDER BY g.season, g.side, g.zone SEPARATOR ','), ', ', ',') AS j
  FROM ${joined(role)}
`;
export const zoneRowSql = (role) => `
  SELECT ${ZONE_KEYS.map((k) => `${col(k)} AS ${k}`).join(', ')}
  FROM ${joined(role)}
  ORDER BY season, side, zone
`;

export async function zoneStats(request, env, ctx, params) {
  const role = new URL(request.url).searchParams.get('role');
  if (role !== null && role !== 'batter') return json({ detail: "role 은 'batter' 만 받습니다" }, 400);
  try {
    const db = env.MYSQL;
    const player = await robustPlayerLookup(db, params.id);
    if (!player) return json({ detail: 'Player not found' }, 404);
    const last = pbpLastSeason();
    const id = Number(player.player_id);
    const binds = [id, seasonDateRange(PITCH_TREND_FIRST_SEASON).from, seasonDateRange(last).to, id];
    let text = trendArrayText(await db.prepare(zoneJsonSql(role)).bind(...binds).first());
    if (text === null) {
      console.warn('zones: GROUP_CONCAT 결과를 못 풀어 보통 질의로 읽습니다', binds[0]);
      const { results } = await db.prepare(zoneRowSql(role)).bind(...binds).all();
      text = (results || []).map((r) => JSON.stringify(ZONE_KEYS.map((k) => (k === 'side' ? r[k] ?? null : Number(r[k]))))).join(',');
    }
    // 헤더는 json() 과 같습니다(src/lib/respond.js).
    const res = new Response(`{"player_id":${JSON.stringify(params.id)},"cols":${JSON.stringify(ZONE_KEYS)},"rows":[${text}]}`, {
      headers: { 'content-type': 'application/json; charset=utf-8', 'access-control-allow-origin': '*' },
    });
    res.headers.set('cache-control', movementCacheControl(last));
    return res;
  } catch (err) {
    return dbError(err);
  }
}
