/*
 * 선수 분석 무브먼트 카드(Savant Movement Profile 참고)를 만드는 순수 함수입니다.
 * 화면(DOM)에는 손대지 않습니다. 설계:
 * docs/superpowers/specs/2026-10-04-player-analytics-movement-card-design.md
 *
 * 응답 pfx_x·pfx_z 는 인치입니다. 화면은 cm(× 2.54), 포수 시점입니다.
 * 아래쪽 기존 Movement Profile 카드와 같은 단위·방향·색입니다.
 */
(function (root) {
  'use strict';
  const PA = root.PlayerAnalytics = root.PlayerAnalytics || {};

  // 기존 카드(옛 Movement Profile 카드(지웠음))의 색표와 같습니다.
  const COLORS = {
    '너클볼': '#3C44CD', '스위퍼': '#DDB33A', '슬러브': '#93AFD4',
    '싱커': '#FE9D00', '투심': '#FE9D00', '직구': '#D22D49', '포심 패스트볼': '#D22D49',
    '체인지업': '#1DBE3A', '커브': '#00D1ED', '커터': '#933F2C',
    '포크': '#3BACAC', '스플리터': '#3BACAC', '슬라이더': '#EEE716',
  };
  const FALLBACK = '#3b82f6';
  const IN2CM = 2.54;
  const C = 200;           // 그림 중심(px)
  const PX_PER_CM = 3;     // 60cm 가 반지름 180px
  const RINGS = [15, 30, 45, 60];
  const FIRST_SEASON = 2016;
  const MIN_AVG_N = 100;   // 리그 평균은 이 공 수 이상인 구종만

  // 화면에 보이는 구종 이름입니다(데이터·API 는 원래 이름 그대로).
  // 문자중계의 '포크'는 스플리터로 보여 줍니다(evan 26-10-11, Savant FS). 스플리터와 같은 구종으로 합쳐집니다.
  const NAMES = { '직구': '포심 패스트볼', '투심': '싱커', '포크': '스플리터' };
  function pitchName(raw) {
    return Object.prototype.hasOwnProperty.call(NAMES, raw) ? NAMES[raw] : raw;
  }

  function colorOf(type) {
    return Object.prototype.hasOwnProperty.call(COLORS, type) ? COLORS[type] : FALLBACK;
  }

  function num(v) {
    if (v === null || v === undefined || v === '') return null;
    const n = Number(v);
    return Number.isFinite(n) ? n : null;
  }

  function esc(s) {
    return String(s).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  }

  /** 시즌별 전체 투구 수입니다. pitcher_seasons 의 number_of_pitchers 합. 값 없는 시즌은 뺍니다. */
  function totalsFor(player) {
    const out = {};
    ((player && player.pitcher_seasons) || []).forEach(function (s) {
      const y = Number(s.season);
      const n = s.number_of_pitchers;
      if (!Number.isFinite(y) || n === null || n === undefined || n === '' || !Number.isFinite(Number(n))) return;
      out[y] = (out[y] || 0) + Number(n);
    });
    return out;
  }

  function comma(n) { return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }

  /** 무브먼트 값이 있는 공만 고릅니다. */
  function valid(pitches) {
    return (pitches || []).filter(function (p) {
      return p && p.pitch_type && num(p.pfx_x) !== null && num(p.pfx_z) !== null;
    });
  }

  /** 구종별 요약입니다. 많이 던진 순, 같으면 구종 이름 순입니다. */
  function summarize(pitches) {
    const vs = valid(pitches);
    const by = Object.create(null);
    vs.forEach(function (p) {
      const t = pitchName(p.pitch_type);
      const g = by[t] || (by[t] = { type: t, n: 0, sx: 0, sz: 0, sv: 0, nv: 0 });
      g.n++;
      g.sx += num(p.pfx_x) * IN2CM;
      g.sz += num(p.pfx_z) * IN2CM;
      const v = num(p.speed);
      if (v !== null && v > 0) { g.sv += v; g.nv++; }
    });
    return Object.keys(by).map(function (k) {
      const g = by[k];
      return {
        type: g.type, color: colorOf(g.type), n: g.n, pct: g.n * 100 / vs.length,
        x: g.sx / g.n, z: g.sz / g.n, speed: g.nv ? g.sv / g.nv : null,
      };
    }).sort(function (a, b) {
      return b.n - a.n || (a.type < b.type ? -1 : a.type > b.type ? 1 : 0);
    });
  }

  /** 연도 고르기 목록입니다. 1군 투수 기록 시즌 중 2016 이상(그 앞은 추적 데이터 없음), 최신순. */
  function seasonsFor(player) {
    const out = [];
    ((player && player.pitcher_seasons) || []).forEach(function (s) {
      const y = Number(s.season);
      if (Number.isFinite(y) && y >= FIRST_SEASON && out.indexOf(y) === -1) out.push(y);
    });
    return out.sort(function (a, b) { return b - a; });
  }

  /** 시점별 툴팁 글자입니다. view: 'catcher'(기본) | 'pitcher' */
  function helpFor(view) {
    return (view === 'pitcher'
      ? '투수 시점입니다. 수평 +는 3루 쪽, 수직 +는 위입니다.\n'
      : '포수 시점입니다. 수평 +는 1루 쪽, 수직 +는 위입니다.\n')
      + '추적 수는 문자중계 기준이라 공식 투구 수와 조금 다를 수 있습니다.';
  }
  const HELP = helpFor('catcher');

  /** 투수 시점이면 수평을 뒤집습니다(포수 시점 기준 값에 곱함). */
  function flipOf(view) { return view === 'pitcher' ? -1 : 1; }

  /** 투수 손 글자입니다. L/R 이 아니면 null. */
  function handLabel(t) { return t === 'L' ? '좌투' : t === 'R' ? '우투' : null; }

  /** /stats/movement_avg 응답에서 같은 손·100구 이상 구종만 { 구종: {x,z,speed,n} }(cm)로 만듭니다. */
  function avgFor(data, throws) {
    const out = {}, acc = Object.create(null);
    if (throws !== 'L' && throws !== 'R') return out;
    ((data && data.rows) || []).forEach(function (r) {
      if (!r || r.throws !== throws || !r.pitch_type) return;
      const n = num(r.n), x = num(r.pfx_x), z = num(r.pfx_z);
      if (n === null || x === null || z === null) return;
      const t = pitchName(r.pitch_type), v = num(r.speed);
      const g = acc[t] || (acc[t] = { n: 0, sx: 0, sz: 0, sv: 0, nv: 0 });
      g.n += n; g.sx += x * n; g.sz += z * n;
      if (v !== null) { g.sv += v * n; g.nv += n; }
    });
    Object.keys(acc).forEach(function (t) {
      const g = acc[t];
      if (g.n < MIN_AVG_N) return;
      out[t] = { x: g.sx / g.n * IN2CM, z: g.sz / g.n * IN2CM, speed: g.nv ? g.sv / g.nv : null, n: g.n };
    });
    return out;
  }

  function f1(v) { return v.toFixed(1); }
  /** 소수 한 자리로 반올림하고 -0.0 을 0.0 으로 만듭니다(화면 표시용). */
  function fd(v) { const r = Math.round(v * 10) / 10; return (r === 0 ? 0 : r).toFixed(1); }
  /** 부호를 붙인 소수 한 자리입니다(+2.9, -0.8, 0.0). */
  function fs(v) { const s = fd(v); return Number(s) > 0 ? '+' + s : s; }

  /**
   * 선수 평균 - 같은 손 투수 평균(cm, 포수 시점)입니다(2026-12-19, evan).
   * dz + 는 더 솟음, dx + 는 1루 쪽입니다. 같은 손 평균이 없으면 null.
   */
  function vsAvg(g, ctx) {
    const a = ctx && ctx.map && Object.prototype.hasOwnProperty.call(ctx.map, g.type) ? ctx.map[g.type] : null;
    return a ? { dz: g.z - a.z, dx: g.x - a.x } : null;
  }

  /** 선수 평균 원 툴팁의 차이 글자입니다. 수직과 수평을 두 줄로 나눕니다(evan 26-12-30). 1루 쪽·3루 쪽은 실제 방향이라 시점과 상관없습니다. */
  function vsAvgText(g, ctx) {
    const d = vsAvg(g, ctx);
    if (!d) return '';
    const same = (v) => Math.abs(v) < 0.05;
    const vz = same(d.dz) ? '수직 같음' : fd(Math.abs(d.dz)) + 'cm 더 ' + (d.dz > 0 ? '솟음' : '가라앉음');
    const vx = same(d.dx) ? '수평 같음' : (d.dx > 0 ? '1루' : '3루') + ' 쪽으로 ' + fd(Math.abs(d.dx)) + 'cm 더 이동함';
    return ctx.label + ' 평균' + (same(d.dz) ? '과 ' : '보다 ') + vz + '\n' + vx;
  }
  /** 수평 값을 시점에 맞춰 글자로 만듭니다(-0.0 방지). */
  function fx(v, view) { return fd(v * flipOf(view)); }
  function px(cmX, view) { return f1(C + cmX * flipOf(view) * PX_PER_CM); }
  function py(cmZ) { return f1(C - cmZ * PX_PER_CM); }

  /** 원형 무브먼트 그림입니다. 유효한 공이 없으면 빈 글자입니다. */
  function svgHtml(pitches, summary, view, ctx) {
    const vs = valid(pitches);
    if (!vs.length) return '';
    const R = RINGS[RINGS.length - 1] * PX_PER_CM;
    let s = '<svg class="pa-mv-svg" viewBox="0 0 400 412" role="img" aria-label="구종별 무브먼트">'
      + '<defs><clipPath id="pa-mv-clip"><circle cx="200" cy="200" r="' + R + '"/></clipPath>'
      + (ctx ? '<pattern id="pa-mv-hatch" patternUnits="userSpaceOnUse" width="6" height="6"><rect class="pa-mv-hatch-bg" width="6" height="6"/><path class="pa-mv-hatch-line" d="M-1,1 l2,-2 M0,6 l6,-6 M5,7 l2,-2"/></pattern>' : '')
      + '</defs>'
      + '<circle class="pa-mv-bg" cx="200" cy="200" r="' + R + '"/>';
    RINGS.forEach(function (cm) {
      s += '<circle class="pa-mv-ring' + (cm % 30 ? ' pa-mv-ring--minor' : '') + '" cx="200" cy="200" r="' + cm * PX_PER_CM + '"/>';
    });
    s += '<line class="pa-mv-axis" x1="' + (C - R) + '" y1="200" x2="' + (C + R) + '" y2="200"/>'
      + '<line class="pa-mv-axis" x1="200" y1="' + (C - R) + '" x2="200" y2="' + (C + R) + '"/>';
    RINGS.forEach(function (cm) {
      s += '<text class="pa-mv-tick" x="204" y="' + (C - cm * PX_PER_CM + 12) + '">' + cm + '</text>';
    });
    // 방향 글자(Savant 의 MORE RISE 등). 원 안쪽 가장자리에 둡니다. 투수 시점은 좌우가 바뀝니다.
    const sideL = view === 'pitcher' ? '1루 쪽' : '3루 쪽';
    const sideR = view === 'pitcher' ? '3루 쪽' : '1루 쪽';
    s += '<text class="pa-mv-dir" x="194" y="34" text-anchor="end">더 솟음</text>'
      + '<text class="pa-mv-dir" x="194" y="374" text-anchor="end">더 떨어짐</text>'
      + '<text class="pa-mv-dir" x="26" y="214">' + sideL + '</text>'
      + '<text class="pa-mv-dir" x="374" y="214" text-anchor="end">' + sideR + '</text>';
    // 범례: 오른쪽 아래(5시) 한 줄. 그림과 조금 띄우려고 viewBox 높이를 412 로 늘렸습니다(evan). 선수 평균, 그 오른쪽에 리그 평균(evan 의견).
    // 고정 자리라 투수 시점에도 안 바뀝니다. 리그 평균이 없으면 선수 평균만 오른쪽 끝.
    const ownX = ctx ? 242 : 344;
    s += '<circle class="pa-mv-key-own" cx="' + ownX + '" cy="401" r="7"/>'
      + '<text class="pa-mv-key" x="' + (ownX + 12) + '" y="406">선수 평균</text>';
    if (ctx) {
      s += '<circle class="pa-mv-key-lg" cx="344" cy="401" r="8" fill="url(#pa-mv-hatch)"/>'
        + '<text class="pa-mv-key" x="356" y="406">' + esc(ctx.label) + ' 평균</text>';
    }
    s += '<g clip-path="url(#pa-mv-clip)">';
    vs.forEach(function (p) {
      s += '<circle class="pa-mv-pt" cx="' + px(num(p.pfx_x) * IN2CM, view) + '" cy="' + py(num(p.pfx_z) * IN2CM)
        + '" r="2.5" fill="' + colorOf(p.pitch_type) + '"/>';
    });
    if (ctx) {
      (summary || []).forEach(function (g) {
        const a = ctx.map && Object.prototype.hasOwnProperty.call(ctx.map, g.type) ? ctx.map[g.type] : null;
        if (!a) return;
        // 툴팁은 공용 흰 바탕 툴팁(js/chart-tip.js)이 data-tip 을 읽어 보여 줍니다(evan).
        s += '<circle class="pa-mv-lg" cx="' + px(a.x, view) + '" cy="' + py(a.z) + '" r="13" fill="url(#pa-mv-hatch)" stroke="' + g.color + '"'
          + ' data-tip="' + esc(ctx.label + ' 평균 · ' + g.type + '\n수직 ' + fd(a.z) + 'cm · 수평 ' + fx(a.x, view) + 'cm') + '"/>';
      });
    }
    (summary || []).forEach(function (g) {
      const vs = vsAvgText(g, ctx);
      s += '<circle class="pa-mv-avg" cx="' + px(g.x, view) + '" cy="' + py(g.z) + '" r="9" fill="' + g.color + '"'
        + ' data-tip="' + esc(g.type + '\n구사율 ' + f1(g.pct) + '% · 수직 ' + fd(g.z) + 'cm · 수평 ' + fx(g.x, view) + 'cm'
          + (vs ? '\n' + vs : '')) + '"/>';
    });
    return s + '</g></svg>';
  }

  function avgCell(g, ctx) {
    const a = ctx.map && Object.prototype.hasOwnProperty.call(ctx.map, g.type) ? ctx.map[g.type] : null;
    return '<td>' + (!a || a.speed === null ? '-' : f1(a.speed)) + '</td>';
  }

  /** 같은 손 평균과의 무브먼트 차이 두 칸(수직 차·수평 차, cm)입니다. 수평은 그림과 같은 시점 부호입니다. */
  function diffCells(g, view, ctx) {
    const d = vsAvg(g, ctx);
    if (!d) return '<td>-</td><td>-</td>';
    return '<td>' + fs(d.dz) + '</td><td>' + fs(d.dx * flipOf(view)) + '</td>';
  }

  /**
   * 구종 표입니다(구종·비율·구속, ctx 가 있으면 같은 손 평균 구속과 무브먼트 차이 두 칸 추가).
   * 빈 배열이면 빈 글자입니다.
   */
  function legendHtml(summary, view, ctx) {
    if (!summary || !summary.length) return '';
    const side = view === 'pitcher' ? '3루' : '1루';
    const diffHead = ctx
      ? '<th data-tip="' + esc('수직 차\n' + ctx.label + ' 평균보다 몇 cm 더 솟는지(+)·가라앉는지(-)입니다.\n계산식: 선수 수직 무브먼트 - ' + ctx.label + ' 평균') + '">수직 차</th>'
        + '<th data-tip="' + esc('수평 차\n' + ctx.label + ' 평균보다 +는 ' + side + ' 쪽으로 몇 cm 더 움직이는지입니다(그림과 같은 시점).\n계산식: 선수 수평 무브먼트 - ' + ctx.label + ' 평균') + '">수평 차</th>'
      : '';
    return '<table class="pa-mv-legend"><thead><tr><th>구종</th><th>비율</th><th>구속(km/h)</th>'
      + (ctx ? '<th>' + esc(ctx.label) + ' 평균</th>' + diffHead : '') + '</tr></thead><tbody>'
      + summary.map(function (g) {
        return '<tr><td><span class="pa-mv-dot" style="background:' + g.color + '"></span>' + esc(g.type) + '</td>'
          + '<td>' + f1(g.pct) + '%</td><td>' + (g.speed === null ? '-' : f1(g.speed)) + '</td>'
          + (ctx ? avgCell(g, ctx) + diffCells(g, view, ctx) : '') + '</tr>';
      }).join('')
      + '</tbody></table>';
  }

  /** 카드 본문입니다. 그림 + 표(추적 비율 줄은 없음, total 인자는 받기만 함). 데이터가 없으면 안내 문구입니다. 설명은 카드 제목 옆 툴팁(HELP)에 있습니다. */
  function bodyHtml(pitches, total, view, ctx) {
    const vs = valid(pitches);
    if (!vs.length) return '<p class="pa-mv-empty">이 시즌은 투구 추적 데이터가 없습니다.</p>';
    const summary = summarize(vs);
    return svgHtml(vs, summary, view, ctx)
      + legendHtml(summary, view, ctx);
  }

  /** 구사율 행을 바뀐 이름별로 합칩니다(같은 투수·같은 분모라 비율은 더해도 됩니다). */
  function mergeUsage(rows) {
    const by = Object.create(null), order = [];
    rows.forEach(function (u) {
      if (!u) return;
      const t = pitchName(u.pitch_type);
      let g = by[t];
      if (!g) { g = by[t] = { pitch_type: t, count: 0, usage_all: 0, usage_l: 0, usage_r: 0 }; order.push(g); }
      g.count += num(u.count) || 0;
      g.usage_all += num(u.usage_all) || 0;
      g.usage_l += num(u.usage_l) || 0;
      g.usage_r += num(u.usage_r) || 0;
    });
    return order;
  }

  /** 구종 가치 행을 바뀐 이름별로 합칩니다. rv 는 소수 한 자리로 다시 반올림합니다. */
  function mergePv(rows) {
    const by = Object.create(null), order = [];
    const KEYS = ['n_l', 'rv_l', 'n_r', 'rv_r', 'n', 'rv'];
    rows.forEach(function (p) {
      if (!p) return;
      const t = pitchName(p.pitch_type);
      let g = by[t];
      if (!g) { g = by[t] = { pitch_type: t }; KEYS.forEach(function (k) { g[k] = null; }); order.push(g); }
      KEYS.forEach(function (k) {
        const v = num(p[k]);
        if (v !== null) g[k] = (g[k] || 0) + v;
      });
    });
    order.forEach(function (g) {
      ['rv_l', 'rv_r', 'rv'].forEach(function (k) { if (g[k] !== null) g[k] = Math.round(g[k] * 10) / 10; });
    });
    return order;
  }

  function pct1(v) {
    const n = num(v);
    return n === null ? 0 : Math.max(0, Math.min(100, n));
  }

  /**
   * 구종 구사율(Savant Pitch Usage 참고)입니다.
   * 좌타 상대 % · 왼쪽 막대 · 구종(전체 %) · 오른쪽 막대 · 우타 상대 %. 전체 비율 큰 순.
   * data 는 /players/{id}/usage 응답입니다. 투구 수 합계 줄은 두지 않습니다(evan 의견).
   */
  /** 구종 구사율 칸에서만 쓰는 Savant 영어 약자입니다(막대 자리를 남기려고, evan 결정). 마우스를 올리면 한글 이름. */
  const CODES = {
    '포심 패스트볼': 'FF', '싱커': 'SI', '슬라이더': 'SL', '스위퍼': 'ST', '커터': 'FC',
    '커브': 'CU', '체인지업': 'CH', '포크': 'FS', '스플리터': 'FS', '슬러브': 'SV', '너클볼': 'KN',
  };
  function pitchCode(name) { return CODES[name] || name; }
  /** 구종 색 바탕에서 더 잘 보이는 글자색(검정 #111 또는 흰색)입니다. WCAG 대비로 고릅니다. */
  function textOn(hex) {
    const ch = [1, 3, 5].map(function (i) {
      const c = parseInt(hex.slice(i, i + 2), 16) / 255;
      return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
    });
    const L = 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2];
    return (1.05 / (L + 0.05)) >= ((L + 0.05) / 0.05) ? '#fff' : '#111';
  }
  /** 구사율 칸 이름: 구종 색 동그라미 안에 약자(evan), 마우스를 올리면 한글 이름. */
  function usageNameHtml(name, pct) {
    const c = colorOf(name);
    return '<span class="pa-usage-name" data-tip="' + esc(name) + '">'
      + '<span class="pa-usage-code" style="background:' + c + ';color:' + textOn(c) + '">' + esc(pitchCode(name)) + '</span>'
      + ' <b>' + pct + '%</b></span>';
  }

  /**
   * 구종 구사율입니다. seasons(연도 목록, 내림차순)를 주면 제목 줄 오른쪽에 연도 고르기(#pa-usage-season)를 두고
   * 제목에서 연도를 뺍니다(evan 26-12-20). 고르기는 무브먼트 연도와 같이 움직입니다(화면이 묶음).
   */
  function usageHtml(data, season, pv, seasons) {
    // 제목은 카드 맨 위 '프로필' 과 같은 파란 탭 줄입니다(타자 '타격 흐름' 과 같은 모양, evan 26-12-20).
    const pick = seasons && seasons.length
      ? '<select id="pa-usage-season" class="pa-move-season" aria-label="구종 구사율 연도">'
        + seasons.map(function (y) { return '<option value="' + esc(y) + '"' + (String(y) === String(season) ? ' selected' : '') + '>' + esc(y) + '</option>'; }).join('')
        + '</select>'
      : '';
    const title = '<div class="pa-card-tabs pa-usage-tabs"><span class="pa-card-tab">'
      + (pick ? '' : esc(season) + ' ') + '구종 구사율</span>' + pick + '</div>';
    const rows = mergeUsage((data && data.usage) || []).sort(function (a, b) { return pct1(b.usage_all) - pct1(a.usage_all); });
    if (!rows.length) return title + '<p class="pa-mv-empty">이 시즌은 구종 구사율 데이터가 없습니다.</p>';
    const pvRows = mergePv((pv && pv.rows) || []);
    if (pvRows.length) return title + rvGridHtml(rows, pvRows);
    return title + '<div class="pa-usage-grid' + (rows.length >= 7 ? ' pa-usage-grid--dense' : '') + '">'
      + '<div class="pa-usage-head"><span>좌타 상대</span><span></span><span>구종 (전체)</span><span></span><span>우타 상대</span></div>'
      + rows.map(function (u) {
        const c = colorOf(u.pitch_type), l = pct1(u.usage_l), r = pct1(u.usage_r);
        return '<div class="pa-usage-row">'
          + '<span class="pa-usage-pct">' + f1(l) + '%</span>'
          + '<span class="pa-usage-bar pa-usage-bar--l"><i style="width:' + f1(l) + '%;background:' + c + '"></i></span>'
          + usageNameHtml(u.pitch_type, f1(pct1(u.usage_all)))
          + '<span class="pa-usage-bar"><i style="width:' + f1(r) + '%;background:' + c + '"></i></span>'
          + '<span class="pa-usage-pct">' + f1(r) + '%</span>'
          + '</div>';
      }).join('')
      + '</div>';
  }

  // 툴팁 글은 줄바꿈으로 나눕니다: 첫 줄 제목(굵게), 둘째 줄 내용, 셋째 줄부터 흐리게(js/chart-tip.js, 선수 통계 표 툴팁과 같은 모양).
  const RV_HELP = '구종 가치\n그 타자 손을 상대로 던진 공의 득점 가치 합입니다. 실점을 막으면 +입니다.\n볼카운트·주자·아웃별 기대 득점으로 셉니다.';

  /** 한 손 상대 가치 칸입니다. 공이 0개이거나 값이 없으면 '-'. */
  function rvCell(p, side) {
    const n = p ? num(p['n_' + side]) : null, v = p ? num(p['rv_' + side]) : null;
    if (!n || v === null) return '<span class="pa-rv">-</span>';
    let k = Math.round(v);
    if (k === 0) k = 0;  // -0 은 0
    const txt = k > 0 ? '+' + k : String(k);
    const cls = 'pa-rv' + (k > 0 ? ' pa-rv--pos' : k < 0 ? ' pa-rv--neg' : '');
    const exact = v.toFixed(1), sign = Number(exact) > 0 ? '+' : '';
    const title = (side === 'l' ? '좌타' : '우타') + ' 상대 구종 가치\n' + sign + (Number(exact) === 0 ? '0.0' : exact) + '점\n' + n.toLocaleString('en-US') + '구 기준';
    return '<span class="' + cls + '" data-tip="' + title + '">' + txt + '</span>';
  }

  /** 구종 구사율 + 구종 가치(7칸)입니다. */
  function rvGridHtml(rows, pvRows) {
    const byType = {};
    pvRows.forEach(function (p) { byType[p.pitch_type] = p; });
    const h = function () { return '<span class="pa-rv-h" tabindex="0" data-tip="' + RV_HELP + '">가치</span>'; };
    return '<div class="pa-usage-grid pa-usage-grid--rv' + (rows.length >= 7 ? ' pa-usage-grid--dense' : '') + '">'
      + '<div class="pa-usage-head"><span>좌타 상대</span><span></span>' + h() + '<span>구종 (전체)</span>' + h() + '<span></span><span>우타 상대</span></div>'
      + rows.map(function (u) {
        const c = colorOf(u.pitch_type), l = pct1(u.usage_l), r = pct1(u.usage_r), p = byType[u.pitch_type];
        return '<div class="pa-usage-row">'
          + '<span class="pa-usage-pct">' + f1(l) + '%</span>'
          + '<span class="pa-usage-bar pa-usage-bar--l"><i style="width:' + f1(l) + '%;background:' + c + '"></i></span>'
          + rvCell(p, 'l')
          + usageNameHtml(u.pitch_type, f1(pct1(u.usage_all)))
          + rvCell(p, 'r')
          + '<span class="pa-usage-bar"><i style="width:' + f1(r) + '%;background:' + c + '"></i></span>'
          + '<span class="pa-usage-pct">' + f1(r) + '%</span>'
          + '</div>';
      }).join('')
      + '</div>';
  }

  const api = { COLORS, colorOf, pitchName, pitchCode, summarize, seasonsFor, totalsFor, svgHtml, legendHtml, bodyHtml, avgFor, handLabel, HELP, helpFor, usageHtml, vsAvg, vsAvgText };
  PA.movement = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
