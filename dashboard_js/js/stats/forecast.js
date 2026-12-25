/*
 * 선수 통계 타격 탭 '예측' 보기(2026-12-25)의 순수 함수입니다. 화면(DOM)에는 손대지 않습니다.
 *
 * 한 줄이 선수 한 명이고 값은 GET /stats/forecast 입니다. 칸 키는 'fc_' 로 시작합니다.
 * 해마다의 예측은 fc_1·fc_2·fc_3 이고, 범위는 값 옆에 작게 적습니다. '군 복무'인 해는 값이 null 이라
 * 정렬하면 맨 아래로 갑니다(stats/table.js sortRows).
 */
(function (root) {
  'use strict';
  const TS = root.TeamStats = root.TeamStats || {};

  // 선수 분석의 예측 카드(js/player-analytics/forecast.js)와 같은 말입니다(test/forecast_card.test.js 가 대조).
  const NOTES = [
    '그해 100타석 이상 들어섰을 때의 예측입니다. 100타석을 넘긴 타자가 다시 100타석을 넘긴 비율은 1년 뒤 74%, 2년 뒤 64%, 3년 뒤 58%입니다.',
    '범위는 80% 예측 구간입니다. 실제 값이 10번 중 8번 이 안에 드는 폭입니다. wRC+는 한 시즌에 운만으로도 18점쯤 흔들립니다.',
    '그해 타석이 적으면 실제 값은 예측보다 낮은 편입니다.',
  ];

  function keys() { return ['fc_age', 'fc_base', 'fc_1', 'fc_2', 'fc_3']; }

  /** 칸 정의입니다. base 는 마지막 시즌입니다(모르면 null). */
  function def(key, base) {
    const o = { key: key, kind: 'idx', range: false, better: 'high' };
    const year = n => (base ? String(base + n) : '');
    if (key === 'fc_age') return Object.assign(o, { label: '나이', better: 'low', desc: `${year(1)}년 나이(연도 − 태어난 연도)입니다.` });
    if (key === 'fc_base') return Object.assign(o, { label: `${year(0)} wRC+`, desc: '마지막 시즌의 wRC+ 기록입니다. 리그 평균이 100 입니다.' });
    const m = /^fc_([123])$/.exec(key);
    if (!m) return null;
    const n = Number(m[1]);
    return Object.assign(o, {
      label: `${year(n)} 예측`, cls: 'fc-cell', html: r => cellHtml(r, n),
      desc: `${n}년 뒤 wRC+ 예측과 범위입니다. 최근 5년 성적에서 출발해 세 방법(나이 계수, 비슷했던 타자 30명, 회귀)으로 구한 값을 평균했습니다.\n${NOTES[1]}`,
    });
  }

  function cellHtml(r, n) {
    const f = r.fc[n - 1];
    if (!f) return '-';
    if (f.note) return `<span class="fc-away">${TS.table.esc(f.note)}</span>`;
    return `${Math.round(f.wrc)} <small class="fc-range">${Math.round(f.lo)}~${Math.round(f.hi)}</small>`;
  }

  /** API 응답을 표 줄로 바꿉니다. */
  function rows(data) {
    return ((data && data.players) || []).map(function (p) {
      const o = { id: p.player_id, name: p.name, team: p.team || '', pos: p.pos || '', note: p.note || '',
        fc: p.forecast || [], fc_age: p.age, fc_base: p.base_wrc };
      [1, 2, 3].forEach(function (n) {
        const f = o.fc[n - 1];
        o['fc_' + n] = f && !f.note ? f.wrc : null;
      });
      return o;
    });
  }

  function title(st, base, n) {
    const parts = [base ? `${base} 시즌까지의 기록` : ''].concat(st.team || [], st.pos || [], `${n}명`).filter(Boolean);
    return `타자 wRC+ 예측 (${parts.join(', ')})`;
  }

  /** 제목 옆 ? 단추의 도움말입니다(js/chart-tip.js: 첫 줄이 제목). */
  function helpText() { return ['예측 읽는 법'].concat(NOTES).join('\n'); }

  const api = { NOTES, keys, def, rows, title, helpText };
  TS.forecast = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
