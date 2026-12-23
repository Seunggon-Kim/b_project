import { json, dbError } from '../lib/respond.js';

// 1군 팀 순위입니다. team_season_rank 에 저장된 가장 최근 시즌을 보냅니다.
//
// 예전에는 KBO 기록실, 그다음에는 네이버 스포츠 API 를 그때그때 읽었습니다.
// KBO 는 이용약관(2026-10-14 시행)이 자동 수집을 금지하고, 네이버는 2026-10-23
// 부터 답하지 않는 데다 robots.txt 가 자동 수집을 허용하지 않습니다. 화면이
// 답 없는 네이버를 8초씩 기다리던 것도 이때 없앴습니다(2026-12-23).

// 원본 api/main.py:1399-1402 의 _KBO_TEAM_CODE 입니다.
// KBO 표기명 -> 대시보드 엠블럼 코드(assets/logos/{code}.png).
export const KBO_TEAM_CODE = {
  LG: 'LG', KT: 'KT', 두산: 'OB', 삼성: 'SS', KIA: 'HT',
  롯데: 'LT', SSG: 'SK', NC: 'NC', 키움: 'WO', 한화: 'HH',

  // 옛 이름입니다. 1982~2014 기록을 넣으면서 필요해졌습니다.
  //
  // 프랜차이즈 코드는 그대로라 로고 파일도 그대로 씁니다(MBC 는
  // LG.png, 해태는 HT.png). 이름만 그 시즌 것으로 다릅니다.
  //
  // 이게 없으면 홈 화면 개인 순위에서 옛 시즌을 골랐을 때 코드가
  // 빈 문자열이 되어 **로고가 조용히 안 나옵니다.** 오류가 아니라
  // 그냥 안 보이는 종류입니다.
  //
  // 변천은 KBO 기록실 드롭다운에서 읽었습니다
  // (migration/teams_by_season.json).
  MBC: 'LG',                              // 1982~1989, 이후 LG
  OB: 'OB',                               // 1982~1998, 이후 두산
  해태: 'HT',                              // 1982~2000, 이후 KIA
  빙그레: 'HH',                            // 1986~1993, 이후 한화
  SK: 'SK',                               // 2000~2020, 이후 SSG
  우리: 'WO', 히어로즈: 'WO', 넥센: 'WO',    // 2008~2018, 이후 키움

  // 해체팀 둘입니다. 현대 로고는 KBO CDN 에 남아 있어 받아 두었고,
  // 쌍방울은 어디에도 없어 이름만 나옵니다.
  삼미: 'HD', 청보: 'HD', 태평양: 'HD', 현대: 'HD',  // 1982~2007
  쌍방울: 'SB',                                    // 1991~1999
};

// 숫자를 예전 KBO 표의 글자 모양으로 씁니다. 없으면 빈 문자열입니다.
function numText(v) {
  return v === null || v === undefined || v === '' ? '' : String(Number(v));
}

/**
 * 저장해 둔 정규시즌 순위(team_season_rank)를 화면 모양으로 바꿉니다.
 *
 * 매일 작업(naver_team_ranks.py)이 채운 표입니다. franchise_id 가 로고
 * 코드와 같습니다. 연속 기록은 표에 없어 비워 둡니다.
 */
export function storedStandings(rows) {
  return (rows || [])
    .filter((r) => r && r.franchise_id && Number.isFinite(Number(r.rank)))
    .map((r) => ({
      rank: Number(r.rank),
      team: r.team_name,
      code: r.franchise_id,
      games: numText(r.games),
      wins: numText(r.wins),
      losses: numText(r.losses),
      draws: numText(r.draws),
      pct: r.pct === null || r.pct === undefined ? '' : String(r.pct),
      gb: r.gb === null || r.gb === undefined ? '' : String(r.gb),
      last10: '',
      streak: '',
    }))
    .sort((a, b) => a.rank - b.rank || a.code.localeCompare(b.code));
}

// 저장된 순위 중 가장 최근 시즌입니다. 표가 비었거나 DB 가 없으면 null 입니다.
async function latestStored(env) {
  if (!env || !env.MYSQL) return null;
  const { results } = await env.MYSQL.prepare(`
    SELECT r.season, r.franchise_id, r.team_name, r.rank, r.games,
           r.wins, r.losses, r.draws, r.pct, r.gb
      FROM team_season_rank r
     WHERE r.season = (SELECT MAX(m.season) FROM team_season_rank m)`).all();
  const teams = storedStandings(results);
  return teams.length ? { season: Number(results[0].season), teams } : null;
}

/**
 * 저장된 순위를 돌려줍니다. stored=true 와 season 은 화면이 어느 시즌의 저장된
 * 기록인지 적는 데 씁니다. 순위가 없거나 DB 를 못 읽으면 503 입니다(캐시 안 함).
 */
export async function standings(request, env) {
  try {
    const saved = await latestStored(env);
    if (!saved) throw new Error('저장된 순위가 없습니다.');
    return json({
      count: saved.teams.length,
      teams: saved.teams,
      source: 'team_season_rank',
      stored: true,
      season: saved.season,
    });
  } catch (err) {
    return dbError(err, {
      count: 0, teams: [], error: String(err && err.message ? err.message : err),
    });
  }
}
