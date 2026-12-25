/*
 * 선수 통계 '예측' 묶음의 '타석·WAR' 보기(2026-12-25)의 순수 함수입니다. 화면(DOM)에는 손대지 않습니다.
 *
 * 한 줄이 선수 한 명이고 값은 GET /stats/war-forecast 입니다. 칸 키는 'fw_' 로 시작합니다.
 * 해마다의 예측은 fw_1·fw_2·fw_3(WAR)이고, 범위와 타석, 가능성은 같은 칸에 작게 적습니다. '군 복무'인 해는
 * 값이 null 이라 정렬하면 맨 아래로 갑니다(stats/table.js sortRows).
 */
(function (root) {
  'use strict';
  const TS = root.TeamStats = root.TeamStats || {};

  // 표 위에 늘 보이는 한 줄입니다.
  const LINE = '100타석 이상 들어섰을 때의 값입니다. 가능성은 그해 100타석 이상 들어설 확률입니다.';
  // 선수 분석의 예측 카드(js/player-analytics/forecast.js)와 같은 말입니다(test/forecast_card.test.js 가 대조).
  const NOTES = [
    LINE,
    '범위는 80% 예측 구간입니다. 실제 값이 10번 중 8번 이 안에 드는 폭입니다.',
    '가능성에는 앞으로의 입대나 해외 진출이 들어 있지 않습니다.',
    '수비 제외 WAR 이라 수비 실력은 반영하지 않습니다. 한 시즌 144경기를 치른다고 보고 계산합니다.',
    '외국인 타자는 재계약 여부에 따라 출전이 크게 달라져 이 예측에 넣지 않습니다.',
  ];

  function keys() { return ['fw_age', 'fw_base', 'fw_1', 'fw_2', 'fw_3']; }

  /** 칸 정의입니다. base 는 마지막 시즌입니다(모르면 null). */
  function def(key, base) {
    const o = { key: key, kind: 'f1', range: false, better: 'high' };
    const year = n => (base ? String(base + n) : '');
    if (key === 'fw_age') return Object.assign(o, { kind: 'idx', label: '나이', better: 'low', desc: `${year(1)}년 나이(연도 − 태어난 연도)입니다.` });
    if (key === 'fw_base') return Object.assign(o, { label: `${year(0)} WAR`, desc: '마지막 시즌의 수비 제외 WAR 기록입니다.' });
    const m = /^fw_([123])$/.exec(key);
    if (!m) return null;
    const n = Number(m[1]);
    return Object.assign(o, {
      label: `${year(n)} 예측`, cls: 'fc-cell', html: r => cellHtml(r, n),
      desc: `${n}년 뒤 WAR 예측과 범위, 예상 타석, 100타석 이상 들어설 가능성입니다. WAR 은 wRC+ 예측과 예상 타석, 포지션·주루로 계산합니다.\n${NOTES[1]}`,
    });
  }

  const f1 = v => TS.columns.fmt(v, 'f1');

  /** '518타석, 가능성 97%' 입니다. 휴대폰에서는 쉼표를 숨기고 두 줄로 나눕니다(css/stats.css .fc-sep·.fc-ch). */
  function volHtml(f) {
    return `${Math.round(f.vol)}타석<span class="fc-sep">, </span><span class="fc-ch">가능성 ${Math.round(f.chance * 100)}%</span>`;
  }

  function cellHtml(r, n) {
    const f = r.fc[n - 1];
    if (!f) return '-';
    if (f.note) return `<span class="fc-away">${TS.table.esc(f.note)}</span>`;
    return `${f1(f.war)} <small class="fc-range">${f1(f.lo)}~${f1(f.hi)}</small><small class="fc-vol">${volHtml(f)}</small>`;
  }

  /** API 응답을 표 줄로 바꿉니다. */
  function rows(data) {
    return ((data && data.players) || []).map(function (p) {
      const o = { id: p.player_id, name: p.name, team: p.team || '', pos: p.pos || '', note: p.note || '',
        fc: p.forecast || [], fw_age: p.age, fw_base: p.base_war };
      [1, 2, 3].forEach(function (n) {
        const f = o.fc[n - 1];
        o['fw_' + n] = f && !f.note ? f.war : null;
      });
      return o;
    });
  }

  function title(st, base, n) {
    const parts = [base ? `${base} 시즌까지의 기록` : ''].concat(st.team || [], st.pos || [], `${n}명`).filter(Boolean);
    return `타자 타석·WAR 예측 (${parts.join(', ')})`;
  }

  /** 제목 옆 ? 단추의 도움말입니다(js/chart-tip.js: 첫 줄이 제목). */
  function helpText() { return ['예측 읽는 법'].concat(NOTES).join('\n'); }

  const api = { LINE, NOTES, keys, def, rows, title, helpText };
  TS.warForecast = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
