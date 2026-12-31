/*
 * 아티클 '구종 하나를 바꾸면 다른 구종도 바뀔까'의 그림입니다(2026-12-31). 글은 pages/article.html 에 있습니다.
 * 값은 ../data/arsenal_change_article.json 한 파일입니다(자료가 고정이라 표와 API 를 만들지 않았습니다).
 * 구종 이름과 색은 stats/arsenal.js 를, 그림의 선과 글자 모양은 피치 터널링 글의 tn- 스타일을 그대로 씁니다.
 * 자료의 up 은 수직, side 는 수평 무브먼트의 변화입니다. 변화는 모두 cm 이고 리그 변화를 뺀 값입니다.
 */
(function (root) {
  'use strict';
  const nameOf = c => root.TeamStats.arsenal.NAMES[c], colorOf = c => root.TeamStats.arsenal.COLORS[c];
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const signed = (v, d) => { const s = Math.abs(v).toFixed(d); return (Number(s) === 0 ? '' : v > 0 ? '+' : '−') + s; };
  const f1 = v => v.toFixed(1);
  const line = (x1, y1, x2, y2, c) => `<line class="${c}" x1="${f1(x1)}" y1="${f1(y1)}" x2="${f1(x2)}" y2="${f1(y2)}"/>`;
  const text = (x, y, s, o) => `<text x="${f1(x)}" y="${f1(y)}"${o || ''}>${s}</text>`;
  const MID = ' text-anchor="middle"', END = ' text-anchor="end"';
  const up = v => `${Math.abs(v).toFixed(1)}cm ${v < 0 ? '덜' : '더'} 솟음`;

  /** 글에 적은 숫자입니다. test/arsenal_change_article.test.js 가 글과 대조합니다. */
  function facts(d) {
    const out = {}, n0 = v => v.toLocaleString('en-US');
    d.corr.forEach(function (r) {
      for (const k of ['up', 'side']) {
        const q = r[k], p = `${r.code}.${k}.`;
        out[p + 'r'] = signed(q.r, 2).replace('+', ''); out[p + 'same'] = q.same.toFixed(0); out[p + 'slope'] = f1(q.slope);
        out[p + 'cross'] = q.cross.toFixed(2); out[p + 'trim'] = q.trim.toFixed(2); out[p + 'low'] = q.low.toFixed(2); out[p + 'high'] = q.high.toFixed(2);
      }
      out[r.code + '.n'] = n0(r.up.n); out[r.code + '.pitchers'] = n0(r.up.pitchers);
    });
    out['CH.other'] = (100 - Number(out['CH.up.same'])).toFixed(0);
    out.mate = signed(d.teammate.r, 2);
    d.case.types.forEach(function (t) {
      out[`case.${t.code}.dz`] = f1(Math.abs(t.dz)); out[`case.${t.code}.v0`] = f1(t.speed[0]); out[`case.${t.code}.v1`] = f1(t.speed[1]);
    });
    const c = Object.fromEntries(d.case.types.map(t => [t.code, t.dz])), b = d.big;
    out['case.gap.SL'] = f1(c.FF - c.SL);
    // 포심이 1cm 더 솟을 때 두 구종의 수직 무브먼트 차이가 벌어지는 크기입니다.
    out['CH.gap'] = f1(1 - Number(out['CH.up.slope'])); out['SL.gap'] = f1(1 - Number(out['SL.up.slope']));
    out['big.pairs'] = n0(b.pairs); out['big.median'] = f1(b.median); out['big.share'] = b.share.toFixed(0);
    for (const k of ['CH', 'SL']) { out[`big.${k}.n`] = n0(b[k].n); out[`big.${k}.ff`] = f1(b[k].ff); out[`big.${k}.other`] = f1(b[k].other); out[`big.${k}.same`] = b[k].same.toFixed(0); }
    out['counter.FF'] = f1(Math.abs(d.counter.FF)); out['counter.CH'] = f1(Math.abs(d.counter.CH));
    return out;
  }

  // ---- 그림 1: 포심과 다른 구종의 변화 ----
  const LIM = 15;   // 두 축 모두 ±15cm 입니다. 두 그림의 눈금이 같아야 견줄 수 있습니다.
  function scatterSvg(d, code, W) {
    const H = Math.round(Math.min(W, 400)), L = 38, R = 10, T = 26, B = 44;
    const X = v => L + (v + LIM) / (2 * LIM) * (W - L - R), Y = v => H - B - (v + LIM) / (2 * LIM) * (H - B - T);
    const rows = d.scatter[code], c = d.corr.find(r => r.code === code).up, name = nameOf(code);
    let s = '';
    [-10, 0, 10].forEach(v => {
      s += line(X(v), T, X(v), H - B, v ? 'tn-grid' : 'tn-zero') + text(X(v), H - B + 18, signed(v, 0), MID)
        + line(L, Y(v), W - R, Y(v), v ? 'tn-grid' : 'tn-zero') + text(L - 6, Y(v) + 4, signed(v, 0), END);
    });
    rows.forEach(r => {
      s += `<circle class="tn-pt" cx="${f1(X(r[2]))}" cy="${f1(Y(r[3]))}" r="3.5" data-tip="${esc(r[0])} ${r[1]}→${r[1] + 1}년\n포심 ${up(r[2])}\n${name} ${up(r[3])}"/>`;
    });
    const n = rows.length, mx = rows.reduce((a, r) => a + r[2], 0) / n, my = rows.reduce((a, r) => a + r[3], 0) / n;
    const a = Math.min(...rows.map(r => r[2])), b = Math.max(...rows.map(r => r[2])), at = v => my + c.slope * (v - mx);
    s += line(X(a), Y(at(a)), X(b), Y(at(b)), 'tn-fit') + text(L + 6, T + 14, `상관계수 ${c.r.toFixed(2)}`, ' class="tn-val"');
    s += text((L + W - R) / 2, H - 6, '포심의 변화(cm)', MID) + text(0, 12, `${name}의 변화(cm)`);
    return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="포심과 ${name}의 수직 무브먼트 변화 산점도, ${n}쌍. 상관계수 ${c.r.toFixed(2)}">${s}</svg>`;
  }

  // ---- 그림 2: 구종별 상관계수 ----
  const RANGE = [-0.4, 0.8];
  function corrSvg(d, W) {
    const small = W < 520, L = small ? 68 : 84, R = 14, T = 8, B = 44, row = 58, H = T + row * d.corr.length + B;
    const X = v => L + (v - RANGE[0]) / (RANGE[1] - RANGE[0]) * (W - L - R);
    let s = '';
    [-0.4, -0.2, 0, 0.2, 0.4, 0.6, 0.8].forEach(v => { s += line(X(v), T, X(v), H - B, v ? 'tn-grid' : 'tn-zero') + text(X(v), H - B + 18, signed(v, 1).replace('+', ''), MID); });
    d.corr.forEach(function (r, i) {
      const y = T + row * i + row / 2;
      s += text(L - 10, y + 4, nameOf(r.code), END + ' class="tn-val"');
      [['up', '수직', -11], ['side', '수평', 11]].forEach(function (k) {
        const q = r[k[0]], w = y + k[2];
        s += `<g data-tip="포심과 ${nameOf(r.code)}, ${k[1]} 무브먼트\n상관계수 ${signed(q.r, 2).replace('+', '')} (95% 구간 ${signed(q.lo, 2).replace('+', '')}~${signed(q.hi, 2).replace('+', '')})\n투수 ${q.pitchers}명, ${q.n}쌍">`
          + `<rect x="${L}" y="${f1(w - 11)}" width="${f1(W - L - R)}" height="22" fill="transparent"/>` + line(X(q.lo), w, X(q.hi), w, 'mc-ci mc-' + k[0])
          + `<circle class="mc-dot mc-${k[0]}" cx="${f1(X(q.r))}" cy="${f1(w)}" r="6"/></g>`;
      });
    });
    s += text((L + W - R) / 2, H - 6, '포심 변화와의 상관계수', MID);
    return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="포심의 변화와 다섯 구종 변화의 상관계수. ${d.corr.map(r => `${nameOf(r.code)} 수직 ${r.up.r.toFixed(2)}, 수평 ${r.side.r.toFixed(2)}`).join('. ')}">${s}</svg>`;
  }

  // ---- 그림 3: 한 투수의 두 시즌 ----
  function caseSvg(p, W) {
    const small = W < 560, x0 = small ? -11 : -12, x1 = small ? 25 : 28, z0 = 0, z1 = 35, L = 38, R = small ? 4 : 12, T = 26, B = 44;
    const k = Math.min((W - L - R) / (x1 - x0), 12), H = Math.round(T + B + k * (z1 - z0)), left = L + (W - L - R - k * (x1 - x0)) / 2;   // 가로와 세로의 1cm 가 같은 길이입니다.
    const X = v => left + (v - x0) * k, Y = v => H - B - (v - z0) * k;
    const hd = small ? 5.5 : 10;   // 화살촉 길이입니다. 휴대폰에서는 변화가 짧게 그려져 점을 가리지 않게 줄입니다.
    let s = '';
    [-10, 0, 10, 20].forEach(v => { s += line(X(v), T, X(v), H - B, v ? 'tn-grid' : 'tn-zero') + text(X(v), H - B + 18, signed(v, 0).replace('+', ''), MID); });
    [0, 10, 20, 30].forEach(v => { s += line(X(x0), Y(v), X(x1), Y(v), v ? 'tn-grid' : 'tn-zero') + text(X(x0) - 6, Y(v) + 4, v, END); });
    p.types.forEach(function (t) {
      const a = [X(t.x), Y(t.z)], b = [X(t.x + t.dx), Y(t.z + t.dz)], n = Math.hypot(b[0] - a[0], b[1] - a[1]), u = [(b[0] - a[0]) / n, (b[1] - a[1]) / n];
      const at = (m, w) => `${f1(b[0] - u[0] * m - u[1] * w)} ${f1(b[1] - u[1] * m + u[0] * w)}`;
      s += `<g data-tip="${nameOf(t.code)}\n수직 ${signed(t.dz, 1)}cm, 수평 ${signed(t.dx, 1)}cm\n평균 구속 ${f1(t.speed[0])} → ${f1(t.speed[1])}km/h\n${t.n[0].toLocaleString('en-US')}구 → ${t.n[1].toLocaleString('en-US')}구">`
        + `<circle cx="${f1(a[0])}" cy="${f1(a[1])}" r="20" fill="transparent"/><circle class="mc-from" cx="${f1(a[0])}" cy="${f1(a[1])}" r="${small ? 4 : 7}" fill="${colorOf(t.code)}"/>`
        + line(a[0], a[1], b[0] - u[0] * hd / 2, b[1] - u[1] * hd / 2, 'mc-arrow') + `<path class="mc-head" d="M${at(0, 0)}L${at(hd, hd * .6)}L${at(hd, -hd * .6)}Z"/>`
        + (small ? text(a[0], a[1] + (t.dz < 0 ? -26 : 22), nameOf(t.code), MID + ' class="tn-val"') + text(a[0], a[1] + (t.dz < 0 ? -11 : 37), `${signed(t.dz, 1)}cm`, MID + ' class="tn-val"')
          : text(a[0] + 16, a[1] + 1, `${nameOf(t.code)} ${signed(t.dz, 1)}cm`, ' class="tn-val"')) + '</g>';
    });
    s += text((X(x0) + X(x1)) / 2, H - 6, '수평 무브먼트(cm), 오른쪽이 던지는 팔 쪽', MID) + text(Math.max(0, X(x0) - 38), 12, '수직 무브먼트(cm)');
    return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(p.name)}의 구종별 무브먼트 변화. ${p.types.map(t => `${nameOf(t.code)} 수직 ${signed(t.dz, 1)}cm`).join(', ')}">${s}</svg>`;
  }

  // ---- 화면 ----
  const $ = id => root.document.getElementById(id), IDS = ['mc-scatter', 'mc-corr', 'mc-case'];
  let data = null, ready = false;
  function draw() {
    const wide = el => Math.max(260, Math.round(el.clientWidth));
    data = data || root.fetch('../data/arsenal_change_article.json').then(r => { if (!r.ok) throw new Error(r.status); return r.json(); });
    return data.then(function (d) {
      const box = $('mc-scatter');
      box.innerHTML = ['CH', 'SL'].map(c => `<figure><figcaption><b>포심과 ${nameOf(c)}</b></figcaption><div class="tn-chart" data-code="${c}"></div></figure>`).join('');
      box.querySelectorAll('[data-code]').forEach(el => { el.innerHTML = scatterSvg(d, el.dataset.code, wide(el)); });
      $('mc-corr').innerHTML = corrSvg(d, wide($('mc-corr')));
      $('mc-case').innerHTML = caseSvg(d.case, wide($('mc-case')));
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
      wait = root.setTimeout(() => { if (!$('view-arsenal-change').classList.contains('hidden')) draw(); }, 150);
    });
  }

  root.ArsenalChangeArticle = { open, facts, scatterSvg, corrSvg, caseSvg, LIM, RANGE };
})(window);
