/*
 * 선수 분석 '궤적' 카드입니다(1군 투수, 2026-12-30). 값은 GET /players/:id/tunnel 입니다.
 * 위쪽은 값 → HTML 순수 함수(Node 로 검증), 아래쪽 mount 만 화면(DOM)을 다룹니다.
 * 구종 이름·색은 js/stats/arsenal.js, 오답률 색은 js/stats/tunnel.js 를 씁니다. 좌표는 포수 시점이고 단위는 x·높이 cm, 거리 m 입니다.
 */
(function (root) {
  'use strict';
  const PA = root.PlayerAnalytics = root.PlayerAnalytics || {};
  const A = () => root.TeamStats.arsenal;
  const FIRST_SEASON = 2017;
  const HALF_PLATE = 21.6;      // cm
  const FEW = 50;               // 유인구·스윙이 이보다 적으면 흐리게 보입니다.
  const SLOW = 7, HOLD_MS = 1100, END_MS = 900;   // 재생: 7배 느리게, 결정 시점에서 멈춤, 끝에서 멈춤
  const HINT = '버튼을 누르면 모든 구종이 동시에 출발합니다. 결정 시점에서 잠깐 멈춥니다.';

  const nameOf = c => A().NAMES[c] || c;
  const colorOf = c => A().COLORS[c] || A().COLORS.OT;
  const objects = t => ((t && t.rows) || []).map(a => Object.fromEntries(t.cols.map((c, i) => [c, a[i]])));
  const pct = (a, b) => (b > 0 ? 100 * a / b : null);
  const p0 = v => (v === null || v === undefined ? '-' : v.toFixed(0) + '%');

  /** 응답을 시즌 → { R|L: { n, tc, zone, types, pairs }, score, lgScore } 로 바꿉니다. */
  function parse(res) {
    const out = {}, lgT = {}, lgP = {};
    const L = (res && res.league) || {};
    (L.types || []).forEach(r => { lgT[r[0] + r[1]] = { chase: pct(r[3], r[2]), whiff: pct(r[5], r[4]) }; });
    (L.pairs || []).forEach(r => { lgP[r[0] + r[1] + r[2]] = r[3]; });
    objects(res && res.types).forEach(function (r) {
      const y = out[r.season] || (out[r.season] = { score: null, lgScore: null });
      const v = y[r.side] || (y[r.side] = { n: r.n_side, tc: r.tc_ms, zone: [r.zone_bot_cm, r.zone_top_cm], types: [], pairs: [] });
      const lg = lgT[r.season + r.pitch_code] || {};
      v.types.push({ k: r.pitch_code, n: r.n, pct: pct(r.n, r.n_side), v: r.speed, fl: r.fly_ms, c: JSON.parse(r.dec_pos), path: JSON.parse(r.path),
        chase: pct(r.o_sw, r.o_n), no: r.o_n, whiff: pct(r.wh, r.sw), ns: r.sw, lgChase: lg.chase, lgWhiff: lg.whiff });
    });
    objects(res && res.pairs).forEach(function (r) {
      const v = out[r.season] && out[r.season][r.side];
      if (v) v.pairs.push({ a: r.code_a, b: r.code_b, na: r.n_a, nb: r.n_b, e: r.err, dec: r.gap_dec_cm, home: r.gap_home_cm, lg: lgP[r.season + r.code_a + r.code_b] });
    });
    ((res && res.scores) || []).forEach(r => { if (out[r[0]]) out[r[0]].score = r[2]; });
    (L.scores || []).forEach(r => { if (out[r[0]]) out[r[0]].lgScore = r[1]; });
    Object.values(out).forEach(y => ['R', 'L'].forEach(h => { if (y[h]) { y[h].types.sort((a, b) => b.n - a.n); y[h].pairs.sort((a, b) => b.e - a.e); } }));
    return out;
  }
  const seasons = d => Object.keys(d).map(Number).sort((a, b) => b - a);

  /** 출발 뒤 ms 가 지난 때까지의 궤적 점과 지금 위치입니다. 저장한 21점은 시간이 같은 간격입니다. */
  function part(t, ms) {
    const last = t.path.length - 1, f = Math.max(0, Math.min(1, ms / t.fl)) * last, i = Math.min(last - 1, Math.floor(f)), w = f - i;
    const now = t.path[i].map((a, j) => a + (t.path[i + 1][j] - a) * w);
    return { pts: t.path.slice(0, i + 1).concat([now]), now: now };
  }

  const xy = p => p.map(q => q.map(v => v.toFixed(1)).join(' ')).join('L');
  const line = (p, c, o) => `<path d="M${xy(p)}" class="pa-tn-edge" stroke-opacity="${(o * .35).toFixed(2)}"/>`
    + `<path d="M${xy(p)}" class="pa-tn-line" stroke="${c}" stroke-opacity="${o}"/>`;
  const circle = (q, c, o, ring) => `<circle cx="${q[0].toFixed(1)}" cy="${q[1].toFixed(1)}" r="${ring ? 5 : 6}" class="${ring ? 'pa-tn-ring' : 'pa-tn-dot'}" `
    + `${ring ? 'stroke' : 'fill'}="${c}" opacity="${o}"/>`;

  /** 구종 궤적들입니다. ms 가 null 이면 전체 궤적 + 결정 시점(빈 원) + 도착(찬 원)입니다. */
  function lines(v, on, ms, at) {
    const T = v.types.slice().reverse(), c = t => colorOf(t.k), o = t => on(t.k);
    if (ms === null) {
      return T.map(t => line(t.path.map(at), c(t), o(t))).join('') + T.map(t => circle(at(t.c), c(t), o(t), true)).join('')
        + T.map(t => circle(at(t.path[t.path.length - 1]), c(t), o(t))).join('');
    }
    const P = T.map(t => part(t, ms));
    return T.map(t => line(t.path.map(at), c(t), o(t) * .16)).join('') + T.map((t, i) => line(P[i].pts.map(at), c(t), o(t))).join('')
      + T.map((t, i) => circle(at(P[i].now), c(t), o(t))).join('');
  }

  function frontSvg(v, on, ms) {
    const W = 300, H = 360, s = 1.6, X = x => W / 2 + x * s, Y = z => H - 14 - z * s, w = 2 * HALF_PLATE * s;
    return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="포수 시점 평균 궤적">`
      + `<rect x="${X(-HALF_PLATE)}" y="${Y(v.zone[1])}" width="${w}" height="${(v.zone[1] - v.zone[0]) * s}" class="pa-tn-zone"/>`
      + `<path d="M${X(-HALF_PLATE)} ${Y(3)}h${w}l-6 7h-${w - 12}z" class="pa-tn-plate"/>` + lines(v, on, ms, q => [X(q[0]), Y(q[2])])
      + `<text x="4" y="${H - 4}">3루 쪽</text><text x="${W - 4}" y="${H - 4}" text-anchor="end">1루 쪽</text></svg>`;
  }

  /** 이름표가 겹치지 않게 위아래로 벌립니다. */
  function spread(list, gap, lo, hi) {
    list.sort((a, b) => a.y - b.y);
    for (let k = 0; k < 60; k++) for (let i = 1; i < list.length; i++) {
      const d = gap - (list[i].y - list[i - 1].y);
      if (d > 0) { list[i].y += d / 2; list[i - 1].y -= d / 2; }
    }
    list.forEach(l => { l.y = Math.max(lo, Math.min(hi, l.y)); });
    return list;
  }

  function sideSvg(v, on, ms) {
    const W = 520, H = 400, L = 34, R = 84, X = y => L + (17 - y) / 17 * (W - L - R), Y = z => H - 34 - z * 1.62, home = X(.43);
    const end = t => t.path[t.path.length - 1];
    let g = [0, 50, 100, 150, 200].map(z => `<path d="M${L} ${Y(z)}H${W - R}" class="pa-tn-grid"/><text x="${L - 6}" y="${Y(z) + 4}" text-anchor="end">${z}</text>`).join('')
      + [15, 10, 5].map(y => `<text x="${X(y)}" y="${H - 16}" text-anchor="middle">${y}m</text>`).join('')
      + `<text x="${home}" y="${H - 16}" text-anchor="middle">홈</text><text x="${L - 6}" y="${Y(200) - 10}" text-anchor="end">cm</text>`;
    const ds = v.types.map(t => t.c[1]), x0 = X(Math.max(...ds)), x1 = X(Math.min(...ds));
    g += `<rect x="${x0 - 9}" y="${Y(205)}" width="${x1 - x0 + 18}" height="${Y(0) - Y(205)}" class="pa-tn-band"/>`
      + `<text x="${(x0 + x1) / 2}" y="${Y(205) - 6}" text-anchor="middle" class="pa-tn-now">결정 시점</text>`
      + `<path d="M${home} ${Y(v.zone[0])}V${Y(v.zone[1])}" class="pa-tn-gate"/>` + lines(v, on, ms, q => [X(q[1]), Y(q[2])]);
    spread(v.types.map(t => ({ t: t, y: Y(end(t)[2]) })), 16, 20, H - 40).forEach(function (l) {
      g += `<path d="M${home + 8} ${Y(end(l.t)[2])}L${W - R + 16} ${l.y}" class="pa-tn-lead" opacity="${on(l.t.k)}"/>`
        + `<text class="pa-tn-name" x="${W - R + 20}" y="${l.y + 4}" opacity="${Math.max(.35, on(l.t.k))}">${nameOf(l.t.k)}</text>`;
    });
    return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="옆에서 본 평균 궤적">${g}</svg>`;
  }

  const pairOf = (v, a, b) => v.pairs.find(q => (q.a === a && q.b === b) || (q.a === b && q.b === a)) || null;

  function matrixHtml(v, sel) {
    const T = v.types.filter(t => v.pairs.some(q => q.a === t.k || q.b === t.k)), few = v.types.filter(t => !T.includes(t));
    const head = '<h4>결정 시점까지 구종 오답률</h4><p class="pa-tn-sub">50%에 가까울수록 구분하기 어렵고, 0%에 가까울수록 쉽습니다'
      + (few.length && T.length ? `. ${few.map(t => nameOf(t.k)).join('·')}는 투구 수가 적어 뺐습니다` : '') + '</p>';
    if (!T.length) return head + '<p class="pa-tn-sub">비교할 만큼 던진 구종이 두 개가 안 됩니다.</p>';
    const rows = T.slice(1).map((r, i) => `<tr><th scope="row">${nameOf(r.k)}</th>` + T.slice(0, -1).map(function (c, j) {
      const q = j > i ? null : pairOf(v, r.k, c.k);
      if (!q) return '<td></td>';
      const say = `${nameOf(q.a)} ${q.na}구 vs ${nameOf(q.b)} ${q.nb}구`;
      return `<td><button type="button" class="pa-tn-cell" data-a="${q.a}" data-b="${q.b}" aria-pressed="${sel === q}" aria-label="${say}, 오답률 ${Math.round(q.e)}%" title="${say}" style="${root.TeamStats.tunnel.shade(q.e)}">${Math.round(q.e)}%</button></td>`;
    }).join('') + '</tr>').join('');
    const s = sel || v.pairs[0], a = nameOf(s.a), b = nameOf(s.b);
    return head + `<table class="pa-tn-mx"><tbody>${rows}<tr><th></th>${T.slice(0, -1).map(t => `<th scope="col">${nameOf(t.k)}</th>`).join('')}</tr></tbody></table>`
      + `<div class="pa-tn-sel"><p>${sel ? '' : '가장 헷갈리는 비교는 '}<b>${a} vs ${b}(${Math.round(s.e)}%)</b>입니다.</p>`
      + `<p>투구 수는 ${a} <b>${s.na}구</b>, ${b} <b>${s.nb}구</b>입니다.</p>`
      + (s.lg === undefined ? '' : `<p>같은 비교의 리그 평균은 ${Math.round(s.lg)}%입니다.</p>`)
      + `<p>평균 위치 간격은 결정 시점 <b>${s.dec.toFixed(0)}cm</b>, 홈 <b>${s.home.toFixed(0)}cm</b>입니다.</p></div>`;
  }

  /** 기준(포심)보다 늦게 닿는 시간입니다. 포심이 없으면 그 표의 첫 구종이 기준입니다. */
  function resultHtml(v) {
    const base = v.types.find(t => t.k === 'FF') || v.types[0];
    const late = t => (t === base ? '기준' : Math.abs(t.fl - base.fl) < 2 ? '거의 같음' : ((t.fl - base.fl) / 1000).toFixed(3) + '초');
    const cell = (x, lg, n) => `<td class="${n < FEW ? 'pa-tn-few' : ''}">${p0(x)}${lg === undefined || lg === null ? '' : `<small>리그 ${p0(lg)}</small>`}</td>`;
    return '<h4>구종별 도착 시간과 결과</h4><div class="pa-tn-scroll"><table class="pa-tn-res"><thead><tr><th>구종</th><th>투구 수</th><th>구사율</th><th>구속</th>'
      + `<th>${nameOf(base.k)}보다 늦게 도착</th><th>유인구 스윙%</th><th>헛스윙%</th></tr></thead><tbody>`
      + v.types.map(t => `<tr><td><i style="background:${colorOf(t.k)}"></i>${nameOf(t.k)}</td><td>${t.n}구</td><td>${p0(t.pct)}</td><td>${t.v === null ? '-' : t.v.toFixed(1) + 'km/h'}</td>`
        + `<td>${late(t)}</td>${cell(t.chase, t.lgChase, t.no)}${cell(t.whiff, t.lgWhiff, t.ns)}</tr>`).join('')
      + '</tbody></table></div><p class="pa-tn-sub">유인구 스윙%는 존 밖 공에 스윙한 비율, 헛스윙%는 스윙 가운데 헛스윙한 비율입니다. 유인구나 스윙이 50개보다 적으면 흐리게 표시합니다.</p>';
  }

  const onOf = sel => k => (!sel || k === sel.a || k === sel.b ? 1 : .13);

  function bodyHtml(y, v, sel) {
    const on = onOf(sel);
    return `<div class="pa-tn-leg">${v.types.map(t => `<span><i style="background:${colorOf(t.k)}"></i>${nameOf(t.k)}</span>`).join('')}</div>`
      + `<div class="pa-tn-play"><button type="button" id="pa-tn-play">재생</button><input type="range" id="pa-tn-time" min="0" max="${Math.ceil(Math.max(...v.types.map(t => t.fl)))}" value="0" step="1" aria-label="공이 날아간 시간"><output id="pa-tn-now">${HINT}</output></div>`
      + `<div class="pa-tn-body"><div><h4>포수 시점</h4><p class="pa-tn-sub">빈 원은 결정 시점, 찬 원은 홈 도착</p><div id="pa-tn-front">${frontSvg(v, on, null)}</div></div>`
      + `<div><h4>옆에서 본 궤적</h4><p class="pa-tn-sub">구종별 평균 높이와 홈까지 거리</p><div id="pa-tn-side">${sideSvg(v, on, null)}</div></div>`
      + `<div class="pa-tn-mxbox">${matrixHtml(v, sel)}</div></div>${resultHtml(v)}`
      + '<p class="pa-tn-sub">결정 시점은 포심이 홈에 닿기 0.167초 전입니다. 시간은 홈에서 16.8m(55피트) 떨어진 곳부터 잽니다. 60구 이상 던진 구종만 보여 줍니다.</p>'
      + (y.score === null ? '' : `<p class="pa-tn-sub">전체 구종을 구분하기 어려운 정도 <b>${Math.round(y.score)}</b>`
        + (y.lgScore === null ? '' : ` (1,500구 이상 투수 평균 ${Math.round(y.lgScore)})`) + '. 성적이 아니라 투구 스타일을 보는 참고값입니다.</p>');
  }

  /** 재생 중 한 화면의 안내 글입니다. */
  function nowText(ms, tc) {
    if (ms === null) return HINT;
    return `${(ms / 1000).toFixed(3)}초 ` + (Math.abs(ms - tc) < 1.5 ? '<b>결정 시점</b>' : ms < tc ? '결정 시점 전' : '결정 시점이 지났습니다');
  }

  /** 재생 상태를 dt(ms)만큼 넘깁니다. s = { t, hold, end } → 새 상태, 다 끝나면 null. */
  function advance(s, dt, tc, last) {
    if (s.hold > 0) return { t: s.t, hold: s.hold - dt, end: s.end };
    if (s.end !== null) return s.end - dt <= 0 ? null : { t: last, hold: 0, end: s.end - dt };
    const t = s.t + dt / SLOW;
    if (s.t < tc && t >= tc) return { t: tc, hold: HOLD_MS, end: null };
    return t >= last ? { t: last, hold: 0, end: END_MS } : { t: t, hold: 0, end: null };
  }

  /** 카드를 붙입니다. el = { season, side, body } 요소. 돌려주는 stop() 은 재생을 멈춥니다. */
  function mount(el, data) {
    const years = seasons(data);
    let year = years[0], side = data[year].R ? 'R' : 'L', sel = null, ms = null, raf = 0;
    const view = () => data[year][side], id = x => root.document.getElementById(x);
    const stop = () => { root.cancelAnimationFrame(raf); raf = 0; };
    function frame() {
      const v = view(), on = onOf(sel);
      id('pa-tn-front').innerHTML = frontSvg(v, on, ms);
      id('pa-tn-side').innerHTML = sideSvg(v, on, ms);
      id('pa-tn-time').value = String(ms === null ? 0 : ms);
      id('pa-tn-play').textContent = raf ? '멈춤' : ms === null ? '재생' : '이어서 재생';
      id('pa-tn-now').innerHTML = nowText(ms, v.tc);
    }
    function play() {
      const v = view(), last = Math.max(...v.types.map(t => t.fl));
      let s = { t: ms === null || ms >= last ? 0 : ms, hold: 0, end: null }, prev = 0;
      const step = function (n) {
        s = advance(s, prev ? Math.min(50, n - prev) : 0, v.tc, last);
        prev = n;
        raf = s ? root.requestAnimationFrame(step) : 0;
        ms = s ? s.t : null;
        frame();
      };
      raf = root.requestAnimationFrame(step);
    }
    function draw() {
      stop();
      ms = null;
      const y = data[year];
      if (!y[side]) { side = y.R ? 'R' : 'L'; sel = null; }
      el.season.value = String(year);
      el.side.querySelectorAll('button').forEach(function (b) {
        b.disabled = !y[b.dataset.side];
        b.classList.toggle('active', b.dataset.side === side);
        b.setAttribute('aria-pressed', String(b.dataset.side === side));
      });
      el.body.innerHTML = bodyHtml(y, view(), sel);
    }
    el.season.innerHTML = years.map(y => `<option value="${y}">${y}</option>`).join('');
    el.season.onchange = () => { year = Number(el.season.value); sel = null; draw(); };
    el.side.onclick = e => { const b = e.target.closest('button'); if (b && !b.disabled) { side = b.dataset.side; sel = null; draw(); } };
    el.body.onclick = function (e) {
      const b = e.target.closest('button');
      if (!b) return;
      if (b.id === 'pa-tn-play') { if (raf) { stop(); frame(); } else play(); return; }
      const q = pairOf(view(), b.dataset.a, b.dataset.b);
      sel = sel === q ? null : q;
      draw();
      const again = el.body.querySelector(`.pa-tn-cell[data-a="${b.dataset.a}"][data-b="${b.dataset.b}"]`);
      if (again) again.focus({ preventScroll: true });
    };
    el.body.oninput = e => { if (e.target.id === 'pa-tn-time') { stop(); ms = Number(e.target.value); frame(); } };
    draw();
    return stop;
  }

  const api = { FIRST_SEASON, SLOW, HOLD_MS, END_MS, parse, seasons, part, spread, pairOf, onOf, frontSvg, sideSvg, matrixHtml, resultHtml, bodyHtml, nowText, advance, mount };
  PA.tunnel = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
