/*
 * 아티클 '1루 주자는 타자를 어떻게 돕는가'의 그림입니다(2027-01-03). 글은 pages/article.html 에 있습니다.
 * 값은 ../data/first_base_runner_article.json 한 파일입니다(자료가 고정이라 표와 API 를 만들지 않았습니다).
 * 선과 글자 모양은 피치 터널링 글의 tn- 스타일을, 두 색은 구종 변화 글의 mc- 스타일을 같이 씁니다.
 * 자료의 [값, 오차] 는 95% 구간이 값 ± 오차라는 뜻입니다. first 는 1루에만 주자가 있을 때, risp 는 득점권입니다.
 */
(function (root) {
  'use strict';
  const f1 = v => v.toFixed(1);
  const signed = (v, d) => { const s = Math.abs(v).toFixed(d); return (Number(s) === 0 ? '' : v > 0 ? '+' : '−') + s; };
  const avg3 = v => signed(v, 3).replace('0.', '.');
  const line = (x1, y1, x2, y2, c) => `<line class="${c}" x1="${f1(x1)}" y1="${f1(y1)}" x2="${f1(x2)}" y2="${f1(y2)}"/>`;
  const text = (x, y, s, o) => `<text x="${f1(x)}" y="${f1(y)}"${o || ''}>${s}</text>`;
  const MID = ' text-anchor="middle"', END = ' text-anchor="end"';
  /** 타율 차이를 '2푼 2리', '1할 5리'처럼 읽습니다. */
  const pun = v => { const r = Math.round(Math.abs(v) * 1000), out = [[Math.floor(r / 100), '할'], [Math.floor(r / 10) % 10, '푼'], [r % 10, '리']].filter(x => x[0]); return out.map(x => x.join('')).join(' ') || '0리'; };
  const pp = v => f1(Math.abs(v) * 100);
  const BASE = { 1: '1루', 2: '2루', 3: '1·2루', 4: '3루', 5: '1·3루', 6: '2·3루', 7: '만루' };

  /** 글에 적은 숫자입니다. test/first_base_runner_article.test.js 가 글과 대조합니다. */
  function facts(d) {
    const { pa, loc, mix } = d, s = pa.singles, b = Object.fromEntries(pa.bases.map(r => [r.base, r]));
    return {
      'risp.n': String(pa.risp.n), 'risp.raw': (pa.risp.raw * 100).toFixed(0), 'risp.sf': (pa.risp.sf * 100).toFixed(0),
      'avg.first': pun(pa.avg.first[0]), 'avg.risp': pun(pa.avg.risp[0]),
      'out.first': pp(loc.out.first[0]), 'out.risp': pp(loc.out.risp[0]), 'same.risp': pp(loc.same_col.risp[0]),
      'guess.hit': (loc.guess.hit * 100).toFixed(0), 'guess.always': (loc.guess.always * 100).toFixed(0),
      'fb.risp': pp(mix.fb.risp[0]), 'fb0.risp': pp(mix.fb0.risp[0]), 'count.00': (mix.count['00'] * 100).toFixed(0), 'count.01': (mix.count['01'] * 100).toFixed(0),
      'bip.1': pun(b[1].bip[0]), 'bip.3': pun(b[3].bip[0]),
      'rf.0': f1(s[0].우전), 'rf.1': f1(s[1].우전), 'rf.3': f1(s[3].우전), 'cf.0': f1(s[0].중전), 'cf.3': f1(s[3].중전),
      'big': f1(pa.blowout.big[0]), 'rest': f1(pa.blowout.rest[0]),
      'hand.L': pun(pa.hand.좌[0]), 'hand.R': pun(pa.hand.우[0]),
      'side.L': pp(loc.side.좌.third[0]), 'side.R': pp(loc.side.우.third[0]), 'side.rf3': f1(loc.rf.좌.third), 'side.rf1': f1(loc.rf.좌.first),
      'total': pun(pa.parts.total[0]), 'part.bip': pun(pa.parts.bip[0]), 'part.k': pun(pa.parts.k[0]),
      'persist': pa.persist.risp.r.toFixed(2),
    };
  }

  // ---- 그림 1: 주자가 있을 때 투수가 바꾼 것 ----
  const CHANGE = [-18, 4];
  const ROWS = [['바깥쪽', '비율', d => d.loc.out], ['빠른공', '비율', d => d.mix.fb], ['첫 공의', '빠른공 비율', d => d.mix.fb0]];
  function changeSvg(d, W) {
    const L = 84, R = 34, T = 8, B = 44, row = 62, H = T + row * ROWS.length + B;
    const X = v => L + (v - CHANGE[0]) / (CHANGE[1] - CHANGE[0]) * (W - L - R);
    let s = '';
    [-15, -10, -5, 0].forEach(v => { s += line(X(v), T, X(v), H - B, v ? 'tn-grid' : 'tn-zero') + text(X(v), H - B + 18, signed(v, 0), MID); });
    ROWS.forEach(function (r, i) {
      const y = T + row * i + row / 2, q = r[2](d);
      s += text(L - 12, y - 3, r[0], END + ' class="tn-val"') + text(L - 12, y + 13, r[1], END + ' class="tn-val"');
      [['first', '1루에만 주자', 'up', -12], ['risp', '득점권', 'side', 12]].forEach(function (k) {
        const v = q[k[0]][0] * 100, e = q[k[0]][1] * 100, w = y + k[3], left = v < 0 && v > -10;   // 왼쪽 끝의 값은 줄 이름과 겹치지 않게 오른쪽에 적습니다.
        s += `<g data-tip="${r[0]} ${r[1]}, ${k[1]}\n주자가 없을 때보다 ${signed(v, 1)}%p\n95% 구간 ${signed(v - e, 1)}~${signed(v + e, 1)}"><rect x="${L}" y="${f1(w - 12)}" width="${f1(W - L - R)}" height="24" fill="transparent"/>`
          + line(X(v - e), w, X(v + e), w, 'mc-ci mc-' + k[2]) + `<circle class="mc-dot mc-${k[2]}" cx="${f1(X(v))}" cy="${f1(w)}" r="6"/>`
          + text(left ? X(v - e) - 9 : X(v + e) + 9, w + 4, signed(v, 1), (left ? END : '') + ' class="tn-val"') + '</g>';
      });
    });
    s += text((L + W - R) / 2, H - 6, '주자가 없을 때와의 차이(%p)', MID);
    return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="주자가 없을 때와 비교한 투구의 변화. ${ROWS.map(r => `${r[0]} ${r[1]} 1루 ${signed(r[2](d).first[0] * 100, 1)}, 득점권 ${signed(r[2](d).risp[0] * 100, 1)}%p`).join('. ')}">${s}</svg>`;
  }

  // ---- 그림 2: 주자 상황별 인플레이 타율 ----
  const ORDER = [1, 5, 4, 6, 7, 2, 3], FOCUS = [1, 3], LIFT = [-0.02, 0.05];
  function basesSvg(d, W) {
    const L = 64, R = 14, T = 8, B = 44, row = 36, H = T + row * ORDER.length + B, at = Object.fromEntries(d.pa.bases.map(r => [r.base, r]));
    const X = v => L + (v - LIFT[0]) / (LIFT[1] - LIFT[0]) * (W - L - R);
    let s = '';
    [-0.02, 0, 0.02, 0.04].forEach(v => { s += line(X(v), T, X(v), H - B, v ? 'tn-grid' : 'tn-zero') + text(X(v), H - B + 18, v ? avg3(v) : '0', MID); });
    ORDER.forEach(function (b, i) {
      const r = at[b], [v, e] = r.bip, y = T + row * i + row / 2 + 5, on = FOCUS.includes(b) ? 'mc-up' : 'fb-off';
      s += `<g data-tip="0·1아웃, 주자 ${BASE[b]}\n인플레이 타율 ${avg3(v)}\n95% 구간 ${avg3(v - e)}~${avg3(v + e)}\n타구 ${r.n.toLocaleString('en-US')}개"><rect x="0" y="${f1(y - row / 2)}" width="${W}" height="${row}" fill="transparent"/>`
        + text(L - 12, y + 4, BASE[b], END + (on === 'mc-up' ? ' class="tn-val"' : '')) + line(X(v - e), y, X(v + e), y, 'mc-ci ' + on)
        + `<circle class="mc-dot ${on}" cx="${f1(X(v))}" cy="${f1(y)}" r="6"/>` + text(X(v), y - 10, avg3(v), MID + (on === 'mc-up' ? ' class="tn-val"' : '')) + '</g>';
    });
    s += text((L + W - R) / 2, H - 6, '주자가 없을 때와의 인플레이 타율 차이', MID);
    return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="0·1아웃에서 주자가 없을 때와 비교한 인플레이 타율. ${ORDER.map(b => `${BASE[b]} ${avg3(at[b].bip[0])}`).join(', ')}">${s}</svg>`;
  }

  // ---- 그림 3: 좌타자의 단타 방향 ----
  const DIRS = ['우전', '중전', '좌전'], STATES = [['0', '주자 없음'], ['1', '1루'], ['3', '1·2루']], MAXS = 12;
  function singlesSvg(d, W) {
    const L = 78, R = 36, T = 4, bar = 18, gap = 4, head = 24, group = head + 3 * (bar + gap) + 12, H = T + group * DIRS.length;
    const X = v => L + v / MAXS * (W - L - R);
    let s = '';
    DIRS.forEach(function (dir, i) {
      const y0 = T + group * i;
      s += text(0, y0 + 15, `${dir} 단타`, ' class="tn-val"');
      STATES.forEach(function (st, j) {
        const v = d.pa.singles[st[0]][dir], y = y0 + head + j * (bar + gap), w = X(v) - L, on = st[0] === '1' ? 'mc-up' : 'fb-off';
        s += `<g data-tip="${dir} 단타, ${st[1]}\n타구 100개당 ${f1(v)}개\n좌타자 타구 ${d.pa.singles[st[0]].n.toLocaleString('en-US')}개"><rect x="0" y="${y - 2}" width="${W}" height="${bar + 4}" fill="transparent"/>` + text(L - 10, y + 13, st[1], END)
          + `<path class="fb-bar ${on}" d="M${L} ${y}H${f1(L + w - 4)}q4 0 4 4V${y + bar - 4}q0 4 -4 4H${L}Z"/>` + text(L + w + 7, y + 13, f1(v), ' class="tn-val"') + '</g>';
      });
    });
    s += line(L, T, L, H, 'tn-zero');
    return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="좌타자의 0·1아웃 타구 100개당 단타. ${DIRS.map(k => `${k} ${STATES.map(t => `${t[1]} ${f1(d.pa.singles[t[0]][k])}`).join(', ')}`).join('. ')}">${s}</svg>`;
  }

  // ---- 화면 ----
  const $ = id => root.document.getElementById(id), DRAW = { 'fb-change': changeSvg, 'fb-bases': basesSvg, 'fb-singles': singlesSvg };
  let data = null, ready = false;
  function draw() {
    data = data || root.fetch('../data/first_base_runner_article.json').then(r => { if (!r.ok) throw new Error(r.status); return r.json(); });
    return data.then(function (d) {
      for (const id in DRAW) $(id).innerHTML = DRAW[id](d, Math.max(260, Math.round($(id).clientWidth)));
    }).catch(function () {
      data = null;
      for (const id in DRAW) $(id).innerHTML = '<p class="fl-msg">자료를 불러오지 못했습니다.</p>';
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
      wait = root.setTimeout(() => { if (!$('view-first-base-runner').classList.contains('hidden')) draw(); }, 150);
    });
  }

  root.FirstBaseRunnerArticle = { open, facts, pun, changeSvg, basesSvg, singlesSvg, CHANGE, LIFT, MAXS, ORDER };
})(window);
