// 타자의 시즌별 PBP 보탬 기록입니다(2026-12-20).
//
// 선수 분석 타자 Standard·Advanced 표(Savant 선수 페이지 Standard·Advanced 모양)가 부릅니다.
// 공식 시즌 기록에 없는 도루·도루 실패·본 공·실책 출루·병살 기회를 MySQL
// batter_season_extra(data_collection/batter_season_extra.py 가 미리 셈)에서 읽습니다.
//
//     GET /players/52605/bat_extra
//     → { player_id, rows: [{ season, sb, cs, np, pa, roe, gidpo }, …] }   (시즌 오름차순)
import { json, dbError } from '../lib/respond.js';
import { robustPlayerLookup } from './players.js';

export const BAT_EXTRA_COLS = ['season', 'sb', 'cs', 'np', 'pa', 'roe', 'gidpo'];

const SQL = `SELECT ${BAT_EXTRA_COLS.join(', ')} FROM batter_season_extra
  WHERE player_id = ? ORDER BY season`;

export async function batExtra(request, env, ctx, params) {
  try {
    const db = env.MYSQL;
    const player = await robustPlayerLookup(db, params.id);
    if (!player) return json({ detail: 'Player not found' }, 404);
    const { results } = await db.prepare(SQL).bind(Number(player.player_id)).all();
    const rows = (results || []).map((r) => {
      const o = {};
      BAT_EXTRA_COLS.forEach((c) => { o[c] = r[c] === null || r[c] === undefined ? null : Number(r[c]); });
      return o;
    });
    return json({ player_id: params.id, rows });
  } catch (err) {
    return dbError(err);
  }
}
