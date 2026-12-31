// 퓨처스 시즌과 이듬해 1군 시즌의 쌍입니다(2026-12-31). 아티클 '퓨처스 기록과 이듬해 1군 성적의 관계'가 부릅니다.
//
//     GET /stats/futures_link?role=bat|pit
//     → { role, cols: ['player_id', 'season', 'size_f', 'size_m', 'k_f', 'k_m', ...], rows: [[...], ...], names: { id: 이름 } }
//
// 표 futures_link_season 은 data_collection/futures_link.py 가 저장된 시즌 기록으로 미리 만듭니다. KBO 사이트를 읽지
// 않습니다. size 는 타자 타석 수, 투수 아웃 수이고, 값은 그해 리그 평균과의 차이입니다(_f 퓨처스, _m 이듬해 1군).
import { json, dbError } from '../lib/respond.js';

const cols = (metrics) => ['player_id', 'season', 'size_f', 'size_m', ...metrics.flatMap((m) => [`${m}_f`, `${m}_m`])];
export const FUTURES_LINK_COLS = { bat: cols(['k', 'bb', 'iso', 'ops']), pit: cols(['k', 'bb', 'era']) };

const pairs = (role) => `SELECT ${FUTURES_LINK_COLS[role].join(', ')} FROM futures_link_season WHERE role = ? ORDER BY player_id, season`;
const SQL = { bat: pairs('bat'), pit: pairs('pit') };
const SQL_NAMES = {
  bat: `SELECT player_id, player_name FROM kbo_official_batter_stats
    WHERE player_id IN (SELECT player_id FROM futures_link_season WHERE role = ?) ORDER BY season`,
  pit: `SELECT player_id, player_name FROM kbo_official_pitcher_stats
    WHERE player_id IN (SELECT player_id FROM futures_link_season WHERE role = ?) ORDER BY season`,
};

export async function futuresLink(request, env) {
  const role = new URL(request.url).searchParams.get('role') || '';
  if (role !== 'bat' && role !== 'pit') return json({ detail: "role 은 'bat' 또는 'pit' 입니다" }, 400);
  try {
    const rows = (await env.MYSQL.prepare(SQL[role]).bind(role).raw()) || [];
    const names = (await env.MYSQL.prepare(SQL_NAMES[role]).bind(role).raw()) || [];
    return json({
      role,
      cols: FUTURES_LINK_COLS[role],
      rows: rows.map((r) => r.map((v) => (v === null ? null : Number(v)))),
      names: Object.fromEntries(names),       // 시즌 순이라 가장 최근 이름이 남습니다.
    });
  } catch (err) {
    return dbError(err);
  }
}
