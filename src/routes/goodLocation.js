// GoodLOC%(좋은 위치 비율)입니다(2026-12-24). 선수 통계 투구 탭 '위치' 묶음이 부릅니다.
//
//     GET /stats/good_location?season=2025
//     → { season, cols: ['pitcher_ID', 'pitch_group', 'count_state', 'n', 'n_good', 'n_great', 'loc_value'], rows: [[...], ...] }
//
// 표 good_location_season 은 data_collection/good_location_season.py 가 미리 셉니다.
// 표에 없는 시즌(2016 이전)은 빈 목록입니다. 비율은 화면이 계산합니다.
// 화면이 자리로 읽으므로 새 칸은 cols 끝에만 더합니다. loc_value 는 위치 가치 합입니다(2026-12-25).
import { json, dbError } from '../lib/respond.js';

export const GOOD_LOCATION_COLS = ['pitcher_ID', 'pitch_group', 'count_state', 'n', 'n_good', 'n_great', 'loc_value'];
const SQL = `SELECT ${GOOD_LOCATION_COLS.join(', ')} FROM good_location_season WHERE season = ? `
  + 'ORDER BY pitcher_ID, pitch_group, count_state';

export async function goodLocation(request, env) {
  const raw = new URL(request.url).searchParams.get('season') || '';
  if (!/^\d{4}$/.test(raw)) return json({ detail: 'season 은 네 자리 연도입니다' }, 400);
  const season = Number(raw);
  try {
    const rows = await env.MYSQL.prepare(SQL).bind(season).raw();
    return json({ season, cols: GOOD_LOCATION_COLS, rows: rows || [] });
  } catch (err) {
    return dbError(err);
  }
}
