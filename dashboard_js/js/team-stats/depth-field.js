/*
 * 뎁스차트의 구장 그림(SVG)을 만듭니다(2026-12-26). 문자열만 만들고 화면은 건드리지 않습니다.
 * parks.js 와 table.js 가 먼저 로드되어야 합니다.
 *
 * 색은 CSS 변수로 받습니다(stats.css): --dc-fill 윤곽, --dc-name 윤곽 밖의 이름, --dc-ink 윤곽 밖의 숫자와 선.
 */
(function (root) {
  'use strict';
  const TS = root.TeamStats = root.TeamStats || {};

  const UNIT = 3;                           // 1m 가 그림에서 3 입니다
  const FIELD = ['2', '3', '4', '5', '6', '7', '8', '9', '10'];
  const PEOPLE = 3;                         // 자리마다 적는 인원. 외국인은 따로 셉니다
  const INK = '#10233f', ON_FILL = '#ffe9a8';
  // 자리마다 이름을 두는 곳과 베이스(m)입니다.
  const LABEL = { 2: [0, -31], 3: [74, 20], 4: [26, 61], 5: [-74, 20], 6: [-24, 61], 7: [-37, 80], 8: [2, 102], 9: [38, 80], 10: [-74, -24] };
  const BASE = { 2: [0, -4], 3: [20, 22], 4: [12, 34], 5: [-20, 22], 6: [-12, 34] };
  // 휴대폰에서 담장 밖에 두는 외야수의 이름 자리(그림 단위)와 선이 닿는 곳(m)입니다.
  const OUTER = { 7: { at: [-198, -350], to: [-50, 85] }, 8: { at: [0, -440], to: [0, 101] }, 9: { at: [198, -350], to: [50, 85] } };
  const DIRT = 'M0,12 L88,-76 L82.5,-82.5 A87,87 0 0 0 -82.5,-82.5 L-88,-76 Z';

  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const px = p => [p[0] * UNIT, -p[1] * UNIT];

  /** WAR 한 자리입니다. 음수 부호는 − 로 적고, 0 으로 반올림되면 부호를 뗍니다. */
  function war(v) {
    const t = v.toFixed(1);
    return t === '-0.0' ? '0.0' : t.replace('-', '−');
  }

  /** 윤곽 자료가 없는 구장의 모양입니다. 발표된 거리를 부드럽게 잇습니다(단조 3차 보간). */
  function guessOutline(dist) {
    const v = dist.slice(), at = [-45, -22.5, 0, 22.5, 45], out = [];
    [1, 3].forEach(i => { if (!v[i]) v[i] = v[2] - (v[2] - v[i < 2 ? 0 : 4]) * 0.25; });
    const slope = function (j) {
      if (j <= 0) return v[1] - v[0];
      if (j >= 4) return v[4] - v[3];
      const a = v[j] - v[j - 1], b = v[j + 1] - v[j];
      return a * b <= 0 ? 0 : 2 * b * a / (v[j + 1] - v[j - 1]);
    };
    for (let deg = -45; deg <= 45; deg += 3) {
      const i = Math.min(3, Math.floor((deg + 45) / 22.5)), t = (deg - at[i]) / 22.5, h = 2 * t ** 3 - 3 * t * t + 1;
      const r = h * v[i] + (t ** 3 - 2 * t * t + t) * slope(i) + (1 - h) * v[i + 1] + (t ** 3 - t * t) * slope(i + 1);
      const rad = deg * Math.PI / 180;
      out.push([r * Math.sin(rad), r * Math.cos(rad)]);
    }
    return out.concat([[36, 20], [24, 0], [12, -15], [-12, -15], [-24, 0], [-36, 20]]);
  }

  /** 점이 다각형 안에 있는지 보는 함수를 만듭니다. */
  function insideOf(poly) {
    return function (x, y) {
      let r = false;
      for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
        const [a, b] = poly[i], [c, d] = poly[j];
        if ((b > y) !== (d > y) && x < (c - a) * (y - b) / (d - b) + a) r = !r;
      }
      return r;
    };
  }

  /** 이름의 글자 크기입니다. 다음 시즌은 예측 타석, 지난 시즌은 기용 비율을 따릅니다. */
  function nameSize(x, isNext, narrow) {
    const lo = narrow ? 18 : 12, hi = narrow ? 27 : 24;
    if (!isNext) return clamp(lo + (hi - lo) * (x.share - 10) / 60, lo, hi);
    if (x.vol === null) return x.foreign ? (narrow ? 22 : 19) : lo;
    return clamp(lo + (hi - lo) * (x.vol - 60) / 420, lo, hi);
  }
  const smallSize = (size, narrow) => Math.max(narrow ? 15 : 11, size * 0.62);
  const tagWidth = (tag, size) => 3 + [...tag].reduce((a, c) => a + (c > '\u00ff' ? 1 : 0.6), 0) * size;

  /** 한 자리에 적을 사람입니다. 다음 시즌에는 외국인을 세 명과 따로 적습니다. */
  function shown(rows, isNext) {
    if (!isNext) return rows.slice(0, PEOPLE);
    return rows.filter(x => x.foreign).concat(rows.filter(x => !x.foreign).slice(0, PEOPLE));
  }

  /**
   * 구장 그림입니다. o = { park, spots, isNext, narrow, id, label }
   *   spots  다음 시즌이면 { 자리: { war, plus, players } }, 지난 시즌이면 { 자리: [선수] }
   *   id     한 화면에 그림이 둘 있어 clipPath 이름을 나눌 때 씁니다
   */
  function svg(o) {
    const esc = TS.table.esc, m = o.narrow, isNext = o.isNext, real = !!o.park.outline;
    const poly = (o.park.outline || guessOutline(o.park.guess)).map(px), inside = insideOf(poly);
    const d = 'M' + poly.map(p => p.map(v => v.toFixed(1)).join(',')).join('L') + 'Z';
    const park = `${o.id}-park`, dirt = `${o.id}-dirt`;
    const s = [`<path d="${d}" fill="var(--dc-fill)" class="dc-park${real ? '' : ' dc-guess'}"/>`
      + `<clipPath id="${dirt}"><path d="${DIRT}"/></clipPath><clipPath id="${park}"><path d="${d}"/></clipPath>`
      + `<g clip-path="url(#${park})"><path d="M0,0L-230,-230M0,0L230,-230" stroke="#fff" stroke-width="1.6" opacity=".75"/><path d="${DIRT}" fill="#fff"/>`
      + '<path d="M0,-11 L49,-58 L0,-107 L-49,-58 Z" fill="var(--dc-fill)"/><circle cy="-55" r="6" fill="#fff"/><circle r="13" cy="-2" fill="#fff"/></g>'];
    let top = -402;

    for (const pos of FIELD) {
      const spot = o.spots[pos], rows = isNext ? spot.players : spot;
      if (!rows.length) continue;
      const list = shown(rows, isNext), out = m && ['7', '8', '9'].includes(pos), inner = ['4', '6', '7', '8', '9'].includes(pos) && !out;
      let [x, y] = out ? OUTER[pos].at : px(LABEL[pos]);
      if (m && (pos === '6' || pos === '4')) { x += pos === '6' ? -14 : 14; y -= 18; }

      // 글자 크기에서 자리의 너비와 높이를 어림합니다. 이름 폭은 글자 크기의 0.93배입니다.
      let scale = 1, sizes, h, w, total;
      const sum = isNext ? war(spot.war) + (spot.plus ? '+' : '') : '';
      const measure = function () {
        sizes = list.map(q => nameSize(q, isNext, m) * scale);
        h = sizes.reduce((a, z) => a + z * 1.06, 0);
        w = Math.max(...list.map((q, i) => (q.name.length + (q.foreign ? 0.5 : 0) + (q.fa ? 1 : 0)) * sizes[i] * 0.93
          + (q.tag ? tagWidth(q.tag, smallSize(sizes[i], m)) : 0) + (isNext ? 0 : 6 + `${q.share}%`.length * sizes[i] * 0.62)));
        total = isNext ? w + 8 + sum.length * 15.5 : w;
      };
      measure();

      // 야수 이름은 윤곽 안에, 담장 밖에 두는 외야수와 포수는 윤곽 밖에 들어가도록 조금씩 옮깁니다.
      const fits = () => [[-1, -1], [1, -1], [-1, 1], [1, 1]].every(([i, j]) => inside(x + i * (total / 2 + 3), y + j * (h / 2 + 3)));
      if (inner) for (let n = 0; n < 40 && !fits(); n++) { x -= Math.sign(x) * 1.5; if (pos === '8') y += 1.5; }
      const across = [0, 1, 2, 3, 4, 5, 6, 7, 8];
      if (out) {
        const hit = () => across.some(i => [-1, 0, 1].some(j => inside(x - total / 2 - 4 + (total + 8) * i / 8, y + j * (h / 2 + 7))));
        for (let n = 0; n < 90 && hit(); n++) y -= 2;
      }
      if (m && pos === '2') for (let n = 0; n < 20 && across.some(i => inside(x - total / 2 + total * i / 8, y - h / 2 - 2)); n++) y += 2;
      if (m && ['3', '5', '10'].includes(pos)) while (total > 150 && scale > 0.7) { scale -= 0.03; measure(); }
      if (m && !inner && pos !== '2') x = clamp(x, -300 + total / 2, 300 - total / 2);

      const mid = x - total / 2 + w / 2;
      let line = y - h / 2;
      if (out) {
        top = Math.min(top, y - h / 2);
        const to = px(OUTER[pos].to), from = [pos === '8' ? x : x + (pos === '7' ? 18 : -18), y + h / 2 + 5], path = `M${from}L${to}`;
        s.push(`<path d="${path}" stroke="var(--dc-ink)" stroke-width="2"/><g clip-path="url(#${park})"><path d="${path}" stroke="var(--dc-fill)" stroke-width="5"/>`
          + `<path d="${path}" stroke="#fff" stroke-width="2"/></g><circle cx="${to[0]}" cy="${to[1]}" r="5" fill="#fff"/>`);
      }
      if (BASE[pos]) {
        const to = px(BASE[pos]), from = pos === '5' ? [x + total / 2 + 5, y] : pos === '3' ? [x - total / 2 - 4, y] : pos === '2' ? [x, y - h / 2 - 4]
          : [x + (pos === '6' ? 10 : -10), y + h / 2 + 3];
        const path = `M${from}L${to}`, mid2 = pos === '4' || pos === '6';
        // 흙 위에서는 늘 어두운 선입니다. 다크 모드에서 윤곽 밖의 선은 밝습니다.
        s.push(`<path d="${path}" stroke="${mid2 ? '#fff' : 'var(--dc-ink)'}" stroke-width="${mid2 ? 2 : 1.8}"/>`
          + `<g clip-path="url(#${dirt})"><path d="${path}" stroke="${INK}" stroke-width="${mid2 ? 2.4 : 1.8}"/></g>`);
      }
      if (pos === '10') s.push(`<text x="${mid}" y="${line - 6}" font-size="${m ? 22 : 20}" text-anchor="middle" fill="var(--dc-ink)">지명타자</text>`);
      const nameFill = inner ? '#fff' : 'var(--dc-name)', numFill = inner ? ON_FILL : 'var(--dc-ink)', noteFill = inner ? ON_FILL : 'var(--text-muted)';
      list.forEach(function (q, i) {
        line += sizes[i] * 1.06;
        const note = t => `<tspan dx="3" font-size="${smallSize(sizes[i], m)}" fill="${noteFill}">${esc(t)}</tspan>`;
        s.push(`<text class="${inner ? 'in' : ''}" data-p="${pos}" x="${mid}" y="${line - sizes[i] * 0.18}" font-size="${sizes[i]}" text-anchor="middle" fill="${nameFill}">`
          + `${esc(q.name)}${q.foreign && isNext ? '*' : ''}${q.tag ? note(q.tag) : ''}${q.fa ? note('FA') : ''}`
          + `${isNext ? '' : `<tspan dx="6" font-size="${sizes[i] * 0.9}" fill="${numFill}">${q.share}%</tspan>`}</text>`);
      });
      if (isNext) s.push(`<text class="${inner ? 'in' : ''}" data-p="${pos}" x="${mid + w / 2 + 8}" y="${y + 9}" font-size="27" fill="${numFill}">${sum}</text>`);
    }
    const box = m ? [Math.floor(top - 10), Math.ceil(148 - top)] : [-402, 540];
    return `<svg viewBox="-305 ${box[0]} 610 ${box[1]}" role="img" aria-label="${esc(o.label)}">${s.join('')}</svg>`;
  }

  TS.depthField = { svg, war, guessOutline, shown };
  if (typeof module === 'object' && module.exports) module.exports = TS.depthField;
})(typeof window !== 'undefined' ? window : globalThis);
