// 측정 점검입니다(2026-12-31). 데이터 관리 화면의 '측정 점검' 탭이 부릅니다.
//
//     GET /stats/tracking_check?season=2026      (시즌을 비우면 표에 있는 가장 최근 시즌)
//     → { season, change_date,
//         missing: { cols, rows }   모든 시즌의 구장별 누락(시즌 × 구장)
//         games:   { cols, rows }   그 시즌에 위치·무브먼트가 많이 빠진 경기 여섯
//         bias:    { cols, rows }   그 시즌의 구장·달 치우침(그 달 구장 평균이 0)
//         pitchers: { eligible, cols, rows } }   최근 3경기가 벗어난 투수
//
// 표 세 개는 data_collection/tracking_check.py 가 미리 계산합니다. 무브먼트 단위는 인치이고 화면이 cm 로 바꿉니다.
import { json, dbError } from '../lib/respond.js';

// 공 추적 시작점이 바뀐 것으로 보이는 날입니다. data_collection/tracking_check_calc.py 의 CHANGE_DATE 와 같습니다.
export const CHANGE_DATE = 20260716;
const WORST_GAMES = 6;

const MISSING = ['season', 'stadium', 'games', 'clean', 'n', 'no_loc', 'no_type', 'no_speed'];
const GAMES = ['date', 'stadium', 'away', 'home', 'n', 'no_loc'];
const BIAS = ['metric', 'stadium', 'period', 'games', 'value'];
const PITCHERS = ['player_id', 'name', 'team', 'metric', 'pitch_type', 'last_date', 'base', 'recent', 'diff', 'series'];

const SQL_MISSING = `SELECT season, stadium, COUNT(*) AS games, SUM(CASE WHEN n_no_loc = 0 THEN 1 ELSE 0 END) AS clean,
    SUM(n) AS n, SUM(n_no_loc) AS no_loc, SUM(n_no_type) AS no_type, SUM(n_no_speed) AS no_speed
  FROM tracking_missing_game GROUP BY season, stadium ORDER BY season, stadium`;
const SQL_GAMES = `SELECT game_date, stadium, away, home, n, n_no_loc FROM tracking_missing_game
  WHERE season = ? AND n_no_loc > 0 ORDER BY 1.0 * n_no_loc / n DESC, n_no_loc DESC, game_id LIMIT ${WORST_GAMES}`;
const SQL_BIAS = `SELECT metric, stadium, period, games, bias_centered FROM tracking_stadium_bias
  WHERE season = ? ORDER BY metric, stadium, period`;
const SQL_ELIGIBLE = 'SELECT COUNT(DISTINCT pitcher_ID) AS n FROM tracking_pitcher_shift WHERE season = ?';
const SQL_PITCHERS = `SELECT s.pitcher_ID, o.player_name, o.player_team, s.metric, s.pitch_type, s.last_date,
    s.base_avg, s.recent_avg, s.diff, s.series
  FROM tracking_pitcher_shift s
  LEFT JOIN kbo_official_pitcher_stats o ON o.player_id = s.pitcher_ID AND o.season = s.season
  WHERE s.season = ? AND s.flagged = 1 ORDER BY s.pitcher_ID, s.metric`;

// SUM 은 MySQL 이 글자로 돌려줄 수 있어 숫자로 바꿉니다.
const numbers = (rows, keep) => rows.map((r) => r.map((v, i) => (keep.includes(i) || v === null ? v : Number(v))));

export async function trackingCheck(request, env) {
  const raw = new URL(request.url).searchParams.get('season') || '';
  if (raw && !/^\d{4}$/.test(raw)) return json({ detail: 'season 은 네 자리 연도입니다' }, 400);
  try {
    const get = async (sql, ...p) => (await env.MYSQL.prepare(sql).bind(...p).raw()) || [];
    const missing = await get(SQL_MISSING);
    const season = raw ? Number(raw) : Number(missing.at(-1)?.[0] || 0) || null;
    const games = await get(SQL_GAMES, season);
    const bias = await get(SQL_BIAS, season);
    const eligible = await get(SQL_ELIGIBLE, season);
    const pitchers = await get(SQL_PITCHERS, season);
    return json({
      season,
      change_date: season === Math.floor(CHANGE_DATE / 10000) ? CHANGE_DATE : null,
      missing: { cols: MISSING, rows: numbers(missing, [1]) },
      games: { cols: GAMES, rows: numbers(games, [1, 2, 3]) },
      bias: { cols: BIAS, rows: numbers(bias, [0, 1]) },
      pitchers: {
        eligible: Number(eligible[0]?.[0] || 0),
        cols: PITCHERS,
        rows: numbers(pitchers, [1, 2, 3, 4, 9]).map((r) => [...r.slice(0, 9), JSON.parse(r[9])]),
      },
    });
  } catch (err) {
    return dbError(err);
  }
}
