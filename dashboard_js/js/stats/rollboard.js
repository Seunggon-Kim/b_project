/*
 * 선수 통계 '롤링' 묶음(Savant Rolling Windows 순위표 모양, 2026-12-20)의 순수 함수입니다.
 * 화면(DOM)에는 손대지 않습니다.
 *
 * 한 줄이 선수 한 명이고, wOBA·타율·장타율마다 '최근 N타석'(시즌 마지막 N타석, 투수는 마지막 N타자)·
 * '시즌'·'차이(최근 − 시즌)' 칸을 둡니다. 값은 GET /stats/rolling(rolling_leaderboard, 미리 셈)이고
 * 계산은 선수 분석 '타격 흐름'과 같습니다. 타자는 높을수록, 투수는 낮을수록 좋습니다.
 * 칸 키는 'rl_' 로 시작해 다른 묶음의 칸(woba 등)과 겹치지 않습니다.
 */
(function (root) {
  'use strict';
  const TS = root.TeamStats = root.TeamStats || {};

  const WINDOWS = [50, 100, 250];
  // [키, 이름, 차이 색의 기준 폭(이만큼 차이 나면 가장 진함)]
  const METRICS = [['woba', 'wOBA', 0.1], ['ba', '타율', 0.1], ['slg', '장타율', 0.2]];

  function num(v) {
    if (v === null || v === undefined || v === '') return null;
    const n = Number(v);
    return Number.isFinite(n) ? n : null;
  }

  /** 칸 키 목록입니다: 시즌 타석, 그다음 지표마다 최근·시즌·차이. */
  function keys() {
    const k = ['rl_spa'];
    METRICS.forEach(function (m) { k.push('rl_' + m[0], 'rl_s_' + m[0], 'rl_d_' + m[0]); });
    return k;
  }

  /** 머리글 묶음(table.renderTable opt.groups)입니다. */
  function groups() {
    return [{ label: '', span: 1 }].concat(METRICS.map(function (m) { return { label: m[1], span: 3 }; }));
  }

  /** 칸 정의입니다(표·머리글 설명 창). tab = 'bat' | 'pit', win = 구간. */
  function def(tab, key, win) {
    const pit = tab === 'pit';
    const who = pit ? '상대한 타자' : '타석';
    const good = pit ? '낮을수록 좋습니다.' : '높을수록 좋습니다.';
    if (key === 'rl_spa') {
      return { key: key, label: pit ? '상대 타자' : '타석', kind: 'idx', range: false, better: 'high',
        desc: '시즌 정규시즌 ' + who + ' 수(문자중계 기준)입니다.' };
    }
    const m = METRICS.find(function (x) { return key === 'rl_' + x[0] || key === 'rl_s_' + x[0] || key === 'rl_d_' + x[0]; });
    if (!m) return null;
    const what = pit ? (m[0] === 'ba' ? '피안타율' : m[0] === 'slg' ? '피장타율' : '피wOBA') : m[1];
    const calc = m[0] === 'woba' ? '가중치는 선수 통계와 같습니다.' : m[0] === 'ba' ? '안타 ÷ 타수.' : '루타 ÷ 타수.';
    if (key === 'rl_' + m[0]) {
      return { key: key, label: '최근 ' + win, kind: 'avg3', range: false, better: pit ? 'low' : 'high',
        desc: '시즌 마지막 ' + win + (pit ? '타자' : '타석') + '의 ' + what + '입니다. ' + calc + ' ' + good };
    }
    if (key === 'rl_s_' + m[0]) {
      return { key: key, label: '시즌', kind: 'avg3', range: false, better: pit ? 'low' : 'high',
        desc: '시즌 전체 ' + what + '입니다(문자중계 기준). ' + good };
    }
    return { key: key, label: '차이', kind: 'signed3', range: false, better: pit ? 'low' : 'high',
      desc: '최근 ' + win + ' − 시즌 입니다. ' + (pit ? '− 면 요즘 더 잘 막고 있습니다.' : '+ 면 요즘 더 잘 치고 있습니다.')
        + '\n빨강은 요즘 좋아짐, 파랑은 나빠짐입니다.' };
  }

  /**
   * 롤링 줄입니다. shown = 선수 통계 줄(id·name·team, 최소·팀 고르기로 거른 것),
   * data = { 선수 ID: /stats/rolling 행 }. 그 구간 기록이 없는 선수(타석이 N 보다 적음)는 뺍니다.
   */
  function rows(shown, data) {
    const out = [];
    (shown || []).forEach(function (r) {
      const x = data ? data[String(r.id)] : null;
      if (!x) return;
      const o = Object.assign({}, r, { rl_spa: num(x.s_pa) });
      METRICS.forEach(function (m) {
        const a = num(x[m[0]]), s = num(x['s_' + m[0]]);
        o['rl_' + m[0]] = a;
        o['rl_s_' + m[0]] = s;
        o['rl_d_' + m[0]] = a !== null && s !== null ? a - s : null;
      });
      out.push(o);
    });
    return out;
  }

  /** 차이 칸 색(-1~1, + 가 빨강)입니다. 좋아지면 빨강: 타자는 +, 투수는 − 차이. 다른 칸은 칠하지 않습니다. */
  function heat(tab, key, v) {
    const m = METRICS.find(function (x) { return key === 'rl_d_' + x[0]; });
    if (!m || v === null || v === undefined) return null;
    const h = Math.max(-1, Math.min(1, v / m[2]));
    return tab === 'pit' ? -h : h;
  }

  const api = { WINDOWS, METRICS, keys, groups, def, rows, heat };
  TS.rollboard = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
