/*
 * 팀 통계 '지명·이적' 탭의 이적 손익 카드, 거래 상자, FA 카드입니다(2026-12-30). HTML 문자열만 만듭니다.
 * FA 는 선수가 구단을 고르는 계약이라 손익에 넣지 않고, 새 구단에서 낸 WAR 만 따로 보여 줍니다(evan 26-12-31).
 * draft.js 의 공용 함수(card·th·n1 등)를 부를 때 찾으므로 로드 순서는 상관없습니다.
 */
(function (root) {
  'use strict';
  const TS = root.TeamStats = root.TeamStats || {};
  const esc = s => TS.table.esc(s);
  const TOP = 5;
  // 손익을 세는 거래입니다. 주소에 쓰는 이름 → [자료의 종류, 화면 이름]
  const KIND = { trade: ['트레이드', '트레이드'], second: ['2차드래프트', '2차 드래프트'] };
  const KEYS = ['net', 'trade', 'second'];
  const FA_KEYS = ['fa', 'comp'];

  /** 만원 → '3억 원', '2억 3000만 원', '5000만 원' */
  function won(v) {
    const a = Math.floor(v / 10000), b = v % 10000;
    return `${[a ? `${a}억` : '', b ? `${b}만` : ''].filter(Boolean).join(' ') || '0'} 원`;
  }
  const dot = d => d.replace(/-/g, '.');
  const sideTeams = d => [...new Set(d.items.flatMap(i => [i.to, i.from]))];

  /** 구단마다 센 트레이드와 2차 드래프트의 손익과 건수입니다. 적용 시즌이 끝난 거래만 셉니다. */
  function byTeam(d) {
    const map = new Map();
    d.deals.filter(x => x.played).forEach(function (x) {
      const k = Object.keys(KIND).find(key => KIND[key][0] === x.kind);
      if (!k) return;
      Object.entries(x.net).forEach(function ([team, v]) {
        if (!map.has(team)) map.set(team, { team, net: 0, trade: 0, second: 0, n: { trade: 0, second: 0 } });
        const r = map.get(team);
        r.net += v;
        r[k] += v;
        r.n[k] += 1;
      });
    });
    return [...map.values()];
  }
  function netOf(d, team) {
    const r = byTeam(d).find(x => x.team === team);
    return r ? r.net : 0;
  }

  /** FA 로 옮긴 선수와 보상선수입니다. 첫 시즌이 끝난 계약만 셉니다. */
  function faMoves(d) {
    return d.deals.filter(x => x.played && x.kind === 'FA').flatMap(x => x.items.filter(i => i.item === '선수')
      .map(i => ({ ...i, comp: i.role === '보상선수', date: i.announced || x.announced, url: i.source_url || x.source_url, war: i.war || 0 })));
  }
  /** 구단마다 FA 와 보상선수로 받은 선수 수와 WAR 입니다. 내준 구단에서는 빼지 않습니다. */
  function faByTeam(d) {
    const map = new Map(), at = t => map.get(t) || map.set(t, { team: t, fa: 0, comp: 0, n: { fa: 0, comp: 0 } }).get(t);
    faMoves(d).forEach(function (i) {
      const r = at(i.to), k = i.comp ? 'comp' : 'fa';
      at(i.from);
      r[k] += i.war;
      r.n[k] += 1;
    });
    return [...map.values()];
  }

  /** 오간 것 하나의 글입니다. withWar 이면 받은 구단에서 낸 WAR 을 붙입니다. */
  function itemText(d, i, withWar) {
    const war = withWar && i.war !== null ? ` ${TS.draft.n1(i.war)}` : '';
    if (i.item === '돈') return `${i.role || (d.kind === '2차드래프트' ? '양도금' : '현금')}${i.amount === null ? '(금액 비공개)' : ` ${won(i.amount)}`}`;
    if (i.item === '지명권') {
      const got = !i.pick_player ? '' : i.pick_team === i.to ? ` → ${esc(i.pick_player)}${war}` : ` → ${esc(i.pick_team)}에 다시 넘김`;
      return `${i.pick_year}년 ${i.pick_round}라운드 지명권${withWar || !got ? got : `(${esc(i.pick_player)})`}`;
    }
    const pos = withWar && i.position ? `(${esc(i.position)})` : '';
    return `${i.role === '보상선수' && withWar ? '보상선수 ' : ''}${TS.draft.link(i.player_id, i.name)}${pos}${war}${withWar && i.role === 'FA' && i.amount !== null ? ` · 총액 ${won(i.amount)}` : ''}`;
  }

  /** 거래 상자입니다. 손익이 큰 구단이 왼쪽이고, 구단마다 받은 것을 적습니다. */
  function box(d) {
    const D = TS.draft, list = sideTeams(d).sort((a, b) => d.net[b] - d.net[a]);
    const side = (t, cls) => `<div class="${cls}"><b>${D.teamBtn(t)} <span class="${D.tone(d.net[t])}">${D.n1(d.net[t], true)}</span></b>`
      + `<p>${d.items.filter(i => i.to === t).map(i => itemText(d, i, true)).join('<br>') || '받은 것 없음'}</p></div>`;
    const url = /^https?:\/\//.test(d.source_url || '') ? `<br> <a class="dm-src" href="${esc(d.source_url)}" target="_blank" rel="noopener">기사</a>` : '';
    return `<div class="dm-deal">${side(list[0], 'dm-l')}<div class="dm-mid">${d.kind === '2차드래프트' ? '2차 드래프트' : d.kind}<br> ${dot(d.announced)}${url}</div>${side(list[list.length - 1], 'dm-r')}`
      + `${list.slice(1, -1).map(t => side(t, 'dm-3')).join('')}</div>`;
  }

  function html(d, st) {
    const D = TS.draft, cur = D.sortOf(st, KEYS), cell = v => `<td class="${D.tone(v)}">${D.n1(v, true)}</td>`, kind = KIND[st.mk] ? st.mk : '';
    let h = '<p class="ts-lead">받은 선수가 새 구단에서 낸 WAR에서, 보낸 선수가 상대 구단에서 낸 WAR을 뺀 값입니다. 트레이드와 2차 드래프트만 셉니다.</p>'
      + '<div class="table-container ts-wrap"><table class="table ts-table dm-table dm-net"><thead>'
      + `<tr class="ts-colgroups"><th colspan="3"></th>${Object.values(KIND).map(k => `<th colspan="2">${k[1]}</th>`).join('')}</tr>`
      + `<tr><th class="ts-rank">#</th><th class="ts-team">구단</th>${D.th(cur, 'net', '손익 합계', 'net')}${Object.keys(KIND).map(k => `<th>건수</th>${D.th(cur, k, '손익')}`).join('')}</tr></thead><tbody>`;
    D.ranked(byTeam(d), cur).forEach(function ({ r, no }) {
      h += `<tr${r.team === st.team ? ' class="dm-on"' : ''}><td class="ts-rank">${no}</td><td class="ts-team">${D.teamBtn(r.team)}</td>${cell(r.net)}${Object.keys(KIND).map(k => `<td>${r.n[k]}</td>${cell(r[k])}`).join('')}</tr>`;
    });
    const size = x => Math.max(...Object.values(x.net).map(Math.abs));
    const top = d.deals.filter(x => x.played && (kind ? [KIND[kind]] : Object.values(KIND)).some(k => k[0] === x.kind) && (!st.team || st.team in x.net)).sort((a, b) => size(b) - size(a)).slice(0, TOP);
    h += `</tbody></table></div><h4 class="dm-sub">${st.team ? `${esc(st.team)}의 ` : ''}손익이 컸던 거래</h4>`
      + `<div class="ts-groups">${[['', '전체'], ...Object.entries(KIND).map(([k, v]) => [k, v[1]])].map(([k, t]) => `<button type="button" class="tabbtn${k === kind ? ' active' : ''}" data-mk="${k}">${t}</button>`).join('')}</div>`
      + (top.map(box).join('') || '<p class="text-muted">조건에 맞는 거래가 없습니다.</p>')
      + '<p class="sc-note">구단마다 받은 것을 적었습니다. 선수 옆의 숫자는 그 구단에서 낸 WAR입니다. 금액은 손익에 들어 있지 않습니다.</p>';
    return D.card('이적 손익', 'deals', h);
  }

  function faHtml(d, st) {
    const D = TS.draft, cur = D.sortOf(st, FA_KEYS), cell = (r, k) => `<td>${r.n[k]}명</td><td>${r.n[k] ? D.n1(r[k]) : '-'}</td>`;
    let h = '<p class="ts-lead">FA로 옮긴 선수와 보상선수가 새 구단에서 낸 WAR입니다. FA는 선수가 구단을 고르는 계약이라 손익을 계산하지 않습니다.</p>'
      + '<div class="table-container ts-wrap"><table class="table ts-table dm-table dm-net dm-fa"><thead><tr class="ts-colgroups"><th></th><th colspan="2">영입한 FA</th><th colspan="2">받은 보상선수</th></tr>'
      + `<tr><th class="ts-team">구단</th><th>선수</th>${D.th(cur, 'fa', 'WAR')}<th>선수</th>${D.th(cur, 'comp', 'WAR')}</tr></thead><tbody>`;
    TS.table.sortRows(faByTeam(d), cur.key, cur.dir).forEach(function (r) {
      h += `<tr${r.team === st.team ? ' class="dm-on"' : ''}><td class="ts-team">${D.teamBtn(r.team)}</td>${cell(r, 'fa')}${cell(r, 'comp')}</tr>`;
    });
    const top = faMoves(d).filter(i => !st.team || i.to === st.team).sort((a, b) => b.war - a.war).slice(0, TOP);
    h += `</tbody></table></div><h4 class="dm-sub">${st.team ? `${esc(st.team)}에서 ` : ''}WAR이 높았던 선수</h4>`;
    if (!top.length) return D.card('FA와 보상선수의 WAR', 'fa', `${h}<p class="text-muted">이 구단이 받은 FA나 보상선수가 없습니다.</p>`);
    h += '<div class="table-container ts-wrap"><table class="table ts-table dm-table"><thead><tr><th class="sc-left">선수</th><th class="sc-left">구분</th><th class="sc-left">이동</th><th class="sc-left">발표일</th><th>WAR</th><th>계약 총액</th><th class="sc-left">출처</th></tr></thead><tbody>'
      + top.map(i => `<tr><td class="sc-left">${D.link(i.player_id, i.name)}</td><td class="sc-left">${i.comp ? '보상선수' : 'FA'}</td><td class="sc-left">${esc(i.from)} → ${esc(i.to)}</td><td class="sc-left">${dot(i.date)}</td>`
        + `<td><b>${D.n1(i.war)}</b></td><td>${i.comp || i.amount === null ? '-' : won(i.amount)}</td><td class="sc-left">${TS.timeline.source(i.url) || '-'}</td></tr>`).join('') + '</tbody></table></div>';
    return D.card('FA와 보상선수의 WAR', 'fa', `${h}<p class="sc-note">쓴 돈만큼 성과를 냈는지는 '연봉 효율' 탭에서 봅니다.</p>`);
  }

  const api = { html, faHtml, faByTeam, byTeam, netOf, itemText, sideTeams, won, KIND };
  TS.deals = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
