// Swing/Take 순위표입니다(2026-12-20).
//
// 선수 통계 'Swing/Take' 묶음(Savant Swing/Take 모양)이 부릅니다. MySQL swing_take
// (data_collection/swing_take.py 가 미리 셈)을 선수마다 존 × 스윙/테이크로 더합니다.
//
//     GET /stats/swing_take?season=2026&role=P&pt=fb
//     → { season, role, pt, cols: [...], rows: [[...], …] }
//
// season: 네 자리 연도(그 시즌), 'all'(2016~ 시즌마다 한 줄), 'career'(2016~ 합 한 줄).
// role: B(타자) · P(투수). pt: ''(모든 구종) · fb(패스트볼: FF·SI·FC) · os(오프스피드: CH·FS) ·
// br(브레이킹: 그 밖) · 구종 코드 하나(FF 등). 가치는 그 역할 쪽 부호(투수: 실점을 막으면 +).
// 이름·팀·타석(투수는 상대 타자)은 공식 시즌 기록에서 붙입니다(통산은 지금 명단 이름·팀).
// 행이 수천 개일 수 있어 MySQL 이 JSON 배열 글자로 이어 주고 Worker 는 풀지 않고 그대로 냅니다.
import { json, dbError } from '../lib/respond.js';

export const ST_FIRST = 2016;
export const ST_ZONES = ['heart', 'shadow', 'chase', 'waste'];
export const ST_CODES = ['FF', 'SI', 'FC', 'SL', 'ST', 'CU', 'CH', 'FS', 'KN', 'SV', 'OT'];
const FB = ['FF', 'SI', 'FC'];
const OS = ['CH', 'FS'];
const list = (xs) => xs.map((x) => `'${x}'`).join(', ');

/** 구종 고르기 조건입니다(값은 위 목록에서만 나와 그대로 붙여도 됩니다). 잘못된 값은 null. */
export function ptSql(pt) {
  if (!pt) return '';
  if (pt === 'fb') return ` AND s.pitch_code IN (${list(FB)})`;
  if (pt === 'os') return ` AND s.pitch_code IN (${list(OS)})`;
  if (pt === 'br') return ` AND s.pitch_code NOT IN (${list([...FB, ...OS])})`;
  if (ST_CODES.includes(pt)) return ` AND s.pitch_code = '${pt}'`;
  return null;
}

/** 응답 칸입니다. mode 가 'all' 이면 맨 앞에 season 이 붙습니다. */
export function stCols(mode) {
  const base = ['player_id', 'name', 'team', 'pa', 'n', 'sw_rv', 'tk_rv'];
  ST_ZONES.forEach((z) => base.push(`${z}_sw_n`, `${z}_sw_rv`, `${z}_tk_n`, `${z}_tk_rv`));
  return mode === 'all' ? ['season', ...base] : base;
}

const OFF = {
  B: { table: 'kbo_official_batter_stats',
    // 타석이 빈 공식 줄(2017 일부)은 하한값(타수 + 볼넷 + 몸에 맞는 볼, /stats/batters 와 같음).
    pa: 'COALESCE(o.plate_appearance, o.at_bat + COALESCE(o.base_on_balls, 0) + COALESCE(o.hit_by_pitch, 0))' },
  P: { table: 'kbo_official_pitcher_stats', pa: 'o.total_batters_faced' },
};
const ST_JSON_MAX = 8 * 1024 * 1024;

/** 질의입니다. mode = 'season' | 'all' | 'career'. 묶는 값 순서: role, 시즌(또는 첫 시즌)[, 시즌]. */
export function swingTakeSql(mode, role, pt) {
  const zoneCols = ST_ZONES.map((z) => [
    `SUM(CASE WHEN s.zone = '${z}' THEN s.n_sw ELSE 0 END) AS ${z}_sw_n`,
    `ROUND(SUM(CASE WHEN s.zone = '${z}' THEN s.rv_sw ELSE 0 END), 2) AS ${z}_sw_rv`,
    `SUM(CASE WHEN s.zone = '${z}' THEN s.n_tk ELSE 0 END) AS ${z}_tk_n`,
    `ROUND(SUM(CASE WHEN s.zone = '${z}' THEN s.rv_tk ELSE 0 END), 2) AS ${z}_tk_rv`,
  ].join(',\n      ')).join(',\n      ');
  const g = `
    SELECT ${mode === 'all' ? 's.season AS season, ' : ''}s.player_id AS player_id,
      SUM(s.n_sw + s.n_tk) AS n, ROUND(SUM(s.rv_sw), 2) AS sw_rv, ROUND(SUM(s.rv_tk), 2) AS tk_rv,
      ${zoneCols}
    FROM swing_take s
    WHERE s.role = ? AND ${mode === 'season' ? 's.season = ?' : 's.season >= ?'}${ptSql(pt)}
    GROUP BY ${mode === 'all' ? 's.season, ' : ''}s.player_id`;
  const off = OFF[role];
  let joined;
  if (mode === 'career') {
    joined = `
    SELECT g.*, p.player_name AS name, p.team_id AS team, o.pa AS pa FROM (${g}) g
    LEFT JOIN (SELECT o.player_id AS player_id, SUM(${off.pa}) AS pa FROM ${off.table} o
               WHERE o.season >= ${ST_FIRST} GROUP BY o.player_id) o ON o.player_id = CAST(g.player_id AS CHAR)
    LEFT JOIN players p ON p.player_id = CAST(g.player_id AS CHAR)`;
  } else {
    joined = `
    SELECT g.*, COALESCE(o.player_name, p.player_name) AS name, o.player_team AS team, ${off.pa} AS pa FROM (${g}) g
    LEFT JOIN ${off.table} o ON o.player_id = CAST(g.player_id AS CHAR) AND o.season = ${mode === 'all' ? 'g.season' : '?'}
    LEFT JOIN players p ON p.player_id = CAST(g.player_id AS CHAR)`;
  }
  const cols = stCols(mode);
  return `
  SELECT /*+ SET_VAR(group_concat_max_len = ${ST_JSON_MAX}) */ COUNT(*) AS n,
    GROUP_CONCAT(JSON_ARRAY(${cols.map((c) => `x.${c}`).join(', ')})
      ORDER BY ${mode === 'all' ? 'x.season, ' : ''}x.player_id SEPARATOR ',') AS j
  FROM (${joined}) x`;
}

export async function swingTake(request, env) {
  const q = new URL(request.url).searchParams;
  const s = q.get('season') || '';
  const mode = s === 'all' || s === 'career' ? s : (/^\d{4}$/.test(s) ? 'season' : null);
  if (!mode) return json({ detail: "season 은 네 자리 연도·'all'·'career' 입니다" }, 400);
  const role = q.get('role') || '';
  if (role !== 'B' && role !== 'P') return json({ detail: "role 은 'B' 또는 'P' 입니다" }, 400);
  const pt = q.get('pt') || '';
  if (ptSql(pt) === null) return json({ detail: 'pt 는 fb·os·br 또는 구종 코드입니다' }, 400);
  const binds = mode === 'season' ? [role, Number(s), Number(s)] : [role, ST_FIRST];
  try {
    const r = await env.MYSQL.prepare(swingTakeSql(mode, role, pt)).bind(...binds).first();
    const text = r && r.j ? String(r.j) : '';
    const season = mode === 'season' ? Number(s) : mode;
    const body = `{"season":${JSON.stringify(season)},"role":"${role}","pt":${JSON.stringify(pt)},`
      + `"cols":${JSON.stringify(stCols(mode))},"rows":[${text}]}`;
    return new Response(body, { headers: { 'content-type': 'application/json; charset=utf-8', 'access-control-allow-origin': '*' } });
  } catch (err) {
    return dbError(err);
  }
}
