/*
 * 팀 통계 '지명·이적' 탭의 연표입니다(2026-12-30). 구단별 이력의 이적 목록도 같은 줄로 그립니다. HTML 문자열만 만듭니다.
 *
 * 줄 하나는 { date, type, kind, teams, main, small, list } 입니다.
 *   kind 는 고르기에 쓰는 이름(draft·trade·second·fa), list 는 눌러서 여는 명단입니다.
 */
(function (root) {
  'use strict';
  const TS = root.TeamStats = root.TeamStats || {};
  const esc = s => TS.table.esc(s);
  const TOP = 3;
  const YEARS = 3;      // 처음에는 최근 세 해만 보입니다
  const CLS = { 신인지명: 'd', '2차 드래프트': 'd', 트레이드: 't', FA: 'f', 보상선수: 'f' };

  function source(url) {
    return /^https?:\/\//.test(url || '') ? `<a class="dm-src" href="${esc(url)}" target="_blank" rel="noopener">기사</a>` : '';
  }
  const groupBy = (rows, key) => rows.reduce((m, r) => (m.has(key(r)) ? m.get(key(r)).push(r) : m.set(key(r), [r]), m), new Map());

  /** 신인지명은 하루에 한 줄입니다. 구단을 고르면 그 구단이 뽑은 선수만 셉니다. */
  function draftRows(d, team) {
    const D = TS.draft, picks = d.picks.filter(p => !team || p.team === team);
    return [...groupBy(picks, p => `${p.held_on} ${p.year} ${p.kind}`).values()].map(function (rows) {
      const p = rows[0], top = rows.filter(x => x.last_team && x.war >= 1).sort((a, b) => b.war - a.war).slice(0, TOP);
      const names = [...groupBy(rows, x => x.team)].sort((a, b) => a[0].localeCompare(b[0], 'ko'))
        .map(([t, list]) => `<li><b>${esc(t)}</b> ${list.map(x => `${D.link(x.player_id, x.name)}${x.kind === '1차' ? '' : ` ${x.overall}`}`).join(', ')}</li>`).join('');
      return {
        date: p.held_on, type: '신인지명', kind: 'draft', main: `${p.year}년 신인 ${p.kind === '전면' ? '전면 드래프트' : `${p.kind} 지명`} ${rows.length}명`,
        small: top.length ? [`통산 WAR 상위: ${top.map(x => `${esc(x.name)}${team ? '' : `(${esc(x.team)})`} ${D.n1(x.war)}`).join(', ')}`] : [],
        list: `<ul class="dm-names">${names}</ul>${p.kind === '1차' ? '' : '<p class="sc-note">이름 옆의 숫자는 전체 지명 순위입니다.</p>'}`,
      };
    });
  }

  function netText(x, team) {
    const D = TS.draft;
    if (!x.played) return `${x.season}시즌부터 적용 · 아직 기록 없음`;
    const list = team ? [team] : Object.keys(x.net).sort((a, b) => x.net[b] - x.net[a]);
    return `손익 ${list.map(t => `${team ? '' : `${esc(t)} `}<span class="${D.tone(x.net[t])}">${D.n1(x.net[t], true)}</span>`).join(' · ')}`;
  }

  /** FA 와 보상선수는 손익 없이 새 구단에서 낸 WAR 만 적습니다. */
  const warText = (x, i) => (x.played ? `새 구단에서 WAR ${TS.draft.n1(i.war || 0)}` : `${x.season}시즌부터 적용 · 아직 기록 없음`);

  /** 트레이드에서 오간 것입니다. 두 구단이면 '가(LG) ↔ 나(KT)', 셋이면 하나씩 어디서 어디로 갔는지 적습니다. */
  function tradeText(x) {
    const text = i => TS.deals.itemText(x, i, false), from = groupBy(x.items, i => i.from);
    if (TS.deals.sideTeams(x).length > 2) return x.items.map(i => `${text(i)}(${esc(i.from)} → ${esc(i.to)})`).join(', ');
    const parts = [...from].map(([t, list]) => `${list.map(text).join('·')}(${esc(t)})`);
    return parts.length > 1 ? parts.join(' ↔ ') : `${x.items.map(text).join('·')} ${esc(x.items[0].from)} → ${esc(x.items[0].to)}`;
  }

  /** 이적 줄입니다. 2차 드래프트는 하루에 한 줄, FA 의 보상선수는 발표한 날에 따로 한 줄입니다. */
  function dealRows(d, team) {
    const D = TS.draft, W = TS.deals.won, has = x => !team || x.items.some(i => i.from === team || i.to === team), out = [];
    const deals = d.deals.filter(has), move = i => `${D.link(i.player_id, i.name)} ${esc(i.from)} → ${esc(i.to)}`;
    deals.filter(x => x.kind === '트레이드').forEach(x => out.push({
      date: x.announced, type: '트레이드', kind: 'trade', main: tradeText(x), small: [x.note && esc(x.note.replace(/\.$/, '')), netText(x, team), source(x.source_url)],
    }));
    deals.filter(x => x.kind === 'FA').forEach(function (x) {
      const fa = x.items.find(i => i.role === 'FA'), money = x.items.find(i => i.item === '돈');
      out.push({
        date: x.announced, type: 'FA', kind: 'fa', main: move(fa),
        small: [x.note === '퓨처스 FA' && '퓨처스 FA', fa.amount !== null && `총액 ${W(fa.amount)}`, money && money.amount !== null && `보상금 ${W(money.amount)}`, warText(x, fa), source(x.source_url)],
      });
      x.items.filter(i => i.role === '보상선수').forEach(i => out.push({
        date: i.announced, type: '보상선수', kind: 'fa', main: move(i), small: [`${esc(fa.name)} FA 보상`, warText(x, i), source(i.source_url || x.source_url)],
      }));
    });
    groupBy(deals.filter(x => x.kind === '2차드래프트'), x => x.announced).forEach(function (list, date) {
      const net = team ? list.reduce((a, x) => a + (x.played ? x.net[team] : 0), 0) : null;
      out.push({
        date, type: '2차 드래프트', kind: 'second', main: `${date.slice(0, 4)}년 2차 드래프트 ${list.length}명 이동`,
        small: [team && list.some(x => x.played) && `손익 <span class="${D.tone(net)}">${D.n1(net, true)}</span>`],
        list: `<ul class="dm-names">${list.map(x => `<li>${move(x.items.find(i => i.item === '선수'))} <span class="text-muted">${[esc(x.note || ''), netText(x, team), source(x.source_url)].filter(Boolean).join(' · ')}</span></li>`).join('')}</ul>`,
      });
    });
    return out;
  }

  function row(e) {
    const small = (e.small || []).filter(Boolean).join(' · ');
    const main = e.list ? `<details class="dm-day"><summary>${e.main}</summary>${e.list}</details>` : e.main;
    return `<div class="dm-ev"><time datetime="${e.date}">${e.date.slice(5).replace('-', '.')}</time><span class="dm-type dm-${CLS[e.type]}">${e.type}</span><div>${main}${small ? `<small>${small}</small>` : ''}</div></div>`;
  }
  /** 새로운 일부터 해마다 묶습니다. all 이 아니면 최근 몇 해만 보이고 단추를 답니다. */
  function years(rows, all) {
    const by = groupBy(rows.slice().sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0)), e => e.date.slice(0, 4));
    const more = by.size > YEARS ? `<div class="pv-more"><button type="button" class="tabbtn" data-all="${all ? '' : '1'}">${all ? `최근 ${YEARS}년만 보기` : `${[...by.keys()].pop()}년까지 모두 보기`}</button></div>` : '';
    return [...by].slice(0, all ? by.size : YEARS).map(([y, list]) => `<div class="dm-year"><h4>${y}</h4><div>${list.map(row).join('')}</div></div>`).join('') + more || '<p class="text-muted">조건에 맞는 지명이나 이적이 없습니다.</p>';
  }

  function html(c, st) {
    const rows = [...(c.draft.ok ? draftRows(c.draft.data, st.team) : []), ...(c.deals.ok ? dealRows(c.deals.data, st.team) : [])];
    return `<p class="ts-lead">최근 날짜부터 차례로 보여 줍니다. 신인지명과 2차 드래프트를 누르면 명단이 열립니다.</p>${years(rows.filter(e => !st.mk || e.kind === st.mk), st.all)}`;
  }
  const moves = (d, team, all) => `<p class="ts-lead">받은 것의 WAR에서 보낸 것의 WAR을 뺀 값이 손익입니다. FA와 보상선수는 새 구단에서 낸 WAR만 적습니다.</p>${years(dealRows(d, team), all)}`;

  const api = { html, moves, draftRows, dealRows, source };
  TS.timeline = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
