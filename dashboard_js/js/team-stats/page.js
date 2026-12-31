/*
 * 팀 통계 페이지 조립입니다. 상태(탭·묶음·시즌·팀·기간·정렬·칸)와 주소,
 * 화면 그리기, 이벤트를 맡습니다.
 *
 * 계산은 metrics.js, 칸 정의는 columns.js, 데이터는 data.js, 표는
 * table.js, 상대 전적·월별은 record.js, 샐러리캡 탭은 cap.js, 연봉 효율 탭은 pay.js(연봉 예상은 payforecast.js), 뎁스차트 탭은 depth.js,
 * 지명·이적 탭은 draft.js(이적은 deals.js, 연표는 timeline.js)가 합니다. 위쪽 순수 함수는 Node 로 검증하고, 아래 화면 부분은 브라우저에서만 돕니다.
 */
(function (root) {
  'use strict';
  const TS = root.TeamStats = root.TeamStats || {};

  const TABS = ['bat', 'pit', 'rec', 'cap', 'pay', 'depth', 'draft'];
  // 지표 묶음(대시보드·표준·고급·사용자 지정)이 없는 탭입니다.
  const NO_GROUP = ['rec', 'cap', 'pay', 'depth', 'draft'];
  // 자료와 시즌을 따로 갖고 자기 자리(ts-cap·ts-pay·ts-depth·ts-draft)에 그리는 탭입니다. 기간은 고르지 않습니다.
  const OWN = ['cap', 'pay', 'depth', 'draft'];
  // 페이지 제목 아래의 설명입니다. 지금 탭의 설명만 보입니다.
  const INTRO = {
    bat: '구단별 타격 기록입니다. 지표 이름에 마우스를 올리면 뜻이 나오고 누르면 정렬됩니다.',
    pit: '구단별 투구 기록입니다. 지표 이름에 마우스를 올리면 뜻이 나오고 누르면 정렬됩니다.',
    rec: '구단별 승패와 득실, 상대 전적, 월별 승률입니다.',
    cap: '구단별 연봉 상위 40명 합계를 상한액과 견줍니다. 구단을 누르면 선수별 연봉이 열립니다.',
    pay: '선수가 받은 돈에 비해 WAR을 얼마나 냈는지 봅니다.',
    depth: '구단마다 어느 포지션을 누가 맡는지 봅니다.',
    draft: '신인지명과 트레이드, 2차 드래프트, FA로 얻은 WAR을 구단끼리 견줍니다.',
  };
  // 시즌을 고르지 않는 탭입니다.
  const NO_SEASON = ['pay', 'depth', 'draft'];
  const GROUP_KEYS = ['dash', 'std', 'adv', 'custom'];
  const PBP_MIN = 2008;

  const okKey = k => /^[a-z0-9]+$/.test(k || '');
  const okDate = d => /^\d{4}-\d{2}-\d{2}$/.test(d || '');
  const oneOf = (v, list) => (list.includes(v) ? v : '');

  /** 주소의 ?… 를 상태로 읽습니다. 잘못된 값은 기본값으로 둡니다. */
  function parseState(search) {
    const p = new URLSearchParams(search || '');
    const g = k => p.get(k) || '';
    return {
      tab: TABS.includes(g('tab')) ? g('tab') : 'bat',
      group: GROUP_KEYS.includes(g('group')) ? g('group') : 'dash',
      season: /^\d{4}$/.test(g('season')) ? Number(g('season')) : null,
      team: g('team'),
      start: okDate(g('start')) ? g('start') : '',
      end: okDate(g('end')) ? g('end') : '',
      sort: okKey(g('sort')) ? g('sort') : '',
      dir: g('dir') === 'asc' || g('dir') === 'desc' ? g('dir') : '',
      cols: g('cols').split(',').filter(okKey),
      // 샐러리캡 예외 선수(구단:선수 ID, 쉼표로 여러 구단)입니다.
      ex: parseEx(g('ex')),
      // 연봉 효율 탭: 보기, 타자·투수, 다년 계약·그 밖, 모두 보기입니다.
      view: oneOf(g('view'), ['next', 'expect']) || 'last',
      kind: oneOf(g('kind'), ['bat', 'pit']),
      term: oneOf(g('term'), ['multi', 'single']),
      all: g('all') === '1',
      // 뎁스차트 탭의 보기입니다. 기본은 다음 시즌 예상이고, 연봉 효율 탭과 같은 주소 칸(view)을 씁니다.
      look: g('view') === 'last' ? 'last' : 'next',
      // 지명·이적 탭: 보기(cmp 는 결과 비교), 지명 연도, 이동 종류입니다. view 와 kind 는 다른 탭과 같은 주소 칸을 씁니다.
      dview: oneOf(g('view'), ['team', 'line']) || 'cmp',
      year: /^\d{4}$/.test(g('year')) ? Number(g('year')) : null,
      mk: oneOf(g('kind'), ['draft', 'trade', 'second', 'fa']),
    };
  }

  /** 'SSG:123,두산:456' → { SSG: '123', 두산: '456' }. 모양이 틀린 조각은 버립니다. */
  function parseEx(v) {
    const out = {};
    String(v || '').split(',').forEach(function (s) {
      const m = /^([^:]{1,16}):(\d{1,10})$/.exec(s.trim());
      if (m) out[m[1]] = m[2];
    });
    return out;
  }

  /** 상태를 주소의 ?… 로 씁니다. */
  function toSearch(s) {
    const p = new URLSearchParams();
    p.set('tab', s.tab);
    if (!NO_GROUP.includes(s.tab)) p.set('group', s.group);
    if (s.season && !NO_SEASON.includes(s.tab)) p.set('season', String(s.season));
    if (s.team) p.set('team', s.team);
    if (s.tab === 'pay') {
      if (s.view !== 'last') p.set('view', s.view);
      if (s.kind) p.set('kind', s.kind);
      if (s.term) p.set('term', s.term);
    }
    if (s.tab === 'depth' && s.look === 'last') p.set('view', 'last');
    if (s.tab === 'draft') {
      if (s.dview !== 'cmp') p.set('view', s.dview);
      if (s.dview === 'cmp' && s.year) p.set('year', String(s.year));
      if (s.dview !== 'team' && s.mk) p.set('kind', s.mk);
      if (s.dview !== 'cmp' && s.all) p.set('all', '1');
    }
    if (s.start && s.end && !OWN.includes(s.tab)) { p.set('start', s.start); p.set('end', s.end); }
    if (s.sort && s.tab !== 'cap' && s.tab !== 'depth') { p.set('sort', s.sort); p.set('dir', s.dir || 'desc'); }
    if (s.tab === 'pay' && s.all) p.set('all', '1');
    if (!NO_GROUP.includes(s.tab) && s.group === 'custom' && s.cols && s.cols.length) p.set('cols', s.cols.join(','));
    const ex = s.ex ? Object.keys(s.ex).filter(k => s.ex[k]).map(k => `${k}:${s.ex[k]}`) : [];
    if (s.tab === 'cap' && ex.length) p.set('ex', ex.join(','));
    return '?' + p.toString();
  }

  /** 지금 보일 칸입니다. */
  function visibleKeys(tab, group, mode, season, custom) {
    const C = TS.columns;
    let keys;
    if (tab === 'rec') keys = C.REC_KEYS.slice();
    else if (group === 'custom') keys = (custom && custom.length ? custom : C.GROUPS[tab].dash).slice();
    else keys = C.GROUPS[tab][group].slice();
    // 2007 이전은 wRC+ 가 비므로 대시보드에 OPS+ 를 붙입니다.
    if (tab === 'bat' && group === 'dash' && season < PBP_MIN && !keys.includes('opsp')) {
      const i = keys.indexOf('wrcp');
      keys.splice(i < 0 ? keys.length : i + 1, 0, 'opsp');
    }
    if (mode === 'range' && tab !== 'rec') {
      keys = keys.map(k => (tab === 'pit' && k === 'era' ? 'ra9' : k));
      keys = keys.filter((k, i) => keys.indexOf(k) === i);
      keys = keys.filter(k => { const d = C.def(tab, k); return d && d.range; });
    }
    return keys.filter(k => C.def(tab, k));
  }

  const SORT_PREF = {
    bat: [['wrcp', 'desc'], ['opsp', 'desc'], ['avg', 'desc'], ['ops', 'desc']],
    pit: [['era', 'asc'], ['ra9', 'asc'], ['fip', 'asc'], ['whip', 'asc']],
    rec: [['pct', 'desc']],
  };

  // rows 를 주면 모든 팀이 값 없음(null)인 칸(예: 2007년 이전 wRC+)은 기본 정렬에서 건너뜁니다.
  function defaultSort(tab, keys, rows) {
    const has = k => !rows || !rows.length || rows.some(r => r && r[k] != null && !Number.isNaN(r[k]));
    for (const [k, d] of SORT_PREF[tab]) if (keys.includes(k) && has(k)) return { key: k, dir: d };
    return { key: keys[0], dir: 'desc' };
  }

  function pickSort(st, keys, rows) {
    if (st.sort && keys.includes(st.sort)) return { key: st.sort, dir: st.dir || 'desc' };
    return defaultSort(st.tab, keys, rows);
  }

  /**
   * 기간 입력의 기본값 { start, end } 입니다(두 주, 순수 함수).
   * 끝: 진행 중인 시즌이면 오늘(한국 시각), 아니면 그 시즌 마지막 정규시즌 경기 날짜,
   *     그 날짜를 아직 모르거나 못 받았으면 9월 30일입니다.
   * 시작: 끝 − 13일. 첫 경기 날짜를 알면 그보다 앞서지 않습니다.
   * state 는 season.js loadSeasonState 결과(없으면 null), today 는 kstToday() 결과입니다.
   */
  function rangeDefault(y, state, today) {
    const end = state && state.live ? today.iso : (state && state.lastRegularDate) || `${y}-09-30`;
    let start = new Date(Date.parse(end + 'T00:00:00Z') - 13 * 86400000).toISOString().slice(0, 10);
    if (state && state.firstDate && start < state.firstDate) start = state.firstDate;
    return { start: start, end: end };
  }

  /** 기간 단추의 글자입니다. 표가 시즌 누적인지 고른 기간인지 늘 적어 둡니다. 기간은 한 시즌 안이라 해는 적지 않습니다. */
  function rangeLabel(st, open) {
    const md = d => d.split('-').slice(1).map(Number).join('/');
    if (st.start && st.end) return `기간: ${md(st.start)}~${md(st.end)}`;
    return open ? '기간 닫기' : '기간: 시즌 전체';
  }

  /** 정렬한 칸을 굵게 표시합니다. phone 이면 그 칸을 맨 앞(팀 이름 바로 옆)으로 옮깁니다. 칸 정의는 바꾸지 않습니다. */
  function sortedCols(cols, key, phone) {
    const out = cols.map(c => (c.key === key ? Object.assign({}, c, { cls: [c.cls, 'ts-sorted'].filter(Boolean).join(' ') }) : c));
    if (!phone) return out;
    return out.filter(c => c.key === key).concat(out.filter(c => c.key !== key));
  }

  // ===== 화면(브라우저에서만) =====

  const SEASON_CAVEAT = '출처: 네이버 스포츠 선수 기록을 팀별로 합산해 계산합니다. 비율 지표는 성분에서 다시 계산합니다. 시즌 중 트레이드된 선수는 그 시즌 기록 전체가 한 팀으로 잡혀 팀 합산이 조금 어긋날 수 있습니다.';
  const LIVE_SEASON_CAVEAT = ' 진행 중인 시즌은 최신 일일 갱신 기준이라 실시간 순위와 1~2경기 차이가 날 수 있습니다.';
  const OLD_CAVEAT = ' 2007년 이전은 파크팩터가 없어 OPS+·ERA-·FIP-를 구장 보정 없이 계산했고, wOBA·wRC+는 2008년부터 있습니다.';
  const RANGE_CAVEAT = '선택한 기간 안에 끝난 경기의 경기 기록(PBP)을 집계합니다. 시즌 누적과 산출 방식이 달라 수치가 다를 수 있습니다.';
  const REC_CAVEAT = '승패는 공식 순위표입니다. 득점·실점과 홈·원정·1점차·월별·상대 전적은 정규시즌 경기 결과에서 셉니다(2008년부터). 2007년 이전 득점·실점은 공식 선수 기록 합계입니다.';
  const REC_RANGE_CAVEAT = '선택한 기간의 정규시즌 경기 결과로 승패·득실을 셉니다.';
  const LEAGUE2_CAVEAT = ' 1999·2000년은 드림·매직 양대 리그라 승차는 리그 안에서 잰 값입니다.';
  const LIVE_CAVEAT = ' 진행 중인 시즌의 승패와 경기 수는 네이버 스포츠 실시간 순위입니다.';

  const S = {
    st: null, seasons: [], refs: { errors: [] },
    season: {}, games: {}, range: {}, standings: null,
    custom: { bat: null, pit: null }, panelOpen: false, rangeOpen: false,
    // pbpMax: 기록이 있는 가장 최근 시즌(시즌 목록 맨 앞). '기록 있음' 판단에만 씁니다.
    // kst: 한국 시각 오늘. state: 시즌 → season.js loadSeasonState 결과(진행 중 판단·기간 기본값).
    seasonErrors: [], seq: 0, last: null, pbpMax: 0, cap: null, capContracts: null, pay: null, payForecast: null, depth: null, draft: null,
    kst: null, state: {}, stateLoading: {},
  };

  let tipHide = function () {};

  function $(id) { return document.getElementById(id); }
  const PHONE = typeof root.matchMedia === 'function' ? root.matchMedia('(max-width: 640px)') : { matches: false };
  /** 고르기의 '전체'입니다. 휴대폰에서는 이름표를 숨기므로 '팀 전체'처럼 적습니다. */
  function allText(what) { return PHONE.matches ? `${what} 전체` : '전체'; }
  /** 화면을 그리는 상태입니다. phone 이면 지명 성과·남은 계약 평가·연봉 예상도 정렬한 칸을 이름 옆에 둡니다. 주소에는 남기지 않습니다. */
  function viewState() { return Object.assign({}, S.st, { phone: PHONE.matches }); }
  function mode() { return !OWN.includes(S.st.tab) && S.st.start && S.st.end ? 'range' : 'season'; }
  function ymd(d) { return Number(String(d).replace(/-/g, '')); }
  function fmtYmd(n) {
    const s = String(n === null || n === undefined ? '' : n);
    return s.length === 8 ? `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}` : s;
  }
  function teamHref(t) {
    return typeof root.teamRecordHref === 'function' ? root.teamRecordHref(t, '') : null;
  }
  function keysNow() {
    return visibleKeys(S.st.tab, S.st.group, mode(), S.st.season, S.custom[S.st.tab]);
  }

  /** 진행 중인 시즌인지입니다(js/stats/season.js 판단). 한국 시각 올해 시즌 판단은 init 에서 받아 둡니다. */
  function liveSeason(y) {
    const s = S.state[y];
    return !!(s && s.live);
  }

  function writeUrl(replace) {
    const st = S.st;
    st.cols = !NO_GROUP.includes(st.tab) && st.group === 'custom' ? (S.custom[st.tab] || []) : [];
    const url = location.pathname + toSearch(st);
    if (replace) history.replaceState(null, '', url);
    else history.pushState(null, '', url);
  }

  /** 샐러리캡 탭의 다음 시즌 계약 주소인지입니다. 그 시즌이 정말 있는지는 renderCap 이 봅니다. */
  function aheadCap(st, latest) { return st.tab === 'cap' && st.season === latest + 1; }

  /** 상태를 받은 시즌 목록에 맞춥니다. */
  function normalize() {
    const st = S.st;
    if (!st.season || !(S.seasons.includes(st.season) || aheadCap(st, S.seasons[0]))) st.season = S.seasons[0];
    if (mode() === 'range') {
      const y = String(st.season);
      const ok = st.season >= PBP_MIN && st.start.slice(0, 4) === y && st.end.slice(0, 4) === y;
      if (!ok) { st.start = ''; st.end = ''; }
      else if (st.start > st.end) { const t = st.start; st.start = st.end; st.end = t; }
    }
    if (st.group === 'custom' && st.cols.length) S.custom[st.tab] = st.cols.slice();
  }

  /** 기간 입력을 고른 시즌에 묶습니다. 경기 기록이 없는 시즌이면 막습니다. */
  function syncRange() {
    const y = S.st.season;
    const a = $('range-start'), b = $('range-end'), go = $('range-go'), note = $('range-note');
    const has = y >= PBP_MIN && y <= S.pbpMax;
    [a, b, go].forEach(el => { el.disabled = !has; });
    go.title = has ? '' : '이 시즌은 경기 기록이 없습니다';
    $('range-clear').hidden = mode() !== 'range';
    if (!has) {
      a.value = '';
      b.value = '';
      note.textContent = `${y} 시즌은 경기 기록이 없어 기간별로 볼 수 없습니다 (경기 기록은 ${PBP_MIN}년부터입니다)`;
      return;
    }
    a.min = b.min = `${y}-01-01`;
    a.max = b.max = `${y}-12-31`;
    if (mode() === 'range') { a.value = S.st.start; b.value = S.st.end; return; }
    // 기본 두 주입니다(rangeDefault). 그 시즌 경기 일정을 아직 모르면 9월 30일 기준으로 두었다가 받으면 다시 맞춥니다.
    const def = rangeDefault(y, S.state[y] || null, S.kst);
    a.value = def.start;
    b.value = def.end;
    note.textContent = '';
    if (!S.state[y]) loadStateFor(y, def);
  }

  /**
   * 그 시즌의 경기 일정 요약(season.js)을 받아 기간 기본값을 다시 맞춥니다. 받는 동안
   * 다른 시즌·기간으로 옮겼거나 날짜를 고쳤으면 덮어쓰지 않습니다. 실패하면 콘솔에만
   * 남기고 9월 30일 기준을 그대로 둡니다.
   */
  function loadStateFor(y, shown) {
    if (S.stateLoading[y]) return;
    S.stateLoading[y] = TS.season.loadSeasonState(root.KBO_API_BASE, y).then(function (r) {
      S.state[y] = r;
      if (r.failed) console.warn(`${y} 시즌 경기 일정을 받지 못해 기간 기본값을 9월 30일 기준으로 둡니다`, r.error);
      if (S.st.season === y && mode() !== 'range'
        && $('range-start').value === shown.start && $('range-end').value === shown.end) syncRange();
    });
  }

  /** 지금 화면에 필요한 데이터를 받습니다. 받은 것은 기억하고, 실패한 것은 다시 받습니다. */
  async function ensureData() {
    const st = S.st, y = st.season, D = TS.data, base = root.KBO_API_BASE;
    if (st.tab === 'cap') {
      if (!S.cap || !S.cap.ok) S.cap = await TS.cap.load(base);
      if (capNeedsContracts(st, S.cap) && !(S.capContracts && S.capContracts.ok)) S.capContracts = await TS.capContracts.load(base);
      return;
    }
    if (st.tab === 'pay') {
      if (st.view === 'expect') {
        if (!S.payForecast || !S.payForecast.ok) S.payForecast = await TS.payForecast.load(base);
      } else if (!S.pay || !S.pay.ok) S.pay = await TS.pay.load(base);
      return;
    }
    if (st.tab === 'depth') {
      if (!S.depth || !S.depth.ok) S.depth = await TS.depth.load(base);
      return;
    }
    if (st.tab === 'draft') {
      if (!S.draft || !S.draft.ok) S.draft = await TS.draft.load(base, S.draft);
      return;
    }
    const need = { season: false, games: false, range: false };
    if (mode() === 'range') {
      if (st.tab === 'rec') need.games = true; else need.range = true;
    } else {
      need.season = true;
      if (st.tab === 'rec' && y >= PBP_MIN) need.games = true;
    }
    const stale = x => !x || x.errors.length > 0;
    const jobs = [];
    if (need.season && stale(S.season[y])) jobs.push(D.loadSeason(base, y).then(r => { S.season[y] = r; }));
    if (need.games && stale(S.games[y])) jobs.push(D.loadGames(base, y).then(r => { S.games[y] = r; }));
    const rk = st.start + '|' + st.end;
    if (need.range && stale(S.range[rk])) jobs.push(D.loadRange(base, st.start, st.end).then(r => { S.range[rk] = r; }));
    // 진행 중인 시즌은 승패·경기 수를 실시간 순위로 받습니다(끝난 시즌에 다음 해 순위가 붙지 않게).
    if (need.season && liveSeason(y) && stale(S.standings)) jobs.push(D.loadStandings(base).then(r => { S.standings = r; }));
    await Promise.all(jobs);
  }

  /**
   * 진행 중인 시즌이면 실시간 순위, 아니면 null(저장된 순위표를 씀)입니다.
   * 실시간 순위를 못 받으면 알림을 남기고 저장된 순위표로 돌아갑니다.
   */
  function liveRank(alerts) {
    if (!liveSeason(S.st.season) || !S.standings) return null;
    if (S.standings.errors.length || !S.standings.teams.length) {
      errAlerts(alerts, S.standings.errors);
      alerts.push({ kind: 'warn', text: '실시간 순위를 받지 못해 저장된 순위표를 씁니다. 저장된 순위표는 시즌 중 갱신이 늦을 수 있습니다.' });
      return null;
    }
    return TS.metrics.rankFromStandings(S.standings.teams);
  }

  function errAlerts(list, errors) {
    (errors || []).forEach(function (e) {
      list.push({ kind: 'warn', text: `${e.what} 자료를 받지 못했습니다 (${e.error}). 이 자료가 필요한 칸은 '-'로 둡니다.` });
    });
  }

  function renderAlerts(list) {
    $('ts-alerts').innerHTML = list
      .map(a => `<div class="ts-alert ts-alert-${a.kind}">${TS.table.esc(a.text)}</div>`).join('');
  }

  function titleText() {
    const st = S.st;
    const what = st.tab === 'bat' ? '팀 타격' : st.tab === 'pit' ? '팀 투구' : '승패와 득실';
    if (mode() === 'range') return `${what} (기간별)`;
    return `${what} (${st.season} 시즌${st.tab === 'rec' ? '' : ' 누적'})`;
  }

  function fillTeams(names) {
    const el = $('team-select');
    const list = [...new Set(names.filter(Boolean))].sort((a, b) => a.localeCompare(b, 'ko'));
    if (S.st.team && !list.includes(S.st.team)) S.st.team = '';
    el.innerHTML = `<option value="">${allText('팀')}</option>`
      + list.map(t => `<option value="${TS.table.esc(t)}">${TS.table.esc(t)}</option>`).join('');
    el.value = S.st.team;
  }

  function fillSeasons() {
    const el = $('season-select');
    el.innerHTML = S.seasons.map(y => `<option value="${y}">${y}</option>`).join('');
    el.value = String(S.st.season);
  }

  function syncTabs() {
    const st = S.st;
    document.querySelectorAll('#ts-tabs [data-tab]').forEach(b => b.classList.toggle('active', b.dataset.tab === st.tab));
    document.querySelectorAll('#ts-groups [data-group]').forEach(b => b.classList.toggle('active', b.dataset.group === st.group));
    const own = OWN.includes(st.tab), pay = st.tab === 'pay', depth = st.tab === 'depth', draft = st.tab === 'draft';
    $('ts-groups').hidden = NO_GROUP.includes(st.tab);
    $('ts-rec-extra').hidden = st.tab !== 'rec';
    $('ts-intro').textContent = INTRO[st.tab];
    [['draft-kind', '종류'], ['pay-kind', '선수'], ['pay-term', '계약']].forEach(([id, what]) => { $(id).options[0].textContent = allText(what); });
    const range = $('ts-range-btn');
    range.hidden = $('team-record-link').hidden = own;
    range.textContent = rangeLabel(st, S.rangeOpen);
    range.setAttribute('aria-expanded', String(S.rangeOpen));
    $('ts-range-ctrl').hidden = own || !S.rangeOpen;
    $('range-note').hidden = own || !(S.rangeOpen || mode() === 'range');
    $('ts-main-card').hidden = own;
    $('ts-cap').hidden = st.tab !== 'cap';
    $('ts-pay').hidden = $('ts-pay-view').hidden = $('ts-pay-kind').hidden = !pay;
    $('ts-pay-term').hidden = !pay || st.view !== 'last';
    $('ts-depth').hidden = $('ts-depth-view').hidden = !depth;
    $('ts-draft').hidden = $('ts-draft-view').hidden = !draft;
    $('ts-draft-year').hidden = !draft || st.dview !== 'cmp';
    $('ts-draft-kind').hidden = !draft || st.dview !== 'line';
    $('ts-season-ctrl').hidden = NO_SEASON.includes(st.tab);
    if (draft) {
      document.querySelectorAll('#ts-draft-view [data-view]').forEach(b => b.classList.toggle('active', b.dataset.view === st.dview));
      $('draft-kind').value = st.mk;
    }
    if (depth) document.querySelectorAll('#ts-depth-view [data-view]').forEach(b => b.classList.toggle('active', b.dataset.view === st.look));
    if (pay) {
      document.querySelectorAll('#ts-pay-view [data-view]').forEach(b => b.classList.toggle('active', b.dataset.view === st.view));
      $('pay-kind').value = st.kind;
      $('pay-term').value = st.term;
    }
    if (own) $('range-note').textContent = '';
    $('col-panel').classList.toggle('hidden', !(!NO_GROUP.includes(st.tab) && st.group === 'custom' && S.panelOpen));
  }

  function syncRecordLink() {
    const a = $('team-record-link');
    const t = S.st.team;
    const href = t ? teamHref(t) : null;
    a.href = href ? `${href}&name=${encodeURIComponent(t)}` : 'team-record';
    a.textContent = t ? `${t} 기록실` : '기록실';
  }

  function renderColPanel() {
    const tab = S.st.tab;
    if (NO_GROUP.includes(tab)) return;
    const C = TS.columns, esc = TS.table.esc;
    const on = new Set(S.custom[tab] || C.GROUPS[tab].dash);
    const defs = C.ORDER[tab].map(k => C.def(tab, k));
    const isRange = mode() === 'range';
    $('col-list').innerHTML = defs.map(function (d) {
      const na = isRange && !d.range;
      const cls = [on.has(d.key) ? '' : 'off', na ? 'na' : ''].filter(Boolean).join(' ');
      return `<label class="${cls}" title="${esc(d.desc)}"><input type="checkbox" data-col="${d.key}"`
        + `${on.has(d.key) ? ' checked' : ''}${na ? ' disabled' : ''}>${esc(d.label)}</label>`;
    }).join('');
    $('col-count').textContent = `${on.size}개 / ${defs.length}개`;
  }

  /** 고른 시즌이 다음 시즌이라 계약 자료를 따로 받아야 하는지입니다. */
  function capNeedsContracts(st, cap) {
    const next = cap && cap.ok ? TS.cap.nextSeason(cap.data) : null;
    return next !== null && st.season === next;
  }

  /** 지금 상태를 그리는 데 필요한 데이터가 다 왔는지 봅니다. */
  function dataReady(st, store) {
    if (st.tab === 'cap') return !!store.cap && (!capNeedsContracts(st, store.cap) || !!store.capContracts);
    if (st.tab === 'pay') return st.view === 'expect' ? !!store.payForecast : !!store.pay;
    if (st.tab === 'depth') return !!store.depth;
    if (st.tab === 'draft') return !!store.draft;
    const y = st.season;
    if (st.start && st.end) {
      return st.tab === 'rec' ? !!store.games[y] : !!store.range[st.start + '|' + st.end];
    }
    if (!store.season[y]) return false;
    return !(st.tab === 'rec' && y >= PBP_MIN && !store.games[y]);
  }

  /** 연봉 효율 탭에서 지금 보기의 자료를 받지 못했는지입니다. 다시 고르면 다시 받습니다. */
  function payFailed(st, store) {
    const got = st.view === 'expect' ? store.payForecast : store.pay;
    return st.tab === 'pay' && !!got && !got.ok;
  }

  /** 받은 데이터로 지금 탭을 그립니다. 서버를 부르지 않습니다. 데이터가 아직이면 그리지 않습니다(받는 중인 refresh 가 그립니다). */
  function render() {
    if (!dataReady(S.st, S)) return;
    tipHide();
    if (S.st.tab === 'cap') { renderCap(); return; }
    if (S.st.tab === 'pay') { renderPay(); return; }
    if (S.st.tab === 'depth') { renderDepth(); return; }
    if (S.st.tab === 'draft') { renderDraft(); return; }
    const st = S.st, C = TS.columns, M = TS.metrics, T = TS.table, R = TS.record;
    const y = st.season, m = mode();
    const alerts = [];
    errAlerts(alerts, S.seasonErrors);
    errAlerts(alerts, S.refs.errors);
    // 진행 중 판단을 못 받았으면 올해 시즌을 진행 중으로 보고 있음을 알립니다(올해 시즌을 볼 때만).
    const ks = S.kst ? S.state[S.kst.y] : null;
    if (ks && ks.failed && y === S.kst.y) alerts.push({ kind: 'warn', text: TS.season.FAIL_TEXT });
    syncTabs();
    $('ts-title').textContent = titleText();

    const keys = keysNow();
    const cols = keys.map(k => C.def(st.tab, k));
    let rows = [], league = null, splits = null, caveat = '', gamesFailed = false;

    if (st.tab === 'rec') {
      if (m === 'range') {
        const g = S.games[y];
        errAlerts(alerts, g.errors);
        splits = M.gameSplits(g.games, ymd(st.start), ymd(st.end));
        rows = M.recordFromGames(splits);
        const n = rows.reduce((a, r) => a + r.g, 0) / 2;
        if (n) $('range-note').textContent = `반영: ${st.start} ~ ${st.end}, ${n}경기`;
        else $('range-note').textContent = g.errors.length ? '' : '해당 기간 경기 없음';
        caveat = REC_RANGE_CAVEAT;
      } else {
        const sd = S.season[y];
        errAlerts(alerts, sd.errors);
        const live = liveRank(alerts);
        const v = M.seasonView({ batters: sd.batters, pitchers: sd.pitchers, refs: S.refs, season: y, rank: live || undefined });
        if (y >= PBP_MIN) {
          const g = S.games[y];
          errAlerts(alerts, g.errors);
          if (g.errors.length) gamesFailed = true;
          else if (g.games.length) splits = M.gameSplits(g.games);
        }
        rows = M.recordTable(v.rank, v.batTotals, v.pitTotals, splits);
        // 경기 결과를 못 받았으면 득실 칸을 공식 합으로 몰래 바꾸지 않고 비웁니다.
        if (gamesFailed) {
          rows = rows.map(r => Object.assign({}, r, { r: null, ra: null, diff: null, pyth: null, expw: null, luck: null, runsFrom: 'none' }));
        }
        // 끝난 시즌에서 경기 결과가 공식 순위표와 다르면 알립니다. 진행 중
        // 시즌은 실시간 순위와 하루 차이가 정상이라 알리지 않습니다.
        if (splits && !liveSeason(y)) {
          let mm = M.recordMismatches(v.rank, splits);
          if (st.team) mm = mm.filter(x => x.team === st.team);
          if (mm.length) {
            alerts.push({
              kind: 'info',
              text: '경기 결과 원천이 공식 기록과 다른 경기(빠지거나 끊기거나 결과가 다른 경기)가 있어, 아래 팀의 득실·홈·원정·1점차·월별·상대 전적이 공식 기록과 조금 다릅니다: '
                + mm.map(x => `${x.team}(공식 ${x.official.w}-${x.official.l}-${x.official.d}, 경기 결과 ${x.games.w}-${x.games.l}-${x.games.d})`).join(', ') + '.',
            });
          }
        }
        if (!rows.length && !S.refs.errors.length) alerts.push({ kind: 'warn', text: `순위표에 ${y} 시즌이 없습니다.` });
        caveat = REC_CAVEAT + (y === 1999 || y === 2000 ? LEAGUE2_CAVEAT : '') + (live ? LIVE_CAVEAT : '');
      }
    } else if (m === 'range') {
      const rr = S.range[st.start + '|' + st.end];
      errAlerts(alerts, rr.errors);
      const ix = M.indexRefs(S.refs);
      const tbl = st.tab === 'bat' ? M.rangeBattingTable(rr.data, y, ix) : M.rangePitchingTable(rr.data, y, ix);
      rows = tbl.rows;
      league = rows.length ? tbl.league : null;
      alerts.push({ kind: 'info', text: '기간별은 경기 기록으로 세서 RBI·ERA·FIP 등은 없습니다. 계산할 수 없는 칸은 숨겼습니다.' });
      const d = rr.data || {};
      $('range-note').textContent = d.games ? `반영: ${fmtYmd(d.date_min)} ~ ${fmtYmd(d.date_max)}, ${d.games}경기` : (rr.errors.length ? '' : '해당 기간 경기 없음');
      caveat = d.note || RANGE_CAVEAT;
    } else {
      const sd = S.season[y];
      errAlerts(alerts, sd.errors);
      const live = liveRank(alerts);
      const v = M.seasonView({ batters: sd.batters, pitchers: sd.pitchers, refs: S.refs, season: y, rank: live || undefined });
      if (v.unmatched.length) {
        alerts.push({ kind: 'warn', text: `순위표와 선수 기록의 팀 이름이 맞지 않습니다: ${v.unmatched.join(', ')}. 이 팀의 경기 수는 '-'로 둡니다.` });
      }
      const tbl = st.tab === 'bat' ? v.bat : v.pit;
      rows = tbl.rows;
      league = rows.length ? tbl.league : null;
      caveat = SEASON_CAVEAT + (liveSeason(y) ? LIVE_SEASON_CAVEAT : '') + (y < PBP_MIN ? OLD_CAVEAT : '') + (live ? LIVE_CAVEAT : '');
    }

    fillTeams(rows.map(r => r.team));
    const shown = st.team ? rows.filter(r => r.team === st.team) : rows;
    const sort = pickSort(st, keys, rows);
    // 팀을 골랐을 때 # 는 전체 팀을 같은 정렬로 세운 순위입니다.
    let rankOf;
    if (st.team) {
      const sc = cols.find(c => c.key === sort.key);
      const rankMap = {};
      (sc ? T.sortRows(rows, sc.key, sort.dir, sc.kind) : rows).forEach((r, i) => { rankMap[r.team] = i + 1; });
      rankOf = r => rankMap[r.team];
    }
    S.last = { cols: cols, rows: shown, league: league, sort: sort, rankOf: rankOf };
    const teamCell = function (r) {
      const href = teamHref(r.team), name = T.esc(r.team);
      return TS.logo(r.team) + (href ? `<a class="player-link" href="${T.esc(href)}">${name}</a>` : name);
    };
    $('ts-table').innerHTML = shown.length
      ? T.renderTable({ cols: sortedCols(cols, sort.key, PHONE.matches), idCols: [{ key: 'team', label: '팀', cls: 'ts-team', html: teamCell }], rows: shown, league: league, sort: sort, rankOf: rankOf })
      : createEmptyState(m === 'range' ? '해당 기간 기록이 없습니다.' : '해당 시즌 기록이 없습니다.');

    if (st.tab === 'rec') {
      const order = rows.slice().sort((a, b) => (b.pct || 0) - (a.pct || 0)).map(r => r.team);
      $('ts-h2h').innerHTML = splits ? R.h2hHtml(splits, order, st.team) : (gamesFailed ? R.gamesErrorHtml() : R.noGamesHtml(y));
      $('ts-monthly').innerHTML = splits ? R.monthlyHtml(splits, order, st.team) : (gamesFailed ? R.gamesErrorHtml() : R.noGamesHtml(y));
    }
    $('caveat-note').textContent = caveat;
    renderAlerts(alerts);
    syncRecordLink();
    if (!$('col-panel').classList.contains('hidden')) renderColPanel();
  }

  /** 구단을 눌러 펼쳤으면 그 구단 카드 자리로 내려갑니다. */
  function scrollCap() {
    if (!S.capScroll) return;
    S.capScroll = false;
    const c = document.querySelector('#ts-cap .sc-open-card');
    if (c) c.scrollIntoView({ block: 'start', behavior: 'smooth' });
  }

  /**
   * 샐러리캡 탭을 그립니다. 시즌 목록은 구단 합계가 있는 시즌(2023~)과 맨 위의 다음 시즌 계약으로 바꿔 끼우고,
   * 다른 탭으로 돌아가면 fillSeasons 가 원래 목록으로 되돌립니다.
   */
  function renderCap() {
    const st = S.st, K = TS.cap, c = S.cap;
    syncTabs();
    const alerts = [];
    if (!c.ok) {
      $('ts-cap').innerHTML = createErrorMessage('샐러리캡 자료를 불러오지 못했습니다.');
      alerts.push({ kind: 'warn', text: `샐러리캡 자료를 받지 못했습니다 (${c.error}).` });
      renderAlerts(alerts);
      return;
    }
    const years = K.seasonsWithTotals(c.data);
    if (!years.length) {
      $('ts-cap').innerHTML = createEmptyState('샐러리캡 자료가 없습니다.');
      renderAlerts(alerts);
      return;
    }
    const next = K.nextSeason(c.data), ahead = next !== null && st.season === next, got = S.capContracts;
    if (ahead && !got.ok) alerts.push({ kind: 'warn', text: `${next} 계약을 받지 못해 ${years[0]} 시즌을 보여 줍니다 (${got.error}).` });
    if (!years.includes(st.season) && !(ahead && got.ok)) st.season = years[0];
    const sel = $('season-select');
    sel.innerHTML = (next !== null ? `<option value="${next}">${next} 계약</option>` : '') + years.map(y => `<option value="${y}">${y}</option>`).join('');
    sel.value = String(st.season);
    if (st.season === next) {
      fillTeams(got.data.teams.map(t => t.team));
      $('ts-cap').innerHTML = TS.capContracts.html(got.data, st.team);
      scrollCap();
      $('caveat-note').textContent = TS.capContracts.CAVEAT;
      renderAlerts(alerts);
      return;
    }
    const m = K.model(c.data, st.season, st.ex);
    fillTeams(m.teams.map(t => t.team));
    // 고른 구단(주소 team=)은 따로 된 화면이 아니라 그래프 아래 펼친 카드입니다(evan 26-12-21).
    $('ts-cap').innerHTML = K.allHtml(m, st.team);
    scrollCap();
    if (m.est) {
      alerts.push({ kind: 'info', text: `bstats 추정은 선수 표 연봉 칸(${m.est.as_of || '날짜 모름'} 기준)에 공개된 FA·다년 계약금 연평균을 더해 계산합니다. 계약금이 공개되지 않은 계약과 옵션 실지급액은 빠져 있고, 예외 선수 50% 조정은 하지 않아 발표 합계와 다를 수 있습니다.` });
    }
    $('caveat-note').textContent = K.CAVEAT;
    renderAlerts(alerts);
  }

  /** 연봉 효율 탭을 그립니다. 시즌은 고르지 않습니다. '연봉 예상'은 자료를 따로 받아, 못 받아도 다른 두 보기는 그대로입니다. */
  function renderPay() {
    const st = S.st, box = $('ts-pay'), expect = st.view === 'expect';
    const c = expect ? S.payForecast : S.pay, V = expect ? TS.payForecast : TS.pay, name = expect ? '연봉 예상' : '연봉 효율';
    syncTabs();
    $('caveat-note').textContent = V.CAVEAT;
    renderAlerts(c.ok ? [] : [{ kind: 'warn', text: `${name} 자료를 받지 못했습니다 (${c.error}).` }]);
    if (!c.ok || !c.data.players.length) {
      box.innerHTML = c.ok ? createEmptyState(`${name} 자료가 없습니다.`) : createErrorMessage(`${name} 자료를 불러오지 못했습니다.`);
      return;
    }
    fillTeams(c.data.players.map(p => p.team));
    // 표를 옆으로 민 자리는 다시 그려도 그대로 둡니다(휴대폰에서 정렬할 때).
    const old = box.querySelector('.ts-wrap'), left = old ? old.scrollLeft : 0;
    box.innerHTML = V.html(c.data, viewState());
    const now = box.querySelector('.ts-wrap');
    if (now) now.scrollLeft = left;
  }

  /** 뎁스차트 탭을 그립니다. 구단을 고르지 않았으면 목록의 첫 구단을 보이고, 이 탭에는 '전체'가 없습니다. */
  function renderDepth() {
    const st = S.st, c = S.depth, box = $('ts-depth'), D = TS.depth;
    syncTabs();
    $('caveat-note').textContent = D.CAVEAT;
    if (!c.ok || !c.data.season) {
      renderAlerts(c.ok ? [] : [{ kind: 'warn', text: `뎁스차트 자료를 받지 못했습니다 (${c.error}).` }]);
      box.innerHTML = c.ok ? createEmptyState('뎁스차트 자료가 없습니다.') : createErrorMessage('뎁스차트 자료를 불러오지 못했습니다.');
      return;
    }
    const d = c.data, next = D.isNext(d, st);
    renderAlerts(d.next ? [] : [{ kind: 'warn', text: `${d.next_season}년 예상에 필요한 자료를 받지 못해 ${d.season}년 실제 기용만 보입니다.` }]);
    document.querySelectorAll('#ts-depth-view [data-view]').forEach(function (b) {
      const last = b.dataset.view === 'last';
      b.textContent = last ? `${d.season}년 실제 기용` : `${d.next_season}년 예상`;
      b.disabled = !last && !d.next;
      b.classList.toggle('active', last !== next);
    });
    const sel = $('team-select');
    sel.innerHTML = D.teams(d).map(t => `<option value="${TS.table.esc(t)}">${TS.table.esc(t)}</option>`).join('');
    sel.value = D.teamOf(d, st);
    box.innerHTML = D.html(d, st);
  }

  /** 지명·이적 탭을 그립니다. 구단별 이력에는 '전체'가 없고, 고르지 않았으면 목록의 첫 구단을 보입니다. */
  function renderDraft() {
    const st = S.st, c = S.draft, box = $('ts-draft'), D = TS.draft, years = c.draft.ok ? c.draft.data.years : [];
    if (st.year && c.draft.ok && !years.includes(st.year)) st.year = null;
    syncTabs();
    $('caveat-note').textContent = D.CAVEAT;
    renderAlerts([['draft', '신인지명'], ['deals', '이적']].filter(x => !c[x[0]].ok).map(x => ({ kind: 'warn', text: `${x[1]} 자료를 받지 못했습니다 (${c[x[0]].error}).` })));
    if (c.ok && !years.length) { box.innerHTML = createEmptyState('지명·이적 자료가 없습니다.'); return; }
    if (!c.draft.ok && !c.deals.ok) { box.innerHTML = createErrorMessage('지명·이적 자료를 불러오지 못했습니다.'); return; }
    if (years.length) {
      const sel = $('draft-year');
      const unit = PHONE.matches ? '년 지명' : '';
      sel.innerHTML = `<option value="">${years[0]}~${years[years.length - 1]}${unit}</option>` + years.slice().reverse().map(y => `<option value="${y}">${y}${unit}</option>`).join('');
      sel.value = st.year ? String(st.year) : '';
    }
    fillTeams(D.teams(c));
    if (st.dview === 'team') {
      $('team-select').options[0].remove();
      $('team-select').value = D.teamOf(c, st);
    }
    const left = [...box.querySelectorAll('.ts-wrap')].map(x => x.scrollLeft);
    box.innerHTML = D.html(c, viewState());
    // 정렬할 때 표를 옆으로 민 자리를 그대로 둡니다(휴대폰).
    box.querySelectorAll('.ts-wrap').forEach((x, i) => { x.scrollLeft = left[i] || 0; });
  }

  /** 주소를 쓰고, 필요한 데이터를 받은 뒤 그립니다. 늦게 온 이전 응답은 버립니다. */
  async function refresh(opt) {
    opt = opt || {};
    const seq = ++S.seq;
    if (!opt.noUrl) writeUrl(opt.replace);
    syncTabs();
    $(OWN.includes(S.st.tab) ? `ts-${S.st.tab}` : 'ts-table').innerHTML = createLoadingSpinner();
    try {
      await ensureData();
    } catch (e) {
      if (seq !== S.seq) return;
      console.error(e);
      $('ts-table').innerHTML = createErrorMessage('팀 기록을 불러오는데 실패했습니다.');
      return;
    }
    if (seq !== S.seq) return;
    render();
  }

  async function copyLink() {
    const btn = $('link-btn');
    try {
      await navigator.clipboard.writeText(location.href);
      btn.textContent = '복사됨';
    } catch (e) {
      root.prompt('이 주소를 복사해 주세요', location.href);
    }
    setTimeout(() => { btn.textContent = '링크 복사'; }, 1500);
  }

  function bindTips() {
    let box = null;
    function hideTip() { if (box) box.style.display = 'none'; }
    tipHide = hideTip;
    window.addEventListener('scroll', hideTip, { passive: true });
    document.addEventListener('touchstart', function (e) {
      if (!(e.target.closest && e.target.closest('.ts-term, .fc-help'))) hideTip();
    }, { passive: true });
    const TERM = '.ts-term[data-col], .ts-term[data-tip], .fc-help[data-tip]';
    function showTip(e) {
      const el = e.target.closest && e.target.closest(TERM);
      if (!el) return;
      const own = TS[S.st.tab] || TS.cap;
      const d = el.dataset.tip ? own.TIPS[el.dataset.tip] : TS.columns.def(S.st.tab, el.dataset.col);
      if (!d) return;
      if (!box) {
        box = document.createElement('div');
        box.className = 'tip-box';
        document.body.appendChild(box);
      }
      box.innerHTML = d.html || TS.table.tipHtml(d);
      box.classList.toggle('tip-wide', !!d.html);
      box.style.display = 'block';
      const r = el.getBoundingClientRect();
      box.style.left = Math.max(8, Math.min(r.left, window.innerWidth - box.offsetWidth - 12)) + 'px';
      // 긴 도움말은 화면 아래로 잘리지 않게 끌어올립니다.
      box.style.top = Math.max(8, d.html ? Math.min(r.bottom + 6, window.innerHeight - box.offsetHeight - 8) : r.bottom + 6) + 'px';
    }
    function outTip(e) { if (e.target.closest && e.target.closest(TERM)) hideTip(); }
    document.addEventListener('mouseover', showTip);
    document.addEventListener('mouseout', outTip);
    document.addEventListener('focusin', showTip);
    document.addEventListener('focusout', outTip);
  }

  function bind() {
    $('ts-tabs').addEventListener('click', function (e) {
      const b = e.target.closest('[data-tab]');
      if (!b || b.dataset.tab === S.st.tab) return;
      const fromOwn = OWN.includes(S.st.tab);
      S.st.tab = b.dataset.tab;
      S.st.sort = '';
      S.st.dir = '';
      if (fromOwn) { normalize(); fillSeasons(); syncRange(); }
      refresh();
    });
    $('ts-groups').addEventListener('click', function (e) {
      const b = e.target.closest('[data-group]');
      if (!b) return;
      const g = b.dataset.group;
      if (g === 'custom') S.panelOpen = S.st.group === 'custom' ? !S.panelOpen : true;
      if (g !== S.st.group) { S.st.group = g; S.st.sort = ''; S.st.dir = ''; }
      writeUrl();
      render();
    });
    $('season-select').addEventListener('change', function (e) {
      S.st.season = Number(e.target.value);
      S.st.start = '';
      S.st.end = '';
      syncRange();
      refresh();
    });
    $('team-select').addEventListener('change', function (e) {
      S.st.team = e.target.value;
      writeUrl();
      render();
    });
    $('ts-range-btn').addEventListener('click', function () {
      S.rangeOpen = !S.rangeOpen;
      syncTabs();
    });
    // 기간을 고르거나 지우면 날짜 칸을 닫습니다. 고른 기간은 단추에 적힙니다.
    function rangeDone() {
      S.rangeOpen = false;
      syncRange();
      refresh();
      $('ts-range-btn').focus();
    }
    $('range-go').addEventListener('click', function () {
      const a = $('range-start').value, b = $('range-end').value;
      if (!a || !b) return;
      const yy = String(S.st.season) + '-';
      if (!a.startsWith(yy) || !b.startsWith(yy)) {
        $('range-note').textContent = `기간은 ${S.st.season}년 안에서 골라 주세요.`;
        return;
      }
      S.st.start = a <= b ? a : b;
      S.st.end = a <= b ? b : a;
      S.st.sort = '';
      S.st.dir = '';
      rangeDone();
    });
    $('range-clear').addEventListener('click', function () {
      S.st.start = '';
      S.st.end = '';
      rangeDone();
    });
    $('link-btn').addEventListener('click', copyLink);
    // 연봉 효율 탭: 보기 단추, 고르기, 구단 점, 정렬, 모두 보기입니다. 받은 자료로 다시 그리고, 고른 보기의 자료가 없으면 받습니다.
    function payChange(change) {
      Object.assign(S.st, change);
      if (payFailed(S.st, S) || !dataReady(S.st, S)) { refresh(); return; }
      writeUrl();
      render();
    }
    $('ts-pay-view').addEventListener('click', function (e) {
      const b = e.target.closest('[data-view]');
      if (b && b.dataset.view !== S.st.view) payChange({ view: b.dataset.view, sort: '', dir: '', all: false });
    });
    $('pay-kind').addEventListener('change', e => payChange({ kind: e.target.value }));
    $('pay-term').addEventListener('change', e => payChange({ term: e.target.value }));
    $('ts-pay').addEventListener('click', function (e) {
      const dot = e.target.closest('[data-team]'), th = e.target.closest('th.sortable'), more = e.target.closest('[data-all]');
      if (dot) payChange({ team: S.st.team === dot.dataset.team ? '' : dot.dataset.team });
      else if (more) payChange({ all: more.dataset.all === '1' });
      else if (th) {
        const cur = TS.pay.sortOf(S.st), k = th.dataset.key;
        payChange({ sort: k, dir: cur.key === k && cur.dir === 'desc' ? 'asc' : 'desc' });
      }
    });
    $('ts-depth-view').addEventListener('click', function (e) {
      const b = e.target.closest('[data-view]');
      if (!b || b.dataset.view === S.st.look) return;
      S.st.look = b.dataset.view;
      writeUrl();
      render();
    });
    // 지명·이적 탭: 보기를 바꾸면 고른 구단만 남깁니다. 구단 이름을 누르면 구단별 이력으로 갑니다.
    const draftView = (dview, more) => payChange(Object.assign({ dview, year: null, mk: '', sort: '', dir: '', all: false }, more));
    $('ts-draft-view').addEventListener('click', function (e) {
      const b = e.target.closest('[data-view]');
      if (b && b.dataset.view !== S.st.dview) draftView(b.dataset.view);
    });
    $('draft-year').addEventListener('change', e => payChange({ year: Number(e.target.value) || null }));
    $('draft-kind').addEventListener('change', e => payChange({ mk: e.target.value }));
    $('ts-draft').addEventListener('click', function (e) {
      const team = e.target.closest('[data-team]'), mk = e.target.closest('[data-mk]'), more = e.target.closest('[data-all]'), h = e.target.closest('th.sortable');
      if (team) { draftView('team', { team: team.dataset.team }); window.scrollTo(0, 0); }
      else if (mk) payChange({ mk: mk.dataset.mk });
      else if (more) payChange({ all: more.dataset.all === '1' });
      else if (h) {
        const on = h.classList.contains('sorted'), asc = on && h.querySelector('.sort-ind').textContent === '▼';
        payChange({ sort: h.dataset.key, dir: asc ? 'asc' : 'desc' });
      }
    });
    // 샐러리캡 탭: 구단 이름(표·막대)을 누르면 그 구단 화면, '구단 전체'를 누르면 돌아갑니다.
    $('ts-cap').addEventListener('click', function (e) {
      // 예외 선수 단추(data-ex="구단:선수")는 그 구단 예외 선수를 고르거나(다시 누르면) 취소합니다(주소 ex=).
      const x = e.target.closest('[data-ex]');
      if (x) {
        e.preventDefault();
        const i = x.dataset.ex.indexOf(':');
        const team = x.dataset.ex.slice(0, i), pid = x.dataset.ex.slice(i + 1);
        S.st.ex = Object.assign({}, S.st.ex);
        if (S.st.ex[team] === pid) delete S.st.ex[team]; else S.st.ex[team] = pid;
        writeUrl(true);
        render();
        return;
      }
      // 막대(data-open)·구단 이름(data-team)은 그래프 아래에 그 구단 카드를 펼치고(주소 team=),
      // 같은 구단을 다시 누르거나 '닫기'(data-open="")는 접습니다.
      const a = e.target.closest('[data-open], [data-team]');
      if (!a) return;
      e.preventDefault();
      const t = a.dataset.open !== undefined ? a.dataset.open : a.dataset.team;
      S.st.team = !t || S.st.team === t ? '' : t;
      S.capScroll = !!S.st.team;
      writeUrl();
      render();
    });
    $('ts-table').addEventListener('click', function (e) {
      const th = e.target.closest('th.sortable');
      if (!th) return;
      const k = th.dataset.key;
      const cur = pickSort(S.st, keysNow(), S.last && S.last.rows);
      if (cur.key === k) S.st.dir = cur.dir === 'asc' ? 'desc' : 'asc';
      else {
        const d = TS.columns.def(S.st.tab, k);
        S.st.dir = d && d.better === 'low' ? 'asc' : 'desc';
      }
      S.st.sort = k;
      render();
      writeUrl(true);
    });
    $('col-list').addEventListener('change', function (e) {
      const k = e.target.getAttribute('data-col');
      if (!k) return;
      const tab = S.st.tab;
      const on = new Set(S.custom[tab] || TS.columns.GROUPS[tab].dash);
      if (e.target.checked) on.add(k); else on.delete(k);
      S.custom[tab] = TS.columns.ORDER[tab].filter(x => on.has(x));
      writeUrl(true);
      render();
    });
    document.querySelectorAll('[data-col-preset]').forEach(function (b) {
      b.addEventListener('click', function () {
        const tab = S.st.tab;
        S.custom[tab] = b.dataset.colPreset === 'all' ? TS.columns.ORDER[tab].slice() : TS.columns.GROUPS[tab].dash.slice();
        writeUrl(true);
        render();
      });
    });
    $('col-close').addEventListener('click', function () {
      S.panelOpen = false;
      syncTabs();
    });
    window.addEventListener('popstate', function () {
      S.st = parseState(location.search);
      normalize();
      fillSeasons();
      syncRange();
      refresh({ noUrl: true });
    });
    // 휴대폰을 돌리거나 창 너비를 바꾸면 칸 순서와 고르기 글자를 다시 맞춥니다.
    if (PHONE.addEventListener) PHONE.addEventListener('change', function () { syncTabs(); render(); });
    bindTips();
  }

  async function init() {
    try {
      S.st = parseState(location.search);
      // 샐러리캡 구단 주소(?tab=cap&team=)로 들어오면 그 구단 카드 자리로 내려갑니다.
      S.capScroll = S.st.tab === 'cap' && !!S.st.team;
      $('ts-table').innerHTML = createLoadingSpinner();
      const base = root.KBO_API_BASE;
      S.kst = TS.season.kstToday();
      // 한국 시각 올해 시즌만 진행 중일 수 있어, 그 해 판단을 시즌 목록과 함께 받습니다.
      const got = await Promise.all([TS.data.loadSeasons(base), TS.data.loadRefs(base), TS.season.loadSeasonState(base, S.kst.y)]);
      S.seasons = got[0].seasons;
      S.seasonErrors = got[0].errors;
      S.refs = got[1];
      S.state[S.kst.y] = got[2];
      if (got[2].failed) console.warn(TS.season.FAIL_TEXT, got[2].error);
      S.pbpMax = S.seasons[0];
      normalize();
      if (S.st.group === 'custom') S.panelOpen = true;
      fillSeasons();
      syncRange();
      bind();
      await refresh({ replace: true });
    } catch (e) {
      console.error(e);
      $('ts-table').innerHTML = createErrorMessage('팀 기록을 불러오는데 실패했습니다.');
    }
  }

  const api = { parseState, toSearch, visibleKeys, defaultSort, pickSort, dataReady, payFailed, rangeDefault, aheadCap, rangeLabel, sortedCols, INTRO, TABS };
  TS.page = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (typeof document !== 'undefined' && document.getElementById('ts-table')) {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
    else init();
  }
})(typeof window !== 'undefined' ? window : globalThis);
