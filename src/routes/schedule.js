import { naverGone } from '../lib/respond.js';

/**
 * KBO 경기 일정/결과입니다. 네이버 스포츠를 그때그때 읽던 경로라 껐습니다
 * (2026-12-23). 외부를 부르지 않고 410 을 돌려줍니다.
 */
export async function schedule() {
  return naverGone();
}
