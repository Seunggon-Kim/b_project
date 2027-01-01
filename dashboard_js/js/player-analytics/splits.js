/*
 * 선수 분석 '구종별 성적' 카드입니다(1군 투수, 2027-01-01). 요인 통계의 같은 탭과 계산·모양이 같습니다.
 * 작은 숫자는 같은 손 KBO 투수의 같은 구간(순서) 값이고(지도에서는 던지지 않은 칸에만), 색은 그 값과의 차이입니다(빨강=투수에게 좋음).
 * 무브먼트 지도는 5cm 칸이고 10cm 로 바꿀 수 있습니다(타석 지표는 5cm 칸이면 기록이 적습니다). 처음에는 전체 시즌을 더해 보입니다(evan).
 */
(function (root) {
  'use strict';
  const PA = root.PlayerAnalytics = root.PlayerAnalytics || {};
  const S = root.TeamStats.splits;
  const VIEWS = [['band', '구간별'], ['year', '연도별'], ['map', '무브먼트 지도'], ['order', '투구 순서']];
  const SIZES = [['5', '5cm 칸'], ['10', '10cm 칸']];
  const KBO = { R: 'KBO 우투수', L: 'KBO 좌투수' };

  /** 투수가 던진 구종(많은 순)과, 고른 구종을 던진 시즌(최근부터)입니다. */
  function choices(P, type) {
    const n = {}, seasons = new Set();
    P.v.forEach(function (r) { n[r[1]] = (n[r[1]] || 0) + (r[4] || 0); });
    const types = Object.keys(n).sort((a, b) => n[b] - n[a]), t = n[type] ? type : types[0];
    P.v.forEach(function (r) { if (r[1] === t) seasons.add(r[0]); });
    return { types: types, type: t, seasons: [...seasons].sort((a, b) => b - a) };
  }
  /** 던진 시즌의 가중치만 남깁니다. '전체'의 KBO 평균도 이 시즌만 더합니다. */
  const pickWeights = (D, seasons) => Object.fromEntries(seasons.map(y => [y, D.weights[y]]));

  /** 카드 안쪽 전체(고르기 줄, 제목, 본문, 주석)입니다. st 의 구종·시즌은 그 투수에게 있는 값으로 맞춥니다. 지도는 자리만 둡니다. */
  function html(P, D, st) {
    const c = choices(P, st.type), year = st.view === 'year', order = st.view === 'order', map = st.view === 'map';
    const key = map ? 'mapSeason' : 'season';       // 지도는 처음에 전체 시즌이라 따로 기억합니다.
    st.type = c.type;
    if (st[key] !== S.ALL && !c.seasons.includes(st[key])) st[key] = map ? S.ALL : c.seasons[0];
    const season = st[key], name = S.nameOf(st.type), when = `${season === S.ALL ? '전체' : season} 시즌 ${name}`, cut = S.CUTS[st.cut][0], m = S.metric(st.metric)[1], who = KBO[P.hand] || 'KBO', kbo = who + ' 평균';
    const x = !order && !map && st.cut === 'x' ? S.X_NOTE : '', pooled = !year && season === S.ALL ? 'KBO 평균도 이 투수가 이 구종을 던진 시즌만 모아 계산합니다.' : '';
    const bar = S.groupHtml('view', VIEWS, st.view) + (order || map ? '' : S.groupHtml('cut', S.cutItems(), st.cut))
      + S.selectHtml('type', '구종', c.types.map(t => [t, S.nameOf(t)]), st.type) + (year ? '' : S.selectHtml(key, '시즌', [[S.ALL, '전체']].concat(c.seasons.map(y => [y, y])), season))
      + S.selectHtml('side', '타자', S.SIDES, st.side) + (year || map ? S.selectHtml('metric', '지표', S.metricItems(), st.metric) : '')
      + (map ? `<span class="spl-wide">${S.groupHtml('cell', SIZES, st.cell)}</span>` : '');   // 휴대폰은 늘 10cm 라 단추를 숨깁니다.
    const wrap = (title, sub, body, foot) => `<div class="spl-bar">${bar}</div><h4>${S.title(title)}</h4>${S.text('spl-sub', sub)}${map || S.colored(body) ? S.legend('투수에게 나쁨', '투수에게 좋음') : ''}${body}${S.text('spl-foot', foot)}`;
    if (map) {
      return wrap(`${when} 무브먼트별 ${m}`, ['세로는 수직, 가로는 수평 무브먼트(cm)입니다.', '굵은 선 안이 이 투수가 주로 던진 곳입니다.', `선 밖의 작은 숫자는 ${kbo}입니다.`, '선 안의 색은 이 투수의 값이 그 평균과 얼마나 다른지 보여 줍니다.', '칸을 누르면 그 구간의 성적이 나옵니다.'],
        '<div class="spl-map two"><figure></figure><aside aria-live="polite"></aside></div>',
        [`${S.fewText(st.metric, true)} 미만인 칸은 숫자를 흐리게 적고 색을 넣지 않습니다.`, '이 투수 투구의 1%가 안 되는 칸은 선 밖에 둡니다.',
          st.cell === '5' && st.metric !== 'whiff' ? '<b class="spl-wide">10cm 칸으로 바꾸면 색이 들어가는 칸이 늘어납니다.</b>' : '', pooled]);
    }
    const w = pickWeights(D, c.seasons), part = order ? 'o' : st.cut;
    const o = { season: season, seasons: D.seasons, cut: st.cut, edges: D.edges[st.type][st.cut], weights: D.weights, metric: st.metric, order: order,
      data: S.sum(P[part], st.type, '', st.side, true, w), league: S.sum(D[part], st.type, P.hand, st.side, false, w) };
    if (year) {
      return wrap(`연도별 ${name} ${cut} 구간별 ${m}`, [`색은 그해 같은 구간의 ${kbo}과의 차이입니다.`, x], S.yearTable(o), [`${S.fewText(st.metric, true)} 미만인 칸은 숫자를 흐리게 적고 색을 넣지 않습니다.`]);
    }
    const body = S.bandTable(o), color = S.colored(body), tap = color ? '지표 이름을 누르면 그 열에 색이 들어갑니다.' : '';
    const base = `작은 숫자는 같은 ${order ? '순서' : '구간'}의 ${kbo}${color ? '이고 색은 그 평균과의 차이' : ''}입니다.`;
    const foot = ['타율, 장타율, wOBA, 삼진%는 그 공으로 끝난 타석만 모아 계산합니다.', 'RV/100은 공 100개당 득점 가치이고 실점을 막으면 +입니다.', `${S.MIN_PLAYER}타석이 안 되는 줄은 흐리게 적습니다.`, pooled];
    if (order) {
      return wrap(`${when} 투구 순서별 성적`, ['한 경기에서 몇 번째로 던진 공인지에 따라 나눴습니다.', tap, base],
        body, ['몇 번째 공인지는 모든 구종을 함께 세어 정합니다.'].concat(foot));
    }
    return wrap(`${when} ${cut} 구간별 성적`, [tap, base, x], body, foot);
  }

  /** 지도 한 장에 쓸 투수와 KBO 의 칸입니다. rows 는 그 구종의 리그 지도이고, 10cm 를 고르거나 화면이 좁으면 5cm 칸을 묶습니다. */
  function mapOf(P, D, st, rows, width) {
    const seasons = choices(P, st.type).seasons, more = { weights: D.weights, size: width < S.NARROW || st.cell === '10' ? S.WIDE_CELL : S.CELL, seasons: seasons };
    return { map: S.cells(P.m || [], st.mapSeason, st.type, st.side, { ...more, mine: true }), league: S.cells(rows, st.mapSeason, P.hand, st.side, more),
      w: D.weights[st.mapSeason], who: KBO[P.hand] || 'KBO' };
  }

  let token = 0, now = null;
  const st = { view: 'band', cut: 'v', type: '', season: 0, mapSeason: S.ALL, side: '', metric: 'whiff', cell: '5', pick: null };
  function hide(section) { token++; section.classList.add('hidden'); }
  /** 투수를 고를 때마다 부릅니다. 기록이 없거나 파일을 못 받으면 카드를 숨깁니다. */
  async function show(section, id) {
    hide(section);
    const mine = token, el = section.querySelector('.spl-body');
    const [P, D] = await Promise.all([S.load(`p/${encodeURIComponent(id)}.json`), S.load('league.json')]);
    if (mine !== token || !P || !D || !P.v || !P.v.length) return;   // 그사이 다른 선수를 골랐을 때도 여기서 멈춥니다.
    now = [P, D];
    Object.assign(st, { type: '', season: D.seasons[D.seasons.length - 1], mapSeason: S.ALL, side: '', pick: null });
    const draw = function () {
      el.innerHTML = html(now[0], now[1], st);
      S.drawMap(el, st, `map_${st.type}.json`, (rows, width) => mapOf(now[0], now[1], st, rows, width));
      S.reveal(el);
      el.dataset.width = el.clientWidth;
    };
    if (!el.dataset.ready) {
      el.dataset.ready = '1';
      S.control(el, st, draw);
      root.addEventListener('resize', function () { if (st.view === 'map' && el.clientWidth && String(el.clientWidth) !== el.dataset.width) draw(); });
    }
    section.classList.remove('hidden');
    draw();
  }

  PA.splits = { choices, html, mapOf, show, hide };
})(typeof window === 'undefined' ? globalThis : window);
