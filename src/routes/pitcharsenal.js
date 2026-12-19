// 투수·시즌·구종 집계입니다(2026-12-19).
//
// 선수 통계 투구 탭 '구종' 묶음이 부릅니다. 표 pitch_arsenal_season 은
// data_collection/pitch_arsenal_season.py 가 미리 묶어 둡니다(시즌 전체 PBP 를
// 그때그때 묶으면 운영 MySQL 에서 2분을 넘습니다).
//
//     GET /stats/pitch_arsenal?season=2024
//     → { season, cols: ['pitcher_ID', 'pitch_code', 'n', ...], rows: [['68220', 'FF', 1230, ...], ...] }
//
// 행은 cols 순서의 값 배열입니다(pitch_trend?by=game 과 같은 모양, Worker CPU 를
// 줄임). 화면이 투수 줄에 붙이고 50구 기준·구사율을 계산합니다. 캐시는 기본
// (엣지 1시간, lib/cachepolicy.js)입니다.
import { json, dbError } from '../lib/respond.js';

export const ARSENAL_SEASON_COLS = ['pitcher_ID', 'pitch_code', 'n', 'n_trk', 'speed', 'pfx_x_cm',
  'pfx_z_cm', 'vaa', 'rel_x_cm', 'rel_z_cm'];

const SQL = `SELECT ${ARSENAL_SEASON_COLS.join(', ')} FROM pitch_arsenal_season WHERE season = ? `
  + 'ORDER BY pitcher_ID, pitch_code';

export async function pitchArsenal(request, env) {
  const raw = new URL(request.url).searchParams.get('season') || '';
  // 시즌은 네 자리 연도만 받습니다. 그 밖의 값은 DB 에 묻지 않습니다.
  if (!/^\d{4}$/.test(raw)) return json({ detail: 'season 은 네 자리 연도입니다' }, 400);
  const season = Number(raw);
  try {
    const rows = await env.MYSQL.prepare(SQL).bind(season).raw();
    return json({ season, cols: ARSENAL_SEASON_COLS, rows: rows || [] });
  } catch (err) {
    return dbError(err);
  }
}
