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

  // 고르기 줄은 옆 탭(파크 팩터, 득점 기대값)과 같은 카드·단추·선택 칸(css/stats.css)을 씁니다.
  const group = (key, items, on) => `<div class="ctrl-group fs-pick" role="group">${items.map(x => `<button type="button" class="tabbtn${x[0] === on ? ' active' : ''}" data-spl="${key}" data-v="${x[0]}" aria-pressed="${x[0] === on}">${x[1]}</button>`).join('')}</div>`;
  const select = (key, label, items, on) => `<div class="ctrl-group">${S.selectHtml(key, `<strong>${label}</strong>`, items, on).replace('<select ', '<select class="input" ')}</div>`;

  /** 고르기 줄입니다. 보기마다 쓰는 것만 둡니다. */
  function bar(st, seasons) {
    const has = (...v) => v.includes(st.view);
    return group('view', VIEWS, st.view) + (has('band', 'year') ? group('cut', S.cutItems(), st.cut) : '')
      + select('type', '구종', S.TYPES.map(t => [t, S.nameOf(t)]), st.type)
      + (has('year') ? '' : select('season', '시즌', seasons.slice().reverse().map(y => [y, y]), st.season))
      + select('hand', '투수', HANDS, st.hand) + select('side', '타자', S.SIDES, st.side)
      + (has('year', 'map') ? select('metric', '지표', S.metricItems(), st.metric) : '');
  }

  /** 제목, 설명, 본문, 주석입니다. 지도는 너비를 알아야 해서 자리만 둡니다. */
  function view(st, D) {
    const name = S.nameOf(st.type), when = `${st.season} 시즌 ${name}`, cut = S.CUTS[st.cut][0], m = S.metric(st.metric)[1], x = st.cut === 'x' ? S.X_NOTE : '';
    const card = (title, sub, body, foot) => `<section class="spl-card"><h2>${S.title(title)}</h2>${S.text('spl-sub', sub)}${st.view === 'map' || S.colored(body) ? LEGEND : ''}${body}${S.text('spl-foot', foot)}</section>`;
    if (st.view === 'map') {
      return card(`${when} 무브먼트별 ${m}`, ['세로는 수직, 가로는 수평 무브먼트(cm)입니다.', '칸을 누르면 그 구간의 성적이 나옵니다.'],
        '<div class="spl-map"><figure></figure><aside aria-live="polite"></aside></div>',
        [`색은 ${name} 전체와의 차이입니다.`, `${S.fewText(st.metric)} 미만인 칸은 숫자를 흐리게 적고 색을 넣지 않습니다.`, '공이 아주 적은 칸은 그리지 않습니다.']);
    }
    const o = { season: st.season, seasons: D.seasons, cut: st.cut, edges: D.edges[st.type][st.cut], data: S.sum(D[st.cut], st.type, st.hand, st.side), weights: D.weights, metric: st.metric };
    if (st.view === 'year') {
      return card(`연도별 ${name} ${cut} 구간별 ${m}`, [`색은 그해 ${name} 전체와의 차이입니다.`, x], S.yearTable(o),
        [`${S.fewText(st.metric)} 미만인 칸은 숫자를 흐리게 적고 색을 넣지 않습니다.`, '2016년은 무브먼트가 절반쯤 비어 있어 뺐습니다.']);
    }
    return card(`${when} ${cut} 구간별 성적`, ['지표 이름을 누르면 그 열에 색이 들어갑니다.', `색은 ${name} 전체와의 차이입니다.`, x], S.bandTable(o),
      ['타율, 장타율, wOBA, 삼진%는 그 공으로 끝난 타석만 모아 계산합니다.', 'RV/100은 공 100개당 득점 가치이고 실점을 막으면 +입니다.', `${S.MIN_LEAGUE}타석이 안 되는 줄은 흐리게 적습니다.`]);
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
    // 휴대폰에서는 5cm 칸이 글자보다 좁아 10cm 로 묶습니다.
    const makeMap = (rows, w) => ({ map: S.cells(rows, st.season, st.hand, st.side, { size: w < S.NARROW ? S.WIDE_CELL : S.CELL }), w: D.weights[st.season] });
    function draw() {
      el.innerHTML = `<div class="card ctrl-card"><div class="card-body ctrl-bar">${bar(st, D.seasons)}</div></div>${view(st, D)}`;
      S.drawMap(el, st, `map_${st.type}.json`, makeMap);
      S.reveal(el);
      width = el.clientWidth;
    }
    S.control(el, st, draw);
    root.addEventListener('resize', function () { if (el.clientWidth && el.clientWidth !== width) draw(); });
    draw();
  }

  root.FactorSplits = { VIEWS, bar, view, mount };
})(typeof window === 'undefined' ? globalThis : window);
