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
  let file = null, data = null, metric = 'x', wanted = 0;

  function renderTiles() {
    $('tk-tiles').innerHTML = T.tiles(data).map(t => '<div class="ops-tile"><div class="k">' + esc(t.name) + '</div><div class="v">' + esc(t.value)
      + (t.unit ? '<small>' + esc(t.unit) + '</small>' : '') + '</div><div class="f">' + esc(t.note) + '</div></div>').join('');
  }
  function renderMissing() {
    const g = T.missingGrid(data.missing), t = T.missingTotal(data.missing, data.season);
    $('tk-season').innerHTML = g.seasons.slice().reverse().map(y => '<option' + (y === data.season ? ' selected' : '') + '>' + y + '</option>').join('');
    $('tk-count').textContent = T.num(t.n) + '구, ' + T.num(t.games) + '경기';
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
  function renderPitchers() {
    const W = 220, H = 36, rows = T.pitcherRows(data.pitchers), n = T.flaggedPitchers(data.pitchers);
    $('tk-pitchers-sub').textContent = T.pitchersNote(data.season, data.pitchers.eligible, n);
    $('tk-pitchers').innerHTML = '<thead><tr><th class="l">투수</th><th class="l c-type">구종</th><th class="l">항목</th><th class="c-base">기준선</th><th class="c-recent">최근 3경기</th><th>차이</th>'
      + '<th class="c-last">마지막 경기</th><th><span class="wide">경기별 </span>흐름</th></tr></thead><tbody>' + rows.map(function (r) {
        const s = T.spark(r.series, r.baseValue, W, H);
        return '<tr><td class="l"><span class="nm">' + (r.logo ? '<img src="../assets/logos/' + r.logo + '.png" alt="' + esc(r.team) + '">' : '') + esc(r.name) + '</span></td><td class="l c-type">' + esc(r.type)
          + '</td><td class="l">' + r.metric + '</td><td class="c-base">' + r.base + '</td><td class="c-recent">' + r.recent + '</td><td class="df">' + r.diff + '</td><td class="c-last">' + r.last
          + '</td><td><svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + esc(r.name) + ' 경기별 ' + r.metric + '"><line x1="0" x2="' + W + '" y1="' + s.base.toFixed(1) + '" y2="' + s.base.toFixed(1) + '"/>'
          + s.dots.map(d => '<circle cx="' + d.x.toFixed(1) + '" cy="' + d.y.toFixed(1) + '" r="' + (d.recent ? 4.5 : 3.5) + '"' + (d.recent ? ' class="now"' : '') + '/>').join('') + '</svg></td></tr>';
      }).join('') + '</tbody>';
  }

  function load(season) {
    const turn = ++wanted;
    file = file || fetch('../data/tracking_check.json').then(r => { if (!r.ok) throw new Error(r.status); return r.json(); })
      .catch(function (e) { file = null; throw e; });        // 다음에 열 때 다시 받습니다.
    file.then(function (all) {
        if (turn !== wanted) return;            // 그사이 다른 시즌을 골랐습니다.
        const d = T.pick(all, season);
        if (!d) throw new Error('empty');
        data = d;
        renderTiles(); renderMissing(); renderBias(); renderPitchers();
        $('tk-msg').hidden = true;
        $('tk-body').hidden = false;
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
  document.querySelectorAll('#tk-metric button').forEach(b => b.addEventListener('click', function () { metric = b.dataset.m; renderBias(); }));
  addEventListener('hashchange', route);
  route();
})();
