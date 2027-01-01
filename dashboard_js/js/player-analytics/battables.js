/*
 * 선수 분석 타자 Standard·Advanced 표(Savant 선수 페이지 Standard·Advanced Batting 모양, 2026-12-20)를
 * 만드는 순수 함수입니다. 화면(DOM)에는 손대지 않습니다.
 *
 * 공식 시즌 기록(player.batter_seasons)에 PBP 보탬 기록(GET /players/:id/bat_extra:
 * 도루·도루 실패·본 공·실책 출루·병살 기회)과 wOBA·wRC+(선수 통계와 같은 계산)를 붙입니다.
 * 공식 기록의 single 칸은 이름과 달리 안타 전체(H)입니다(stats/metrics.js 의 h: 'single').
 * LOB·WO(끝내기)는 기준이 애매해 넣지 않습니다(evan 26-12-20).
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
  /**
   * 그 시즌에 1군 타격 기록이 있는지입니다. 타석(PA)만 보면 안 됩니다: 공식 기록 2017 의 28명은
   * 박스·PBP 가 없는 경기가 있어 타석·희생타·고의4구·병살 칸을 일부러 비워 둡니다
   * (naver_official_stats.py 의 box gap, 틀린 값 대신 빈칸). 그래도 경기·타수·안타는 있습니다(구자욱 2017).
   */
  function played(s) {
    return num(s.plate_appearance) > 0 || num(s.at_bat) > 0 || num(s.games) > 0;
  }
  /** 백분위 기준(100타석)에 쓰는 타석입니다. 비어 있으면 하한값(타수 + 볼넷 + 몸에 맞는 볼)을 씁니다. */
  function paForMin(s) {
    const pa = num(s.plate_appearance);
    if (pa !== null) return pa;
    return (num(s.at_bat) || 0) + (num(s.base_on_balls) || 0) + (num(s.hit_by_pitch) || 0);
  }

  function div(a, b) { return a === null || b === null || !(b > 0) ? null : a / b; }
  /** .347 처럼 앞 0 을 뺀 소수 셋째 자리. 1 이상은 1.032 그대로. */
  function rate(v) {
    if (v === null || !Number.isFinite(v)) return '-';
    const s = v.toFixed(3);
    return s.charAt(0) === '0' ? s.slice(1) : s;
  }
  function int(v) { return v === null ? '-' : String(Math.round(v)); }

  /**
   * 시즌 행 하나의 값들입니다. s = batter_seasons 한 줄, x = bat_extra 한 줄(없으면 null),
   * c = { woba, wrcp }(없으면 null).
   */
  function values(s, x, c) {
    const pa = num(s.plate_appearance), ab = num(s.at_bat);
    const h = num(s.hits) !== null ? num(s.hits) : num(s.single);
    const hr = num(s.home_run), so = num(s.strikeout), bb = num(s.base_on_balls), sf = num(s.sacrifice_fly);
    const tb = num(s.total_bases), hbp = num(s.hit_by_pitch);
    const obp = num(s.on_base_percentage), slg = num(s.slugging_percentage), avg = num(s.batting_average);
    const babipDen = ab === null || so === null || hr === null || sf === null ? null : ab - so - hr + sf;
    return {
      season: num(s.season), team: s.player_team || '-',
      g: num(s.games), pa: pa, ab: ab, r: num(s.run), h: h, b2: num(s.double), b3: num(s.triple), hr: hr,
      rbi: num(s.run_batted_in), bb: bb, so: so, hbp: hbp,
      sb: x ? num(x.sb) : null, cs: x ? num(x.cs) : null,
      avg: avg, obp: obp, slg: slg,
      ops: num(s.on_base_plus_slugging) !== null ? num(s.on_base_plus_slugging) : (obp !== null && slg !== null ? obp + slg : null),
      woba: c ? num(c.woba) : null, wrcp: c ? num(c.wrcp) : null,
      tb: tb, sac: num(s.sacrifice_bunts), sf: sf,
      babip: div(h === null || hr === null ? null : h - hr, babipDen),
      xbh: num(s.extra_base_hits), gidp: num(s.ground_into_double_play),
      gidpo: x ? num(x.gidpo) : null, np: x ? num(x.np) : null,
      ppa: x ? div(num(x.np), num(x.pa)) : null,
      kpa: div(so, pa), hrpa: div(hr, pa), bbk: div(bb, so),
      iso: avg !== null && slg !== null ? slg - avg : div(tb === null || h === null ? null : tb - h, ab),
      roe: x ? num(x.roe) : null, xpa: x ? num(x.pa) : null,
      paMin: paForMin(s),
    };
  }

  // 칸: [키, 제목, 툴팁(정의·계산식), 글자 만들기]
  const PBP = 'PBP 문자중계에서 센 값입니다(공식 기록에 없음).';
  const STD = [
    ['season', 'Season', '시즌', int], ['team', 'Team', '그 시즌 소속', null],
    ['g', 'G', '경기', int], ['pa', 'PA', '타석', int], ['ab', 'AB', '타수', int], ['r', 'R', '득점', int],
    ['h', 'H', '안타', int], ['b2', '2B', '2루타', int], ['b3', '3B', '3루타', int], ['hr', 'HR', '홈런', int],
    ['rbi', 'RBI', '타점', int], ['bb', 'BB', '볼넷(고의4구 포함)', int], ['so', 'SO', '삼진', int],
    ['sb', 'SB', '도루. ' + PBP, int], ['cs', 'CS', '도루 실패. ' + PBP, int],
    ['hbp', 'HBP', '몸에 맞는 볼', int],
    ['avg', 'AVG', '타율 = H ÷ AB', rate], ['obp', 'OBP', '출루율 = (H + BB + HBP) ÷ (AB + BB + HBP + SF)', rate],
    ['slg', 'SLG', '장타율 = 루타 ÷ AB', rate], ['ops', 'OPS', 'OBP + SLG', rate],
    ['woba', 'wOBA', '가중 출루율. 선수 통계와 같은 계산(그 시즌 가중치)', rate],
    ['wrcp', 'wRC+', '조정 득점 창출력. 리그 평균 100, 구장 보정. 선수 통계와 같은 계산', int],
  ];
  const ADV = [
    ['season', 'Season', '시즌', int], ['team', 'Team', '그 시즌 소속', null],
    ['pa', 'PA', '타석', int], ['tb', 'TB', '루타', int], ['sac', 'SAC', '희생번트', int], ['sf', 'SF', '희생플라이', int],
    ['babip', 'BABIP', '인플레이 타율 = (H − HR) ÷ (AB − SO − HR + SF)', rate],
    ['xbh', 'XBH', '장타(2루타 + 3루타 + 홈런)', int], ['gidp', 'GIDP', '병살타', int],
    ['gidpo', 'GIDPO', '병살 기회: 1루 주자가 있고 2아웃 전인 타석. ' + PBP, int],
    ['np', 'NP', '상대한 투구 수(고의 볼 포함). ' + PBP, int],
    ['ppa', 'P/PA', '타석당 본 공 = NP ÷ PBP 타석', rate],
    ['kpa', 'K/PA', 'SO ÷ PA', rate], ['hrpa', 'HR/PA', 'HR ÷ PA', rate], ['bbk', 'BB/K', 'BB ÷ SO', rate],
    ['iso', 'ISO', '순장타율 = SLG − AVG', rate],
    ['roe', 'ROE', '실책으로 출루한 타석. ' + PBP, int],
  ];

  // ---- 백분위 색(투수 Standard·Advanced 표와 같은 모양, evan 26-12-20) ----
  // 그해 100타석 이상 타자와 견줍니다. 우열이 분명한 비율 칸만 칠합니다(BABIP·개수 칸 제외).
  // P/PA 는 리그 전체 값(PBP 보탬 기록)이 없어 칠하지 않습니다. 등급·글자는 percentile.js 를 씁니다.
  const MIN_PA = 100;
  const PCT = { avg: 'high', obp: 'high', slg: 'high', ops: 'high', woba: 'high', wrcp: 'high',
    kpa: 'low', hrpa: 'high', bbk: 'high', iso: 'high' };

  /** 리그 타자 행(/stats/batters)으로 칸별 오름차순 값 목록입니다. calc = 선수 → { woba, wrcp }. */
  function pool(leagueRows, calc) {
    const res = {};
    Object.keys(PCT).forEach(function (k) { res[k] = []; });
    (leagueRows || []).forEach(function (r) {
      if (!(paForMin(r) >= MIN_PA)) return;
      const v = values(r, null, calc ? calc[String(r.player_id)] || null : null);
      Object.keys(PCT).forEach(function (k) { if (v[k] !== null && Number.isFinite(v[k])) res[k].push(v[k]); });
    });
    Object.keys(res).forEach(function (k) { res[k].sort(function (a, b) { return a - b; }); });
    return res;
  }

  /** 시즌 오름차순 값 목록입니다. 타석이 없는 시즌은 뺍니다. extra = bat_extra rows, calc = 시즌 → 선수 → { woba, wrcp }. */
  function build(player, extra, calc) {
    const ex = {};
    (extra || []).forEach(function (x) { ex[num(x.season)] = x; });
    return (player.batter_seasons || [])
      .filter(played)
      .slice().sort(function (a, b) { return num(a.season) - num(b.season); })
      .map(function (s) {
        const y = num(s.season);
        const c = calc && calc[y] ? calc[y][String(player.player_id)] || null : null;
        return values(s, ex[y] || null, c);
      });
  }

  const XKEYS = ['sb', 'cs', 'gidpo', 'np', 'roe', 'xpa'];
  const SUMS = ['g', 'pa', 'ab', 'r', 'h', 'b2', 'b3', 'hr', 'rbi', 'bb', 'so', 'hbp', 'tb', 'sac', 'sf', 'xbh', 'gidp'].concat(XKEYS);

  /**
   * 통산 줄의 값입니다. rows = build 결과, 줄이 없으면 null.
   * 비율은 합계에서 다시 셉니다. 한 시즌이라도 빈 칸은 null 이고 gaps[키] 에 그 시즌을 적습니다.
   * 보탬 기록은 타석·도루가 하나도 없는 시즌이면 줄 자체가 없으므로, 0타석 시즌은 0 으로 셉니다(박해민 2013).
   * wOBA 는 시즌 값을 분모로 되돌려 더합니다. wRC+ 는 시즌마다 리그·구장 보정이 달라 비웁니다(한눈에 보기와 같음).
   */
  function career(rows) {
    if (!rows || !rows.length) return null;
    const t = { season: null, team: '' }, gaps = {};
    const hasX = rows.some(function (r) { return r.np !== null; });
    SUMS.forEach(function (k) {
      gaps[k] = [];
      let s = 0;
      rows.forEach(function (r) {
        if (r[k] !== null) s += r[k];
        else if (!(hasX && r.pa === 0 && XKEYS.indexOf(k) >= 0)) gaps[k].push(r.season);
      });
      t[k] = gaps[k].length ? null : s;
    });
    const plus = function () {
      return [].slice.call(arguments).reduce(function (a, b) { return a === null || b === null ? null : a + b; }, 0);
    };
    const minus = function (a, b) { return a === null || b === null ? null : a - b; };
    const den = plus(t.ab, t.bb, t.hbp, t.sf);
    t.avg = div(t.h, t.ab);
    t.obp = div(plus(t.h, t.bb, t.hbp), den);
    t.slg = div(t.tb, t.ab);
    t.ops = t.obp === null || t.slg === null ? null : t.obp + t.slg;
    t.iso = minus(t.slg, t.avg);
    t.babip = div(minus(t.h, t.hr), minus(plus(t.ab, t.sf), plus(t.so, t.hr)));
    t.ppa = div(t.np, t.xpa);
    t.kpa = div(t.so, t.pa);
    t.hrpa = div(t.hr, t.pa);
    t.bbk = div(t.bb, t.so);
    let top = 0;
    gaps.woba = [];
    rows.forEach(function (r) {
      const d = plus(r.ab, r.bb, r.hbp, r.sf);
      if (d === 0) return;
      if (d === null || r.woba === null) gaps.woba.push(r.season); else top += r.woba * d;
    });
    t.woba = gaps.woba.length ? null : div(top, den);
    t.wrcp = null;
    t.gaps = gaps;
    return t;
  }

  /** 통산 줄 <tr> 입니다. */
  function careerRow(cols, t) {
    return '<tr class="pa-career">' + cols.map(function (c) {
      if (c[0] === 'season') return '<td>통산</td>';
      if (c[0] === 'team') return '<td></td>';
      const gap = t.gaps[c[0]] || [];
      const tip = c[0] === 'wrcp' ? '통산 wRC+\n시즌마다 리그와 구장 보정이 달라 통산은 내지 않습니다.'
        : gap.length ? '통산 ' + c[1] + '\n이 칸의 값이 없는 시즌: ' + gap.join(', ') : '';
      return '<td' + (tip ? ' data-tip="' + esc(tip) + '"' : '') + '>' + esc(c[3](t[c[0]])) + '</td>';
    }).join('') + '</tr>';
  }

  /** 표 HTML 입니다(components.js createTable 과 같은 table-container·table 모양, 칸 제목에 툴팁). */
  function tableHtml(kind, rows, pools, total) {
    const cols = kind === 'adv' ? ADV : STD;
    const P = root.PlayerAnalytics && root.PlayerAnalytics.percentile;
    const head = cols.map(function (c) { return '<th data-tip="' + esc(c[1] + '\n' + c[2]) + '">' + esc(c[1]) + '</th>'; }).join('');
    const body = rows.map(function (v) {
      const pl = pools && P && v.paMin >= MIN_PA ? pools[v.season] : null;
      return '<tr>' + cols.map(function (c) {
        const raw = v[c[0]];
        const txt = esc(c[3] ? c[3](raw) : (raw === null || raw === undefined ? '-' : raw));
        const dir = PCT[c[0]];
        if (pl && dir && raw !== null && raw !== undefined && pl[c[0]] && pl[c[0]].length) {
          const pct = P.percentile(raw, pl[c[0]], dir);
          const t = P.tier(pct);
          if (t) {
            return '<td class="pa-pct pa-pct--' + t + '" data-tip="' + esc('백분위\n그해 ' + P.label(pct) + '\n그해 ' + MIN_PA + '타석 이상 타자 기준')
              + '">' + txt + '</td>';
          }
        }
        return '<td>' + txt + '</td>';
      }).join('') + '</tr>';
    }).join('');
    return '<div class="table-container"><table class="table pa-bat-table"><thead><tr>' + head
      + '</tr></thead><tbody>' + body + (total ? careerRow(cols, total) : '') + '</tbody></table></div>';
  }

  const api = { STD, ADV, MIN_PA, PCT, played, values, build, career, pool, tableHtml, rate };
  PA.battables = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
