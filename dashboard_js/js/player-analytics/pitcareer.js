/*
 * 선수 분석 투수 Standard·Advanced 표의 통산 줄을 만드는 순수 함수입니다(2026-12-30). 화면(DOM)에는 손대지 않습니다.
 *
 * 비율은 평균 내지 않고 합계에서 다시 셉니다. 한 시즌이라도 기록이 비면 그 칸은 '-' 로 두고,
 * 칸 설명에 빈 시즌을 적습니다. 네이버 전환 때 비운 칸은 2026-12-30 에 채워 지금은 빈 시즌이 없습니다.
 * 수집이 시즌을 다시 쓰면 검증을 못 넘은 칸이 다시 비므로 이 처리는 남겨 둡니다.
 */
(function (root) {
  'use strict';
  const PA = root.PlayerAnalytics = root.PlayerAnalytics || {};
  const FT = function () { return root.PlayerAnalytics.futtables; };  // 이닝 읽기·쓰기를 같이 씁니다

  function num(v) {
    if (v === null || v === undefined || v === '') return null;
    const n = Number(v);
    return Number.isFinite(n) ? n : null;
  }
  function esc(s) {
    return String(s).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  }
  function fixed(d) { return function (v) { return v.toFixed(d); }; }
  function pct(v) { return (v * 100).toFixed(1) + '%'; }
  function int(v) { return String(Math.round(v)); }

  const AB = ['tbf', 'bb', 'hbp', 'sh', 'sf'];
  const ab = function (t) { return t.tbf - t.bb - t.hbp - t.sh - t.sf; };
  const SRC = {
    np: 'number_of_pitchers', w: 'wins', l: 'losses', g: 'games', gs: 'games_started', qs: 'quality_start',
    cg: 'complete_game', sho: 'shutout', sv: 'save', hld: 'hold', tbf: 'total_batters_faced', h: 'hits', r: 'run',
    er: 'earned_run', hr: 'home_run', bb: 'base_on_balls', ibb: 'intentional_base_on_balls', hbp: 'hit_by_pitch',
    wp: 'wild_pitch', bk: 'balk', so: 'strikeout', d2: 'double', d3: 'triple', sh: 'sacrifice_bunts', sf: 'sacrifice_fly',
  };
  function sum(key) { return [[key], function (t) { return t[key]; }, int]; }
  /** 분모가 0 이면 null 입니다. */
  function ratio(deps, a, b, fmt) { return [deps, function (t) { return b(t) > 0 ? a(t) / b(t) : null; }, fmt]; }
  function per9(key) { return ratio([key, 'outs'], function (t) { return t[key] * 27; }, function (t) { return t.outs; }, fixed(2)); }
  const tbf = function (t) { return t.tbf; };

  // 머리글 → [쓰는 합계, 계산, 글자 만들기]. 머리글은 player-analytics.html 의 표와 같습니다.
  const CALC = {
    Pitchs: sum('np'), W: sum('w'), L: sum('l'), ERA: per9('er'), G: sum('g'), GS: sum('gs'), QS: sum('qs'),
    CG: sum('cg'), ShO: sum('sho'), SV: sum('sv'), HLD: sum('hld'),
    IP: [['outs'], function (t) { return t.outs; }, function (v) { return FT().ipText(v); }],
    TBF: sum('tbf'), H: sum('h'), R: sum('r'), ER: sum('er'), HR: sum('hr'), BB: sum('bb'), IBB: sum('ibb'),
    HBP: sum('hbp'), WP: sum('wp'), BK: sum('bk'), SO: sum('so'),
    'K/9': per9('so'), 'BB/9': per9('bb'), 'HR/9': per9('hr'),
    'K/BB': ratio(['so', 'bb'], function (t) { return t.so; }, function (t) { return t.bb; }, fixed(2)),
    'K%': ratio(['so', 'tbf'], function (t) { return t.so; }, tbf, pct),
    'BB%': ratio(['bb', 'tbf'], function (t) { return t.bb; }, tbf, pct),
    'K-BB%': ratio(['so', 'bb', 'tbf'], function (t) { return t.so - t.bb; }, tbf, pct),
    AVG: ratio(AB.concat('h'), function (t) { return t.h; }, ab, fixed(3)),
    OBP: ratio(AB.concat('h'), function (t) { return t.h + t.bb + t.hbp; }, function (t) { return t.tbf - t.sh; }, fixed(3)),
    SLG: ratio(AB.concat('h', 'd2', 'd3', 'hr'), function (t) { return t.h + t.d2 + 2 * t.d3 + 3 * t.hr; }, ab, fixed(3)),
    WHIP: ratio(['h', 'bb', 'outs'], function (t) { return (t.h + t.bb) * 3; }, function (t) { return t.outs; }, fixed(2)),
    BABIP: ratio(AB.concat('h', 'hr', 'so'), function (t) { return t.h - t.hr; },
      function (t) { return ab(t) - t.so - t.hr + t.sf; }, fixed(3)),
  };

  /** 시즌 줄을 더합니다. → { t: 합계(빈 시즌은 빼고 더한 값), gaps: 합계 키 → 빈 시즌 목록 } */
  function total(rows) {
    const t = {}, gaps = {};
    const put = function (key, read) {
      t[key] = 0;
      gaps[key] = [];
      rows.forEach(function (r) {
        const v = read(r);
        if (v === null) gaps[key].push(num(r.season)); else t[key] += v;
      });
    };
    Object.keys(SRC).forEach(function (k) { put(k, function (r) { return num(r[SRC[k]]); }); });
    put('outs', function (r) { return FT().outs(r.innings_pitched); });
    return { t: t, gaps: gaps };
  }

  /** 머리글 하나의 통산 칸입니다. → { text, gaps: 빈 시즌(오름차순) } */
  function cell(head, sums) {
    const c = CALC[head];
    if (!c) return { text: '', gaps: [] };
    const gaps = [];
    c[0].forEach(function (k) { sums.gaps[k].forEach(function (y) { if (gaps.indexOf(y) < 0) gaps.push(y); }); });
    gaps.sort(function (a, b) { return a - b; });
    const v = gaps.length ? null : c[1](sums.t);
    return { text: v === null ? '-' : c[2](v), gaps: gaps };
  }

  /** 통산 줄 <tr> 입니다. 시즌 줄이 없으면 빈 글자입니다. Team·Age 는 비웁니다(퓨처스 표와 같은 모양). */
  function rowHtml(heads, rows) {
    if (!rows || !rows.length) return '';
    const sums = total(rows);
    return '<tr class="pa-career">' + heads.map(function (h) {
      if (h === 'Season') return '<td>통산</td>';
      const c = cell(h, sums);
      const tip = c.gaps.length ? ' data-tip="' + esc('통산 ' + h + '\n이 칸의 값이 없는 시즌: ' + c.gaps.join(', ')) + '"' : '';
      return '<td' + tip + '>' + esc(c.text) + '</td>';
    }).join('') + '</tr>';
  }

  const FIRST = 2008;  // 1군 공식 기록 표가 시작하는 시즌입니다
  /** 표 아래 안내 줄입니다. 알릴 것이 없으면 빈 글자입니다. 타자 표도 같이 씁니다. */
  function noteHtml(rows, hasGap) {
    const out = [];
    if ((rows || []).some(function (r) { return num(r.season) === FIRST; })) out.push('통산은 ' + FIRST + ' 시즌부터 더한 기록입니다.');
    if (hasGap) out.push("어느 시즌에 값이 없는 칸은 통산도 '-'로 둡니다.");
    return out.length ? '<p class="pa-career-note">' + out.join(' ') + '</p>' : '';
  }
  function hasGap(heads, rows) {
    const sums = total(rows || []);
    return heads.some(function (h) { return cell(h, sums).gaps.length > 0; });
  }

  const api = { CALC, total, cell, rowHtml, noteHtml, hasGap };
  PA.pitcareer = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
