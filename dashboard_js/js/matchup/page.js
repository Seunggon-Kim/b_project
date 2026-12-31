/*
 * 상대 전적(타자 대 투수) 페이지의 조작입니다: 이름 검색, 시즌·달·경기·타석·공 고르기, 목록 정렬, 주소(?b=타자&p=투수).
 * 계산과 그리기는 js/matchup/view.js 입니다.
 */
(function () {
  'use strict';
  const M = window.Matchup, API = window.KBO_API_BASE, $ = (s) => document.querySelector(s);
  const { S, HIDE, HIDET, esc, info, logo, KO, tally, addUp, ops, woba, r3, cells, head, th, COLS, date, innOf, pitches, card, seg, period, subRows, pitRow, loc, mvmt, types, situ, sorted, tracked, NO_TRACK } = M;
  Object.assign(S, { sort: { k: 3, asc: false }, ed: { b: false, p: false }, b: null, p: null });
  let D = null, OPP = null, token = 0;
  const setD = (d) => { D = d; M.setData(d); };
  function pick(k) {
    const x = S.ed[k] ? null : S[k], find = '<span class="material-symbols-outlined mu-find">search</span>';
    $('#in-' + k).innerHTML = x ? '<button type="button" class="mu-name" data-ed="' + k + '" title="누르면 다른 ' + KO[k] + '를 검색합니다">' + find + logo(x.team) + '<span>' + esc(x.name) + '</span> <small>' + esc(info(x, k)) + '</small></button><button type="button" data-clr="' + k + '" aria-label="' + KO[k] + ' 지우기"><span class="material-symbols-outlined">close</span></button>'
      : find + '<input id="q-' + k + '" autocomplete="off" placeholder="' + (S.ed[k] ? '다른 ' : '') + KO[k] + ' 이름을 입력하세요">';
  }
  function edit(k, on) {
    if (S.ed[k] === on) return;
    S.ed[k] = on; found[k] = []; asked[k]++; clearTimeout(timer[k]); $('#ls-' + k).classList.add('hidden'); pick(k);
    if (on) $('#q-' + k).focus();
  }
  const msg = (t) => { $('#app').innerHTML = '<section class="mu-card"><div class="mu-msg">' + t + '</div></section>'; };
  // 투구 위치, 구종별, 상황별 카드는 기간별 표에서 고른 시즌·달·경기(S.sel)를 따릅니다.
  const inSel = (x) => !S.sel || (S.by === 'game' ? x.g : S.by === 'month' ? String(x.d).slice(4, 6) : String(x.d).slice(0, 4)) === S.sel;
  const one = () => { const x = S.by === 'game' && S.sel ? D.pas[S.sub] : null; return x && x.g === S.sel ? x : null; };
  const selName = () => (one() ? date(one().d) + ' ' + innOf(one()) : S.by === 'game' ? date(D.pas.find((x) => x.g === S.sel).d) : S.by === 'month' ? (S.yr ? S.yr + '년 ' : '') + Number(S.sel) + '월' : S.sel + '년');
  const chosen = () => (one() ? [one()] : D.pas.filter((x) => String(x.d).startsWith(S.yr) && inSel(x))), picked = () => pitches(chosen());
  const mark = (t) => t + (S.sel ? '<button type="button" class="mu-sel" data-unsel aria-label="' + selName() + ' 선택 풀기">' + selName() + '<span class="material-symbols-outlined">close</span></button>' : '');
  // 시점 단추는 투구 위치(vw)와 무브먼트(vw2) 카드에 하나씩 있고, 어느 쪽을 눌러도 함께 바뀝니다.
  const views = (id) => seg(id, [['catcher', '포수<i> 시점</i>'], ['pitcher', '투수<i> 시점</i>']], S.view);
  const locCard = () => card(mark('투구 위치'), loc(picked()), '<div class="mu-rt">' + seg('col', [['res', '결과'], ['type', '구종']], S.col) + views('vw') + '</div>');
  const mvCard = () => card(mark('무브먼트'), mvmt(picked()), views('vw2'));
  // 추적한 공이 하나도 없으면 두 카드를 숨기고 한 줄만 남깁니다.
  const maps = () => (tracked(picked()) ? '<div class="mu-two"><div id="loc">' + locCard() + '</div><div id="mv">' + mvCard() + '</div></div>'
    : '<p class="mu-note mu-nomap">' + NO_TRACK + '</p>');
  const typeCard = () => card(mark('구종별 성적'), types(picked()));
  const situCard = () => card(mark('상황별 성적'), situ(chosen()));
  const drawBall = () => { const r = $('tr.pit'); if (r && one()) r.outerHTML = pitRow(one()); };
  function drawSel() {
    $('#maps').innerHTML = maps(); $('#types').innerHTML = typeCard(); $('#situ').innerHTML = situCard();
    document.querySelectorAll('tr.per').forEach((r) => { const on = r.dataset.k === S.sel; r.classList.toggle('on', on); r.querySelector('button').setAttribute('aria-pressed', on); });
    // 고른 경기가 바뀌었을 때만 타석 줄을 새로 끼웁니다(누른 단추의 초점을 지키려고).
    const old = [...document.querySelectorAll('tr.sub')], row = S.by === 'game' && S.sel ? document.querySelector('tr.per.on') : null;
    document.querySelectorAll('tr.pit').forEach((r) => r.remove());
    if (old.length && row && old[0].previousElementSibling === row) return old.forEach((r) => { const on = Number(r.dataset.n) === S.sub; r.classList.toggle('on', on); r.querySelector('button').setAttribute('aria-pressed', on); if (on) r.insertAdjacentHTML('afterend', pitRow(D.pas[S.sub])); });
    old.forEach((r) => r.remove());
    if (row) row.insertAdjacentHTML('afterend', subRows(D.pas.filter((x) => x.g === S.sel)));
  }
  const sortHead = (first) => '<thead><tr>' + [first, '최근 소속', '기간', ...COLS].map((c, k) => { const on = S.sort.k === k;
    return th(c).replace('<th', '<th class="srt' + (k === 1 || k === 2 ? ' l' : '') + '" aria-sort="' + (on ? (S.sort.asc ? 'ascending' : 'descending') : 'none') + '"').replace('>' + c, '><button type="button" data-sort="' + k + '">' + c + (on ? '<span>' + (S.sort.asc ? '▲' : '▼') + '</span>' : '') + '</button>'); }).join('') + '</tr></thead>';
  function draw() {
    const yr = $('#yr');
    yr.disabled = !D || !D.pas.length;
    if (!S.b && !S.p) return msg('타자나 투수를 먼저 골라 주세요. 한 명만 고르면 많이 상대한 선수를 보여 줍니다.');
    if (!S.b || !S.p) {
      if (!OPP) return msg('많이 상대한 선수를 찾고 있습니다. 처음 찾는 선수는 5초쯤 걸립니다.');
      const o = S.b ? 'p' : 'b', me = S.b || S.p;
      $('#app').innerHTML = card(esc(me.name) + ' 선수가 많이 상대한 ' + KO[o], '<div class="mu-scroll"><table class="mu-t">' + sortHead(KO[o]) + '<tbody>'
        + sorted(OPP.rows, S.sort, o).map(([r, n]) => '<tr class="pa" data-p="' + n + '"><td class="go">' + esc(r.who.name) + '</td><td class="l">' + esc(info(r.who, o)) + '</td><td class="l">' + (r.y0 === r.y1 ? r.y0 : r.y0 + '~' + r.y1) + '</td>' + cells(r) + '</tr>').join('')
        + '</tbody></table></div><p class="mu-note">상대한 ' + KO[o] + ' ' + OPP.n + '명 중 타석이 많은 ' + OPP.rows.length + '명입니다. 칸 이름을 누르면 이 ' + OPP.rows.length + '명을 그 칸 순서로 다시 늘어놓습니다. ' + (S.b ? '' : '성적은 타자 기준입니다. ') + '이름을 누르면 맞대결 기록으로 갑니다.</p>');
      return;
    }
    if (!D) return msg('맞대결 기록을 읽고 있습니다.');
    if (!D.pas.length) return msg(esc(S.b.name) + ' 선수와 ' + esc(S.p.name) + ' 선수의 맞대결 기록이 없습니다. 2008년 이후 정규시즌만 봅니다.');
    const list = D.pas.filter((x) => !S.yr || String(x.d).startsWith(S.yr)), t = tally(list), last = Math.max(...Object.keys(D.bat).concat(Object.keys(D.pit)).map(Number));
    const pic = (x) => '<img src="' + API + '/photo/' + x.id + '" alt="" onerror="this.onerror=null;this.src=\'../assets/player_no_image.svg\'">';
    $('#app').innerHTML = '<section class="mu-card"><div class="mu-hero"><div class="mu-p">' + pic(S.b) + '<div><span>타자</span><b>' + esc(S.b.name) + '</b><span>' + esc(info(S.b, 'b')) + '</span></div></div><div class="mu-sum">'
      + [['main', r3(t.h, t.ab), '타율'], ['', ops(t), 'OPS'], ['', woba(t), 'wOBA'], ['', t.pa, '타석'], ['', t.h, '안타'], ['', t.hr, '홈런'], ['', t.so, '삼진']].map((a) => '<div class="' + a[0] + '"><b>' + a[1] + '</b><span>' + a[2] + '</span></div>').join('')
      + '</div><div class="mu-p r">' + pic(S.p) + '<div><span>투수</span><b>' + esc(S.p.name) + '</b><span>' + esc(info(S.p, 'p')) + '</span></div></div></div><div class="mu-scroll" style="border-top:1px solid var(--border-color)"><table class="mu-t">' + head(S.yr ? S.yr + '년' : '2008~' + last + '년')
      + '<tbody><tr class="me"><td>맞대결</td>' + cells(t) + '</tr><tr><td>' + esc(S.b.name) + ' 전체</td>' + cells(addUp(D.bat)) + '</tr><tr><td>' + esc(S.p.name) + ' 전체(상대 타자)</td>' + cells(addUp(D.pit)) + '</tr></tbody></table></div></section>'
      + card('기간별 성적', period(list), seg('by', [['year', '연도별'], ['month', '월별'], ['game', '경기별']], S.by))
      + '<div id="maps">' + maps() + '</div><div id="types">' + typeCard() + '</div><div id="situ">' + situCard() + '</div>'
      + '<p class="mu-note" style="padding:0">정규시즌 기록이고, 문자중계가 있는 2008년부터 셉니다. 타석이 적으면 우연의 영향이 크므로 참고로만 봐 주세요.</p>';
  }
  const cache = new Map();
  const keep = (key, make) => { if (!cache.has(key)) { const x = make(); cache.set(key, x); x.catch(() => cache.delete(key)); } return cache.get(key); };
  const player = (id) => keep(id, () => getJson(`/players/${id}`));
  // 가중치를 못 읽어도 나머지는 보여 줍니다(wOBA 만 '-').
  const weights = () => keep('w', () => getJson('/db/table/kbo_woba_weights_by_season?limit=500').then((j) => M.weightsOf(j.rows))).catch(() => ({}));
  const person = (x) => ({ id: Number(x.player_id), name: x.player_name, team: x.team_id || '', pos: x.position || '', throw: x.throw || '', bat: x.bat || '' });
  async function getJson(u) { const r = await fetch(API + u); if (!r.ok) throw new Error(r.status); return r.json(); }
  async function load() {
    const my = ++token; setD(null); OPP = null; S.sort = { k: 3, asc: false }; S.yr = ''; S.sel = ''; S.ed.b = S.ed.p = false; S.more = false;
    $('#yr').innerHTML = '<option value="">모든 시즌</option>'; pick('b'); pick('p'); draw();
    history.replaceState(null, '', '?' + ['b', 'p'].filter((k) => S[k]).map((k) => k + '=' + S[k].id).join('&'));
    if (!S.b && !S.p) return;
    try {
      if (S.b && S.p) {
        const [d, b, q, w] = await Promise.all([getJson(`/matchup?batter=${S.b.id}&pitcher=${S.p.id}`), player(S.b.id), player(S.p.id), weights()]); if (my !== token) return;
        setD({ w, pas: d.pas, bat: M.seasonsOf(b, 'b'), pit: M.seasonsOf(q, 'p'), ...M.zoneOf(d.pas) }); S.b = person(b); S.p = person(q);
        ['b', 'p'].forEach((k) => { if (!S.ed[k]) pick(k); });
        const ys = [...new Set(d.pas.map((x) => String(x.d).slice(0, 4)))].sort().reverse();
        $('#yr').innerHTML = '<option value="">모든 시즌' + (ys.length ? ' (' + (ys.length > 1 ? ys[ys.length - 1] + '~' : '') + ys[0] + ')' : '') + '</option>' + ys.map((y) => '<option>' + y + '</option>').join('');
      } else {
        const k = S.b ? 'b' : 'p', [o, me] = await Promise.all([getJson(`/players/${S[k].id}/opponents?role=${k === 'b' ? 'batter' : 'pitcher'}`), player(S[k].id)]); if (my !== token) return;
        OPP = { n: o.n, rows: o.rows.map((r) => ({ ...r, who: { id: r.id, name: r.name, team: r.team, throw: r.throw, bat: r.bat } })) }; S[k] = person(me); if (!S.ed[k]) pick(k);
      }
      draw();
    } catch (e) { if (my === token) msg('기록을 불러오지 못했습니다. 잠시 뒤 다시 골라 주세요.'); }
  }
  const found = { b: [], p: [] }, timer = {}, asked = { b: 0, p: 0 };
  function showFound(k, text) {
    const el = $('#ls-' + k); el.classList.remove('hidden');
    el.innerHTML = text ? '<p>' + text + '</p>' : found[k].map((x, n) => '<button type="button" data-pick="' + k + '" data-n="' + n + '" class="' + (n ? '' : 'on') + '">' + logo(x.team) + '<b>' + esc(x.name) + '</b> <small>' + esc([info(x, k), x.pos, x.birth].filter(Boolean).join(' · ')) + '</small></button>').join('');
  }
  function choose(k, x) { S[k] = x; $('#ls-' + k).classList.add('hidden'); load(); }
  document.addEventListener('input', (e) => {
    const m = /^q-([bp])$/.exec(e.target.id); if (!m) return;
    const k = m[1], v = e.target.value.trim(), my = ++asked[k]; clearTimeout(timer[k]);
    if (!v) { $('#ls-' + k).classList.add('hidden'); return; }
    timer[k] = setTimeout(async () => {
      try {
        const r = await getJson('/players/search?q=' + encodeURIComponent(v)); if (my !== asked[k] || (S[k] && !S.ed[k])) return;
        found[k] = (r.players || []).filter((x) => (x.position === '투수') === (k === 'p')).map((x) => ({ ...person(x), birth: x.birthday ? String(x.birthday).slice(0, 4) + '년생' : '' }));
        showFound(k, found[k].length ? '' : '찾는 ' + KO[k] + '가 없습니다.');
      } catch (err) { if (my === asked[k]) showFound(k, '검색하지 못했습니다.'); }
    }, 250);
  });
  document.addEventListener('focusout', (e) => { const m = /^q-([bp])$/.exec(e.target.id || ''); if (m && e.relatedTarget && !e.relatedTarget.closest('.mu-f')?.contains(e.target)) edit(m[1], false); });
  document.addEventListener('keydown', (e) => { const m = /^q-([bp])$/.exec(e.target.id || ''); if (m && e.key === 'Escape') { if (S.ed[m[1]]) { edit(m[1], false); $('[data-ed=' + m[1] + ']').focus(); } return; } if (m && e.key === 'Enter' && found[m[1]].length && !e.isComposing) choose(m[1], found[m[1]][0]); });
  $('#yr').onchange = (e) => { S.yr = e.target.value; S.sel = ''; S.more = false; draw(); };
  document.addEventListener('click', (e) => {
    const b = e.target.closest('.mu-seg button'), r = e.target.closest('tr.pa'), c = e.target.closest('[data-clr]'), ed = e.target.closest('[data-ed]'), y = e.target.closest('tr.per'), f = e.target.closest('[data-pick]');
    if (f) return choose(f.dataset.pick, found[f.dataset.pick][Number(f.dataset.n)]);
    if (!e.target.closest('.mu-f')) document.querySelectorAll('.mu-ls').forEach((x) => x.classList.add('hidden'));
    const box = e.target.closest('.mu-f'); ['b', 'p'].forEach((k) => { if (S.ed[k] && !box?.contains($('#in-' + k))) edit(k, false); });
    if (ed) return edit(ed.dataset.ed, true);
    // 공 줄이나 그림의 점을 누르면 그 공을 짚어 줍니다. 한 번 더 누르면 풀립니다.
    const so = e.target.closest('[data-sort]');
    if (so) { const k = Number(so.dataset.sort), x = $('#app .mu-scroll').scrollLeft; S.sort = { k, asc: S.sort.k === k ? !S.sort.asc : k < 2 }; draw(); $('#app .mu-scroll').scrollLeft = x; return $('[data-sort="' + k + '"]').focus({ preventScroll: true }); }
    const lg = e.target.closest('[data-kind]');
    if (lg) { const k = lg.dataset.kind; if (!HIDE.delete(k)) HIDE.add(k); $('#loc').innerHTML = locCard(); return $('[data-kind=' + k + ']').focus({ preventScroll: true }); }
    const ty = e.target.closest('[data-type]');
    if (ty) { const k = ty.dataset.type; if (!HIDET.delete(k)) HIDET.add(k); const at = ty.closest('#loc') ? '#loc' : '#mv'; $('#loc').innerHTML = locCard(); $('#mv').innerHTML = mvCard(); return $(at + ' [data-type="' + k + '"]').focus({ preventScroll: true }); }
    const bl = e.target.closest('[data-ball]');
    if (bl) { const n = Number(bl.dataset.ball); S.ball = S.ball === n ? -1 : n; drawBall(); return $('tr.ball[data-ball="' + n + '"] button').focus({ preventScroll: true }); }
    const sb = e.target.closest('tr.sub');
    if (sb) { const n = Number(sb.dataset.n); S.sub = S.sub === n ? -1 : n; S.ball = -1; return drawSel(); }
    // 타석을 고른 채 그 경기를 누르면 경기 전체로 돌아갑니다.
    if (y) { S.sel = S.sel === y.dataset.k && !one() ? '' : y.dataset.k; S.sub = -1; S.ball = -1; return drawSel(); }
    if (e.target.closest('[data-unsel]')) { S.sel = ''; S.sub = -1; return drawSel(); }
    if (c) { const k = c.dataset.clr; S[k] = null; found[k] = []; load(); $('#q-' + k).focus(); }
    else if (b) { if (b.parentNode.id === 'by') { S.by = b.dataset.k; S.sel = ''; S.more = false; draw(); } else if (b.parentNode.id === 'col') { S.col = b.dataset.k; $('#loc').innerHTML = locCard(); $('#col [data-k=' + S.col + ']').focus({ preventScroll: true }); } else { const id = b.parentNode.id; S.view = b.dataset.k; $('#loc').innerHTML = locCard(); $('#mv').innerHTML = mvCard(); drawBall(); $('#' + id + ' [data-k=' + S.view + ']').focus({ preventScroll: true }); } }
    else if (e.target.closest('#more')) { S.more = !S.more; draw(); }
    else if (r && r.dataset.p !== undefined) { S[S.b ? 'p' : 'b'] = OPP.rows[Number(r.dataset.p)].who; load(); scrollTo(0, 0); }
  });
  const q0 = new URLSearchParams(location.search), stub = (v) => (/^\d+$/.test(v || '') ? { id: Number(v), name: '', team: '', throw: '', bat: '' } : null);
  S.b = stub(q0.get('b')); S.p = stub(q0.get('p'));
  load();
})();
