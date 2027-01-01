/*
 * 선수 분석 '존별 성적' 카드(Savant Zone Charts 모양, 2026-12-30)를 만드는 순수 함수입니다.
 * 비교 시즌을 고르면 지표마다 비교 시즌·고른 시즌·차이(고른 시즌 - 비교 시즌) 그림 세 개를 나란히 놓습니다.
 * GET /players/{id}/zones 응답(시즌 × 상대 손 × 존 칸의 개수)을 받아 고른 시즌·상대 손으로 더하고,
 * 지표마다 존 그림(SVG 글자)을 하나씩 만듭니다. 화면(DOM)에는 손대지 않습니다.
 * 타구 속도·배트 속도 같은 스탯캐스트 지표는 KBO 공개 자료에 없어 두지 않습니다(evan).
 */
(function (root) {
  'use strict';
  const PA = root.PlayerAnalytics = root.PlayerAnalytics || {};

  const MIN_COLOR = 10;   // 분모가 이보다 작은 칸은 값만 보이고 색을 칠하지 않습니다.
  const DIFF_FULL = 0.8;  // 차이 그림은 가장 큰 차이의 80% 부터 가장 진합니다(Savant 와 같음).
  const RED = '210,45,73', BLUE = '54,97,173';

  // 존 번호 → [이름, 도형, 글자 자리]. 포수 시점이고 좌표는 가로 100, 세로 110 입니다(존 안은 20~80, 19~91).
  // edge 는 존 왼쪽 끝의 가로 자리입니다. 비교 그림은 작아서 존 안을 넓혀(10~90) 글자를 키웁니다.
  function cellsOf(edge, tx) {
    const L = edge, R = 100 - edge, w = (R - L) / 3;
    const c = {
      11: ['존 밖 왼쪽 위', 'M0 0H50V19H' + L + 'V55H0Z', tx, 12], 12: ['존 밖 오른쪽 위', 'M50 0H100V55H' + R + 'V19H50Z', 100 - tx, 12],
      13: ['존 밖 왼쪽 아래', 'M0 55H' + L + 'V91H50V110H0Z', tx, 103], 14: ['존 밖 오른쪽 아래', 'M' + R + ' 55H100V110H50V91H' + R + 'Z', 100 - tx, 103],
    };
    ['왼쪽 위', '가운데 위', '오른쪽 위', '왼쪽 가운데', '한가운데', '오른쪽 가운데', '왼쪽 아래', '가운데 아래', '오른쪽 아래'].forEach(function (name, i) {
      const x = L + w * (i % 3), y = 19 + 24 * Math.floor(i / 3), f = function (v) { return +v.toFixed(2); };
      c[i + 1] = [name, 'M' + f(x) + ' ' + y + 'h' + f(w) + 'v24h-' + f(w) + 'Z', f(x + w / 2), y + 14.4];
    });
    return c;
  }
  const CELLS = cellsOf(20, 15), WIDE = cellsOf(10, 20);
  const ZONES = [11, 12, 13, 14, 1, 2, 3, 4, 5, 6, 7, 8, 9];
  // 투수 시점(view 'pitcher')은 좌우를 뒤집어 그립니다. 존 번호는 그대로 두고 자리와 자리 이름만 맞은편 칸 것을 씁니다.
  const MIRROR = { 1: 3, 3: 1, 4: 6, 6: 4, 7: 9, 9: 7, 11: 12, 12: 11, 13: 14, 14: 13 };
  function placeOf(z, view) { return view === 'pitcher' ? MIRROR[z] || z : z; }

  function num(v) { const n = Number(v); return Number.isFinite(n) ? n : 0; }
  function comma(n) { return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }
  function esc(s) {
    return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; });
  }
  function tb(s) { return s.b1 + 2 * s.b2 + 3 * s.b3 + 4 * s.hr; }

  /**
   * 지표 목록입니다. part(칸 합, 전체 합) → [분자, 분모]. good 은 값이 클수록 좋은 쪽('bat' 타자, 'pit' 투수, null 은 좋고 나쁨 없음),
   * mid·span 은 색 기준입니다: 2024~2026 정규시즌 리그 평균과, 선수별 칸 값의 위·아래 10% 까지의 거리(그 이상이면 가장 진함).
   * kind 'count' 는 개수라 그 그림에서 가장 큰 칸이 가장 진합니다.
   * kind 'rv' 는 그 선수 쪽 부호의 Run Value 합(점)이라 늘 + 가 빨강이고(good 없음), Savant 처럼 한 시즌 ±10점에서 가장 진합니다
   * (2021~2023 공 1,000개 이상 선수의 칸 값 절댓값 상위 10% 가 투수 8.8, 타자 9.5점).
   */
  const RV_TIP = ' 공마다 볼카운트·주자·아웃별 기대 득점이 얼마나 바뀌었는지 더한 값(점)입니다.';
  function rv(key, name, den, tip, part) {
    return { key: key, group: 'rv', label: 'Run Value (' + name + ')', kind: 'rv', good: null, mid: 0, span: 10, names: ['', den], tip: tip + RV_TIP, part: part };
  }
  const METRICS = [
    rv('rv', '전체', '공', '그 칸에 들어온 모든 공의 Run Value입니다.', function (s) { return [s.rv_sw + s.rv_tk, s.n_sw + s.n_tk]; }),
    rv('rv_sw', '스윙', '스윙', '그 칸에서 스윙한 공만 더한 Run Value입니다.', function (s) { return [s.rv_sw, s.n_sw]; }),
    rv('rv_tk', '테이크', '테이크', '그 칸에서 스윙하지 않은 공만 더한 Run Value입니다.', function (s) { return [s.rv_tk, s.n_tk]; }),
    rv('rv_ct', '컨택', '컨택', '스윙해서 맞힌 공(파울 포함)만 더한 Run Value입니다.', function (s) { return [s.rv_ct, s.n_ct]; }),
    { key: 'ba', label: '타율', kind: 'avg', good: 'bat', mid: 0.269, span: 0.14, names: ['안타', '타수'], tip: '안타 ÷ 타수입니다.',
      part: function (s) { return [s.h, s.ab]; } },
    { key: 'slg', label: '장타율', kind: 'avg', good: 'bat', mid: 0.404, span: 0.29, names: ['루타', '타수'], tip: '루타 ÷ 타수입니다(1루타 1, 2루타 2, 3루타 3, 홈런 4).',
      part: function (s) { return [tb(s), s.ab]; } },
    { key: 'iso', label: 'ISO', kind: 'avg', good: 'bat', mid: 0.135, span: 0.17, names: ['루타 - 안타', '타수'], tip: '장타율에서 타율을 뺀 값입니다. 장타만 따로 봅니다.',
      part: function (s) { return [tb(s) - s.h, s.ab]; } },
    { key: 'woba', label: 'wOBA', needsW: true, kind: 'avg', good: 'bat', mid: 0.332, span: 0.14, names: ['', 'AB + BB + SF + HBP'], tip: '가중 출루율입니다. 시즌 가중치는 선수 통계와 같습니다. 존 밖 칸은 볼넷이 들어가 타율보다 높게 나옵니다.',
      part: function (s) { return [s.wnum, s.wden]; } },
    { key: 'babip', label: 'BABIP', kind: 'avg', good: 'bat', mid: 0.318, span: 0.12, names: ['안타 - 홈런', '타수 - 삼진 - 홈런 + 희생플라이'], tip: '홈런을 뺀 인플레이 타구가 안타가 된 비율입니다.',
      part: function (s) { return [s.h - s.hr, s.ab - s.so - s.hr + s.sf]; } },
    { key: 'hr', label: '홈런', kind: 'count', good: 'bat', names: ['홈런', '타석'], tip: '그 칸의 공으로 나온 홈런 수입니다.',
      part: function (s) { return [s.hr, s.pa]; } },
    { key: 'pct', label: '투구 비율 (%)', kind: 'pct', good: null, mid: 100 / 13, span: 12, names: ['공', '전체 공'], tip: '전체 공 가운데 그 칸에 들어온 공의 비율입니다. 13칸을 더하면 100%입니다.',
      part: function (s, all) { return [s.n, all.n]; } },
    { key: 'swing', label: '스윙% (Swing%)', kind: 'pct', good: null, mid: 45.5, span: 30, names: ['스윙', '공'], tip: '스윙 ÷ 공 × 100입니다. 번트 시도도 스윙으로 셉니다.',
      part: function (s) { return [s.sw, s.pd_n]; } },
    { key: 'whiff', label: '헛스윙/스윙 (Whiff%)', kind: 'pct', good: 'pit', mid: 21.8, span: 21, names: ['헛스윙', '스윙'], tip: '헛스윙 ÷ 스윙 × 100입니다.',
      part: function (s) { return [s.wh, s.sw]; } },
    { key: 'k', label: '삼진% (K%)', kind: 'pct', good: 'pit', mid: 19.4, span: 18, names: ['삼진', '타석'], tip: '삼진 ÷ 그 칸의 공으로 끝난 타석 × 100입니다. 낫아웃 출루도 삼진입니다.',
      part: function (s) { return [s.so, s.pa]; } },
    { key: 'h', label: '안타', kind: 'count', good: 'bat', names: ['안타', '타석'], tip: '그 칸의 공으로 나온 안타 수입니다.',
      part: function (s) { return [s.h, s.pa]; } },
    { key: 'bbe', label: '타구 수', kind: 'count', good: null, names: ['타구', '타석'], tip: '그 칸의 공이 맞아 나가 타석이 끝난 수입니다.',
      part: function (s) { return [s.bbe, s.pa]; } },
    // 여기부터는 '지표 더 보기' 를 눌러야 나옵니다(more).
    { key: 'obp', more: true, label: '출루율', kind: 'avg', good: 'bat', mid: 0.344, span: 0.15, names: ['안타 + 볼넷 + 몸에 맞는 볼', '타수 + 볼넷 + 몸에 맞는 볼 + 희생플라이'], tip: '그 칸의 공으로 끝난 타석의 출루율입니다. 볼넷이 존 밖 칸에 몰려 존 밖 칸의 출루율이 높게 나옵니다.',
      part: function (s) { return [s.h + s.bb + s.hbp, s.wden0]; } },
    { key: 'bacon', more: true, label: 'BACON', kind: 'avg', good: 'bat', mid: 0.345, span: 0.12, names: ['안타', '타수 - 삼진'], tip: '삼진을 뺀 타수의 타율입니다. 맞아 나간 공만 보고 홈런도 넣습니다.',
      part: function (s) { return [s.h, s.ab - s.so]; } },
    { key: 'wobacon', more: true, label: 'wOBA (Contact)', kind: 'avg', good: 'bat', mid: 0.369, span: 0.155, names: ['', '타수 - 삼진 + 희생플라이'], tip: '맞아 나간 공의 wOBA입니다. 삼진·볼넷·몸에 맞는 볼은 뺍니다.', needsW: true,
      part: function (s) { return [s.cnum, s.wden > 0 ? s.ab - s.so + s.sf : 0]; } },
    { key: 'bb', more: true, label: '볼넷% (BB%)', kind: 'pct', good: 'bat', mid: 9, span: 22, names: ['볼넷', '타석'], tip: '볼넷 ÷ 그 칸의 공으로 끝난 타석 × 100입니다. 네 번째 볼이 들어온 칸에 셉니다.',
      part: function (s) { return [s.bb, s.pa]; } },
    { key: 'xbh', more: true, label: '장타', kind: 'count', good: 'bat', names: ['장타', '타석'], tip: '그 칸의 공으로 나온 2루타·3루타·홈런 수입니다.',
      part: function (s) { return [s.b2 + s.b3 + s.hr, s.pa]; } },
    { key: 'so', more: true, label: '삼진', kind: 'count', good: 'pit', names: ['삼진', '타석'], tip: '그 칸의 공으로 끝난 삼진 수입니다.',
      part: function (s) { return [s.so, s.pa]; } },
    { key: 'b1', more: true, label: '1루타', kind: 'count', good: 'bat', names: ['1루타', '타석'], tip: '그 칸의 공으로 나온 1루타 수입니다.',
      part: function (s) { return [s.b1, s.pa]; } },
    { key: 'b2', more: true, label: '2루타', kind: 'count', good: 'bat', names: ['2루타', '타석'], tip: '그 칸의 공으로 나온 2루타 수입니다.',
      part: function (s) { return [s.b2, s.pa]; } },
    { key: 'b3', more: true, label: '3루타', kind: 'count', good: 'bat', names: ['3루타', '타석'], tip: '그 칸의 공으로 나온 3루타 수입니다.',
      part: function (s) { return [s.b3, s.pa]; } },
    { key: 'n', more: true, label: '투구 수', kind: 'count', good: null, names: ['공', '전체 공'], tip: '그 칸에 들어온 투구 수입니다.',
      part: function (s, all) { return [s.n, all.n]; } },
    { key: 'sw', more: true, label: '스윙 수', kind: 'count', good: null, names: ['스윙', '공'], tip: '그 칸의 공에 스윙한 수입니다.',
      part: function (s) { return [s.sw, s.pd_n]; } },
    { key: 'wh', more: true, label: '헛스윙 수', kind: 'count', good: 'pit', names: ['헛스윙', '스윙'], tip: '그 칸의 공에 헛스윙한 수입니다.',
      part: function (s) { return [s.wh, s.sw]; } },
  ];

  /** API 응답(cols + rows)을 줄 객체로 바꿉니다. */
  function fromApi(res) {
    const cols = (res && res.cols) || [];
    return ((res && res.rows) || []).map(function (a) {
      const o = {};
      cols.forEach(function (c, i) { o[c] = c === 'side' ? a[i] : num(a[i]); });
      return o;
    });
  }
  /** 공이 있는 시즌입니다(최근부터). */
  function seasons(rows) {
    return Array.from(new Set(rows.map(function (r) { return r.season; }))).sort(function (a, b) { return b - a; });
  }

  const SUMS = ['n', 'pd_n', 'sw', 'wh', 'pa', 'ab', 'h', 'b1', 'b2', 'b3', 'hr', 'bbe', 'bb', 'so', 'hbp', 'sf', 'n_sw', 'rv_sw', 'n_tk', 'rv_tk', 'n_ct', 'rv_ct'];
  function empty() { const o = { wnum: 0, wden: 0, wden0: 0, cnum: 0 }; SUMS.forEach(function (k) { o[k] = 0; }); return o; }
  /**
   * 고른 시즌(빈 값이면 모든 시즌)·상대 손(빈 값이면 모두)의 칸별 합 { cells: { 존: 합 }, all: 전체 합 } 입니다.
   * wOBA 는 시즌마다 가중치가 달라 분자를 줄마다 셈해 더합니다(cnum 은 안타만). 가중치가 없는 시즌이 섞이면 wOBA 는 비웁니다.
   */
  function sum(rows, season, side, weights) {
    const cells = {}, all = empty(), years = {};
    let noW = false;
    ZONES.forEach(function (z) { cells[z] = empty(); });
    rows.forEach(function (r) {
      if ((season && r.season !== Number(season)) || (side && r.side !== side) || !cells[r.zone]) return;
      years[r.season] = 1;
      const w = weights && weights[r.season];
      const den = r.ab + r.bb + r.sf + r.hbp;
      if (!w && den > 0) noW = true;
      const hit = w ? num(w.fg_w1B) * r.b1 + num(w.fg_w2B) * r.b2 + num(w.fg_w3B) * r.b3 + num(w.fg_wHR) * r.hr : 0;
      const walk = w ? num(w.fg_wBB) * r.bb + num(w.fg_wHBP) * r.hbp : 0;
      [cells[r.zone], all].forEach(function (t) {
        SUMS.forEach(function (k) { t[k] += num(r[k]); });
        t.wnum += hit + walk; t.cnum += hit; t.wden += den; t.wden0 += den;
      });
    });
    if (noW) ZONES.forEach(function (z) { cells[z].wden = 0; });
    return { cells: cells, all: all, years: Object.keys(years).length };
  }

  function value(m, s, all) {
    const p = m.part(s, all);
    if (!(p[1] > 0)) return null;
    return m.kind === 'count' || m.kind === 'rv' ? p[0] : p[0] / p[1] * (m.kind === 'pct' ? 100 : 1);
  }
  function text(m, v) {
    if (v === null) return '-';
    if (m.kind === 'count') return comma(v);
    const s = v.toFixed(m.kind === 'avg' ? 3 : 1);
    return (Number(s) === 0 ? s.replace('-', '') : s).replace(/^(-?)0\.(?=\d{3})/, '$1.');   // -0.0 은 0.0, 0.333 은 .333
  }
  /** 빨강이 그 선수에게 좋은 쪽이 되도록 색 방향을 맞춥니다. */
  function toward(m, t, isPitcher) { return m.good && (m.good === 'pit') !== !!isPitcher ? -t : t; }
  /**
   * 칸 색(-1~1)입니다. + 는 빨강, - 는 파랑이고 null 이면 칠하지 않습니다. max 는 그 그림에서 가장 큰 칸 값(절댓값)입니다.
   * 여러 시즌을 더한 Run Value(many)는 ±10점을 쉽게 넘으므로 가장 큰 칸에 맞춥니다.
   */
  function heat(m, s, all, isPitcher, max, many) {
    const v = value(m, s, all), den = m.part(s, all)[1];
    if (v === null || den < MIN_COLOR) return null;
    const span = m.kind === 'rv' && many ? Math.max(m.span, max) : m.span;
    return toward(m, m.kind === 'count' ? (max > 0 ? v / max : 0) : Math.max(-1, Math.min(1, (v - m.mid) / span)), isPitcher);
  }

  function name(m) { return m.kind === 'rv' ? m.label : m.label.replace(/ \(.*\)$/, ''); }
  function unit(m, v) { return v === null ? '' : m.kind === 'pct' ? '%' : m.kind === 'rv' ? '점' : ''; }
  function cellTip(m, z, s, all, season, view) {
    const p = m.part(s, all), v = value(m, s, all);
    let base;
    if (!(p[1] > 0)) base = '기록이 없습니다.';
    else if (!m.names[0]) base = m.names[1] + ' ' + comma(p[1]);
    else base = m.names[0] + ' ' + comma(p[0]) + ' / ' + m.names[1] + ' ' + comma(p[1]);
    return (season ? season + '년 ' : '') + '존 ' + Number(z) + ' (' + CELLS[placeOf(z, view)][0] + ')\n' + name(m) + ' ' + text(m, v) + unit(m, v) + '\n' + base;
  }

  /** 존 그림 하나입니다. cell(존) → { label, t, tip }. wide 면 존 안을 넓힌 비교용 모양입니다. */
  function svg(title, cell, wide, view) {
    const cells = wide ? WIDE : CELLS, L = wide ? 10 : 20;
    let g = '';
    const said = {};
    ZONES.forEach(function (z) {
      const c = cells[placeOf(z, view)], o = cell(z), n = o.label.length;
      const fill = o.t === null || Math.abs(o.t) < 0.005 ? 'transparent' : 'rgba(' + (o.t > 0 ? RED : BLUE) + ',' + (0.62 * Math.abs(o.t)).toFixed(2) + ')';
      const size = wide ? ' pa-zc-num--w' + (n > 5 ? 6 : n > 4 ? 5 : 4) : n > 4 ? ' pa-zc-num--long' : '';
      said[z] = '존 ' + z + ' ' + o.label;
      g += '<g data-tip="' + esc(o.tip) + '"><path class="pa-zc-cell" d="' + c[1] + '" fill="' + fill + '"/>'
        + '<text class="pa-zc-num' + size + '" x="' + c[2] + '" y="' + c[3] + '">' + o.label + '</text></g>';
    });
    return '<svg class="pa-zc-svg" viewBox="-1 -1 102 124" role="img" aria-label="' + esc(title + ' 존별: ' + Object.keys(said).map(function (z) { return said[z]; }).join(', ')) + '">'
      + g + '<path class="pa-zc-zone" d="M' + L + ' 19H' + (100 - L) + 'V91H' + L + 'Z"/><path class="pa-zc-plate" d="M35 113H65V117L50 122L35 117Z"/></svg>';
  }
  /** 지표 하나의 존 그림입니다. data 는 sum() 의 결과입니다. season 을 주면 비교용(넓은 모양)입니다. */
  function chartSvg(m, data, isPitcher, season, view) {
    const max = ZONES.reduce(function (a, z) { return Math.max(a, Math.abs(value(m, data.cells[z], data.all) || 0)); }, 0);
    return svg((season ? season + '년 ' : '') + m.label, function (z) {
      const s = data.cells[z];
      return { label: text(m, value(m, s, data.all)), t: heat(m, s, data.all, isPitcher, max, data.years > 1), tip: cellTip(m, z, s, data.all, season, view) };
    }, !!season, view);
  }

  /**
   * 칸마다 고른 시즌(b) - 비교 시즌(a) 입니다. { 존: { v, t } } 이고 한쪽이라도 기록이 없으면 v 는 null 입니다.
   * 색은 0 이 흰색, 색칠하는 칸 가운데 가장 큰 차이의 80% 부터 가장 진합니다. 한 시즌이라도 분모가 10보다 작으면 칠하지 않습니다.
   */
  function diff(m, a, b, isPitcher) {
    const out = {};
    let max = 0;
    ZONES.forEach(function (z) {
      const va = value(m, a.cells[z], a.all), vb = value(m, b.cells[z], b.all);
      const v = va === null || vb === null ? null : vb - va;
      const ok = v !== null && m.part(a.cells[z], a.all)[1] >= MIN_COLOR && m.part(b.cells[z], b.all)[1] >= MIN_COLOR;
      out[z] = { v: v, t: ok ? 0 : null };
      if (ok) max = Math.max(max, Math.abs(v));
    });
    ZONES.forEach(function (z) {
      if (out[z].t !== null && max > 0) out[z].t = toward(m, Math.max(-1, Math.min(1, out[z].v / (DIFF_FULL * max))), isPitcher);
    });
    return out;
  }
  function diffSvg(m, a, b, isPitcher, ya, yb, view) {
    const d = diff(m, a, b, isPitcher);
    return svg(m.label + ' 차이', function (z) {
      const v = d[z].v, va = value(m, a.cells[z], a.all), vb = value(m, b.cells[z], b.all);
      return { label: text(m, v), t: d[z].t, tip: '존 ' + z + ' (' + CELLS[placeOf(z, view)][0] + ')\n' + name(m) + ' 차이 ' + (v !== null && Number(text(m, v).replace(/,/g, '')) > 0 ? '+' : '') + text(m, v)
        + (v !== null && m.kind === 'pct' ? '%p' : unit(m, v)) + '\n' + yb + '년 ' + text(m, vb) + unit(m, vb) + ' / ' + ya + '년 ' + text(m, va) + unit(m, va) };
    }, true, view);
  }

  function figHtml(m, inner, isPitcher) {
    const tip = m.kind === 'rv' ? m.tip + (isPitcher ? ' 실점을 막으면 +입니다.' : ' 득점을 만들면 +입니다.') : m.tip;
    return '<figure class="pa-zc-fig"><figcaption data-tip="' + esc(m.label + '\n' + tip) + '">' + esc(m.label) + '</figcaption>' + inner + '</figure>';
  }
  /**
   * 카드 본문입니다. Run Value 네 개와 앞 12개만 보이고 나머지는 more 가 참일 때 이어 붙입니다.
   * wOBA 가중치를 못 받으면 wOBA 그림을, Run Value 가 매겨진 공이 없으면 Run Value 묶음을 뺍니다.
   * cmp(비교 시즌)는 한 시즌을 골랐을 때만 씁니다. view 가 'pitcher' 면 좌우를 뒤집은 투수 시점입니다.
   */
  function bodyHtml(rows, season, side, isPitcher, weights, more, cmp, view) {
    const data = sum(rows, season, side, weights);
    const old = season && cmp && Number(cmp) !== Number(season) ? sum(rows, cmp, side, weights) : null;
    if (!data.all.n && !(old && old.all.n)) return '<p class="pa-zc-empty">고른 조건에 공이 없습니다.</p>';
    const draw = function (m) {
      if (!old) return figHtml(m, chartSvg(m, data, isPitcher, undefined, view), isPitcher);
      return figHtml(m, '<div class="pa-zc-trio"><div><span>' + cmp + '</span>' + chartSvg(m, old, isPitcher, cmp, view) + '</div><div><span>' + season + '</span>' + chartSvg(m, data, isPitcher, season, view)
        + '</div><div><span>차이</span>' + diffSvg(m, old, data, isPitcher, cmp, season, view) + '</div></div>', isPitcher);
    };
    const group = function (title, cls, list) {
      return '<h4 class="pa-zc-head">' + title + '</h4><div class="pa-zc-grid' + cls + (old ? ' pa-zc-grid--cmp' : '') + '">' + list.map(draw).join('') + '</div>';
    };
    const hasRv = [data, old].some(function (d) { return d && d.all.n_sw + d.all.n_tk > 0; });
    const years = [season, old ? cmp : season].map(Number);
    return (hasRv ? group('Run Value', ' pa-zc-grid--rv', METRICS.filter(function (m) { return m.group === 'rv'; })) : '')
      + group('기본 지표', '', METRICS.filter(function (m) { return m.group !== 'rv' && (more || !m.more) && (weights || !m.needsW); }))
      + '<button type="button" class="pa-zc-more" id="pa-zc-more" aria-expanded="' + !!more + '">' + (more ? '지표 접기' : '지표 더 보기') + '</button>'
      + '<p class="pa-zc-note">' + (old
        ? season + '년은 공 ' + comma(data.all.n) + '개, ' + cmp + '년은 공 ' + comma(old.all.n) + '개 기준입니다. 차이는 ' + season + '년에서 ' + cmp + '년을 뺀 값이고, 빨강은 이 '
          + (isPitcher ? '투수' : '타자') + '에게 좋아진 쪽, 파랑은 나빠진 쪽입니다. 투구·스윙·타구는 수나 비율이 늘었으면 빨강입니다. 두 시즌 중 하나라도 분모가 ' + MIN_COLOR + '보다 작은 칸은 차이에 색을 칠하지 않습니다.'
        : '공 ' + comma(data.all.n) + '개, 타석 ' + comma(data.all.pa) + '개 기준입니다. 빨강은 이 ' + (isPitcher ? '투수' : '타자') + '에게 좋은 쪽, 파랑은 나쁜 쪽입니다. '
          + '투구·스윙·타구는 수가 많거나 비율이 높을수록 빨강입니다. 분모가 ' + MIN_COLOR + '보다 작은 칸은 색을 칠하지 않습니다.')
      // 문자중계 위치 기록은 2016년 6월부터입니다(4·5월 0%, 운영 DB 확인 2026-12-30).
      + (rows.some(function (r) { return r.season === 2016 && (!season || years.includes(2016)); }) ? ' 2016년은 6월부터 위치 기록이 있습니다.' : '') + '</p>';
  }

  function helpText(isPitcher, view) {
    return '존별 성적 읽는 법\n' + (view === 'pitcher' ? '투수가 보는 방향입니다. 우타자는 그림 오른쪽에, 좌타자는 왼쪽에 섭니다.\n' : '포수가 보는 방향입니다. 우타자는 그림 왼쪽에, 좌타자는 오른쪽에 섭니다.\n')
      + '굵은 테두리 안 9칸이 스트라이크 존이고, 바깥 4칸은 존 밖입니다.\n'
      + '타율 같은 타석 결과는 ' + (isPitcher ? '이 투수가' : '이 타자에게') + ' 타석의 마지막에 ' + (isPitcher ? '던진' : '들어온') + ' 공의 칸에 셉니다.\n'
      + 'Run Value는 ' + (isPitcher ? '실점을 막으면' : '득점을 만들면') + ' +이고, 구종이 기록되지 않은 공은 빠집니다.\n'
      + '2016년부터 정규시즌에서 위치가 기록된 공만 셉니다. 위치가 빠진 공이 있어 합계가 공식 기록보다 적을 수 있습니다.';
  }
  function sideOptions(isPitcher) {
    return isPitcher ? [['', '모든 타자'], ['R', '우타자 상대'], ['L', '좌타자 상대']] : [['', '모든 투수'], ['R', '우투수 상대'], ['L', '좌투수 상대']];
  }

  /** 위치 기록이 있을 수 있는 선수인지 봅니다(그 역할로 2016년 이후 1군 기록이 있음). 값을 부르기 전에 카드를 보일지 정합니다. */
  function mayHave(player, isPitcher) {
    return ((player && (isPitcher ? player.pitcher_seasons : player.batter_seasons)) || []).some(function (s) { return Number(s.season) >= 2016; });
  }

  /** 비교 시즌 고르기 목록입니다. 고른 시즌은 뺍니다. 모든 시즌을 골랐으면 비교하지 않습니다. */
  function compareOptions(years, season) {
    return [['', '비교 시즌']].concat(season ? years.filter(function (y) { return y !== Number(season); }).map(function (y) { return [String(y), '비교 ' + y]; }) : []);
  }

  const api = { METRICS, ZONES, CELLS, MIN_COLOR, fromApi, seasons, sum, value, text, heat, cellTip, chartSvg, diff, bodyHtml, helpText, sideOptions, compareOptions, mayHave };
  PA.zonechart = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
