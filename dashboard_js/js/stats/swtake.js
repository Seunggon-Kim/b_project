/*
 * 선수 통계 'Swing/Take' 묶음(Savant Swing/Take 순위표 모양, 2026-12-20)의 순수 함수입니다.
 * 화면(DOM)에는 손대지 않습니다.
 *
 * 한 줄이 선수 한 명(연도 '모든 시즌'이면 선수 × 시즌)이고, 공격 존(Heart·Shadow·Chase·Waste)마다
 * 스윙·테이크·합 Run Value 와 전체 스윙·테이크·합을 둡니다. 값은 GET /stats/swing_take(swing_take 표)이고
 * 부호는 그 역할 쪽입니다(투수: 실점을 막으면 +, 타자: 득점을 만들면 +). 칸 키는 'st_' 로 시작합니다.
 */
(function (root) {
  'use strict';
  const TS = root.TeamStats = root.TeamStats || {};

  const ZONES = [['heart', 'Heart', '존 한가운데(존 끝 기준 67% 안)'], ['shadow', 'Shadow', '존 끝 근처(67~133%)'],
    ['chase', 'Chase', '존 밖 조금 먼 곳(133~200%)'], ['waste', 'Waste', '존에서 아주 먼 곳(200% 밖)']];
  // 연도 고르기: 그 시즌 · 모든 시즌(시즌마다 한 줄) · 통산(2016~ 합)
  const YEARS = [['season', '시즌'], ['all', '모든 시즌(나눔)'], ['career', '통산(2016~)']];
  // 구종 고르기: 전체 · 묶음 · 구종 하나
  const PTS = [['', '모든 구종'], ['fb', '패스트볼'], ['br', '브레이킹'], ['os', '오프스피드'],
    ['FF', '포심 패스트볼'], ['SI', '싱커'], ['FC', '커터'], ['SL', '슬라이더'], ['ST', '스위퍼'], ['CU', '커브'],
    ['CH', '체인지업'], ['FS', '스플리터'], ['KN', '너클볼'], ['SV', '슬러브']];
  // 여러 시즌 보기의 최소 타석(투수는 상대 타자)입니다. 시즌마다 규정이 달라 숫자로 고릅니다.
  const MINS = [1, 100, 250, 500, 1000, 2000];

  function num(v) {
    if (v === null || v === undefined || v === '') return null;
    const n = Number(v);
    return Number.isFinite(n) ? n : null;
  }

  function keys() {
    const k = ['st_pa', 'st_n'];
    ZONES.forEach(function (z) { k.push('st_' + z[0] + '_sw', 'st_' + z[0] + '_tk', 'st_' + z[0]); });
    return k.concat(['st_sw', 'st_tk', 'st_all']);
  }

  // 존 묶음(Heart·Shadow·Chase·Waste)과 전체 묶음 앞에 세로선을 긋습니다(sep, evan 26-12-21: 네 존 구분).
  function groups() {
    return [{ label: '', span: 2 }].concat(ZONES.map(function (z) { return { label: z[1], span: 3, sep: true }; }),
      [{ label: '전체', span: 3, sep: true }]);
  }

  function def(tab, key) {
    const pit = tab === 'pit';
    const sign = pit ? '실점을 막으면 + 입니다.' : '득점을 만들면 + 입니다.';
    const base = { key: key, range: false, better: 'high' };
    if (key === 'st_pa') return Object.assign(base, { label: pit ? '상대 타자' : '타석', kind: 'idx', desc: (pit ? '상대 타자' : '타석') + ' 수(공식 기록)입니다.' });
    if (key === 'st_n') return Object.assign(base, { label: '공', kind: 'idx', desc: '위치가 잡힌 공 수입니다(존별 값의 분모).' });
    const m = /^st_(?:(heart|shadow|chase|waste)_)?(sw|tk|all)$/.exec(key) || /^st_(heart|shadow|chase|waste)$/.exec(key);
    if (!m) return null;
    const zone = ZONES.find(function (z) { return z[0] === m[1]; });
    // 칸 제목은 Savant 처럼 Swing·Take, 존 합은 '합계', 전체 합은 Runs 입니다(evan 26-12-20).
    const part = m[2] === 'sw' ? 'Swing' : m[2] === 'tk' ? 'Take' : '합계';
    const where = zone ? zone[1] + '(' + zone[2] + ')' : '모든 존';
    const what = part === 'Swing' ? '타자가 스윙한 공' : part === 'Take' ? '타자가 보낸(스윙하지 않은) 공' : '모든 공';
    return Object.assign(base, { label: part === '합계' && !zone ? 'Runs' : part, kind: 'signed1', sep: m[2] === 'sw',
      desc: where + '에 들어온 ' + what + '의 Run Value 합계(점)입니다. ' + sign
        + '\n공마다 볼카운트·주자·아웃별 기대 득점 변화를 더한 값입니다(Savant Swing/Take).' });
  }

  /** API 응답(cols + rows)을 줄 객체로 바꿉니다. id·name·team·season 과 st_ 칸. */
  function fromApi(res) {
    const cols = (res && res.cols) || [];
    return ((res && res.rows) || []).map(function (a) {
      const r = {};
      cols.forEach(function (c, i) { r[c] = a[i]; });
      const o = { id: String(r.player_id), name: r.name || '', team: r.team || '', season: num(r.season),
        st_pa: num(r.pa), st_n: num(r.n) };
      let sw = 0, tk = 0;
      ZONES.forEach(function (z) {
        const s = num(r[z[0] + '_sw_rv']) || 0, t = num(r[z[0] + '_tk_rv']) || 0;
        o['st_' + z[0] + '_sw'] = s;
        o['st_' + z[0] + '_tk'] = t;
        o['st_' + z[0]] = Math.round((s + t) * 100) / 100;
        sw += s; tk += t;
      });
      o.st_sw = num(r.sw_rv) !== null ? num(r.sw_rv) : sw;
      o.st_tk = num(r.tk_rv) !== null ? num(r.tk_rv) : tk;
      o.st_all = Math.round((o.st_sw + o.st_tk) * 100) / 100;
      return o;
    });
  }

  /** 시즌 하나 보기: 선수 통계 줄(최소·팀으로 거른 것)에 Swing/Take 값을 붙입니다. 값이 없는 선수는 뺍니다. */
  function joinSeason(shown, apiRows) {
    const by = {};
    apiRows.forEach(function (r) { by[r.id] = r; });
    const out = [];
    (shown || []).forEach(function (r) {
      const x = by[String(r.id)];
      if (!x) return;
      const o = Object.assign({}, r);
      Object.keys(x).forEach(function (k) { if (k.indexOf('st_') === 0) o[k] = x[k]; });
      if (o.st_pa === null && r.pa !== undefined) o.st_pa = r.pa;
      out.push(o);
    });
    return out;
  }

  /** 여러 시즌 보기: 팀·최소 타석으로 거릅니다. */
  function filterMulti(rows, team, min) {
    return rows.filter(function (r) {
      if (team && r.team !== team) return false;
      return (r.st_pa || 0) >= (min || 1);
    });
  }

  /**
   * Run Value 칸 색(-1~1): + 빨강, − 파랑. scale 은 그 칸에서 가장 큰 절댓값이라, 칸마다 가장 큰 값이
   * 가장 진합니다(시즌 합은 ±수십 점, 통산은 ±수백 점이라 고정 기준이면 다 진해짐). 없으면 10점.
   */
  function heat(key, v, scale) {
    if (!/^st_(?!pa$|n$)/.test(key) || v === null || v === undefined) return null;
    const s = scale > 0 ? scale : 10;
    return Math.max(-1, Math.min(1, v / s));
  }

  /** 칸마다 가장 큰 절댓값입니다(heat 의 scale). */
  function scales(rows) {
    const out = {};
    keys().forEach(function (k) {
      out[k] = (rows || []).reduce(function (m, r) { return Math.max(m, Math.abs(num(r[k]) || 0)); }, 0);
    });
    return out;
  }

  const api = { ZONES, YEARS, PTS, MINS, keys, groups, def, fromApi, joinSeason, filterMulti, heat, scales };
  TS.swtake = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
