/*
 * 선수 분석 '궤적' 카드입니다(1군 투수, 2026-12-30). 값은 GET /players/:id/tunnel 입니다.
 * 위쪽은 값 → HTML 순수 함수(Node 로 검증), 아래쪽 mount 만 화면(DOM)을 다룹니다.
 * 구종 이름·색은 js/stats/arsenal.js, 궤적 겹침 값과 색은 js/stats/tunnel.js 를 씁니다. 좌표는 x·높이 cm, 거리 m 입니다.
 * 타자·포수 시점의 원근 그림은 scene.js 가 그립니다. '존별 성적'과 한 카드에서 탭으로 바꿔 봅니다(2026-12-31, evan).
 */
(function (root) {
  'use strict';
  const PA = root.PlayerAnalytics = root.PlayerAnalytics || {};
  const A = () => root.TeamStats.arsenal;
  const FIRST_SEASON = 2017;
  const WIDE = 1000, NARROW = 400, HIGH = 440;     // 그림 크기(휴대폰은 좁게)
  const CLOSE_W = 400, CLOSE_H = 216;             // 결정 시점 확대 그림의 크기
  const FEW = 50;               // 유인구·스윙이 이보다 적으면 흐리게 보입니다.
  const SLOW = 7, HOLD_MS = 1100, END_MS = 900;   // 재생: 7배 느리게, 결정 시점에서 멈춤, 끝에서 멈춤
  const KEY_MS = 10;            // 시간 막대에서 화살표 키를 한 번 누를 때 움직이는 시간
  const ICON = { play: 'M7 4.5v15l12.5-7.5z', pause: 'M7 5h3.6v14H7zM13.4 5H17v14h-3.6z' };

  // 카드 맨 아래 안내입니다. 글머리표 목록으로 문장마다 한 줄씩 보입니다.
  const notes = () => [
    root.TeamStats.tunnel.TERM,
    root.TeamStats.tunnel.WHAT,
    '두 구종이 겹쳐 보여도 홈 간격이 작으면 비슷한 공일 뿐입니다.',
    '궤적 겹침은 투구 스타일을 보는 값이라 높다고 해서 성적이 좋은 것은 아닙니다.',
    '유인구 스윙%는 존 밖 공에 스윙한 비율, 헛스윙%는 스윙 가운데 헛스윙한 비율입니다.',
    '유인구나 스윙이 50개보다 적으면 흐리게 표시합니다.',
    root.TeamStats.tunnel.CUTOFF + '(포심이 적으면 가장 빠른 구종 기준).',
    '시간은 홈에서 16.8m(55피트) 떨어진 곳부터 잽니다.',
    '60구 이상 던진 구종만 보여 줍니다.',
    '타자 눈은 높이 160cm, 홈플레이트 가운데에서 옆으로 90cm 떨어진 곳에 있다고 가정했습니다.',
    '확대 그림의 cm는 기준 구종과 좌우·높이로 벌어진 간격이고, m는 앞뒤로 떨어진 거리입니다.',
  ];

  const nameOf = c => A().NAMES[c] || c;
  const josa = (n, a, b) => n + ((n.charCodeAt(n.length - 1) - 0xAC00) % 28 ? a : b);   // 받침이 있으면 a, 없으면 b
  const withOf = c => josa(nameOf(c), '과', '와');   // 포심과, 싱커와
  const colorOf = c => A().COLORS[c] || A().COLORS.OT;
  const objects = t => ((t && t.rows) || []).map(a => Object.fromEntries(t.cols.map((c, i) => [c, a[i]])));
  const pct = (a, b) => (b > 0 ? 100 * a / b : null);
  const p0 = v => (v === null || v === undefined ? '-' : v.toFixed(0) + '%');

  /** 응답을 시즌 → { R|L: { n, tc, zone, types, pairs } } 로 바꿉니다. */
  function parse(res) {
    const out = {}, lgT = {}, lgP = {}, ov = root.TeamStats.tunnel.overlap;
    const L = (res && res.league) || {};
    (L.types || []).forEach(r => { lgT[r[0] + r[1]] = { chase: pct(r[3], r[2]), whiff: pct(r[5], r[4]) }; });
    (L.pairs || []).forEach(r => { lgP[r[0] + r[1] + r[2]] = ov(r[3]); });
    objects(res && res.types).forEach(function (r) {
      const y = out[r.season] || (out[r.season] = {});
      const v = y[r.side] || (y[r.side] = { side: r.side, n: r.n_side, tc: r.tc_ms, zone: [r.zone_bot_cm, r.zone_top_cm], types: [], pairs: [] });
      const lg = lgT[r.season + r.pitch_code] || {};
      v.types.push({ k: r.pitch_code, n: r.n, pct: pct(r.n, r.n_side), v: r.speed, fl: r.fly_ms, c: JSON.parse(r.dec_pos), path: JSON.parse(r.path),
        chase: pct(r.o_sw, r.o_n), no: r.o_n, whiff: pct(r.wh, r.sw), ns: r.sw, lgChase: lg.chase, lgWhiff: lg.whiff });
    });
    objects(res && res.pairs).sort((a, b) => b.err - a.err).forEach(function (r) {
      const v = out[r.season] && out[r.season][r.side];
      if (v) v.pairs.push({ a: r.code_a, b: r.code_b, na: r.n_a, nb: r.n_b, e: ov(r.err), dec: r.gap_dec_cm, home: r.gap_home_cm, lg: lgP[r.season + r.code_a + r.code_b] });
    });
    Object.values(out).forEach(y => ['R', 'L'].forEach(h => { if (y[h]) { y[h].types.sort((a, b) => b.n - a.n); } }));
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

  /** 타자·포수 시점의 궤적과 공입니다. 결정 시점 뒤는 흐리게 그립니다. ms 를 주면 그때까지 날아간 모습입니다. */
  function flight(eye, v, on, ms, W) {
    const S = PA.scene, cam = S.cameraOf(eye, v.side, W, HIGH), T = v.types.slice().reverse(), c = t => colorOf(t.k), o = t => on(t.k);
    const own = q => [q[0], q[1] * 100, q[2]];
    let g = eye === 'catcher' ? S.zone(cam, v.zone[0], v.zone[1]) : '';
    if (ms === null) {
      g += T.map(t => S.trail(cam, t.path, v.tc / t.fl, 1, c(t), o(t) * .4)).join('') + T.map(t => S.trail(cam, t.path, 0, v.tc / t.fl, c(t), o(t))).join('')
        + T.map(t => S.ball(cam, own(t.c), c(t), o(t))).join('') + (eye === 'catcher' ? T.map(t => S.ball(cam, S.point(t.path, 1), c(t), o(t))).join('') : '');
    } else {
      const w = t => Math.max(0, Math.min(1, ms / t.fl));
      g += T.map(t => S.trail(cam, t.path, 0, 1, c(t), o(t) * .16)).join('') + T.map(t => S.trail(cam, t.path, 0, w(t), c(t), o(t))).join('')
        + T.map(t => S.ball(cam, S.point(t.path, w(t)), c(t), o(t))).join('');
    }
    return g;
  }
  /** 이름표가 겹치지 않게 위아래로 벌립니다. */
  function spread(list, gap, lo, hi) {
    list.sort((a, b) => a.y - b.y);
    for (let k = 0; k < 60; k++) for (let i = 1; i < list.length; i++) {
      const d = gap - (list[i].y - list[i - 1].y);
      if (d > 0) { list[i].y += d / 2; list[i - 1].y -= d / 2; }
    }
    for (let i = 0; i < list.length; i++) list[i].y = Math.max(i ? list[i - 1].y + gap : lo, list[i].y);
    for (let i = list.length - 1; i >= 0; i--) list[i].y = Math.min(i < list.length - 1 ? list[i + 1].y - gap : hi, list[i].y);
    return list;
  }

  /**
   * 결정 시점의 공을 정면에서 본 확대 그림입니다(evan 26-12-31). 공 크기와 간격이 같은 비율이고, 숫자는 기준 구종과의 간격입니다.
   * 비교를 고르면 그 두 구종만 크게 보입니다. 간격은 궤적 겹침 표의 '결정 시점 간격'과 같은 값입니다.
   */
  function closeup(v, on, x, y) {
    const T = v.types.filter(t => on(t.k) === 1), base = T.find(t => t.k === 'FF') || T.slice().sort((a, b) => a.c[1] - b.c[1])[0];
    const xs = T.map(t => t.c[0]), zs = T.map(t => t.c[2]), mx = (Math.min(...xs) + Math.max(...xs)) / 2, mz = (Math.min(...zs) + Math.max(...zs)) / 2;
    const k = Math.min(9, 170 / (Math.max(...xs) - Math.min(...xs) + 9), 152 / (Math.max(...zs) - Math.min(...zs) + 9));
    const X = t => x + 100 + (t.c[0] - mx) * k, Y = t => y + 128 - (t.c[2] - mz) * k, r = PA.scene.BALL_R * k;
    const say = function (t) {
      if (t === base) return T.length > 1 ? '기준' : '';
      const q = pairOf(v, base.k, t.k), far = t.c[1] - base.c[1];
      return (q ? q.dec : Math.hypot(t.c[0] - base.c[0], t.c[2] - base.c[2])).toFixed(0) + 'cm' + (Math.abs(far) < .05 ? '' : `, ${Math.abs(far).toFixed(1)}m ${far > 0 ? '뒤' : '앞'}`);
    };
    let g = `<rect x="${x}" y="${y}" width="${CLOSE_W}" height="${CLOSE_H}" rx="8" class="pa-tn-close"/><text x="${x + 14}" y="${y + 22}" class="pa-tn-name">결정 시점의 공 위치(정면)</text>`
      + `<text x="${x + 14}" y="${y + 38}">${T.length > 1 ? `숫자는 ${withOf(base.k)}의 간격, ` : ''}공 지름은 7.3cm</text>`;
    g += T.slice().reverse().map(t => `<circle cx="${X(t).toFixed(1)}" cy="${Y(t).toFixed(1)}" r="${r.toFixed(1)}" fill="${colorOf(t.k)}" fill-opacity="0.82" class="pa-tn-dot"/>`).join('')
      + T.map(t => (t === base ? '' : `<path d="M${X(base).toFixed(1)} ${Y(base).toFixed(1)}L${X(t).toFixed(1)} ${Y(t).toFixed(1)}" class="pa-tn-gap"/>`)).join('');
    spread(T.map(t => ({ t: t, y: Y(t) })), 20, y + 62, y + CLOSE_H - 16).forEach(function (l) {
      g += `<path d="M${(X(l.t) + r + 2).toFixed(1)} ${Y(l.t).toFixed(1)}L${x + 214} ${l.y.toFixed(1)}" class="pa-tn-lead"/>`
        + `<circle cx="${x + 222}" cy="${l.y.toFixed(1)}" r="4" fill="${colorOf(l.t.k)}"/><text x="${x + 232}" y="${(l.y + 4).toFixed(1)}"><tspan class="pa-tn-name">${nameOf(l.t.k)}</tspan><tspan dx="8">${say(l.t)}</tspan></text>`;
    });
    return g;
  }
  /** 야구장 그림에서 결정 시점의 공이 모인 자리입니다. 확대 그림까지 선으로 잇습니다. */
  function lens(cam, v, on, to) {
    const P = v.types.filter(t => on(t.k) === 1).map(t => cam.at([t.c[0], t.c[1] * 100, t.c[2]]));
    const x = P.reduce((a, p) => a + p[0], 0) / P.length, y = P.reduce((a, p) => a + p[1], 0) / P.length;
    const r = Math.max(...P.map(p => Math.hypot(p[0] - x, p[1] - y))) + 10, d = to && Math.hypot(to[0] - x, to[1] - y);
    return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${r.toFixed(1)}" class="pa-tn-lens"/>`
      + (to ? `<path d="M${(x + (to[0] - x) * r / d).toFixed(1)} ${(y + (to[1] - y) * r / d).toFixed(1)}L${to[0]} ${to[1]}" class="pa-tn-lens"/>` : '');
  }

  const inside = W => W > 2 * CLOSE_W;   // 확대 그림을 야구장 그림 안에 둘 만큼 넓은지
  /** 야구장 위에 궤적과 확대 그림을 얹습니다. 좁은 화면의 확대 그림은 nearSvg 가 그립니다. 재생할 때는 pa-tn-air 안만 바꿉니다. */
  function sceneSvg(eye, v, on, ms, W) {
    const S = PA.scene, cam = S.cameraOf(eye, v.side, W, HIGH), wide = inside(W), left = v.side !== 'L';
    const x = left ? 14 : W - 14 - CLOSE_W, y = HIGH - 14 - CLOSE_H;   // 공이 지나가지 않는 쪽 잔디 위
    return `<svg viewBox="0 0 ${W} ${HIGH}" class="pa-tn-scene" role="img" aria-label="${eye === 'catcher' ? '포수' : '타자'} 시점 평균 궤적">${S.field(cam)}<g class="pa-tn-air">${flight(eye, v, on, ms, W)}</g>`
      + lens(cam, v, on, wide ? [left ? x + CLOSE_W : x, y + 8] : null) + (wide ? closeup(v, on, x, y) : '') + '</svg>';
  }
  /** 좁은 화면에서 조작부 아래에 따로 두는 확대 그림입니다. 넓은 화면과 '옆에서'는 비웁니다. */
  function nearSvg(eye, v, on, W) {
    return eye === 'side' || inside(W) ? '' : `<svg viewBox="0 0 ${CLOSE_W} ${CLOSE_H}" class="pa-tn-below" role="img" aria-label="결정 시점의 공 위치">${closeup(v, on, 0, 0)}</svg>`;
  }

  function sideSvg(v, on, ms, W) {
    const H = HIGH, L = 34, R = 84, X = y => L + (17 - y) / 17 * (W - L - R), Y = z => H - 34 - z * 1.8, home = X(.43);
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

  const EYES = {
    batter: ['타자 시점', '공은 결정 시점의 위치에 그렸습니다. 그 뒤 궤적은 흐리게 표시했습니다', (v, on, ms, W) => sceneSvg('batter', v, on, ms, W)],
    catcher: ['포수 시점', '작은 공은 결정 시점의 위치, 큰 공은 홈에 도착한 위치입니다', (v, on, ms, W) => sceneSvg('catcher', v, on, ms, W)],
    side: ['옆에서', '구종별 평균 높이와 홈까지의 거리입니다', sideSvg],
  };

  const pairOf = (v, a, b) => v.pairs.find(q => (q.a === a && q.b === b) || (q.a === b && q.b === a)) || null;

  /** 궤적 겹침 표 n줄의 [색칠한 칸 전체 높이, 칸 하나 높이]입니다. 옆 상자와 높이를 맞춥니다(evan 26-12-31). 칸 사이는 2px 입니다. */
  function mxSize(n) {
    const all = Math.max(150, 38 * n - 2);
    return [all, (all - 2 * (n - 1)) / n];
  }

  function matrixHtml(v, sel) {
    const T = v.types.filter(t => v.pairs.some(q => q.a === t.k || q.b === t.k)), few = v.types.filter(t => !T.includes(t));
    const head = '<h4>결정 시점까지 궤적 겹침</h4><p class="pa-tn-sub">100%에 가까울수록 구분하기 어렵고, 0%에 가까울수록 쉽습니다'
      + (few.length && T.length ? `. ${josa(few.map(t => nameOf(t.k)).join('·'), '은', '는')} 투구 수가 적어 뺐습니다` : '') + '</p>';
    if (!T.length) return head + '<p class="pa-tn-sub">비교할 만큼 던진 구종이 두 개가 안 됩니다.</p>';
    const rows = T.slice(1).map((r, i) => `<tr><th scope="row">${nameOf(r.k)}</th>` + T.slice(0, -1).map(function (c, j) {
      const q = j > i ? null : pairOf(v, r.k, c.k);
      if (!q) return '<td></td>';
      const say = `${nameOf(q.a)} ${q.na}구 vs ${nameOf(q.b)} ${q.nb}구`;
      return `<td><button type="button" class="pa-tn-cell" data-a="${q.a}" data-b="${q.b}" aria-pressed="${sel === q}" aria-label="${say}, 궤적 겹침 ${Math.round(q.e)}%" title="${say}" style="${root.TeamStats.tunnel.shade(q.e)}">${Math.round(q.e)}%</button></td>`;
    }).join('') + '</tr>').join('');
    const s = sel || v.pairs[0], size = mxSize(T.length - 1), dot = (c, end) => `<span><i style="background:${colorOf(c)}"></i>${nameOf(c)}${end}</span>`;
    const item = (k, x) => `<div><dt>${k}</dt><dd>${x}</dd></div>`;
    return head + `<table class="pa-tn-mx" style="--cell:${size[1].toFixed(2)}px"><tbody>${rows}<tr><th></th>${T.slice(0, -1).map(t => `<th scope="col">${nameOf(t.k)}</th>`).join('')}</tr></tbody></table>`
      + `<div class="pa-tn-sel" style="--box:${size[0]}px"><p><small>${sel ? '고른 두 구종' : v.pairs.length > 1 ? '가장 많이 겹치는 두 구종' : '비교 구종'}</small><strong>${dot(s.a, ' vs')} ${dot(s.b, '')}</strong><b>${Math.round(s.e)}%</b></p>`
      + `<dl>${item('투구 수', `${s.na}구 vs ${s.nb}구`)}${s.lg === undefined ? '' : item('리그 평균 겹침', Math.round(s.lg) + '%')}`
      + `${item('결정 시점 간격', s.dec.toFixed(0) + 'cm')}${item('홈 간격', s.home.toFixed(0) + 'cm')}</dl></div>`;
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
      + '</tbody></table></div>';
  }

  const onOf = sel => k => (!sel || k === sel.a || k === sel.b ? 1 : .13);

  const lastOf = v => Math.ceil(Math.max(...v.types.map(t => t.fl)));   // 시간 막대의 오른쪽 끝
  const clock = ms => ((ms || 0) / 1000).toFixed(3) + '초';
  const atStop = (ms, tc) => ms !== null && Math.abs(ms - tc) < 1.5;

  /** 그림 아래 조작부입니다: 재생 버튼, 시간 막대와 그 위의 '결정 시점' 표시, 시간. --d 는 막대에서 결정 시점의 자리(0~1)입니다. */
  function dockHtml(v) {
    const last = lastOf(v);
    return `<div class="pa-tn-dock"><button type="button" id="pa-tn-play" aria-label="재생"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${ICON.play}"/></svg></button>`
      + `<div class="pa-tn-rail" style="--p:0;--d:${(v.tc / last).toFixed(4)}"><button type="button" id="pa-tn-stop" aria-label="결정 시점에서 멈춤" aria-pressed="false">결정 시점</button>`
      + `<input type="range" id="pa-tn-time" min="0" max="${last}" value="0" step="1" aria-label="공이 날아간 시간" aria-valuetext="${clock(null)}"></div><span id="pa-tn-now">${clock(null)}</span></div>`;
  }

  function bodyHtml(v, sel, eye, W) {
    const on = onOf(sel), key = EYES[eye] ? eye : 'batter', E = EYES[key];
    const leg = `<div class="pa-tn-leg">${v.types.map(t => `<span><i style="background:${colorOf(t.k)}"></i>${nameOf(t.k)}</span>`).join('')}</div>`;
    return `<div class="pa-tn-body"><div><div class="pa-tn-eye" role="group" aria-label="보는 시점">${Object.keys(EYES).map(k => `<button type="button" class="pa-tn-view-btn${EYES[k] === E ? ' active' : ''}" data-eye="${k}" aria-pressed="${EYES[k] === E}">${EYES[k][0]}</button>`).join('')}</div>`
      + `<p class="pa-tn-sub">${E[1]}</p><div id="pa-tn-front">${E[2](v, on, null, W || WIDE)}</div>${dockHtml(v)}<div id="pa-tn-near">${nearSvg(key, v, on, W || WIDE)}</div>${leg}</div>`
      + `<div class="pa-tn-mxbox">${matrixHtml(v, sel)}</div></div>${resultHtml(v)}`
      + `<ul class="pa-tn-notes">${notes().map(n => `<li>${n}</li>`).join('')}</ul>`;
  }

  /** 재생 상태를 dt(ms)만큼 넘깁니다. s = { t, hold, end } → 새 상태, 다 끝나면 null. */
  function advance(s, dt, tc, last) {
    if (s.hold > 0) return { t: s.t, hold: s.hold - dt, end: s.end };
    if (s.end !== null) return s.end - dt <= 0 ? null : { t: last, hold: 0, end: s.end - dt };
    const t = s.t + dt / SLOW;
    if (s.t < tc && t >= tc) return { t: tc, hold: HOLD_MS, end: null };
    return t >= last ? { t: last, hold: 0, end: END_MS } : { t: t, hold: 0, end: null };
  }

  /** 카드를 붙입니다. el = { season, side, body } 요소(시즌·타자 손 고르기, 본문). 돌려주는 함수는 재생을 그 자리에서 멈춥니다. */
  function mount(el, data) {
    const years = seasons(data);
    let year = years[0], side = data[year].R ? 'R' : 'L', sel = null, eye = 'batter', ms = null, raf = 0;
    const view = () => data[year][side], id = x => root.document.getElementById(x);
    const stop = () => { root.cancelAnimationFrame(raf); raf = 0; }, wide = () => (root.innerWidth <= 640 ? NARROW : WIDE);
    function frame() {
      const v = view(), on = onOf(sel);
      const W = wide(), air = id('pa-tn-front').querySelector('.pa-tn-air');
      if (air && air.ownerSVGElement.viewBox.baseVal.width === W) air.innerHTML = flight(eye, v, on, ms, W);
      else { id('pa-tn-front').innerHTML = EYES[eye][2](v, on, ms, W); id('pa-tn-near').innerHTML = nearSvg(eye, v, on, W); }
      const bar = id('pa-tn-time'), btn = id('pa-tn-play'), stopped = atStop(ms, v.tc);
      bar.value = String(ms || 0);
      bar.parentNode.style.setProperty('--p', ((ms || 0) / lastOf(v)).toFixed(4));
      bar.setAttribute('aria-valuetext', clock(ms) + (stopped ? ', 결정 시점' : ''));
      btn.setAttribute('aria-label', raf ? '멈춤' : ms === null ? '재생' : '이어서 재생');
      btn.querySelector('path').setAttribute('d', raf ? ICON.pause : ICON.play);
      id('pa-tn-stop').setAttribute('aria-pressed', String(stopped));
      id('pa-tn-now').textContent = clock(ms);
    }
    const seek = t => { stop(); ms = t; frame(); };   // 재생을 멈추고 그 시각으로 갑니다.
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
      el.side.innerHTML = [['R', '우타자 상대'], ['L', '좌타자 상대']].filter(h => y[h[0]]).map(h => `<option value="${h[0]}">${h[1]}</option>`).join('');
      el.side.value = side;
      el.body.innerHTML = bodyHtml(view(), sel, eye, wide());
    }
    el.season.innerHTML = years.map(y => `<option value="${y}">${y}</option>`).join('');
    el.season.onchange = () => { year = Number(el.season.value); sel = null; draw(); };
    el.side.onchange = () => { side = el.side.value; sel = null; draw(); };
    el.body.onclick = function (e) {
      const b = e.target.closest('button');
      if (!b) return;
      if (b.id === 'pa-tn-play') { if (raf) { stop(); frame(); } else play(); return; }
      if (b.id === 'pa-tn-stop') { seek(view().tc); return; }   // 이어서 재생하면 여기서부터 갑니다.
      if (b.dataset.eye) {   // 재생 중이어도 그 자리에서 시점만 바꿉니다.
        eye = b.dataset.eye;
        el.body.innerHTML = bodyHtml(view(), sel, eye, wide());
        frame();
        el.body.querySelector(`[data-eye="${eye}"]`).focus({ preventScroll: true });
        return;
      }
      const q = pairOf(view(), b.dataset.a, b.dataset.b);
      sel = sel === q ? null : q;
      draw();
      const again = el.body.querySelector(`.pa-tn-cell[data-a="${b.dataset.a}"][data-b="${b.dataset.b}"]`);
      if (again) again.focus({ preventScroll: true });
    };
    el.body.oninput = e => { if (e.target.id === 'pa-tn-time') seek(Number(e.target.value)); };
    el.body.onkeydown = function (e) {   // 화살표 키의 기본 걸음(0.001초)은 너무 짧아 0.01초씩 움직입니다.
      const d = { ArrowRight: KEY_MS, ArrowUp: KEY_MS, ArrowLeft: -KEY_MS, ArrowDown: -KEY_MS }[e.key];
      if (e.target.id !== 'pa-tn-time' || !d) return;
      e.preventDefault();
      seek(Math.max(0, Math.min(lastOf(view()), (ms || 0) + d)));
    };
    draw();
    return () => { if (raf) { stop(); frame(); } };
  }

  const api = { WIDE, FIRST_SEASON, SLOW, HOLD_MS, END_MS, parse, seasons, part, spread, pairOf, onOf, closeup, sceneSvg, nearSvg, sideSvg, mxSize, matrixHtml, resultHtml, bodyHtml, clock, atStop, advance, mount };
  PA.tunnel = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
