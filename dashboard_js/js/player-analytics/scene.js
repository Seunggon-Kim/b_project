/*
 * 선수 분석 '궤적' 카드의 원근 그림입니다(2026-12-31). 라이브러리 없이 3차원 점을 카메라로 옮겨 SVG 로 그립니다.
 * 좌표는 모두 cm 이고 [x: 1루 쪽 +, y: 홈플레이트 꼭짓점에서 마운드 쪽 +, z: 높이] 입니다.
 */
(function (root) {
  'use strict';
  const PA = root.PlayerAnalytics = root.PlayerAnalytics || {};
  const NEAR = 40;               // 카메라에서 이보다 가까운 곳은 그리지 않습니다.
  const BALL_R = 3.65;
  // 타자 눈: 홈 가운데에서 옆 90cm, 앞 43cm, 높이 160cm(pitch_tunnel_calc.py EYE_X·EYE_Y·EYE_Z 와 같음)
  const EYE = { x: 89.9, y: 42.7, z: 160 };

  const sub = (a, b) => a.map((v, i) => v - b[i]), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const unit = a => a.map(v => v / Math.hypot(a[0], a[1], a[2]));
  const mix = (a, b, w) => a.map((v, i) => v + (b[i] - v) * w);

  /** 카메라입니다. pos 에서 look 을 봅니다. f 는 초점 거리(그림 칸)입니다. */
  function camera(pos, look, f, W, H) {
    const d = unit(sub(look, pos)), r = unit([d[1], -d[0], 0]);
    const u = [r[1] * d[2] - r[2] * d[1], r[2] * d[0] - r[0] * d[2], r[0] * d[1] - r[1] * d[0]];
    const depth = p => dot(sub(p, pos), d);
    const at = p => { const q = sub(p, pos), k = f / dot(q, d); return [W / 2 + dot(q, r) * k, H / 2 - dot(q, u) * k, k]; };
    return { pos, W, H, depth, at };
  }
  /** 시점별 카메라입니다. 투수가 바뀌어도 그대로라 그림끼리 견줄 수 있습니다. */
  function cameraOf(eye, side, W, H) {
    return eye === 'catcher' ? camera([0, -260, 110], [0, 1500, -110], 700, W, H)
      : camera([side === 'L' ? EYE.x : -EYE.x, EYE.y, EYE.z], [0, 900, 40], 760, W, H);
  }

  /** 카메라 뒤로 넘어가는 부분을 잘라 냅니다. closed 면 다각형입니다. */
  function clip(cam, pts, closed) {
    const out = [], n = pts.length;
    for (let i = 0; i < (closed ? n : n - 1); i += 1) {
      const a = pts[i], b = pts[(i + 1) % n], da = cam.depth(a) - NEAR, db = cam.depth(b) - NEAR;
      if (da >= 0) out.push(a);
      if ((da >= 0) !== (db >= 0)) out.push(mix(a, b, da / (da - db)));
      if (!closed && i === n - 2 && db >= 0) out.push(b);
    }
    return out;
  }
  const d2 = list => 'M' + list.map(p => p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join('L');
  function area(cam, pts, cls) {
    const c = clip(cam, pts, true).map(cam.at);
    return c.length > 2 ? `<path d="${d2(c)}Z" class="${cls}"/>` : '';
  }
  /** 바닥에 그은 줄입니다. 너비 10cm 띠로 그려 가까울수록 굵습니다. 모서리가 이어지게 양 끝을 5cm 늘립니다. */
  function stripe(cam, a, b, cls) {
    const v = unit(sub(b, a)), s = [-v[1] * 5, v[0] * 5, 0];
    a = a.map((q, i) => q - v[i] * 5); b = b.map((q, i) => q + v[i] * 5);
    return area(cam, [a.map((q, i) => q + s[i]), b.map((q, i) => q + s[i]), b.map((q, i) => q - s[i]), a.map((q, i) => q - s[i])], cls);
  }
  const ring = (y, r, z) => Array.from({ length: 48 }, (_, i) => [Math.cos(i * Math.PI / 24) * r, y + Math.sin(i * Math.PI / 24) * r, z]);

  // ---------- 야구장: 규격 치수(베이스 사이 27.43m, 투수판 18.44m)와 좌우 100m·가운데 122m 담장 ----------
  const RAD = Math.PI / 180, SECOND = 3879, WALL_H = 400, EDGE = 62;
  const wallAt = t => 11100 + 1100 * Math.cos(2 * t * RAD);
  /** 홈에서 t도 방향으로 r 떨어진 곳입니다. t 는 1루 쪽이 + 입니다. */
  const polar = (t, r, z) => [Math.sin(t * RAD) * r, Math.cos(t * RAD) * r, z];
  /** 관중석의 한 점입니다. k 는 0(담장 위)~1(맨 뒤)입니다. 국내 구장 외야석처럼 한 층이고 맨 뒤 높이는 9m 로 같습니다. */
  const seat = (t, k) => polar(t, wallAt(t) + 150 + k * 1800, WALL_H + k * 500);
  const span = (t0, t1, f) => Array.from({ length: Math.ceil((t1 - t0) / 2) + 1 }, (_, i) => f(Math.min(t1, t0 + i * 2)));
  const strip = (cam, t0, t1, lo, hi, cls) => area(cam, span(t0, t1, lo).concat(span(t0, t1, hi).reverse()), cls);

  /** 관중입니다. 늘 같은 자리에 찍히도록 순서대로 만든 값을 씁니다. */
  function crowd(cam) {
    let n = 7;
    const rnd = () => { n = (n * 16807) % 2147483647; return n / 2147483647; }, out = ['', '', ''];
    for (let i = 0; i < 1300; i += 1) {
      const p = seat(rnd() * 2 * EDGE - EDGE, (Math.floor(rnd() * 9) + .5) / 9), c = Math.floor(rnd() * 3);
      if (cam.depth(p) < NEAR) continue;
      const q = cam.at(p);
      if (q[0] > 0 && q[0] < cam.W && q[1] > 0) out[c] += `M${q[0].toFixed(1)} ${q[1].toFixed(1)}h.01`;
    }
    return out.map((d, i) => (d ? `<path d="${d}" class="pa-sc-fan pa-sc-fan${i}"/>` : '')).join('');
  }
  /** 전광판·관중석·백스크린·담장입니다. 먼 것부터 그립니다. */
  function stands(cam) {
    const box = (x, y, z0, z1, cls) => area(cam, [[-x, y, z0], [x, y, z0], [x, y, z1], [-x, y, z1]], cls);
    let g = box(1500, 14300, 800, 1850, 'pa-sc-board') + box(1420, 14299, 1000, 1770, 'pa-sc-screen');
    for (let i = 0; i < 5; i += 1) g += strip(cam, -EDGE, EDGE, t => seat(t, i / 5), t => seat(t, (i + 1) / 5), i % 2 ? 'pa-sc-seat' : 'pa-sc-seat pa-sc-seat2');
    g += crowd(cam);
    for (let t = -60; t <= 60; t += 8) g += area(cam, [seat(t - .25, 0), seat(t + .25, 0), seat(t + .25, 1), seat(t - .25, 1)], 'pa-sc-aisle');
    g += strip(cam, -EDGE, EDGE, t => seat(t, 1), t => { const p = seat(t, 1); return [p[0], p[1], p[2] + 60]; }, 'pa-sc-rim');
    return g + strip(cam, -6, 6, t => polar(t, wallAt(t) + 100, 0), t => polar(t, wallAt(t) + 100, 800), 'pa-sc-eye')
      + strip(cam, -EDGE, EDGE, t => polar(t, wallAt(t), 0), t => polar(t, wallAt(t), WALL_H), 'pa-sc-wall')
      + strip(cam, -EDGE, EDGE, t => polar(t, wallAt(t), WALL_H - 35), t => polar(t, wallAt(t), WALL_H), 'pa-sc-pad');
  }
  /** 바닥입니다. 잔디 결, 내야 흙, 내야 잔디, 마운드, 파울 라인, 2루, 타석 순서로 겹칩니다. */
  function ground(cam) {
    const chalk = [], half = 1810, mid = SECOND / 2, mow = [];
    const arc = Array.from({ length: 41 }, (_, i) => { const t = (16.2 + i * 3.69) * RAD; return [Math.cos(t) * 2896, 1844 + Math.sin(t) * 2896, 0]; });
    for (let x = -9000; x < 9000; x += 1200) mow.push([x, x + 600]);
    const grass = mow.map(m => area(cam, [[m[0], 0, 0], [m[1], 0, 0], [m[1], 9500, 0], [m[0], 9500, 0]], 'pa-sc-mow')).join('');
    // 내야 잔디(마름모) 안의 결은 마름모 경계에서 자릅니다.
    const inner = [];
    for (let x = -1800; x < 1800; x += 600) {
      const y = v => half - Math.abs(v), c = [x, x + 300];
      inner.push(area(cam, [[c[0], mid - y(c[0]), 0], [c[1], mid - y(c[1]), 0], [c[1], mid + y(c[1]), 0], [c[0], mid + y(c[0]), 0]], 'pa-sc-mow'));
    }
    [-1, 1].forEach(function (s) {
      const x0 = s * 36.8, x1 = s * 158.8, y0 = -69.8, y1 = 113;
      [[[x0, y0, 0], [x0, y1, 0]], [[x0, y1, 0], [x1, y1, 0]], [[x1, y1, 0], [x1, y0, 0]], [[x1, y0, 0], [x0, y0, 0]]].forEach(l => chalk.push(stripe(cam, l[0], l[1], 'pa-sc-chalk')));
      chalk.push(stripe(cam, [s * 160, 160, 0], [s * 7060, 7060, 0], 'pa-sc-chalk'));
    });
    const base = [[-32, SECOND, 0], [32, SECOND, 0], [32, SECOND, 10], [-32, SECOND, 10]];
    return grass + area(cam, [[0, -130, 0]].concat(arc), 'pa-sc-dirt')
      + area(cam, [[0, mid - half, 0], [half, mid, 0], [0, mid + half, 0], [-half, mid, 0]], 'pa-sc-grass') + inner.join('')
      + area(cam, ring(SECOND, 396, 0), 'pa-sc-dirt') + area(cam, ring(21.6, 396, 0), 'pa-sc-dirt')
      + Array.from({ length: 9 }, (_, i) => area(cam, ring(1798 + i * 6, 274 - i * 22, i * 25.4 / 8), i < 5 ? 'pa-sc-dirt' : 'pa-sc-dirt pa-sc-top')).join('') + chalk.join('')
      + area(cam, base, 'pa-sc-chalk')
      + area(cam, [[-30.5, 1844, 21], [30.5, 1844, 21], [30.5, 1859, 25.4], [-30.5, 1859, 25.4]], 'pa-sc-chalk')
      + area(cam, [[0, 0, 0], [21.6, 21.6, 0], [21.6, 43.2, 0], [-21.6, 43.2, 0], [-21.6, 21.6, 0]], 'pa-sc-plate');
  }
  const drawn = new Map();   // 재생할 때 프레임마다 다시 만들지 않도록 카메라별로 한 번만 그립니다.
  /** 하늘·바닥·관중석까지 그린 야구장입니다. */
  function field(cam) {
    const key = [cam.pos, cam.at([0, 1000, 0]), cam.W, cam.H].join();
    if (!drawn.has(key)) {
      const far = cam.at([cam.pos[0], cam.pos[1] + 1e7, 0])[1];
      drawn.set(key, `<rect width="${cam.W}" height="${cam.H}" class="pa-sc-sky"/><rect y="${far.toFixed(1)}" width="${cam.W}" height="${Math.max(0, cam.H - far).toFixed(1)}" class="pa-sc-grass"/>` + ground(cam) + stands(cam));
    }
    return drawn.get(key);
  }
  function zone(cam, bot, top) {
    return area(cam, [[-21.6, 43.2, bot], [21.6, 43.2, bot], [21.6, 43.2, top], [-21.6, 43.2, top]], 'pa-sc-zone');
  }

  /**
   * 평균 궤적의 한 점입니다. 저장한 21점은 시간이 같은 간격이고 가속도가 일정해, 처음·가운데·끝 세 점으로 정확히 나옵니다.
   * path 는 [좌우 cm, 홈까지 m, 높이 cm], w 는 0(출발)~1(홈)입니다.
   */
  function point(path, w) {
    const n = path.length - 1, a = path[0], b = path[n / 2], c = path[n];
    const p = [0, 1, 2].map(i => a[i] * (1 - w) * (1 - 2 * w) + b[i] * 4 * w * (1 - w) + c[i] * w * (2 * w - 1));
    return [p[0], p[1] * 100, p[2]];
  }
  /** w0~w1 구간의 궤적 띠입니다. 실제 너비 5cm 라 가까울수록 굵어집니다. */
  function trail(cam, path, w0, w1, color, opacity) {
    if (w1 - w0 < 1e-6) return '';
    const n = Math.max(2, Math.ceil((w1 - w0) * 40)), pts = clip(cam, Array.from({ length: n + 1 }, (_, i) => point(path, w0 + (w1 - w0) * i / n)), false).map(cam.at);
    if (pts.length < 2) return '';
    const L = [], R = [];
    pts.forEach(function (p, i) {
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      const h = Math.max(1.1, 2.5 * p[2]) / len, nx = -(b[1] - a[1]) * h, ny = (b[0] - a[0]) * h;
      L.push([p[0] + nx, p[1] + ny]); R.unshift([p[0] - nx, p[1] - ny]);
    });
    return `<path d="${d2(L.concat(R))}Z" fill="${color}" fill-opacity="${opacity.toFixed(2)}"${opacity > .9 ? ' class="pa-sc-trail"' : ''}/>`;
  }
  /** 공입니다. 그 거리에서 보이는 크기이고, 너무 작으면 반지름 3.5칸으로 그립니다. */
  function ball(cam, p, color, opacity) {
    if (cam.depth(p) < NEAR) return '';
    const q = cam.at(p);
    return `<circle cx="${q[0].toFixed(1)}" cy="${q[1].toFixed(1)}" r="${Math.max(3.5, BALL_R * q[2]).toFixed(1)}" fill="${color}" opacity="${opacity}" class="pa-tn-dot"/>`;
  }

  const api = { EYE, BALL_R, camera, cameraOf, clip, field, zone, point, trail, ball };
  PA.scene = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
