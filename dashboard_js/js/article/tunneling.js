/*
 * 아티클 '피치 터널링, 타자에게 얼마나 통할까'의 그림입니다(2026-12-31). 글은 pages/article.html 에 있습니다.
 * 값은 ../data/tunnel_article.json 한 파일입니다(자료가 고정이라 표와 API 를 만들지 않았습니다).
 * 야구장 그림은 선수 분석 '궤적' 카드의 scene.js, tunnel.js 를, 구종 이름과 색은 stats/arsenal.js 를 그대로 씁니다.
 * 자료의 err 는 stats/tunnel.js 의 overlap 으로 바꿔 '궤적 겹침'으로 보여 줍니다.
 */
(function (root) {
  'use strict';
  const nameOf = c => root.TeamStats.arsenal.NAMES[c], colorOf = c => root.TeamStats.arsenal.COLORS[c];
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const ov = e => root.TeamStats.tunnel.overlap(e);
  const signed = (v, d) => { const s = Math.abs(v).toFixed(d); return (Number(s) === 0 ? '' : v > 0 ? '+' : '−') + s; };
  const f1 = v => v.toFixed(1);
  const line = (x1, y1, x2, y2, c) => `<line class="${c}" x1="${f1(x1)}" y1="${f1(y1)}" x2="${f1(x2)}" y2="${f1(y2)}"/>`;
  const text = (x, y, s, o) => `<text x="${f1(x)}" y="${f1(y)}"${o || ''}>${s}</text>`;
  const MID = ' text-anchor="middle"', END = ' text-anchor="end"';

  /** 투수 한 명의 { 타자 손 그림에 넣을 값 } 입니다. 궤적 카드와 같은 함수로 읽습니다. */
  const viewOf = p => Object.values(root.PlayerAnalytics.tunnel.parse(p))[0].R;

  /** 우타자 상대 포심의 { 평균 구속, 홈에서 16.76m 떨어진 곳의 옆 위치 x, 높이 z(cm) } 입니다. 두 투수의 유형이 비슷한지 볼 때 씁니다. */
  function fourSeam(p) {
    const at = c => p.types.cols.indexOf(c), r = p.types.rows.find(q => q[at('pitch_code')] === 'FF' && q[at('side')] === 'R'), s = JSON.parse(r[at('path')])[0];
    return { speed: r[at('speed')], x: s[0], z: s[2] };
  }

  /** 글에 적은 숫자입니다. test/tunneling_article.test.js 가 글과 대조합니다. */
  function facts(d) {
    const out = { 'slider.r': f1(ov(d.rhb_slider)), 'chase.total': `${Math.floor(d.chase.total / 10000)}만 ${(d.chase.total % 10000).toLocaleString('en-US')}`,
      'chase.diff': f1(d.chase.diff[0]), 'chase.base': f1(d.chase.base), 'next.repeat': d.next.repeat.toFixed(2),
      'next.whiff': d.next.whiff.toFixed(2), 'next.nospeed': d.next.no_speed.toFixed(2), 'next.r2': d.next.r2_before.toFixed(0), 'next.r2after': d.next.r2_after.toFixed(0) };
    d.pitchers.forEach(function (p, i) {
      const q = viewOf(p).pairs[0], k = 'ab'[i] + '.';
      out[k + 'err'] = f1(q.e); out[k + 'dec'] = f1(q.dec); out[k + 'home'] = f1(q.home);
      out[k + 'start'] = p.start_cm.toFixed(0); out[k + 'speed'] = p.speed_gap.toFixed(0);
    });
    const FF = d.pitchers.map(fourSeam);
    FF.forEach((q, i) => { out['ab'[i] + '.ff'] = f1(q.speed); });
    out['rel.up'] = Math.abs(FF[0].z - FF[1].z).toFixed(0); out['rel.side'] = Math.abs(FF[0].x - FF[1].x).toFixed(0);
    d.league.forEach(function (r) { out[r[0] + '.err'] = f1(ov(r[2])); out[r[0] + '.dec'] = f1(r[3]); out[r[0] + '.home'] = f1(r[4]); });
    return out;
  }

  // ---- 그림 1: 두 투수 ----
  const CM = 4.3;   // 공 간격 그림의 1cm. 두 투수와 두 시점이 같은 비율이라 그림끼리 견줄 수 있습니다.
  /** 결정 시점과 홈 도착 때 두 공의 평균 위치입니다(정면). */
  function gapSvg(v) {
    const q = v.pairs[0], T = [q.b, q.a].map(k => v.types.find(t => t.k === k)), last = t => t.path[t.path.length - 1];
    const box = function (x, title, cm, at) {
      const P = T.map(at), mx = (P[0][0] + P[1][0]) / 2, mz = (P[0][2] + P[1][2]) / 2;
      const S = P.map(p => [x + 97 + (p[0] - mx) * CM, 130 - (p[2] - mz) * CM]);
      return `<rect x="${x}" y="0" width="194" height="214" rx="8" class="pa-tn-close"/>` + text(x + 97, 24, title, MID) + text(x + 97, 45, f1(cm) + 'cm', MID + ' class="tn-num"')
        + S.map((s, i) => `<circle cx="${f1(s[0])}" cy="${f1(s[1])}" r="${f1(root.PlayerAnalytics.scene.BALL_R * CM)}" fill="${colorOf(T[i].k)}" fill-opacity="0.85" class="pa-tn-dot"/>`).join('')
        + line(S[0][0], S[0][1], S[1][0], S[1][1], 'pa-tn-gap');
    };
    return `<svg viewBox="0 0 400 214" class="tn-gap" role="img" aria-label="두 공의 간격, 결정 시점 ${f1(q.dec)}cm, 홈 도착 ${f1(q.home)}cm">`
      + box(0, '결정 시점', q.dec, t => t.c) + box(206, '홈 도착', q.home, last) + '</svg>';
  }
  const CROP = '60 50 340 250';   // 야구장 그림에서 공이 지나가는 곳만 보입니다(아래쪽 빈 잔디를 뺍니다).
  function pitcherHtml(p) {
    const v = viewOf(p), q = v.pairs[0];
    return `<figure><figcaption><b>${esc(p.team)} ${esc(p.name)}</b><span>궤적 겹침 ${f1(q.e)}%</span></figcaption>`
      + root.PlayerAnalytics.tunnel.sceneSvg('batter', v, () => 1, null, 400).replace('viewBox="0 0 400 440"', `viewBox="${CROP}"`) + gapSvg(v)
      + `<div class="tn-n">${nameOf(q.a)} ${q.na}구, ${nameOf(q.b)} ${q.nb}구</div></figure>`;
  }

  // ---- 그림 2: 포심과 비교한 구종 ----
  const LABEL = { SI: [11, -7, ''], FC: [11, 15, ''], CU: [0, -14, MID] };   // 이름표가 겹치는 구종만 자리를 옮깁니다.
  // 휴대폰에서는 이름과 궤적 겹침을 두 줄로 적습니다. 값은 [가로, 첫 줄 세로, 정렬]입니다.
  const SMALL = { FS: [11, -6, ''], SI: [-10, -3, END], FC: [11, 1, ''], SL: [11, 8, ''], CU: [0, 24, MID] };
  function leagueSvg(rows, W) {
    const small = W < 520, H = small ? 360 : 380, L = 40, R = 12, T = 26, B = 46, X = v => L + v / 40 * (W - L - R), Y = v => H - B - v / 32 * (H - B - T);
    let s = '';
    [0, 10, 20, 30, 40].forEach(v => { s += line(X(v), T, X(v), H - B, v ? 'tn-grid' : 'tn-zero') + text(X(v), H - B + 18, v, MID); });
    [0, 10, 20, 30].forEach(v => { s += line(L, Y(v), W - R, Y(v), v ? 'tn-grid' : 'tn-zero') + text(L - 8, Y(v) + 4, v, END); });
    s += line(X(0), Y(0), X(32), Y(32), 'tn-ref');
    rows.forEach(function (r) {
      const x = X(r[3]), y = Y(r[4]), o = small ? SMALL[r[0]] || [11, -3, ''] : LABEL[r[0]] || [11, 4, ''];
      const say = small ? [nameOf(r[0]), f1(ov(r[2])) + '%'] : [`${nameOf(r[0])} ${f1(ov(r[2]))}%`];
      const name = say.map((q, i) => text(x + o[0], y + o[1] + 14 * i, q, o[2] + ' class="tn-val"')).join('');
      s += `<g data-tip="포심 vs ${nameOf(r[0])}\n결정 시점 간격 ${f1(r[3])}cm, 홈 간격 ${f1(r[4])}cm\n궤적 겹침 ${f1(ov(r[2]))}%"><circle cx="${f1(x)}" cy="${f1(y)}" r="14" fill="transparent"/>`
        + `<circle class="tn-dot" cx="${f1(x)}" cy="${f1(y)}" r="6"/>` + name + '</g>';
    });
    s += text((L + W - R) / 2, H - 6, '결정 시점 간격(cm)', MID) + text(0, 12, '홈 간격(cm)');
    return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="포심과 비교한 일곱 구종의 결정 시점 간격과 홈 간격">${s}</svg>`;
  }

  // ---- 그림 3: 간격별 유인구 스윙 ----
  const BINS = ['10 이하', '10~20', '20~30', '30~40', '40~60', '60 초과'];
  function chaseSvg(c, W) {
    const H = 300, L = 34, R = 8, T = 26, B = 46, w = (W - L - R) / BINS.length, Y = v => H - B - v / 5 * (H - B - T), half = Math.min(12, w * .3), narrow = w < 54;
    let s = '';
    [0, 1, 2, 3, 4, 5].forEach(v => { s += line(L, Y(v), W - R, Y(v), v ? 'tn-grid' : 'tn-zero') + text(L - 8, Y(v) + 4, v, END); });
    BINS.forEach(function (b, i) {
      const x = L + (i + .5) * w, y = Y(c.diff[i]), base = i === BINS.length - 1;
      s += `<g data-tip="간격 ${b}cm${b === '10 이하' || b === '60 초과' ? '' : ' 구간'}\n${base ? '비교 기준' : `스윙 ${signed(c.diff[i], 1)}%p (95% 구간 ${f1(c.lo[i])}~${f1(c.hi[i])})`}\n유인구 ${c.n[i].toLocaleString('en-US')}개">`
        + `<rect x="${f1(x - w / 2)}" y="${T}" width="${f1(w)}" height="${H - B - T}" fill="transparent"/>`;
      if (base) s += text(x, Y(0) - 8, '기준', MID);
      else {
        s += `<path class="tn-bar" d="M${f1(x - half)} ${f1(Y(0))}V${f1(y + 4)}Q${f1(x - half)} ${f1(y)} ${f1(x - half + 4)} ${f1(y)}H${f1(x + half - 4)}Q${f1(x + half)} ${f1(y)} ${f1(x + half)} ${f1(y + 4)}V${f1(Y(0))}Z"/>`
          + line(x, Y(c.lo[i]), x, Y(c.hi[i]), 'tn-ci') + text(x, Y(c.hi[i]) - 6, signed(c.diff[i], 1), MID + ' class="tn-val"');
      }
      s += '</g>' + (narrow ? '' : text(x, H - B + 18, b, MID));
    });
    if (narrow) [0, 10, 20, 30, 40, 60].forEach((v, i) => { s += text(L + i * w, H - B + 18, v, MID); });   // 좁으면 구간의 경계만 적습니다.
    s += text((L + W - R) / 2, H - 6, '앞 공과의 결정 시점 간격(cm)', MID) + text(0, 12, '스윙 비율 차이(%p)');
    return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="앞 공과의 간격별 유인구 스윙 비율 차이. 10cm 이하는 60cm 초과보다 ${f1(c.diff[0])}%p 높습니다.">${s}</svg>`;
  }

  // ---- 그림 4: 투수별 가까운 정도와 이듬해 헛스윙 비율 ----
  const RANGE = { x: [-4, 4], y: [-10, 15] };
  function nextSvg(n, W) {
    const small = W < 520, H = small ? 330 : 400, L = 40, R = 12, T = 26, B = 46;
    const X = v => L + (v - RANGE.x[0]) / (RANGE.x[1] - RANGE.x[0]) * (W - L - R), Y = v => H - B - (v - RANGE.y[0]) / (RANGE.y[1] - RANGE.y[0]) * (H - B - T);
    let s = '', xx = 0, xy = 0;
    [-4, -2, 0, 2, 4].forEach(v => { s += line(X(v), T, X(v), H - B, v ? 'tn-grid' : 'tn-zero') + text(X(v), H - B + 18, signed(v, 0), MID); });
    [-10, -5, 0, 5, 10, 15].forEach(v => { s += line(L, Y(v), W - R, Y(v), v ? 'tn-grid' : 'tn-zero') + text(L - 8, Y(v) + 4, signed(v, 0), END); });
    n.rows.forEach(function (r) {
      xx += r[2] * r[2]; xy += r[2] * r[3];   // 두 값 모두 그해 평균을 뺀 값이라 평균이 0입니다.
      s += `<circle class="tn-pt" cx="${f1(X(r[2]))}" cy="${f1(Y(r[3]))}" r="${small ? 3.5 : 4}" data-tip="${esc(r[0])}\n${r[1]}년 평균보다 ${Math.abs(r[2]).toFixed(1)}cm ${r[2] < 0 ? '덜 가까움' : '더 가까움'}\n${r[1] + 1}년 헛스윙 비율은 평균과 ${signed(r[3], 1)}%p 차이"/>`;
    });
    const k = xy / xx, a = Math.min(...n.rows.map(r => r[2])), b = Math.max(...n.rows.map(r => r[2]));
    s += line(X(a), Y(k * a), X(b), Y(k * b), 'tn-fit') + text(W - R - 4, T + 16, `상관계수 ${n.whiff.toFixed(2)}`, END + ' class="tn-val"');
    s += text((L + W - R) / 2, H - 6, '비슷한 공보다 더 가까웠던 정도(cm)', MID) + text(0, 12, '이듬해 헛스윙 비율(%p)');
    return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="투수별로 두 공이 가까웠던 정도와 이듬해 헛스윙 비율의 산점도, ${n.rows.length}쌍. 상관계수 ${n.whiff.toFixed(2)}">${s}</svg>`;
  }

  // ---- 화면 ----
  const $ = id => root.document.getElementById(id);
  let data = null, ready = false;
  function draw() {
    const put = (id, make) => { const el = $(id); el.innerHTML = make(Math.max(280, Math.round(el.clientWidth))); };
    data = data || root.fetch('../data/tunnel_article.json').then(r => { if (!r.ok) throw new Error(r.status); return r.json(); });
    return data.then(function (d) {
      put('tn-pitchers', () => d.pitchers.map(pitcherHtml).join(''));
      put('tn-league', W => leagueSvg(d.league, W));
      put('tn-chase', W => chaseSvg(d.chase, W));
      put('tn-next', W => nextSvg(d.next, W));
    }).catch(function () {
      data = null;
      ['tn-pitchers', 'tn-league', 'tn-chase', 'tn-next'].forEach(id => { $(id).innerHTML = '<p class="fl-msg">자료를 불러오지 못했습니다.</p>'; });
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
      wait = root.setTimeout(() => { if (!$('view-tunneling').classList.contains('hidden')) draw(); }, 150);
    });
  }

  root.TunnelingArticle = { open, facts, fourSeam, viewOf, gapSvg, pitcherHtml, leagueSvg, chaseSvg, nextSvg, RANGE, CM };
})(window);
