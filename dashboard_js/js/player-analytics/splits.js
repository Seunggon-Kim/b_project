/*
 * 선수 분석 '구종별 성적' 카드입니다(1군 투수, 2027-01-01). 요인 통계의 같은 탭과 계산·모양이 같습니다.
 * 작은 숫자는 같은 손 KBO 투수의 같은 구간 값이고, 색은 그 값과의 차이입니다(빨강=투수에게 좋음).
 * 무브먼트 지도는 한 투수의 공으로는 칸마다 타석이 너무 적어 두지 않습니다.
 */
(function (root) {
  'use strict';
  const PA = root.PlayerAnalytics = root.PlayerAnalytics || {};
  const S = root.TeamStats.splits;
  const VIEWS = [['band', '구간별'], ['year', '연도별'], ['order', '투구 순서']];
  const KBO = { R: 'KBO 우투수 평균', L: 'KBO 좌투수 평균' };

  /** 투수가 던진 구종(많은 순)과, 고른 구종을 던진 시즌(최근부터)입니다. */
  function choices(P, type) {
    const n = {}, seasons = new Set();
    P.v.forEach(function (r) { n[r[1]] = (n[r[1]] || 0) + (r[4] || 0); });
    const types = Object.keys(n).sort((a, b) => n[b] - n[a]), t = n[type] ? type : types[0];
    P.v.forEach(function (r) { if (r[1] === t) seasons.add(r[0]); });
    return { types: types, type: t, seasons: [...seasons].sort((a, b) => b - a) };
  }

  /** 카드 안쪽 전체(고르기 줄, 제목, 표, 주석)입니다. st 의 구종·시즌은 그 투수에게 있는 값으로 맞춥니다. */
  function html(P, D, st) {
    const c = choices(P, st.type);
    st.type = c.type;
    if (!c.seasons.includes(st.season)) st.season = c.seasons[0];
    const name = S.nameOf(st.type), when = `${st.season} 시즌 ${name}`, cut = S.CUTS[st.cut][0], m = S.metric(st.metric)[1], kbo = KBO[P.hand] || 'KBO 평균';
    const year = st.view === 'year', order = st.view === 'order', x = !order && st.cut === 'x' ? S.X_NOTE : '';
    const bar = S.groupHtml('view', VIEWS, st.view) + (order ? '' : S.groupHtml('cut', S.cutItems(), st.cut))
      + S.selectHtml('type', '구종', c.types.map(t => [t, S.nameOf(t)]), st.type) + (year ? '' : S.selectHtml('season', '시즌', c.seasons.map(y => [y, y]), st.season))
      + (order ? '' : S.selectHtml('side', '타자', S.SIDES, st.side)) + (year ? S.selectHtml('metric', '지표', S.metricItems(), st.metric) : '');
    const wrap = (title, sub, body, foot) => `<div class="spl-bar">${bar}</div><h4>${S.title(title)}</h4>${S.text('spl-sub', sub)}${order ? '' : S.legend('투수에게 나쁨', '투수에게 좋음')}${body}${S.text('spl-foot', foot)}`;
    if (order) {
      return wrap(`${when} 투구 순서별 구속과 무브먼트`, ['한 경기에서 몇 번째로 던진 공인지로 나눴습니다.', '굵은 숫자는 같은 경기 첫 15구와의 차이입니다.', `작은 숫자는 ${kbo.replace(' 평균', '')}의 평균 차이입니다.`],
        S.orderTable(S.orderRows(P.o, st.season, st.type, '', true), S.orderRows(D.o, st.season, st.type, P.hand)),
        ['모든 구종을 함께 세어 순서를 매깁니다.', `${S.MIN_ORDER}구가 안 되면 흐리게 적습니다.`, S.X_NOTE]);
    }
    const o = { season: st.season, seasons: D.seasons, cut: st.cut, edges: D.edges[st.type][st.cut], weights: D.weights, metric: st.metric,
      data: S.sum(P[st.cut], st.type, '', st.side, true), league: S.sum(D[st.cut], st.type, P.hand, st.side) };
    if (year) {
      return wrap(`연도별 ${name} ${cut} 구간별 ${m}`, [`색은 그해 같은 구간의 ${kbo}과의 차이입니다.`, x], S.yearTable(o), [`${S.MIN_PLAYER}타석이 안 되는 칸은 비워 둡니다.`]);
    }
    return wrap(`${when} ${cut} 구간별 성적`, ['지표 이름을 누르면 그 열에 색이 들어갑니다.', `작은 숫자는 같은 구간의 ${kbo}이고 색은 그 평균과의 차이입니다.`, x], S.bandTable(o),
      ['타율, 장타율, wOBA, 삼진%는 그 공으로 끝난 타석으로 계산합니다.', 'RV/100은 공 100개당 득점 가치이고 실점을 막으면 +입니다.', `${S.MIN_PLAYER}타석이 안 되면 흐리게 적습니다.`]);
  }

  let token = 0, now = null;
  const st = { view: 'band', cut: 'v', type: '', season: 0, side: '', metric: 'whiff' };
  function hide(section) { token++; section.classList.add('hidden'); }
  /** 투수를 고를 때마다 부릅니다. 기록이 없거나 파일을 못 받으면 카드를 숨깁니다. */
  async function show(section, id) {
    hide(section);
    const mine = token, el = section.querySelector('.spl-body');
    const [P, D] = await Promise.all([S.load(`p/${encodeURIComponent(id)}.json`), S.load('league.json')]);
    if (mine !== token || !P || !D || !P.v || !P.v.length) return;   // 그사이 다른 선수를 골랐을 때도 여기서 멈춥니다.
    now = [P, D];
    Object.assign(st, { type: '', season: D.seasons[D.seasons.length - 1], side: '' });
    const draw = function () { el.innerHTML = html(now[0], now[1], st); S.reveal(el); };
    if (!el.dataset.ready) { el.dataset.ready = '1'; S.control(el, st, draw); }
    section.classList.remove('hidden');
    draw();
  }

  PA.splits = { choices, html, show, hide };
})(typeof window === 'undefined' ? globalThis : window);
