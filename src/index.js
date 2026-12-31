import { createRouter } from './lib/router.js';
import { json, serverError } from './lib/respond.js';
import { withCache } from './lib/cachepolicy.js';
import { withBackend, closeAfterBody, finalizeResponse } from './lib/backend.js';
import { standings } from './routes/standings.js';
import { schedule } from './routes/schedule.js';
import { futures } from './routes/futures.js';
import { leaders } from './routes/leaders.js';
import { teams } from './routes/teams.js';
import { teamRecord } from './routes/teamrecord.js';
import { dashboardStats } from './routes/dashboard.js';
import {
  playersSearch, playerDetail, playerArsenal, playerUsage,
} from './routes/players.js';
import {
  statsSeasons, statsRegulation, statsBatters, statsPitchers,
} from './routes/stats.js';
import { zoneStats } from './routes/zoneStats.js';
import { matchup, opponents } from './routes/matchup.js';
import { playerTunnel, pitchTunnelStats } from './routes/pitchTunnel.js';
import { pitchArsenal } from './routes/pitcharsenal.js';
import { paLog } from './routes/palog.js';
import { batExtra } from './routes/batextra.js';
import { futuresSeasons } from './routes/futuresSeasons.js';
import { dbTables, dbTable, dbTableCsv } from './routes/dbexplorer.js';
import { purgeCache } from './routes/admin.js';
import { jobsStatus } from './routes/jobs.js';
import { opsStorage } from './routes/ops.js';
import { games } from './routes/games.js';
import { roster, rosterMoves } from './routes/roster.js';
import { futuresStandings, futuresLeaders } from './routes/futuresrecord.js';
import { futuresPlayer, futuresSearch } from './routes/futuresplayer.js';
import { logo } from './routes/logo.js';
import { photo } from './routes/photo.js';
import { statsTeamRange } from './routes/teamrange.js';
import { movementAvg } from './routes/movementAvg.js';
import { pitchValues } from './routes/pitchValues.js';
import { pitchTrend } from './routes/pitchTrend.js';
import { plateDiscipline } from './routes/plateDiscipline.js';
import { batterValues } from './routes/batterValues.js';
import { rollingBoard } from './routes/rollingBoard.js';
import { salaryCap } from './routes/salaryCap.js';
import { capContractsRoute } from './routes/capcontracts.js';
import { payValue } from './routes/payvalue.js';
import { salaryForecast } from './routes/salaryforecast.js';
import { depthChart } from './routes/depthchart.js';
import { draft, rosterDeals } from './routes/draftmoves.js';
import { swingTake } from './routes/swingTake.js';
import { war } from './routes/war.js';
import { forecastList, playerForecast } from './routes/forecast.js';
import { warForecastList, playerWarForecast } from './routes/warforecast.js';
import { goodLocation } from './routes/goodLocation.js';
import { trackingCheck } from './routes/trackingCheck.js';
import { futuresLink } from './routes/futuresLink.js';
import {
  wrcSeasons, wrcByStadium, wrcLeaderboard,
  wrcTopChanges, wrcBatter, wrcBatterSearch, wrcDistribution,
} from './routes/wrc.js';

const router = createRouter();

// 원본 api/main.py:78-80 의 루트 응답입니다. 문구를 바꾸지 마십시오.
router.add('GET', '/', () => json({
  message: 'KBO Baseball Analytics API Active',
  version: '1.0.7',
}));

router.add('GET', '/standings', standings);
router.add('GET', '/schedule', schedule);
router.add('GET', '/schedule/futures', futures);
// KBO 사이트를 그때그때 읽던 퓨처스 경로들(일정·순위·개인 기록·선수·검색)은
// 2026-10-14 시행 KBO 이용약관 제14조 차항에 따라 외부 호출 없이 410 을
// 돌려줍니다(src/lib/respond.js 의 kboTosGone). 1군 순위(/standings)는
// 저장된 값을 보내고, 1군 일정(/schedule)도 410 입니다(2026-12-23).
// 퓨처스 순위·개인 기록입니다.
// `/schedule/futures` 보다 뒤에 둬도 경로가 겹치지 않습니다.
router.add('GET', '/futures/standings', futuresStandings);
router.add('GET', '/futures/leaders', futuresLeaders);
// 퓨처스 선수 한 명입니다. 1군 기록이 한 번도 없는 선수는 players 표에
// 아예 없어서 /players/:id 가 404 를 줍니다. 그때 화면이 이리로 옵니다.
// 이름으로 2군 선수를 찾습니다. players 표는 1군 기록에서 만들어서
// 2군 전용 선수가 없습니다. 화면은 우리 검색이 빈손일 때만 부릅니다.
router.add('GET', '/futures/search', futuresSearch);
router.add('GET', '/futures/player/:id', futuresPlayer);
// `/players/:id/news` 는 없앴습니다. 뉴스 수집을 그만두기로 했습니다.
// 1982년까지 선수를 넣으면서 대상이 562명에서 1,745명으로 늘었고,
// 구글 뉴스는 은퇴 선수에게 쓸 만한 결과를 주지 못합니다. 매일 25분을
// 쓰면서 러너 IP 가 걸려 자주 실패하기도 했습니다.
router.add('GET', '/leaders', leaders);
router.add('GET', '/teams', teams);
// 팀 기록실입니다. :id 는 franchise_id 입니다(HT, OB, WO ...).
// 팀 이름은 시대에 따라 바뀌므로 프랜차이즈를 단위로 씁니다.
router.add('GET', '/teams/:id', teamRecord);
router.add('GET', '/dashboard/stats', dashboardStats);
router.add('GET', '/stats/seasons', statsSeasons);
router.add('GET', '/stats/regulation', statsRegulation);
router.add('GET', '/db/tables', dbTables);

// /players/search 를 :id 보다 먼저 등록합니다. 둘 다 2세그먼트라
// 순서가 뒤바뀌면 'search' 가 선수 ID 로 잡힙니다.
router.add('GET', '/players/search', playersSearch);
router.add('GET', '/players/:id', playerDetail);
router.add('GET', '/players/:id/arsenal', playerArsenal);
router.add('GET', '/players/:id/usage', playerUsage);
// 투수의 구종 가치(기대 득점 변화). 매일 pitch_run_value.py 가 MySQL 표에 미리 계산해 둡니다.
router.add('GET', '/players/:id/pitch_values', pitchValues);
// 시즌별 구종 추이(시즌·구종·타자 손·카운트 합계 + 구종 가치). 선수 분석 선 그래프 카드.
router.add('GET', '/players/:id/pitch_trend', pitchTrend);
// 존 칸(Savant 13칸)별 성적입니다(?role=batter 는 타자, 2026-12-30).
router.add('GET', '/players/:id/zones', zoneStats);
// 궤적·비교 구종 오답률(2026-12-30). 표 pitch_tunnel_type·pair 를 읽습니다.
router.add('GET', '/players/:id/tunnel', playerTunnel);
router.add('GET', '/players/:id/pa_log', paLog);
// 상대 전적(타자 대 투수, 2026-12-31). 많이 상대한 선수는 무거운 질의라 엣지에 일주일 둡니다.
router.add('GET', '/players/:id/opponents', opponents);
router.add('GET', '/matchup', matchup);
router.add('GET', '/players/:id/bat_extra', batExtra);
// 선수의 퓨처스(2군) 시즌 기록입니다. 저장된 표만 읽습니다.
router.add('GET', '/players/:id/futures', futuresSeasons);
// 타자 한 명의 wRC+ 예측 카드입니다. 예측 대상이 아니면 빈 목록입니다.
router.add('GET', '/players/:id/forecast', playerForecast);
// 한 선수의 타석·WAR 예측입니다. 예측 대상이 아니면 빈 목록입니다.
router.add('GET', '/players/:id/war-forecast', playerWarForecast);
router.add('GET', '/stats/team_range', statsTeamRange);
// 투수 손별 리그 평균 무브먼트입니다. 선수 분석 무브먼트 카드의 비교 기준입니다.
// 캐시 수명은 라우트가 시즌을 보고 직접 붙입니다(지난 시즌 30일, 올해 하루).
router.add('GET', '/stats/movement_avg', movementAvg);
// 리그 선구(Plate Discipline) 시즌 합계. 매일 pitch_run_value.py 가 미리 계산해 둡니다.
router.add('GET', '/stats/plate_discipline', plateDiscipline);
router.add('GET', '/stats/batter_values', batterValues);
router.add('GET', '/stats/rolling', rollingBoard);
// 경쟁균형세(샐러리캡). 상한·구단 합계는 KBO 보도자료를 손으로 넣은 표, 추정은 players 연봉입니다.
router.add('GET', '/stats/salary_cap', salaryCap);
// 다음 시즌에 걸린 계약. 계약·이적·미계약 FA 표를 읽어 요청 때 구단별로 더합니다.
router.add('GET', '/stats/cap_contracts', capContractsRoute);
// 연봉 효율. 시즌 연봉·계약·WAR 표를 읽어 요청 때 계산합니다.
router.add('GET', '/stats/pay_value', payValue);
// 다음 시즌 연봉 예상. 미리 넣어 둔 예상 표에 발표된 연봉과 이적을 붙입니다.
router.add('GET', '/stats/salary_forecast', salaryForecast);
// 뎁스차트. 자리별 기용과 예측 표를 읽어 요청 때 계산합니다.
router.add('GET', '/stats/depth_chart', depthChart);
// 신인지명과 이적. 손 입력 표와 구단별 WAR 표를 읽어 요청 때 계산합니다.
router.add('GET', '/stats/draft', draft);
router.add('GET', '/stats/roster_deals', rosterDeals);
router.add('GET', '/stats/swing_take', swingTake);
// 수비 제외 WAR. 주간 작업이 미리 계산해 둔 표를 시즌 하나씩 줍니다.
router.add('GET', '/stats/war', war);
// 타자 wRC+ 3년 예측. 병역은 '군 복무'·'미필' 표시만 내보냅니다.
router.add('GET', '/stats/forecast', forecastList);
// 국내 타자의 타석·WAR 3년 예측. 병역 표시는 위와 같습니다.
router.add('GET', '/stats/war-forecast', warForecastList);
// GoodLOC%(좋은 위치 비율). 미리 세어 둔 표를 시즌 하나씩 줍니다.
router.add('GET', '/stats/good_location', goodLocation);
// 측정 점검(데이터 관리)과 퓨처스 연결(아티클). 미리 계산한 표를 읽습니다.
router.add('GET', '/stats/tracking_check', trackingCheck);
router.add('GET', '/stats/futures_link', futuresLink);
router.add('GET', '/stats/batters', statsBatters);
router.add('GET', '/stats/pitchers', statsPitchers);
router.add('GET', '/stats/pitch_arsenal', pitchArsenal);
router.add('GET', '/stats/pitch_tunnel', pitchTunnelStats);
router.add('GET', '/games', games);
// 1군 등록·말소입니다. KBO 는 오늘 것만 보여 줘서 daily 가 매일 쌓습니다.
router.add('GET', '/roster', roster);
router.add('GET', '/roster/moves', rosterMoves);
router.add('GET', '/db/table/:name', dbTable);
router.add('GET', '/db/table/:name/csv', dbTableCsv);
router.add('GET', '/logo/:code', logo);
router.add('GET', '/photo/:id', photo);

router.add('GET', '/wrc/seasons', wrcSeasons);
router.add('GET', '/wrc/by-stadium', wrcByStadium);
router.add('GET', '/wrc/leaderboard', wrcLeaderboard);
router.add('GET', '/wrc/top-changes', wrcTopChanges);
// batter-search 를 batter/:id 보다 먼저 둡니다. 둘 다 3세그먼트입니다.
router.add('GET', '/wrc/batter-search', wrcBatterSearch);
router.add('GET', '/wrc/batter/:id', wrcBatter);
router.add('GET', '/wrc/distribution', wrcDistribution);

// 원본에 없던 관리 엔드포인트입니다. 적재가 끝나면 캐시를 비웁니다.
// POST 로 둡니다. 상태를 바꾸는 일이고, GET 이면 브라우저 프리페치나
// 링크 미리보기가 실수로 부를 수 있습니다.
router.add('POST', '/admin/purge-cache', purgeCache);

// 수집이 마지막으로 언제 돌았는지 알려줍니다. 원본에는 없고, EC2 의
// cron_status.json 정적 파일을 대신합니다.
router.add('GET', '/jobs/status', jobsStatus);
router.add('GET', '/ops/storage', opsStorage);

export default {
  async fetch(request, env, ctx) {
    const backend = withBackend(env);
    try {
      // MySQL 연결이 끊긴 적이 있으면 라우트 응답 대신 503·no-store 입니다
      // (lib/backend.js finalizeResponse).
      const res = finalizeResponse(
        await router.handle(request, backend.env, ctx), backend);
      // Cache-Control 을 여기서 한 번에 붙입니다. 라우트마다 붙이면
      // 빠뜨리기 쉽고, 빠뜨린 곳은 캐시가 안 걸려 DB 를 그대로 읽습니다.
      // 정책은 lib/cachepolicy.js 에 있습니다.
      const cached = withCache(res, new URL(request.url).pathname);
      // 본문을 다 보낸 뒤 MySQL 연결을 닫습니다(lib/backend.js).
      return closeAfterBody(cached, backend.done, ctx);
    } catch (err) {
      ctx.waitUntil(backend.done());
      // 던진 원인이 MySQL 연결이면 500 대신 503·no-store 입니다.
      return finalizeResponse(serverError(err), backend);
    }
  },
};
