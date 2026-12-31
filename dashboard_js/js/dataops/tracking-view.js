/*
 * '측정 점검' 탭 그리기와 탭 전환입니다. 계산은 dataops/tracking-model.js 에 있습니다.
 * 탭을 처음 열 때 ../data/tracking_check.json(data_collection/tracking_check.py 가 만듦)을 받습니다. 말풍선은 dataops/view.js 의 data-tip 을 같이 씁니다.
 * 주소: data-ops#tracking, data-ops#tracking-2024
 */
(function () {
  'use strict';
  const T = window.DataOps.tracking;
  const $ = id => document.getElementById(id);
  const esc = s => String(s === null || s === undefined ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const tip = lines => ' data-tip="' + esc(lines.join('\n')) + '"';
  let file = null, data = null, metric = 'x', flowMetric = 'x', wanted = 0;

  function renderTiles() {
    $('tk-tiles').innerHTML = T.tiles(data).map(t => '<div class="ops-tile"><div class="k">' + esc(t.name) + '</div><div class="v">' + esc(t.value)
      + (t.unit ? '<small>' + esc(t.unit) + '</small>' : '') + '</div><div class="f">' + esc(t.note) + '</div></div>').join('');
  }
  function renderMissing() {
    const g = T.missingGrid(data.missing), t = T.missingTotal(data.missing, data.season);
    $('tk-season').innerHTML = g.seasons.slice().reverse().map(y => '<option value="' + y + '"' + (y === data.season ? ' selected' : '') + '>' + y + ' 시즌</option>').join('');
    const near = T.around(g.seasons, data.season);
    [['tk-prev', near.prev], ['tk-next', near.next]].forEach(function (b) { $(b[0]).disabled = b[1] === null; $(b[0]).dataset.season = b[1] || ''; });
    $('tk-count').textContent = '투구 ' + T.num(t.n) + '구, ' + T.num(t.games) + '경기';
    $('tk-missing').innerHTML = '<thead><tr><th></th>' + g.seasons.map(y => '<th scope="col"' + (y === data.season ? ' class="on"' : '') + '>' + y + '</th>').join('') + '</tr></thead><tbody>'
      + g.rows.map(r => '<tr><th scope="row">' + esc(r.stadium) + '</th>' + r.cells.map((c, i) => (c
        ? '<td class="lv' + c.level + '"' + tip([r.stadium + ' ' + g.seasons[i], '누락 ' + T.num(c.no_loc) + '구 / ' + T.num(c.n) + '구', c.games + '경기']) + '>' + c.text + '</td>'
        : '<td class="no"></td>')).join('') + '</tr>').join('') + '</tbody>';
    const games = T.recs(data.games);
    $('tk-games-sub').textContent = data.season + '년, 위치와 무브먼트 기준';
    $('tk-games').innerHTML = '<thead><tr><th class="l">날짜</th><th class="l">구장</th><th class="l">경기</th><th>누락</th><th>비율</th></tr></thead><tbody>'
      + games.map(r => '<tr><td class="l">' + T.day(r.date) + '</td><td class="l">' + esc(r.stadium) + '</td><td class="l">' + esc(r.away) + ' : ' + esc(r.home)
        + '</td><td>' + r.no_loc + ' / ' + r.n + '</td><td>' + (100 * r.no_loc / r.n).toFixed(1) + '%</td></tr>').join('') + '</tbody>';
    $('tk-type-note').textContent = T.typeNote(t, data.season);
  }
  function renderBias() {
    const m = T.METRICS[metric], g = T.biasGrid(data.bias, metric, data.change_date);
    $('tk-bias').innerHTML = '<thead><tr><th></th>' + g.cols.map(c => '<th scope="col"' + (c.cut ? ' class="cut"' : '') + '>' + c.name + '</th>').join('') + '</tr></thead><tbody>'
      + g.rows.map(r => '<tr><th scope="row">' + esc(r.stadium) + '</th>' + r.cells.map(function (c, i) {
        const cut = g.cols[i].cut ? ' cut' : '';
        if (!c) return '<td class="no' + cut + '"></td>';
        const a = Math.min(0.62, Math.abs(c.value * m.scale) / m.full * 0.62).toFixed(2);
        return '<td class="' + (c.over ? 'hit' : '') + cut + '" style="background:rgba(var(--tk-' + (c.value > 0 ? 'plus' : 'minus') + '),' + a + ')"'
          + tip([r.stadium + ' ' + g.cols[i].name, m.name + ' ' + c.text + m.unit, c.games + '경기 평균']) + '>' + c.text + '</td>';
      }).join('') + '</tr>').join('') + '</tbody>';
    $('tk-bias-note').textContent = m.note;
    $('tk-bias-unit').textContent = '단위 ' + m.unit + (metric === 'v' ? '' : ', 포수 시점') + '. 표시 기준을 넘은 칸 ' + g.flagged + '개 / ' + g.cells + '개';
    $('tk-bias-key').innerHTML = '<span><i style="background:rgba(var(--tk-plus),.5)"></i>' + m.plus + '(+)</span><span><i style="background:rgba(var(--tk-minus),.5)"></i>'
      + m.minus + '(−)</span><span><i class="box"></i>' + m.limit.toFixed(1) + m.unit + ' 이상</span>'
      + (data.change_date ? '<span>점선은 측정 기준이 바뀐 ' + T.day(data.change_date) + '</span>' : '') + '<span>빈칸은 3경기 미만</span>';
    document.querySelectorAll('#tk-metric button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.m === metric)));
  }

  // ---- 경기별 측정 치우침: 구장마다 한 줄, 경기마다 점 하나 ----
  let drawn = 0;
  function renderFlow() {
    const body = $('tk-flow'), W = Math.floor(body.clientWidth);
    if (!data || !W) return;                // 탭이 닫혀 있으면 너비가 0 입니다.
    drawn = W;
    const small = W < 700, w = small ? W : W - 64 - 230, h = small ? 60 : 76, f = v => v.toFixed(1), M = T.METRICS[flowMetric];
    const rows = T.flowRows(data.flow, flowMetric, data.change_date), s = T.flowScale(rows, flowMetric), months = T.flowMonths(s, w), n = T.flowCount(rows);
    const vline = (x, c, y) => '<line class="' + c + '" x1="' + f(x) + '" x2="' + f(x) + '" y1="' + (y || 0) + '" y2="' + h + '"/>';
    const hline = (x1, x2, y, c) => '<line class="' + c + '" x1="' + f(x1) + '" x2="' + f(x2) + '" y1="' + f(y) + '" y2="' + f(y) + '"/>';
    const plot = function (r) {
      const g = T.flowPlot(r, s, w, h);
      // 누르는 자리는 점보다 넓고 모두 점 아래에 둡니다. 옆 경기의 누르는 자리가 점을 덮지 않습니다.
      const dots = (c, size) => g.dots.map(d => '<circle class="' + (d.one && c === 'dot' ? 'one' : c) + '" cx="' + f(d.x) + '" cy="' + f(d.y) + '" r="' + (d.one ? size + 1.5 : size) + '"' + tip(d.tip) + '/>').join('');
      return '<svg width="' + w + '" height="' + h + '" viewBox="0 0 ' + w + ' ' + h + '" role="img" aria-label="' + esc(r.stadium) + ' 경기별 ' + M.name + ' 치우침">'
        + months.map(m => vline(m.x, 'grid')).join('') + g.ticks.map(t => hline(g.left, g.right, t.y, t.value ? 'grid' : 'zero') + '<text x="' + (g.left - 5) + '" y="' + f(t.y + 4) + '" text-anchor="end">' + t.text + '</text>').join('')
        + (data.change_date ? vline(g.cut(data.change_date), 'cutline') : '') + g.levels.map(l => hline(l.x1, l.x2, l.y, 'usual')).join('') + dots('tap', 9) + dots('dot', 3.5)
        + g.marks.map(x => vline(x, 'mark', 6) + '<path class="flag" d="M' + f(x - 5) + ' 0h10l-5 7z"/>').join('') + '</svg>';
    };
    const say = c => (c.kind === 'from' ? '<span><b>' + T.day(c.date) + '부터</b> ' + c.before + ' → ' + c.after + '</span>' : '<span><b>' + T.day(c.date) + '만</b> ' + c.after + ' <small>평소 ' + c.before + '</small></span>');
    body.innerHTML = '<div class="tk-row tk-months"><b></b><svg width="' + w + '" height="16" aria-hidden="true">' + months.map(m => '<text x="' + f(m.x + 3) + '" y="12">' + m.name + '</text>').join('') + '</svg></div>'
      + rows.map(r => '<div class="tk-row"><b>' + esc(r.stadium) + '</b>' + plot(r) + '<div class="tk-say">' + (r.changes.map(say).join('') || '<i>바뀐 날 없음</i>') + '</div></div>').join('');
    $('tk-flow-sum').textContent = '단위 cm, 포수 시점. 값이 바뀐 날 ' + n.from + '번, 한 경기만 다른 경기 ' + n.one + '개';
    $('tk-flow-key').innerHTML = '<span>위쪽은 ' + M.plus + '(+)</span><span><i class="k-dot"></i>경기</span><span><i class="k-one"></i>한 경기만 다름</span><span><i class="k-usual"></i>평소 값</span><span><i class="k-mark"></i>값이 바뀐 날</span>'
      + (data.change_date ? '<span>점선은 측정 기준이 바뀐 ' + T.day(data.change_date) + '</span>' : '');
    document.querySelectorAll('#tk-flow-metric button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.m === flowMetric)));
  }
  function resize() { const w = Math.floor($('tk-flow').clientWidth); if (w && w !== drawn) renderFlow(); }

  function load(season) {
    const turn = ++wanted;
    file = file || fetch('../data/tracking_check.json').then(r => { if (!r.ok) throw new Error(r.status); return r.json(); })
      .catch(function (e) { file = null; throw e; });        // 다음에 열 때 다시 받습니다.
    file.then(function (all) {
        if (turn !== wanted) return;            // 그사이 다른 시즌을 골랐습니다.
        const d = T.pick(all, season);
        if (!d) throw new Error('empty');
        data = d;
        $('tk-msg').hidden = true;
        $('tk-body').hidden = false;            // 그림이 너비를 재므로 그리기 전에 엽니다.
        renderTiles(); renderMissing(); renderBias(); renderFlow();
      })
      .catch(function () {
        if (turn !== wanted) return;
        $('tk-msg').textContent = season ? season + '년 측정 점검 자료를 불러오지 못했습니다.' : '측정 점검 자료를 불러오지 못했습니다.';
        $('tk-msg').hidden = false;
        if (!data) $('tk-body').hidden = true;
        else $('tk-season').value = String(data.season);
      });
  }
  function route() {
    const h = T.parseHash(location.hash);
    ['storage', 'tracking'].forEach(function (t) {
      $('ops-' + t).hidden = t !== h.tab;
      const b = document.querySelector('.ops-tabs [data-tab="' + t + '"]');
      b.setAttribute('aria-selected', String(t === h.tab));
      b.tabIndex = t === h.tab ? 0 : -1;
    });
    if (h.tab === 'tracking' && (!data || (h.season && h.season !== data.season))) load(h.season);
    else if (h.tab === 'tracking') resize();
  }
  document.querySelectorAll('.ops-tabs [data-tab]').forEach(function (b) {
    b.addEventListener('click', function () { location.hash = T.tabHash(b.dataset.tab, data && data.season); });
    b.addEventListener('keydown', function (e) {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      const other = document.querySelector('.ops-tabs [data-tab]:not([data-tab="' + b.dataset.tab + '"])');
      other.click(); other.focus();
    });
  });
  $('tk-season').addEventListener('change', e => { location.hash = T.tabHash('tracking', e.target.value); });
  ['tk-prev', 'tk-next'].forEach(id => $(id).addEventListener('click', function () { location.hash = T.tabHash('tracking', this.dataset.season); }));
  document.querySelectorAll('#tk-metric button').forEach(b => b.addEventListener('click', function () { metric = b.dataset.m; renderBias(); }));
  document.querySelectorAll('#tk-flow-metric button').forEach(b => b.addEventListener('click', function () { flowMetric = b.dataset.m; renderFlow(); }));
  addEventListener('resize', resize);
  addEventListener('hashchange', route);
  route();
})();
