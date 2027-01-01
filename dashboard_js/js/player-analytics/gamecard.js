/*
 * 투수 게임 카드(2027-01-01)입니다. 게임 로그 표의 Card 단추로 엽니다.
 * 참고: FanGraphs Pitcher Game Cards, TJStats Daily Pitching Summary, Pitcher List Pitcher Performance.
 *
 * 공은 /players/{id}/arsenal(그 시즌 모든 공, 던진 순서), 경기 기록은 /players/{id}/game_log,
 * 측정 치우침은 data/tracking_check.json 입니다. 선구 지표의 분류와 존은 pitchTrend.js·arsenal.js 와 같습니다.
 * html() 까지는 순수 함수이고 open() 만 화면을 만집니다.
 */
(function (root) {
  'use strict';
  const PA = root.PlayerAnalytics = root.PlayerAnalytics || {};
  const IN2CM = 2.54, HALF_ZONE = 17 / 24, BIAS_LIMIT = 3.8;   // 치우침 기준은 tracking_games_calc.py LIMIT(cm)
  const SWING = ['타격', '파울', '헛스윙', '번트파울', '번트헛스윙'], WHIFF = ['헛스윙', '번트헛스윙'];
  const RUN = 5, FEW = 3;                                        // 평균선에 넣는 공 수, '첫 구간 대비 변화'에 필요한 공 수

  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const num = (v) => (v === null || v === undefined || v === '' || !Number.isFinite(Number(v)) ? null : Number(v));
  const mean = (v) => (v.length ? v.reduce((a, b) => a + b, 0) / v.length : null);
  const f1 = (v) => (v === null ? '-' : (Math.round(v * 10) / 10 || 0).toFixed(1));
  const signed = (v) => (Number(f1(v)) > 0 ? '+' : '') + f1(v);
  const pct = (a, b) => (b ? (100 * a / b).toFixed(1) : '-');
  const count = (list, f) => list.filter(f).length;
  const show = (v) => (v === null || v === undefined ? '-' : String(v));
  const isWhiff = (p) => WHIFF.includes(p.pitch_result), isSwing = (p) => SWING.includes(p.pitch_result);
  const isCsw = (p) => isWhiff(p) || p.pitch_result === '스트라이크';
  const inZone = (p) => PA.arsenal.gameZone(p) <= 9;
  const speed = (p) => num(p.speed) || null, rise = (p) => (num(p.pfx_z) === null ? null : p.pfx_z * IN2CM), run = (p) => (num(p.pfx_x) === null ? null : p.pfx_x * IN2CM);
  const avg = (list, f) => mean(list.map(f).filter((v) => v !== null));
  const nameOf = (p) => PA.movement.pitchName(p.pitch_type);
  const swatch = (g) => '<span class="pa-gc-sw" style="background:' + g.color + '"></span>' + esc(g.type);

  /** 그 경기의 공입니다(던진 순서). 같은 날 두 경기에 나왔는데 경기 순번이 없으면(옛 캐시) 나눌 수 없어 비웁니다. */
  function pitchesOf(log, rows, all) {
    const day = (all || []).filter((p) => p.game_date === log.game_date);
    if (day.length && day.every((p) => p.game_no !== undefined && p.game_no !== null)) {
      return day.filter((p) => String(p.game_no) === String(log.game_id).charAt(12));
    }
    return count(rows, (r) => r.game_date === log.game_date) === 1 ? day : [];
  }

  // 치우침 자료에는 옛 구단 이름과 지금 이름이 섞여 있습니다.
  const sameTeam = (a, b) => { const now = (t) => ({ SK: 'SSG', 넥센: '키움' }[t] || t); return now(a) === now(b); };

  /** 그 경기에서 모든 투수의 무브먼트가 함께 치우쳐 측정됐으면 알리는 문장, 아니면 빈 글자입니다. */
  function biasText(track, log) {
    const season = Math.floor(log.game_date / 10000), flow = track && track.seasons && track.seasons[season] && track.seasons[season].flow;
    if (!flow) return '';
    const T = PA.gamelog.teamName, no = Number(String(log.game_id).charAt(12));
    const got = flow.games.rows.filter((r) => r[0] === log.game_date && sameTeam(r[2], T(log.away, season)) && sameTeam(r[3], T(log.home, season)));
    const row = no ? (got.length === 2 ? got[no - 1] : null) : got[0];
    if (!row) return '';
    const part = (inch, label, plus, minus) => {
      const cm = Number(f1(Math.abs(inch * IN2CM)));
      return inch !== null && cm >= BIAS_LIMIT ? [label + ' 무브먼트가 ' + (inch > 0 ? plus : minus) + ' ' + cm.toFixed(1) + 'cm'] : [];
    };
    const parts = part(row[5], '수평', '1루 쪽으로', '3루 쪽으로').concat(part(row[6], '수직', '위로', '아래로'));
    return parts.length ? '이 경기는 모든 투수의 ' + parts.join(', ') + ' 치우쳐 측정됐습니다.' : '';
  }

  function headHtml(player, log, photo) {
    const G = PA.gamelog, season = Math.floor(log.game_date / 10000), d = String(log.game_date), home = log.side === 'H', no = String(log.game_id).charAt(12);
    const own = home ? log.home : log.away, opp = home ? log.away : log.home, logo = (c) => '<img src="../assets/logos/' + esc(c) + '.png" alt="">';
    const age = PA.quicklook.ageParts(player.birthday, new Date(season, Number(d.slice(4, 6)) - 1, Number(d.slice(6))));
    const who = [G.teamName(own, season), PA.movement.handLabel(player.throw), age && age.years + '세'].filter(Boolean).join(', ');
    const what = [home ? '홈' : '원정', log.gs ? '선발' : '구원', log.w ? '승리투수' : log.l ? '패전투수' : log.sv ? '세이브' : log.hld ? '홀드' : '승패 없음'].join(', ');
    return '<div class="pa-gc-head"><img class="pa-gc-photo" src="' + esc(photo) + '" alt="" onerror="this.onerror=null;this.src=\'../assets/player_no_image.svg\'">'
      + '<div><h2 class="pa-gc-name" id="pa-gc-title">' + esc(player.player_name) + '</h2><div class="pa-gc-sub">' + esc(who) + '</div></div>'
      + '<div class="pa-gc-game"><div class="pa-gc-score">' + logo(own) + '<span>' + esc(G.teamName(own, season)) + ' ' + show(home ? log.home_r : log.away_r) + ' : ' + show(home ? log.away_r : log.home_r) + ' ' + esc(G.teamName(opp, season)) + '</span>' + logo(opp) + '</div>'
      + '<div class="pa-gc-sub">' + d.slice(0, 4) + '-' + d.slice(4, 6) + '-' + d.slice(6) + (no === '1' || no === '2' ? ' (' + no + ')' : '') + ' ' + what + '</div></div>'
      + '<button type="button" class="pa-gc-x" aria-label="닫기"><span class="material-symbols-outlined" aria-hidden="true">close</span></button></div>';
  }

  function lineHtml(log, ps) {
    const cells = [['IP', PA.futtables.ipText(log.outs)], ['H', log.h], ['R', log.r], ['ER', log.er], ['HR', log.hr], ['BB', log.bb], ['SO', log.so],
      ['타자', log.tbf], ['투구 수', log.np], ['헛스윙', count(ps, isWhiff)], ['CSW%', pct(count(ps, isCsw), ps.length)]];
    return '<dl class="pa-gc-line">' + cells.map((c) => '<div><dt>' + c[0] + '</dt><dd>' + show(c[1]) + '</dd></div>').join('') + '</dl>';
  }

  /** 좌타·우타 상대 구사율입니다. 막대는 이 경기, 세로선은 시즌입니다. */
  function usageHtml(gs, ps, all) {
    const share = (list, type, side) => { const s = list.filter((p) => p.bat_side === side); return s.length ? 100 * count(s, (p) => nameOf(p) === type) / s.length : 0; };
    const v = gs.map((g) => ['L', 'R'].map((s) => [share(ps, g.type, s), share(all, g.type, s)]));
    const max = Math.max(1, ...v.flat(2)), w = (x) => (x / max * 72).toFixed(1);
    const bar = (g, x, at) => '<div class="pa-gc-bar"><i class="pa-gc-bar-' + at + '" style="' + at + ':0;width:' + w(x[0]) + '%;background:' + g.color + '"></i><u style="' + at + ':' + w(x[1]) + '%"></u>'
      + '<span style="' + at + ':calc(' + w(Math.max(x[0], x[1])) + '% + 8px)">' + x[0].toFixed(0) + '%</span></div>';
    const n = (s) => count(ps, (p) => p.bat_side === s);
    return '<div class="pa-gc-use"><div class="pa-gc-side pa-gc-side--l">좌타 상대 ' + n('L') + '구</div><div></div><div class="pa-gc-side">우타 상대 ' + n('R') + '구</div>'
      + gs.map((g, i) => bar(g, v[i][0], 'right') + '<div class="pa-gc-pt">' + esc(g.type) + '<small>' + g.pct.toFixed(1) + '%</small></div>' + bar(g, v[i][1], 'left')).join('')
      + '</div><p class="pa-gc-key">세로선은 시즌 구사율입니다.</p>';
  }

  /** 그림의 점에 붙는 말풍선입니다. 타자 이름(p.vs)은 타석 기록이 온 뒤에 붙습니다(gamepas.js attach). */
  const tipOf = (p, i) => PA.gamepas.tipText({ no: i + 1, type: nameOf(p), speed: speed(p), rise: rise(p), run: run(p), count: num(p.balls) === null || num(p.strikes) === null ? '' : p.balls + '-' + p.strikes,
    result: p.pitch_result, batter: p.vs, hand: p.bat_side, inning: num(p.inning) });
  const dotAttr = (p, ps) => ' data-i="' + ps.indexOf(p) + '" data-tip="' + esc(tipOf(p, ps.indexOf(p))) + '"';

  /** 무브먼트(cm, 포수 시점)입니다. 점은 이 경기의 투구, 점선 원은 시즌 평균입니다. */
  function moveSvg(gs, ps, all) {
    const C = 200, K = 3, x = (v) => (C + v * K).toFixed(1), y = (v) => (C - v * K).toFixed(1);
    let s = '<svg class="pa-gc-mv" viewBox="14 14 372 372" role="img" aria-label="구종별 무브먼트"><circle class="pa-mv-bg" cx="200" cy="200" r="180"/>';
    [15, 30, 45, 60].forEach((r) => { s += '<circle class="pa-mv-ring' + (r % 30 ? ' pa-mv-ring--minor' : '') + '" cx="200" cy="200" r="' + r * K + '"/><text class="pa-mv-tick" x="204" y="' + (C - r * K + 12) + '">' + r + '</text>'; });
    s += '<path class="pa-mv-axis" d="M20 200H380M200 20V380"/><text class="pa-mv-dir" x="28" y="216">3루 쪽</text><text class="pa-mv-dir" x="372" y="216" text-anchor="end">1루 쪽</text>';
    gs.forEach((g) => {
      const list = all.filter((p) => nameOf(p) === g.type), ax = avg(list, run), az = avg(list, rise);
      if (ax !== null && az !== null) s += '<circle class="pa-gc-avg" data-pt="' + esc(g.type) + '" cx="' + x(ax) + '" cy="' + y(az) + '" r="24" fill="' + g.color + '" stroke="' + g.color + '"/>';
    });
    gs.forEach((g) => g.pitches.forEach((p) => { if (run(p) !== null && rise(p) !== null) s += '<circle class="pa-gc-dot" data-pt="' + esc(g.type) + '"' + dotAttr(p, ps) + ' cx="' + x(run(p)) + '" cy="' + y(rise(p)) + '" r="5" fill="' + g.color + '"/>'; }));
    return s + '</svg>';
  }

  /** 한쪽 타자에게 던진 공의 위치(포수 시점)입니다. 그림 밖 공은 가장자리에 붙입니다. */
  function placeSvg(gs, ps, side) {
    const K = 62, X0 = 150, TOP = 5.2, x = (v) => X0 + v * K, y = (v) => (TOP - v) * K, keep = (v, max) => Math.min(max, Math.max(7, v)).toFixed(1);
    const mine = ps.filter((p) => p.bat_side === side), z = PA.arsenal.zone(mine.length ? mine : ps), H = HALF_ZONE, h = z.top - z.bot;
    let s = '<svg class="pa-gc-loc" viewBox="0 0 300 350" role="img" aria-label="' + (side === 'L' ? '좌타' : '우타') + ' 상대 투구 위치"><rect class="pa-ars-zone" x="' + x(-H).toFixed(1) + '" y="' + y(z.top).toFixed(1) + '" width="' + (2 * H * K).toFixed(1) + '" height="' + (h * K).toFixed(1) + '"/>';
    [1, 2].forEach((i) => { s += '<path class="pa-gc-cell" d="M' + x(-H + i * 2 * H / 3).toFixed(1) + ' ' + y(z.top).toFixed(1) + 'V' + y(z.bot).toFixed(1) + 'M' + x(-H).toFixed(1) + ' ' + y(z.top - i * h / 3).toFixed(1) + 'H' + x(H).toFixed(1) + '"/>'; });
    s += '<path class="pa-ars-plate" d="M' + x(-H).toFixed(1) + ' 326H' + x(H).toFixed(1) + 'V334L150 345L' + x(-H).toFixed(1) + ' 334Z"/>';
    gs.forEach((g) => g.pitches.forEach((p) => { if (p.bat_side === side) s += '<circle class="pa-gc-dot' + (isWhiff(p) ? ' pa-gc-dot--whiff' : '') + '" data-pt="' + esc(g.type) + '"' + dotAttr(p, ps) + ' cx="' + keep(x(Number(p.px)), 293) + '" cy="' + keep(y(Number(p.pz)), 343) + '" r="6" fill="' + g.color + '"/>'; }));
    return s + '</svg>';
  }

  const TYPE_HEAD = [['구종', '구종'], ['투구 수', '추적 기록이 있는 투구의 수'], ['구사율', '이 경기에서 그 구종의 비율(%)'], ['구속(시즌 대비)', '평균 구속(km/h)입니다. 옆의 작은 숫자는 시즌 평균과의 차이입니다.'], ['최고', '최고 구속(km/h)'],
    ['수직', '수직 무브먼트(cm). 클수록 덜 떨어집니다.'], ['수평', '수평 무브먼트(cm). +는 1루 쪽입니다(포수 시점).'], ['Strike%', '볼이 아닌 투구 ÷ 전체 투구 × 100'], ['Zone%', '존 안의 투구 ÷ 전체 투구 × 100. 존 폭은 공 반지름을 더한 20인치입니다.'],
    ['Chase%', '존 밖 투구에 스윙 ÷ 존 밖 투구 × 100'], ['Whiff%', '헛스윙 ÷ 스윙 × 100'], ['CSW%', '(루킹 스트라이크 + 헛스윙) ÷ 전체 투구 × 100']];
  function typeTable(gs, ps, all) {
    const line = (list) => {
      const out = list.filter((p) => !inZone(p));
      return [pct(count(list, (p) => p.pitch_result !== '볼'), list.length), pct(list.length - out.length, list.length), pct(count(out, isSwing), out.length), pct(count(list, isWhiff), count(list, isSwing)), pct(count(list, isCsw), list.length)];
    };
    const tr = (cells) => '<tr><th scope="row">' + cells[0] + '</th>' + cells.slice(1).map((c) => '<td>' + c + '</td>').join('') + '</tr>';
    const body = gs.map((g) => {
      const v = avg(g.pitches, speed), sea = avg(all.filter((p) => nameOf(p) === g.type), speed), d = v === null || sea === null ? null : v - sea, top = g.pitches.map(speed).filter((s) => s !== null);
      const diff = d === null ? '' : '<em class="' + (Number(f1(d)) > 0 ? 'pa-gc-up' : Number(f1(d)) < 0 ? 'pa-gc-down' : '') + '">' + signed(d) + '</em>';
      return tr([swatch(g), g.n, g.pct.toFixed(1), f1(v) + diff, top.length ? Math.max(...top) : '-', f1(avg(g.pitches, rise)), f1(avg(g.pitches, run))].concat(line(g.pitches)));
    }).join('');
    return '<div class="pa-gc-scroll"><table class="pa-gc-table"><thead><tr>' + TYPE_HEAD.map((h) => '<th scope="col" data-tip="' + esc(h[0] + '\n' + h[1]) + '">' + h[0] + '</th>').join('') + '</tr></thead><tbody>'
      + body + tr(['전체', ps.length, '100.0', '', '', '', ''].concat(line(ps))) + '</tbody></table></div>';
  }

  // ---- 투구 순서별 변화 ----
  const FLOW = [['구속', 'km/h', speed], ['수직 무브먼트', 'cm', rise], ['수평 무브먼트', 'cm', run]];
  const PLOT = { left: 36, right: 12, top: 40, high: 112, gap: 60 };   // 제목과 그림 사이를 띄움(evan 2027-01-01)
  const plotBottom = PLOT.top + 3 * PLOT.high + 2 * PLOT.gap;
  /** i 번째(0부터) 공의 가로 자리입니다. */
  function xAt(i, n, w) { return PLOT.left + (n > 1 ? i / (n - 1) : 0.5) * (w - PLOT.left - PLOT.right); }
  /** 이닝 묶음 [{ inning, from, to }] 입니다. 이닝이 없는 응답(옛 캐시)이면 빈 목록입니다. */
  function innings(ps) {
    const out = [];
    if (ps.some((p) => num(p.inning) === null)) return out;
    ps.forEach((p, i) => { const last = out[out.length - 1]; if (last && last.inning === p.inning) last.to = i; else out.push({ inning: p.inning, from: i, to: i }); });
    return out;
  }
  function scaleOf(v) {
    let lo = Math.min(...v), hi = Math.max(...v);
    const step = [2, 5, 10, 20, 50].find((q) => (hi - lo) / q <= 4) || 100;
    lo = Math.floor(lo / step) * step; hi = Math.ceil(hi / step) * step;
    return { lo, hi: hi === lo ? lo + step : hi, step };
  }
  /** gs 는 켜 둔 구종만입니다. 눈금은 켜 둔 공에 맞추고, 모두 끄면 전체 공에 맞춰 빈 그림을 둡니다. */
  function flowSvg(gs, ps, w) {
    const on = ps.filter((p) => gs.some((g) => g.type === nameOf(p))), scaled = on.length ? on : ps;
    const n = ps.length, X = (i) => xAt(i, n, w).toFixed(1), high = plotBottom + 44, inn = innings(ps);
    let s = '<svg class="pa-gc-flow" width="' + w + '" height="' + high + '" viewBox="0 0 ' + w + ' ' + high + '" role="img" aria-label="투구 순서별 구속과 무브먼트">';
    FLOW.forEach((m, k) => {
      const top = PLOT.top + k * (PLOT.high + PLOT.gap), v = scaled.map(m[2]).filter((e) => e !== null);
      s += '<text class="pa-gc-ft" x="0" y="' + (top - 22) + '">' + m[0] + '<tspan class="pa-gc-tick" dx="6">' + m[1] + '</tspan></text>';
      if (!v.length) return;
      const c = scaleOf(v), Y = (e) => (top + PLOT.high - (e - c.lo) / (c.hi - c.lo) * PLOT.high).toFixed(1);
      for (let t = c.lo; t <= c.hi; t += c.step) s += '<path class="pa-gc-grid" d="M' + PLOT.left + ' ' + Y(t) + 'H' + (w - PLOT.right) + '"/><text class="pa-gc-tick" x="' + (PLOT.left - 8) + '" y="' + (Number(Y(t)) + 4) + '" text-anchor="end">' + t + '</text>';
      inn.slice(1).forEach((q) => { s += '<path class="pa-gc-inn" d="M' + xAt(q.from - 0.5, n, w).toFixed(1) + ' ' + top + 'v' + PLOT.high + '"/>'; });
      gs.forEach((g) => {
        const q = ps.map((p, i) => [i, m[2](p), nameOf(p)]).filter((e) => e[1] !== null && e[2] === g.type);
        s += q.map((e) => '<circle cx="' + X(e[0]) + '" cy="' + Y(e[1]) + '" r="' + (w < 500 ? 2.5 : 3.5) + '" fill="' + g.color + '" opacity="0.5"/>').join('');
        if (q.length >= RUN * 2) s += '<path class="pa-gc-run" stroke="' + g.color + '" d="M' + q.slice(RUN - 1).map((e, i) => X(e[0]) + ' ' + Y(mean(q.slice(i, i + RUN).map((z) => z[1])))).join('L') + '"/>';
      });
    });
    const step = n > 60 ? 20 : n > 25 ? 10 : 5;
    for (let i = 1; i <= n; i = i === 1 ? step : i + step) s += '<text class="pa-gc-tick" x="' + X(i - 1) + '" y="' + (plotBottom + 18) + '" text-anchor="middle">' + i + '</text>';
    inn.forEach((q) => {
      const a = q.from ? xAt(q.from - 0.5, n, w) : PLOT.left, b = q.to < n - 1 ? xAt(q.to + 0.5, n, w) : w - PLOT.right;
      if (b - a >= 24) s += '<text class="pa-gc-innt" x="' + ((a + b) / 2).toFixed(1) + '" y="' + (plotBottom + 38) + '" text-anchor="middle">' + q.inning + '회</text>';
    });
    return s + '<path class="pa-gc-at" d="M0 ' + PLOT.top + 'V' + plotBottom + '" visibility="hidden"/></svg>';
  }
  /** 투구 구간 [[시작, 끝)] 입니다. 25구씩(30구 이하 등판은 10구씩), 마지막이 5구 미만이면 앞 구간에 붙입니다. */
  function spans(n) {
    const size = n > 30 ? 25 : 10, out = [];
    for (let i = 0; i < n; i += size) out.push([i, Math.min(n, i + size)]);
    if (out.length > 1 && n - out[out.length - 1][0] < 5) { out.pop(); out[out.length - 1][1] = n; }
    return out;
  }
  function flowTable(gs, ps) {
    const cut = spans(ps.length);
    const rows = gs.map((g) => FLOW.map((m, k) => {
      const v = cut.map((c) => { const q = ps.slice(c[0], c[1]).filter((p) => nameOf(p) === g.type).map(m[2]).filter((e) => e !== null); return { avg: mean(q), n: q.length }; });
      const ok = v.filter((e) => e.n >= FEW);
      return '<tr' + (k ? '' : ' class="pa-gc-first"') + '><th scope="row">' + (k ? '<span class="sr-only">' + esc(g.type) + '</span>' : swatch(g)) + '</th><td>' + m[0] + '</td>'
        + v.map((e) => '<td>' + f1(e.avg) + (k || !e.n ? '' : '<small>' + e.n + '구</small>') + '</td>').join('')
        + '<td>' + (ok.length > 1 ? signed(Number(f1(ok[ok.length - 1].avg)) - Number(f1(ok[0].avg))) : '-') + '</td></tr>';
    }).join('')).join('');
    return '<div class="pa-gc-scroll"><table class="pa-gc-table pa-gc-table--flow"><thead><tr><th scope="col">구종</th><th scope="col">지표</th>'
      + cut.map((c) => '<th scope="col">' + (c[0] + 1) + '~' + c[1] + '구</th>').join('') + '<th scope="col" data-tip="첫 구간 대비 변화\n마지막 구간 평균 - 첫 구간 평균입니다. 그 구종을 ' + FEW + '구 이상 던진 구간만 씁니다.">첫 구간 대비 변화</th></tr></thead><tbody>' + rows + '</tbody></table></div>';
  }
  function pitchText(p, i) {
    return '<b>' + (i + 1) + '구 ' + esc(nameOf(p)) + '</b> ' + (num(p.inning) === null ? '' : p.inning + '회, ') + (p.vs ? esc(p.vs) + ' 상대, ' : '') + show(speed(p)) + 'km/h, 수직 ' + f1(rise(p)) + 'cm, 수평 ' + f1(run(p)) + 'cm'
      + (num(p.balls) === null || num(p.strikes) === null ? '' : ' (' + p.balls + '-' + p.strikes + ', ' + esc(show(p.pitch_result)) + ')');
  }

  /** 카드 안쪽입니다. d = { player, log, pitches(그 경기의 공), all(시즌의 공), photo, load(타석을 받는 함수) } */
  function html(d) {
    const ps = d.pitches, gs = PA.arsenal.groups(ps), sec = (title, note, body, cls) => '<section class="pa-gc-sec' + (cls || '') + '"><h3>' + title + (note ? '<small>' + note + '</small>' : '') + '</h3>' + body + '</section>';
    const part = d.log.np > ps.length ? '<br><b>투구 ' + d.log.np + '개 가운데 추적 기록이 있는 ' + ps.length + '개만 그림과 구종 기록에 들어 있습니다. 헛스윙과 CSW%도 이 투구로만 셌습니다.</b>' : '';
    return headHtml(d.player, d.log, d.photo) + lineHtml(d.log, ps)
      + '<div class="pa-gc-nav" role="group" aria-label="카드 보기"><button type="button" data-pane="sum" aria-pressed="true">경기 요약</button><button type="button" data-pane="bat" aria-pressed="false">타자별 승부</button></div>'
      + '<div data-body="sum"><div class="pa-gc-row">' + sec('구사율', '', usageHtml(gs, ps, d.all))
      + sec('무브먼트', 'cm, 포수 시점', moveSvg(gs, ps, d.all) + '<p class="pa-gc-key">점은 이 경기의 투구, 점선 원은 시즌 평균입니다.<b class="pa-gc-bias"></b></p>') + '</div>'
      + '<div class="pa-gc-row pa-gc-row--loc">' + sec('좌타 상대 위치', '포수 시점', placeSvg(gs, ps, 'L')) + sec('우타 상대 위치', '포수 시점', placeSvg(gs, ps, 'R')) + '</div>'
      + '<p class="pa-gc-key pa-gc-note">테두리가 진한 점은 헛스윙입니다.' + part + '</p>'
      + '<section class="pa-gc-sec pa-gc-order"><div class="pa-gc-bar-head"><h3>투구 순서별 변화</h3><div class="pa-gc-tabs" role="group" aria-label="보기 방식"><button type="button" data-view="chart">그래프</button><button type="button" data-view="table">표</button></div></div>'
      + PA.gamepas.legendHtml(gs.map((g) => g.type)) + '<div class="pa-gc-plot"></div><p class="pa-gc-key pa-gc-read"></p></section>'
      + sec('구종별 기록', '구속 km/h, 수직·수평 무브먼트 cm', typeTable(gs, ps, d.all)) + '</div><div class="pa-gc-sec" data-body="bat" hidden></div>';
  }

  /** '경기 요약'과 '타자별 승부'를 바꿉니다. load 는 타석 기록이고, 실패하면 다시 누를 때 또 받습니다. */
  function mountPanes(box, load, after) {
    const tabs = Array.from(box.querySelectorAll('.pa-gc-nav button')), bat = box.querySelector('[data-body="bat"]');
    let state = '';
    const say = (t) => { bat.innerHTML = '<p class="pa-gb-none" role="status">' + t + '</p>'; };
    async function fill() {
      if (state) return;
      state = 'wait';
      say('타석 기록을 불러오고 있습니다.');
      const pas = await load();
      state = pas ? 'done' : '';
      if (pas) PA.gamepas.mount(bat, pas, after); else say('타석 기록을 불러오지 못했습니다. 잠시 뒤 탭을 다시 눌러 주세요.');
    }
    tabs.forEach((b) => b.addEventListener('click', () => {
      tabs.forEach((t) => t.setAttribute('aria-pressed', String(t === b)));
      box.querySelectorAll('[data-body]').forEach((p) => { p.hidden = p.dataset.body !== b.dataset.pane; });
      if (b.dataset.pane === 'bat') fill(); else root.dispatchEvent(new root.Event('resize'));   // 숨은 동안 창 너비가 바뀌었으면 그래프를 다시 그립니다
    }));
  }

  /** hide 는 끈 구종입니다. { draw, off } 를 돌려줍니다. */
  function mountFlow(box, ps, hide) {
    const groups = PA.arsenal.groups(ps), plot = box.querySelector('.pa-gc-plot'), read = box.querySelector('.pa-gc-read'), tabs = Array.from(box.querySelectorAll('.pa-gc-tabs button'));
    const idle = '선은 같은 구종의 최근 ' + RUN + '구 평균입니다. 그래프에 마우스를 올리거나 손가락을 대면 투구마다 값이 나옵니다. 구종을 누르면 그 투구를 숨기거나 다시 볼 수 있습니다. 무브먼트와 위치 그림도 함께 바뀝니다.';
    let view = 'chart';
    function draw() {
      const gs = groups.filter((g) => !hide.has(g.type));
      tabs.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.view === view)));
      if (view === 'table') {
        plot.innerHTML = flowTable(gs, ps);
        read.textContent = '던진 순서로 나눈 구간 평균입니다. 구속은 km/h, 무브먼트는 cm입니다. \'첫 구간 대비 변화\'는 마지막 구간 평균에서 첫 구간 평균을 뺀 값이고, 그 구종을 ' + FEW + '구 이상 던진 구간만 씁니다.';
        return;
      }
      const w = Math.max(280, Math.floor(plot.clientWidth)), n = ps.length, shown = ps.map((p, i) => i).filter((i) => !hide.has(nameOf(ps[i])));
      plot.innerHTML = flowSvg(gs, ps, w);
      read.textContent = idle;
      const svg = plot.firstChild, at = svg.querySelector('.pa-gc-at');
      const point = (e) => {
        if (!shown.length) return;
        const t = (e.clientX - svg.getBoundingClientRect().left - PLOT.left) / (w - PLOT.left - PLOT.right) * (n - 1);
        const i = shown.reduce((a, b) => (Math.abs(b - t) < Math.abs(a - t) ? b : a));
        at.setAttribute('transform', 'translate(' + xAt(i, n, w).toFixed(1) + ' 0)');
        at.setAttribute('visibility', 'visible');
        read.innerHTML = pitchText(ps[i], i);
      };
      svg.addEventListener('pointermove', point);
      svg.addEventListener('pointerdown', point);
      svg.addEventListener('pointerleave', () => { at.setAttribute('visibility', 'hidden'); read.textContent = idle; });
    }
    tabs.forEach((b) => b.addEventListener('click', () => { view = b.dataset.view; draw(); }));
    draw();
    let wide = plot.clientWidth;
    const resize = () => { if (view === 'chart' && plot.clientWidth && plot.clientWidth !== wide) { wide = plot.clientWidth; draw(); } };
    root.addEventListener('resize', resize);
    return { draw, off: () => root.removeEventListener('resize', resize) };
  }

  function close() {
    const old = root.document.querySelector('dialog.pa-gc');
    if (old) { old.close(); old.remove(); }
  }
  /** 카드를 엽니다. track 은 측정 치우침 자료의 Promise 이고, 늦게 오거나 실패해도 카드는 그대로 보입니다. */
  function open(given, track) {
    close();
    const d = { ...given, pitches: given.pitches.map((p) => ({ ...p })) };   // 타자를 붙일 사본입니다
    // 타석 기록은 카드를 열 때 받아 말풍선에 타자를 붙이고, '타자별 승부' 탭이 같이 씁니다. 실패하면 탭을 누를 때 다시 받습니다.
    let req = null;
    const load = () => {
      req = req || given.load().catch(() => null).then((pas) => {
        if (!pas) req = null;
        else if (PA.gamepas.attach(d.pitches, pas)) box.querySelectorAll('[data-i]').forEach((e) => e.setAttribute('data-tip', tipOf(d.pitches[e.dataset.i], Number(e.dataset.i))));
        return pas;
      });
      return req;
    };
    const box = root.document.createElement('dialog');
    box.className = 'pa-gc';
    box.setAttribute('aria-labelledby', 'pa-gc-title');
    box.innerHTML = html(d);
    root.document.body.append(box);
    box.showModal();
    const hide = new Set(), flow = mountFlow(box, d.pitches, hide);
    // 구종 단추는 두 탭에 있고 상태는 하나입니다. 그림의 공은 감추고, 공 목록과 구성 막대는 흐리게 합니다.
    const paint = () => {
      box.querySelectorAll('[data-key]').forEach((b) => b.setAttribute('aria-pressed', String(!hide.has(b.dataset.key))));
      box.querySelectorAll('[data-pt]').forEach((e) => e.classList.toggle('pa-gc-off', hide.has(e.dataset.pt)));
    };
    mountPanes(box, load, paint);
    load();
    box.addEventListener('click', (e) => {
      const b = e.target.closest('[data-key]');
      if (!b) return;
      if (!hide.delete(b.dataset.key)) hide.add(b.dataset.key);
      flow.draw();
      paint();
    });
    box.addEventListener('close', () => { flow.off(); box.remove(); });
    box.addEventListener('click', (e) => { if (e.target === box || e.target.closest('.pa-gc-x')) box.close(); });
    Promise.resolve(track).then((t) => { const text = biasText(t, d.log); if (text) box.querySelector('.pa-gc-bias').textContent = text; });
  }

  const api = { pitchesOf, biasText, html, usageHtml, typeTable, flowSvg, flowTable, innings, spans, pitchText, open, close };
  PA.gamecard = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
