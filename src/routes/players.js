import { json, dbError } from '../lib/respond.js';
import { regularSeasonSql } from '../lib/gametype.js';
import { queryInt } from '../lib/router.js';
import { hasPbpSeason, pbpLastSeason, seasonDateRange } from '../lib/pbpseasons.js';
import { TR_HIT } from './teamrange.js';

/**
 * 바깥 `p` 행의 가장 최근 시즌 소속을 뽑는 조각입니다.
 *
 * 타자와 투수를 합쳐서 시즌이 가장 큰 것을 고릅니다. 한쪽만 보면
 * 두 가지를 다 한 선수의 소속이 엉뚱한 해로 잡힙니다.
 */
export const LATEST_TEAM_SQL = `
  SELECT player_team FROM (
    SELECT season, player_team FROM kbo_official_batter_stats
     WHERE player_id = p.player_id AND player_team IS NOT NULL
    UNION ALL
    SELECT season, player_team FROM kbo_official_pitcher_stats
     WHERE player_id = p.player_id AND player_team IS NOT NULL
  ) AS lt ORDER BY season DESC, player_team LIMIT 1`;

/** 바깥 `p` 행이 마지막으로 기록을 남긴 시즌입니다. */
export const LATEST_SEASON_SQL = `
  SELECT MAX(season) FROM (
    SELECT season FROM kbo_official_batter_stats WHERE player_id = p.player_id
    UNION ALL
    SELECT season FROM kbo_official_pitcher_stats WHERE player_id = p.player_id
  ) AS ls`;

/**
 * 공식 기록이 있는 가장 최근 시즌입니다.
 *
 * `is_active` 를 여기에 기대어 계산합니다. `players` 표에는 그 컬럼이
 * **없습니다.** 원본에는 있었지만 D1 으로 옮길 때 넘어오지 않았습니다
 * (backfill_player_flags.py 가 만들던 값입니다). 그래서 화면이
 * `player.is_active` 를 보는 다섯 곳이 전부 undefined 를 받아
 * **모든 선수를 은퇴 선수로 취급**했습니다. 소속도 등번호도 팀 색도
 * 나오지 않았습니다.
 *
 * 컬럼을 새로 만들지 않는 이유는 team_id 와 같습니다. 아무도 갱신하지
 * 않는 컬럼은 곧 낡습니다. 그해 공식 기록에 이름이 있으면 현역으로
 * 봅니다. 매일 적재와 함께 저절로 최신이 됩니다.
 *
 * 한계도 적어 둡니다. 로스터에는 있는데 아직 한 경기도 안 뛴 선수는
 * 비현역으로 잡힙니다. 시즌 초에 그런 선수가 늘어납니다.
 */
export async function currentSeason(db) {
  const row = await db.prepare(
    'SELECT MAX(s) AS s FROM ('
    + 'SELECT MAX(season) AS s FROM kbo_official_batter_stats'
    + ' UNION ALL SELECT MAX(season) FROM kbo_official_pitcher_stats) AS cs',
  ).first();
  return row && row.s != null ? Number(row.s) : null;
}

/**
 * 구종(arsenal)·구사율(usage)에서 season 을 안 줬을 때 볼 시즌입니다.
 *
 * 공식 기록이 있는 가장 최근 시즌(currentSeason)입니다. 예전에는 2026 으로
 * 박혀 있어 2027 개막 뒤에도 2026 을 보였습니다(2026-10-05 검토). 그렇다고
 * 한국 날짜의 올해로 두면 비시즌(2027년 1~3월)에 아직 공이 없는 2027 을
 * 골라 빈 화면이 됩니다. 기록이 있는 시즌을 따르면 개막 뒤 첫 적재에서
 * 저절로 2027 로 넘어갑니다. 공식 기록과 play_by_play 는 같은 daily
 * 작업에서 몇 분 차이로 들어옵니다.
 *
 * 질의는 season 이 없을 때만 한 번 더 나갑니다. 두 표의 기본 키가
 * (player_id, season) 이고 season 만의 색인은 없어 MAX 가 두 표를 끝까지
 * 훑습니다(합쳐 수만 행). DB 에서는 가볍고 Worker CPU 는 거의 들지
 * 않습니다(스테이징 실측, season 있을 때와 중앙값 1~2ms 차이). 선수 화면은
 * 보통 season 을 줍니다. 표가 비어 있으면 한국 날짜의 올해로 둡니다.
 * today 는 시험에서 날짜를 넣을 때만 씁니다.
 */
export async function defaultPitchSeason(db, today) {
  const cur = await currentSeason(db);
  return cur ?? pbpLastSeason(today);
}

/**
 * 원본 robust_player_lookup (api/main.py:45-55) 입니다.
 *
 * players.player_id 에 문자열과 정수가 섞여 있어, 문자열로 먼저 찾고
 * 숫자면 정수로 한 번 더 찾습니다.
 */
export async function robustPlayerLookup(db, playerId) {
  // D1 의 선수 ID 는 숫자 글자(일부는 `.0` 꼬리)뿐입니다. 그 밖의 입력은
  // D1 에서 어떤 행과도 맞지 않았습니다. MySQL 은 INT 열과 글자를 느슨하게
  // 비교해 '73153x' 를 73153 으로 읽으므로, 질의 전에 같은 결과(없음)를 냅니다.
  if (!/^\d+(\.0+)?$/.test(String(playerId))) return null;
  let row = await db.prepare('SELECT * FROM players WHERE player_id = ?')
    .bind(playerId).first();
  if (row) return row;
  if (/^\d+$/.test(String(playerId))) {
    row = await db.prepare('SELECT * FROM players WHERE player_id = ?')
      .bind(Number.parseInt(playerId, 10)).first();
  }
  return row || null;
}

/** 원본 api/main.py:118-125 입니다. 이름 부분일치 최대 50명. */
export async function playersSearch(request, env) {
  const q = new URL(request.url).searchParams.get('q');
  // 원본은 q 가 필수라 없으면 FastAPI 가 422 를 냅니다.
  if (q === null) {
    return json({
      detail: [{
        type: 'missing',
        loc: ['query', 'q'],
        msg: 'Field required',
        input: null,
      }],
    }, 422);
  }
  // 상세 페이지와 같은 이유로 소속을 그 시즌 기록에서 가져옵니다.
  // `players.team_id` 는 아무도 채우지 않아 대부분 비어 있습니다.
  // 검색 결과만 '-' 로 남으면 상세 페이지와 어긋나 보입니다.
  // 지금 소속(players.team_id, 네이버 수집이 정함)이 있으면 그 팀·현역이고, 없으면
  // 마지막 시즌 기록의 팀·비현역입니다(currentTeam 설명).
  const { results } = await env.MYSQL
    .prepare(
      `SELECT p.*, COALESCE(NULLIF(TRIM(p.team_id), ''), (${LATEST_TEAM_SQL})) AS team_id,
              CASE WHEN NULLIF(TRIM(p.team_id), '') IS NOT NULL THEN 1 ELSE 0 END AS is_active,
              (${LATEST_SEASON_SQL}) AS last_season
       FROM players p WHERE p.player_name LIKE ?
       ORDER BY p.player_name, p.player_id LIMIT 50`)
    .bind(`%${q}%`)
    .all();
  const moves = await loadMoves(env.MYSQL, results.map(r => r.player_id));
  const players = results.map(function (r) {
    const { last_season: last, ...row } = r;
    return Object.assign(row, applyMove(row, moves, last));
  });
  return json({ players });
}

/**
 * 원본 api/main.py:127-148 입니다.
 *
 * players 행에 타자·투수 시즌 기록을 붙여 **평평한 객체 하나**를 돌려줍니다.
 * 다른 엔드포인트처럼 감싸지 않습니다.
 */
export async function playerDetail(request, env, ctx, params) {
  const db = env.MYSQL;
  const player = await robustPlayerLookup(db, params.id);
  if (!player) {
    // 원본은 HTTPException(404, "Player not found") 를 던집니다.
    return json({ detail: 'Player not found' }, 404);
  }

  const dbPid = player.player_id;

  // 원본이 SELECT * 에 별칭 컬럼을 덧붙입니다. hits 와 ops, whip 입니다.
  const batter = await db.prepare(
    'SELECT *, single as hits, on_base_plus_slugging as ops '
    + 'FROM kbo_official_batter_stats WHERE player_id = ? ORDER BY season DESC, player_team',
  ).bind(dbPid).all();

  const pitcher = await db.prepare(
    'SELECT *, walks_plus_hits_per_inning_pitched as whip '
    + 'FROM kbo_official_pitcher_stats WHERE player_id = ? ORDER BY season DESC, player_team',
  ).bind(dbPid).all();

  // 지금 소속은 players.team_id 입니다(currentTeam). 없으면 마지막 시즌 기록의 팀을
  // 내보내고 is_active 는 0 입니다. 화면은 그때 '마지막 소속: KT (2022)' 로 보입니다.
  //
  // 예전에는 KBO 1군 등록 현황(kbo_roster)과 등번호로 판정했습니다. KBO 이용약관
  // (2026-10-14 시행)으로 등록 현황을 더 받지 않아 그 표는 멈춘 옛 값입니다. 네이버
  // 등번호는 은퇴 선수에게도 마지막 번호가 남아 소속 판정에 쓸 수 없습니다.
  const team = currentTeam(player);
  const base = {
    ...player,
    team_id: team || latestTeam(batter.results, pitcher.results),
    is_active: team ? 1 : 0,
  };
  const moves = await loadMoves(db, [dbPid]);

  return json({
    ...base,
    ...applyMove(base, moves, latestSeason(batter.results, pitcher.results)),
    // 1군 등록 배지는 등록 현황이 없어 내렸습니다(화면도 쓰지 않음). 키만 남깁니다.
    first_team: null,
    batter_seasons: batter.results,
    pitcher_seasons: pitcher.results,
  });
}

/**
 * 지금 소속(팀 이름) 또는 null 입니다.
 *
 * players.team_id 는 네이버 수집(data_collection/naver_players.py)이 정합니다. 올 시즌
 * 1군 기록의 팀, 없으면 네이버 선수 상세의 올해 소속(은퇴가 아닐 때), 그 밖에는 빈
 * 값입니다(2026-10-18 evan 결정). 빈 값이면 지금 소속이 없는 선수(은퇴·옛 선수)입니다.
 */
export function currentTeam(player) {
  const t = player ? player.team_id : null;
  if (t === null || t === undefined) return null;
  const s = String(t).trim();
  return s === '' ? null : s;
}

/** 시즌 기록 가운데 가장 최근 시즌입니다. 없으면 null 입니다. */
export function latestSeason(batterRows, pitcherRows) {
  let best = null;
  for (const r of [...(batterRows || []), ...(pitcherRows || [])]) {
    const y = r ? Number(r.season) : NaN;
    if (Number.isFinite(y) && (best === null || y > best)) best = y;
  }
  return best;
}

/** 이적 표에서 '새 팀' 칸이 KBO 구단이 아닌 값입니다. 이때는 현역에서 뺍니다. */
export const MOVE_OUT = ['해외', '은퇴'];

/**
 * 이적 표(player_moves)를 지금 소속에 얹습니다(evan 2026-12-22, (A)안).
 *
 * players.team_id 는 바꾸지 않습니다. 같은 칸을 샐러리캡 2026 추정·Swing/Take 가 '그 시즌
 * 팀'으로 쓰기 때문입니다. 이적은 선수의 마지막 1군 기록 시즌보다 뒤 시즌의 것만 씁니다.
 * 새 시즌 1군 기록이 생기면 기록의 팀이 이어받으므로 표를 지우지 않아도 됩니다.
 *
 * 돌려주는 값: 덮을 칸만 담은 객체. 쓸 이적이 없으면 { move: null }.
 *   KBO 구단으로 옮김  { team_id: 새 팀, is_active: 1, move }
 *   해외·은퇴          { is_active: 0, move }  (team_id 는 마지막 소속 그대로)
 */
export function applyMove(player, moves, lastSeason) {
  const pid = player ? Number(player.player_id) : NaN;
  const last = lastSeason === null || lastSeason === undefined ? -Infinity : Number(lastSeason);
  let m = null;
  for (const x of moves || []) {
    if (Number(x.player_id) !== pid || !(Number(x.season) > last)) continue;
    const key = [Number(x.season), String(x.announced || ''), Number(x.move_id)];
    if (!m || key[0] > m.k[0] || (key[0] === m.k[0] && (key[1] > m.k[1]
        || (key[1] === m.k[1] && key[2] > m.k[2])))) m = { x, k: key };
  }
  if (!m) return { move: null };
  const x = m.x;
  const move = {
    season: Number(x.season), from_team: x.from_team, to_team: x.to_team,
    move_type: x.move_type, announced: x.announced ? String(x.announced).slice(0, 10) : null,
  };
  if (MOVE_OUT.includes(x.to_team)) return { is_active: 0, move };
  return { team_id: x.to_team, is_active: 1, move };
}

export const MOVES_SQL = 'SELECT move_id, player_id, from_team, to_team, move_type, season, announced '
  + 'FROM player_moves WHERE player_id IN ';

/** 선수들의 이적 줄입니다. 표가 없거나 못 읽으면 빈 목록입니다(이적 없이 보임). */
export async function loadMoves(db, ids) {
  const list = [...new Set((ids || []).map(Number).filter(Number.isFinite))];
  if (!list.length) return [];
  try {
    const { results } = await db.prepare(MOVES_SQL + '(' + list.map(() => '?').join(',') + ')')
      .bind(...list).all();
    return results || [];
  } catch (e) {
    return [];
  }
}

/** 시즌 기록 가운데 가장 최근 시즌의 소속입니다. 없으면 null 입니다. */
export function latestTeam(batterRows, pitcherRows) {
  let best = null;
  for (const r of [...(batterRows || []), ...(pitcherRows || [])]) {
    if (!r || !r.player_team) continue;
    if (!best || Number(r.season) > Number(best.season)) best = r;
  }
  return best ? best.player_team : null;
}

/**
 * 구종 카드의 열입니다. 응답 객체의 키 순서도 이 순서입니다.
 *
 * 끝의 넷은 화면의 "공 고르기"(좌/우타자·카운트·안타)용입니다(2026-10-05).
 * 화면이 받아 둔 공을 화면에서 거르므로 공마다 실어 보냅니다.
 *   bat_side  'L'·'R'. 양타는 투수 손 반대(usage 와 같은 규칙), 모르면 null
 *   balls·strikes  던지기 전 카운트(play_by_play 그대로)
 *   is_hit    타석 결과가 안타 여섯 가지(teamrange.js TR_HIT)면 1, 아니면 0
 *   catcher   그 공을 받은 포수 이름(pos_2). "포수 고르기"용입니다(2026-12-31).
 *             한 투수의 한 시즌 안에 이름이 같은 다른 포수는 없었습니다(2016~2026).
 *   inning    그 공을 던진 이닝. 게임 카드의 이닝 구분선용입니다(2027-01-01).
 *   game_no   경기 ID 의 순번 글자('0', 더블헤더는 '1'·'2'). 같은 날 두 경기에 나온 투수의 공을 나눕니다.
 * 계산은 MySQL 이 합니다. Worker 는 칸을 옮기기만 합니다(CPU 10ms).
 */
export const ARSENAL_COLUMNS = [
  'pitch_type', 'px', 'pz', 'speed', 'pitch_result',
  'pfx_x', 'pfx_z', 'game_date', 'x0', 'z0', 'sz_top', 'sz_bot',
  'bat_side', 'balls', 'strikes', 'is_hit', 'catcher', 'inning', 'game_no',
];

const HIT_SQL = [...TR_HIT].map((h) => `'${h}'`).join(', ');

// 열 이름이 아니라 식으로 만드는 칸입니다.
const ARSENAL_EXPR = {
  bat_side: "CASE pbp.stands WHEN '좌' THEN 'L' WHEN '우' THEN 'R' "
    + "WHEN '양' THEN (CASE pbp.throws WHEN '우' THEN 'L' WHEN '좌' THEN 'R' END) END",
  is_hit: `CASE WHEN pbp.pa_result IN (${HIT_SQL}) THEN 1 ELSE 0 END`,
  catcher: 'pbp.pos_2',
  game_no: 'SUBSTRING(pbp.gameID, 13, 1)',
};

const exprOf = (c) => ARSENAL_EXPR[c] || `pbp.${c}`;

// JSON_ARRAY 안에 넣는 값(이름 없음)과 보통 질의의 SELECT(식에는 이름)입니다.
const ARSENAL_VALUES = ARSENAL_COLUMNS.map(exprOf).join(', ');
const ARSENAL_SELECT = ARSENAL_COLUMNS
  .map((c) => (ARSENAL_EXPR[c] ? `${exprOf(c)} AS ${c}` : exprOf(c))).join(', ');

// 묶는 값은 (투수 ID, 시즌 첫날, 다음 시즌 첫날) 순서입니다.
const ARSENAL_FROM = `
      FROM play_by_play pbp
      WHERE pbp.pitcher_ID = ?
      AND pbp.game_date >= ? AND pbp.game_date < ?
      AND ${regularSeasonSql('pbp')}
      AND pbp.px IS NOT NULL
      AND pbp.pz IS NOT NULL
      AND pbp.pitch_type IS NOT NULL
      AND pbp.pitch_type NOT IN ('', '-', 'null')`;

// GROUP_CONCAT 결과의 최대 길이(바이트)입니다. 기본값(1024)이면 잘리므로
// 이 질의에서만 늘립니다(SET_VAR 힌트). 가장 많이 던진 투수 시즌(2020 년
// 3,523구)이 약 31만 바이트라 넉넉합니다. 결과 한 행은 max_allowed_packet
// (32MB)을 넘을 수 없으니 그보다 크게 잡아도 뜻이 없습니다.
export const ARSENAL_JSON_MAX = 32 * 1024 * 1024;

/**
 * MySQL 의 구종 질의입니다. 공 한 개를 JSON 배열 하나로 만들고 그것들을
 * 쉼표로 이은 글자 한 칸과 공 수를 받습니다.
 *
 * Worker CPU 를 줄이려는 것입니다(무료 플랜은 요청당 10ms). 공 3천 개를
 * 보통 행으로 받으면 mysql2 가 3천 행 x 12칸을 하나씩 해석합니다. 글자
 * 한 칸이면 런타임의 JSON.parse 한 번입니다.
 *
 * 순서는 pbp_id 입니다. 예전 질의(ORDER BY 없음)는 idx_pbp_pitcher 를
 * 타서 (pitcher_ID, pbp_id) 순서로 읽었으므로 같은 순서입니다(EXPLAIN 과
 * 실제 결과로 확인). GROUP_CONCAT 의 ORDER BY 는 순서가 보장됩니다.
 */
export function arsenalJsonSql() {
  return `SELECT /*+ SET_VAR(group_concat_max_len = ${ARSENAL_JSON_MAX}) */
      COUNT(*) AS n,
      GROUP_CONCAT(JSON_ARRAY(${ARSENAL_VALUES}) ORDER BY pbp.pbp_id SEPARATOR ',') AS j
    ${ARSENAL_FROM}`;
}

/**
 * arsenalJsonSql 의 한 행(n, j)을 응답 행 배열로 바꿉니다.
 *
 * 공 수(n)와 풀어 낸 배열 길이가 다르거나 글자가 JSON 이 아니면(잘렸으면)
 * null 을 돌려줍니다. 부르는 쪽이 보통 질의로 다시 읽습니다.
 *
 * 값은 보통 질의와 같습니다. 실수 열(px·speed 등)은 소수 셋째 자리까지인
 * 짧은 값이라, JSON.parse 가 읽은 값과 mysql2 가 글자 프로토콜에서 읽은
 * 값이 같습니다(이 필터를 지나는 play_by_play 227만 행 x 12칸을 Object.is
 * 로 대조, 차이 0). 17자리짜리 실수라면 mysql2 가 끝자리를 다르게 읽을 수
 * 있습니다(lib/jsonrows.js 설명). game_date(INT)·글자 열도 같습니다. 키
 * 순서는 ARSENAL_COLUMNS 입니다.
 */
export function arsenalFromJson(row) {
  // 집계 질의라 행은 늘 하나입니다. 없으면 이상한 것이니 보통 질의로 물러섭니다.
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
  const out = new Array(n);
  for (let i = 0; i < n; i += 1) {
    const a = arrs[i];
    out[i] = {
      pitch_type: a[0],
      px: a[1],
      pz: a[2],
      speed: a[3],
      pitch_result: a[4],
      pfx_x: a[5],
      pfx_z: a[6],
      game_date: a[7],
      x0: a[8],
      z0: a[9],
      sz_top: a[10],
      sz_bot: a[11],
      bat_side: a[12],
      balls: a[13],
      strikes: a[14],
      is_hit: a[15],
      catcher: a[16],
      inning: a[17],
      game_no: a[18],
    };
  }
  return out;
}

/** MySQL 에서 구종 행을 읽습니다. 묶은 글자를 못 풀면 보통 질의로 읽습니다. */
async function arsenalRowsMysql(db, binds) {
  const rows = arsenalFromJson(await db.prepare(arsenalJsonSql()).bind(...binds).first());
  if (rows) return rows;
  // 응답은 같고 CPU 만 더 듭니다. tail 에서 보이게 남깁니다.
  console.warn('arsenal: GROUP_CONCAT 결과를 못 풀어 보통 질의로 읽습니다', binds[0], binds[1]);
  const { results } = await db
    .prepare(`SELECT ${ARSENAL_SELECT} ${ARSENAL_FROM} ORDER BY pbp.pbp_id`)
    .bind(...binds).all();
  return results;
}

/**
 * 원본 api/main.py:214-248 입니다. 투수의 구종 데이터입니다.
 *
 * play_by_play 를 투수 하나로 걸러 읽습니다. idx_pbp_pitcher 를 타므로
 * 전체 스캔이 아닙니다. 실측에서 한 투수당 2,209행이었습니다.
 */
export async function playerArsenal(request, env, ctx, params, today) {
  const playerId = params.id;
  try {
    const db = env.MYSQL;
    const player = await robustPlayerLookup(db, playerId);
    if (!player) {
      // 원본은 404 가 아니라 200 + error 를 돌려줍니다.
      return json({ error: 'Player not found' });
    }
    // season 이 없으면 기록이 있는 가장 최근 시즌입니다(defaultPitchSeason).
    const season = queryInt(new URL(request.url), 'season', null)
      ?? await defaultPitchSeason(db, today);

    // play_by_play 가 없는 시즌이면 빈 결과입니다(lib/pbpseasons.js).
    const range = hasPbpSeason(season, today) ? seasonDateRange(season) : null;
    if (!range) {
      return json({ player_id: playerId, arsenal: [], count: 0 });
    }

    // 정규시즌 공만 셉니다(포스트시즌·올스타전 제외, lib/gametype.js). 선수
    // 분석 화면의 구종 카드가 정규시즌 기록과 같은 기준이 되게 합니다(2026-10-04).
    const binds = [player.player_id, range.from, range.to];
    const results = await arsenalRowsMysql(db, binds);

    // 원본은 요청받은 player_id 를 그대로 돌려줍니다. DB 에서 찾은 것이
    // 아닙니다. 문자열과 정수가 섞여 있어 값이 다를 수 있습니다.
    return json({ player_id: playerId, arsenal: results, count: results.length });
  } catch (err) {
    // 실패가 캐시에 굳지 않게 503 으로 바꿨습니다(본문은 같음).
    return dbError(err, {
      error: String(err && err.message ? err.message : err),
      traceback: String((err && err.stack) || ''),
    });
  }
}

// 원본 api/main.py:280-284 의 구종 약어 표입니다. 한글 구종명 -> 두 글자 코드.
// 없는 구종은 이름 앞 두 글자를 대문자로 씁니다.
const PITCH_ABBR = {
  너클볼: 'KN', 스위퍼: 'ST', 슬라이더: 'SL', 슬러브: 'SV',
  싱커: 'SI', 직구: 'FF', 체인지업: 'CH', 커브: 'CU',
  커터: 'FC', 투심: 'SI', 스플리터: 'FS',
};

/**
 * 원본 api/main.py:291-325 의 집계입니다. 순수 함수로 떼어 테스트합니다.
 *
 * 좌우 타자 판정에 한 가지 요령이 있습니다. 스위치 타자(`양`)는 투수의
 * 반대편에 서므로, 우투수면 좌타석·좌투수면 우타석으로 셉니다.
 *
 * 그리고 `좌` 가 아닌 것은 전부 우타로 셉니다. 값이 비었거나 모르는
 * 문자열이어도 우타입니다. 원본의 else 분기를 그대로 옮긴 것입니다.
 *
 * 행에 `n` 이 있으면 그 행을 공 n 개로 셉니다(DB 가 미리 묶은 행). 없으면
 * 공 하나입니다.
 */
export function summarizeUsage(rows) {
  const counts = new Map();
  let totalL = 0;
  let totalR = 0;
  let totalAll = 0;

  for (const row of rows) {
    const ptype = row.pitch_type;
    const stands = row.stands || '우';
    const throws = row.throws || '우';
    const n = row.n === undefined || row.n === null ? 1 : Number(row.n);

    let actual = stands;
    if (stands === '양') {
      if (throws === '우') actual = '좌';
      else if (throws === '좌') actual = '우';
    }

    if (!counts.has(ptype)) counts.set(ptype, { L: 0, R: 0, Total: 0 });
    const c = counts.get(ptype);
    c.Total += n;
    totalAll += n;

    if (actual === '좌') {
      c.L += n;
      totalL += n;
    } else {
      c.R += n;
      totalR += n;
    }
  }

  const result = [];
  for (const [ptype, c] of counts) {
    result.push({
      pitch_type: ptype,
      abbreviation: PITCH_ABBR[ptype] || String(ptype).slice(0, 2).toUpperCase(),
      count: c.Total,
      usage_all: totalAll > 0 ? round1(c.Total / totalAll * 100) : 0,
      usage_l: totalL > 0 ? round1(c.L / totalL * 100) : 0,
      usage_r: totalR > 0 ? round1(c.R / totalR * 100) : 0,
    });
  }

  // 원본: result.sort(key=lambda x: x['usage_all'], reverse=True)
  // 파이썬 sort 는 안정 정렬이라 동률이면 넣은 순서가 유지됩니다.
  // 다만 넣은 순서는 DB 가 준 행 순서에 달려 있어 엔진마다 다를 수 있습니다.
  // 그래서 동률이면 구종 이름 순으로 고정합니다.
  result.sort((a, b) => (b.usage_all - a.usage_all)
    || (a.pitch_type < b.pitch_type ? -1 : a.pitch_type > b.pitch_type ? 1 : 0));

  return { result, totalAll, totalL, totalR };
}

/** 파이썬 round(x, 1) 입니다. .5 에서 짝수 쪽으로 갑니다. */
function round1(x) {
  const y = x * 10;
  const floor = Math.floor(y);
  const r = (y - floor === 0.5)
    ? (floor % 2 === 0 ? floor : floor + 1)
    : Math.round(y);
  return r / 10;
}

/** 원본 api/main.py:250-335 입니다. 투수의 구종 구사율입니다. */
export async function playerUsage(request, env, ctx, params, today) {
  const playerId = params.id;
  try {
    const db = env.MYSQL;
    const player = await robustPlayerLookup(db, playerId);
    if (!player) return json({ error: 'Player not found' });

    // season 이 없으면 기록이 있는 가장 최근 시즌입니다(defaultPitchSeason).
    const season = queryInt(new URL(request.url), 'season', null)
      ?? await defaultPitchSeason(db, today);

    const range = hasPbpSeason(season, today) ? seasonDateRange(season) : null;
    if (!range) {
      return json({ player_id: playerId, usage: [] });
    }

    // 구종·타석·투구 손으로 DB 에서 묶어 공 수만 받습니다(2026-10-04).
    // 공마다 한 행씩 받으면 한 투수 시즌이 수천 행이고, Workers 에서는
    // mysql2 가 eval 없이 행을 해석해 CPU 를 26~50ms 썼습니다. 무료 한도
    // (10ms)에 걸려 503(exceededCpu)이 났습니다. 묶으면 수십 행입니다.
    // 정규시즌 공만 셉니다. 구종 카드(arsenal)와 같은 기준입니다.
    const { results } = await db.prepare(`
      SELECT pbp.pitch_type AS pitch_type, pbp.stands AS stands,
             pbp.throws AS throws, COUNT(*) AS n
      FROM play_by_play pbp
      WHERE pbp.pitcher_ID = ?
      AND pbp.game_date >= ? AND pbp.game_date < ?
      AND ${regularSeasonSql('pbp')}
      AND pbp.pitch_type IS NOT NULL
      AND pbp.pitch_type NOT IN ('', '-', 'null')
      GROUP BY pbp.pitch_type, pbp.stands, pbp.throws
    `).bind(player.player_id, range.from, range.to).all();

    // 원본은 행이 없으면 usage 만 있는 짧은 응답을 돌려줍니다.
    // total_pitches 같은 키가 아예 없습니다.
    if (!results.length) {
      return json({ player_id: playerId, usage: [] });
    }

    const { result, totalAll, totalL, totalR } = summarizeUsage(results);
    return json({
      player_id: playerId,
      total_pitches: totalAll,
      total_l: totalL,
      total_r: totalR,
      usage: result,
    });
  } catch (err) {
    // 실패가 캐시에 굳지 않게 503 으로 바꿨습니다(본문은 같음).
    return dbError(err, {
      error: String(err && err.message ? err.message : err),
      traceback: String((err && err.stack) || ''),
    });
  }
}
