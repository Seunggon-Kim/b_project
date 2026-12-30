// 궤적과 '비교 구종 오답률'입니다(2026-12-30).
//
// 미리 계산한 표 셋(data_collection/pitch_tunnel.py)을 읽기만 합니다.
//
//     GET /players/65320/tunnel             선수 분석 '궤적' 카드. 그 투수의 모든 시즌과 같은 시즌 리그 평균
//     → { player_id, types: {cols, rows}, pairs: {cols, rows}, scores, league: { pairs, types, scores } }
//     GET /stats/pitch_tunnel?season=2026   선수 통계 '구종 구분' 보기. 그 시즌의 모든 비교
//     → { season, cols, rows }
//
// 오답률(err)은 결정 시점까지의 궤적만 보고 두 구종을 가를 때 틀릴 확률(%)입니다. 50 이면 구분 불가입니다.
import { json, dbError } from '../lib/respond.js';
import { robustPlayerLookup } from './players.js';

export const TYPE_COLS = ['season', 'side', 'pitch_code', 'n', 'n_side', 'speed', 'fly_ms', 'tc_ms',
  'zone_bot_cm', 'zone_top_cm', 'o_n', 'o_sw', 'sw', 'wh', 'dec_pos', 'path'];
export const PAIR_COLS = ['season', 'side', 'code_a', 'code_b', 'n_a', 'n_b', 'err', 'gap_dec_cm', 'gap_home_cm', 'late_ms'];
export const STATS_COLS = ['pitcher_ID', 'side', 'code_a', 'code_b', 'n_a', 'n_b', 'err', 'gap_dec_cm', 'gap_home_cm', 'late_ms'];
const LEAGUE_MIN = 15;   // 리그 평균은 이만큼의 투수·타자 손 조합이 있는 비교만 냅니다.

const MINE = 'SELECT DISTINCT season FROM pitch_tunnel_type WHERE pitcher_ID = ?';
export const SQL = {
  types: `SELECT ${TYPE_COLS.join(', ')} FROM pitch_tunnel_type WHERE pitcher_ID = ? ORDER BY season DESC, side, n DESC`,
  pairs: `SELECT ${PAIR_COLS.join(', ')} FROM pitch_tunnel_pair WHERE pitcher_ID = ? ORDER BY season DESC, side, err DESC`,
  scores: 'SELECT season, n, score FROM pitch_tunnel_score WHERE pitcher_ID = ? ORDER BY season DESC',
  leaguePairs: `SELECT season, code_a, code_b, ROUND(AVG(err), 1) AS err FROM pitch_tunnel_pair WHERE season IN (${MINE}) `
    + `GROUP BY season, code_a, code_b HAVING COUNT(*) >= ${LEAGUE_MIN}`,
  leagueTypes: 'SELECT season, pitch_code, SUM(o_n) AS o_n, SUM(o_sw) AS o_sw, SUM(sw) AS sw, SUM(wh) AS wh '
    + `FROM pitch_arsenal_season WHERE season IN (${MINE}) GROUP BY season, pitch_code`,
  leagueScores: `SELECT season, ROUND(AVG(score), 1) AS score FROM pitch_tunnel_score WHERE season IN (${MINE}) GROUP BY season`,
  stats: `SELECT ${STATS_COLS.join(', ')} FROM pitch_tunnel_pair WHERE season = ? ORDER BY pitcher_ID, side, code_a, code_b`,
};

// SUM·AVG 는 드라이버가 글자로 줄 수 있어 숫자로 바꿉니다. 구종 코드·손·좌표 글자는 그대로 둡니다.
const TEXT = new Set(['side', 'pitch_code', 'code_a', 'code_b', 'dec_pos', 'path', 'pitcher_ID']);
export const numeric = (rows, cols) => (rows || []).map((r) => r.map((v, i) => (v === null || TEXT.has(cols[i]) ? v : Number(v))));

export async function playerTunnel(request, env, ctx, params) {
  try {
    const db = env.MYSQL;
    const player = await robustPlayerLookup(db, params.id);
    if (!player) return json({ detail: 'Player not found' }, 404);
    const id = Number(player.player_id);
    const read = async (key, cols) => numeric(await db.prepare(SQL[key]).bind(id).raw(), cols);
    const types = await read('types', TYPE_COLS);
    const out = { player_id: params.id, types: { cols: TYPE_COLS, rows: types }, pairs: { cols: PAIR_COLS, rows: [] },
      scores: [], league: { pairs: [], types: [], scores: [] } };
    if (types.length) {
      out.pairs.rows = await read('pairs', PAIR_COLS);
      out.scores = await read('scores', ['season', 'n', 'score']);
      out.league.pairs = await read('leaguePairs', ['season', 'code_a', 'code_b', 'err']);
      out.league.types = await read('leagueTypes', ['season', 'pitch_code', 'o_n', 'o_sw', 'sw', 'wh']);
      out.league.scores = await read('leagueScores', ['season', 'score']);
    }
    return json(out);
  } catch (err) {
    return dbError(err);
  }
}

export async function pitchTunnelStats(request, env) {
  const raw = new URL(request.url).searchParams.get('season') || '';
  if (!/^\d{4}$/.test(raw)) return json({ detail: 'season 은 네 자리 연도입니다' }, 400);
  try {
    const rows = await env.MYSQL.prepare(SQL.stats).bind(Number(raw)).raw();
    return json({ season: Number(raw), cols: STATS_COLS, rows: numeric(rows, STATS_COLS) });
  } catch (err) {
    return dbError(err);
  }
}
