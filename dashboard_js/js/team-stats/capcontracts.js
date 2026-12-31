/*
 * 팀 통계 '샐러리캡' 탭의 다음 시즌 계약('2027 계약')입니다(2026-12-30). 자료 받기와 HTML 문자열 만들기만 합니다.
 * 상태·이벤트는 page.js 가 맡습니다. cap.js 가 먼저 로드되어야 합니다.
 *
 * 자료는 GET /stats/cap_contracts 한 번입니다. 금액은 모두 만원입니다. 합계는 계약의 한 해 평균이라 KBO 가 세는 금액과
 * 다르므로 상한까지 남은 금액을 적지 않습니다.
 */
(function (root) {
  'use strict';
  const TS = root.TeamStats = root.TeamStats || {};
  const C = TS.cap, esc = s => TS.table.esc(s), eok = C.eok, eok1 = C.eok1;
  const OLD = '#3b82f6', NEW = '#d97706', CAP = '#dc2626';

  Object.assign(C.TIPS, {
    k_count: { label: '계약 수', desc: '이 시즌에 걸린 FA·다년 계약의 수입니다. 한 해 계약만 맺는 선수는 들어 있지 않습니다.' },
    k_old: { label: '이어지는 계약', desc: '이 시즌 전에 시작해 아직 끝나지 않은 계약의 한 해 평균을 더한 값입니다.' },
    k_new: { label: '새 계약', desc: '이 시즌에 시작하는 계약의 한 해 평균을 더한 값입니다.' },
    k_total: { label: '한 해 평균 합계', desc: '계약금은 보장 기간으로, 연봉 총액은 옵션 연도까지 넣은 기간으로 나눠 더합니다. 옵션은 넣지 않습니다. 옵션이 얼마인지 공개되지 않은 계약만 총액을 그대로 나눕니다.' },
    k_option: { label: '옵션(따로)', desc: '공개된 옵션 최대 금액을 해마다 똑같이 나눠 더한 값입니다. 왼쪽 합계에는 들어 있지 않습니다. 실제로 얼마를 받을지는 성적에 따라 달라집니다.' },
  });
  /** 계약이 없으면 0만 대신 '-' 로 적습니다. */
  const sumText = v => (v ? eok(v) : '-');
  const term = (key, text) => `<span class="ts-term" data-tip="${key}" tabindex="0">${esc(text)}</span>`;

  /** 가로축 끝(만원)입니다. 20억 단위로 올립니다. */
  const axisMax = d => Math.ceil(Math.max(d.cap, ...d.teams.map(t => t.total)) / 200000) * 200000;

  /** 한 구단의 막대입니다. 0 인 쪽은 그리지 않고, 두 색 사이는 2만큼 띄웁니다. */
  function bars(t, X, y, h) {
    const x0 = X(0), x1 = X(t.carried), x2 = X(t.total), gap = t.carried && t.started ? 2 : 0;
    const rect = (x, w, col) => (w > 0 ? `<rect x="${x.toFixed(1)}" y="${y}" width="${w.toFixed(1)}" height="${h}" rx="3" fill="${col}"/>` : '');
    return rect(x0, x1 - x0, OLD) + rect(x1 + gap, x2 - x1 - gap, NEW);
  }
  const titleText = v => (v ? eok(v) : '없음');
  const rowTitle = t => `<title>${esc(t.team)} 이어지는 계약 ${titleText(t.carried)}, 새 계약 ${titleText(t.started)}</title>`;
  const rowOpen = (t, open) => `<g class="sc-row${open === t.team ? ' sc-row-on' : ''}" data-open="${esc(t.team)}">`;
  const label = d => `${d.season} 구단별 계약의 한 해 평균 합계`;

  function chartSvg(d, open) {
    const W = 1100, LEFT = 64, RIGHT = 120, TOP = 36, RH = 32, XMAX = axisMax(d);
    const pw = W - LEFT - RIGHT, H = TOP + RH * d.teams.length + 36, X = v => LEFT + v / XMAX * pw;
    const s = [`<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="${label(d)}" class="sc-chart cc-wide">`];
    for (let g = 0; g <= XMAX; g += 200000) {
      s.push(`<line x1="${X(g).toFixed(1)}" y1="${TOP - 6}" x2="${X(g).toFixed(1)}" y2="${H - 30}" stroke="var(--plot-grid)"/>`);
      s.push(`<text x="${X(g).toFixed(1)}" y="${H - 12}" font-size="12" text-anchor="middle" fill="var(--plot-label)">${g / 10000}억</text>`);
    }
    d.teams.forEach(function (t, i) {
      const y = TOP + i * RH;
      s.push(`${rowOpen(t, open)}<rect x="0" y="${y}" width="${W}" height="${RH}" fill="transparent"/>${rowTitle(t)}`);
      s.push(`<text x="${LEFT - 10}" y="${y + 20}" font-size="13" font-weight="600" text-anchor="end" fill="var(--text-primary)">${esc(t.team)}</text>`);
      s.push(bars(t, X, y + 6, 20));
      s.push(`<text x="${LEFT + pw + 14}" y="${y + 20}" font-size="12.5" fill="var(--text-secondary)">${eok1(t.total)}</text></g>`);
    });
    s.push(`<line x1="${X(d.cap).toFixed(1)}" y1="${TOP - 10}" x2="${X(d.cap).toFixed(1)}" y2="${H - 30}" stroke="${CAP}" stroke-width="1.6"/>`);
    s.push(`<text x="${(X(d.cap) - 4).toFixed(1)}" y="${TOP - 16}" font-size="11.5" text-anchor="end" fill="${CAP}" font-weight="600">${d.season} 상한 ${eok1(d.cap)}</text></svg>`);
    return s.join('');
  }

  /** 좁은 화면의 그림입니다. 구단 이름과 금액을 막대 위에 적고, 상한선은 글을 가리지 않게 막대 자리에만 긋습니다. */
  function narrowSvg(d, open) {
    const W = 300, PAD = 12, TOP = 24, RH = 44, XMAX = axisMax(d), H = TOP + RH * d.teams.length + 22;
    const X = v => PAD + v / XMAX * (W - PAD * 2), cx = X(d.cap).toFixed(1);
    const s = [`<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="${label(d)}" class="sc-chart cc-narrow">`];
    s.push(`<text x="${W - PAD}" y="14" font-size="11" text-anchor="end" fill="${CAP}" font-weight="600">${d.season} 상한 ${eok1(d.cap)}</text>`);
    d.teams.forEach(function (t, i) {
      const y = TOP + i * RH;
      s.push(`${rowOpen(t, open)}<rect x="0" y="${y}" width="${W}" height="${RH}" fill="transparent"/>${rowTitle(t)}`);
      s.push(`<text x="${PAD}" y="${y + 16}" font-size="13" font-weight="600" fill="var(--text-primary)">${esc(t.team)}<tspan font-size="12" font-weight="400" fill="var(--text-secondary)" dx="8">${eok1(t.total)}</tspan></text>`);
      s.push(`<line x1="${PAD}" y1="${y + 30}" x2="${W - PAD}" y2="${y + 30}" stroke="var(--plot-grid)"/>${bars(t, X, y + 24, 12)}`);
      s.push(`<line x1="${cx}" y1="${y + 21}" x2="${cx}" y2="${y + 39}" stroke="${CAP}" stroke-width="1.5"/></g>`);
    });
    for (let g = 0; g <= XMAX; g += 400000) s.push(`<text x="${X(g).toFixed(1)}" y="${H - 4}" font-size="11" text-anchor="${g ? (g === XMAX ? 'end' : 'middle') : 'start'}" fill="var(--plot-label)">${g / 10000}억</text>`);
    s.push('</svg>');
    return s.join('');
  }

  function legendHtml(d) {
    return `<div class="sc-legend"><span><i style="background:${OLD}"></i>이어지는 계약</span><span><i style="background:${NEW}"></i>${d.season}년에 시작하는 계약</span>`
      + `<span><i class="ln" style="border-color:${CAP}"></i>${d.season} 상한액</span></div>`;
  }

  function teamTable(d) {
    const cols = [['k_count', '계약 수'], ['k_old', '이어지는 계약'], ['k_new', '새 계약'], ['k_total', '한 해 평균 합계'], ['k_option', '옵션(따로)']];
    let h = '<div class="table-container ts-wrap"><table class="table ts-table sc-table"><thead><tr><th class="ts-rank">#</th><th class="ts-team">팀</th>'
      + cols.map(([k, t]) => `<th>${term(k, t)}</th>`).join('') + '</tr></thead><tbody>';
    d.teams.forEach(function (t, i) {
      h += `<tr><td class="ts-rank">${i + 1}</td><td class="ts-team"><a href="#" data-team="${esc(t.team)}">${esc(t.team)}</a></td><td>${t.count}건</td>`
        + `<td>${sumText(t.carried)}</td><td>${sumText(t.started)}</td><td><strong>${sumText(t.total)}</strong></td><td>${sumText(t.option_total)}</td></tr>`;
    });
    return h + '</tbody></table></div>';
  }

  /** 계약 표입니다. 나눈 방법이 다른 계약에는 이름 옆에 표시를 답니다. */
  function contractsTable(rows, team) {
    const money = v => (v === null ? '<span class="text-muted">미공개</span>' : eok(v));
    const tag = t => ` <span class="sc-tag">${t}</span>`;
    let h = '<div class="table-container ts-wrap"><table class="table ts-table sc-contracts cc-contracts"><thead><tr><th class="sc-left">선수</th><th>한 해 평균</th><th class="sc-left">유형</th><th class="sc-left">기간</th>'
      + '<th>총액</th><th>계약금</th><th>연봉 총액</th><th>옵션 최대</th><th class="sc-left">출처</th></tr></thead><tbody>';
    rows.forEach(function (c) {
      const tags = (c.signed_team !== team ? tag(`${esc(c.signed_team)}에서 계약`) : '')
        + (c.salary_years ? tag(`연봉 ${c.salary_years}년으로 나눔`) : '') + (c.with_option ? tag('옵션 포함') : '');
      const salary = c.salary === null && c.guaranteed !== null ? `<span class="text-muted">보장액 ${eok(c.guaranteed)}</span>` : money(c.salary);
      const src = c.source ? `<a href="${esc(c.source.url)}" target="_blank" rel="noopener">${esc(c.source.date || '기사')}</a>` : '-';
      h += `<tr><td class="sc-left sc-name">${esc(c.name)}${tags}</td><td><strong>${money(c.average)}</strong></td><td class="sc-left">${esc(c.type)}</td>`
        + `<td class="sc-left">${c.first}~${c.last} (${c.years}년)</td><td>${money(c.total)}</td><td>${money(c.bonus)}</td><td>${salary}</td><td>${c.option_max === 0 ? '없음' : money(c.option_max)}</td><td class="sc-left">${src}</td></tr>`;
    });
    return h + '</tbody></table></div>';
  }

  /** 펼친 구단 카드입니다. */
  function openCard(d, team) {
    const t = d.teams.find(x => x.team === team);
    if (!t) return '';
    let h = '<div class="sc-kpis cc-kpis">' + C.kpi('한 해 평균 합계', sumText(t.total), `계약 ${t.count}건`) + C.kpi('이어지는 계약', sumText(t.carried), `${d.season}년 전에 시작`)
      + C.kpi('새 계약', sumText(t.started), `${d.season}년에 시작`) + C.kpi('옵션(따로)', sumText(t.option_total), '합계에 넣지 않음') + '</div>';
    h += `<h4 class="sc-sub">${d.season} 시즌에 걸린 FA·다년 계약</h4>`;
    h += t.contracts.length ? contractsTable(t.contracts, team) : `<p class="text-muted" style="margin:0">${d.season}년에 걸린 계약 자료가 없습니다.</p>`;
    const notes = [];
    if (t.open_fa.length) notes.push(`아직 계약하지 않은 FA: ${t.open_fa.map(esc).join(', ')}. ${d.season - 1}년에 이 구단에서 뛴 선수이고, 이 구단에 남는다는 뜻은 아닙니다. 금액은 합계에 넣지 않았습니다.`);
    const spans = [...new Set(t.contracts.map(c => c.salary_years).filter(Boolean))].sort((a, b) => a - b);
    if (spans.length) notes.push(`${spans.map(n => `'연봉 ${n}년으로 나눔'`).join(', ')}은 연봉 총액에 옵션 연도의 연봉까지 들어 있어 그 기간으로 나눴다는 뜻입니다.`);
    if (t.contracts.some(c => c.with_option)) notes.push('\'옵션 포함\'은 옵션이 얼마인지 공개되지 않아 총액을 그대로 나눈 계약입니다. 실제 보장 금액은 이보다 적습니다.');
    if (notes.length) h += C.noteList(notes);
    return C.card(`${esc(t.team)} ${d.season} 계약`, h, '', 'sc-open-card', '<a href="#" class="tabbtn sc-close" data-open="">닫기</a>');
  }

  function methodHtml(d) {
    return C.noteList([
      '한 해 평균은 계약금을 보장 기간으로, 연봉 총액을 옵션 연도까지 넣은 기간으로 나눠 더한 값입니다.',
      '옵션은 합계에 넣지 않고 따로 적습니다. 옵션이 얼마인지 공개되지 않은 계약만 총액을 그대로 나눕니다.',
      '\'연봉 효율\' 탭은 연봉 총액도 보장 기간으로 나누므로, 옵션 연도가 있는 선수는 두 탭의 금액이 다릅니다.',
      `KBO는 ${d.season}년에 실제로 받는 연봉에 계약금의 한 해 몫과 받은 옵션을 더하고, 상위 40명만 셉니다. 해마다 받는 연봉은 대개 공개되지 않아 여기서는 평균을 씁니다.`,
    ].concat(d.floor ? [`${d.season}년 하한액은 ${eok(d.floor)}${d.floor_estimated ? '(계산값)' : ''}입니다. 계약만 더한 이 합계로는 하한을 넘는지 알 수 없어 그림에 넣지 않았습니다.`] : []));
  }

  function html(d, open) {
    return C.card(label(d), legendHtml(d) + chartSvg(d, open) + narrowSvg(d, open),
      '여러 해 계약이 없는 선수는 빠져 있고, KBO는 그해 실제 연봉으로 세므로 KBO가 발표할 금액과 다릅니다. 막대나 아래 표의 구단 이름을 누르면 계약이 나옵니다.')
      + (open ? openCard(d, open) : '')
      + C.card('구단별 합계', teamTable(d), '점선 밑줄 칸에 마우스를 올리면 뜻이 나옵니다.')
      + C.card('계산 방법', methodHtml(d));
  }

  const CAVEAT = '계약은 기사와 구단 발표를 사람이 확인해 옮긴 값입니다. 자동으로 모으지 않습니다.';

  /** GET /stats/cap_contracts 를 받습니다. { ok, data } 또는 { ok:false, error }. */
  async function load(base, fetchImpl) {
    const f = fetchImpl || root.fetch.bind(root);
    try {
      const res = await f(`${base}/stats/cap_contracts`);
      if (!res.ok) return { ok: false, error: `HTTP ${res.status}` };
      const data = await res.json();
      if (!data || !data.season || !Array.isArray(data.teams)) return { ok: false, error: '응답 모양이 다릅니다' };
      return { ok: true, data: data };
    } catch (e) {
      return { ok: false, error: String((e && e.message) || e) };
    }
  }

  const api = { load, html, chartSvg, narrowSvg, openCard, CAVEAT };
  TS.capContracts = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
