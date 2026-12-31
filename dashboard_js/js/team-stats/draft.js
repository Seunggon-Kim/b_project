/*
 * 팀 통계 '지명·이적' 탭입니다(2026-12-30). 자료 받기, 지명 성과 카드, 구단별 이력의 지명 명단을 맡고 세 보기를 조립합니다.
 * 이적은 deals.js, 연표는 timeline.js 가 합니다. 상태와 이벤트는 page.js 가 맡습니다. table.js, logo.js 가 먼저 로드되어야 합니다.
 *
 * 자료는 GET /stats/draft 와 /stats/roster_deals 입니다. 한쪽을 못 받으면 그 카드에만 적습니다.
 *   상태: dview(cmp·team·line), team, year(지명 연도), mk(이동 종류), sort·dir, all(연표 모두 보기)
 */
(function (root) {
  'use strict';
  const TS = root.TeamStats = root.TeamStats || {};
  const esc = s => TS.table.esc(s);

  /** 소수 첫째 자리입니다. 0 으로 반올림되면 부호를 뗍니다. */
  function n1(v, signed) {
    const t = Math.abs(v).toFixed(1);
    return `${t === '0.0' ? '' : v < 0 ? '-' : signed ? '+' : ''}${t}`;
  }
  const tone = v => (n1(v) === '0.0' ? '' : v > 0 ? 'sc-pos' : 'sc-neg');
  const sum = (rows, k) => rows.reduce((a, r) => a + r[k], 0);
  const link = (id, name) => (id ? `<a class="player-link" href="player-analytics?id=${encodeURIComponent(id)}">${esc(name)}</a>` : esc(name));
  const teamBtn = t => `<button type="button" class="dm-team" data-team="${esc(t)}">${TS.logo(t)}${esc(t)}</button>`;

  const HELP = {
    draft: ['지명 성과를 계산하는 방법', [
      '통산 WAR은 지명된 선수가 지금까지 1군에서 낸 WAR을 모두 더한 값입니다. 다른 구단으로 옮긴 뒤의 WAR도 들어갑니다. 입단하지 않았거나 1군 기록이 없는 선수는 0으로 셉니다.',
      '지명 구단 WAR은 지명한 구단을 떠날 때까지 낸 WAR입니다. 떠났다가 돌아와서 낸 WAR은 넣지 않습니다. 떠난 뒤에 마이너스를 기록한 선수가 있으면 통산 WAR보다 클 수 있습니다.',
      '넘겨받은 지명권으로 뽑은 선수는 실제로 뽑은 구단에 넣습니다.',
      'WAR에는 수비가 들어 있지 않습니다. 신인을 많이 기용한 구단은 마이너스 WAR이 쌓여 낮게 나올 수 있습니다.',
      '최근에 지명된 선수는 뛴 시즌이 적어 낮게 나옵니다. 지명 순서가 앞선 구단이 유리한 점은 보정하지 않았습니다.',
      '2022년까지는 연고 지역에서 한 명씩 먼저 뽑는 1차 지명이 있었고, 2023년부터는 모두 전면 드래프트로 뽑습니다.',
    ]],
    deals: ['이적 손익을 계산하는 방법', [
      '받은 것의 WAR에서 보낸 것의 WAR을 뺍니다. 선수는 받은 구단에서 떠날 때까지 낸 WAR을 셉니다. 두 구단의 거래라면 한쪽이 얻은 만큼 다른 쪽이 잃습니다.',
      '지명권은 그 지명권으로 뽑은 선수가 받은 구단에서 낸 WAR로 셉니다.',
      'FA와 보상선수는 손익에 넣지 않습니다. FA는 선수가 구단을 고르는 계약이라 내준 구단의 손해로 보지 않습니다.',
      '현금과 양도금은 손익에 넣지 않습니다.',
      '첫 시즌이 아직 끝나지 않은 거래는 손익과 건수에서 뺍니다.',
      'WAR에는 수비가 들어 있지 않습니다.',
    ]],
    fa: ['FA와 보상선수를 세는 방법', [
      '구단을 옮긴 FA 계약만 셉니다. 원래 구단에 남은 계약은 들어 있지 않습니다.',
      '선수가 새 구단에 온 시즌부터 떠날 때까지 낸 WAR을 더합니다.',
      '선수를 내준 구단의 WAR에서는 아무것도 빼지 않습니다.',
      '첫 시즌이 아직 끝나지 않은 계약은 세지 않습니다.',
      'WAR에는 수비가 들어 있지 않습니다.',
    ]],
  };
  const helpHtml = ([title, list]) => ({ html: `<b>${title}</b><ul class="pv-help">${list.map(x => `<li>${x}</li>`).join('')}</ul>` });
  const TIPS = {
    draft: helpHtml(HELP.draft),
    deals: helpHtml(HELP.deals),
    fa: helpHtml(HELP.fa),
    war: { label: '통산 WAR', desc: '지명된 선수가 지금까지 1군에서 낸 WAR의 합입니다. 옮긴 뒤의 WAR도 들어갑니다.' },
    own: { label: '지명 구단 WAR', desc: '지명한 구단을 떠날 때까지 낸 WAR의 합입니다.' },
    five: { label: 'WAR 5 이상', desc: '통산 WAR이 5 이상인 지명자 수입니다.' },
    played: { label: '1군 출전', desc: '지명 뒤 1군 기록이 한 번이라도 있는 선수 수입니다.' },
    net: { label: '손익 합계', desc: '트레이드와 2차 드래프트의 손익을 더한 값입니다. 모든 구단을 더하면 0입니다.' },
  };
  const CAVEAT = '지명과 이적은 2018년 신인지명과 2018시즌에 적용된 이적부터 언론 기사로 하나씩 확인해 넣었습니다. 외국인 선수의 계약과 방출은 넣지 않았습니다. WAR은 수비를 뺀 값이고 정규시즌 기록만 셉니다.';

  function card(title, tip, body) {
    return `<div class="card ts-card"><div class="card-header"><div class="ts-head"><h3 class="card-title">${title}</h3>`
      + `<button type="button" class="fc-help" data-tip="${tip}" aria-label="${HELP[tip][0]}">?</button></div></div><div class="card-body">${body}</div></div>`;
  }
  const failed = what => `<p class="text-muted">${what} 자료를 불러오지 못했습니다.</p>`;

  /** 정렬 칸 머리입니다. cur 는 지금 정렬 { key, dir } 입니다. */
  function th(cur, key, label, tip, cls) {
    const on = cur.key === key, text = tip ? `<span class="ts-term" data-tip="${tip}">${label}</span>` : label;
    return `<th class="sortable${on ? ' sorted' : ''}${cls ? ' ' + cls : ''}" data-key="${key}">${text}${on ? `<span class="sort-ind">${cur.dir === 'asc' ? '▲' : '▼'}</span>` : ''}</th>`;
  }
  /** 주소의 정렬이 이 표의 칸이면 그 칸, 아니면 표의 기본 칸입니다. 두 표의 칸 이름이 겹치지 않아 주소 하나로 나눠 씁니다. */
  function sortOf(st, keys) {
    return keys.includes(st.sort) ? { key: st.sort, dir: st.dir || 'desc' } : { key: keys[0], dir: 'desc' };
  }
  /** 정렬한 줄에 순위를 붙입니다. 순위는 값이 높은 순서이고, 낮은 순으로 정렬해도 같습니다. */
  function ranked(rows, cur) {
    const no = new Map(TS.table.sortRows(rows, cur.key, 'desc').map((r, i) => [r, i + 1]));
    return TS.table.sortRows(rows, cur.key, cur.dir).map(r => ({ r, no: no.get(r) }));
  }

  // ---- 지명 ----
  const KEYS = ['war', 'own', 'five', 'played'];
  const pickName = p => (p.kind === '1차' ? '1차' : `${p.round}R ${p.overall}순위`);
  const order = (a, b) => (a.kind === '1차' ? 0 : a.overall) - (b.kind === '1차' ? 0 : b.overall);
  const best = rows => rows.filter(p => p.last_team).reduce((a, p) => (!a || p.war > a.war ? p : a), null);

  /** 구단마다 센 지명 성과입니다. year 가 있으면 그 지명 연도만 셉니다. */
  function byTeam(d, year) {
    const years = year ? [year] : d.years, map = new Map();
    d.picks.forEach(function (p) {
      if (!years.includes(p.year)) return;
      if (map.has(p.team)) map.get(p.team).push(p); else map.set(p.team, [p]);
    });
    return [...map].map(([team, rows]) => ({
      team, rows, war: sum(rows, 'war'), own: sum(rows, 'war_team'), five: rows.filter(p => p.war >= 5).length,
      played: rows.filter(p => p.last_team).length, best: best(rows),
    }));
  }

  function draftCard(d, st) {
    const cur = sortOf(st, KEYS), rows = ranked(byTeam(d, st.year), cur), max = Math.max(...rows.map(x => x.r.war), 0.1);
    const span = st.year ? `${st.year}` : `${d.years[0]}~${d.years[d.years.length - 1]}`, on = t => (t === st.team ? ' class="dm-on"' : '');
    // 휴대폰에서는 정렬한 칸을 구단 바로 다음에 둡니다.
    const cols = [
      { key: 'war', head: `${th(cur, 'war', '통산 WAR', 'war')}<th class="dm-bar"></th>`, cell: r => `<td><b>${n1(r.war)}</b></td><td class="dm-bar"><i style="width:${(Math.max(r.war, 0) / max * 100).toFixed(1)}%"></i></td>` },
      { key: 'own', head: th(cur, 'own', '지명 구단 WAR', 'own'), cell: r => `<td>${n1(r.own)}</td>` },
      { key: 'five', head: th(cur, 'five', 'WAR 5 이상', 'five'), cell: r => `<td>${r.five}명</td>` },
      { key: 'played', head: th(cur, 'played', '1군 출전', 'played'), cell: r => `<td>${r.played}명</td>` },
    ];
    if (st.phone) cols.sort((a, b) => (b.key === cur.key) - (a.key === cur.key));
    let h = `<p class="ts-lead">${span}년 지명자가 지금까지 1군에서 낸 WAR의 합입니다. 구단을 누르면 지명 명단이 열립니다.</p>`
      + `<div class="table-container ts-wrap"><table class="table ts-table dm-table"><thead><tr><th class="ts-rank">#</th><th class="ts-team">구단</th>${cols.map(c => c.head).join('')}<th class="sc-left">가장 높은 선수</th></tr></thead><tbody>`;
    rows.forEach(function ({ r, no }) {
      const b = r.best;
      h += `<tr${on(r.team)}><td class="ts-rank">${no}</td><td class="ts-team">${teamBtn(r.team)}</td>${cols.map(c => c.cell(r)).join('')}`
        + `<td class="sc-left">${b ? `${link(b.player_id, b.name)} ${n1(b.war)} <span class="text-muted">(${b.year} ${pickName(b)})</span>` : '-'}</td></tr>`;
    });
    h += '</tbody></table></div><h4 class="dm-sub">지명 연도별 통산 WAR</h4>'
      + `<div class="table-container ts-wrap"><table class="table ts-table dm-grid"><thead><tr><th class="ts-team">구단</th>${d.years.map(y => `<th>${y}</th>`).join('')}</tr></thead><tbody>`;
    rows.forEach(function ({ r }) {
      h += `<tr${on(r.team)}><td class="ts-team">${teamBtn(r.team)}</td>`;
      d.years.forEach(function (y) {
        const w = sum(d.picks.filter(p => p.year === y && p.team === r.team), 'war');
        h += `<td class="${w >= 20 ? 'ts-up3' : w >= 10 ? 'ts-up2' : w >= 4 ? 'ts-up1' : ''}">${n1(w)}</td>`;
      });
      h += '</tr>';
    });
    const later = [...new Set(d.picks.map(p => p.year))].filter(y => !d.years.includes(y));
    return card('신인지명 성과', 'draft', h + '</tbody></table></div><p class="sc-note">색이 진할수록 WAR이 높습니다(4 이상, 10 이상, 20 이상).'
      + `${later.length ? ` ${later.join('·')}년 지명자는 아직 첫 시즌을 치르지 않아 순위에서 뺐습니다.` : ''}</p>`);
  }

  const COLS = '<thead><tr><th class="sc-left">지명</th><th class="sc-left">선수</th><th class="sc-left dm-wide">포지션</th><th class="sc-left dm-wide">학교</th>'
    + '<th>통산 WAR</th><th>지명 구단 WAR</th></tr></thead>';
  /** 한 구단의 한 해 지명 명단입니다. */
  function pickTable(rows) {
    const tag = p => (p.from_team ? `<span class="sc-tag">${esc(p.from_team)} 지명권</span>` : '') + (p.signed ? '' : '<span class="sc-tag">입단하지 않음</span>');
    return `<div class="table-container ts-wrap"><table class="table ts-table dm-table dm-picks">${COLS}<tbody>${rows.slice().sort(order).map(p => `<tr><td class="sc-left">${pickName(p)}</td>`
      + `<td class="sc-left">${link(p.player_id, p.name)}${tag(p)}</td><td class="sc-left dm-wide">${esc(p.position || '-')}</td><td class="sc-left dm-wide">${esc(p.school || '-')}</td>`
      + (p.last_team ? `<td><b>${n1(p.war)}</b></td><td>${n1(p.war_team)}</td>` : '<td>-</td><td>-</td>') + '</tr>').join('')}</tbody></table></div>`;
  }

  function teamCard(d, net, team) {
    const mine = d.picks.filter(p => p.team === team), all = byTeam(d).find(r => r.team === team) || { war: 0, own: 0, five: 0 };
    const kpi = (label, v, cls) => `<div class="sc-kpi"><span>${label}</span><b${cls ? ` class="${cls}"` : ''}>${v}</b></div>`;
    let h = `<div class="sc-kpis">${kpi('지명 통산 WAR', n1(all.war))}${kpi('지명 구단 WAR', n1(all.own))}${kpi('WAR 5 이상', `${all.five}명`)}${kpi('이적 손익', net === null ? '-' : n1(net, true), net === null ? '' : tone(net))}</div>`;
    [...new Set(mine.map(p => p.year))].sort((a, b) => b - a).forEach(function (y) {
      const rows = mine.filter(p => p.year === y), b = best(rows), done = d.years.includes(y);
      h += `<details class="dm-det"${y === d.years[d.years.length - 1] ? ' open' : ''}><summary>${y}년 신인지명<span>${done ? `통산 WAR ${n1(sum(rows, 'war'))}${b && b.war >= 1 ? ` · ${esc(b.name)} ${n1(b.war)}` : ''}` : '아직 1군 기록 없음'}</span></summary>${pickTable(rows)}</details>`;
    });
    return card(`${esc(team)} 신인지명`, 'draft', `${h}<p class="sc-note">1군 기록이 없는 선수는 '-'로 적었습니다.</p>`);
  }

  // ---- 조립 ----
  /** 자료에 나오는 구단입니다. 한쪽만 받았으면 받은 쪽에서 셉니다. */
  function teams(c) {
    const a = c.draft.ok ? c.draft.data.picks.map(p => p.team) : [], b = c.deals.ok ? c.deals.data.deals.flatMap(d => d.items.map(i => i.to)) : [];
    return [...new Set([...a, ...b])].sort((x, y) => x.localeCompare(y, 'ko'));
  }
  /** 구단별 이력에서 볼 구단입니다. 고르지 않았거나 없는 이름이면 목록의 첫 구단입니다. */
  function teamOf(c, st) {
    const list = teams(c);
    return list.includes(st.team) ? st.team : list[0] || '';
  }

  function html(c, st) {
    const D = TS.deals, pick = c.draft, deal = c.deals, no = (t, tip, what) => card(t, tip, failed(what));
    if (st.dview === 'line') return card('지명·이적 연표', 'deals', (pick.ok ? '' : failed('신인지명')) + (deal.ok ? '' : failed('이적')) + TS.timeline.html(c, st));
    if (st.dview === 'team') {
      const team = teamOf(c, st);
      return (pick.ok ? teamCard(pick.data, deal.ok ? D.netOf(deal.data, team) : null, team) : no(`${esc(team)} 신인지명`, 'draft', '신인지명'))
        + (deal.ok ? card(`${esc(team)} 이적`, 'deals', TS.timeline.moves(deal.data, team, st.all)) : no(`${esc(team)} 이적`, 'deals', '이적'));
    }
    return (pick.ok ? draftCard(pick.data, st) : no('신인지명 성과', 'draft', '신인지명')) + (deal.ok ? D.html(deal.data, st) + D.faHtml(deal.data, st) : no('이적 손익', 'deals', '이적'));
  }

  async function get(f, url, shape) {
    try {
      const res = await f(url);
      if (!res.ok) return { ok: false, error: `HTTP ${res.status}` };
      const data = await res.json();
      return shape(data) ? { ok: true, data } : { ok: false, error: '응답 모양이 다릅니다' };
    } catch (e) {
      return { ok: false, error: String((e && e.message) || e) };
    }
  }
  /** 두 주소를 받습니다. old 에 이미 받은 것이 있으면 못 받은 쪽만 다시 받습니다. */
  async function load(base, old, fetchImpl) {
    const f = fetchImpl || root.fetch.bind(root), keep = k => old && old[k] && old[k].ok && old[k];
    const [draft, deals] = await Promise.all([
      keep('draft') || get(f, `${base}/stats/draft`, d => d && Array.isArray(d.picks) && Array.isArray(d.keys)).then(function (r) {
        // 지명자는 칸 이름을 한 번만 보내는 배열로 옵니다(Worker CPU). 여기서 이름을 붙입니다.
        if (r.ok) r.data.picks = r.data.picks.map(v => Object.fromEntries(r.data.keys.map((k, i) => [k, v[i]])));
        return r;
      }),
      keep('deals') || get(f, `${base}/stats/roster_deals`, d => d && Array.isArray(d.deals)),
    ]);
    return { ok: draft.ok && deals.ok, draft, deals };
  }

  const api = { load, html, teams, teamOf, byTeam, card, th, sortOf, ranked, n1, tone, link, teamBtn, pickName, pickTable, TIPS, CAVEAT };
  TS.draft = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
