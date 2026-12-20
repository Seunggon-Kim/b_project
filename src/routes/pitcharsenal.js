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

// 앞 10칸은 추적값(2026-12-19 첫판), 뒤 18칸은 구종별 성적(타석 결과·선구·2스트라이크·구종 가치)입니다.
export const ARSENAL_SEASON_COLS = ['pitcher_ID', 'pitch_code', 'n', 'n_trk', 'speed', 'pfx_x_cm',
  'pfx_z_cm', 'vaa', 'rel_x_cm', 'rel_z_cm',
  'pa', 'ab', 'h', 'b1', 'b2', 'b3', 'hr', 'bb', 'hbp', 'sf', 'so', 'pd_n', 'sw', 'wh', 'ts_n', 'ts_so',
  'rv', 'rv_n', 'o_n', 'o_sw', 'throws'];

// throws 는 players.throw(R·L·NULL)입니다. 구종 구성 보기의 투수 손 고르기가 씁니다.
const SQL = `SELECT ${ARSENAL_SEASON_COLS.slice(0, -1).map((c) => `s.${c}`).join(', ')}, p.throw AS throws `
  + 'FROM pitch_arsenal_season s LEFT JOIN players p ON p.player_id = s.pitcher_ID WHERE s.season = ? '
  + 'ORDER BY s.pitcher_ID, s.pitch_code';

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
