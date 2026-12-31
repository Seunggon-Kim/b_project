// src/lib/tos.js
// KBO 이용약관(2026-10-14 시행 제14조) 때문에 공개 화면에서 뺀 표 이름입니다.
// 데이터 탐색(routes/dbexplorer.js)과 저장소 현황(lib/opsstorage.js)이 같은 목록을 씁니다.
// JSON 을 import 하지 않아 node:test 가 직접 읽을 수 있습니다.

export const KBO_TOS_HIDDEN_TABLES = new Set([
  'futures_games', 'futures_season_stats', 'futures_teams', 'kbo_roster', 'kbo_roster_moves',
  // 퓨처스 기록으로 만든 표입니다(2026-12-31). 글 화면은 GET /stats/futures_link 로 필요한 칸만 받습니다.
  'futures_link_season',
]);

// 약관과 상관없이 데이터 탐색에서만 빼는 표입니다(2026-12-18). 저장소 현황에는 그대로 보입니다.
// player_photos 는 선수 사진 BLOB 이라 표 보기가 이미지 바이트를 숫자 배열로 쏟아 내고
// 볼 것도 없습니다. 사진은 GET /photo/:id(routes/photo.js)로 봅니다.
// player_military 는 병역 자료입니다. 화면에는 '군 복무'·'미필' 표시만 나갑니다(routes/forecast.js).
// tracking_pitcher_shift 는 투수마다 최근 변화를 적은 표입니다. 선수 이름을 공개할지 정할 때까지 뺍니다.
export const EXPLORER_HIDDEN_TABLES = new Set(['player_photos', 'player_military', 'tracking_pitcher_shift']);
