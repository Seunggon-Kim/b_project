/*
 * 선수 분석의 wRC+ 예측 카드(2026-12-25)를 만드는 순수 함수입니다. 화면(DOM)에는 손대지 않습니다.
 * 입력은 GET /players/:id/forecast 입니다. 기록은 실선, 예측은 점선, 범위는 옅은 띠입니다.
 * '군 복무'인 해는 값이 없어 점선과 띠를 끊습니다. 기록도 빈 시즌에서는 선을 잇지 않습니다.
 */
(function (root) {
  'use strict';
  const PA = root.PlayerAnalytics = root.PlayerAnalytics || {};

  const NOTES = [
    '그해 100타석 이상 들어섰을 때의 예측입니다. 100타석을 넘긴 타자가 다시 100타석을 넘긴 비율은 1년 뒤 74%, 2년 뒤 64%, 3년 뒤 58%입니다.',
    '범위는 80% 예측 구간입니다. 실제 값이 10번 중 8번 이 안에 드는 폭입니다. wRC+는 한 시즌에 운만으로도 18점쯤 흔들립니다.',
    '그해 타석이 적으면 실제 값은 예측보다 낮은 편입니다.',
  ];
  const HEIGHT = 260;
  const BOX = { left: 36, right: 16, top: 12, bottom: 28 };

  function esc(s) {
    return String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  }
  const range = f => `${Math.round(f.lo)}~${Math.round(f.hi)}`;

  /** 해가 이어지는 점끼리 묶습니다. 빈 해가 있으면 거기서 끊습니다. */
  function runs(points) {
    const out = [];
    points.forEach(function (p) {
      const last = out[out.length - 1];
      if (last && last[last.length - 1].season === p.season - 1) last.push(p);
      else out.push([p]);
    });
    return out;
  }

  /** 세로축 눈금입니다. 50 단위로 모든 값과 100 을 담습니다. */
  function ticks(values) {
    const lo = Math.floor(Math.min(50, ...values) / 50) * 50, hi = Math.ceil(Math.max(150, ...values) / 50) * 50;
    const out = [];
    for (let v = lo; v <= hi; v += 50) out.push(v);
    return out;
  }

  function chartSvg(data, width) {
    const W = Math.max(280, Math.round(width || 760));
    const past = data.history || [], fut = data.forecast.filter(f => !f.note);
    const first = past.length ? past[0].season : data.base_season, last = data.forecast[data.forecast.length - 1].season;
    const ys = ticks(past.map(p => p.wrc).concat(...fut.map(f => [f.lo, f.hi])));
    const x = s => BOX.left + (s - first) / (last - first) * (W - BOX.left - BOX.right);
    const y = v => BOX.top + (ys[ys.length - 1] - v) / (ys[ys.length - 1] - ys[0]) * (HEIGHT - BOX.top - BOX.bottom);
    const at = (s, v) => `${x(s).toFixed(1)},${y(v).toFixed(1)}`;
    let h = `<svg class="pa-fc-svg" viewBox="0 0 ${W} ${HEIGHT}" width="${W}" height="${HEIGHT}" role="img" aria-label="시즌별 wRC+ 기록과 예측">`;
    ys.forEach(function (v) {
      h += `<line class="${v === 100 ? 'pa-fc-avg' : 'pa-fc-grid'}" x1="${BOX.left}" x2="${W - BOX.right}" y1="${y(v).toFixed(1)}" y2="${y(v).toFixed(1)}"/>`
        + `<text class="pa-fc-tick" x="${BOX.left - 6}" y="${(y(v) + 4).toFixed(1)}" text-anchor="end">${v}</text>`;
    });
    // 해 이름은 한 칸이 44px 보다 좁으면 건너뛰며 적고, 마지막 해부터 거꾸로 셉니다.
    const step = Math.max(1, Math.ceil(44 / ((W - BOX.left - BOX.right) / (last - first))));
    for (let s = last; s >= first; s -= step) h += `<text class="pa-fc-tick" x="${x(s).toFixed(1)}" y="${HEIGHT - 8}" text-anchor="middle">${s}</text>`;

    // 예측은 마지막 기록에서 이어집니다. 첫해가 '군 복무'면 잇지 않습니다.
    const tail = past.length && past[past.length - 1].season === data.base_season ? past[past.length - 1] : null;
    const start = tail ? [{ season: tail.season, wrc: tail.wrc, lo: tail.wrc, hi: tail.wrc }] : [];
    runs(start.concat(fut)).filter(r => r.length > 1).forEach(function (r) {
      h += `<path class="pa-fc-band" d="M${r.map(p => at(p.season, p.hi)).concat(r.slice().reverse().map(p => at(p.season, p.lo))).join(' L')}Z"/>`
        + `<polyline class="pa-fc-line pa-fc-dash" points="${r.map(p => at(p.season, p.wrc)).join(' ')}"/>`;
    });
    runs(past).filter(r => r.length > 1).forEach(function (r) {
      h += `<polyline class="pa-fc-line" points="${r.map(p => at(p.season, p.wrc)).join(' ')}"/>`;
    });
    // 앞뒤 해가 비어 띠가 없는 예측은 세로선으로 범위를 보입니다.
    runs(start.concat(fut)).filter(r => r.length === 1 && r[0].season > data.base_season).forEach(function (r) {
      h += `<line class="pa-fc-bar" x1="${x(r[0].season).toFixed(1)}" x2="${x(r[0].season).toFixed(1)}" y1="${y(r[0].hi).toFixed(1)}" y2="${y(r[0].lo).toFixed(1)}"/>`;
    });
    const dot = (p, cls, tip) => `<circle class="${cls}" cx="${x(p.season).toFixed(1)}" cy="${y(p.wrc).toFixed(1)}" r="4.5" data-tip="${esc(tip)}"/>`;
    past.forEach(p => { h += dot(p, 'pa-fc-pt', `${p.season}년 기록\nwRC+ ${Math.round(p.wrc)}`); });
    fut.forEach(f => { h += dot(f, 'pa-fc-pt pa-fc-pt--new', `${f.season}년 예측\nwRC+ ${Math.round(f.wrc)}\n80% 구간 ${range(f)}`); });
    return h + '</svg>';
  }

  /** 카드 안쪽입니다. 그래프는 자리(#pa-fc-chart)만 두고 폭을 안 뒤 chartSvg 로 그립니다. */
  function bodyHtml(data) {
    const nums = data.forecast.map(f => `<div class="pa-fc-num"><span class="pa-fc-year">${f.season}</span>`
      + (f.note ? `<b class="pa-fc-away">${esc(f.note)}</b>` : `<b>${Math.round(f.wrc)}</b><span class="pa-fc-range">${range(f)}</span>`) + '</div>').join('');
    const comps = (data.comps || []).map(c => `<li><a class="player-link" href="player-analytics?id=${encodeURIComponent(c.player_id)}">${esc(c.name)}</a> ${c.season}년`
      + (c.wrc === null || c.wrc === undefined ? '' : ` <span>wRC+ ${Math.round(c.wrc)}</span>`) + '</li>').join('');
    return `<div class="pa-fc-nums">${nums}</div><div id="pa-fc-chart"></div>`
      + '<p class="pa-fc-note">실선은 기록, 점선은 예측, 옅은 띠는 80% 예측 구간입니다. 100은 리그 평균입니다.</p>'
      + (comps ? `<div class="pa-fc-comps"><b>비슷했던 타자</b><ul>${comps}</ul></div>` : '');
  }

  /** 제목 옆 ? 단추의 도움말입니다(js/chart-tip.js: 첫 줄이 제목). */
  function helpText() { return ['예측 읽는 법'].concat(NOTES).join('\n'); }

  PA.forecast = { NOTES, runs, ticks, chartSvg, bodyHtml, helpText };
})(typeof window !== 'undefined' ? window : globalThis);
