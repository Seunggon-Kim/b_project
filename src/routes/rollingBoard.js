// 롤링 순위표입니다(2026-12-20).
//
// 선수 통계 '롤링' 묶음(Savant Rolling Windows 모양)이 부릅니다. MySQL rolling_leaderboard
// (data_collection/rolling_leaderboard.py 가 미리 셈)에서 그 시즌·역할·구간 줄을 읽습니다.
//
//     GET /stats/rolling?season=2026&role=P&window=100
//     → { season, role, window, rows: [{ player_id, win, woba, ba, slg, s_pa, s_woba, s_ba, s_slg, last_date, t_woba, t_ba, t_slg }, …] }
//     GET /stats/rolling?season=2026&role=P          → 세 구간(50·100·250) 줄을 한 번에, window 는 null
//
// role 은 B(타자) 또는 P(투수, 상대한 타석), window 는 50·100·250 입니다.
// woba·ba·slg 는 시즌 마지막 N타석(NOW), t_* 는 그 바로 앞 N타석(THEN, 2026-12-21)이고
// 시즌 타석이 2N 보다 적으면 t_* 는 null 입니다.
import { json, dbError } from '../lib/respond.js';

export const ROLLING_COLS = ['player_id', 'win', 'woba', 'ba', 'slg', 's_pa', 's_woba', 's_ba', 's_slg', 'last_date',
  't_woba', 't_ba', 't_slg'];
export const ROLLING_WINDOWS = [50, 100, 250];

const SQL = `SELECT ${ROLLING_COLS.join(', ')} FROM rolling_leaderboard
  WHERE season = ? AND role = ? AND win = ? ORDER BY player_id`;
const SQL_ALL = `SELECT ${ROLLING_COLS.join(', ')} FROM rolling_leaderboard
  WHERE season = ? AND role = ? ORDER BY win, player_id`;

export async function rollingBoard(request, env) {
  const q = new URL(request.url).searchParams;
  const s = q.get('season') || '';
  if (!/^\d{4}$/.test(s)) return json({ detail: 'season 은 네 자리 연도입니다' }, 400);
  const role = q.get('role') || '';
  if (role !== 'B' && role !== 'P') return json({ detail: "role 은 'B' 또는 'P' 입니다" }, 400);
  const all = !q.has('window');
  const win = Number(q.get('window') || 0);
  if (!all && !ROLLING_WINDOWS.includes(win)) return json({ detail: 'window 는 50·100·250 입니다' }, 400);
  try {
    const stmt = all ? env.MYSQL.prepare(SQL_ALL).bind(Number(s), role) : env.MYSQL.prepare(SQL).bind(Number(s), role, win);
    const { results } = await stmt.all();
    const rows = (results || []).map((r) => {
      const o = {};
      ROLLING_COLS.forEach((c) => { o[c] = c === 'player_id' ? String(r[c]) : (r[c] === null || r[c] === undefined ? null : Number(r[c])); });
      return o;
    });
    return json({ season: Number(s), role, window: all ? null : win, rows });
  } catch (err) {
    return dbError(err);
  }
}
