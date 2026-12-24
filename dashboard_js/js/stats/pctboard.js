/*
 * 선수 통계 '백분위' 묶음(Savant Percentile Rankings 순위표 모양, 2026-12-20)의 순수 함수입니다.
 * 화면(DOM)에는 손대지 않습니다.
 *
 * 한 줄이 선수 한 명이고, 칸마다 그 시즌 비교 대상(고른 '최소' 를 넘는 선수, 팀 고르기와 무관) 가운데
 * 백분위(1~100, 높을수록 좋음)를 둡니다. 회전수·xStat·배럴·타구 속도·익스텐션은 데이터가 없어 두지 않습니다(evan).
 *   투수: Pitching·Fastball·Breaking·Offspeed Run Value(pitch_arsenal_season 구종 가치), K%·BB%(공식 기록),
 *         Whiff%·Chase%(구종 집계의 스윙·존 밖 공), FB Velo(포심 평균 구속, 추적 50구 이상)
 *   타자: Batting Run Value·Chase%·Whiff%(batter_run_value), wOBA·wRC+·OBP·SLG·ISO·BB%·K%(선수 통계와 같은 계산)
 * 칸 키는 'pr_' 로 시작해 다른 묶음의 칸(kpct 등)과 겹치지 않습니다.
 */
(function (root) {
  'use strict';
  const TS = root.TeamStats = root.TeamStats || {};

  // 구종 묶음(Savant, 선수 분석 '구종 묶음' 과 같음): 그 밖은 브레이킹.
  const FASTBALL = ['FF', 'SI', 'FC'];
  const OFFSPEED = ['CH', 'FS'];
  const MIN_TRK = 50;

  const RV_TIP = ' 공마다 볼카운트·주자·아웃별 기대 득점 변화를 더한 값입니다.';
  // [키, 제목, 우열, 설명]
  const DEFS = {
    pit: [
      ['prv', 'Pitching Run Value', 'high', '모든 공의 구종 가치 합(점)입니다. 실점을 막으면 + 입니다.' + RV_TIP],
      ['fbrv', 'Fastball Run Value', 'high', '패스트볼(포심·싱커·커터) 구종 가치 합입니다.' + RV_TIP],
      ['brrv', 'Breaking Run Value', 'high', '브레이킹(슬라이더·커브·스위퍼·슬러브·너클볼 등) 구종 가치 합입니다.' + RV_TIP],
      ['osrv', 'Offspeed Run Value', 'high', '오프스피드(체인지업·스플리터) 구종 가치 합입니다.' + RV_TIP],
      ['kpct', 'K%', 'high', '삼진 ÷ 상대 타자 × 100 입니다.'],
      ['bbpct', 'BB%', 'low', '볼넷 ÷ 상대 타자 × 100 입니다. 낮을수록 좋습니다.'],
      ['whiff', 'Whiff%', 'high', '헛스윙 ÷ 스윙 × 100 입니다.'],
      ['chase', 'Chase%', 'high', '존 밖 공에 스윙 ÷ 존 밖 공 × 100 입니다(O-Swing%). 존은 20인치입니다.'],
      ['velo', 'FB Velo', 'high', '포심 패스트볼 평균 구속(km/h)입니다. 추적된 포심이 50구 이상일 때만 셉니다.'],
    ],
    bat: [
      ['brv', 'Batting Run Value', 'high', '타석에서 상대한 모든 공의 가치 합(점)입니다. 득점을 만들면 + 입니다.' + RV_TIP],
      ['woba', 'wOBA', 'high', '가중 출루율입니다(선수 통계와 같은 계산).'],
      ['wrcp', 'wRC+', 'high', '조정 득점 창출력입니다. 리그 평균 100, 구장 보정.'],
      ['obp', 'OBP', 'high', '출루율입니다.'],
      ['slg', 'SLG', 'high', '장타율입니다.'],
      ['iso', 'ISO', 'high', '순장타율 = SLG − AVG 입니다.'],
      ['bbpct', 'BB%', 'high', '볼넷 ÷ 타석 × 100 입니다.'],
      ['kpct', 'K%', 'low', '삼진 ÷ 타석 × 100 입니다. 낮을수록 좋습니다.'],
      ['chase', 'Chase%', 'low', '존 밖 공에 스윙 ÷ 존 밖 공 × 100 입니다(O-Swing%). 낮을수록 좋습니다.'],
      ['whiff', 'Whiff%', 'low', '헛스윙 ÷ 스윙 × 100 입니다. 낮을수록 좋습니다.'],
    ],
  };

  function num(v) {
    if (v === null || v === undefined || v === '') return null;
    const n = Number(v);
    return Number.isFinite(n) ? n : null;
  }

  /** 칸 키 목록입니다(pr_ 붙음). */
  function keys(tab) { return DEFS[tab === 'pit' ? 'pit' : 'bat'].map(function (d) { return 'pr_' + d[0]; }); }

  /** 칸 정의입니다(표·머리글 설명 창). 백분위는 늘 높을수록 좋아 better 는 'high' 입니다. */
  function def(tab, key) {
    const d = DEFS[tab === 'pit' ? 'pit' : 'bat'].find(function (x) { return 'pr_' + x[0] === key; });
    if (!d) return null;
    return { key: key, label: d[1], kind: 'int', range: false, better: 'high',
      desc: d[1] + ' 백분위입니다. 그 시즌 비교 대상(고른 최소 기준을 넘는 선수) 가운데 몇 % 보다 나은지(1~100, 높을수록 좋음)입니다.\n'
        + d[3] + (d[2] === 'low' ? '\n값이 낮을수록 백분위가 높습니다.' : '') };
  }

  /** /stats/pitch_arsenal 응답(cols + rows)을 투수 ID → 구종 행 목록으로 묶습니다. */
  function byPitcher(ars) {
    const out = {};
    const cols = (ars && ars.cols) || [];
    ((ars && ars.rows) || []).forEach(function (a) {
      const r = {};
      cols.forEach(function (c, i) { r[c] = a[i]; });
      const id = String(r.pitcher_ID);
      (out[id] = out[id] || []).push(r);
    });
    return out;
  }

  function sumRv(list, pick) {
    let s = 0, any = false;
    list.forEach(function (r) {
      if (!pick(r.pitch_code) || !(num(r.rv_n) > 0) || num(r.rv) === null) return;
      s += num(r.rv); any = true;
    });
    return any ? s : null;
  }

  /** 투수 한 명의 원래 값입니다. row = 선수 통계 투수 줄(kpct·bbpct), list = 그 투수의 구종 행. */
  function pitValues(row, list) {
    list = list || [];
    const sum = function (k) { return list.reduce(function (s, r) { return s + (num(r[k]) || 0); }, 0); };
    const sw = sum('sw'), wh = sum('wh'), on = sum('o_n'), osw = sum('o_sw');
    const ff = list.find(function (r) { return r.pitch_code === 'FF'; });
    return {
      prv: sumRv(list, function () { return true; }),
      fbrv: sumRv(list, function (c) { return FASTBALL.indexOf(c) >= 0; }),
      brrv: sumRv(list, function (c) { return FASTBALL.indexOf(c) < 0 && OFFSPEED.indexOf(c) < 0; }),
      osrv: sumRv(list, function (c) { return OFFSPEED.indexOf(c) >= 0; }),
      kpct: num(row.kpct), bbpct: num(row.bbpct),
      whiff: sw > 0 ? 100 * wh / sw : null,
      chase: on > 0 ? 100 * osw / on : null,
      velo: ff && num(ff.n_trk) >= MIN_TRK ? num(ff.speed) : null,
    };
  }

  /** 타자 한 명의 원래 값입니다. row = 선수 통계 타자 줄, x = batter_values 행(없으면 null). */
  function batValues(row, x) {
    x = x || {};
    const sw = num(x.sw), on = num(x.o_n);
    return {
      brv: num(x.rv), woba: num(row.woba), wrcp: num(row.wrcp), obp: num(row.obp), slg: num(row.slg),
      iso: num(row.iso), bbpct: num(row.bbpct), kpct: num(row.kpct),
      chase: on > 0 && num(x.o_sw) !== null ? 100 * num(x.o_sw) / on : null,
      whiff: sw > 0 && num(x.wh) !== null ? 100 * num(x.wh) / sw : null,
    };
  }

  /** 0~100. 'high' 면 값보다 작은 비율, 'low' 면 큰 비율. 같은 값은 절반(선수 분석 percentile.js 와 같음). */
  function percentile(value, sorted, better) {
    if (value === null || value === undefined || !sorted || !sorted.length) return null;
    let lt = 0, eq = 0, gt = 0;
    for (let i = 0; i < sorted.length; i++) {
      if (sorted[i] < value) lt++; else if (sorted[i] > value) gt++; else eq++;
    }
    return Math.round(((better === 'low' ? gt : lt) + eq / 2) / sorted.length * 100 * 1e6) / 1e6;
  }

  /**
   * 백분위 줄입니다. pool = 비교 대상 줄(최소 기준만 거른 것), shown = 보일 줄(팀 고르기까지 거른 것).
   * extra 는 투수면 /stats/pitch_arsenal 응답, 타자면 { 선수 ID: batter_values 행 } 입니다.
   * 돌려주는 줄 = 보일 줄에 pr_키(백분위, 1~100 정수로 반올림) 와 raw(원래 값)를 붙인 것.
   */
  function rows(tab, pool, shown, extra) {
    const defs = DEFS[tab === 'pit' ? 'pit' : 'bat'];
    const ars = tab === 'pit' ? byPitcher(extra) : null;
    const valOf = function (r) {
      return tab === 'pit' ? pitValues(r, ars[String(r.id)]) : batValues(r, extra ? extra[String(r.id)] : null);
    };
    const sorted = {};
    defs.forEach(function (d) { sorted[d[0]] = []; });
    (pool || []).forEach(function (r) {
      const v = valOf(r);
      defs.forEach(function (d) { if (v[d[0]] !== null && Number.isFinite(v[d[0]])) sorted[d[0]].push(v[d[0]]); });
    });
    defs.forEach(function (d) { sorted[d[0]].sort(function (a, b) { return a - b; }); });
    return (shown || []).map(function (r) {
      const v = valOf(r);
      const o = Object.assign({}, r, { raw: v });
      defs.forEach(function (d) {
        const p = percentile(v[d[0]], sorted[d[0]], d[2]);
        // 0 은 쓰지 않습니다(evan 26-12-24). 선수 분석 백분위 카드와 같습니다.
        o['pr_' + d[0]] = p === null ? null : Math.max(1, Math.round(p));
      });
      return o;
    });
  }

  /** 칸 색(-1~1): 50 이 흰색, 100 이 진한 빨강, 0 이 진한 파랑(Savant 색 동그라미). */
  function heat(p) {
    return p === null || p === undefined ? null : (p - 50) / 50;
  }

  const api = { DEFS, FASTBALL, OFFSPEED, MIN_TRK, keys, def, byPitcher, pitValues, batValues, percentile, rows, heat };
  TS.pctboard = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
