/*
 * 선수 분석 Standard 표의 퓨처스(2군) 보기를 만드는 순수 함수입니다(Savant 마이너리그 표 모양, 2026-12-24).
 * 화면(DOM)에는 손대지 않습니다. 입력은 GET /players/:id/futures 의 batter·pitcher 줄입니다.
 * 자료에 선발 등판(GS)이 없어 GS 칸은 두지 않습니다.
 * 희생플라이(SF)도 없어, 타자 통산 OBP·OPS 는 시즌 OBP 로 SF 를 거꾸로 구해 계산합니다(sfRange). 값이 하나로 정해지지 않으면 비웁니다.
 * 투수 BB%·K% 는 상대 타자 수(TBF)로 나눕니다. TBF 가 빈 시즌은 추정하지 않고 비웁니다(추정하면 K% 가 약 0.5%p 낮게 나옵니다).
 */
(function (root) {
  'use strict';
  const PA = root.PlayerAnalytics = root.PlayerAnalytics || {};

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
  function div(a, b) { return a === null || b === null || !(b > 0) ? null : a / b; }
  function add(a, b) { return a === null || b === null ? null : a + b; }

  /** '10 2/3' → 32(아웃 수). 비었으면 null 입니다. */
  function outs(ip) {
    const m = /^(?:(\d+)(?:\s+|$))?(?:([12])\/3)?$/.exec(String(ip === null || ip === undefined ? '' : ip).trim());
    if (!m || (m[1] === undefined && m[2] === undefined)) return null;
    return Number(m[1] || 0) * 3 + Number(m[2] || 0);
  }
  /** 32 → '10 2/3' */
  function ipText(o) {
    if (o === null || o === undefined) return '-';
    const w = Math.floor(o / 3), f = o % 3;
    return f ? (w ? w + ' ' : '') + f + '/3' : String(w);
  }

  function int(v) { return v === null || v === undefined ? '-' : String(Math.round(v)); }
  function two(v) { return v === null || v === undefined ? '-' : v.toFixed(2); }
  function pct(v) { return v === null || v === undefined ? '-' : (v * 100).toFixed(1) + '%'; }
  /** .347 처럼 앞 0 을 뺀 소수 셋째 자리입니다. */
  function rate(v) {
    if (v === null || v === undefined) return '-';
    const s = (v + 1e-9).toFixed(3);   // .3645 같은 값이 소수 오차로 내려가지 않게 합니다
    return s.charAt(0) === '0' ? s.slice(1) : s;
  }

  // 칸: [키, 제목, 툴팁, 글자 만들기]. 글자 만들기가 null 이면 그대로 씁니다.
  const HEAD = [['season', 'Season', '시즌', null], ['team', 'Team', '그 시즌 퓨처스 소속', null], ['age', 'Age', '시즌 연도 − 태어난 연도', int]];
  const COLS = {
    pitcher: HEAD.concat([
      ['W', 'W', '승', int], ['L', 'L', '패', int], ['ERA', 'ERA', '평균자책점 = ER × 9 ÷ IP', two], ['G', 'G', '경기', int],
      ['SV', 'SV', '세이브', int], ['HLD', 'HLD', '홀드', int], ['outs', 'IP', '이닝', ipText],
      ['TBF', 'TBF', '상대한 타자 수', int], ['H', 'H', '피안타', int],
      ['R', 'R', '실점', int], ['ER', 'ER', '자책점', int], ['HR', 'HR', '피홈런', int], ['BB', 'BB', '볼넷', int],
      ['HBP', 'HBP', '몸에 맞는 볼', int], ['SO', 'SO', '탈삼진', int],
      ['bbpct', 'BB%', '볼넷 비율 = BB ÷ TBF', pct], ['kpct', 'K%', '탈삼진 비율 = SO ÷ TBF', pct],
      ['bb9', 'BB/9', '9이닝당 볼넷 = BB × 9 ÷ IP', two], ['k9', 'K/9', '9이닝당 탈삼진 = SO × 9 ÷ IP', two],
      ['whip', 'WHIP', '이닝당 출루 허용 = (BB + H) ÷ IP', two],
    ]),
    batter: HEAD.concat([
      ['G', 'G', '경기', int], ['PA', 'PA', '타석', int], ['AB', 'AB', '타수', int], ['R', 'R', '득점', int], ['H', 'H', '안타', int],
      ['double_hit', '2B', '2루타', int], ['triple_hit', '3B', '3루타', int], ['HR', 'HR', '홈런', int], ['RBI', 'RBI', '타점', int],
      ['SB', 'SB', '도루', int], ['BB', 'BB', '볼넷', int], ['HBP', 'HBP', '몸에 맞는 볼', int], ['SO', 'SO', '삼진', int],
      ['bbpct', 'BB%', '볼넷 비율 = BB ÷ PA', pct], ['kpct', 'K%', '삼진 비율 = SO ÷ PA', pct],
      ['AVG', 'AVG', '타율 = H ÷ AB', rate],
      ['OBP', 'OBP', '출루율 = (H + BB + HBP) ÷ (AB + BB + HBP + 희생플라이). 희생플라이 기록이 없어 통산 출루율은 시즌 출루율로 그 수를 거꾸로 구해 계산합니다', rate],
      ['SLG', 'SLG', '장타율 = 루타 ÷ AB', rate],
      ['ops', 'OPS', 'OBP + SLG', rate],
    ]),
  };
  const SUMS = {
    pitcher: ['W', 'L', 'G', 'SV', 'HLD', 'outs', 'TBF', 'H', 'R', 'ER', 'HR', 'BB', 'HBP', 'SO'],
    batter: ['G', 'PA', 'AB', 'R', 'H', 'double_hit', 'triple_hit', 'HR', 'RBI', 'SB', 'BB', 'HBP', 'SO'],
  };

  /** a ÷ b 를 소수 셋째 자리에서 반올림한 값 × 1000 입니다(정수 계산이라 소수 오차가 없습니다). */
  function per1000(a, b) { return b > 0 ? Math.floor((2000 * a + b) / (2 * b)) : 0; }

  /**
   * 그 시즌 OBP 와 맞는 희생플라이 수의 범위 [최소, 최대] 입니다. 맞는 수가 없거나 칸이 비면 null 입니다.
   * OBP = (H + BB + HBP) ÷ (AB + BB + HBP + SF) 이고, SF 는 PA − AB − BB − HBP 를 넘지 못합니다.
   */
  function sfRange(r) {
    const on = add(add(r.H, r.BB), r.HBP), base = add(add(r.AB, r.BB), r.HBP);
    if (on === null || base === null || r.PA === null || r.PA < base) return null;
    if (r.OBP === null) return [0, r.PA - base];
    const want = Math.round(r.OBP * 1000), fit = [];
    for (let k = 0; k <= r.PA - base; k++) if (per1000(on, base + k) === want) fit.push(k);
    return fit.length ? [fit[0], fit[fit.length - 1]] : null;
  }

  /** 통산 OBP·OPS 입니다. SF 범위의 양 끝에서 셋째 자리까지 같을 때만 값을 냅니다. */
  function careerObp(rows, t) {
    const sf = rows.map(sfRange), on = add(add(t.H, t.BB), t.HBP), base = add(add(t.AB, t.BB), t.HBP);
    if (on === null || base === null || sf.indexOf(null) >= 0) return { OBP: null, ops: null };
    const ends = [0, 1].map(function (i) { return div(on, base + sf.reduce(function (s, x) { return s + x[i]; }, 0)); });
    const ops = ends.map(function (x) { return add(x, t.SLG); });
    return { OBP: rate(ends[0]) === rate(ends[1]) ? ends[0] : null, ops: rate(ops[0]) === rate(ops[1]) ? ops[0] : null };
  }

  function derive(kind, v) {
    if (kind === 'pitcher') {
      v.whip = div(add(v.BB, v.H), v.outs === null ? null : v.outs / 3);
      v.bb9 = div(v.BB === null ? null : v.BB * 27, v.outs);
      v.k9 = div(v.SO === null ? null : v.SO * 27, v.outs);
      v.bbpct = div(v.BB, v.TBF);
      v.kpct = div(v.SO, v.TBF);
    } else {
      v.ops = add(v.OBP, v.SLG);
      v.bbpct = div(v.BB, v.PA);
      v.kpct = div(v.SO, v.PA);
    }
    return v;
  }

  /** kind = 'pitcher' | 'batter', birthday = 20000615 모양(없으면 null). → { rows, total }, 줄이 없으면 total 은 null. */
  function build(kind, list, birthday) {
    const born = num(String(birthday === null || birthday === undefined ? '' : birthday).slice(0, 4));
    const rows = (list || []).slice().sort(function (a, b) { return num(a.season) - num(b.season); }).map(function (r) {
      const v = { season: num(r.season), team: r.team || '-', age: born ? num(r.season) - born : null };
      if (kind === 'pitcher') { v.outs = outs(r.IP); v.ERA = num(r.ERA); }
      else { v.AVG = num(r.AVG); v.OBP = num(r.OBP); v.SLG = num(r.SLG); }
      SUMS[kind].forEach(function (k) { if (k !== 'outs') v[k] = num(r[k]); });
      return derive(kind, v);
    });
    if (!rows.length) return { rows: rows, total: null };
    const t = { season: '통산', team: '', age: null };
    SUMS[kind].forEach(function (k) { t[k] = rows.reduce(function (s, r) { return add(s, r[k]); }, 0); });
    if (kind === 'pitcher') {
      t.ERA = div(t.ER === null ? null : t.ER * 27, t.outs);
    } else {
      t.AVG = div(t.H, t.AB);
      t.SLG = div(add(add(t.H, t.double_hit), add(t.triple_hit === null ? null : t.triple_hit * 2, t.HR === null ? null : t.HR * 3)), t.AB);
      t.OBP = null;
    }
    derive(kind, t);
    if (kind === 'batter') Object.assign(t, careerObp(rows, t));
    return { rows: rows, total: t };
  }

  /** 표 HTML 입니다(components.js createTable 과 같은 table-container·table 모양, 칸 제목에 툴팁). */
  function tableHtml(kind, model) {
    const cols = COLS[kind];
    const line = function (v, total) {
      return (total ? '<tr class="pa-fut-total">' : '<tr>') + cols.map(function (c) {
        if (total && (c[0] === 'team' || c[0] === 'age')) return '<td></td>';
        const raw = v[c[0]];
        return '<td>' + esc(c[3] ? c[3](raw) : (raw === null || raw === undefined ? '-' : raw)) + '</td>';
      }).join('') + '</tr>';
    };
    return '<div class="table-container"><table class="table pa-bat-table"><thead><tr>'
      + cols.map(function (c) { return '<th data-tip="' + esc(c[1] + '\n' + c[2]) + '">' + esc(c[1]) + '</th>'; }).join('')
      + '</tr></thead><tbody>' + model.rows.map(function (r) { return line(r, false); }).join('')
      + (model.total ? line(model.total, true) : '') + '</tbody></table></div>';
  }

  const api = { COLS, outs, ipText, sfRange, build, tableHtml };
  PA.futtables = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
