/*
 * 아티클 '감으로 그린 스트라이크존'의 그림 두 장입니다(2026-12-24). 글은 pages/article.html 에 있습니다.
 * 값은 2017~2025 정규시즌으로 한 번 계산해 적어 둔 것이라 API 를 부르지 않습니다.
 */
(function (root) {
  'use strict';
  // 배점 그림입니다. data_collection/good_location_calc.score 를 포수 시점 9×9 칸으로 옮긴 값이고
  // (tests/test_good_location.py 가 대조), 칸 경계는 존 끝을 1 로 둔 좌표입니다.
  const EDGES = [-2, -1.33, -1, -0.67, -0.3333, 0.3333, 0.67, 1, 1.33, 2];
  const MAPS = {'fb_ahead': ['002222200', '022222220', '021111120', '021000120', '021000120', '021000120', '021111120', '022222220', '000000000'],
    'fb_even': ['001111100', '001111100', '002222200', '002111200', '002101200', '002111200', '002222200', '000000000', '000000000'],
    'fb_behind': ['000000000', '000000000', '002222200', '002111200', '002111200', '002111200', '002222200', '000000000', '000000000'],
    'sl_ahead': ['000000000', '000000000', '210000012', '210000012', '210000012', '210000012', '210000012', '211111112', '222222222'],
    'sl_even': ['000000000', '000000000', '120000021', '121000121', '121000121', '121000121', '121111121', '122222221', '111111111'],
    'sl_behind': ['000000000', '000000000', '000000000', '002111200', '002101200', '002111200', '002222200', '000000000', '000000000']};
  const PANELS = [['fb_ahead', '빠른 공 · 유리'], ['fb_even', '빠른 공 · 같음'], ['fb_behind', '빠른 공 · 불리'],
    ['sl_ahead', '변화구 · 유리'], ['sl_even', '변화구 · 같음'], ['sl_behind', '변화구 · 불리']];
  // 유리한 카운트에서 존을 크게 벗어난 변화구의 100구당 득점 가치입니다. [값, 95% 오차, 공 수] = 아래, 옆
  const CHASE = [['슬라이더', [2.055, 0.275, 17452], [0.469, 0.351, 10920]],
    ['커브', [1.547, 0.357, 10748], [-1.27, 0.453, 5432]],
    ['체인지업', [1.31, 0.34, 12583], [-0.532, 0.531, 6466]],
    ['스플리터', [2.475, 0.386, 10382], [-0.823, 0.641, 3726]]];

  function mapSvg(key, name) {
    const S = 40, X = u => (u + 2.1) * S;
    let cells = '';
    MAPS[key].forEach(function (row, r) {
      for (let c = 0; c < 9; c += 1) {
        if (row[c] === '0') continue;
        const top = EDGES[9 - r], bot = EDGES[8 - r];
        cells += `<rect class="gl-p${row[c]}" x="${X(EDGES[c]).toFixed(1)}" y="${X(-top).toFixed(1)}" width="${((EDGES[c + 1] - EDGES[c]) * S + 0.4).toFixed(1)}" height="${((top - bot) * S + 0.4).toFixed(1)}"/>`;
      }
    });
    return `<figure class="gl-map"><svg viewBox="0 0 168 168" role="img" aria-label="${name} 배점">${cells}`
      + `<rect class="gl-zone" x="${X(-1)}" y="${X(-1)}" width="${2 * S}" height="${2 * S}"/></svg><figcaption>${name}</figcaption></figure>`;
  }

  function chaseSvg() {
    const W = 640, H = 300, L = 44, T = 16, B = 40, lo = -2, hi = 3;
    const Y = v => T + (hi - v) / (hi - lo) * (H - T - B), step = (W - L) / CHASE.length;
    const sg = v => (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v).toFixed(1);
    let s = '';
    for (let v = lo; v <= hi; v += 1) {
      s += `<line class="${v ? 'gl-grid' : 'gl-base'}" x1="${L}" x2="${W}" y1="${Y(v)}" y2="${Y(v)}"/><text class="gl-ax" x="${L - 8}" y="${Y(v) + 4}" text-anchor="end">${v > 0 ? '+' + v : String(v).replace('-', '−')}</text>`;
    }
    CHASE.forEach(function (d, i) {
      const cx = L + step * (i + 0.5);
      [[1, -44, 'gl-dn', '존 아래로'], [2, 4, 'gl-sd', '존 옆으로']].forEach(function (k) {
        const v = d[k[0]][0], e = d[k[0]][1], x = cx + k[1], y0 = Y(Math.max(v, 0)), h = Math.abs(Y(v) - Y(0)), m = x + 20;
        const ty = v > 0 ? Y(v + e) - 6 : Y(v - e) + 15;
        s += `<g data-tip="${d[0]} · ${k[3]}\n100구당 ${sg(v)}점 (95% 구간 ${sg(v - e)} ~ ${sg(v + e)})\n공 ${d[k[0]][2].toLocaleString('en-US')}개">`
          + `<rect x="${x}" y="${T}" width="40" height="${H - T - B}" fill="transparent"/><rect class="${k[2]}" x="${x}" y="${y0}" width="40" height="${h}" rx="3"/>`
          + `<line class="gl-err" x1="${m}" x2="${m}" y1="${Y(v - e)}" y2="${Y(v + e)}"/><text class="gl-val" x="${m}" y="${ty}" text-anchor="middle">${sg(v)}</text></g>`;
      });
      s += `<text class="gl-cat" x="${cx}" y="${H - 12}" text-anchor="middle">${d[0]}</text>`;
    });
    return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="유리한 카운트에서 존을 크게 벗어난 변화구의 100구당 득점 가치. 아래로 뺀 공은 네 구종 모두 이득이고, 옆으로 뺀 공은 슬라이더만 이득입니다.">${s}</svg>`;
  }

  function draw() {
    const a = document.getElementById('gl-maps'), b = document.getElementById('gl-chase');
    if (a) a.innerHTML = PANELS.map(p => mapSvg(p[0], p[1])).join('');
    if (b) b.innerHTML = chaseSvg();
  }
  root.GoodLocationArticle = { draw: draw };
})(window);
