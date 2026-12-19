/*
 * 선수 통계 투구 탭 '구종' 묶음의 두 보기(Baseball Savant 모양, 2026-12-19)를 만드는 순수 함수입니다.
 *   구종별 성적(Pitch Arsenal Stats): 한 줄 = 투수 × 구종
 *   구종 구성(Pitch Arsenals): 한 줄 = 투수, 구종마다 한 칸, 리그 평균 대비 빨강·파랑
 * 값은 GET /stats/pitch_arsenal(pitch_arsenal_season)입니다. 화면(DOM)에는 손대지 않습니다.
 * Statcast 타구 칸(xBA·xSLG·xwOBA·Hard Hit%)과 회전수는 데이터에 없어 두지 않습니다(evan).
 */
(function (root) {
  'use strict';
  const TS = root.TeamStats = root.TeamStats || {};

  // 구종 코드 순서·화면 이름·색입니다. 색은 선수 분석 무브먼트(movement.js)와 같은 Savant 색입니다.
  const CODES = ['FF', 'SI', 'FC', 'SL', 'ST', 'CU', 'CH', 'FS', 'KN', 'SV'];
  const NAMES = { FF: '포심', SI: '싱커', FC: '커터', SL: '슬라이더', ST: '스위퍼', CU: '커브',
    CH: '체인지업', FS: '스플리터', KN: '너클볼', SV: '슬러브', OT: '기타' };
  const LONG = Object.assign({}, NAMES, { FF: '포심 패스트볼' });
  const COLORS = { FF: '#D22D49', SI: '#FE9D00', FC: '#933F2C', SL: '#EEE716', ST: '#DDB33A',
    CU: '#00D1ED', CH: '#1DBE3A', FS: '#3BACAC', KN: '#3C44CD', SV: '#93AFD4', OT: '#888888' };
  const VAA_CODES = ['FF', 'SI'];
  const MIN_TRK = 50;          // 구속·무브먼트·VAA·릴리스는 추적된 공이 이만큼 있어야 보입니다.
  const QUAL_PER_GAME = 2.5;   // Savant Qualified: 팀 경기당 그 구종 2.5구

  function num(v) {
    if (v === null || v === undefined || v === '') return null;
    const n = Number(v);
    return Number.isFinite(n) ? n : null;
  }
  function div(a, b) { return b > 0 ? a / b : null; }

  /** 배지 글자색입니다. 밝은 바탕(슬라이더 노랑 등)은 검정, 나머지는 흰색. */
  function textColor(hex) {
    const h = String(hex || '').replace('#', '');
    if (h.length !== 6) return '#fff';
    const r = parseInt(h.slice(0, 2), 16), g = parseInt(h.slice(2, 4), 16), b = parseInt(h.slice(4, 6), 16);
    return (0.299 * r + 0.587 * g + 0.114 * b) > 165 ? '#111' : '#fff';
  }

  /** 응답(cols + rows)을 투수 ID(글자) → { hand, total, by: { 코드: 한 줄(숫자) } } 로 바꿉니다. */
  function index(arsenal) {
    const cols = (arsenal && arsenal.cols) || [];
    const out = {};
    ((arsenal && arsenal.rows) || []).forEach(function (a) {
      const r = {};
      cols.forEach(function (c, i) { r[c] = c === 'pitch_code' || c === 'throws' ? a[i] : num(a[i]); });
      const id = String(a[cols.indexOf('pitcher_ID')]);
      const p = out[id] || (out[id] = { hand: r.throws || null, total: 0, by: {} });
      p.by[r.pitch_code] = r;
      p.total += r.n || 0;
    });
    return out;
  }

  /** 추적 값 하나입니다. 추적된 공이 MIN_TRK 미만이면 null. VAA 는 포심·싱커만. */
  function tracked(r, key, code) {
    if (!r || !(r.n_trk >= MIN_TRK)) return null;
    if (key === 'vaa' && !VAA_CODES.includes(code)) return null;
    return r[key];
  }

  /** Qualified(팀 경기당 2.5구) 기준 공 수입니다. 팀 경기 수를 모르면 null. */
  function qualMin(games) { return games > 0 ? Math.ceil(QUAL_PER_GAME * games) : null; }

  /**
   * 구종별 성적 줄입니다. pitchRows 는 선수 투구 표 줄(id·name·team), w 는 그 시즌 wOBA 가중치.
   * opt: { pt: 구종 코드(빈 값은 전체), mp: 'q'|숫자, mpa: 숫자, gamesOf(team) → 팀 경기 수|null }
   * 정의(선수 분석 '시즌별 구종 추이'·Savant 와 같음): RV/100 = 구종 가치 ÷ 잰 공 × 100,
   * BA = H ÷ AB, Whiff% = 헛스윙 ÷ 스윙, K% = 삼진 ÷ 타석, PutAway% = 2스트라이크 삼진 ÷ 2스트라이크 공.
   */
  function statsRows(pitchRows, arsenal, w, opt) {
    opt = opt || {};
    const ix = index(arsenal);
    const wobaOf = TS.metrics && TS.metrics.wobaOf;
    const out = [];
    (pitchRows || []).forEach(function (pr) {
      const p = ix[String(pr.id)];
      if (!p) return;
      Object.keys(p.by).forEach(function (code) {
        if (opt.pt && code !== opt.pt) return;
        const r = p.by[code];
        const n = r.n || 0;
        if (!(n > 0)) return;
        const games = opt.gamesOf ? opt.gamesOf(pr.team) : null;
        if (opt.mp === 'q') {
          const q = qualMin(games);
          if (q !== null && n < q) return;
        } else if (typeof opt.mp === 'number' && n < opt.mp) return;
        if (opt.mpa && !((r.pa || 0) >= opt.mpa)) return;
        const t = { h: r.h || 0, d2: r.b2 || 0, d3: r.b3 || 0, hr: r.hr || 0, ab: r.ab || 0, bb: r.bb || 0,
          sf: r.sf || 0, hbp: r.hbp || 0 };
        const tb = (r.b1 || 0) + 2 * t.d2 + 3 * t.d3 + 4 * t.hr;
        out.push({
          id: pr.id, name: pr.name, team: pr.team, hand: p.hand, code: code, pitch: NAMES[code] || code,
          color: COLORS[code] || COLORS.OT,
          rv100: r.rv_n > 0 && r.rv !== null ? 100 * r.rv / r.rv_n : null,
          rv: r.rv_n > 0 ? r.rv : null,
          n: n, pct: 100 * n / p.total,
          pa: r.pa, ba: div(t.h, t.ab), slg: div(tb, t.ab),
          woba: wobaOf ? wobaOf(t, w) : null,
          whiff: r.sw > 0 ? 100 * r.wh / r.sw : null,
          kpct: r.pa > 0 ? 100 * r.so / r.pa : null,
          putaway: r.ts_n > 0 ? 100 * r.ts_so / r.ts_n : null,
          kmh: tracked(r, 'speed', code), ivb: tracked(r, 'pfx_z_cm', code), hb: tracked(r, 'pfx_x_cm', code),
          vaa: tracked(r, 'vaa', code), relz: tracked(r, 'rel_z_cm', code), relx: tracked(r, 'rel_x_cm', code),
        });
      });
    });
    return out;
  }

  // 구종 구성 보기의 값 고르기입니다. [키, 이름, 행의 칸]
  const VALS = [['pct', '구사율(%)'], ['kmh', '구속(km/h)'], ['ivb', '수직 무브먼트(cm)'],
    ['hb', '수평 무브먼트(cm)'], ['vaa', 'VAA(°)']];
  const VAL_KEY = { kmh: 'speed', ivb: 'pfx_z_cm', hb: 'pfx_x_cm', vaa: 'vaa' };

  /** 한 투수·한 구종의 구종 구성 값입니다. 구사율은 1구라도 던졌으면, 나머지는 추적 50구 이상. */
  function arsenalValue(p, code, val) {
    const r = p && p.by[code];
    if (!r || !(r.n > 0)) return null;
    if (val === 'pct') return 100 * r.n / p.total;
    return tracked(r, VAL_KEY[val], code);
  }

  /**
   * 칸 칠하기 기준입니다. 구종(수평은 구종 × 손)마다 투수 값의 평균·표준편차(투수마다 한 표, 가중 없음).
   * 수평 무브먼트는 우투·좌투 부호가 반대라 같은 손끼리만 견줍니다.
   */
  function leagueStats(ix, val) {
    const acc = {};
    Object.keys(ix).forEach(function (id) {
      const p = ix[id];
      CODES.forEach(function (code) {
        const v = arsenalValue(p, code, val);
        if (v === null) return;
        const k = val === 'hb' ? code + '|' + (p.hand || '') : code;
        (acc[k] = acc[k] || []).push(v);
      });
    });
    const out = {};
    Object.keys(acc).forEach(function (k) {
      const a = acc[k], m = a.reduce((s, v) => s + v, 0) / a.length;
      const sd = Math.sqrt(a.reduce((s, v) => s + (v - m) * (v - m), 0) / a.length);
      out[k] = { mean: m, sd: sd, n: a.length };
    });
    return out;
  }

  /** 칠하기 값(-1 파랑 ~ +1 빨강)입니다. 평균에서 표준편차 2배 떨어지면 끝 색입니다. */
  function heat(v, st) {
    if (v === null || !st || !(st.sd > 0)) return null;
    const z = (v - st.mean) / st.sd / 2;
    return Math.max(-1, Math.min(1, z));
  }

  /**
   * 구종 구성 줄입니다. opt: { val: VALS 키, hand: ''|'R'|'L' }
   * 줄마다 소문자 구종 코드 칸(ff·si…)에 값, heat 에 칠하기 값을 둡니다. 쓰인 구종(codes)도 돌려줍니다(너클볼·슬러브는 던진 투수가 있을 때만).
   */
  function arsenalRows(pitchRows, arsenal, opt) {
    opt = opt || {};
    const val = VALS.some(v => v[0] === opt.val) ? opt.val : 'pct';
    const ix = index(arsenal);
    const st = leagueStats(ix, val);
    const used = {};
    const rows = [];
    (pitchRows || []).forEach(function (pr) {
      const p = ix[String(pr.id)];
      if (!p || !(p.total > 0)) return;
      if (opt.hand && p.hand !== opt.hand) return;
      const row = { id: pr.id, name: pr.name, team: pr.team, hand: p.hand, n: p.total, heat: {} };
      // 칸 키는 소문자 코드입니다(ff·si…, 주소의 정렬 키가 소문자만 받음).
      CODES.forEach(function (code) {
        const k = code.toLowerCase(), v = arsenalValue(p, code, val);
        row[k] = v;
        if (v !== null) {
          used[code] = true;
          row.heat[k] = heat(v, st[val === 'hb' ? code + '|' + (p.hand || '') : code]);
        }
      });
      rows.push(row);
    });
    const codes = CODES.filter(c => used[c] || !['KN', 'SV'].includes(c));
    return { rows: rows, codes: val === 'vaa' ? codes.filter(c => VAA_CODES.includes(c)) : codes, val: val };
  }

  const api = { CODES, NAMES, LONG, COLORS, VAA_CODES, MIN_TRK, QUAL_PER_GAME, VALS, textColor, index, qualMin,
    statsRows, arsenalValue, leagueStats, heat, arsenalRows };
  TS.arsenal = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
