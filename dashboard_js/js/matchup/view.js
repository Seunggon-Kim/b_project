/*
 * 상대 전적(타자 대 투수) 화면의 계산과 그리기입니다. HTML 문자열만 만들고 화면(DOM)에는 손대지 않습니다.
 * 고르기와 누르기는 js/matchup/page.js, 값은 GET /matchup 과 /players/:id/opponents(src/routes/matchup.js)입니다.
 *
 * D: { w 가중치, pas 타석, bat·pit 두 선수의 시즌 성적, zt·zb 스트라이크존 }
 */
(function (root) {
  'use strict';
  let D = null;
  const COLOR = { '너클볼': '#3C44CD', '스위퍼': '#DDB33A', '슬러브': '#93AFD4', '싱커': '#FE9D00', '포심 패스트볼': '#D22D49', '체인지업': '#1DBE3A', '커브': '#00D1ED', '커터': '#933F2C', '스플리터': '#3BACAC', '슬라이더': '#EEE716' };
  const HIT = ['1B', '2B', '3B', 'HR'];
  // 화면 상태입니다. yr 시즌, by 기간 나누기, sel 고른 시즌·달·경기, sub 고른 타석, ball 고른 공, col 투구 위치 색 기준입니다.
  const S = { yr: '', by: 'year', view: 'catcher', more: false, sel: '', sub: -1, ball: -1, col: 'res' };
  const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const HAND = { L: '좌', R: '우', S: '양', B: '양' }, handOf = (x, k) => (k === 'b' ? (HAND[x.bat] ? HAND[x.bat] + '타' : '') : (HAND[x.throw] ? HAND[x.throw] + '투' : ''));
  const info = (x, k) => [x.team, handOf(x, k)].filter(Boolean).join(' · ');
  const LOGO = { SSG: 'SK', SK: 'SK', KIA: 'HT', '두산': 'OB', LG: 'LG', '롯데': 'LT', '삼성': 'SS', '한화': 'HH', NC: 'NC', KT: 'KT', '키움': 'WO' };
  const logo = (t) => (LOGO[t] ? '<img src="../assets/logos/' + LOGO[t] + '.png" alt="">' : '');
  const KO = { b: '타자', p: '투수' };
  const r3 = (n, d) => (d > 0 ? (n / d).toFixed(3).replace(/^0/, '') : '-'), pc = (n, d) => (d > 0 ? (n / d * 100).toFixed(1) : '-');
  const zero = () => ({ pa: 0, ab: 0, h: 0, b2: 0, b3: 0, hr: 0, bb: 0, hbp: 0, so: 0, sf: 0, wn: 0 });
  // wOBA 분자(wn)는 타석마다 그해 가중치로 더합니다. 가중치가 없으면 NaN 이 되어 '-' 로 보입니다.
  const WK = ['1B', '2B', '3B', 'HR', 'BB', 'HBP'], wOf = (y) => (D && D.w ? D.w[y] : null);
  const wnOf = (s, y) => { const w = wOf(y); return w ? [s.h - s.b2 - s.b3 - s.hr, s.b2, s.b3, s.hr, s.bb, s.hbp].reduce((a, n, i) => a + n * w[WK[i]], 0) : NaN; };
  function tally(list) {
    const t = zero();
    list.forEach((x) => { t.pa++; const c = x.c, w = wOf(String(x.d).slice(0, 4)); t.wn += w ? (w[c] || 0) : NaN;
      if (!['BB', 'HBP', 'SF', 'SH', 'CI'].includes(c)) t.ab++;
      if (HIT.includes(c)) t.h++;
      const k = { '2B': 'b2', '3B': 'b3', HR: 'hr', BB: 'bb', HBP: 'hbp', SO: 'so', SF: 'sf' }[c]; if (k) t[k]++; });
    return t;
  }
  const addUp = (o) => Object.entries(o).filter(([y]) => !S.yr || y === S.yr).reduce((a, [y, s]) => { const v = { ...s, wn: wnOf(s, y) }; Object.keys(a).forEach((k) => { a[k] += v[k]; }); return a; }, zero());
  const tb = (t) => t.h + t.b2 + 2 * t.b3 + 3 * t.hr, obpD = (t) => t.ab + t.bb + t.hbp + t.sf;
  const ops = (t) => (t.ab > 0 && obpD(t) > 0 ? ((t.h + t.bb + t.hbp) / obpD(t) + tb(t) / t.ab).toFixed(3).replace(/^0/, '') : '-');
  const woba = (t) => (Number.isFinite(t.wn) ? r3(t.wn, obpD(t)) : '-');
  const th = (c) => '<th' + (c === 'wOBA' ? ' title="타격 결과마다 득점 가치를 달리 매긴 출루율입니다. 가중치는 시즌마다 다릅니다."' : '') + '>' + c + '</th>';
  const COLS = ['타석', '타수', '안타', '2루타', '3루타', '홈런', '볼넷', '사구', '삼진', '타율', '출루율', '장타율', 'OPS', 'wOBA'];
  const cells = (t) => [t.pa, t.ab, t.h, t.b2, t.b3, t.hr, t.bb, t.hbp, t.so, r3(t.h, t.ab), r3(t.h + t.bb + t.hbp, obpD(t)), r3(tb(t), t.ab), ops(t), woba(t)].map((v) => '<td>' + v.toLocaleString() + '</td>').join('');
  const head = (first, extra) => '<thead><tr><th>' + first + '</th>' + COLS.map(th).join('') + (extra || '') + '</tr></thead>';
  const cls = (c) => (c === 'HR' ? 'HR' : HIT.includes(c) ? 'H' : c === 'BB' || c === 'HBP' ? 'BB' : c === 'SO' ? 'SO' : '');
  const badge = (x) => '<span class="mu-r ' + cls(x.c) + '">' + esc(x.res) + '</span>';
  const date = (d) => { const s = String(d); return s.slice(0, 4) + '.' + s.slice(4, 6) + '.' + s.slice(6); };
  const group = (list, f) => { const m = new Map(); list.forEach((x) => { const k = f(x); if (!m.has(k)) m.set(k, []); m.get(k).push(x); }); return m; };

  // 기간별 표의 줄입니다. 누르면 아래 카드가 그 시즌·달·경기만 보여 줍니다(S.sel).
  const perRow = (k, text) => '<tr class="per' + (S.sel === k ? ' on' : '') + '" data-k="' + k + '"><td><button type="button" class="mu-y" aria-pressed="' + (S.sel === k) + '">' + text + '</button></td>';
  const perNote = (a, b) => '<p class="mu-note">' + a + ' 누르면 아래 기록이 모두 ' + b + ' 바뀝니다. 한 번 더 누르면 선택이 풀립니다.</p>';
  // 고른 경기 밑에 펼치는 타석 줄입니다. n 은 D.pas 의 순번이고, 누르면 그 타석만 보여 줍니다(S.sub).
  const subOn = (x) => D.pas[S.sub] === x;
  const innOf = (x) => { const same = D.pas.filter((q) => q.g === x.g && q.inn === x.inn); return x.inn + (same.length > 1 ? ' ' + (same.indexOf(x) + 1) + '번째' : ''); };
  // 고른 타석 밑에 펼치는 공 목록입니다. 카운트는 던지기 전이고, 마지막 공에는 타석 설명을 붙입니다.
  const sgn = (v) => (v === null || v === undefined ? '-' : (v > 0.049 ? '+' : '') + (Math.abs(v) < 0.05 ? 0 : v).toFixed(1));
  const boxOf = (t, b) => (t !== null && b !== null && t > b ? [t, b] : [3.5, 1.5]);
  // 공 위치는 피트로 들어 있어 cm 로 바꿉니다. 좌우는 홈플레이트 가운데, 높이는 땅이 0 입니다.
  const CM = 30.48, FT = (v) => (v === null ? null : v * CM), tall = (v) => (v === null ? '-' : (v * CM).toFixed(1));
  const DARK = ['슬라이더', '커브', '싱커', '체인지업', '스위퍼', '슬러브'];
  // 작은 그림의 번호 붙은 공입니다(z 는 그림마다 다른 배율).
  const ball = (i, X, Y, z, t, tip) => { const on = i === S.ball;
    return '<g class="mu-ball" data-ball="' + i + '" data-tip="' + tip + '" opacity="' + (S.ball >= 0 && !on ? 0.3 : 1) + '"><circle cx="' + X.toFixed(1) + '" cy="' + Y.toFixed(1) + '" r="' + +((on ? 13 : 10) * z).toFixed(1) + '" fill="' + (COLOR[t] || '#3b82f6') + '" stroke="' + (on ? 'var(--text-primary)' : 'var(--bg-secondary)') + '" stroke-width="' + (on ? 2.5 : 1) * z + '"/><text x="' + X.toFixed(1) + '" y="' + (Y + 4.5 * z).toFixed(1) + '" text-anchor="middle" font-size="' + 13 * z + '" font-weight="700" fill="' + (DARK.includes(t) ? '#1e293b' : '#fff') + '">' + (i + 1) + '</text></g>'; };
  // 공 목록 옆의 작은 투구 위치 그림입니다. 누른 공(S.ball)은 진하게, 나머지는 흐리게 그립니다.
  function miniMap(x) {
    const f = S.view === 'pitcher' ? -1 : 1, all = pitches([x]), has = x.p.map((p, i) => i).filter((i) => x.p[i][5] !== null && x.p[i][6] !== null);
    if (!has.length) return '<p class="mu-mm-no">이 타석은 투구 위치 기록이 없습니다.</p>';
    const q = x.p[has[has.length - 1]], [t, b] = boxOf(q[9], q[10]), lim = (v, a, z) => Math.max(a, Math.min(z, v)), w = 20 / 12 * 52, y = 262 - t * 52, h = (t - b) * 52, x0 = 150 - w / 2;
    let g = '', out = false; [1, 2].forEach((i) => { g += '<path d="M' + (x0 + w * i / 3) + ' ' + y + 'v' + h + 'M' + x0 + ' ' + (y + h * i / 3) + 'h' + w + '" stroke="var(--text-muted)" stroke-opacity=".35" fill="none"/>'; });
    g += '<rect x="' + x0 + '" y="' + y + '" width="' + w + '" height="' + h + '" fill="none" stroke="var(--text-primary)" stroke-width="1.5"/>';
    has.sort((a, c) => (a === S.ball) - (c === S.ball)).forEach((i) => { const p = x.p[i], rx = 150 + f * p[5] * 52, ry = 262 - p[6] * 52, X = lim(rx, 24, 276), Y = lim(ry, 24, 268); out = out || X !== rx || Y !== ry;
      g += ball(i, X, Y, 1, p[0], tipOf(all[i])); });
    return '<div class="mu-mm"><svg viewBox="10 10 280 272" role="img" aria-label="이 타석의 투구 위치">' + g + '<path d="M106 270H194V274L150 281L106 274Z" fill="var(--bg-tertiary)" stroke="var(--text-muted)" stroke-width=".8"/></svg><p>' + (f < 0 ? '투수' : '포수') + ' 시점 위치 · 숫자는 공 순서' + (out ? '<br>멀리 벗어난 공은 가장자리에 표시' : '') + '</p></div>';
  }
  // 무브먼트 그림은 선수 분석(js/player-analytics/movement.js)의 것을 그대로 씁니다. 그 함수는 인치를 받습니다.
  const mvHas = (p) => p.t && p.mx !== null && p.mx !== undefined && p.mz !== null, mvRow = (p) => ({ pitch_type: p.t, pfx_x: p.mx / 2.54, pfx_z: p.mz / 2.54, speed: p.v });
  const mvTip = (p) => tipOf(p).split('\n').slice(0, 2).concat('상하 ' + sgn(p.mz) + 'cm · 좌우 ' + sgn(p.mx) + 'cm').join('\n');
  function mvmt(all) {
    const M = root.PlayerAnalytics.movement, has = all.filter(mvHas), show = has.filter((p) => !HIDET.has(p.t));
    if (!has.length) return '<div class="mu-msg">고른 공에는 무브먼트 기록이 없습니다. 2016년 6월부터 있습니다.</div>';
    // 평균 점은 그리지 않습니다(evan). 점은 투구 위치 카드와 비슷한 크기이고, 공이 적으면 더 크게 그립니다.
    const rows = show.map(mvRow), few = has.length <= 20; let n = 0;
    // 모두 숨겨도 빈 원은 남깁니다.
    let svg = rows.length ? M.svgHtml(rows, [], S.view, null) : mvBase();
    svg = svg.replace(/<circle class="pa-mv-pt"/g, () => '<circle data-tip="' + mvTip(show[n++]) + '" class="pa-mv-pt"').replace(/<circle class="pa-mv-key-own"[^>]*\/>/, '').replace(/<text class="pa-mv-key"[^>]*>[^<]*<\/text>/, '').replace('0 0 400 412', '0 0 400 400');
    svg = svg.replace(/r="2\.5"/g, few ? 'r="8"' : 'r="5"');
    return '<div class="mu-loc">' + svg + '<div class="mu-lg">' + typeLegend(has) + '</div></div>'
      + '<ul class="mu-note mu-ul"><li>중력 영향을 뺀 움직임입니다. 원 하나가 15cm입니다.</li><li>투구 ' + all.length + '개 중 ' + has.length + '개에 무브먼트 기록이 있습니다.</li><li>구종을 누르면 그 점을 숨기거나 다시 볼 수 있습니다.</li></ul>';
  }
  // 점과 범례를 뺀 바탕 원입니다.
  const mvBase = () => root.PlayerAnalytics.movement.svgHtml([{ pitch_type: '-', pfx_x: 0, pfx_z: 0 }], [], S.view, null).replace(/<circle class="pa-mv-(pt|key-own)"[^>]*\/>/g, '').replace(/<text class="pa-mv-key"[^>]*>[^<]*<\/text>/g, '');
  // 공 목록 옆의 작은 무브먼트 그림입니다. 번호와 강조는 투구 위치 그림과 같습니다.
  function miniMv(x) {
    const all = pitches([x]), f = S.view === 'pitcher' ? -1 : 1, has = x.p.map((p, i) => i).filter((i) => mvHas(all[i]));
    if (!has.length) return '';
    let out = false;
    const g = has.sort((a, c) => (a === S.ball) - (c === S.ball)).map((i) => { const p = all[i], r = Math.hypot(p.mx, p.mz), k = r > 58 ? 58 / r : 1; out = out || k < 1; return ball(i, 200 + f * p.mx * 3 * k, 200 - p.mz * 3 * k, 1.36, p.t, mvTip(p)); }).join('');
    return '<div class="mu-mm">' + mvBase().replace('viewBox="0 0 400 412"', 'viewBox="14 14 372 372"').replace('</svg>', g + '</svg>') + '<p>무브먼트 · 원 하나가 15cm' + (out ? '<br>많이 휜 공은 가장자리에 표시' : '') + '</p></div>';
  }
  const MV = [['상하 무브먼트 (cm)', '중력 영향을 뺀 위아래 움직임입니다. +는 솟는 쪽입니다.'], ['좌우 무브먼트 (cm)', '중력 영향을 뺀 좌우 움직임입니다. 포수 시점이고 +는 1루 쪽입니다.']].map(([t, d]) => [t, ' title="' + d + '"']);
  // 추적 기록(위치·무브먼트)이 하나도 없는 타석은 그 칸과 그림을 빼고 보여 줍니다.
  const traced = (x) => x.p.some((p) => p[5] !== null || (p[8] !== null && p[8] !== undefined));
  const pitRow = (x) => '<tr class="pit"><td colspan="10">' + (x.p.length ? '<div class="mu-pw"><div class="mu-pl"><table class="mu-ps"><thead><tr><th>순서</th><th>카운트</th><th>결과</th><th>구종</th><th class="n">구속 (km/h)</th>' + (traced(x) ? MV.map(([t, d]) => '<th class="n"' + d + '>' + t + '</th>').join('') + '<th class="n">좌우 위치 (cm)</th><th class="n">높이 (cm)</th>' : '') + '</tr></thead><tbody>'
    + x.p.map((p, i) => (traced(x) ? '<tr class="ball' + (i === S.ball ? ' on' : '') + '" data-ball="' + i + '"><td><button type="button" class="mu-y" aria-pressed="' + (i === S.ball) + '">' + (i + 1) + '구</button></td><td>' : '<tr><td>' + (i + 1) + '구</td><td>') + p[3] + '-' + p[4] + '</td><td class="rs">' + esc(p[2]) + (i === x.p.length - 1 && x.desc ? ' · <b>' + esc(x.desc) + '</b>' : '') + '</td><td>' + (p[0] ? '<span class="mu-dot" style="background:' + (COLOR[p[0]] || '#3b82f6') + '"></span>' + esc(p[0]) : '-') + '</td><td class="n">' + (p[1] || '-') + '</td>' + (traced(x) ? '<td class="n">' + sgn(p[8]) + '</td><td class="n">' + sgn(p[7]) + '</td><td class="n">' + sgn(FT(p[5])) + '</td><td class="n">' + tall(p[6]) + '</td>' : '') + '</tr>').join('') + '</tbody></table>' + (traced(x) ? '<p class="mu-pn">좌우 위치는 홈플레이트 가운데부터, 높이는 땅부터 잰 거리입니다. 무브먼트는 중력 영향을 뺀 값입니다. 좌우는 모두 포수가 볼 때 1루 쪽이 +입니다.</p></div><div class="mu-ch">' + miniMap(x) + miniMv(x) + '</div>' : '</div>') + '</div>' : '공 기록이 없습니다.') + '</td></tr>';
  const subRows = (v) => v.map((x) => { const t = tally([x]), on = subOn(x);
    return '<tr class="sub' + (on ? ' on' : '') + '" data-n="' + D.pas.indexOf(x) + '"><td><button type="button" class="mu-y" aria-pressed="' + on + '">' + innOf(x) + '</button></td><td class="l" colspan="2">' + OUTS[x.out] + ' ' + base(x.base) + ' · ' + esc(x.me) + ' ' + x.sm + ':' + x.so + ' ' + esc(x.op) + '</td>'
      + [t.pa, t.ab, t.h, t.hr, t.bb, t.so].map((n) => '<td>' + n + '</td>').join('') + '<td class="l">' + badge(x) + '</td></tr>' + (on ? pitRow(x) : ''); }).join('');
  function period(list) {
    const total = '<tfoot><tr><td>합계</td>';
    if (S.by === 'game') {
      const rows = [...group(list, (x) => x.g).values()].reverse();
      const show = S.more ? rows : rows.slice(0, 12);
      return '<div class="mu-scroll"><table class="mu-t"><thead><tr><th>날짜</th><th class="l">경기</th><th class="l">구장</th><th>타석</th><th>타수</th><th>안타</th><th>홈런</th><th>볼넷</th><th>삼진</th><th class="l">타석 결과</th></tr></thead><tbody>'
        + show.map((v) => { const t = tally(v), a = v[0]; return perRow(a.g, date(a.d)) + '<td class="l">' + esc(a.me) + ' 대 ' + esc(a.op) + '</td><td class="l">' + esc(a.st) + '</td>' + [t.pa, t.ab, t.h, t.hr, t.bb, t.so].map((n) => '<td>' + n + '</td>').join('') + '<td class="l"><span class="mu-rs">' + v.map(badge).join('') + '</span></td></tr>' + (S.sel === a.g ? subRows(v) : ''); }).join('')
        + '</tbody></table></div>' + (rows.length > 12 ? '<button type="button" class="mu-more" id="more">' + (S.more ? '최근 12경기만 보기' : '전체 ' + rows.length + '경기 보기') + '</button>' : '') + '<p class="mu-note">경기를 누르면 타석이, 타석을 누르면 공 하나하나가 펼쳐집니다. 공을 누르면 두 그림에서 그 공만 진하게 보여 줍니다. 아래 기록도 누른 경기나 타석으로 바뀝니다. 한 번 더 누르면 접힙니다. 타석의 점수는 마지막 공을 던지기 전 기준입니다.</p>';
    }
    const m = S.by === 'year' ? group(list, (x) => String(x.d).slice(0, 4)) : group(list, (x) => String(x.d).slice(4, 6));
    const keys = [...m.keys()].sort(); if (S.by === 'year') keys.reverse();
    return '<div class="mu-scroll"><table class="mu-t">' + head(S.by === 'year' ? '시즌' : '월') + '<tbody>'
      + keys.map((k) => (S.by === 'month' ? perRow(k, Number(k) + '월') : S.yr ? '<tr><td>' + k + '</td>' : perRow(k, k)) + cells(tally(m.get(k))) + '</tr>').join('') + '</tbody>' + total + cells(tally(list)) + '</tr></tfoot></table></div>' + (S.by === 'month' ? perNote('달을', '그달 기록으로') : S.yr ? '' : perNote('시즌을', '그 시즌으로'));
  }
  function pitches(list) {
    const all = [];
    list.forEach((x) => x.p.forEach((p, i) => all.push({ t: p[0], v: p[1], r: p[2], x: p[5], z: p[6], mx: p[7], mz: p[8], zt: p[9], zb: p[10], d: x.d, b: p[3], s: p[4], end: i === x.p.length - 1 ? x : null })));
    return all;
  }
  const SW = ['타격', '파울', '헛스윙', '번트파울', '번트헛스윙'], kind = (p) => (p.r === '타격' && p.end ? (HIT.includes(p.end.c) ? 'hit' : 'out') : /헛스윙/.test(p.r) ? 'whiff' : /파울/.test(p.r) ? 'foul' : p.r === '스트라이크' ? 'strike' : p.r === '볼' ? 'ball' : 'etc');
  const avg = (v, k) => { const h = v.filter((p) => p[k] !== null && p[k] !== undefined); return h.length ? sgn(h.reduce((s, p) => s + p[k], 0) / h.length) : '-'; };
  function types(all) {
    const typed = all.filter((p) => p.t), mv = typed.some((p) => p.mz !== null && p.mz !== undefined), m = [...group(typed, (p) => p.t)].sort((a, b) => b[1].length - a[1].length);
    return '<div class="mu-scroll"><table class="mu-t mu-ty"><thead><tr><th>구종</th><th>공</th><th>비율(%)</th><th>평균 구속(km/h)</th>' + (mv ? MV.map(([t, d]) => '<th' + d + '>' + t.replace(' 무브먼트 ', '') + '</th>').join('') : '') + '<th>스윙(%)</th><th>헛스윙/스윙(%)</th><th>타수</th><th>안타</th><th>홈런</th><th>타율</th><th>장타율</th></tr></thead><tbody>'
      + m.map(([t, v]) => { const sp = v.filter((p) => p.v > 0), sw = v.filter((p) => SW.includes(p.r)).length, wh = v.filter((p) => /헛스윙/.test(p.r)).length, a = tally(v.filter((p) => p.end).map((p) => p.end));
        return '<tr><td><span class="mu-dot" style="background:' + (COLOR[t] || '#3b82f6') + '"></span>' + esc(t) + '</td>' + [v.length, pc(v.length, typed.length), sp.length ? (sp.reduce((s, p) => s + p.v, 0) / sp.length).toFixed(1) : '-', ...(mv ? [avg(v, 'mz'), avg(v, 'mx')] : []), pc(sw, v.length), pc(wh, sw), a.ab, a.h, a.hr, r3(a.h, a.ab), r3(tb(a), a.ab)].map((x) => '<td>' + x + '</td>').join('') + '</tr>'; }).join('')
      + '</tbody></table></div><p class="mu-note">' + (mv ? '상하와 좌우는 중력 영향을 뺀 평균 무브먼트입니다. 상하 +는 솟는 쪽, 좌우 +는 포수가 볼 때 1루 쪽입니다. ' : '') + '타율과 장타율은 그 구종으로 끝난 타석의 기록입니다.' + (all.length > typed.length ? ' 구종이 기록되지 않은 공 ' + (all.length - typed.length) + '개는 뺐습니다.' : '') + '</p>';
  }
  function situ(list) {
    const rows = [['주자 없음', (x) => x.base === ''], ['주자 있음', (x) => x.base !== ''], ['득점권(주자 2·3루)', (x) => /[23]/.test(x.base)], ['2사', (x) => x.out === 2], ['2스트라이크에서 끝난 타석', (x) => x.p.length && x.p[x.p.length - 1][4] === 2]];
    return '<div class="mu-scroll"><table class="mu-t"><thead><tr><th>상황</th>' + ['타석', '타수', '안타', '홈런', '볼넷', '삼진', '타율', 'OPS', 'wOBA'].map(th).join('') + '</tr></thead><tbody>'
      + rows.map(([n, f]) => { const t = tally(list.filter(f)); return '<tr><td>' + n + '</td>' + [t.pa, t.ab, t.h, t.hr, t.bb, t.so, r3(t.h, t.ab), ops(t), woba(t)].map((v) => '<td>' + v + '</td>').join('') + '</tr>'; }).join('') + '</tbody></table></div>';
  }
  // 점의 말풍선: 일자 / 던지기 전 카운트 · 구종 구속 / 결과. 타석의 마지막 공이면 타석 결과도 붙입니다.
  const tipOf = (p) => [date(p.d), ['카운트 ' + p.b + '-' + p.s, [p.t, p.v ? p.v + 'km/h' : ''].filter(Boolean).join(' ')].filter(Boolean).join(' · '),
    '결과 ' + p.r + (p.end && p.end.res !== p.r ? ' (' + p.end.res + ')' : '')].join('\n').replace(/[<>"&]/g, '');
  const HIDE = new Set(), HIDET = new Set();
  const legendBtn = (attr, k, t, n, color, off) => '<button type="button" ' + attr + '="' + k + '" aria-pressed="' + !off + '" title="' + (off ? '누르면 다시 보입니다' : '누르면 숨깁니다') + '"><span class="mu-dot" style="background:' + color + '"></span>' + t + ' ' + n + '</button>';
  const typeLegend = (list) => [...group(list, (p) => p.t)].sort((a, b) => b[1].length - a[1].length).map(([t, v]) => legendBtn('data-type', esc(t), esc(t || '구종 없음'), v.length, COLOR[t] || '#94a3b8', HIDET.has(t))).join('');
  function loc(all) {
    const f = S.view === 'pitcher' ? -1 : 1, X = (x) => 150 + f * x * 52, Y = (z) => 262 - z * 52;
    const L = all.filter((p) => p.x !== null && p.z !== null && Math.abs(p.x) < 2.7 && p.z > -0.3 && p.z < 4.9), o = { etc: 0, ball: 1, foul: 2, strike: 3, out: 4, whiff: 5, hit: 6 };
    const st = { etc: ['#94a3b8', 0.5, 3.4], ball: ['#10b981', 0.6, 3.6], foul: ['#8b5cf6', 0.75, 3.8], strike: ['#f59e0b', 0.85, 3.8], out: ['#64748b', 0.9, 4.2], whiff: ['#3661AD', 0.9, 4.2], hit: ['#D22D49', 1, 5] };
    // 색은 결과(kind) 또는 구종(S.col === 'type')으로 나눕니다. 구종은 무브먼트 카드와 숨기기(HIDET)를 함께 씁니다.
    const byType = S.col === 'type', off = (p) => (byType ? HIDET.has(p.t) : HIDE.has(kind(p)));
    const n = { etc: 0, ball: 0, foul: 0, strike: 0, out: 0, whiff: 0, hit: 0 }; L.forEach((p) => { n[kind(p)]++; });
    const bx = L.filter((p) => p.zt > p.zb), av = (k, d) => (bx.length ? bx.reduce((s, p) => s + p[k], 0) / bx.length : d), zt = av('zt', D.zt), zb = av('zb', D.zb);
    const zx = X(-10 / 12 * f), w = 20 / 12 * 52, y = Y(zt), h = (zt - zb) * 52; let g = '';
    [1, 2].forEach((i) => { g += '<path d="M' + (zx + w * i / 3) + ' ' + y + 'v' + h + 'M' + zx + ' ' + (y + h * i / 3) + 'h' + w + '" stroke="var(--text-muted)" stroke-opacity=".35" fill="none"/>'; });
    g += '<rect x="' + zx + '" y="' + y + '" width="' + w + '" height="' + h + '" fill="none" stroke="var(--text-primary)" stroke-width="1.5"/>';
    // 범례에서 끈 종류(HIDE)는 개수만 남기고 점은 그리지 않습니다.
    const V = L.filter((p) => !off(p)); if (!byType) V.sort((a, b) => o[kind(a)] - o[kind(b)]);
    // 점이 작아 근처에만 가도 말풍선이 뜨게 투명한 원을 점들 밑에 깝니다.
    V.forEach((p) => { g += '<circle cx="' + X(p.x).toFixed(1) + '" cy="' + Y(p.z).toFixed(1) + '" r="8" fill="transparent" data-tip="' + tipOf(p) + '"/>'; });
    V.forEach((p) => { const s = byType ? [COLOR[p.t] || '#94a3b8', 0.85, 4.2] : st[kind(p)]; g += '<circle class="d" data-tip="' + tipOf(p) + '" cx="' + X(p.x).toFixed(1) + '" cy="' + Y(p.z).toFixed(1) + '" r="' + s[2] + '" fill="' + s[0] + '" fill-opacity="' + s[1] + '" stroke="var(--bg-secondary)" stroke-width=".6"/>'; });
    return '<div class="mu-loc"><svg viewBox="10 10 280 272" role="img" aria-label="투구 위치">' + g + '<path d="M106 270H194V274L150 281L106 274Z" fill="var(--bg-tertiary)" stroke="var(--text-muted)" stroke-width=".8"/></svg><div class="mu-lg">'
      + (byType ? typeLegend(L) : [['hit', '안타'], ['out', '범타'], ['whiff', '헛스윙'], ['strike', '스트라이크'], ['foul', '파울'], ['ball', '볼'], ['etc', '기타']].filter(([k]) => k !== 'etc' || n.etc).map(([k, t]) => legendBtn('data-kind', k, t, n[k], st[k][0], HIDE.has(k))).join('')) + '</div></div>'
      + '<ul class="mu-note mu-ul"><li>투구 위치 기록은 2016년 6월부터 있습니다.</li><li>투구 ' + all.length + '개 중 ' + all.filter((p) => p.x !== null).length + '개가 추적되었습니다.</li><li>' + (byType ? '구종을 누르면 그 점을 숨기거나 다시 볼 수 있습니다. 무브먼트 그림도 함께 바뀝니다.' : '범례를 누르면 그 점을 숨기거나 다시 볼 수 있습니다.') + '</li></ul>';
  }
  const OUTS = ['무사', '1사', '2사'], base = (b) => (b === '' ? '주자 없음' : b === '123' ? '만루' : b.split('').join('·') + '루');
  const card = (t, inner, right) => '<section class="mu-card"><div class="mu-hd"><h2>' + t + '</h2>' + (right || '') + '</div>' + inner + '</section>';
  const seg = (id, list, on) => '<div class="mu-seg" id="' + id + '" role="group">' + list.map(([k, t]) => '<button type="button" data-k="' + k + '" class="' + (k === on ? 'on' : '') + '" aria-pressed="' + (k === on) + '">' + t + '</button>').join('') + '</div>';
  // 많이 상대한 선수 목록의 정렬입니다. 사이트 표처럼 숫자는 큰 순서(▼)가 먼저이고, 한 번 더 누르면 뒤집힙니다. 값이 없으면 늘 맨 아래입니다.
  const div = (n, d) => (d > 0 ? n / d : null), obpN = (t) => t.h + t.bb + t.hbp;
  const SORT = [(r) => r.who.name, (r) => info(r.who, r.role), (r) => r.y1 * 1e4 + r.y0, (r) => r.pa, (r) => r.ab, (r) => r.h, (r) => r.b2, (r) => r.b3, (r) => r.hr, (r) => r.bb, (r) => r.hbp, (r) => r.so,
    (r) => div(r.h, r.ab), (r) => div(obpN(r), obpD(r)), (r) => div(tb(r), r.ab), (r) => (r.ab > 0 && obpD(r) > 0 ? obpN(r) / obpD(r) + tb(r) / r.ab : null), (r) => (Number.isFinite(r.wn) ? div(r.wn, obpD(r)) : null)];
  function sorted(rows, sort, role) {
    const f = SORT[sort.k], d = sort.asc ? 1 : -1;
    return rows.map((r, n) => [r, n, f({ ...r, role })]).sort((a, c) => (a[2] === null) - (c[2] === null) || (a[2] === null ? 0 : typeof a[2] === 'string' ? d * a[2].localeCompare(c[2], 'ko') : d * (a[2] - c[2])) || c[0].pa - a[0].pa || a[1] - c[1]);
  }

  // 고른 기록에 투구 위치나 무브먼트가 하나라도 있는지입니다. 추적은 2016년 6월부터입니다.
  const tracked = (list) => list.some((p) => p.x !== null || mvHas(p));
  const NO_TRACK = '고른 기록에는 투구 위치와 무브먼트가 없습니다. 2016년 6월부터 추적한 공만 보여 줍니다.';

  // ---- API 응답을 화면이 쓰는 모양으로 바꿉니다 ----
  const FIRST = 2008, int = (x) => Number(x) || 0;
  /** /players/:id 의 시즌 기록입니다. 투수는 상대한 타자의 성적으로 봅니다(타수 = 상대 타자 - 볼넷·사구·희생타). */
  function seasonsOf(player, role) {
    const out = {};
    ((role === 'b' ? player.batter_seasons : player.pitcher_seasons) || []).filter((s) => int(s.season) >= FIRST).forEach((s) => {
      const bb = int(s.base_on_balls), hbp = int(s.hit_by_pitch), sf = int(s.sacrifice_fly), pa = int(role === 'b' ? s.plate_appearance : s.total_batters_faced);
      out[int(s.season)] = { pa, ab: role === 'b' ? int(s.at_bat) : pa - bb - hbp - sf - int(s.sacrifice_bunts), h: int(s.hits), b2: int(s.double), b3: int(s.triple), hr: int(s.home_run), bb, hbp, so: int(s.strikeout), sf };
    });
    return out;
  }
  /** kbo_woba_weights_by_season 행을 { 시즌: { '1B': …, HR: … } } 로 바꿉니다. */
  const weightsOf = (rows) => Object.fromEntries((rows || []).map((r) => [Number(r.season), { '1B': r.fg_w1B, '2B': r.fg_w2B, '3B': r.fg_w3B, HR: r.fg_wHR, BB: r.fg_wBB, HBP: r.fg_wHBP }]));
  /** 맞대결에서 추적된 공의 평균 스트라이크존(피트)입니다. */
  function zoneOf(pas) {
    const z = pas.flatMap((x) => x.p).filter((p) => p[9] && p[10]), mean = (i, d) => (z.length ? z.reduce((s, p) => s + p[i], 0) / z.length : d);
    return { zt: mean(9, 3.5), zb: mean(10, 1.5) };
  }

  root.Matchup = {
    S, HIDE, HIDET, data: () => D, setData: (d) => { D = d; },
    esc, info, logo, KO, tally, addUp, ops, woba, r3, cells, head, th, COLS, date, innOf, pitches, card, seg,
    period, subRows, pitRow, loc, mvmt, types, situ, sorted, tracked, NO_TRACK, seasonsOf, weightsOf, zoneOf,
  };
})(typeof window !== 'undefined' ? window : globalThis);
