/*
 * 팀 통계 '연봉 효율' 탭의 '연봉 예상'입니다(2026-12-31). 자료 받기와 HTML 문자열 만들기만 합니다.
 * 상태·이벤트는 page.js 가 맡습니다. 표와 머리글은 pay.js 의 것을 같이 쓰므로 pay.js 가 먼저 로드되어야 합니다.
 *
 * 자료는 GET /stats/salary_forecast 한 번입니다. 금액은 모두 만원입니다.
 */
(function (root) {
  'use strict';
  const TS = root.TeamStats = root.TeamStats || {};
  const { head, small, pick, table, card } = TS.pay.kit;
  const esc = s => TS.table.esc(s);

  /** 만원 → '4,200만', '5.94억', '10억'. 반올림하면 '예상보다 높음'인데 범위의 끝과 같은 금액으로 보일 수 있어 그대로 적습니다. */
  function money(v) {
    if (v === null || v === undefined) return '-';
    if (v < 10000) return `${String(v).replace(/\B(?=(\d{3})+$)/g, ',')}만`;
    return `${v / 10000}억`;
  }
  const range = (a, b) => (money(a) === money(b) ? money(a) : `${money(a)}~${money(b)}`);

  const HELP = [
    '지난해 연봉, 최근 두 시즌의 WAR과 출전량, 연차로 예상합니다. 연차는 신인지명 연도부터 셉니다.',
    '2026년 연봉으로 시험했을 때 10명 중 8명쯤이 예상 범위에 들었습니다. 나머지 2명쯤은 범위를 벗어났습니다.',
    '2025년에서 2026년으로 넘어가는 겨울 한 번의 연봉만 보고 만든 식입니다. 다른 해에도 맞는지는 아직 모릅니다. 예상이 4억 원을 넘는 선수는 참고한 사례가 10명도 되지 않아 덜 정확할 수 있습니다.',
    '연봉이 크게 오르는 선수와 1년 뒤 FA가 되는 선수는 실제보다 낮게 나올 수 있습니다.',
    '다년 계약 선수, 미계약 FA, 외국인 선수, 지난 시즌 1군 기록이 없는 선수는 빠져 있습니다.',
    '발표된 연봉은 사람이 기사를 확인해 넣습니다. 연봉이 발표돼도 예상은 고치지 않습니다.',
  ];
  const TIPS = {
    xhelp: { html: `<b>연봉을 예상하는 방법</b><ul class="pv-help">${HELP.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` },
    xpay: { label: '지난 연봉', desc: '예상에 쓴 시즌의 연봉입니다. 계약금과 옵션은 들어 있지 않습니다.' },
    xmid: { label: '예상', desc: '다음 시즌 연봉의 예상 범위입니다. 작은 글씨는 실제 연봉이 이보다 높을 가능성과 낮을 가능성을 반반으로 본 금액이고, 이 칸으로 정렬하면 이 금액을 씁니다.' },
    xactual: { label: '발표된 연봉', desc: '기사나 구단 발표로 알려진 금액입니다. 예상 범위를 벗어나면 \'예상보다 높음\'이나 \'예상보다 낮음\'을 함께 적습니다.' },
  };
  // 도움말은 page.js 가 탭 이름으로 찾으므로 연봉 효율 탭의 도움말에 더합니다.
  Object.assign(TS.pay.TIPS, TIPS);
  const CAVEAT = '예상은 bstats가 계산한 값이며 구단이나 선수가 밝힌 금액이 아닙니다. 지난 연봉은 선수 표의 연봉 칸(네이버 스포츠 선수 정보)에서 가져옵니다. WAR에는 수비가 들어 있지 않습니다.';

  function expectCell(p, cls) {
    return `<td class="${cls}">${p.why ? `-${small(p.why)}` : `<b>${range(p.lo, p.hi)}</b>${small(`가운데 ${money(p.mid)}`)}`}</td>`;
  }
  function actualCell(p) {
    if (p.actual === null) return '<td>-</td>';
    const off = p.why ? '' : p.actual > p.hi ? '예상보다 높음' : p.actual < p.lo ? '예상보다 낮음' : '';
    const s = p.source, day = s ? s.date.split('-').map(Number) : null;
    const link = s ? `<small class="pv-sub"><a href="${esc(s.url)}" target="_blank" rel="noopener noreferrer" title="${esc(s.title)}">${day[1]}월 ${day[2]}일 기사</a></small>` : '';
    return `<td class="pv-one">${money(p.actual)}${off ? small(off) : ''}${link}</td>`;
  }

  function html(d, st) {
    const k = d.known;
    const lead = `<p class="ts-lead">다년 계약이 없는 선수의 ${d.season}년 연봉을 ${d.base_season}년 연봉과 최근 두 시즌 기록으로 예상한 범위입니다.`
      + `${k.count ? ` 연봉이 발표된 선수는 ${k.count}명이고 그중 ${k.inside}명이 예상 범위에 들었습니다.` : ''}</p>`;
    // 휴대폰에서는 예상을 이름 바로 다음에 둡니다. 두 칸 가운데 하나만 보입니다(stats.css).
    const expectHead = cls => head(st, 'diff', `${d.season} 예상`, 'xmid', cls);
    return card(`${d.season}년 연봉 예상`, lead + table(pick(d.players, st), st, [
      { key: 'diff', head: expectHead('pv-phone'), cell: p => expectCell(p, 'pv-phone') },
      { key: 'pay', head: head(st, 'pay', `${d.base_season} 연봉`, 'xpay'), cell: p => `<td>${money(p.pay)}</td>` },
      { key: 'war', head: head(st, 'war', `${d.base_season} WAR`, 'war'), cell: p => `<td>${p.war.toFixed(1)}</td>` },
      { key: 'diff', head: expectHead('pv-wide-col'), cell: p => expectCell(p, 'pv-wide-col') },
      { head: '<th><span class="ts-term" data-tip="xactual">발표된 연봉</span></th>', cell: actualCell },
    ]),
    'xhelp', '연봉을 예상하는 방법');
  }

  /** GET /stats/salary_forecast 를 받습니다. { ok, data } 또는 { ok:false, error }. */
  async function load(base, fetchImpl) {
    const f = fetchImpl || root.fetch.bind(root);
    try {
      const res = await f(`${base}/stats/salary_forecast`);
      if (!res.ok) return { ok: false, error: `HTTP ${res.status}` };
      const data = await res.json();
      if (!data || !Array.isArray(data.players) || !data.known) return { ok: false, error: '응답 모양이 다릅니다' };
      return { ok: true, data: data };
    } catch (e) {
      return { ok: false, error: String((e && e.message) || e) };
    }
  }

  const api = { load, html, money, CAVEAT };
  TS.payForecast = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
