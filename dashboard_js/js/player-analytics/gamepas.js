/*
 * 게임 카드의 '타자별 승부' 탭입니다(2027-01-01). 타자마다 타석 결과를 한 줄로 놓고, 누르면 던진 공이 순서대로 펼쳐집니다.
 * 값은 GET /players/{id}/game_pas(src/routes/matchup.js 의 buildGamePas)이고, 탭을 처음 누를 때 받습니다.
 * 공 하나는 [구종, 구속, 결과, 볼, 스트라이크, px, pz, 좌우, 상하, sz_top, sz_bot] 입니다. 볼·스트라이크는 던지기 전 값입니다.
 * mount() 만 화면을 만지고 나머지는 순수 함수입니다.
 */
(function (root) {
  'use strict';
  const PA = root.PlayerAnalytics = root.PlayerAnalytics || {};
  const HALF_ZONE = 17 / 24, K = 44, W = 200, H = 236, TOP = 4.9;   // 작은 위치 그림의 배율(피트당)과 크기
  const NTH = ['첫 타석', '두 번째', '세 번째', '네 번째', '다섯 번째', '여섯 번째'], OUTS = ['무사', '1사', '2사'], HAND = { L: '좌타', R: '우타' };

  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const has = (v) => v !== null && v !== undefined;
  // 피치클락 위반은 카운트만 바뀌고 던진 공이 아닙니다. 목록에는 두되 번호와 공 수에서 뺍니다(공식 투구 수와 같음).
  const isPitch = (p) => !/피치클락/.test(p[2]), thrown = (x) => x.p.filter(isPitch);
  const isWhiff = (p) => /헛스윙/.test(p[2]);
  const colorOf = (t) => PA.movement.colorOf(t);
  /** 바탕색 위에서 읽히는 글자색입니다. */
  function inkOn(hex) {
    const n = parseInt(hex.slice(1), 16);
    return ((n >> 16) * 299 + (n >> 8 & 255) * 587 + (n & 255) * 114) / 1000 > 140 ? '#1e293b' : '#fff';
  }

  /** 타석을 타자별로 묶습니다. 처음 나온 순서이고, 대타는 새 줄입니다. */
  function byBatter(pas) {
    const m = new Map();
    pas.forEach((x) => { const k = x.bid || x.b; if (!m.has(k)) m.set(k, { name: x.b, hand: x.bh, pas: [] }); m.get(k).pas.push(x); });
    return [...m.values()];
  }
  const kindOf = (c) => (c === 'HR' ? 'hr' : ['1B', '2B', '3B'].includes(c) ? 'hit' : c === 'BB' || c === 'HBP' ? 'bb' : c === 'SO' ? 'so' : 'out');
  const badge = (x) => '<span class="pa-gb-r pa-gb-r--' + kindOf(x.c) + '">' + esc(x.res) + '</span>';
  const baseText = (b) => (b === '' ? '주자 없음' : b === '123' ? '만루' : b.split('').join('·') + '루');
  const dot = (t) => '<i class="pa-gb-dot" style="background:' + colorOf(t) + '"></i>';
  const types = (ps) => { const m = {}; ps.forEach((p) => { if (p[0]) m[p[0]] = (m[p[0]] || 0) + 1; }); return Object.entries(m).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)); };

  /** 구종을 끄고 켜는 단추입니다. 두 탭이 함께 쓰고, 누르기는 gamecard.js 가 받습니다. */
  const legendHtml = (names) => '<div class="pa-gc-legend" role="group" aria-label="구종 끄고 켜기">' + names.map((t) => '<button type="button" data-key="' + esc(t) + '" aria-pressed="true"><span class="pa-gc-sw" style="background:' + colorOf(t) + '"></span>' + esc(t) + '</button>').join('') + '</div>';

  /** 구종 구성 막대입니다. order 는 경기 전체에서 많이 던진 순서라 줄마다 색 순서가 같습니다. */
  function mixHtml(ps, order) {
    const n = Object.fromEntries(types(ps)), list = order.filter((t) => n[t]), sum = list.reduce((s, t) => s + n[t], 0);
    const text = list.map((t) => t + ' ' + n[t] + '구').join(', ');
    return sum ? '<div class="pa-gb-mix" role="img" aria-label="' + esc(text) + '" data-tip="' + esc('구종\n' + text) + '">' + list.map((t) => '<i data-pt="' + esc(t) + '" style="width:' + (100 * n[t] / sum).toFixed(1) + '%;background:' + colorOf(t) + '"></i>').join('') + '</div>' : '-';
  }

  const cm = (v) => (has(v) ? (Math.round(v * 10) / 10 || 0).toFixed(1) + 'cm' : '-');
  /** 공 말풍선입니다. o = { no 순서, type, speed, rise, run(cm), count, result, batter, hand, inning } 이고 모르는 값은 뺍니다. */
  function tipText(o) {
    const who = o.batter ? o.batter + (HAND[o.hand] ? '(' + HAND[o.hand] + ')' : '') + ' 상대' : HAND[o.hand] ? HAND[o.hand] + ' 상대' : '';
    return [o.no + '구 ' + (o.type || '구종 없음'), [who, has(o.inning) ? o.inning + '회' : ''].filter(Boolean).join(', '), '구속 ' + (o.speed ? o.speed + 'km/h' : '-'),
      '수직 무브먼트 ' + cm(o.rise), '수평 무브먼트 ' + cm(o.run), [o.count ? '카운트 ' + o.count : '', o.result || ''].filter(Boolean).join(', ')].filter(Boolean).join('\n');
  }
  /**
   * 경기의 공(ps, /arsenal)마다 상대 타자를 붙입니다(p.vs). 두 자료를 던진 순서로 짝짓고, 공 수나 구속이 하나라도 다르면
   * 엉뚱한 타자를 붙이지 않도록 모두 그만둡니다.
   */
  function attach(ps, pas) {
    const q = pas.flatMap((x) => x.p.filter((p) => p[0] && p[0] !== '-' && has(p[5]) && has(p[6])).map((p) => [p, x]));
    if (q.length !== ps.length || q.some(([p], i) => p[1] !== Math.round(Number(ps[i].speed) || 0))) return false;
    q.forEach(([, x], i) => { ps[i].vs = x.b; });
    return true;
  }

  /** 한 타석의 투구 위치(포수 시점)입니다. 숫자는 던진 순서, 진한 테두리는 헛스윙입니다. 위치가 없는 공은 그리지 않습니다. */
  function mapSvg(x) {
    const at = thrown(x).map((p, i) => [p, i]).filter((q) => has(q[0][5]) && has(q[0][6]));
    if (!at.length) return '<p class="pa-gb-none">위치 기록이 없습니다.</p>';
    const last = at[at.length - 1][0], ok = last[9] > last[10], top = ok ? last[9] : 3.5, bot = ok ? last[10] : 1.5;
    const X = (v) => W / 2 + v * K, Y = (v) => (TOP - v) * K, keep = (v, max) => Math.min(max, Math.max(12, v)), h = (top - bot) * K, w = 2 * HALF_ZONE * K, x0 = X(-HALF_ZONE);
    let s = '<svg class="pa-gb-map" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="투구 위치"><rect class="pa-ars-zone" x="' + x0.toFixed(1) + '" y="' + Y(top).toFixed(1) + '" width="' + w.toFixed(1) + '" height="' + h.toFixed(1) + '"/>';
    [1, 2].forEach((i) => { s += '<path class="pa-gc-cell" d="M' + (x0 + w * i / 3).toFixed(1) + ' ' + Y(top).toFixed(1) + 'v' + h.toFixed(1) + 'M' + x0.toFixed(1) + ' ' + (Y(top) + h * i / 3).toFixed(1) + 'h' + w.toFixed(1) + '"/>'; });
    s += '<path class="pa-ars-plate" d="M' + x0.toFixed(1) + ' 220h' + w.toFixed(1) + 'v5l' + (-w / 2).toFixed(1) + ' 8l' + (-w / 2).toFixed(1) + ' -8Z"/>';
    at.forEach(([p, i]) => {
      const cx = keep(X(p[5]), W - 12), cy = keep(Y(p[6]), H - 12), c = colorOf(p[0]);
      const tip = tipText({ no: i + 1, type: p[0], speed: p[1], rise: p[8], run: p[7], count: p[3] + '-' + p[4], result: p[2], batter: x.b, hand: x.bh, inning: parseInt(x.inn, 10) });
      s += '<g data-pt="' + esc(p[0] || '') + '" data-tip="' + esc(tip) + '"><circle class="pa-gc-dot' + (isWhiff(p) ? ' pa-gc-dot--whiff' : '') + '" cx="' + cx.toFixed(1) + '" cy="' + cy.toFixed(1) + '" r="11" fill="' + c + '"/><text class="pa-gb-no" x="' + cx.toFixed(1) + '" y="' + (cy + 5).toFixed(1) + '" fill="' + inkOn(c) + '">' + (i + 1) + '</text></g>';
    });
    return s + '</svg>';
  }

  /** 타석 하나입니다. 점수는 투수 팀이 먼저이고, 마지막 공을 던지기 전 값입니다. */
  function paHtml(x) {
    let no = 0;
    const list = x.p.map((p) => '<tr data-pt="' + esc(p[0] || '') + '"><td>' + (isPitch(p) ? ++no : '') + '</td><td class="pa-gb-type">' + (!isPitch(p) ? '피치클락 위반' : p[0] ? dot(p[0]) + esc(p[0]) : '-') + '</td><td>' + (p[1] || '-') + '</td><td>' + p[3] + '-' + p[4] + '</td><td class="pa-gb-res">' + esc(isPitch(p) ? p[2] : p[2].split(' ').pop()) + '</td></tr>').join('');
    return '<div class="pa-gb-pa"><div class="pa-gb-when">' + esc(x.inn) + ' ' + (OUTS[x.out] || '') + ' ' + baseText(x.base) + '<span>' + esc(x.op) + ' ' + x.so + ' : ' + x.sm + ' ' + esc(x.me) + '</span></div>'
      + '<div class="pa-gb-what">' + badge(x) + (x.desc && !x.desc.startsWith(x.res) ? '<b>' + esc(x.desc) + '</b>' : '') + '</div>'
      + (x.p.length ? '<div class="pa-gb-body">' + mapSvg(x) + '<table class="pa-gb-list"><thead><tr><th scope="col">순서</th><th scope="col">구종</th><th scope="col">구속</th><th scope="col">카운트</th><th scope="col">결과</th></tr></thead><tbody>' + list + '</tbody></table></div>' : '<p class="pa-gb-none">투구가 없습니다.</p>') + '</div>';
  }

  /** 탭 안쪽입니다. open 은 펼쳐 둘 타자의 순번(-1 이면 모두 접음)입니다. */
  function html(pas, open) {
    if (!pas.length) return '<p class="pa-gb-none">이 경기는 타석 기록이 없습니다.</p>';
    const rows = byBatter(pas), max = Math.max(...rows.map((r) => r.pas.length)), order = types(pas.flatMap(thrown)).map((t) => t[0]), cols = max + 4;
    const body = rows.map((r, n) => {
      const ps = r.pas.flatMap(thrown), on = n === open;
      return '<tr class="pa-gb-row' + (on ? ' on' : '') + '" data-n="' + n + '"><th scope="row"><button type="button" aria-expanded="' + on + '"><span class="material-symbols-outlined" aria-hidden="true">' + (on ? 'expand_less' : 'expand_more') + '</span>' + esc(r.name) + '<small>' + (HAND[r.hand] || '') + '</small></button></th>'
        + Array.from({ length: max }, (_, i) => '<td class="pa-gb-cell">' + (r.pas[i] ? badge(r.pas[i]) + '<small>' + thrown(r.pas[i]).length + '구</small>' : '') + '</td>').join('')
        + '<td>' + ps.length + '</td><td>' + ps.filter(isWhiff).length + '</td><td class="pa-gb-mixcell">' + mixHtml(ps, order) + '</td></tr>'
        + (on ? '<tr class="pa-gb-open"><td colspan="' + cols + '"><div class="pa-gb-pas">' + r.pas.map(paHtml).join('') + '</div></td></tr>' : '');
    }).join('');
    return legendHtml(order)
      + '<div class="pa-gc-scroll"><table class="pa-gb"><thead><tr><th scope="col">타자</th>' + NTH.slice(0, max).map((t) => '<th scope="col" class="pa-gb-cell">' + t + '</th>').join('') + '<th scope="col">투구 수</th><th scope="col">헛스윙</th><th scope="col" class="pa-gb-mixcell">구종 구성</th></tr></thead><tbody>' + body + '</tbody></table></div>'
      + '<p class="pa-gc-key">타자를 누르면 타석마다 투구가 펼쳐집니다. 그림의 숫자는 던진 순서이고, 테두리가 진한 원은 헛스윙입니다. 카운트는 던지기 전 볼-스트라이크입니다. 구종을 누르면 그 투구를 숨기거나 다시 볼 수 있습니다.</p>';
  }

  /** box 에 탭을 그립니다. 첫 타자를 펼친 채 시작하고, 한 번에 한 명만 펼칩니다. after 는 그릴 때마다 부릅니다(끈 구종 다시 숨기기). */
  function mount(box, pas, after) {
    let open = 0;
    const draw = () => { box.innerHTML = html(pas, open); if (after) after(); };
    box.onclick = (e) => {
      const row = e.target.closest('.pa-gb-row');
      if (!row) return;
      const n = Number(row.dataset.n);
      open = open === n ? -1 : n;
      const left = box.querySelector('.pa-gc-scroll').scrollLeft;
      draw();
      box.querySelector('.pa-gc-scroll').scrollLeft = left;
      const now = box.querySelector('.pa-gb-row[data-n="' + n + '"]');
      now.querySelector('button').focus({ preventScroll: true });
      now.scrollIntoView({ block: 'nearest' });
    };
    draw();
  }

  const api = { byBatter, tipText, attach, legendHtml, mixHtml, mapSvg, paHtml, html, mount, inkOn };
  PA.gamepas = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
