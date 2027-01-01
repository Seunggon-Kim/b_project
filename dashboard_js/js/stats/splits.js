/*
 * '구종별 성적'(구속·무브먼트 구간별, 연도별, 무브먼트 지도, 투구 순서)의 계산과 표입니다(2027-01-01, evan 승인 시안 A+C).
 * 값은 data_collection/pitch_splits.py 가 만든 data/pitch_splits/ 의 JSON 파일입니다. 표와 API 는 없습니다.
 * 요인 통계 탭(js/factor-stats/splits.js)과 선수 분석 카드(js/player-analytics/splits.js)가 함께 씁니다.
 * 위쪽은 값 → HTML 순수 함수(Node 로 검증)이고, load 와 control 만 화면(DOM)과 네트워크를 씁니다.
 */
(function (root) {
  'use strict';
  const TS = root.TeamStats = root.TeamStats || {};
  const KEYS = ['n', 'rv', 'sw', 'wh', 'pa', 'ab', 'b1', 'b2', 'b3', 'hr', 'bb', 'so', 'hbp', 'sf'];
  const TYPES = ['FF', 'SI', 'FC', 'SL', 'ST', 'CU', 'CH', 'FS'];
  const CUTS = { v: ['구속', 'km/h'], z: ['수직 무브먼트', 'cm'], x: ['수평 무브먼트', 'cm'] };
  // [키, 이름, 색이 가장 진해지는 차이(리그, 선수), 투수에게 좋은 방향, 설명]
  const METRICS = [
    ['ba', '타율', [0.06, 0.12], -1, '안타 ÷ 타수입니다.'],
    ['slg', '장타율', [0.12, 0.24], -1, '루타 ÷ 타수입니다.'],
    ['woba', 'wOBA', [0.06, 0.12], -1, '가중 출루율입니다. 출루한 방법마다 득점에 보탠 만큼 다르게 셉니다.'],
    ['whiff', '헛스윙/스윙', [10, 12], 1, '헛스윙 ÷ 스윙 × 100입니다(Whiff%).'],
    ['k', '삼진%', [12, 16], 1, '삼진 ÷ 이 구종으로 끝난 타석 × 100입니다.'],
    ['rv', 'RV/100', [1.2, 3], 1, '공 100개당 득점 가치입니다. 실점을 막으면 +입니다.'],
  ];
  const ORDER = ['1~30구', '31~60구', '61~90구', '91구 이상'];   // pitch_splits.py 의 STEP 과 같습니다.
  const MIN_LEAGUE = 50, MIN_PLAYER = 30;   // 끝난 타석이 이보다 적으면 흐리게 적거나 비웁니다.
  const MIN_SWING = 20;                     // 투수 지도의 헛스윙/스윙은 타석 대신 스윙 수를 봅니다.
  const CELL = 5, PLAYER_CELL = 10;         // 무브먼트 지도 한 칸(cm). pitch_splits.py 와 같습니다.
  const ALL = 0;                            // 시즌 고르기의 '전체'
  const X_NOTE = '수평 무브먼트는 암 사이드로 휘면 +입니다.';
  const EMPTY = '이 조건에 맞는 공이 없습니다. 시즌이나 구종을 바꿔 보세요.';

  const nameOf = t => TS.arsenal.LONG[t] || t;
  const metric = k => METRICS.find(m => m[0] === k) || METRICS[3];
  const ratio = (a, b) => (b > 0 ? a / b : null);
  const comma = n => Math.round(n).toLocaleString('en-US');
  const neg = v => String(v).replace('-', '−');
  const range = (a, b) => neg(a) + '~' + neg(b);

  /** 개수 합 → 지표입니다. w 는 그 시즌 wOBA 가중치이고, 여러 시즌을 더한 합(s.wn 이 있음)에는 쓰지 않습니다. */
  function calc(s, w) {
    if (!s || !s.n) return null;
    const h = s.b1 + s.b2 + s.b3 + s.hr;
    return { n: s.n, pa: s.pa, sw: s.sw, ba: ratio(h, s.ab), slg: ratio(s.b1 + 2 * s.b2 + 3 * s.b3 + 4 * s.hr, s.ab),
      woba: s.wn !== undefined || w ? ratio(s.wn !== undefined ? s.wn : w.bb * s.bb + w.hbp * s.hbp + w.b1 * s.b1 + w.b2 * s.b2 + w.b3 * s.b3 + w.hr * s.hr, s.ab + s.bb + s.sf + s.hbp) : null,
      v: ratio(s.vs, s.n),
      whiff: s.sw ? 100 * s.wh / s.sw : null, k: s.pa ? 100 * s.so / s.pa : null, rv: 100 * s.rv / s.n };
  }
  function fmt(k, v) {
    if (v === null || v === undefined) return '–';
    if (k === 'ba' || k === 'slg' || k === 'woba') return v.toFixed(3).replace(/^0/, '');
    if (k === 'rv') return Math.abs(v) < 0.005 ? '0.00' : (v > 0 ? '+' : '−') + Math.abs(v).toFixed(2);
    return v.toFixed(1) + '%';
  }
  /** 구간 이름입니다: 첫 경계 미만, 경계 사이, 마지막 경계 이상. */
  function labels(edges, unit) {
    return [neg(edges[0]) + unit + ' 미만'].concat(edges.slice(1).map((b, i) => range(edges[i], b) + unit), neg(edges[edges.length - 1]) + unit + ' 이상');
  }
  const SUMS = KEYS.concat('vs'), WN = ['bb', 'hbp', 'b1', 'b2', 'b3', 'hr'].map(k => [k, KEYS.indexOf(k)]);
  /** 줄의 개수를 더합니다. vs(구속 합)는 투구 순서 줄에만 있습니다. w 를 주면 가중치가 다른 시즌끼리 더할 수 있게 wOBA 분자도 더합니다. */
  function addTo(o, r, at, w) {
    for (let i = 0; i < SUMS.length; i++) o[SUMS[i]] = (o[SUMS[i]] || 0) + (r[at + i] || 0);
    if (w) o.wn = WN.reduce((a, k) => a + w[k[0]] * (r[at + k[1]] || 0), o.wn || 0);
    return o;
  }

  /**
   * 구간 줄을 시즌마다 { all, bands } 로 더합니다.
   * 리그 줄은 [시즌, 구종, 던지는 손, 타자 손, 구간, ...], 투수 줄은 던지는 손이 없어 한 칸 짧습니다(mine).
   * 시즌별 가중치(weights)를 주면 그 시즌들을 모두 더한 값도 out[ALL] 에 둡니다.
   */
  function sum(rows, type, hand, side, mine, weights) {
    const out = {}, at = mine ? 4 : 5;
    const put = function (y, r, w) { addTo(y.all, r, at, w); addTo(y.bands[r[at - 1]] || (y.bands[r[at - 1]] = {}), r, at, w); };
    (rows || []).forEach(function (r) {
      if (r[1] !== type || (!mine && hand && r[2] !== hand) || (side && r[at - 2] !== side)) return;
      put(out[r[0]] || (out[r[0]] = { all: {}, bands: {} }), r);
      if (weights && weights[r[0]]) put(out[ALL] || (out[ALL] = { all: {}, bands: {} }), r, weights[r[0]]);
    });
    return out;
  }
  /** 기준과 견준 배경색입니다. 기준이 없거나 차이가 아주 작으면 칠하지 않습니다. */
  function tint(m, v, base, player, max, prop) {
    if (v === null || v === undefined || base === null || base === undefined) return '';
    const r = (v - base) / m[2][player ? 1 : 0] * m[3], a = Math.min(1, Math.abs(r)) * (max || 0.5);
    return a < 0.04 ? '' : `${prop || 'background'}:rgba(var(--spl-${r > 0 ? 'good' : 'bad'}),${a.toFixed(2)})`;
  }
  const empty = () => `<p class="spl-none">${EMPTY}</p>`;
  const table = (cls, head, body) => `<div class="spl-scroll"><table class="spl-t ${cls}"><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table></div>`;
  const th = s => `<th scope="col">${s}</th>`;
  const small = s => (s === null ? '' : `<small>${s}</small>`);

  /**
   * 한 시즌의 구간표입니다. o = { season, cut, edges, data, weights, metric, league?, order? }
   * order 면 투구 순서표입니다. 구간 대신 순서를, 비율 대신 평균 구속을 적습니다.
   * league(같은 모양의 KBO 합계)를 주면 같은 구간의 KBO 값을 작게 적고 색도 그 값과 견줍니다.
   */
  function bandTable(o) {
    const w = o.weights[o.season], cur = o.data[o.season], all = calc(cur && cur.all, w), m0 = metric(o.metric);
    if (!all) return empty();
    const lg = o.league && o.league[o.season], min = o.league ? MIN_PLAYER : MIN_LEAGUE, lgAll = calc(lg && lg.all, w);
    const names = o.order ? ORDER : labels(o.edges, CUTS[o.cut][1]), kmh = x => (x && x.v !== null ? x.v.toFixed(1) : '–');
    const third = (x, g) => (o.order ? kmh(x) + (o.league ? small(kmh(g)) : '') : x === all ? '' : (100 * x.n / all.n).toFixed(1) + '%');
    const head = th(o.order ? '투구 순서' : CUTS[o.cut][0]) + th('투구 수') + th(o.order ? '구속 <small>km/h</small>' : '비율') + METRICS.map(m => th(`<button type="button" data-spl="metric" data-v="${m[0]}" aria-pressed="${m === m0}" data-tip="${m[1]}\n${m[4]}\n누르면 이 열에 색을 넣습니다.">${m[1]}</button>`)).join('');
    const body = names.map(function (l, i) {
      const x = calc(cur.bands[i], w);
      if (!x) return '';
      const low = x.pa < min, g = o.league ? calc(lg && lg.bands[i], w) : null;
      return `<tr${low ? ' class="low"' : ''}><th scope="row">${l}</th><td>${comma(x.n)}</td><td>${third(x, g)}</td>` + METRICS.map(function (m) {
        const base = o.league ? (g ? g[m[0]] : null) : all[m[0]], on = m === m0;
        return `<td${on ? ' class="on"' : ''}${on && !low ? ` style="${tint(m, x[m[0]], base, !!o.league)}"` : ''}>${fmt(m[0], x[m[0]])}${o.league ? small(fmt(m[0], base)) : ''}</td>`;
      }).join('') + '</tr>';
    }).join('');
    const tot = `<tr class="tot"><th scope="row">전체</th><td>${comma(all.n)}</td><td>${third(all, lgAll)}</td>${METRICS.map(m => `<td>${fmt(m[0], all[m[0]])}${o.league ? small(fmt(m[0], lgAll ? lgAll[m[0]] : null)) : ''}</td>`).join('')}</tr>`;
    return table(o.league ? 'two' : '', head, body + tot);
  }

  /** 연도별 표입니다. 리그는 그해 전체와, 투수는 그해 같은 구간의 KBO 값과 견줍니다. */
  function yearTable(o) {
    const m = metric(o.metric), ys = o.seasons.filter(y => o.data[y]), min = o.league ? MIN_PLAYER : MIN_LEAGUE;
    if (!ys.length) return empty();
    const body = labels(o.edges, CUTS[o.cut][1]).map(function (l, i) {
      const xs = ys.map(y => calc(o.data[y].bands[i], o.weights[y]));
      if (!xs.some(Boolean)) return '';
      return `<tr><th scope="row">${l}</th>` + xs.map(function (x, j) {
        if (!x || x.pa < min) return '<td class="na">–</td>';
        const y = ys[j], lg = o.league && o.league[y], b = o.league ? calc(lg && lg.bands[i], o.weights[y]) : calc(o.data[y].all, o.weights[y]), v = b ? b[m[0]] : null;
        return `<td style="${tint(m, x[m[0]], v, !!o.league)}" data-tip="${y}년 ${l}\n${m[1]} ${fmt(m[0], x[m[0]])}${o.league ? `, KBO ${fmt(m[0], v)}` : ''}\n공 ${comma(x.n)}개, ${comma(x.pa)}타석">${fmt(m[0], x[m[0]])}</td>`;
      }).join('') + '</tr>';
    }).join('');
    const tot = `<tr class="tot"><th scope="row">전체</th>${ys.map(y => `<td>${fmt(m[0], calc(o.data[y].all, o.weights[y])[m[0]])}</td>`).join('')}</tr>`;
    return table('yr', th(CUTS[o.cut][0]) + ys.map(th).join(''), body + tot);
  }

  /**
   * 무브먼트 지도의 칸을 더합니다. 줄은 [시즌, 던지는 손(투수 파일은 구종), 타자 손, 수평, 수직, ...] 입니다. 공이 아주 적은 칸은 뺍니다.
   * more = { weights, size, mine, seasons }: season 이 ALL 이면 seasons(없으면 전부)를 더하고, size 로 5cm 칸을 넓게 묶습니다.
   */
  function cells(rows, season, key, side, more) {
    const by = {}, all = {}, m = more || {}, size = m.size || CELL, low = v => Math.floor(v / size) * size;
    rows.forEach(function (r) {
      if ((season === ALL ? m.seasons && !m.seasons.includes(r[0]) : r[0] !== season) || (key && r[1] !== key) || (side && r[2] !== side)) return;
      const x = low(r[3]), z = low(r[4]), w = m.weights && m.weights[r[0]];
      addTo(by[x + ',' + z] || (by[x + ',' + z] = { x: x, z: z }), r, 5, w);
      addTo(all, r, 5, w);
    });
    const list = Object.values(by).filter(c => c.n >= (m.mine ? Math.max(5, all.n * 0.01) : Math.max(20, all.n * 0.001)));
    return { all: all, by: by, list: list, size: size, top: list.reduce((a, b) => (!a || b.n > a.n ? b : a), null) };
  }
  const cellId = c => c.x + ',' + c.z;

  /**
   * 무브먼트 지도(SVG)입니다. o = { map: cells(), w, metric, width, pick, league? }
   * league(같은 칸 크기의 KBO 합계)를 주면 같은 칸의 KBO 값을 작게 적고 색도 그 값과 견줍니다.
   */
  function mapSvg(o) {
    const L = o.map.list, C = o.map.size, lg = o.league;
    if (!L.length) return empty();
    const m = metric(o.metric), all = calc(o.map.all, o.w), narrow = o.width < 560;
    const x0 = Math.min(...L.map(c => c.x)), x1 = Math.max(...L.map(c => c.x)) + C, z0 = Math.min(...L.map(c => c.z)), z1 = Math.max(...L.map(c => c.z)) + C;
    const nx = (x1 - x0) / C, nz = (z1 - z0) / C, left = narrow ? 30 : 44, cw = (o.width - left - 4) / nx;
    const ch = lg ? (narrow ? 60 : 76) : narrow ? 34 : Math.min(46, Math.max(34, 520 / nz)), H = nz * ch + 48, X = a => left + (a - x0) / C * cw, Y = a => 8 + (z1 - a) / C * ch;
    const few = c => (!lg ? c.pa < MIN_LEAGUE : m[0] === 'whiff' ? c.sw < MIN_SWING : c.pa < MIN_PLAYER);
    const why = !lg ? MIN_LEAGUE + '타석 미만' : m[0] === 'whiff' ? `스윙 ${MIN_SWING}번 미만` : MIN_PLAYER + '타석 미만';
    const draw = function (c) {
      const x = calc(c, o.w), low = few(c), v = x[m[0]], g = lg ? calc(lg.by[cellId(c)], o.w) : all, base = g ? g[m[0]] : null;
      const fill = low ? '' : tint(m, v, base, !!lg, 0.72, 'fill'), on = cellId(c) === o.pick, mid = (X(c.x) + cw / 2).toFixed(1), y = Y(c.z + C) + ch / 2, two = lg && !low;
      return `<g class="spl-c${low ? ' dim' : ''}${on ? ' sel' : ''}" tabindex="0" role="button" aria-pressed="${on}" data-cell="${cellId(c)}" aria-label="수평 ${range(c.x, c.x + C)}cm, 수직 ${range(c.z, c.z + C)}cm, ${m[1]} ${low ? why : fmt(m[0], v) + (lg ? `, KBO ${fmt(m[0], base)}` : '')}">`
        + `<rect x="${X(c.x).toFixed(1)}" y="${Y(c.z + C).toFixed(1)}" width="${cw.toFixed(1)}" height="${ch.toFixed(1)}" rx="5"${fill ? ` style="${fill}"` : ''}/>`
        + `<text x="${mid}" y="${(y + (two ? -2 : 5)).toFixed(1)}" text-anchor="middle">${low ? '·' : fmt(m[0], v).replace('%', '')}</text>`
        + (two ? `<text class="k" x="${mid}" y="${(y + 15).toFixed(1)}" text-anchor="middle">${fmt(m[0], base).replace('%', '')}</text>` : '') + '</g>';
    };
    // 고른 칸은 테두리가 가려지지 않게 맨 나중에 그립니다.
    let g = L.filter(c => cellId(c) !== o.pick).map(draw).join('') + L.filter(c => cellId(c) === o.pick).map(draw).join('');
    for (let a = z0; a <= z1; a += C) g += `<text class="m" x="${left - 8}" y="${(Y(a) + 4).toFixed(1)}" text-anchor="end">${neg(a)}</text>`;
    for (let a = x0; a <= x1; a += narrow && nx > 8 ? C * 2 : C) g += `<text class="m" x="${X(a).toFixed(1)}" y="${H - 22}" text-anchor="middle">${neg(a)}</text>`;
    g += `<text class="m" x="${left}" y="${H - 2}">← 글러브 사이드</text><text class="m" x="${o.width - 2}" y="${H - 2}" text-anchor="end">암 사이드 →</text>`;
    return `<svg viewBox="0 0 ${o.width} ${H}" height="${H}" role="group" aria-label="수평과 수직 무브먼트별 ${m[1]}">${g}</svg>`;
  }
  /** 지도에서 고른 칸의 성적입니다. league 를 주면 전체 대신 같은 칸의 KBO 값(이름 who)과 나란히 적습니다. */
  function cellCard(map, w, pick, league, who) {
    const c = map.list.find(a => cellId(a) === pick);
    if (!c) return '';
    const x = calc(c, w), all = calc(map.all, w), b = league ? calc(league.by[pick], w) : all, C = map.size;
    return `<h3>고른 칸</h3><p>수직 ${range(c.z, c.z + C)}cm, 수평 ${range(c.x, c.x + C)}cm<br>투구 ${comma(x.n)}개(${(100 * x.n / all.n).toFixed(1)}%), ${comma(x.pa)}타석</p>`
      + `<dl><dt class="h">지표</dt><dd class="h">이 칸</dd><dd class="h">${who || '전체'}</dd>${METRICS.map(m => `<dt>${m[1]}</dt><dd>${fmt(m[0], x[m[0]])}</dd><dd>${fmt(m[0], b ? b[m[0]] : null)}</dd>`).join('')}</dl>`;
  }

  // ---- 고르기와 글 ----
  const groupHtml = (key, items, on) => `<span class="spl-seg" role="group">${items.map(x => `<button type="button" data-spl="${key}" data-v="${x[0]}" aria-pressed="${x[0] === on}">${x[1]}</button>`).join('')}</span>`;
  const selectHtml = (key, label, items, on) => `<label>${label}<select data-spl="${key}">${items.map(x => `<option value="${x[0]}"${String(x[0]) === String(on) ? ' selected' : ''}>${x[1]}</option>`).join('')}</select></label>`;
  const cutItems = () => Object.keys(CUTS).map(k => [k, CUTS[k][0]]);
  const metricItems = () => METRICS.map(m => [m[0], m[1]]);
  const SIDES = [['', '전체'], ['R', '우타자'], ['L', '좌타자']];
  /** 설명은 문장마다 묶어 줄이 문장 사이에서 바뀌게 합니다(css/splits.css). */
  const text = (cls, list) => `<p class="${cls}">${list.filter(Boolean).map(s => `<span>${s}</span>`).join(' ')}</p>`;
  /** 제목입니다. 휴대폰에서 줄이 바뀔 때 구종·지표 이름이 갈라지지 않게 묶습니다. */
  const title = s => s.replace(/포심 패스트볼|헛스윙\/스윙|(수직|수평) 무브먼트/g, '<span class="nb">$&</span>');
  /** 색을 넣을 만큼 타석이 있는 칸이 표에 하나라도 있는지 봅니다. 없으면 색 범례와 색 설명을 두지 않습니다. */
  const colored = body => body.includes(' style="');
  const legend = (bad, good) => `<div class="spl-lg"><span>${bad}</span><i></i><span>${good}</span></div>`;

  // ---- 화면(DOM)·네트워크 ----
  const got = {};
  /** data/pitch_splits/ 의 파일을 한 번만 받습니다. 없거나 못 받으면 null 이고, 다음에 다시 받습니다. */
  function load(name) {
    return got[name] || (got[name] = root.fetch('../data/pitch_splits/' + name).then(r => (r.ok ? r.json() : null)).catch(() => null)
      .then(function (d) { if (!d) delete got[name]; return d; }));
  }
  const ready = {};
  /**
   * el 안의 지도 자리(.spl-map)를 채웁니다. file 은 그 구종의 리그 지도이고, make(줄) 이 { map, w, league?, who? } 를 줍니다.
   * 한 번 받은 파일은 기다리지 않고 바로 그립니다(칸을 누른 뒤 초점이 남아야 합니다).
   */
  function drawMap(el, st, file, make) {
    const fig = el.querySelector('.spl-map figure'), side = el.querySelector('.spl-map aside');
    if (!fig) return;
    const fill = function (rows) {
      const o = make(rows);
      if (!o.map.list.some(c => cellId(c) === st.pick)) st.pick = o.map.top && cellId(o.map.top);
      fig.innerHTML = mapSvg({ ...o, metric: st.metric, width: Math.max(280, fig.clientWidth), pick: st.pick });
      side.innerHTML = cellCard(o.map, o.w, st.pick, o.league, o.who);
      const key = el.querySelector('.spl-lg');
      if (key) key.hidden = !colored(fig.innerHTML);   // 점만 있는 지도에는 범례가 필요 없습니다.
    };
    if (ready[file]) { fill(ready[file]); return; }
    fig.innerHTML = '<p class="spl-none">불러오는 중…</p>';
    load(file).then(function (rows) {
      if (rows) ready[file] = rows;
      if (!fig.isConnected) return;                // 그사이 다른 조건을 골랐습니다.
      if (rows) fill(rows); else fig.innerHTML = '<p class="spl-none">지도 자료를 불러오지 못했습니다. 잠시 뒤 다시 눌러 주세요.</p>';
    });
  }
  /** 단추·고르기·지도 칸을 한곳에서 받습니다. 다시 그린 뒤 초점을 같은 단추로 돌립니다. */
  function control(el, st, draw) {
    const after = function (sel) { const b = el.querySelector(sel); if (b) b.focus({ preventScroll: true }); };
    const cell = function (c) { st.pick = c.dataset.cell; draw(); after(`[data-cell="${st.pick}"]`); };
    el.addEventListener('click', function (e) {
      const b = e.target.closest('button[data-spl]'), c = e.target.closest('[data-cell]');
      if (b) { st[b.dataset.spl] = b.dataset.v; draw(); after(`button[data-spl="${b.dataset.spl}"][data-v="${b.dataset.v}"]`); } else if (c) cell(c);
    });
    el.addEventListener('keydown', function (e) {
      const c = e.target.closest('[data-cell]');
      if (c && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); cell(c); }
    });
    el.addEventListener('change', function (e) {
      const k = e.target.dataset.spl;
      if (k) { st[k] = /season$/i.test(k) ? Number(e.target.value) : e.target.value; draw(); after(`select[data-spl="${k}"]`); }
    });
  }
  /** 표가 화면보다 넓으면 색을 넣은 열이 보이게 옆으로 옮깁니다(구간 이름은 고정). */
  function reveal(el) {
    const b = el.querySelector('.spl-scroll'), on = b && b.querySelector('thead [aria-pressed="true"]');
    if (!on || b.scrollWidth <= b.clientWidth) return;
    const c = on.closest('th'), left = c.offsetLeft - b.querySelector('th').offsetWidth, right = c.offsetLeft + c.offsetWidth - b.clientWidth;
    b.scrollLeft = Math.max(0, Math.min(left, Math.max(left - 60, right)));   // 고른 열이 첫 열에 가리거나 오른쪽에서 잘리지 않게 합니다.
  }

  TS.splits = { KEYS, TYPES, CUTS, METRICS, ORDER, SIDES, ALL, MIN_LEAGUE, MIN_PLAYER, MIN_SWING, PLAYER_CELL, X_NOTE, nameOf, metric, calc, fmt, labels, sum, tint, bandTable,
    yearTable, cells, cellId, mapSvg, cellCard, drawMap, groupHtml, selectHtml, cutItems, metricItems, text, title, legend, colored, empty, load, control, reveal };
})(typeof window === 'undefined' ? globalThis : window);
