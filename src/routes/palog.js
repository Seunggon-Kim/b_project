// 타자의 시즌 타석 결과입니다(2026-12-19).
//
// 선수 분석 Percentile Rankings 카드의 '롤링' 탭(Savant Rolling xwOBA 모양)이
// 부릅니다. 최근 N타석 wOBA·OPS 는 화면이 셉니다(js/player-analytics/rolling.js).
//
//     GET /players/52605/pa_log?season=2024
//     → { player_id, season, days: [[0, 20240323], [2, 20240324], …], codes: "1KHBX…" }
//
// codes 는 정규시즌 타석을 순서대로 한 글자씩 적은 글자입니다. days 는 경기 날짜가
// 바뀌는 자리(타석 순번, 날짜)만 적어 응답을 줄입니다. 한 시즌 약 600타석입니다.
//
// 글자: 1 1루타 · 2 2루타 · 3 3루타 · H 홈런 · B 볼넷(고의4구 포함) · P 몸에 맞는 볼 ·
// F 희생플라이 · K 삼진(타수) · O 그 밖의 타수(범타·실책·야수선택 등) ·
// X 타수도 wOBA 분모도 아닌 타석(희생번트·타격방해).
import { json, dbError } from '../lib/respond.js';
import { regularSeasonSql } from '../lib/gametype.js';
import { seasonDateRange } from '../lib/pbpseasons.js';
import { robustPlayerLookup } from './players.js';

// 타석 결과 분류입니다. 선수 분석 '시즌별 구종 추이'(routes/pitchTrend.js)와 글자 그대로
// 같아야 합니다(test/palog.test.js 가 대조).
const B1 = ['안타', '내야안타', '번트 안타'];
const BB = ['볼넷', '고의4구', '자동 고의4구', '고의 4구', '자동 고의 4구'];
const SO = ['삼진', '낫아웃 출루', '낫아웃 다른 주자 수비'];
const HBP = ['몸에 맞는 볼', '몸에 맞는 공'];
const SF = ['희생플라이', '희생플라이 실책'];
const SAC = ['희생번트', '희생번트 실책', '희생번트 야수선택', '희생플라이', '희생플라이 실책'];
const CI = ['타격방해'];
export const PA_LISTS = { B1, BB, SO, HBP, SF, SAC, CI };

const CODE = new Map();
B1.forEach((r) => CODE.set(r, '1'));
CODE.set('2루타', '2');
CODE.set('3루타', '3');
CODE.set('홈런', 'H');
BB.forEach((r) => CODE.set(r, 'B'));
HBP.forEach((r) => CODE.set(r, 'P'));
// 희생번트·타격방해는 X, 희생플라이는 F 입니다(SAC 에 희생플라이도 들어 있어 F 를 나중에 둠).
SAC.concat(CI).forEach((r) => CODE.set(r, 'X'));
SF.forEach((r) => CODE.set(r, 'F'));
SO.forEach((r) => CODE.set(r, 'K'));

/** 타석 결과 한 개의 글자입니다. 목록에 없는 결과는 타수(O)입니다. */
export function codeOf(result) {
  return CODE.get(result) || 'O';
}

const SQL = `SELECT pbp.game_date AS game_date, pbp.pa_result AS pa_result
  FROM play_by_play pbp
  WHERE pbp.batter_ID = ? AND pbp.game_date >= ? AND pbp.game_date < ?
  AND ${regularSeasonSql('pbp')}
  AND pbp.pa_result IS NOT NULL AND pbp.pa_result <> ''
  ORDER BY pbp.pbp_id`;

export async function paLog(request, env, ctx, params) {
  const raw = new URL(request.url).searchParams.get('season') || '';
  if (!/^\d{4}$/.test(raw)) return json({ detail: 'season 은 네 자리 연도입니다' }, 400);
  const season = Number(raw);
  try {
    const db = env.MYSQL;
    const player = await robustPlayerLookup(db, params.id);
    if (!player) return json({ detail: 'Player not found' }, 404);
    const range = seasonDateRange(season);
    const { results } = await db.prepare(SQL)
      .bind(Number(player.player_id), range.from, range.to).all();
    let codes = '';
    const days = [];
    let last = null;
    (results || []).forEach((r, i) => {
      const d = Number(r.game_date);
      if (d !== last) { days.push([i, d]); last = d; }
      codes += codeOf(r.pa_result);
    });
    return json({ player_id: params.id, season, days, codes });
  } catch (err) {
    return dbError(err);
  }
}
