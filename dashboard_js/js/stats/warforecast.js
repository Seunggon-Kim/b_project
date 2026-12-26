/*
 * 선수 통계 '예측' 묶음의 WAR 보기(2026-12-25)의 순수 함수입니다. 화면(DOM)에는 손대지 않습니다.
 *   TeamStats.warForecast      타격 탭의 '타석·WAR'
 *   TeamStats.pitForecast.SP   투구 탭의 '선발'. RP 는 '구원'
 *
 * 한 줄이 선수 한 명이고 값은 GET /stats/war-forecast 입니다. 칸 키는 'fw_' 로 시작합니다.
 * 해마다의 예측은 fw_1·fw_2·fw_3(WAR)이고, 범위와 타석(이닝), 가능성은 같은 칸에 작게 적습니다. '군 복무'인 해는
 * 값이 null 이라 정렬하면 맨 아래로 갑니다(stats/table.js sortRows).
 */
(function (root) {
  'use strict';
  const TS = root.TeamStats = root.TeamStats || {};

  const BAT_LINE = '100타석 이상 들어섰을 때의 값입니다. 가능성은 그해 100타석 이상 들어설 확률입니다.';
  const PIT_LINE = '30이닝 이상 던졌을 때의 값입니다. 가능성은 그해 30이닝 이상 던질 확률입니다.';
  const RANGE = '범위는 80% 예측 구간입니다. 실제 값이 10번 중 8번 이 안에 드는 폭입니다.';
  const COMMON = [
    RANGE,
    '가능성에는 앞으로의 입대나 해외 진출이 들어 있지 않습니다.',
    '수비 제외 WAR이라 수비 실력은 반영하지 않습니다. 한 시즌 144경기를 치른다고 보고 계산합니다.',
  ];
  // 도움말입니다. 선수 분석의 예측 카드(js/player-analytics/forecast.js)와 같은 말입니다(test/forecast_card.test.js 가 대조).
  const BAT_NOTES = [BAT_LINE].concat(COMMON, '외국인 타자는 재계약 여부에 따라 출전이 크게 달라져 이 예측에 넣지 않습니다.');
  const PIT_NOTES = [PIT_LINE].concat(COMMON, '마지막 시즌에 선발과 구원 가운데 더 많이 던진 역할이 이어진다고 보고 계산합니다.',
    '외국인 투수는 재계약 여부에 따라 등판이 크게 달라져 이 예측에 넣지 않습니다.');

  const f1 = v => TS.columns.fmt(v, 'f1');

  function keys() { return ['fw_age', 'fw_base', 'fw_1', 'fw_2', 'fw_3']; }

  /**
   * 보기 하나를 만듭니다. line 은 표 위에 늘 보이는 한 줄, unit 은 타석 또는 이닝, cell 은 예측 칸의 풀이,
   * role 은 보일 역할(타자는 없음)입니다.
   */
  function view(o) {
    /** 칸 정의입니다. base 는 마지막 시즌입니다(모르면 null). */
    function def(key, base) {
      const d = { key: key, kind: 'f1', range: false, better: 'high' };
      const year = n => (base ? String(base + n) : '');
      if (key === 'fw_age') return Object.assign(d, { kind: 'idx', label: '나이', better: 'low', desc: `${year(1)}년 나이(연도 − 태어난 연도)입니다.` });
      if (key === 'fw_base') return Object.assign(d, { label: `${year(0)} WAR`, desc: '마지막 시즌의 수비 제외 WAR 기록입니다.' });
      const m = /^fw_([123])$/.exec(key);
      if (!m) return null;
      const n = Number(m[1]);
      return Object.assign(d, {
        label: `${year(n)} 예측`, cls: 'fc-cell', html: r => cellHtml(r, n),
        desc: `${n}년 뒤 ${o.cell}\n${RANGE}`,
      });
    }

    /** '518타석, 가능성 97%' 입니다. 휴대폰에서는 쉼표를 숨기고 두 줄로 나눕니다(css/stats.css .fc-sep·.fc-ch). */
    function volHtml(f) {
      return `${Math.round(f.vol)}${o.unit}<span class="fc-sep">, </span><span class="fc-ch">가능성 ${Math.round(f.chance * 100)}%</span>`;
    }

    function cellHtml(r, n) {
      const f = r.fc[n - 1];
      if (!f) return '-';
      if (f.note) return `<span class="fc-away">${TS.table.esc(f.note)}</span>`;
      return `${f1(f.war)} <small class="fc-range">${f1(f.lo)}~${f1(f.hi)}</small><small class="fc-vol">${volHtml(f)}</small>`;
    }

    /** API 응답을 표 줄로 바꿉니다. */
    function rows(data) {
      return ((data && data.players) || []).filter(p => !o.role || p.role === o.role).map(function (p) {
        const r = { id: p.player_id, name: p.name, team: p.team || '', pos: p.pos || '', note: p.note || '',
          fc: p.forecast || [], fw_age: p.age, fw_base: p.base_war };
        [1, 2, 3].forEach(function (n) {
          const f = r.fc[n - 1];
          r['fw_' + n] = f && !f.note ? f.war : null;
        });
        return r;
      });
    }

    function title(st, base, n) {
      const parts = [base ? `${base} 시즌까지의 기록` : ''].concat(st.team || [], st.pos || [], `${n}명`).filter(Boolean);
      return `${o.name} (${parts.join(', ')})`;
    }

    /** 제목 옆 ? 단추의 도움말입니다(js/chart-tip.js: 첫 줄이 제목). */
    function helpText() { return ['예측 읽는 법'].concat(o.notes).join('\n'); }

    return { LINE: o.line, NOTES: o.notes, keys, def, rows, title, helpText };
  }

  TS.warForecast = view({
    name: '타자 타석·WAR 예측', unit: '타석', line: BAT_LINE, notes: BAT_NOTES,
    cell: 'WAR 예측과 범위, 예상 타석, 100타석 이상 들어설 가능성입니다. WAR은 wRC+ 예측과 예상 타석, 포지션·주루로 계산합니다.',
  });
  const PIT = { unit: '이닝', notes: PIT_NOTES,
    cell: 'WAR 예측과 범위, 예상 이닝, 30이닝 이상 던질 가능성입니다. WAR은 비슷했던 투수 50명으로 구한 값과 최근 성적으로 맞춘 식에서 구한 값의 평균입니다.' };
  TS.pitForecast = {
    SP: view(Object.assign({ role: 'SP', name: '선발투수 이닝·WAR 예측', line: PIT_LINE }, PIT)),
    RP: view(Object.assign({ role: 'RP', name: '구원투수 이닝·WAR 예측',
      line: PIT_LINE + ' 구원투수는 선수끼리의 예측 차이가 예측 오차보다 작습니다. 순위보다 범위를 봐 주십시오.' }, PIT)),
  };
  if (typeof module === 'object' && module.exports) module.exports = { warForecast: TS.warForecast, pitForecast: TS.pitForecast };
})(typeof window !== 'undefined' ? window : globalThis);
