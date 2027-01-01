/*
 * 아티클 '빠른 공을 던지는 투수는 동작이 다를까'의 그림입니다(2027-01-01). 글은 pages/article.html 에 있습니다.
 * 값은 ../data/biomechanics_article.json 한 파일입니다. 공개 자료의 요약 값이라 표와 API 가 없고, 투수별 값도 없습니다.
 * 자료의 라이선스는 CC BY-NC-SA 4.0 입니다. 글을 내릴 때 지울 곳은 docs/superpowers/specs/2027-01-01-biomechanics-article-design.md 에 있습니다.
 */
(function (root) {
  'use strict';
  const signed = (v, d) => { const s = Math.abs(v).toFixed(d); return (Number(s) === 0 ? '' : v > 0 ? '+' : '−') + s; };
  const f1 = v => v.toFixed(1);
  const line = (x1, y1, x2, y2, c) => `<line class="${c}" x1="${f1(x1)}" y1="${f1(y1)}" x2="${f1(x2)}" y2="${f1(y2)}"/>`;
  const text = (x, y, s, o) => `<text x="${f1(x)}" y="${f1(y)}"${o || ''}>${s}</text>`;
  const MID = ' text-anchor="middle"', END = ' text-anchor="end"', VAL = ' class="tn-val"';
  const svg = (W, H, label, s) => `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${label}">${s}</svg>`;
  const NTH = ['첫째', '둘째', '셋째', '넷째', '다섯째'];

  /** 글에 적은 숫자입니다. test/biomechanics_article.test.js 가 글과 대조합니다. */
  function facts(d) {
    const out = {}, n0 = v => v.toFixed(0);
    const put = (k, q) => { out[k] = f1(Math.abs(q.v)); const a = [Math.abs(q.lo), Math.abs(q.hi)].sort((x, y) => x - y); out[k + '.lo'] = f1(a[0]); out[k + '.hi'] = f1(a[1]); };
    d.levels.forEach((l, i) => { const p = `level.${i}.`; out[p + 'n'] = n0(l.n); out[p + 'velo'] = n0(l.velo); out[p + 'load'] = n0(l.load); out[p + 'kg'] = n0(l.kg); });
    d.effects.forEach((e, i) => { out[`mean.${i}`] = n0(e.mean); });
    const ends = h => [h.edges[0], h.edges[h.edges.length - 1]].map(n0);
    [out['velo.min'], out['velo.max']] = ends(d.hist.velo); out['load.max'] = ends(d.hist.load)[1];
    out['between.velo'] = n0(d.between.velo); out['between.load'] = n0(d.between.load);
    out['body.load'] = n0(d.body.load_r2); out['body.velo'] = n0(d.body.velo_r2); out['body.kg'] = n0(d.body.load_per_10kg);
    put('separation', d.per10.separation); put('shoulder', d.per10.shoulder);
    put('kmh', d.load_per_kmh); put('same', d.shoulder_load_same_velo_per10); put('low', d.low_vs_rest);
    out['top'] = f1(d.fifth_vs_third.v); out['top.lo'] = signed(d.fifth_vs_third.lo, 1); out['top.hi'] = signed(d.fifth_vs_third.hi, 1);
    return out;
  }

  // ---- 그림 1: 구속과 팔꿈치 부담의 분포 ----
  const TICKS = { velo: [115, 125, 135, 145], load: [80, 110, 140, 170] };
  function histSvg(d, key, W) {
    const { edges: e, n } = d.hist[key], H = 208, T = 18, B = 26, unit = key === 'velo' ? 'km/h' : 'Nm', name = key === 'velo' ? '구속' : '팔꿈치 부담';
    const X = v => 4 + (v - e[0]) / (e[e.length - 1] - e[0]) * (W - 8), k = (H - T - B) / Math.max(...n);
    let s = line(0, H - B, W, H - B, 'tn-zero');
    n.forEach(function (c, i) {
      if (!c) return;
      const a = X(e[i]), w = X(e[i + 1]) - a, y = H - B - c * k;
      s += `<g data-tip="${name} ${f1(e[i])}~${f1(e[i + 1])}${unit}\n투수 ${c}명"><rect class="tn-bar" x="${f1(a + 1)}" y="${f1(y)}" width="${f1(w - 2)}" height="${f1(c * k)}"/>` + text(a + w / 2, y - 5, c, MID) + '</g>';
    });
    TICKS[key].forEach(v => { s += text(X(v), H - 8, v, MID); });
    return svg(W, H, `${name}별 투수 수. ${f1(e[0])}~${f1(e[e.length - 1])}${unit}, 투수 ${d.pitchers}명`, s);
  }

  // ---- 그림 2: 팔꿈치 부담과의 상관계수 ----
  const CORR = [-0.5, 0.88];
  function corrSvg(d, W) {
    const small = W < 520, L = small ? 0 : 168, row = small ? 46 : 34, bar = 18, H = row * d.corr.length + 6;
    const X = v => L + (v - CORR[0]) / (CORR[1] - CORR[0]) * (W - L);
    let s = '';
    d.corr.forEach(function (c, i) {
      const y = row * i + (small ? 22 : 8), a = Math.min(X(0), X(c.r)), plus = c.r >= 0;
      s += small ? text(0, y - 7, c.name, VAL) : text(L - 8, y + 13, c.name, END + VAL);
      s += `<rect class="${i ? 'bm-rest' : 'tn-bar'}" x="${f1(a)}" y="${y}" width="${f1(Math.abs(X(c.r) - X(0)))}" height="${bar}"/>`
        + text(X(c.r) + (plus ? 7 : -7), y + 13, signed(c.r, 2), (plus ? '' : END) + VAL);
      s += line(X(0), y - 3, X(0), y + bar + 3, 'tn-zero');
    });
    return svg(W, H, `팔꿈치 부담과의 상관계수. ${d.corr.map(c => `${c.name} ${signed(c.r, 2)}`).join(', ')}`, s);
  }

  // ---- 그림 3: 동작 값이 1표준편차 큰 투수의 차이 ----
  const AXIS = { velo: [-3, 5, [-2, 0, 2, 4]], load: [-8, 8, [-8, -4, 0, 4, 8]] };
  function effectSvg(d, key, W) {
    const [lo, hi, ticks] = AXIS[key], unit = key === 'velo' ? 'km/h' : 'Nm', row = 52, T = 4, B = 24, H = T + row * d.effects.length + B, P = 14;
    const X = v => P + (v - lo) / (hi - lo) * (W - 2 * P);
    let s = '';
    ticks.forEach(v => { s += line(X(v), T, X(v), H - B, v ? 'tn-grid' : 'tn-zero') + text(X(v), H - 6, signed(v, 0), MID); });
    d.effects.forEach(function (e, i) {
      const q = e[key], y = T + row * i, c = q.clear ? 'bm-clear' : 'bm-other';
      s += `<g data-tip="${e.name}\n1표준편차(${f1(e.sd)}${e.unit}) 큰 투수: ${signed(q.v, 1)}${unit}\n95% 구간 ${signed(q.lo, 1)}~${signed(q.hi, 1)}${unit}"><rect x="0" y="${y}" width="${W}" height="${row}" fill="transparent"/>`
        + text(0, y + 16, e.name, VAL) + text(W, y + 16, `${signed(q.v, 1)}${unit}`, END + ` class="tn-val${q.clear ? ' bm-num' : ''}"`)
        + line(X(q.lo), y + 33, X(q.hi), y + 33, 'bm-ci ' + c) + `<circle class="bm-dot ${c}" cx="${f1(X(q.v))}" cy="${f1(y + 33)}" r="6"/></g>`;
    });
    return svg(W, H, `동작 값이 1표준편차 큰 투수의 ${key === 'velo' ? '구속' : '팔꿈치 부담'} 차이. ${d.effects.map(e => `${e.name} ${signed(e[key].v, 1)}${unit}`).join(', ')}`, s);
  }

  // ---- 그림 4: 어깨 각도 순서로 묶은 20명씩의 구속 ----
  const VELO = [124, 144];
  function groupSvg(d, W) {
    const small = W < 520, H = small ? 280 : 300, L = 34, T = 10, B = 46;
    const Y = v => T + (VELO[1] - v) / (VELO[1] - VELO[0]) * (H - T - B), step = (W - L) / d.groups.length;
    let s = '';
    for (let v = VELO[0]; v <= VELO[1]; v += 4) s += line(L, Y(v), W, Y(v), 'tn-grid') + text(L - 6, Y(v) + 4, v, END);
    d.groups.forEach(function (g, i) {
      const x = L + step * (i + .5), c = i ? 'bm-other' : 'bm-clear';
      s += `<g data-tip="${NTH[i]} 묶음(평균 ${f1(g.angle)}도)\n구속 ${f1(g.velo)}km/h\n95% 구간 ${f1(g.lo)}~${f1(g.hi)}km/h"><rect x="${f1(x - step / 2)}" y="${T}" width="${f1(step)}" height="${H - T - B}" fill="transparent"/>`
        + line(x, Y(g.lo), x, Y(g.hi), 'bm-ci ' + c) + `<circle class="bm-dot ${c}" cx="${f1(x)}" cy="${f1(Y(g.velo))}" r="6"/>`
        + (small ? text(x, Y(g.lo) + 17, f1(g.velo), MID + VAL) : text(x + 12, Y(g.velo) + 4, f1(g.velo), VAL)) + '</g>';
      s += text(x, H - 24, NTH[i] + (small ? '' : ' 묶음'), MID + VAL) + text(x, H - 7, `${small ? '' : '평균 '}${g.angle.toFixed(0)}도`, MID);
    });
    return svg(W, H, `어깨가 젖혀진 각도 순서로 묶은 20명씩의 구속. ${d.groups.map((g, i) => `${NTH[i]} 묶음 평균 ${g.angle.toFixed(0)}도 ${f1(g.velo)}km/h`).join(', ')}`, s);
  }

  // ---- 화면 ----
  const $ = id => root.document.getElementById(id), IDS = ['bm-hist', 'bm-corr', 'bm-effect', 'bm-group'];
  let data = null, ready = false;
  function draw() {
    const wide = el => Math.max(260, Math.round(el.clientWidth));
    data = data || root.fetch('../data/biomechanics_article.json').then(r => { if (!r.ok) throw new Error(r.status); return r.json(); });
    return data.then(function (d) {
      const pair = function (id, make) {
        $(id).innerHTML = [['velo', '구속(km/h)'], ['load', '팔꿈치 부담(Nm)']].map(k => `<figure><figcaption><b>${k[1]}</b></figcaption><div class="tn-chart" data-key="${k[0]}"></div></figure>`).join('');
        $(id).querySelectorAll('[data-key]').forEach(el => { el.innerHTML = make(d, el.dataset.key, wide(el)); });
      };
      pair('bm-hist', histSvg); pair('bm-effect', effectSvg);
      $('bm-corr').innerHTML = corrSvg(d, wide($('bm-corr')));
      $('bm-group').innerHTML = groupSvg(d, wide($('bm-group')));
    }).catch(function () {
      data = null;
      IDS.forEach(id => { $(id).innerHTML = '<p class="fl-msg">자료를 불러오지 못했습니다.</p>'; });
    });
  }
  /** 글을 엽니다. 색은 CSS 변수라 다크 모드로 바꿔도 다시 그리지 않습니다. 너비가 바뀔 때만 다시 그립니다. */
  function open() {
    draw();
    if (ready) return;
    ready = true;
    let last = root.innerWidth, wait = 0;
    root.addEventListener('resize', function () {
      if (root.innerWidth === last) return;
      last = root.innerWidth;
      root.clearTimeout(wait);
      wait = root.setTimeout(() => { if (!$('view-biomechanics').classList.contains('hidden')) draw(); }, 150);
    });
  }

  root.BiomechanicsArticle = { open, facts, histSvg, corrSvg, effectSvg, groupSvg, CORR, AXIS, VELO };
})(window);
