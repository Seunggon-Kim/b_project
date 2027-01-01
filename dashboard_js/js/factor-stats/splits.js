/*
 * 요인 통계 '구종별 성적' 탭입니다(2027-01-01). 한 번에 하나씩(구간별, 연도별, 무브먼트 지도) 보입니다.
 * 투구 순서별 표는 투수마다 구속이 달라 리그로 묶으면 오해하기 쉬워 선수 분석에만 둡니다(evan).
 * 계산과 표는 js/stats/splits.js 가 하고, 여기서는 고른 조건으로 화면을 채웁니다.
 */
(function (root) {
  'use strict';
  const S = root.TeamStats.splits;
  const VIEWS = [['band', '구간별'], ['year', '연도별'], ['map', '무브먼트 지도']];
  const HANDS = [['', '전체'], ['R', '우투수'], ['L', '좌투수']];
  const LEGEND = S.legend('타자에게 유리', '투수에게 유리');

  /** 고르기 줄입니다. 보기마다 쓰는 것만 둡니다. */
  function bar(st, seasons) {
    const has = (...v) => v.includes(st.view);
    return S.groupHtml('view', VIEWS, st.view) + (has('band', 'year') ? S.groupHtml('cut', S.cutItems(), st.cut) : '')
      + S.selectHtml('type', '구종', S.TYPES.map(t => [t, S.nameOf(t)]), st.type)
      + (has('year') ? '' : S.selectHtml('season', '시즌', seasons.slice().reverse().map(y => [y, y]), st.season))
      + S.selectHtml('hand', '투수', HANDS, st.hand) + S.selectHtml('side', '타자', S.SIDES, st.side)
      + (has('year', 'map') ? S.selectHtml('metric', '지표', S.metricItems(), st.metric) : '');
  }

  /** 제목, 설명, 본문, 주석입니다. 지도는 너비를 알아야 해서 자리만 둡니다. */
  function view(st, D) {
    const name = S.nameOf(st.type), when = `${st.season} 시즌 ${name}`, cut = S.CUTS[st.cut][0], m = S.metric(st.metric)[1], x = st.cut === 'x' ? S.X_NOTE : '';
    const card = (title, sub, body, foot) => `<section class="spl-card"><h2>${S.title(title)}</h2>${S.text('spl-sub', sub)}${LEGEND}${body}${S.text('spl-foot', foot)}</section>`;
    if (st.view === 'map') {
      return card(`${when} 무브먼트별 ${m}`, ['세로는 수직, 가로는 수평 무브먼트(cm)입니다.', '칸을 누르면 그 칸의 성적이 나옵니다.'],
        '<div class="spl-map"><figure></figure><aside aria-live="polite"></aside></div>',
        [`색은 ${name} 전체와의 차이입니다.`, `점만 있는 칸은 ${S.MIN_LEAGUE}타석 미만입니다.`, '공이 아주 적은 칸은 그리지 않습니다.']);
    }
    const o = { season: st.season, seasons: D.seasons, cut: st.cut, edges: D.edges[st.type][st.cut], data: S.sum(D[st.cut], st.type, st.hand, st.side), weights: D.weights, metric: st.metric };
    if (st.view === 'year') {
      return card(`연도별 ${name} ${cut} 구간별 ${m}`, [`색은 그해 ${name} 전체와의 차이입니다.`, x], S.yearTable(o),
        [`${S.MIN_LEAGUE}타석이 안 되는 칸은 비워 둡니다.`, '2016년은 무브먼트가 절반쯤 비어 있어 뺐습니다.']);
    }
    return card(`${when} ${cut} 구간별 성적`, ['지표 이름을 누르면 그 열에 색이 들어갑니다.', `색은 ${name} 전체와의 차이입니다.`, x], S.bandTable(o),
      ['타율, 장타율, wOBA, 삼진%는 그 공으로 끝난 타석으로 계산합니다.', 'RV/100은 공 100개당 득점 가치이고 실점을 막으면 +입니다.', `${S.MIN_LEAGUE}타석이 안 되면 흐리게 적습니다.`]);
  }

  /** 탭을 처음 열 때 한 번 부릅니다. 받지 못하면 안내를 남기고, 탭을 다시 열면 다시 받습니다. */
  async function mount(el) {
    if (el.dataset.state) return;
    el.dataset.state = 'loading';
    el.innerHTML = '<p class="spl-none">불러오는 중…</p>';
    const D = await S.load('league.json');
    if (!D) {
      el.innerHTML = '<p class="spl-none">자료를 불러오지 못했습니다. 잠시 뒤 이 탭을 다시 눌러 주세요.</p>';
      delete el.dataset.state;
      return;
    }
    el.dataset.state = 'ready';
    const st = { view: 'band', cut: 'v', type: 'FF', season: D.seasons[D.seasons.length - 1], hand: '', side: '', metric: 'whiff', pick: null };
    let width = 0;
    function drawMap() {
      const fig = el.querySelector('figure'), side = el.querySelector('aside'), type = st.type;
      if (!fig) return;
      const fill = function (rows) {
        const map = S.cells(rows, st.season, st.hand, st.side), w = D.weights[st.season];
        if (!map.list.some(c => S.cellId(c) === st.pick)) st.pick = map.top && S.cellId(map.top);
        fig.innerHTML = S.mapSvg({ map: map, w: w, metric: st.metric, width: Math.max(280, fig.clientWidth), pick: st.pick });
        side.innerHTML = S.cellCard(map, w, st.pick);
      };
      if (maps[type]) { fill(maps[type]); return; }
      fig.innerHTML = '<p class="spl-none">불러오는 중…</p>';
      S.load(`map_${type}.json`).then(function (rows) {
        if (rows) maps[type] = rows;
        if (!fig.isConnected) return;              // 그사이 다른 조건을 골랐습니다.
        if (rows) fill(rows); else fig.innerHTML = '<p class="spl-none">지도 자료를 불러오지 못했습니다. 잠시 뒤 다시 눌러 주세요.</p>';
      });
    }
    const maps = {};
    function draw() {
      el.innerHTML = `<div class="spl-bar">${bar(st, D.seasons)}</div>${view(st, D)}`;
      drawMap();
      S.reveal(el);
      width = el.clientWidth;
    }
    S.control(el, st, draw);
    root.addEventListener('resize', function () { if (el.clientWidth && el.clientWidth !== width) draw(); });
    draw();
  }

  root.FactorSplits = { VIEWS, bar, view, mount };
})(typeof window === 'undefined' ? globalThis : window);
