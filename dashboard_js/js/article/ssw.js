/*
 * 아티클 '같은 회전인데 왜 다르게 휠까'의 그림입니다(2027-01-02). 글은 pages/article.html, 모양은 css/article-ssw.css 에 있습니다.
 * 값은 ../data/ssw_article.json 한 파일입니다(2026년 트리플A, 자료가 고정이라 표와 API 를 만들지 않았습니다).
 * arm 은 던지는 팔 쪽(암 사이드)이 +, up 은 위가 + 인 cm 입니다. gap 은 회전만으로 짐작한 곳과 실제로 들어온 곳의 거리입니다.
 */
(function (root) {
  'use strict';
  const nameOf = c => root.TeamStats.arsenal.NAMES[c], colorOf = c => root.TeamStats.arsenal.COLORS[c];
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const signed = (v, d) => { const s = Math.abs(v).toFixed(d); return (Number(s) === 0 ? '' : v > 0 ? '+' : '−') + s; };
  const plain = (v, d) => signed(v, d).replace('+', ''), f1 = v => v.toFixed(1), n0 = v => v.toLocaleString('en-US');
  const line = (x1, y1, x2, y2, c) => `<line class="${c}" x1="${f1(x1)}" y1="${f1(y1)}" x2="${f1(x2)}" y2="${f1(y2)}"/>`;
  const text = (x, y, s, o) => `<text x="${f1(x)}" y="${f1(y)}"${o || ''}>${s}</text>`;
  const MID = ' text-anchor="middle"', END = ' text-anchor="end"', VAL = ' class="tn-val"';
  const last = s => s.split(' ').pop();
  function arrow(x1, y1, x2, y2, c, hd) {
    const n = Math.hypot(x2 - x1, y2 - y1) || 1, u = [(x2 - x1) / n, (y2 - y1) / n], at = (m, w) => `${f1(x2 - u[0] * m - u[1] * w)} ${f1(y2 - u[1] * m + u[0] * w)}`;
    return line(x1, y1, x2 - u[0] * hd * .6, y2 - u[1] * hd * .6, 'sw-arrow ' + c) + `<path class="sw-head ${c}" d="M${at(0, 0)}L${at(hd, hd * .55)}L${at(hd, -hd * .55)}Z"/>`;
  }

  /** 글에 적은 숫자입니다. test/ssw_article.test.js 가 글과 대조합니다. */
  function facts(d) {
    const o = {}, [a, b] = d.pair, of = Object.fromEntries(d.types.map(t => [t.code, t])), res = Object.fromEntries(d.results.map(r => [r.code, r]));
    o.pitches = Math.floor(d.pitches / 10000).toFixed(0);
    [['a', a], ['b', b]].forEach(([k, p]) => { o[k + '.rpm'] = n0(p.rpm); o[k + '.speed'] = f1(p.speed); o[k + '.gap'] = f1(p.gap); });
    o['pair.real'] = f1(d.pair_d.real); o['pair.spin'] = f1(d.pair_d.spin); o['pair.balls'] = f1(d.pair_d.real / d.ball);
    o['a.arm'] = f1(a.arm - a.sarm); o['a.down'] = f1(a.sup - a.up); o['a.gb'] = f1(a.gb); o['b.gb'] = f1(b.gb);
    d.types.forEach(t => { o[t.code + '.gap'] = f1(t.gap); o[t.code + '.arm'] = f1(Math.abs(t.arm)); o[t.code + '.up'] = f1(Math.abs(t.up)); });
    o['SI.balls'] = f1(of.SI.gap / d.ball);
    o['grip.one'] = f1(d.grip.one.gap); o['grip.two'] = f1(d.grip.two.gap); o['grip.n'] = n0(d.grip.two.n); o['grip.SI'] = n0(d.grip.mix25.SI); o['grip.FF'] = n0(d.grip.mix25.FF); o['a.rv'] = signed(a.rv, 1); o['b.rv'] = signed(b.rv, 1);
    [['a', a], ['b', b]].forEach(([k, p]) => { for (const q of ['angle', 'height', 'ext']) o[`${k}.${q}`] = n0(p[q]); for (const q of ['SI', 'FF']) o[`${k}.mix.${q}`] = n0(p.mix[q]); });
    o['two.n'] = n0(d.two.pitchers); o['two.tilt'] = f1(d.two.tilt); o['two.near'] = d.two.near.toFixed(0); o['two.real'] = f1(d.two.real); o['two.spin'] = f1(d.two.spin);
    o.sinkers = n0(d.sinkers); o['rel.SI'] = d.rel.r.SI.toFixed(2); o['rel.min'] = Math.min(...Object.values(d.rel.r)).toFixed(2); o['rel.diff'] = f1(d.rel.diff);
    for (const c of ['SI', 'CH']) { o[c + '.low'] = f1(d.thirds[c][0].gb); o[c + '.high'] = f1(d.thirds[c][2].gb); }
    d.results.forEach(r => { for (const k of ['gb', 'whiff', 'rv']) { o[`${r.code}.${k}`] = plain(r[k].r, 2); o[`${r.code}.${k}.same`] = plain(r[k].same, 2); } });
    for (const k of ['gb', 'whiff']) o[`FF.${k}.full`] = plain(res.FF[k].full, 2);
    o['cut.top'] = signed(d.cutter[0].rv, 1); o['cut.low'] = signed(d.cutter[1].rv, 1);
    return o;
  }

  // ---- 그림 1: 회전이 같은 두 싱커 ----
  function pairSvg(d, W) {
    const small = W < 560, x0 = -8, x1 = 50, y0 = -7, y1 = 37, L = 34, R = 6, T = 26, B = 44, k = Math.min((W - L - R) / (x1 - x0), 11.5);
    const H = Math.round(T + B + k * (y1 - y0)), left = L + (W - L - R - k * (x1 - x0)) / 2, X = v => left + (v - x0) * k, Y = v => H - B - (v - y0) * k, r = d.ball / 2 * k;
    const [a, b] = d.pair; let s = '';
    [0, 10, 20, 30, 40].forEach(v => { s += line(X(v), T, X(v), H - B, v ? 'tn-grid' : 'tn-zero') + text(X(v), H - B + 18, v, MID); });
    [0, 10, 20, 30].forEach(v => { s += line(X(x0), Y(v), X(x1), Y(v), v ? 'tn-grid' : 'tn-zero') + text(X(x0) - 6, Y(v) + 4, v, END); });
    s += `<circle class="sw-none" cx="${f1(X(0))}" cy="${f1(Y(0))}" r="${f1(r)}"/>` + text(X(0) + r + 6, Y(0) - 6, '회전이 없는 공');
    const ball = (p, c, real) => `<circle class="${real ? 'sw-ball' : 'sw-ghost'} ${c}" cx="${f1(X(real ? p.arm : p.sarm))}" cy="${f1(Y(real ? p.up : p.sup))}" r="${f1(r)}"/>`;
    const tip = p => `${esc(p.name)}의 싱커\n구속 ${f1(p.speed)}km/h, 회전수 ${n0(p.rpm)}rpm\n회전만으로 짐작한 곳에서 ${f1(p.gap)}cm 벗어남`;
    const seam = p => { const x = X(p.arm), y = Y(p.up); return `<path class="sw-seam" d="M${f1(x - r * .62)} ${f1(y - r * .7)}Q${f1(x - r * .1)} ${f1(y)} ${f1(x - r * .62)} ${f1(y + r * .7)}M${f1(x + r * .62)} ${f1(y - r * .7)}Q${f1(x + r * .1)} ${f1(y)} ${f1(x + r * .62)} ${f1(y + r * .7)}"/>`; };
    const g = Math.hypot(a.arm - a.sarm, a.up - a.sup), u = [(a.arm - a.sarm) / g, (a.up - a.sup) / g], q = d.ball / 2;
    s += `<g data-tip="${tip(b)}">${ball(b, 'b', true)}${seam(b)}${ball(b, 'b')}</g><g data-tip="${tip(a)}">${ball(a, 'a')}`
      + arrow(X(a.sarm + u[0] * q), Y(a.sup + u[1] * q), X(a.arm - u[0] * (q + .4)), Y(a.up - u[1] * (q + .4)), 'a', small ? 8 : 12) + ball(a, 'a', true) + seam(a) + '</g>';
    s += text(X(b.arm) + r + 6, Y(b.up) - 8, `${last(b.name)}의 실제 공`, VAL) + text(X(a.arm), Y(a.up) + r + 18, `${last(a.name)}의 실제 공`, MID + VAL);
    s += text(X(a.sarm) - r - 8, Y(a.sup) - 4, '회전만으로', END + VAL) + text(X(a.sarm) - r - 8, Y(a.sup) + 12, '짐작한 두 공', END + VAL);
    s += text((X(x0) + X(x1)) / 2, H - 6, '수평 무브먼트(cm), 오른쪽이 암 사이드', MID) + text(Math.max(0, X(x0) - 34), 12, '수직 무브먼트(cm)');
    return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="두 싱커의 움직임. ${d.pair.map(p => `${esc(p.name)}: 회전만으로 짐작한 곳에서 ${f1(p.gap)}cm 벗어남`).join('. ')}">${s}</svg>`;
  }

  // ---- 그림 2: 실밥이 공을 미는 원리 ----
  /** 점을 부드럽게 잇는 선입니다. */
  function smooth(q) {
    let s = `M${f1(q[0][0])} ${f1(q[0][1])}`;
    for (let i = 0; i < q.length - 1; i++) {
      const a = q[i - 1] || q[i], b = q[i], c = q[i + 1], e = q[i + 2] || c;
      s += `C${f1(b[0] + (c[0] - a[0]) / 6)} ${f1(b[1] + (c[1] - a[1]) / 6)} ${f1(c[0] - (e[0] - b[0]) / 6)} ${f1(c[1] - (e[1] - b[1]) / 6)} ${f1(c[0])} ${f1(c[1])}`;
    }
    return s;
  }
  function wakeSvg(late, W) {
    const H = 210, cx = W * .34, cy = 104, r = 42, ex = W - 4, drop = late ? 40 : -40;
    // 공기가 공에서 떨어지는 곳입니다(오른쪽이 0도, 위가 +). 실밥이 앞쪽에 있으면 위쪽 공기가 더 뒤에서, 떨어지는 곳 가까이에 있으면 실밥에서 바로 떨어집니다.
    const ua = late ? 48 : 76, la = late ? -84 : -48, seam = late ? 124 : 92, pt = (deg, m) => [cx + Math.cos(deg * Math.PI / 180) * r * m, cy - Math.sin(deg * Math.PI / 180) * r * m];
    // 위쪽(sg 1)이나 아래쪽(sg -1) 흐름 한 줄입니다. gap 은 공 표면과의 거리입니다.
    const flow = (sg, gap) => {
      const m = 1 + gap / r, a = sg > 0 ? ua : -la, end = cy + drop - sg * (24 + gap), q = [[4, cy - sg * (16 + gap)], [cx - r * 1.7, cy - sg * (19 + gap)]];
      for (let deg = 138; deg > a; deg -= 16) q.push(pt(sg * deg, m));
      const e = pt(sg * a, m); q.push(e);
      for (const k of [.3, .62, 1]) q.push([e[0] + (ex - e[0]) * k, e[1] + (end - e[1]) * (1 - (1 - k) * (1 - k))]);
      return q;
    };
    const top = flow(1, 3), low = flow(-1, 3), tail = q => q.slice(-4);
    let s = `<path class="sw-wake" d="${smooth(tail(top))}L${tail(low).reverse().map(a => a.map(f1).join(' ')).join('L')}Z"/>`;
    for (const gap of [7, 18]) s += `<path class="sw-air" d="${smooth(flow(1, gap))}"/><path class="sw-air" d="${smooth(flow(-1, gap))}"/>`;
    s += `<circle class="sw-ball c" cx="${f1(cx)}" cy="${cy}" r="${r}"/>`;
    const st = a => { const i = pt(a, .8), j = pt(a, 1.05); return line(i[0], i[1], j[0], j[1], 'sw-stitch'); };
    for (const d of [-16, -8, 0, 8, 16]) s += st(seam + d);
    const at = pt(seam, 1.43);
    s += text(at[0] - (late ? 6 : 0), at[1] - 12, '실밥', MID + VAL) + (late ? arrow(cx, cy + 26, cx, cy - 22, 'a', 12) : arrow(cx, cy - 22, cx, cy + 26, 'a', 12));
    s += text(ex - 4, cy + drop + 4, '공 뒤의 흐름', END) + text(4, cy + 4, '공기');
    return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${late ? '실밥이 있는 위쪽 공기가 늦게 떨어지면 공 뒤의 흐름이 아래로 기울고 공은 위로 밀립니다' : '실밥이 있는 위쪽 공기가 일찍 떨어지면 공 뒤의 흐름이 위로 기울고 공은 아래로 밀립니다'}">${s}</svg>`;
  }

  // ---- 그림 3: 구종별 벌어진 거리와 방향 ----
  function barSvg(d, W) {
    const L = 76, R = 44, row = 36, T = 4, H = T + row * d.types.length + 4, X = v => L + v / 15 * (W - L - R);
    const s = d.types.map((t, i) => { const y = T + row * i; return `<g data-tip="${nameOf(t.code)}\n벌어진 거리 평균 ${f1(t.gap)}cm\n투수 ${n0(t.pitchers)}명, ${n0(t.n)}구"><rect x="0" y="${y}" width="${W}" height="${row}" fill="transparent"/>` + text(L - 10, y + row / 2 + 4, nameOf(t.code), END + VAL) + `<rect class="sw-bar" x="${L}" y="${y + 9}" width="${f1(X(t.gap) - L)}" height="${row - 18}" rx="3" fill="${colorOf(t.code)}"/>` + text(X(t.gap) + 7, y + row / 2 + 4, f1(t.gap), VAL) + '</g>'; }).join('');
    return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="구종별 벌어진 거리 평균(cm). ${d.types.map(t => `${nameOf(t.code)} ${f1(t.gap)}`).join(', ')}">${s}</svg>`;
  }
  const PUT = { SI: [0, 22, MID], ST: [0, -12, MID], FS: [-12, 20, END], CH: [-12, 5, END], FC: [-8, -2, END], SL: [-4, 18, END], CU: [10, 4, ''], FF: [6, -10, MID] };
  function waySvg(d, W) {
    const m = 15, H = Math.min(W, 340), cx = W / 2, cy = H / 2, k = Math.min(W / 2 - 4, H / 2 - 20) / m;
    let s = line(4, cy, W - 4, cy, 'tn-zero') + line(cx, 18, cx, H - 18, 'tn-zero') + text(W - 2, cy - 7, '암 사이드', END) + text(2, cy - 7, '글러브 사이드') + text(cx, 12, '위', MID) + text(cx, H - 4, '아래', MID);
    for (const q of [5, 10]) s += `<circle class="sw-ring" cx="${f1(cx)}" cy="${f1(cy)}" r="${f1(q * k)}"/>` + text(cx + 3, cy - q * k - 3, q + 'cm');
    // 스플리터와 체인지업은 거의 같은 곳이라 스플리터를 크게, 먼저 그려 둘 다 보이게 합니다.
    [...d.types].sort((a, b) => (b.code === 'FS') - (a.code === 'FS')).forEach(t => {
      const x = cx + t.arm * k, y = cy - t.up * k, c = colorOf(t.code), far = Math.hypot(t.arm, t.up) > 1.5, o = PUT[t.code];
      s += `<g data-tip="${nameOf(t.code)}\n${t.arm < 0 ? '글러브 사이드' : '암 사이드'}로 ${f1(Math.abs(t.arm))}cm, ${t.up < 0 ? '아래' : '위'}로 ${f1(Math.abs(t.up))}cm">` + (far ? `<line x1="${f1(cx)}" y1="${f1(cy)}" x2="${f1(x)}" y2="${f1(y)}" stroke="${c}" stroke-width="3" stroke-linecap="round"/>` : '')
        + `<circle class="sw-end" cx="${f1(x)}" cy="${f1(y)}" r="${t.code === 'FS' ? 9 : 6}" fill="${c}"/>` + text(x + o[0], y + o[1], nameOf(t.code), o[2] + VAL) + '</g>';
    });
    return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="구종별로 벌어진 평균 방향. ${d.types.map(t => `${nameOf(t.code)} ${t.arm < 0 ? '글러브 사이드' : '암 사이드'} ${f1(Math.abs(t.arm))}cm, ${t.up < 0 ? '아래' : '위'} ${f1(Math.abs(t.up))}cm`).join('. ')}">${s}</svg>`;
  }

  // ---- 표: 많이 벌어진 싱커와 적게 벌어진 싱커 ----
  function table(d) {
    const tr = p => `<tr><td>${esc(p.name)}</td><td>${f1(p.gap)}</td><td>${f1(p.speed)}</td><td class="sw-hide">${n0(p.rpm)}</td><td>${f1(p.gb)}</td><td>${signed(p.rv, 1)}</td></tr>`, head = s => `<tr class="sw-sub"><th colspan="6" scope="rowgroup">${s}</th></tr>`;
    return `<table class="table"><thead><tr><th>투수</th><th>벌어진 거리(cm)</th><th>구속(km/h)</th><th class="sw-hide">회전수(rpm)</th><th>땅볼 비율(%)</th><th>RV/100</th></tr></thead><tbody>${head('많이 벌어진 5명')}${d.top.map(tr).join('')}${head('적게 벌어진 5명')}${d.low.map(tr).join('')}</tbody></table>`;
  }

  // ---- 그림 4: 성적과의 상관계수 ----
  const RANGE = [-0.6, 0.7], KIND = { gb: '땅볼 비율', whiff: '헛스윙 비율', rv: 'Run Value' };
  function corrSvg(d, key, W) {
    const L = 64, R = 10, T = 6, B = 24, row = 32, H = T + row * d.results.length + B, X = v => L + (v - RANGE[0]) / (RANGE[1] - RANGE[0]) * (W - L - R);
    let s = [-0.5, 0, 0.5].map(v => line(X(v), T, X(v), H - B, v ? 'tn-grid' : 'tn-zero') + text(X(v), H - 6, plain(v, 1), MID)).join('');
    d.results.forEach((r, i) => {
      const q = r[key], y = T + row * i + row / 2, c = q.lo > 0 || q.hi < 0 ? 'on' : 'off';
      s += `<g data-tip="${nameOf(r.code)}, 벌어진 거리와 ${KIND[key]}\n상관계수 ${plain(q.r, 2)} (95% 구간 ${plain(q.lo, 2)}~${plain(q.hi, 2)})\n투수 ${n0(q.n)}명"><rect x="0" y="${f1(y - row / 2)}" width="${W}" height="${row}" fill="transparent"/>`
        + text(L - 8, y + 4, nameOf(r.code), END + VAL) + line(X(q.lo), y, X(q.hi), y, 'sw-ci ' + c) + `<circle class="sw-dot ${c}" cx="${f1(X(q.r))}" cy="${f1(y)}" r="6"/></g>`;
    });
    return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="벌어진 거리와 ${KIND[key]}의 상관계수. ${d.results.map(r => `${nameOf(r.code)} ${plain(r[key].r, 2)}`).join(', ')}">${s}</svg>`;
  }

  // ---- 화면 ----
  const $ = id => root.document.getElementById(id), IDS = ['sw-pair', 'sw-wake', 'sw-types', 'sw-table', 'sw-corr'];
  let data = null, ready = false;
  function draw() {
    const wide = el => Math.max(240, Math.round(el.clientWidth));
    const figs = (id, list) => { $(id).innerHTML = list.map(f => `<figure><figcaption><b>${f[0]}</b></figcaption><div class="tn-chart"></div></figure>`).join(''); $(id).querySelectorAll('.tn-chart').forEach((el, i) => { el.innerHTML = list[i][1](wide(el)); }); };
    data = data || root.fetch('../data/ssw_article.json').then(r => { if (!r.ok) throw new Error(r.status); return r.json(); });
    return data.then(function (d) {
      $('sw-pair').innerHTML = pairSvg(d, wide($('sw-pair')));
      figs('sw-wake', [['실밥 쪽 공기가 늦게 떨어질 때', w => wakeSvg(true, w)], ['실밥 쪽 공기가 일찍 떨어질 때', w => wakeSvg(false, w)]]);
      figs('sw-types', [['벌어진 거리(cm)', w => barSvg(d, w)], ['벌어진 평균 방향', w => waySvg(d, w)]]);
      $('sw-table').innerHTML = table(d);
      figs('sw-corr', Object.keys(KIND).map(k => [KIND[k], w => corrSvg(d, k, w)]));
    }).catch(function () { data = null; IDS.forEach(id => { $(id).innerHTML = '<p class="fl-msg">자료를 불러오지 못했습니다.</p>'; }); });
  }
  /** 글을 엽니다. 색은 CSS 변수라 다크 모드로 바꿔도 다시 그리지 않습니다. 너비가 바뀔 때만 다시 그립니다. */
  function open() {
    draw();
    if (ready) return;
    ready = true;
    let was = root.innerWidth, wait = 0;
    root.addEventListener('resize', function () {
      if (root.innerWidth === was) return;
      was = root.innerWidth; root.clearTimeout(wait);
      wait = root.setTimeout(() => { if (!$('view-ssw').classList.contains('hidden')) draw(); }, 150);
    });
  }

  root.SswArticle = { open, facts, pairSvg, wakeSvg, barSvg, waySvg, corrSvg, table, RANGE };
})(window);
