/*
 * 선수 분석의 예측 카드(2026-12-25)를 만드는 순수 함수입니다. 화면(DOM)에는 손대지 않습니다.
 * 입력은 GET /players/:id/forecast(wRC+) 와 /players/:id/war-forecast(타자 타석·WAR, 투수 이닝·WAR) 입니다. 기록은 실선, 예측은 점선, 범위는 옅은 띠입니다.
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
  // 타석·WAR 쪽 도움말입니다. 선수 통계의 '타석·WAR' 보기(js/stats/warforecast.js)와 같은 말입니다.
  const WAR_NOTES = [
    '100타석 이상 들어섰을 때의 값입니다. 가능성은 그해 100타석 이상 들어설 확률입니다.',
    '범위는 80% 예측 구간입니다. 실제 값이 10번 중 8번 이 안에 드는 폭입니다.',
    '가능성에는 앞으로의 입대나 해외 진출이 들어 있지 않습니다.',
    '수비 제외 WAR이라 수비 실력은 반영하지 않습니다. 한 시즌 144경기를 치른다고 보고 계산합니다.',
    '외국인 타자는 재계약 여부에 따라 출전이 크게 달라져 이 예측에 넣지 않습니다.',
  ];
  // 이닝·WAR 쪽 도움말입니다. 선수 통계 투구 탭의 '예측'과 같은 말입니다.
  const PIT_NOTES = [
    '30이닝 이상 던졌을 때의 값입니다. 가능성은 그해 30이닝 이상 던질 확률입니다.',
    '범위는 80% 예측 구간입니다. 실제 값이 10번 중 8번 이 안에 드는 폭입니다.',
    '가능성에는 앞으로의 입대나 해외 진출이 들어 있지 않습니다.',
    '수비 제외 WAR이라 수비 실력은 반영하지 않습니다. 한 시즌 144경기를 치른다고 보고 계산합니다.',
    '마지막 시즌에 선발과 구원 가운데 더 많이 던진 역할이 이어진다고 보고 계산합니다.',
    '외국인 투수는 재계약 여부에 따라 등판이 크게 달라져 이 예측에 넣지 않습니다.',
  ];
  const whole = v => String(Math.round(v));
  const tenth = v => v.toFixed(1).replace(/^-0\.0$/, '0.0');
  const volText = unit => f => [`${Math.round(f.vol)}${unit}`, `가능성 ${Math.round(f.chance * 100)}%`];
  /*
   * 카드가 보이는 값 세 가지입니다(타자 wrc·war, 투수 pit). step·lo·hi 는 세로축 눈금 간격과 늘 담는 범위, base 는 기준선입니다.
   * more 는 한 해 값 아래에 덧붙이는 말입니다(없으면 null). comps 는 비슷했던 선수의 제목, comp 는 그 선수의 값입니다.
   */
  const UNITS = {
    wrc: { key: 'wrc', name: 'wRC+', tab: 'wRC+ 예측', fmt: whole, step: 50, lo: 50, hi: 150, base: 100, more: null,
      notes: NOTES, foot: '100은 리그 평균입니다.',
      comps: '비슷했던 타자', comp: c => c.wrc },
    war: { key: 'war', name: 'WAR', tab: '타석·WAR 예측', fmt: tenth, step: 2, lo: 0, hi: 4, base: 0, more: volText('타석'),
      notes: WAR_NOTES, foot: '100타석 이상 들어섰을 때의 값이고, 가능성은 그럴 확률입니다.',
      comps: '비슷했던 타자', comp: c => c.war },
    pit: { key: 'war', name: 'WAR', tab: '이닝·WAR 예측', fmt: tenth, step: 2, lo: 0, hi: 4, base: 0, more: volText('이닝'),
      notes: PIT_NOTES, foot: '30이닝 이상 던졌을 때의 값이고, 가능성은 그럴 확률입니다.',
      comps: '비슷했던 투수', comp: c => c.war },
  };
  const HEIGHT = 260;
  const BOX = { left: 36, right: 16, top: 12, bottom: 28 };

  function esc(s) {
    return String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  }
  const range = (f, u) => `${u.fmt(f.lo)}~${u.fmt(f.hi)}`;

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

  /** 세로축 눈금입니다. 모든 값과 기준선을 담습니다(wRC+ 는 50 단위, WAR 은 2 단위). */
  function ticks(values, u) {
    const lo = Math.floor(Math.min(u.lo, ...values) / u.step) * u.step, hi = Math.ceil(Math.max(u.hi, ...values) / u.step) * u.step;
    const out = [];
    for (let v = lo; v <= hi; v += u.step) out.push(v);
    return out;
  }

  /** unit 은 UNITS 의 하나이고, 주지 않으면 wRC+ 입니다. */
  function chartSvg(data, width, unit) {
    const u = unit || UNITS.wrc, val = p => p[u.key];
    const W = Math.max(280, Math.round(width || 760));
    const past = data.history || [], fut = data.forecast.filter(f => !f.note);
    const first = past.length ? past[0].season : data.base_season, last = data.forecast[data.forecast.length - 1].season;
    const ys = ticks(past.map(val).concat(...fut.map(f => [f.lo, f.hi])), u);
    const x = s => BOX.left + (s - first) / (last - first) * (W - BOX.left - BOX.right);
    const y = v => BOX.top + (ys[ys.length - 1] - v) / (ys[ys.length - 1] - ys[0]) * (HEIGHT - BOX.top - BOX.bottom);
    const at = (s, v) => `${x(s).toFixed(1)},${y(v).toFixed(1)}`;
    let h = `<svg class="pa-fc-svg" viewBox="0 0 ${W} ${HEIGHT}" width="${W}" height="${HEIGHT}" role="img" aria-label="시즌별 ${u.name} 기록과 예측">`;
    ys.forEach(function (v) {
      h += `<line class="${v === u.base ? 'pa-fc-avg' : 'pa-fc-grid'}" x1="${BOX.left}" x2="${W - BOX.right}" y1="${y(v).toFixed(1)}" y2="${y(v).toFixed(1)}"/>`
        + `<text class="pa-fc-tick" x="${BOX.left - 6}" y="${(y(v) + 4).toFixed(1)}" text-anchor="end">${v}</text>`;
    });
    // 해 이름은 한 칸이 44px 보다 좁으면 건너뛰며 적고, 마지막 해부터 거꾸로 셉니다.
    const step = Math.max(1, Math.ceil(44 / ((W - BOX.left - BOX.right) / (last - first))));
    for (let s = last; s >= first; s -= step) h += `<text class="pa-fc-tick" x="${x(s).toFixed(1)}" y="${HEIGHT - 8}" text-anchor="middle">${s}</text>`;

    // 예측은 마지막 기록에서 이어집니다. 첫해가 '군 복무'면 잇지 않습니다.
    const tail = past.length && past[past.length - 1].season === data.base_season ? past[past.length - 1] : null;
    const start = tail ? [{ season: tail.season, [u.key]: val(tail), lo: val(tail), hi: val(tail) }] : [];
    runs(start.concat(fut)).filter(r => r.length > 1).forEach(function (r) {
      h += `<path class="pa-fc-band" d="M${r.map(p => at(p.season, p.hi)).concat(r.slice().reverse().map(p => at(p.season, p.lo))).join(' L')}Z"/>`
        + `<polyline class="pa-fc-line pa-fc-dash" points="${r.map(p => at(p.season, val(p))).join(' ')}"/>`;
    });
    runs(past).filter(r => r.length > 1).forEach(function (r) {
      h += `<polyline class="pa-fc-line" points="${r.map(p => at(p.season, val(p))).join(' ')}"/>`;
    });
    // 앞뒤 해가 비어 띠가 없는 예측은 세로선으로 범위를 보입니다.
    runs(start.concat(fut)).filter(r => r.length === 1 && r[0].season > data.base_season).forEach(function (r) {
      h += `<line class="pa-fc-bar" x1="${x(r[0].season).toFixed(1)}" x2="${x(r[0].season).toFixed(1)}" y1="${y(r[0].hi).toFixed(1)}" y2="${y(r[0].lo).toFixed(1)}"/>`;
    });
    const dot = (p, cls, tip) => `<circle class="${cls}" cx="${x(p.season).toFixed(1)}" cy="${y(val(p)).toFixed(1)}" r="4.5" data-tip="${esc(tip)}"/>`;
    past.forEach(p => { h += dot(p, 'pa-fc-pt', `${p.season}년 기록\n${u.name} ${u.fmt(val(p))}`); });
    fut.forEach(f => { h += dot(f, 'pa-fc-pt pa-fc-pt--new', `${f.season}년 예측\n${u.name} ${u.fmt(val(f))}\n80% 구간 ${range(f, u)}${u.more ? '\n' + u.more(f).join(', ') : ''}`); });
    return h + '</svg>';
  }

  /** 카드 안쪽입니다. 그래프는 자리(#pa-fc-chart)만 두고 폭을 안 뒤 chartSvg 로 그립니다. */
  function bodyHtml(data, unit) {
    const u = unit || UNITS.wrc;
    // 해마다 한 칸입니다(evan 26-12-30). 왼쪽은 연도와 값, 오른쪽은 범위이고 휴대폰에서는 위아래로 쌓습니다.
    const nums = data.forecast.map(f => `<div class="pa-fc-num"><div><span class="pa-fc-year">${f.season}년</span>`
      + (f.note ? `<b class="pa-fc-away">${esc(f.note)}</b></div>` : `<b>${u.fmt(f[u.key])}</b></div>`
        + `<div class="pa-fc-range">${['예상 범위', `<strong>${range(f, u)}</strong>`].concat(u.more ? u.more(f) : []).join('<br>')}</div>`) + '</div>').join('');
    const comps = (data.comps || []).map(c => `<li><a class="player-link" href="player-analytics?id=${encodeURIComponent(c.player_id)}">${esc(c.name)}</a> ${c.season}년`
      + (u.comp(c) === null || u.comp(c) === undefined ? '' : ` <span>${u.name} ${u.fmt(u.comp(c))}</span>`) + '</li>').join('');
    return `<div class="pa-fc-nums">${nums}</div><div id="pa-fc-chart"></div>`
      + '<p class="pa-fc-note">실선은 기록, 점선은 예측, 옅은 띠는 80% 예측 구간입니다. ' + u.foot + '</p>'
      + (comps ? `<div class="pa-fc-comps"><b>${u.comps}</b><ul>${comps}</ul></div>` : '');
  }

  /** 제목 옆 ? 단추의 도움말입니다(js/chart-tip.js: 첫 줄이 제목). */
  function helpText(unit) { return ['예측 읽는 법'].concat((unit || UNITS.wrc).notes).join('\n'); }

  PA.forecast = { NOTES, UNITS, runs, ticks, chartSvg, bodyHtml, helpText };
})(typeof window !== 'undefined' ? window : globalThis);
