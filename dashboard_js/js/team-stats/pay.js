/*
 * 팀 통계 '연봉 효율' 탭입니다(2026-12-26). 자료 받기와 HTML 문자열 만들기만 합니다.
 * 상태·이벤트는 page.js 가 맡습니다. table.js, logo.js 가 먼저 로드되어야 합니다.
 *
 * 자료는 GET /stats/pay_value 한 번입니다. 금액은 모두 만원입니다.
 *   teams·players: 지난 시즌 평가,  next: 남은 계약 평가(예측을 못 읽으면 null)
 */
(function (root) {
  'use strict';
  const TS = root.TeamStats = root.TeamStats || {};
  const esc = s => TS.table.esc(s);
  const FIRST = 50;

  /** 만원 → '12.3억'. signed 면 양수에 + 를 붙입니다. 0 으로 반올림되면 부호를 뗍니다. */
  function eok(v, signed) {
    if (v === null || v === undefined) return '-';
    const t = (Math.abs(v) / 10000).toFixed(1);
    if (t === '0.0') return '0억';
    return `${v < 0 ? '-' : signed ? '+' : ''}${t}억`;
  }
  const won = v => (v === null || v === undefined ? '-' : `${eok(v)} 원`);

  const HELP = [
    '금액 차이 = WAR × 1승 값 − (보수 − 최저 연봉)입니다. 최저 연봉은 어떤 선수를 써도 드는 돈이라 뺍니다. 1승 값은 국내 선수 전체의 (보수 − 최저 연봉) 합을 WAR 합으로 나눈 값입니다. 금액 차이를 모두 더하면 0이라, 0은 리그 평균만큼 썼다는 뜻입니다. 남은 계약 평가에서는 다년 계약 선수만으로 계산한 1승 값을 씁니다.',
    'WAR에는 수비가 들어 있지 않습니다. 수비로 기여하는 선수는 실제보다 낮게 나옵니다.',
    '다년 계약 선수는 대부분 마이너스로 나옵니다. FA 시장에서는 1승을 더 비싸게 사기 때문입니다. 다년 계약끼리 견주려면 \'다년 계약\'을 고르세요.',
    '샐러리캡 탭과 보수가 다릅니다. 여기서는 다년 계약 선수의 보수를 계약 평균((계약금 + 연봉 총액) ÷ 보장 기간)으로 계산하고, 상위 40명이 아니라 국내 선수 전체를 넣습니다.',
    '옵션은 실제로 받은 금액이 공개되지 않아 뺐습니다. 시즌 중에 옮긴 선수는 보수와 WAR을 모두 마지막 구단에 넣습니다.',
  ];
  const TIPS = {
    help: { html: `<b>연봉 효율을 계산하는 방법</b><ul class="pv-help">${HELP.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` },
    rank: { label: '순위', desc: '정렬한 지표가 높은 순서로 매긴 전체 순위입니다. 구단이나 조건을 골라 표를 좁혀도 바뀌지 않습니다.' },
    pay: { label: '연봉+계약금', desc: '이 탭에서 말하는 보수입니다. 다년 계약 선수는 계약금과 연봉 총액을 더해 보장 기간으로 나눈 한 해 평균이고, 그 밖의 선수는 시즌 연봉입니다. 옵션은 뺐습니다.' },
    war: { label: 'WAR', desc: '수비를 뺀 WAR입니다. 타자와 투수 기록이 모두 있으면 더합니다.' },
    diff: { label: '금액 차이', desc: 'WAR에 1승 값을 곱한 금액에서 (보수 − 최저 연봉)을 뺀 값입니다. 플러스면 받은 돈에 비해 WAR이 높습니다.' },
    nwar: { label: '예측 WAR', desc: '해마다 예측 WAR에 1군에서 뛸 가능성을 곱해 더한 값입니다.' },
    ndiff: { label: '금액 차이', desc: '예측 WAR에 다년 계약 선수의 1승 값을 곱한 금액에서 (보수 − 견주는 해의 최저 연봉)을 뺀 값입니다. 작은 글씨는 모든 해가 예측 범위의 낮은 쪽, 높은 쪽으로 나왔을 때입니다.' },
  };
  const CAVEAT = '보수는 선수 표의 연봉 칸(네이버 스포츠 선수 정보)과 기사·구단 발표로 공개된 FA·다년 계약으로 계산합니다. 외국인 선수는 연봉이 달러이고 시장이 달라 뺐습니다. 1군 기록이 없는 선수는 WAR을 0으로 둡니다.';

  /** 정렬 칸입니다. 세 보기가 같은 이름(pay·war·diff)을 씁니다. 연봉 예상(expect, payforecast.js)의 diff 는 예상의 가운데 값입니다. */
  const FIELD = { last: { pay: 'pay', war: 'war', diff: 'diff' }, next: { pay: 'pay_year', war: 'war', diff: 'diff' }, expect: { pay: 'pay', war: 'war', diff: 'mid' } };
  function sortOf(st) {
    return Object.prototype.hasOwnProperty.call(FIELD.last, st.sort) ? { key: st.sort, dir: st.dir || 'desc' } : { key: st.view === 'expect' ? 'pay' : 'diff', dir: 'desc' };
  }

  function head(st, key, label, tip, cls) {
    const s = sortOf(st), on = s.key === key;
    return `<th class="sortable${on ? ' sorted' : ''}${cls ? ' ' + cls : ''}" data-key="${key}"><span class="ts-term" data-tip="${tip}">${label}</span>`
      + `${on ? `<span class="sort-ind">${s.dir === 'asc' ? '▲' : '▼'}</span>` : ''}</th>`;
  }
  const small = t => `<small class="pv-sub">${esc(t)}</small>`;
  const nameCell = p => `<td class="ts-name"><a class="player-link" href="player-analytics?id=${encodeURIComponent(p.player_id)}">${esc(p.name)}</a>`
    + `${p.multi ? '<span class="sc-tag">다년 계약</span>' : ''}<small class="pv-sub pv-team">${esc(p.team)}${p.multi ? ' · 다년 계약' : ''}</small></td><td class="ts-pteam">${TS.logo(p.team)}${esc(p.team)}</td>`;
  function diffCell(v, extra, more) {
    const cls = [more, v === null || Math.abs(v) < 500 ? '' : v > 0 ? 'sc-pos' : 'sc-neg'].filter(Boolean).join(' ');
    return `<td${cls ? ` class="${cls}"` : ''}>${v === null ? '' : eok(v, true)}${extra || ''}</td>`;
  }

  /** 정렬하고 고른 줄만 남깁니다. rank 는 고르기 전 전체에서 값이 높은 순서이고, 낮은 순으로 정렬해도 같습니다. */
  function pick(rows, st) {
    const s = sortOf(st), f = FIELD[st.view][s.key];
    const rank = new Map(TS.table.sortRows(rows, f, 'desc').map((r, i) => [r, i + 1]));
    return TS.table.sortRows(rows, f, s.dir).map(r => ({ r, rank: rank.get(r) }))
      .filter(({ r }) => (!st.team || r.team === st.team) && (!st.kind || r.kind === st.kind)
        && (st.view !== 'last' || !st.term || r.multi === (st.term === 'multi')));
  }

  /** cols 는 [{ key, head, cell(줄) }] 입니다. 휴대폰에서는 정렬한 칸을 이름 바로 다음으로 옮깁니다. */
  function table(rows, st, cols) {
    const at = st.phone && st.view !== 'last' ? cols.findIndex(c => c.key === sortOf(st).key) : -1;
    const order = at > 0 ? [cols[at], ...cols.slice(0, at), ...cols.slice(at + 1)] : cols;
    const heads = order.map(c => c.head).join(''), cells = r => order.map(c => c.cell(r)).join('');
    if (!rows.length) return '<p class="text-muted">조건에 맞는 선수가 없습니다.</p>';
    const shown = st.all ? rows : rows.slice(0, FIRST), part = st.team || st.kind || (st.view === 'last' && st.term);
    let h = `<div class="table-container ts-wrap"><table class="table ts-table pv-table${part ? ' pv-part' : ''}"><thead><tr><th class="ts-rank"><span class="ts-term" data-tip="rank">${part ? '<span class="pv-all">전체 </span>' : ''}순위</span></th><th class="ts-name">선수</th><th class="ts-pteam">구단</th>${heads}</tr></thead><tbody>`;
    shown.forEach(function (x) { h += `<tr><td class="ts-rank">${x.rank}</td>${nameCell(x.r)}${cells(x.r)}</tr>`; });
    h += '</tbody></table></div>';
    if (rows.length > FIRST) h += `<div class="pv-more"><button type="button" class="tabbtn" data-all="${st.all ? '' : '1'}">${st.all ? `${FIRST}명만 보기` : `${rows.length}명 모두 보기`}</button></div>`;
    return h;
  }

  /** 축 범위와 눈금입니다. 범위는 값보다 조금 넓게, 눈금은 끊기 좋은 간격으로 둡니다. */
  function scale(values, n) {
    const lo = Math.min(...values), hi = Math.max(...values), span = hi - lo || Math.abs(hi) || 1;
    const p = Math.pow(10, Math.floor(Math.log10(span / n))), step = [1, 2, 5, 10].map(k => k * p).find(k => k >= span / n);
    const a = lo - span * 0.1, b = hi + span * 0.1, ticks = [];
    for (let i = Math.ceil(a / step); i * step <= b; i++) ticks.push(i * step);
    return { a, b, ticks };
  }

  const SIZE = { wide: { w: 1286, h: 400, left: 40, fs: 13, r: 7 }, narrow: { w: 330, h: 360, left: 28, fs: 12, r: 6 } };
  /**
   * 구단 점 그림입니다. 가로는 선수마다 최저 연봉을 뺀 보수의 구단 합계, 세로는 WAR, 점선은 리그 평균(보수 ÷ 1승 값)입니다.
   * 이름표는 점 둘레의 자리 가운데 다른 점·이름표·점선과 덜 겹치고 점에서 가까운 곳에 둡니다.
   */
  function dotSvg(d, team, size) {
    const { w, h, left, fs, r } = SIZE[size], top = fs + 10, right = 22, bottom = fs * 2 + 16;
    const xs = scale(d.teams.map(t => t.over / 10000), size === 'wide' ? 6 : 4), ys = scale(d.teams.map(t => t.war), 4);
    const X = v => left + (v - xs.a) / (xs.b - xs.a) * (w - left - right), Y = v => h - bottom - (v - ys.a) / (ys.b - ys.a) * (h - bottom - top);
    const n1 = v => v.toFixed(1);
    const text = (x, y, t, anchor) => `<text x="${n1(x)}" y="${n1(y)}" font-size="${fs}" text-anchor="${anchor}" fill="var(--plot-label)">${t}</text>`;
    const s = [`<svg viewBox="0 0 ${w} ${h}" width="100%" role="img" aria-label="${d.season} 구단별 보수와 WAR" class="pv-dots pv-${size}">`];
    ys.ticks.forEach(v => s.push(`<line x1="${left}" x2="${w - right}" y1="${n1(Y(v))}" y2="${n1(Y(v))}" stroke="var(--plot-grid)"/>`, text(left - 6, Y(v) + fs / 3, Number(n1(v)), 'end')));
    xs.ticks.forEach(v => s.push(text(X(v), h - bottom + fs + 3, `${Number(n1(v))}억`, 'middle')));
    s.push(text(w - right, h - 4, '최저 연봉을 뺀 보수 합계', 'end'), text(2, fs, 'WAR', 'start'));
    const path = [];
    if (d.price) {
      // 점선이 그림 밖으로 나가지 않게 가로 범위를 세로 범위에 맞춰 자릅니다.
      const per = d.price / 10000, a = Math.max(xs.a, ys.a * per), b = Math.min(xs.b, ys.b * per);
      if (a < b) {
        for (let i = 0; i <= 200; i++) { const v = a + (b - a) * i / 200; path.push([X(v), Y(v / per)]); }
        s.push(`<line x1="${n1(X(a))}" y1="${n1(Y(a / per))}" x2="${n1(X(b))}" y2="${n1(Y(b / per))}" stroke="var(--text-secondary)" stroke-width="1.4" stroke-dasharray="5 4"/>`);
      }
    }
    const dots = d.teams.map(t => ({ t, x: X(t.over / 10000), y: Y(t.war) }));
    const taken = dots.map(p => [p.x - r, p.y - r, p.x + r, p.y + r]);
    const hit = (p, q) => Math.max(0, Math.min(p[2], q[2]) - Math.max(p[0], q[0])) * Math.max(0, Math.min(p[3], q[3]) - Math.max(p[1], q[1]));
    dots.forEach(function (p) {
      const label = `${p.t.team} ${eok(p.t.diff, true)}`;
      const lw = [...label].reduce((a, c) => a + (c > '\u00ff' ? 1 : 0.62), 0) * fs, g = r + 4;
      let best = null;
      for (const k of [0, 1, 2]) {
        const dy = k * (fs + 3), v = g + fs / 2 + dy;
        for (const [x, y] of [[p.x + g, p.y - dy], [p.x - g - lw, p.y - dy], [p.x + g, p.y + dy], [p.x - g - lw, p.y + dy], [p.x - lw / 2, p.y - v], [p.x - lw / 2, p.y + v]]) {
          const box = [x, y - fs / 2 - 1, x + lw, y + fs / 2 + 1];
          const out = Math.max(0, left - x) + Math.max(0, x + lw - w) + Math.max(0, -box[1]) + Math.max(0, box[3] - (h - bottom));
          const cross = path.some(q => q[0] > box[0] && q[0] < box[2] && q[1] > box[1] && q[1] < box[3]);
          const cost = taken.reduce((a, q) => a + hit(box, q) * 4, 0) + out * fs * 4 + (cross ? 60 : 0) + k * 25;
          if (!best || cost < best.cost) best = { cost, box };
        }
      }
      taken.push(best.box);
      const b = best.box, color = typeof root.teamColor === 'function' ? root.teamColor(p.t.team) : '#64748b';
      s.push(`<g class="pv-dot${p.t.team === team ? ' pv-on' : ''}" data-team="${esc(p.t.team)}" data-box="${b.map(n1).join()}">`
        + `<rect x="${n1(b[0] - 3)}" y="${n1(b[1] - 2)}" width="${n1(lw + 6)}" height="${n1(b[3] - b[1] + 4)}" rx="4" fill="transparent"/>`
        + `<circle cx="${n1(p.x)}" cy="${n1(p.y)}" r="${r}" fill="${color}" stroke="var(--text-muted)"/>`
        + `<text x="${n1(b[0])}" y="${n1((b[1] + b[3]) / 2 + fs * 0.36)}" font-size="${fs}" font-weight="600" fill="var(--text-primary)">${esc(label)}</text></g>`);
    });
    return s.join('') + '</svg>';
  }

  function card(title, body, tip = 'help', label = '연봉 효율을 계산하는 방법') {
    return `<div class="card ts-card"><div class="card-header"><div class="ts-head"><h3 class="card-title">${title}</h3>`
      + `<button type="button" class="fc-help" data-tip="${tip}" aria-label="${label}">?</button></div></div><div class="card-body">${body}</div></div>`;
  }

  function lastHtml(d, st) {
    const rows = pick(d.players, st);
    const lead = `<p class="ts-lead">1승 값은 ${won(d.price)}입니다. 다년 계약 선수끼리는 ${won(d.price_multi)}, 그 밖의 선수끼리는 ${won(d.price_single)}입니다. 표와 그림은 모두 ${won(d.price)}으로 계산합니다.</p>`;
    const dots = `<p class="ts-lead">가로는 선수마다 보수에서 최저 연봉 ${d.min_salary.toLocaleString('ko-KR')}만 원을 뺀 뒤 구단별로 더한 금액입니다. 점이 점선(리그 평균)보다 위에 있으면 쓴 돈에 비해 WAR이 높습니다. 구단을 누르면 아래 표가 그 구단으로 좁혀집니다.</p>`;
    const t = table(rows, st, [
      { key: 'pay', head: head(st, 'pay', '연봉+<wbr>계약금', 'pay'), cell: p => `<td>${eok(p.pay)}${p.avg_unknown ? small('계약 평균을 알 수 없음') : ''}</td>` },
      { key: 'war', head: head(st, 'war', 'WAR', 'war'), cell: p => `<td>${p.war.toFixed(1)}${p.played ? '' : small('1군 기록 없음')}</td>` },
      { key: 'diff', head: head(st, 'diff', '금액 차이', 'diff'), cell: p => diffCell(p.diff) },
    ]);
    return card(`${d.season}년 연봉 효율`, lead + dots + dotSvg(d, st.team, 'wide') + dotSvg(d, st.team, 'narrow') + t);
  }

  function nextHtml(d, st) {
    const n = d.next;
    if (!n) return card('남은 계약 평가', '<p class="text-muted">예측 자료를 불러오지 못했습니다.</p>');
    const end = n.seasons[n.seasons.length - 1];
    const lead = `<p class="ts-lead">다년 계약의 남은 보수를 예측 WAR과 견줍니다. 1승 값은 다년 계약 선수의 평균 ${won(d.price_multi)}입니다. 예측이 ${end}년까지 있으므로, 그 뒤까지 이어지는 계약은 ${end}년까지만 계산합니다. 총액에는 옵션이 들어 있고, 한 해 보수에서는 옵션을 뺐습니다.</p>`;
    // 휴대폰에서는 옆으로 밀지 않아도 보이게 금액 차이를 이름 바로 다음에 둡니다. 두 칸 가운데 하나만 보입니다(stats.css).
    const diffHead = cls => head(st, 'diff', '금액 차이', 'ndiff', cls);
    const diff = (c, cls) => diffCell(c.diff, small(c.diff === null ? c.why || '-' : `${eok(c.diff_lo, true)} ~ ${eok(c.diff_hi, true)}`), cls);
    const span = (a, b) => (a === null ? '-' : a === b ? `${a}` : `${a}~${b}`);
    return card(`다년 계약의 ${span(n.seasons[0], end)}년`, lead + table(pick(n.contracts, st), st, [
      { key: 'diff', head: diffHead('pv-phone'), cell: c => diff(c, 'pv-phone') },
      { head: '<th class="sc-left">계약</th>', cell: c => `<td class="sc-left">${span(c.first, c.last)}${c.total === null ? '' : small(`총액 ${eok(c.total).replace('.0억', '억')}`)}</td>` },
      { key: 'pay', head: head(st, 'pay', '한 해 연봉+<wbr>계약금', 'pay'), cell: c => `<td>${eok(c.pay_year)}</td>` },
      { head: '<th>견주는 해</th>', cell: c => `<td>${span(c.from, c.to)}${c.away.length && c.why !== '군 복무' ? small(`${c.away.join('·')}년 군 복무 제외`) : ''}</td>` },
      { key: 'war', head: head(st, 'war', '예측 WAR', 'nwar'), cell: c => `<td>${c.war === null ? '-' : c.war.toFixed(1)}</td>` },
      { key: 'diff', head: diffHead('pv-wide-col'), cell: c => diff(c, 'pv-wide-col') },
    ]));
  }

  function html(d, st) { return st.view === 'next' ? nextHtml(d, st) : lastHtml(d, st); }

  /** GET /stats/pay_value 를 받습니다. { ok, data } 또는 { ok:false, error }. */
  async function load(base, fetchImpl) {
    const f = fetchImpl || root.fetch.bind(root);
    try {
      const res = await f(`${base}/stats/pay_value`);
      if (!res.ok) return { ok: false, error: `HTTP ${res.status}` };
      const data = await res.json();
      if (!data || !Array.isArray(data.players) || !Array.isArray(data.teams)) return { ok: false, error: '응답 모양이 다릅니다' };
      return { ok: true, data: data };
    } catch (e) {
      return { ok: false, error: String((e && e.message) || e) };
    }
  }

  const api = { load, html, dotSvg, sortOf, TIPS, CAVEAT, kit: { head, small, pick, table, card } };
  TS.pay = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
