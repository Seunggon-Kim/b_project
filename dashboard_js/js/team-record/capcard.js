/*
 * 팀 기록실 '샐러리캡' 카드(2026-12-21, evan 제안)의 순수 함수입니다. 화면(DOM)에는 손대지 않고 HTML 글자만 만듭니다.
 *
 * 값은 GET /stats/salary_cap(팀 통계 샐러리캡 탭과 같은 API)입니다. KBO 가 발표한 구단별 연봉 상위 40명 합계와
 * 그해 상한액을 연도별로 보이고, 다음 시즌 상한·하한을 한 줄로 붙입니다. 명단과 bstats 추정은 팀 통계
 * 샐러리캡 탭(?tab=cap&team=)으로 넘깁니다. 샐러리캡은 2023년에 생겨서, 지금 뛰는 구단을 지금 이름으로
 * 볼 때만 카드를 보입니다(옛 이름·없어진 구단은 숨김). 금액 단위는 만원입니다.
 */
(function (root) {
  'use strict';

  function esc(v) {
    return String(v ?? '').replace(/[&<>"']/g, c => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
    }[c]));
  }

  /** 만원 → '118.4억'. */
  function eok1(v) { return `${(Math.abs(v) / 10000).toFixed(1)}억`; }

  /** 상한까지 남은 금액 글자입니다. 넘으면 '초과'. */
  function roomText(room) { return room < 0 ? `초과 ${eok1(room)}` : `여유 ${eok1(room)}`; }

  /**
   * 카드에 쓸 구단 이름(샐러리캡 자료의 팀 이름)입니다. 보이지 않을 때는 null.
   * f = /teams/:id 의 franchise, picked = 고른 이름(없으면 '').
   */
  function teamFor(f, picked) {
    if (!f || f.last_season || !f.current_name) return null;
    if (picked && picked !== f.current_name) return null;
    return f.current_name;
  }

  /** 그 구단의 연도별 줄입니다(최근 시즌부터). 상한을 모르는 해는 여유·비율이 null. */
  function rows(data, team) {
    const caps = {};
    ((data && data.seasons) || []).forEach(s => { caps[s.season] = s.cap; });
    return ((data && data.teams) || [])
      .filter(t => t.team === team)
      .map(t => {
        const cap = caps[t.season] ?? null;
        return { season: t.season, total: t.total, cap: cap, source: t.source,
          room: cap === null ? null : cap - t.total, ratio: cap ? t.total / cap : null };
      })
      .sort((a, b) => b.season - a.season);
  }

  /** 구단 합계가 있는 마지막 시즌 뒤의 시즌(상한·하한만 정해진 해)입니다. */
  function next(data) {
    const last = Math.max(0, ...((data && data.teams) || []).map(t => t.season));
    return ((data && data.seasons) || []).filter(s => s.season > last).sort((a, b) => a.season - b.season);
  }

  /** 카드 안쪽 HTML 입니다. 그 구단 줄이 없으면 빈 글자(카드를 숨김). */
  function cardHtml(data, team) {
    const rs = rows(data, team);
    if (!rs.length) return '';
    let h = '<table class="trc-table"><thead><tr><th>시즌</th><th>상위 40명 합계</th><th>상한</th>'
      + '<th class="trc-barcol">상한 대비</th><th>상한까지</th></tr></thead><tbody>';
    rs.forEach(r => {
      const pct = r.ratio === null ? null : Math.round(r.ratio * 100);
      const over = r.room !== null && r.room < 0;
      h += `<tr><td>${esc(r.season)}</td><td>${eok1(r.total)}</td><td>${r.cap === null ? '-' : eok1(r.cap)}</td>`
        + `<td class="trc-barcol">${pct === null ? '-'
          : `<span class="trc-bar"><i${over ? ' class="trc-bar-over"' : ''} style="width:${Math.min(100, pct)}%"></i></span><span class="trc-pct">${pct}%</span>`}</td>`
        + `<td class="${over ? 'trc-over' : 'trc-room'}">${r.room === null ? '-' : roomText(r.room)}</td></tr>`;
    });
    h += '</tbody></table>';
    const nx = next(data);
    if (nx.length) {
      h += '<p class="trc-next">' + nx.map(s => `${esc(s.season)} 상한 <strong>${eok1(s.cap)}</strong>`
        + (s.floor ? ` · 하한 <strong>${eok1(s.floor)}</strong>${s.floor_estimated ? '(계산값)' : ''}` : '')).join('<br>') + '</p>';
    }
    const src = rs[0].source;
    h += '<p class="tr-note">KBO 가 발표한 구단별 연봉 상위 40명 합계와 그해 상한액입니다.'
      + (src ? ` 출처: <a class="trc-link" href="${esc(src.url)}" target="_blank" rel="noopener">${esc(src.title)}</a> (${esc(src.date)})` : '')
      + `<br><a class="trc-link" href="team-stats?tab=cap&amp;team=${encodeURIComponent(team)}">팀 통계 샐러리캡 탭에서 명단 보기</a></p>`;
    return h;
  }

  const api = { eok1, roomText, teamFor, rows, next, cardHtml };
  root.TeamRecordCap = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
