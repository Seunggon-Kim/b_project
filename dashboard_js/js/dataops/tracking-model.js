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
    x: { name: '수평 무브먼트', unit: 'cm', scale: 2.54, limit: 3.8, plus: '1루 쪽', minus: '3루 쪽', full: 9, shift: 1.5, note: '' },
    z: { name: '수직 무브먼트', unit: 'cm', scale: 2.54, limit: 3.8, plus: '더 솟음', minus: '더 가라앉음', full: 9, shift: 1.5, note: '' },
    v: { name: '구속', unit: 'km/h', scale: 1, limit: 1, plus: '빠름', minus: '느림', full: 2.4, shift: 1.5, note: '구속에는 그 구장에서 던진 투수들의 컨디션도 일부 섞입니다.' },
  };
  const STADIUMS = ['잠실', '고척', '문학', '수원', '대전', '대구', '광주', '사직', '창원'];
  const LOGO = { SSG: 'SK', SK: 'SK', KIA: 'HT', 두산: 'OB', LG: 'LG', 롯데: 'LT', 삼성: 'SS', 한화: 'HH', NC: 'NC', KT: 'KT', 키움: 'WO', 넥센: 'WO' };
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

  function flaggedPitchers(pitchers) { return uniq(recs(pitchers).map(r => r.player_id)).length; }
  function tiles(d) {
    const t = missingTotal(d.missing, d.season), m = lastMonth(d.bias, d.change_date);
    return [
      { name: '위치·무브먼트 누락', value: t.n ? (100 * t.no_loc / t.n).toFixed(2) : '-', unit: '%', note: num(t.no_loc) + '구 / ' + num(t.n) + '구' },
      m ? { name: m.name + '에 치우친 구장', value: String(m.stadiums.length), unit: '곳', note: m.stadiums.join(', ') || '비교한 ' + m.compared + '곳 가운데 없음' }
        : { name: '치우친 구장', value: '-', unit: '', note: '비교할 자료 없음' },
      { name: '최근 이탈 투수', value: String(flaggedPitchers(d.pitchers)), unit: '명', note: '대상 ' + d.pitchers.eligible + '명 가운데' },
      d.change_date ? { name: '측정 기준 변경', value: day(d.change_date), unit: '', note: '공 추적 시작점이 50피트에서 55피트로 바뀐 것으로 추정' }
        : { name: '누락 없는 경기', value: num(t.clean), unit: '경기', note: '전체 ' + num(t.games) + '경기 가운데' },
    ];
  }

  function pitcherRows(pitchers) {
    return recs(pitchers).sort((a, b) => Math.abs(b.diff) / METRICS[b.metric].shift - Math.abs(a.diff) / METRICS[a.metric].shift)
      .map(function (r) {
        const m = METRICS[r.metric], v = x => (x * m.scale).toFixed(1).replace('-', '−');
        return { name: r.name || '이름 없음', team: r.team || '', logo: LOGO[r.team] || null, type: r.pitch_type, metric: m.name,
          base: v(r.base), recent: v(r.recent), diff: text(r.metric, r.diff) + m.unit, last: day(r.last_date), series: r.series, baseValue: r.base };
      });
  }
  /** 경기별 점의 자리입니다. 마지막 셋이 최근 3경기입니다. */
  function spark(series, base, w, h) {
    const lo = Math.min(base, ...series), hi = Math.max(base, ...series), pad = 5;
    const y = v => (hi === lo ? h / 2 : h - pad - (v - lo) / (hi - lo) * (h - 2 * pad));
    return { base: y(base), dots: series.map((v, i) => ({ x: 6 + i * (w - 12) / Math.max(series.length - 1, 1), y: y(v), recent: i >= series.length - 3 })) };
  }

  function parseHash(hash) {
    const m = /^#tracking(?:-(\d{4}))?$/.exec(hash || '');
    return m ? { tab: 'tracking', season: m[1] ? Number(m[1]) : null } : { tab: 'storage', season: null };
  }

  const pitchersNote = (season, eligible, n) => '최근 3경기 평균이 그 앞 경기의 평균에서 크게 벗어난 투수입니다. ' + season + '년 대상 ' + eligible + '명 가운데 ' + n
    + '명입니다. 구장의 공통 차이는 먼저 뺐습니다. 구속은 투수의 컨디션이나 피로에 따라서도 달라지므로 측정 오류로 단정할 수 없습니다.';
  /** 파일(data/tracking_check.json)에서 시즌 하나를 꺼냅니다. 시즌을 비우면 가장 최근 것이고, 없는 시즌은 null 입니다. */
  function pick(file, season) {
    const y = season || Math.max(...Object.keys(file.seasons).map(Number)), one = file.seasons[y];
    return one ? Object.assign({ season: y, missing: file.missing }, one) : null;
  }
  const tabHash = (tab, season) => '#' + tab + (tab === 'tracking' && season ? '-' + season : '');

  D.tracking = { METRICS, recs, over, text, day, num, periods, biasGrid, lastMonth, missingTotal, missingGrid, typeNote, flaggedPitchers, tiles, pitcherRows, spark, parseHash, tabHash, pitchersNote, pick };
})(typeof window !== 'undefined' ? window : globalThis);
