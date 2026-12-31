/*
 * '측정 점검' 탭 계산입니다. 화면(DOM)에는 손대지 않습니다.
 * 자료는 ../data/tracking_check.json 이고 무브먼트는 인치로 옵니다. 화면에서는 cm 로 보여 줍니다.
 * 설계: docs/superpowers/specs/2026-12-31-tracking-check-futures-link-design.md
 */
(function (root) {
  'use strict';
  const D = root.DataOps = root.DataOps || {};
  // limit 은 화면에 보이는 값(소수 한 자리)에 대는 표시 기준입니다.
  // 1.5인치(3.81cm)로 가르면 3.8 로 보이는데 표시가 없는 칸이 생깁니다.
  const METRICS = {
    x: { name: '수평 무브먼트', unit: 'cm', scale: 2.54, limit: 3.8, plus: '1루 쪽', minus: '3루 쪽', full: 9, note: '' },
    z: { name: '수직 무브먼트', unit: 'cm', scale: 2.54, limit: 3.8, plus: '더 솟음', minus: '더 가라앉음', full: 9, note: '' },
    v: { name: '구속', unit: 'km/h', scale: 1, limit: 1, plus: '빠름', minus: '느림', full: 2.4, note: '구속에는 그 구장에서 던진 투수들의 컨디션도 일부 섞입니다.' },
  };
  const STADIUMS = ['잠실', '고척', '문학', '수원', '대전', '대구', '광주', '사직', '창원'];
  const COMPARE = 5;       // 한 달에 이만큼은 있어야 구장끼리 비교합니다.

  const recs = t => t.rows.map(r => Object.fromEntries(t.cols.map((c, i) => [c, r[i]])));
  const shown = (m, v) => Math.sign(v) * Math.round(Math.abs(v) * METRICS[m].scale * 10) / 10;
  const over = (m, v) => Math.abs(shown(m, v)) >= METRICS[m].limit;
  function text(m, v) {
    const s = shown(m, v);
    return (s > 0 ? '+' : s < 0 ? '−' : '') + Math.abs(s).toFixed(1);
  }
  const day = d => Math.floor(d / 100) % 100 + '월 ' + d % 100 + '일';
  const order = list => STADIUMS.filter(s => list.includes(s)).concat(list.filter(s => !STADIUMS.includes(s)).sort());
  const uniq = a => Array.from(new Set(a));

  function periodName(p, change) {
    const month = Math.floor(p / 10);
    if (!change || month !== Math.floor(change / 100) % 100) return month + '월';
    return p % 10 ? month + '월 ' + change % 100 + '~31일' : month + '월 1~' + (change % 100 - 1) + '일';
  }
  /** 표의 열입니다. cut 은 측정 기준이 바뀐 자리입니다. */
  function periods(bias, change) {
    return uniq(recs(bias).map(r => r.period)).sort((a, b) => a - b)
      .map(p => ({ id: p, name: periodName(p, change), cut: !!change && p % 10 === 1 }));
  }
  function biasGrid(bias, metric, change) {
    const cols = periods(bias, change), mine = recs(bias).filter(r => r.metric === metric);
    const at = new Map(mine.map(r => [r.stadium + r.period, r]));
    const rows = order(uniq(mine.map(r => r.stadium))).map(s => ({
      stadium: s,
      cells: cols.map(function (c) {
        const r = at.get(s + c.id);
        return r ? { value: r.value, games: r.games, text: text(metric, r.value), over: over(metric, r.value) } : null;
      }),
    }));
    return { cols: cols, rows: rows, cells: mine.length, flagged: mine.filter(r => over(metric, r.value)).length };
  }
  /** 구장 다섯 곳 이상을 비교할 수 있는 마지막 달입니다. 한두 곳뿐인 달은 평균이 0 이라 늘 0 으로 나옵니다. */
  function lastMonth(bias, change) {
    const all = recs(bias);
    const cols = periods(bias, change).map(c => Object.assign({ rows: all.filter(r => r.period === c.id) }, c))
      .filter(c => uniq(c.rows.map(r => r.stadium)).length >= COMPARE);
    const last = cols[cols.length - 1];
    if (!last) return null;
    return { name: last.name, compared: uniq(last.rows.map(r => r.stadium)).length,
      stadiums: order(uniq(last.rows.filter(r => over(r.metric, r.value)).map(r => r.stadium))) };
  }

  function missingTotal(missing, season) {
    const out = { games: 0, clean: 0, n: 0, no_loc: 0, no_type: 0, no_speed: 0 };
    recs(missing).filter(r => r.season === season).forEach(r => Object.keys(out).forEach(k => { out[k] += r[k]; }));
    return out;
  }
  function missingGrid(missing) {
    const all = recs(missing), at = new Map(all.map(r => [r.stadium + r.season, r]));
    const seasons = uniq(all.map(r => r.season)).sort((a, b) => a - b);
    return { seasons: seasons, rows: order(uniq(all.map(r => r.stadium))).map(s => ({
      stadium: s,
      cells: seasons.map(function (y) {
        const r = at.get(s + y);
        if (!r) return null;
        const p = 100 * r.no_loc / r.n;
        return { games: r.games, n: r.n, no_loc: r.no_loc, level: p >= 10 ? 2 : p >= 1 ? 1 : 0,
          text: p >= 99.95 ? '100' : p.toFixed(p >= 10 ? 1 : 2) };
      }),
    })) };
  }
  const num = n => Number(n).toLocaleString('ko-KR');
  function typeNote(t, season) {
    if (!t.no_type && !t.no_speed) return '구종과 구속이 빠진 투구는 ' + season + '년에 없습니다.';
    return season + '년에 구종이 빠진 투구는 ' + num(t.no_type) + '구, 구속이 빠진 투구는 ' + num(t.no_speed) + '구입니다.';
  }

  function tiles(d) {
    const t = missingTotal(d.missing, d.season), m = lastMonth(d.bias, d.change_date);
    return [
      { name: '위치·무브먼트 누락', value: t.n ? (100 * t.no_loc / t.n).toFixed(2) : '-', unit: '%', note: num(t.no_loc) + '구 / ' + num(t.n) + '구' },
      m ? { name: m.name + '에 치우친 구장', value: String(m.stadiums.length), unit: '곳', note: m.stadiums.join(', ') || '비교한 ' + m.compared + '곳 가운데 없음' }
        : { name: '치우친 구장', value: '-', unit: '', note: '비교할 자료 없음' },
      d.change_date ? { name: '측정 기준 변경', value: day(d.change_date), unit: '', note: '공 추적 시작점이 50피트에서 55피트로 바뀐 것으로 추정' }
        : { name: '누락 없는 경기', value: num(t.clean), unit: '경기', note: '전체 ' + num(t.games) + '경기 가운데' },
    ];
  }

  // ---- 경기별 측정 치우침 ----
  const LEAP = Date.UTC(2020, 0, 1), dayNo = d => (Date.UTC(2020, Math.floor(d / 100) % 100 - 1, d % 100) - LEAP) / 864e5;
  /** 구장마다 경기 점(games), 평소 값(levels), 달라진 자리(changes)를 묶습니다. 측정 기준이 바뀐 앞뒤는 견주지 않습니다. */
  function flowRows(flow, metric, change) {
    const games = recs(flow.games), alone = new Set(recs(flow.alone).filter(r => r.metric === metric).map(r => r.at));
    const levels = recs(flow.levels).filter(r => r.metric === metric), side = i => !!change && games[i].date >= change;
    return order(uniq(levels.map(r => r.stadium))).map(function (stadium) {
      const mine = levels.filter(r => r.stadium === stadium), dots = [], changes = [];
      mine.forEach(function (l, i) {
        const before = mine[i - 1];
        if (before && side(before.first) === side(l.first)) {
          changes.push({ kind: 'from', date: games[l.first].date, before: text(metric, before.value), after: text(metric, l.value) });
        }
        for (let k = l.first; k <= l.last; k++) {
          const g = games[k], one = alone.has(k);
          dots.push({ date: g.date, value: g[metric], one: one, tip: [stadium + ' ' + day(g.date), g.away + ' : ' + g.home, text(metric, g[metric]) + 'cm, 투수 ' + g.pitchers + '명'] });
          if (one) changes.push({ kind: 'one', date: g.date, before: text(metric, l.value), after: text(metric, g[metric]) });
        }
      });
      return { stadium: stadium, dots: dots, changes: changes, levels: mine.map(l => ({ from: games[l.first].date, to: games[l.last].date, value: l.value })) };
    });
  }
  /** 모든 구장이 같이 쓰는 가로(날짜)와 세로(cm) 범위입니다. */
  function flowScale(rows, metric) {
    const cm = METRICS[metric].scale, all = rows.flatMap(r => r.dots), v = all.map(d => d.value * cm), x = all.map(d => dayNo(d.date));
    return { cm: cm, x: [Math.min(...x) - 2, Math.max(...x) + 2], y: [Math.min(-7, ...v) - 1, Math.max(7, ...v) + 1] };
  }
  const FLOW = { left: 30, right: 6, pad: 6 };
  const flowX = (s, w) => d => FLOW.left + (dayNo(d) - s.x[0]) / (s.x[1] - s.x[0]) * (w - FLOW.left - FLOW.right);
  /** 달의 첫날 자리입니다. 끝에 붙어 글자가 잘리는 달은 뺍니다. */
  function flowMonths(s, w) {
    const x = flowX(s, w);
    return [4, 5, 6, 7, 8, 9, 10, 11].map(m => ({ name: m + '월', x: x(m * 100 + 1) })).filter(m => m.x >= FLOW.left && m.x <= w - 28);
  }
  /** 구장 한 줄의 그림 자리입니다. w, h 는 그림 크기(px)입니다. */
  function flowPlot(row, s, w, h) {
    const x = flowX(s, w), y = v => FLOW.pad + (s.y[1] - v) / (s.y[1] - s.y[0]) * (h - 2 * FLOW.pad);
    return {
      left: FLOW.left, right: w - FLOW.right,
      ticks: [-20, -10, 0, 10, 20].filter(v => v >= s.y[0] && v <= s.y[1]).map(v => ({ value: v, y: y(v), text: (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v) })),
      dots: row.dots.map(d => ({ x: x(d.date), y: y(d.value * s.cm), one: d.one, tip: d.tip })),
      levels: row.levels.map(l => ({ x1: x(l.from) - 3, x2: x(l.to) + 3, y: y(l.value * s.cm) })),
      marks: row.changes.filter(c => c.kind === 'from').map(c => x(c.date)),
      cut: d => x(d) - 2,
    };
  }
  function flowCount(rows) {
    const all = rows.flatMap(r => r.changes), from = all.filter(c => c.kind === 'from').length;
    return { from: from, one: all.length - from };
  }

  /** 고른 시즌의 앞뒤 시즌입니다. 없으면 null 입니다. */
  function around(seasons, season) {
    const i = seasons.indexOf(season), at = k => (seasons[k] === undefined ? null : seasons[k]);
    return { prev: at(i - 1), next: at(i + 1) };
  }

  function parseHash(hash) {
    const m = /^#tracking(?:-(\d{4}))?$/.exec(hash || '');
    return m ? { tab: 'tracking', season: m[1] ? Number(m[1]) : null } : { tab: 'storage', season: null };
  }

  /** 파일(data/tracking_check.json)에서 시즌 하나를 꺼냅니다. 시즌을 비우면 가장 최근 것이고, 없는 시즌은 null 입니다. */
  function pick(file, season) {
    const y = season || Math.max(...Object.keys(file.seasons).map(Number)), one = file.seasons[y];
    return one ? Object.assign({ season: y, missing: file.missing }, one) : null;
  }
  const tabHash = (tab, season) => '#' + tab + (tab === 'tracking' && season ? '-' + season : '');

  D.tracking = { METRICS, recs, over, text, day, num, periods, biasGrid, lastMonth, missingTotal, missingGrid, typeNote, tiles, flowRows, flowScale, flowMonths, flowPlot, flowCount, around, parseHash, tabHash, pick };
})(typeof window !== 'undefined' ? window : globalThis);
