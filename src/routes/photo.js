import { json } from '../lib/respond.js';

/**
 * 선수 사진입니다(2026-12-18).
 *
 * `player_photos` 표의 BLOB 을 받은 바이트 그대로 내보냅니다. 팀 로고
 * (routes/logo.js)와 같은 모양이고, 캐시는 lib/cachepolicy.js 의 STATIC_LONG
 * (7일)입니다. 같은 사진은 엣지에서 나가므로 DB 를 한 번만 읽습니다.
 *
 * 네이버 사진 주소를 화면이 직접 쓰지 못해(다른 사이트에서 온 요청에 403) 받아
 * 둔 것입니다(data_collection/naver_player_photos.py).
 *
 * 사진을 바로 내려야 하면 Worker 변수 PLAYER_PHOTOS 를 'off' 로 바꿉니다. 그러면
 * DB 를 읽지 않고 모두 404 이고, 화면은 '사진 없음' 그림을 씁니다. 엣지에 남은
 * 사진은 POST /admin/purge-cache 로 비웁니다.
 */
export async function photo(request, env, ctx, params) {
  const id = String(params.id || '');
  // 선수 ID 는 숫자입니다(INT UNSIGNED). 그 밖의 글자는 DB 에 묻지 않습니다.
  if (env.PLAYER_PHOTOS === 'off' || !/^\d{1,9}$/.test(id)) {
    return json({ detail: 'photo not found' }, 404);
  }

  const row = await env.MYSQL
    .prepare('SELECT mime, image FROM player_photos WHERE player_id = ?')
    .bind(Number(id))
    .first();

  if (!row || !row.image) return json({ detail: 'photo not found' }, 404);

  // 어댑터는 BLOB 을 D1 처럼 숫자 배열로 줍니다(lib/mysqldb.js shape). 다시 인코딩하지 않습니다.
  const body = Array.isArray(row.image) ? new Uint8Array(row.image) : row.image;
  return new Response(body, {
    headers: {
      'content-type': row.mime,
      'access-control-allow-origin': '*',
    },
  });
}
