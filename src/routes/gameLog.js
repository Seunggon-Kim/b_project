// 선수의 정규시즌 경기별 기록입니다(2026-12-31).
//
// 선수 분석 화면의 '게임 로그' 탭(Savant Game Logs 모양)이 부릅니다. 네이버 박스스코어로 미리
// 만든 표(data_collection/game_log.py)에서 한 시즌만 읽습니다. 누적 ERA·타율과 월 합계는
// 화면이 셉니다(js/player-analytics/gamelog.js).
//
//     GET /players/76715/game_log?season=2026              투수
//     GET /players/75847/game_log?role=batter              타자(시즌이 없으면 마지막 시즌)
//     → { player_id, season, seasons: [2026, 2025, …], cols: ['game_id', …], rows: [[…], …] }
//
// null 은 원천에 기록이 없는 칸입니다. 투수의 2011 년은 원천에 없어 seasons 에 나오지 않습니다.
import { json, dbError } from '../lib/respond.js';
import { robustPlayerLookup } from './players.js';

const HEAD = ['game_id', 'game_date', 'home', 'away', 'side'];
export const GAME_LOG = {
  pitcher: { from: 'FROM game_log_pitcher', cols: [...HEAD, 'w', 'l', 'sv', 'hld', 'gs', 'outs', 'h', 'r', 'er', 'hr', 'bb', 'so', 'np', 'tbf', 'home_r', 'away_r'] },
  batter: { from: 'FROM game_log_batter', cols: [...HEAD, 'pa', 'ab', 'r', 'h', 'b2', 'b3', 'hr', 'rbi', 'sb', 'bb', 'so', 'hbp', 'sf'] },
};

export async function gameLog(request, env, ctx, params) {
  const q = new URL(request.url).searchParams;
  const role = q.get('role') ?? 'pitcher';
  if (!Object.hasOwn(GAME_LOG, role)) return json({ detail: "role 은 'pitcher' 나 'batter' 입니다" }, 400);
  const raw = q.get('season');
  if (raw !== null && !/^\d{4}$/.test(raw)) return json({ detail: 'season 은 네 자리 연도입니다' }, 400);
  const { from, cols } = GAME_LOG[role];
  try {
    const db = env.MYSQL;
    const player = await robustPlayerLookup(db, params.id);
    if (!player) return json({ detail: 'Player not found' }, 404);
    const id = Number(player.player_id);
    const got = await db.prepare(`SELECT DISTINCT season ${from} WHERE player_id = ? ORDER BY season DESC`).bind(id).all();
    const seasons = (got.results || []).map((r) => Number(r.season));
    const season = raw === null ? seasons[0] ?? null : Number(raw);
    let rows = [];
    if (seasons.includes(season)) {
      const { results } = await db.prepare(
        `SELECT ${cols.join(', ')} ${from} WHERE player_id = ? AND season = ? ORDER BY game_date, game_id`,
      ).bind(id, season).all();
      rows = results.map((r) => cols.map((c) => r[c]));
    }
    return json({ player_id: params.id, season, seasons, cols, rows });
  } catch (err) {
    return dbError(err);
  }
}
