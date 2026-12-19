/*
 * 선수 분석 타자 프로필 카드 아래 '타격 흐름'(Savant Rolling xwOBA 모양, 2026-12-19)을 만드는
 * 순수 함수입니다. GET /players/:id/pa_log 의 타석 글자(codes)와 날짜(days)로 최근 N타석 wOBA·OPS 를
 * 한 타석씩 밀며 셉니다. 화면(DOM)에는 손대지 않습니다.
 * Savant 의 xwOBA 는 타구 속도·발사각이 없어 못 만들어 wOBA 를 씁니다. wRC+ 는 넣지 않습니다(evan).
 *
 * 글자: 1·2·3 루타 · H 홈런 · B 볼넷(고의4구 포함) · P 몸에 맞는 볼 · F 희생플라이 · K 삼진 · O 그 밖의 타수 ·
 * X 희생번트·타격방해(타석 수에는 들지만 값에는 안 듦). 정의는 src/routes/palog.js 와 같습니다.
 */
(function (root) {
  'use strict';
  const PA = root.PlayerAnalytics = root.PlayerAnalytics || {};

  const WINDOWS = [50, 100, 250];
  const METRICS = { woba: 'wOBA', ops: 'OPS' };
  const AB_CODES = '123HKO';
  const TB = { 1: 1, 2: 2, 3: 3, H: 4 };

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

  /** 값 글자입니다. .382 처럼 앞 0 을 빼고, OPS 1 이상은 1.032 그대로. */
  function fmt(v) {
    if (v === null || v === undefined || !Number.isFinite(v)) return '-';
    const s = v.toFixed(3);
    return s.charAt(0) === '0' ? s.slice(1) : s;
  }
  function dateText(d) {
    const s = String(d);
    return s.slice(0, 4) + '-' + s.slice(4, 6) + '-' + s.slice(6, 8);
  }

  /** 타석 한 개가 값에 더하는 몫입니다. */
  function parts(c, w) {
    const ab = AB_CODES.indexOf(c) >= 0 ? 1 : 0;
    const hit = TB[c] ? 1 : 0;
    return {
      wnum: (c === 'B' ? num(w.fg_wBB) : c === 'P' ? num(w.fg_wHBP) : c === '1' ? num(w.fg_w1B)
        : c === '2' ? num(w.fg_w2B) : c === '3' ? num(w.fg_w3B) : c === 'H' ? num(w.fg_wHR) : 0) || 0,
      wden: ab + (c === 'B' || c === 'F' || c === 'P' ? 1 : 0),
      onum: hit + (c === 'B' || c === 'P' ? 1 : 0),
      oden: ab + (c === 'B' || c === 'P' || c === 'F' ? 1 : 0),
      tb: TB[c] || 0,
      ab: ab,
    };
  }

  /**
   * 최근 window 타석 값의 줄입니다. 첫 window 타석을 채운 뒤부터 한 타석마다 점 하나.
   * days = [[타석 순번, YYYYMMDD], …](날짜가 바뀌는 자리), w = 그 시즌 wOBA 가중치 행.
   * 돌려주는 점: { i: 구간 끝 타석 번호(1부터), date, value, n: 구간 타석 수 }. 분모가 0 이면 점 없음.
   */
  function series(codes, days, w, opt) {
    opt = opt || {};
    const n = opt.window || 100;
    const metric = opt.metric === 'ops' ? 'ops' : 'woba';
    const str = String(codes || '');
    if (str.length < n || (metric === 'woba' && !w)) return [];
    const ps = [];
    for (let i = 0; i < str.length; i++) ps.push(parts(str[i], w || {}));
    const keys = ['wnum', 'wden', 'onum', 'oden', 'tb', 'ab'];
    const s = {};
    keys.forEach(function (k) { s[k] = 0; });
    const dateOf = [];
    let di = 0;
    for (let i = 0; i < str.length; i++) {
      while (days && di + 1 < days.length && days[di + 1][0] <= i) di++;
      dateOf.push(days && days.length ? days[di][1] : null);
    }
    const out = [];
    for (let i = 0; i < str.length; i++) {
      keys.forEach(function (k) { s[k] += ps[i][k]; });
      if (i >= n) keys.forEach(function (k) { s[k] -= ps[i - n][k]; });
      if (i < n - 1) continue;
      let v = null;
      if (metric === 'woba') v = s.wden > 0 ? s.wnum / s.wden : null;
      else if (s.oden > 0 && s.ab > 0) v = s.onum / s.oden + s.tb / s.ab;
      if (v === null || !Number.isFinite(v)) continue;
      out.push({ i: i + 1, date: dateOf[i], value: v, n: n });
    }
    return out;
  }

  /**
   * 리그 평균선입니다. wOBA 는 그 시즌 리그 OBP(이 사이트 wOBA 는 리그 OBP 에 맞춤), OPS 는 그 시즌 전체 타자 기록 합.
   * API 의 single 은 이름과 달리 안타 전체(H)입니다(stats/metrics.js 의 h: 'single'). 2루타·3루타·홈런을 또 더하지 않습니다.
   */
  function leagueLine(metric, w, leagueBatters) {
    if (metric !== 'ops') return w ? num(w.OBP) : null;
    if (!leagueBatters || !leagueBatters.length) return null;
    const t = { h: 0, ab: 0, bb: 0, hbp: 0, sf: 0, tb: 0 };
    leagueBatters.forEach(function (r) {
      t.h += num(r.single) || 0;
      t.ab += num(r.at_bat) || 0;
      t.bb += num(r.base_on_balls) || 0;
      t.hbp += num(r.hit_by_pitch) || 0;
      t.sf += num(r.sacrifice_fly) || 0;
      t.tb += num(r.total_bases) || 0;
    });
    const oden = t.ab + t.bb + t.hbp + t.sf;
    if (!(oden > 0) || !(t.ab > 0)) return null;
    return (t.h + t.bb + t.hbp) / oden + t.tb / t.ab;
  }

  const ML = 40, MR = 12, MT = 12, MB = 26;

  /**
   * 선 그래프 SVG 글자입니다. viewBox 는 opt.width × opt.height(기본 400×220)라, 그리는 자리의 실제 폭을 넘기면
   * 글자 크기가 그대로 유지됩니다. 점마다 data-tip(공용 툴팁 chart-tip.js).
   * 세로축은 Savant 처럼 wOBA .200~.500(OPS .400~1.200)을 기본으로, 자료가 넘으면 넓힙니다.
   */
  function chartSvg(points, line, opt) {
    opt = opt || {};
    if (!points || !points.length) return '';
    const W = Math.max(240, Math.round(opt.width || 400)), H = Math.max(140, Math.round(opt.height || 220));
    const metric = opt.metric === 'ops' ? 'ops' : 'woba';
    const step = metric === 'ops' ? 0.2 : 0.1;
    let lo = metric === 'ops' ? 0.4 : 0.2, hi = metric === 'ops' ? 1.2 : 0.5;
    points.forEach(function (p) { lo = Math.min(lo, p.value); hi = Math.max(hi, p.value); });
    if (line !== null && line !== undefined) { lo = Math.min(lo, line); hi = Math.max(hi, line); }
    lo = Math.floor(lo / step) * step;
    hi = Math.ceil(hi / step) * step;
    const first = points[0].i, last = points[points.length - 1].i;
    const X = function (i) { return ML + (last > first ? (i - first) / (last - first) : 0.5) * (W - ML - MR); };
    const Y = function (v) { return MT + (1 - (v - lo) / (hi - lo)) * (H - MT - MB); };
    let s = '<svg class="pa-roll-svg" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="최근 '
      + opt.window + '타석 ' + METRICS[metric] + '">';
    for (let v = lo; v <= hi + step / 2; v += step) {
      const y = Y(v).toFixed(1);
      s += '<line class="pa-roll-grid" x1="' + ML + '" y1="' + y + '" x2="' + (W - MR) + '" y2="' + y + '"/>'
        + '<text class="pa-roll-tick" x="' + (ML - 4) + '" y="' + (Number(y) + 4) + '" text-anchor="end">' + fmt(v) + '</text>';
    }
    // 월 눈금: 그 달 첫 점 자리. 다음 눈금과 28px 안으로 붙으면(첫 점이 달 끝일 때) 앞 눈금을 뺍니다.
    const ticks = [];
    let lastMonth = null;
    points.forEach(function (p) {
      const m = p.date ? Math.floor(p.date / 100) % 100 : null;
      if (m !== null && m !== lastMonth) { ticks.push({ x: X(p.i), m: m }); lastMonth = m; }
    });
    ticks.forEach(function (t, k) {
      if (k + 1 < ticks.length && ticks[k + 1].x - t.x < 28) return;
      s += '<text class="pa-roll-tick" x="' + t.x.toFixed(1) + '" y="' + (H - 8) + '" text-anchor="middle">' + t.m + '월</text>';
    });
    if (line !== null && line !== undefined) {
      const y = Y(line).toFixed(1);
      s += '<line class="pa-roll-lg" x1="' + ML + '" y1="' + y + '" x2="' + (W - MR) + '" y2="' + y + '"/>'
        + '<text class="pa-roll-lg-key" x="' + (W - MR) + '" y="' + (Number(y) - 4) + '" text-anchor="end">리그 평균 ' + fmt(line) + '</text>';
    }
    s += '<path class="pa-roll-line" d="' + points.map(function (p, k) {
      return (k ? 'L' : 'M') + X(p.i).toFixed(1) + ' ' + Y(p.value).toFixed(1);
    }).join('') + '"/>';
    points.forEach(function (p) {
      s += '<circle class="pa-roll-pt" cx="' + X(p.i).toFixed(1) + '" cy="' + Y(p.value).toFixed(1) + '" r="3"'
        + ' data-tip="' + esc((p.date ? dateText(p.date) : '') + '\n' + METRICS[metric] + ' ' + fmt(p.value)
          + ' (최근 ' + p.n + '타석)\n시즌 ' + p.i + '번째 타석까지') + '"/>';
    });
    return s + '</svg>';
  }

  const api = { WINDOWS, METRICS, fmt, series, leagueLine, chartSvg };
  PA.rolling = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
