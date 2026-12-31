/*
 * 팀 통계 '샐러리캡' 탭입니다(2026-12-21). 자료 받기와 HTML 문자열 만들기만 합니다.
 * 상태·이벤트는 page.js 가 맡습니다. table.js, logo.js 가 먼저 로드되어야 합니다.
 *
 * 자료는 GET /stats/salary_cap 한 번입니다. 금액은 모두 만원입니다.
 *   seasons: 연도별 상한·하한(KBO 보도자료를 손으로 넣은 표)
 *   teams:   연도별 구단 상위 40명 합계(같은 보도자료)
 *   estimate: players 표 연봉으로 다시 센 합계와 명단(공식 기록이 있는 가장 최근 시즌만)
 */
(function (root) {
  'use strict';
  const TS = root.TeamStats = root.TeamStats || {};
  const esc = s => TS.table.esc(s);

  /** 만원 → '123억 6,846만'. signed 면 양수에 + 를 붙입니다. */
  function eok(v, signed) {
    if (v === null || v === undefined || Number.isNaN(v)) return '-';
    const sign = v < 0 ? '-' : (signed && v > 0 ? '+' : '');
    const a = Math.abs(Math.round(v));
    const e = Math.floor(a / 10000), m = a % 10000;
    if (e && m) return `${sign}${e}억 ${m.toLocaleString('ko-KR')}만`;
    if (e) return `${sign}${e}억`;
    return `${sign}${m.toLocaleString('ko-KR')}만`;
  }
  /** 만원 → '123.7억' (그림 글씨용). */
  function eok1(v) { return `${(v / 10000).toFixed(1)}억`; }

  /** 구단 합계가 있는 시즌입니다(최근 시즌부터). */
  function seasonsWithTotals(data) {
    return [...new Set((data.teams || []).map(t => t.season))].sort((a, b) => b - a);
  }

  /** 합계가 발표된 가장 최근 시즌의 다음 해입니다. 그해 상한액이 없으면 null 입니다. */
  function nextSeason(data) {
    const last = seasonsWithTotals(data || {})[0];
    return last && (data.seasons || []).some(s => s.season === last + 1) ? last + 1 : null;
  }

  /**
   * 옵션을 모두 받았을 때의 추정 합계입니다(2026-12-23). 옵션 최대 연평균(player.option)을 더한 금액으로 상위 선수를 다시
   * 고릅니다. 고른 예외 선수(exId)는 옵션까지 50%만 셉니다. 옵션이 있는 계약이 없으면 null 입니다.
   */
  function optionMax(e, exId) {
    const rows = (e.players || []).filter(p => p.status === 'in' || p.status === 'out')
      .map(p => ({ id: p.player_id, v: (p.pay || 0) + (p.option || 0), option: p.option || 0 }));
    if (!rows.some(r => r.option > 0)) return null;
    return rows.sort((a, b) => b.v - a.v).slice(0, e.counted).reduce((a, r) => a + r.v - (r.id === exId ? Math.round(r.v / 2) : 0), 0);
  }

  /** 한 시즌을 그릴 자료입니다(순수 함수). */
  /**
   * 화면 자료입니다. ex = { 구단: 선수 ID } 는 보는 사람이 고른 예외 선수(구단마다 1명)이고, 고른 선수가 그 구단
   * 상위 40명 안에 있으면 bstats 추정에서 그 선수 보수(연봉 + 계약금 몫)의 50%를 뺍니다(KBO 예외 선수 규정, 2026~).
   */
  function model(data, season, ex) {
    const bySeason = {};
    (data.seasons || []).forEach(s => { bySeason[s.season] = s; });
    const cap = bySeason[season] || null;
    const next = bySeason[season + 1] || null;
    const est = data.estimate && data.estimate.season === season ? data.estimate : null;
    const estBy = {};
    if (est) est.teams.forEach(t => { estBy[t.team] = t; });
    const teams = (data.teams || []).filter(t => t.season === season)
      .sort((a, b) => b.total - a.total)
      .map(function (t, i) {
        const e = estBy[t.team] || null;
        const pick = e && ex && ex[t.team] ? (e.players || []).find(p => p.player_id === String(ex[t.team]) && p.status === 'in') : null;
        const exp = pick ? { player_id: pick.player_id, name: pick.name, cut: Math.round(pick.pay / 2) } : null;
        const est = e ? e.total - (exp ? exp.cut : 0) : null;
        return {
          rank: i + 1, team: t.team, total: t.total, source: t.source,
          room: cap ? cap.cap - t.total : null,
          roomNext: next ? next.cap - t.total : null,
          floorNext: next && next.floor ? t.total - next.floor : null,
          est: est,
          estRaw: e ? e.total : null,
          estMax: e ? optionMax(e, exp ? exp.player_id : null) : null,
          ex: exp,
          gap: e ? t.total - est : null,
          pct: e && t.total ? est / t.total * 100 : null,
          counted: e ? e.counted : null, eligible: e ? e.eligible : null,
          foreign: e ? e.foreign : null, rookie: e ? e.rookie : null,
          players: e ? e.players : null,
          bonusTotal: e ? (e.bonus_total || 0) : null,
          contracts: e ? (e.contracts || []) : null,
        };
      });
    const avg = teams.length ? Math.round(teams.reduce((a, t) => a + t.total, 0) / teams.length) : null;
    const history = {};
    (data.teams || []).forEach(function (t) {
      const c = bySeason[t.season];
      (history[t.team] = history[t.team] || []).push({ season: t.season, total: t.total, cap: c ? c.cap : null, room: c ? c.cap - t.total : null });
    });
    Object.values(history).forEach(h => h.sort((a, b) => b.season - a.season));
    return { season, cap, next, est, teams, avg, history, seasons: (data.seasons || []).slice() };
  }

  // 점선 밑줄 칸에 마우스를 올리면 뜨는 설명입니다(page.js bindTips 가 data-tip 으로 찾습니다).
  const TIPS = {
    total: { label: 'KBO 발표 합계', desc: 'KBO가 발표한 구단별 연봉 상위 40명 합계입니다. 외국인과 그해 신인을 빼고 연봉, 옵션 실지급액, FA 계약금 연평균을 더합니다. 2026년부터 한 구단에서 7시즌 이상 등록한 예외 선수 1명은 보수의 50%만 넣습니다.' },
    room: { label: '상한까지 여유', desc: '그 시즌 상한액에서 발표 합계를 뺀 값입니다. 음수면 상한을 넘은 것입니다.' },
    roomNext: { label: '다음 시즌 상한까지', desc: '다음 시즌 상한액에서 이번 시즌 발표 합계를 뺀 값입니다. 다음 시즌 계약은 반영하지 않습니다.' },
    floorNext: { label: '다음 시즌 하한 대비', desc: '이번 시즌 발표 합계에서 다음 시즌 하한액을 뺀 값입니다. 음수면 지금 합계로는 하한에 못 미칩니다.' },
    est: { label: 'bstats 추정', desc: 'bstats 선수 표의 연봉 칸에 FA·다년 계약금 연평균(계약금 ÷ 보장 기간, 기사·구단 발표로 공개된 계약만)을 더해 다시 계산한 상위 40명 합계입니다. 외국인과 그해 신인은 KBO 발표처럼 뺍니다. 구단 카드에서 예외 선수를 고르면 그 선수 보수의 50%를 뺍니다(구단이 지정한 선수는 공개되지 않아 기본은 빼지 않음).' },
    gap: { label: '차이', desc: '발표 합계에서 bstats 추정을 뺀 값입니다. 옵션 실지급액, 계약금이 공개되지 않은 계약, 예외 선수 50% 조정, 연봉 칸이 빈 선수, 시즌 중 이동이 여기에 들어갑니다. 음수면 추정이 발표보다 큽니다.' },
    pct: { label: '추정 비율', desc: 'bstats 추정이 발표 합계의 몇 %인지입니다.' },
    counted: { label: '계산 선수', desc: '추정에 넣은 선수 수입니다. 연봉이 있는 국내 선수 가운데 \'연봉 + 계약금 몫\'이 많은 순 40명까지입니다.' },
    foreign: { label: '외국인', desc: '연봉이 달러로 적힌 선수입니다. 산정에서 뺍니다.' },
    rookie: { label: '신인', desc: '그 시즌 입단 신인입니다. 산정에서 뺍니다.' },
  };
  function term(key, text) { return `<span class="ts-term" data-tip="${key}">${esc(text)}</span>`; }

  function card(title, body, note, extra, head) {
    return `<div class="card ts-card mt-3${extra ? ' ' + extra : ''}"><div class="card-header"><h3 class="card-title">${title}</h3>${head || ''}</div>`
      + `<div class="card-body">${body}${note ? `<p class="sc-note">${note}</p>` : ''}</div></div>`;
  }
  // 색은 상한을 넘었을 때(빨강)만 씁니다. 여유가 많은 것이 좋은 일은 아니기 때문입니다(evan 26-12-31).
  const exceed = v => (v !== null && v < 0 ? 'sc-exceed' : '');
  const moneyCls = v => (exceed(v) ? ' class="sc-exceed"' : '');
  /** 계약 유형입니다. 자료의 '다년'은 FA 가 아닌 여러 해 계약입니다. */
  const typeText = t => (t === '다년' ? '비FA 다년 계약' : esc(t));

  /**
   * 좁은 화면의 막대입니다. 구단 이름과 금액을 막대 위에 적습니다. '2027 계약'(capcontracts.js)도 같이 씁니다.
   * o = { label, max, open, lines: [{ v, col, dash }], rows: [{ team, text, bars: [{ a, b, col, more }] }] }, more 는 점선 상자입니다.
   */
  function phoneBars(o) {
    const pct = v => `${(v / o.max * 100).toFixed(2)}%`;
    const bar = b => (b.b > b.a ? `<i${b.more ? ' class="sc-more"' : ''} style="left:${pct(b.a)};width:${pct(b.b - b.a)}${b.more ? '' : `;background:${b.col}`}"></i>` : '');
    const line = l => `<i class="sc-line${l.dash ? ' sc-dash' : ''}" style="left:${pct(l.v)};border-color:${l.col}"></i>`;
    return `<div class="cc-narrow" role="group" aria-label="${o.label}">` + o.rows.map(r => `<button type="button" class="sc-bar${o.open === r.team ? ' sc-row-on' : ''}" data-open="${esc(r.team)}" aria-expanded="${o.open === r.team}">`
      + `<b>${TS.logo(r.team)}${esc(r.team)}</b><span>${r.text}</span><span class="sc-track">${r.bars.map(bar).join('')}${o.lines.map(line).join('')}</span></button>`).join('') + '</div>';
  }

  /** 상한·하한 선입니다. 첫 번째가 그 시즌 상한입니다. */
  function limits(m) {
    const lines = [];
    if (m.cap) lines.push({ v: m.cap.cap, lab: `${m.season} 상한 ${eok1(m.cap.cap)}`, dash: '', col: 'var(--over)' });
    if (m.next) lines.push({ v: m.next.cap, lab: `${m.season + 1} 상한 ${eok1(m.next.cap)}`, dash: '5 4', col: '#64748b' });
    if (m.next && m.next.floor) lines.push({ v: m.next.floor, lab: `${m.season + 1} 하한 ${eok1(m.next.floor)}`, dash: '5 4', col: '#64748b' });
    return lines;
  }
  const roomText = v => `${v >= 0 ? '여유' : '초과'} ${eok1(Math.abs(v))}`;

  /** 좁은 화면의 그림입니다. 넓은 그림과 같은 값(발표 합계, 추정, 상한·하한)을 모두 그립니다. */
  function narrowBars(m, open) {
    const lines = limits(m);
    return phoneBars({
      label: `${m.season} 구단별 연봉 상위 40명 합계`, open, lines, max: Math.max(...m.teams.flatMap(t => [t.total, t.est || 0]), ...lines.map(l => l.v)) * 1.02,
      rows: m.teams.map(t => ({
        team: t.team,
        text: `${eok1(t.total)}${t.room === null ? '' : ` · <span${moneyCls(t.room)}>${roomText(t.room)}</span>`}`,
        bars: t.est === null ? [{ a: 0, b: t.total, col: '#3b82f6' }]
          : [{ a: 0, b: t.total, col: '#bfdbfe' }, { a: 0, b: Math.min(t.est, t.total), col: '#3b82f6' }, { a: t.total, b: t.est, more: true }],
      })),
    });
  }

  /** 구단별 막대 그림(SVG)입니다. 추정이 있으면 진한 막대로 겹칩니다. open = 명단을 펼친 구단(그 줄을 칠함). */
  function chartSvg(m, open) {
    const W = 1286, LEFT = 64, RIGHT = 200, TOP = 36, RH = 32;
    const lines = limits(m);
    const top = Math.max(...m.teams.map(t => t.total), ...lines.map(l => l.v));
    const XMAX = Math.ceil(top / 200000) * 200000;
    const pw = W - LEFT - RIGHT, H = TOP + RH * m.teams.length + 36;
    const X = v => LEFT + v / XMAX * pw;
    const s = [`<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="${m.season} 구단별 연봉 상위 40명 합계" class="sc-chart cc-wide">`];
    for (let g = 0; g <= XMAX; g += 200000) {
      s.push(`<line x1="${X(g).toFixed(1)}" y1="${TOP - 6}" x2="${X(g).toFixed(1)}" y2="${H - 30}" stroke="var(--plot-grid)"/>`);
      s.push(`<text x="${X(g).toFixed(1)}" y="${H - 12}" font-size="12" text-anchor="middle" fill="var(--plot-label)">${g / 10000}억</text>`);
    }
    m.teams.forEach(function (t, i) {
      const y = TOP + i * RH;
      // 막대를 누르면 아래에 그 구단 선수별 연봉을 펼칩니다(data-open, 구단 화면으로 넘어가지 않음).
      s.push(`<g class="sc-row${open === t.team ? ' sc-row-on' : ''}" data-open="${esc(t.team)}"><rect x="0" y="${y}" width="${W}" height="${RH}" fill="transparent"/>`);
      s.push(`<text x="${LEFT - 10}" y="${y + 20}" font-size="13" font-weight="600" text-anchor="end" fill="var(--text-primary)">${esc(t.team)}</text>`);
      s.push(`<rect x="${LEFT}" y="${y + 6}" width="${(X(t.total) - LEFT).toFixed(1)}" height="20" rx="3" fill="${t.est === null ? '#3b82f6' : '#bfdbfe'}"/>`);
      if (t.est !== null) {
        // 진한 막대는 발표 합계까지만 칠합니다. 추정이 발표보다 크면 넘친 부분을 점선 테두리 상자로 그립니다.
        s.push(`<rect x="${LEFT}" y="${y + 6}" width="${(X(Math.min(t.est, t.total)) - LEFT).toFixed(1)}" height="20" rx="3" fill="#3b82f6"/>`);
        if (t.est > t.total) {
          s.push(`<rect class="sc-over" x="${X(t.total).toFixed(1)}" y="${y + 7}" width="${(X(t.est) - X(t.total)).toFixed(1)}" height="18" rx="3" fill="none" stroke="#3b82f6" stroke-width="1.5" stroke-dasharray="4 3"/>`);
        }
      }
      const roomTxt = t.room === null ? '' : `<tspan${t.room < 0 ? ' fill="var(--over)"' : ''} font-weight="600" dx="8">${roomText(t.room)}</tspan>`;
      s.push(`<text x="${(LEFT + pw + 14).toFixed(1)}" y="${y + 20}" font-size="13" fill="var(--text-secondary)">${eok1(t.total)}${roomTxt}</text></g>`);
    });
    lines.forEach(function (l, i) {
      s.push(`<line x1="${X(l.v).toFixed(1)}" y1="${TOP - 10}" x2="${X(l.v).toFixed(1)}" y2="${H - 30}" stroke="${l.col}" stroke-width="1.6"${l.dash ? ` stroke-dasharray="${l.dash}"` : ''}/>`);
      const right = i === 0;
      s.push(`<text x="${(X(l.v) + (right ? -4 : 4)).toFixed(1)}" y="${TOP - 16}" font-size="12" text-anchor="${right ? 'end' : 'start'}" fill="${l.col}" font-weight="600">${l.lab}</text>`);
    });
    s.push('</svg>');
    return s.join('');
  }

  function legendHtml(m) {
    const items = [];
    if (m.est) {
      items.push('<span><i style="background:#3b82f6"></i>bstats 추정(연봉 + 계약금 연평균)</span>');
      items.push('<span><i style="background:#bfdbfe"></i>발표 합계가 추정보다 큰 부분(옵션·미공개 계약금 등)</span>');
      if (m.teams.some(t => t.est !== null && t.est > t.total)) {
        items.push('<span><i style="border:1.5px dashed #3b82f6;background:transparent"></i>추정이 발표보다 큰 부분(예외 선수 50% 등)</span>');
      }
    } else items.push('<span><i style="background:#3b82f6"></i>KBO 발표 합계</span>');
    // 좁은 화면에는 선 위에 금액을 적을 자리가 없어 여기에 적습니다.
    const won = v => `<span class="cc-narrow"> ${eok1(v)}</span>`;
    if (m.cap) items.push(`<span><i class="ln" style="border-color:var(--over)"></i>${m.season} 상한${won(m.cap.cap)}</span>`);
    if (m.next) items.push(`<span><i class="ln" style="border-color:#64748b;border-top-style:dashed"></i>${m.season + 1} ${m.next.floor ? `하한${won(m.next.floor)}·` : ''}상한${won(m.next.cap)}</span>`);
    return `<div class="sc-legend">${items.join('')}</div>`;
  }

  function teamTable(m) {
    const n = m.season + 1;
    const cols = [['total', 'KBO 발표 합계'], ['room', '상한까지 여유']];
    if (m.next) cols.push(['roomNext', `${n} 상한까지`]);
    if (m.next && m.next.floor) cols.push(['floorNext', `${n} 하한 대비`]);
    if (m.est) cols.push(['est', 'bstats 추정'], ['gap', '차이'], ['pct', '추정 비율'], ['counted', '계산 선수'], ['foreign', '외국인'], ['rookie', '신인']);
    const cell = function (t, k) {
      const v = t[k];
      if (v === null || v === undefined) return '<td>-</td>';
      if (k === 'room' || k === 'roomNext') return `<td${moneyCls(v)}>${eok(v)}</td>`;
      if (k === 'pct') return `<td>${v.toFixed(1)}%</td>`;
      if (k === 'counted' || k === 'foreign' || k === 'rookie') return `<td>${v}</td>`;
      return `<td>${eok(v)}</td>`;
    };
    let h = '<div class="table-container ts-wrap"><table class="table ts-table sc-table"><thead><tr><th class="ts-rank">#</th><th class="ts-team">팀</th>';
    cols.forEach(([k, lab]) => { h += `<th>${term(k, lab)}</th>`; });
    h += '</tr></thead><tbody>';
    m.teams.forEach(function (t) {
      h += `<tr><td class="ts-rank">${t.rank}</td><td class="ts-team"><a href="#" data-team="${esc(t.team)}">${TS.logo(t.team)}${esc(t.team)}</a></td>`;
      cols.forEach(([k]) => { h += cell(t, k); });
      h += '</tr>';
    });
    if (m.avg !== null) {
      const a = { total: m.avg, room: m.cap ? m.cap.cap - m.avg : null, roomNext: m.next ? m.next.cap - m.avg : null, floorNext: m.next && m.next.floor ? m.avg - m.next.floor : null };
      h += '<tr class="ts-league"><td class="ts-rank"></td><td class="ts-team">평균</td>';
      cols.forEach(([k]) => { h += k in a ? cell(a, k) : '<td></td>'; });
      h += '</tr>';
    }
    return h + '</tbody></table></div>';
  }

  function srcLink(src) {
    return src ? `<a href="${esc(src.url)}" target="_blank" rel="noopener">${esc(src.title)}</a> (${esc(src.date)})` : '';
  }

  function rulesHtml(m) {
    let h = '<div class="table-container"><table class="table ts-table sc-rules"><thead><tr><th class="sc-left">시즌</th><th>상한액</th><th>하한액</th><th class="sc-left">비고</th><th class="sc-left">출처</th></tr></thead><tbody>';
    m.seasons.forEach(function (s) {
      const fl = s.floor ? `${eok(s.floor)}${s.floor_estimated ? ' <span class="sc-tag">계산값</span>' : ''}` : '없음';
      h += `<tr${s.season === m.season ? ' class="ts-hl"' : ''}><td class="sc-left"><strong>${s.season}</strong></td><td>${eok(s.cap)}</td><td>${fl}</td>`
        + `<td class="sc-left">${esc(s.note)}</td><td class="sc-left">${s.source ? `<a href="${esc(s.source.url)}" target="_blank" rel="noopener">${esc(s.source.date)}</a>` : '-'}</td></tr>`;
    });
    return h + '</tbody></table></div>';
  }

  const PENALTY = '상한을 넘으면 1회는 초과분의 50%를 제재금(야구발전기금)으로 냅니다. 2회 연속이면 초과분의 100%를 내고 다음 해 1라운드 지명권이 9단계 내려갑니다. 3회 연속이면 150%를 내고 같은 지명권 제재를 받습니다. 하한은 2027년부터 적용합니다.';

  /** 구단 전체 화면입니다. */
  function allHtml(m, open) {
    const src = m.teams.length ? m.teams[0].source : null;
    let h = card(`${m.season} 구단별 연봉 상위 40명 합계`, legendHtml(m) + chartSvg(m, open) + narrowBars(m, open),
      (m.est ? '막대 전체 길이는 KBO 발표 합계이고, 진한 부분은 bstats가 연봉 칸과 공개된 계약금 연평균으로 다시 계산한 값입니다. 추정이 발표보다 크면 넘친 만큼 점선 상자로 그립니다. ' : '')
      + '오른쪽 숫자는 발표 합계와 그 시즌 상한액까지 남은 금액입니다. 막대나 아래 표의 구단 이름을 누르면 그 구단 카드가 바로 아래에 펼쳐집니다.');
    if (open) h += openCard(m, open);
    h += card('구단별 합계와 여유', teamTable(m),
      `점선 밑줄 칸에 마우스를 올리면 뜻이 나옵니다. 출처: ${srcLink(src)}`
      + (m.est ? '' : `<br>${m.season} 시즌은 선수별 연봉 자료가 없어 bstats 추정과 명단은 비워 둡니다.`));
    h += card('연도별 상한액과 하한액', rulesHtml(m), esc(PENALTY));
    return h;
  }

  function kpi(lab, val, sub, cls) {
    return `<div class="sc-kpi"><span>${lab}</span><b${cls ? ` class="${cls}"` : ''}>${val}</b><span>${sub || ''}</span></div>`;
  }

  const STATUS = { in: '산정', out: '40위 밖', rookie: '신인 제외', foreign: '외국인 제외' };

  /**
   * 선수별 연봉 표입니다. 계약금 몫은 FA·다년 계약금 연평균이고, 누적은 연봉 + 계약금 몫의 합입니다.
   * 산정 선수마다 '예외' 단추(data-ex="구단:선수")를 둡니다. 7시즌↑ 는 지금 구단 1군 기록이 7시즌 이상(2008~)입니다.
   */
  function playersTable(t) {
    let sum = 0;
    const exId = t.ex ? t.ex.player_id : '';
    let h = '<div class="table-container ts-wrap"><table class="table ts-table sc-players"><thead><tr><th class="ts-rank">#</th><th class="ts-team">선수</th><th class="sc-left">포지션</th><th>연봉</th><th>계약금 몫</th><th>누적</th><th class="sc-left">구분</th><th class="sc-left">예외 선수</th></tr></thead><tbody>';
    t.players.forEach(function (p) {
      const counted = p.status === 'in';
      const bonus = p.bonus || 0;
      const on = counted && p.player_id === exId;
      if (counted) sum += ((p.salary || 0) + bonus) - (on ? Math.round(((p.salary || 0) + bonus) / 2) : 0);
      const pay = p.status === 'foreign' ? `${p.salary_usd.toLocaleString('en-US')}달러` : eok(p.salary);
      const long = counted && p.tenure !== null && p.tenure !== undefined && p.tenure >= 7 ? ' <span class="sc-tag" title="지금 구단 1군 기록 7시즌 이상(2008년 이후 기준)">7시즌↑</span>' : '';
      const btn = counted ? `<button type="button" class="tabbtn sc-ex${on ? ' active' : ''}" data-ex="${esc(t.team)}:${esc(p.player_id)}">${on ? '지정됨' : '지정'}</button>` : '';
      h += `<tr class="sc-${p.status}${on ? ' sc-ex-on' : ''}"><td class="ts-rank">${p.rank || ''}</td><td class="ts-team">${esc(p.name)}${long}</td><td class="sc-left">${esc(p.position) || '-'}</td>`
        + `<td>${pay}</td><td>${bonus ? eok(bonus) : ''}</td><td>${counted ? eok(sum) : ''}</td><td class="sc-left">${STATUS[p.status] || ''}${on ? ' · 50%' : ''}</td><td class="sc-left">${btn}</td></tr>`;
    });
    return h + '</tbody></table></div>';
  }

  /** 계약 현황 표입니다(그 시즌에 걸린 FA·다년 계약, 계약금이 공개되지 않은 것도 보입니다). */
  function contractsTable(rows) {
    const money = v => (v === null || v === undefined ? '<span class="text-muted">미공개</span>' : eok(v));
    let h = '<div class="table-container ts-wrap"><table class="table ts-table sc-contracts"><thead><tr><th class="sc-left">선수</th><th class="sc-left">유형</th><th class="sc-left">기간</th><th>총액</th><th>계약금</th><th>옵션 최대</th><th class="sc-left">출처</th></tr></thead><tbody>';
    rows.forEach(function (c) {
      const bonus = c.bonus === null ? money(null) : `${eok(c.bonus)}${c.bonus_year ? ` (연 ${eok(c.bonus_year)})` : ''}`;
      const option = c.option_max === 0 ? '없음' : c.option_max === null || !c.option_year ? money(c.option_max)
        : `${eok(c.option_max)} (${c.option_years !== c.years ? `${c.option_years}년, ` : ''}연 ${eok(c.option_year)})`;
      const moved = c.signed_team && c.signed_team !== c.team ? ` <span class="sc-tag">${esc(c.signed_team)}에서 계약</span>` : '';
      const src = c.source ? `<a href="${esc(c.source.url)}" target="_blank" rel="noopener">${esc(c.source.date || '기사')}</a>` : '-';
      h += `<tr><td class="sc-left sc-name">${esc(c.name)}${moved}</td><td class="sc-left">${typeText(c.type)}</td><td class="sc-left">${c.first}~${c.last} (${c.years}년)</td>`
        + `<td>${money(c.total)}</td><td>${bonus}</td><td>${option}</td><td class="sc-left">${src}</td></tr>`;
    });
    return h + '</tbody></table></div>';
  }

  function historyTable(rows) {
    let h = '<div class="table-container"><table class="table ts-table sc-hist"><thead><tr><th class="sc-left">시즌</th><th>KBO 발표 합계</th><th>상한액</th><th>상한까지 여유</th></tr></thead><tbody>';
    rows.forEach(function (r) {
      h += `<tr><td class="sc-left"><strong>${r.season}</strong></td><td>${eok(r.total)}</td><td>${eok(r.cap)}</td><td${moneyCls(r.room)}>${eok(r.room)}</td></tr>`;
    });
    return h + '</tbody></table></div>';
  }

  /** 글머리표 목록입니다(evan 26-12-22: 명단 아래 글은 문장마다 한 줄). */
  function noteList(items) {
    return `<ul class="sc-note sc-note-list">${items.map(x => `<li>${x}</li>`).join('')}</ul>`;
  }

  /** 명단 아래 글입니다. */
  function playersNote(m, t) {
    return noteList([
      `연봉 칸이 있는 국내 선수 ${t.eligible}명 가운데 '연봉 + 계약금 몫'이 많은 순 ${t.counted}명을 더했습니다(계약금 몫 합 ${eok(t.bonusTotal || 0)}).`,
      `외국인 ${t.foreign}명과 ${m.season}년 신인 ${t.rookie}명은 뺐습니다.`,
      `발표 합계와의 차이 ${eok(t.gap)}에는 옵션 실지급액, 계약금이 공개되지 않은 계약, 예외 선수 50% 조정이 섞여 있어 공개 자료만으로는 나눌 수 없습니다.`,
    ]);
  }

  /** 계약 현황 표 아래 글입니다. */
  function contractsNote(t) {
    const unknown = t.contracts.filter(c => c.option_max === null || c.option_max === undefined).length;
    const items = [
      '기사·구단 발표를 사람이 확인해 옮긴 값입니다.',
      '계약금 몫은 계약금 ÷ 보장 기간입니다. 계약금이 공개되지 않은 계약은 추정에 더하지 않았습니다.',
    ];
    if (t.estMax !== null) {
      items.push('옵션은 공개된 최대 금액을 계약 기간으로 똑같이 나눈 값입니다. 해마다 실제로 얼마를 받았는지는 공개되지 않습니다.');
      items.push(`\'옵션을 모두 받으면\'은 이 값을 더해 상위 ${t.counted}명을 다시 고른 합계입니다.${unknown ? ` 옵션이 공개되지 않은 계약 ${unknown}건은 넣지 못했습니다.` : ''}`);
    }
    return noteList(items);
  }

  /** 예외 선수 안내입니다. */
  const EXEMPT_NOTE = noteList([
    '예외 선수: 2026년부터 각 구단은 한 구단에서 7시즌 이상 등록한 선수 1명을 지정합니다. KBO는 그 선수 보수(연봉·계약금·옵션)의 50%를 합계에서 뺍니다.',
    '구단이 누구를 지정했는지는 공개되지 않아 bstats는 기본으로 빼지 않습니다.',
    '\'지정\'을 눌러 골라 보면 추정이 다시 계산됩니다(같은 단추를 다시 누르면 취소).',
    '7시즌↑ 표시는 2008년 이후 1군 기록만 센 참고값입니다.',
  ]);

  /**
   * 펼친 구단 카드입니다(막대·구단 이름·팀 고르기·주소 ?team=). 지표 4개, 선수별 연봉, 연도별 합계를 담습니다.
   * 따로 된 구단 화면은 두지 않습니다(evan 26-12-21: 구단 주소도 같은 페이지). 그 시즌에 없는 구단이면 빈 글자.
   */
  function openCard(m, team) {
    const t = m.teams.find(x => x.team === team);
    if (!t) return '';
    const n = m.season + 1;
    let k = kpi('KBO 발표 합계', eok(t.total), `${m.season} 상위 40명 · ${t.rank}위`);
    k += kpi('상한까지 여유', eok(t.room), m.cap ? `상한 ${eok(m.cap.cap)}` : '', exceed(t.room));
    if (m.next) k += kpi(`${n} 상한까지`, eok(t.roomNext), `${n} 계약 반영 전`, exceed(t.roomNext));
    if (t.est !== null) k += kpi('bstats 추정', eok(t.est), `발표의 ${t.pct.toFixed(1)}%${t.ex ? ` · 예외 선수 ${esc(t.ex.name)} 50% 뺌` : ''}${t.estMax !== null ? `<br>옵션을 모두 받으면 ${eok(t.estMax)}` : ''}`);
    else if (m.next && m.next.floor) k += kpi(`${n} 하한 대비`, eok(t.floorNext), `하한 ${eok(m.next.floor)}`);
    let body = `<div class="sc-kpis">${k}</div><h4 class="sc-sub">선수별 연봉(연봉 많은 순)</h4>`;
    body += t.players
      ? playersTable(t) + playersNote(m, t) + EXEMPT_NOTE
      : `<p class="text-muted" style="margin:0">${m.season} 시즌은 선수별 연봉 자료가 없어 명단을 보여 주지 않습니다.</p>`;
    if (t.contracts) {
      // 계약 표에는 지금 소속 구단을 알려 주어 '다른 구단에서 맺은 계약'을 표시합니다.
      const rows = t.contracts.map(c => Object.assign({}, c, { team: t.team }));
      body += `<h4 class="sc-sub">계약 현황(${m.season} 시즌에 걸린 FA·다년 계약)</h4>`
        + (rows.length ? contractsTable(rows) : `<p class="text-muted" style="margin:0">이 시즌에 걸린 FA·다년 계약 자료가 없습니다.</p>`)
        + contractsNote(t);
    }
    body += `<h4 class="sc-sub">연도별 합계</h4>${historyTable(m.history[t.team] || [])}<p class="sc-note">출처: ${srcLink(t.source)}</p>`;
    return card(`${esc(t.team)} ${m.season} 샐러리캡`, body, '', 'sc-open-card', '<a href="#" class="tabbtn sc-close" data-open="">닫기</a>');
  }

  const CAVEAT = '발표 합계와 상한액·하한액은 KBO 보도자료의 숫자를 사람이 옮긴 값입니다. 자동으로 수집하지 않습니다. bstats 추정은 선수 표의 연봉 칸(네이버 스포츠 선수 정보)에 기사·구단 발표로 공개된 FA·다년 계약금 연평균을 더해 계산합니다. 계약금이 공개되지 않은 계약과 옵션 실지급액은 넣지 못합니다.';

  /** GET /stats/salary_cap 을 받습니다. { ok, data } 또는 { ok:false, error }. */
  async function load(base, fetchImpl) {
    const f = fetchImpl || root.fetch.bind(root);
    try {
      const res = await f(`${base}/stats/salary_cap`);
      if (!res.ok) return { ok: false, error: `HTTP ${res.status}` };
      const data = await res.json();
      if (!data || !Array.isArray(data.seasons) || !Array.isArray(data.teams)) return { ok: false, error: '응답 모양이 다릅니다' };
      return { ok: true, data: data };
    } catch (e) {
      return { ok: false, error: String((e && e.message) || e) };
    }
  }

  const api = { eok, eok1, seasonsWithTotals, nextSeason, model, optionMax, allHtml, openCard, chartSvg, narrowBars, phoneBars, typeText, TIPS, CAVEAT, load, card, kpi, noteList };
  TS.cap = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
