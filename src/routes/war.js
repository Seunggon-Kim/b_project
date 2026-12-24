// 수비 제외 WAR 입니다(2026-12-24). 선수 통계의 WAR 칸과 '가치' 보기가 부릅니다.
//
//     GET /stats/war?season=2026&role=bat
//     → { season, role, cols: ['player_id', 'name', 'team', ...], rows: [[...], ...] }
//
// 표 batter_war_season·pitcher_war_season 은 주간 작업(park_factors/build_war.py)이 미리
// 계산합니다. 시즌 하나씩만 줍니다. 2007년 이전은 문자중계가 없어 빈 목록입니다.
// 캐시는 기본(엣지 1시간, lib/cachepolicy.js)이고 주간 작업이 비웁니다.
import { json, dbError } from '../lib/respond.js';

export const WAR_COLS = {
  bat: ['player_id', 'name', 'team', 'pa', 'bat', 'sb_runs', 'gdp_runs', 'pos', 'lg', 'rep', 'pf', 'war'],
  pit: ['player_id', 'name', 'team', 'ip_sp', 'ip_rp', 'fipr9', 'pf', 'gmli', 'war_sp', 'war_rp', 'war'],
};

const tail = (cols) => cols.slice(3).map((c) => `w.${c}`).join(', ');
const SQL = {
  bat: `SELECT w.player_id, o.player_name AS name, o.player_team AS team, ${tail(WAR_COLS.bat)}
    FROM batter_war_season w
    JOIN kbo_official_batter_stats o ON o.player_id = w.player_id AND o.season = w.season
    WHERE w.season = ? ORDER BY w.war DESC, w.player_id`,
  pit: `SELECT w.player_id, o.player_name AS name, o.player_team AS team, ${tail(WAR_COLS.pit)}
    FROM pitcher_war_season w
    JOIN kbo_official_pitcher_stats o ON o.player_id = w.player_id AND o.season = w.season
    WHERE w.season = ? ORDER BY w.war DESC, w.player_id`,
};

export async function war(request, env) {
  const q = new URL(request.url).searchParams;
  const raw = q.get('season') || '';
  const role = q.get('role') || '';
  if (!/^\d{4}$/.test(raw)) return json({ detail: 'season 은 네 자리 연도입니다' }, 400);
  if (role !== 'bat' && role !== 'pit') return json({ detail: "role 은 'bat' 또는 'pit' 입니다" }, 400);
  const season = Number(raw);
  try {
    const rows = await env.MYSQL.prepare(SQL[role]).bind(season).raw();
    return json({ season, role, cols: WAR_COLS[role], rows: rows || [] });
  } catch (err) {
    return dbError(err);
  }
}
