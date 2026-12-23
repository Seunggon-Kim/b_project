// FastAPI 와 같은 형태의 JSON 응답을 만듭니다.
//
// 골든 비교가 본문을 바이트가 아니라 파싱된 값으로 대조하므로 키 순서는
// 상관없습니다. 다만 content-type 이 다르면 requests 가 .json() 을 실패해
// 비교 자체가 어긋나므로 charset 까지 맞춥니다.

export function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      // 원본 api/main.py 의 CORSMiddleware(allow_origins=["*"]) 와 같게 둡니다.
      'access-control-allow-origin': '*',
    },
  });
}

/**
 * 원본은 최상위 예외 핸들러가 500 과 함께 detail 을 돌려줍니다.
 * 다만 외부 연동 엔드포인트들은 자체 try/catch 로 200 + error 필드를
 * 내보냅니다. 그 차이를 그대로 유지해야 골든 비교가 통과합니다.
 */
export function serverError(err) {
  return json({ detail: String(err && err.message ? err.message : err) }, 500);
}

/**
 * KBO 사이트(koreabaseball.com)를 그때그때 읽던 경로입니다. 410 을 돌려주고
 * 캐시하지 않습니다.
 *
 * 2026-10-14 시행 KBO 이용약관 제14조 차항(크롤링 등 자동화 수집 금지,
 * 재배포 금지)에 따라 외부 호출 없이 제공을 멈췄습니다.
 */
export const KBO_TOS_MESSAGE = 'KBO 이용약관(2026-10-14 시행)에 따라 제공을 중단했습니다.';

function gone(message) {
  const res = json({ error: message }, 410);
  res.headers.set('cache-control', 'no-store');
  return res;
}

export function kboTosGone() {
  return gone(KBO_TOS_MESSAGE);
}

/**
 * 네이버 스포츠를 그때그때 읽던 경로입니다(2026-12-23 에 끔). 네이버가 답하지
 * 않고, robots.txt 도 자동 수집을 허용하지 않습니다.
 */
export const NAVER_STOP_MESSAGE = '네이버 스포츠에서 자료를 받지 않기로 해 제공을 중단했습니다.';

export function naverGone() {
  return gone(NAVER_STOP_MESSAGE);
}

/**
 * DB 를 못 읽은 경우입니다. 503 으로 돌려주고 캐시하지 않습니다.
 *
 * 200 으로 내보내면 엣지가 한 시간(+하루 stale) 동안 이 실패를 보여 줍니다.
 * 본문은 라우트가 원래 내던 모양을 그대로 넘길 수 있습니다(화면이 error
 * 필드를 읽는 곳이 있습니다).
 */
export function dbError(err, body = null) {
  const res = json(body || { detail: String(err && err.message ? err.message : err) }, 503);
  res.headers.set('cache-control', 'no-store');
  return res;
}
