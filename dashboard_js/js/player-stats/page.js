/*
 * 선수 통계 페이지 조립입니다. 상태(탭·묶음·시즌·팀·포지션·최소·정렬·쪽·칸)와
 * 주소, 화면 그리기, 이벤트를 맡습니다.
 *
 * 계산은 stats/metrics.js, 칸 정의는 stats/columns.js(pdef·PGROUPS·PORDER),
 * 데이터는 stats/data.js, 표는 stats/table.js 가 합니다. 위쪽 순수 함수는
 * Node 로 검증하고, 아래 화면 부분은 브라우저에서만 돕니다.
 *
 * 설명 창·링크 복사는 팀 통계 page.js 와 비슷하지만, 팀 통계를
 * 건드리지 않으려고 따로 둡니다(설계 6장).
 */
(function (root) {
  'use strict';
  const TS = root.TeamStats = root.TeamStats || {};

  const TABS = ['bat', 'pit'];
  // 'pct' 는 백분위 묶음(Savant Percentile Rankings 순위표, js/stats/pctboard.js, 2026-12-20)입니다.
  // 'roll' 은 롤링 묶음(Savant Rolling Windows 순위표, js/stats/rollboard.js, 2026-12-20)입니다.
  // 'swtk' 는 Swing/Take 묶음(Savant Swing/Take 순위표, js/stats/swtake.js, 2026-12-20)입니다.
  // 'fc' 는 예측 묶음(2026-12-25)입니다. 시즌·최소를 쓰지 않습니다. 보기(fv)는 타격 탭에서
  // '' = wRC+(js/stats/forecast.js), 'war' = 타석·WAR 이고 투구 탭에서 '' = 선발, 'rp' = 구원입니다(js/stats/warforecast.js).
  const GROUPS_BY_TAB = { bat: ['dash', 'std', 'adv', 'sit', 'val', 'fc', 'roll', 'swtk', 'pct', 'custom'], pit: ['dash', 'std', 'adv', 'fc', 'pitch', 'loc', 'roll', 'swtk', 'pct', 'custom'] };
  const FC_VIEWS = { bat: ['war'], pit: ['rp'] };
  // 페이지 제목 아래의 설명입니다. 지금 탭의 설명만 보입니다.
  const INTRO = {
    bat: '선수별 타격 기록입니다. 지표 이름에 마우스를 올리면 뜻이 나오고 누르면 정렬됩니다.',
    pit: '선수별 투구 기록입니다. 지표 이름에 마우스를 올리면 뜻이 나오고 누르면 정렬됩니다.',
  };
  const SY_MODES = ['season', 'all', 'career'];
  const SPT_KEYS = ['', 'fb', 'br', 'os', 'FF', 'SI', 'FC', 'SL', 'ST', 'CU', 'CH', 'FS', 'KN', 'SV'];
  const SMIN_STEPS = [1, 100, 250, 500, 1000, 2000];
  const SMIN_DEFAULT = { all: 250, career: 1000 };
  // '구종' 묶음(Savant 모양, 2026-12-19)입니다. 보기 두 개와 보기별 고르기 값입니다.
  //   구종별 성적(view=stats): 구종 거르기 pt, 최소 투구 수 mp(q = 팀 경기당 2.5구), 최소 PA mpa
  //   구종 구성(view=arsenal): 값 val, 투수 손 hand
  //   구종 구분(view=tunnel, 2026-12-30): 비교 구종 pr, 상대 타자 손 vs, 구종마다 최소 투구 수 tn
  const VIEWS = ['stats', 'arsenal', 'tunnel'];
  const TN_STEPS = [60, 100, 150, 200, 300], TN_DEFAULT = 100;   // 60구는 오차가 커서 100구부터 견줍니다.
  const PT_CODES = ['FF', 'SI', 'FC', 'SL', 'ST', 'CU', 'CH', 'FS', 'KN', 'SV'];
  const MP_STEPS = [1, 10, 50, 100, 200, 300, 500];
  const MPA_STEPS = [1, 10, 25, 50, 100, 150, 200];
  const VAL_KEYS = ['pct', 'kmh', 'ivb', 'hb', 'vaa'];
  const MIN_STEPS = { bat: [50, 100, 200, 300], pit: [10, 30, 50, 100] };
  const SIZES = [50, 100, 0];
  const POS_ORDER = ['포수', '내야수', '외야수', '지명타자', '투수'];
  const PBP_MIN = 2008;

  /** 주소의 비교 구종(FF-SI)이 맞는 모양인지 봅니다. 앞뒤 순서는 구종 코드 순서입니다. */
  function okPair(k) {
    const p = k.split('-').map(c => PT_CODES.indexOf(c));
    return p.length === 2 && p[0] >= 0 && p[0] < p[1];
  }

  // 칸 키입니다. 구종 묶음 키(ff_kmh·pt_vaa 등)에 밑줄이 있습니다.
  const okKey = k => /^[a-z0-9_]+$/.test(k || '');

  // 앞 칸입니다. 이름은 선수 분석 페이지로 갑니다(같은 pages/ 폴더).
  // 이름·팀 칸은 모든 묶음에서 선수 얼굴·팀 이름 + 로고를 함께 보입니다(evan 26-12-20). 정의는 idCols()(아래).

  /** 주소의 ?… 를 상태로 읽습니다. 잘못된 값은 기본값으로 둡니다. */
  function parseState(search) {
    const p = new URLSearchParams(search || '');
    const g = k => p.get(k) || '';
    const tab = TABS.includes(g('tab')) ? g('tab') : 'bat';
    const m = g('min');
    let min = 'q';
    if (m === 'all') min = 'all';
    else if (/^\d+$/.test(m) && MIN_STEPS[tab].includes(Number(m))) min = Number(m);
    const pageNo = /^\d{1,4}$/.test(g('page')) ? Number(g('page')) : 1;
    const group = GROUPS_BY_TAB[tab].includes(g('group')) ? g('group') : 'dash';
    const pitch = group === 'pitch';
    const mp = g('mp');
    return {
      tab: tab,
      group: group,
      view: pitch && VIEWS.includes(g('view')) ? g('view') : 'stats',
      pt: pitch && PT_CODES.includes(g('pt')) ? g('pt') : '',
      mp: pitch && /^\d+$/.test(mp) && MP_STEPS.includes(Number(mp)) ? Number(mp) : 'q',
      mpa: pitch && MPA_STEPS.includes(Number(g('mpa'))) ? Number(g('mpa')) : 1,
      val: pitch && VAL_KEYS.includes(g('val')) ? g('val') : 'pct',
      hand: pitch && (g('hand') === 'R' || g('hand') === 'L') ? g('hand') : '',
      pr: pitch && okPair(g('pr')) ? g('pr') : '',
      vs: pitch && g('vs') === 'L' ? 'L' : 'R',
      tn: pitch && TN_STEPS.includes(Number(g('tn'))) ? Number(g('tn')) : TN_DEFAULT,
      season: /^\d{4}$/.test(g('season')) ? Number(g('season')) : null,
      team: g('team'),
      pos: tab === 'bat' ? g('pos') : '',
      min: min,
      sort: okKey(g('sort')) ? g('sort') : '',
      dir: g('dir') === 'asc' || g('dir') === 'desc' ? g('dir') : '',
      page: pageNo >= 1 ? pageNo - 1 : 0,
      size: g('size') === '100' ? 100 : g('size') === 'all' ? 0 : 50,
      cols: g('cols').split(',').filter(okKey),
      fv: group === 'fc' && FC_VIEWS[tab].includes(g('fv')) ? g('fv') : '',
      rm: group === 'roll' ? TS.rollboard.metricOf(g('rm')) : 'woba',
      sy: group === 'swtk' && SY_MODES.includes(g('sy')) ? g('sy') : 'season',
      spt: group === 'swtk' && SPT_KEYS.includes(g('spt')) ? g('spt') : '',
      smin: group === 'swtk' && SMIN_STEPS.includes(Number(g('smin'))) ? Number(g('smin')) : 0,
    };
  }

  /** 상태를 주소의 ?… 로 씁니다. 기본값은 적지 않습니다. */
  function toSearch(s) {
    const p = new URLSearchParams();
    p.set('tab', s.tab);
    p.set('group', s.group);
    if (s.group === 'pitch') {
      if (s.view !== 'stats') p.set('view', s.view);
      if (s.view === 'stats') {
        if (s.pt) p.set('pt', s.pt);
        if (s.mp !== 'q') p.set('mp', String(s.mp));
        if (s.mpa !== 1) p.set('mpa', String(s.mpa));
      } else if (s.view === 'tunnel') {
        if (s.pr) p.set('pr', s.pr);
        if (s.vs === 'L') p.set('vs', 'L');
        if (s.tn !== TN_DEFAULT) p.set('tn', String(s.tn));
      } else {
        if (s.val !== 'pct') p.set('val', s.val);
        if (s.hand) p.set('hand', s.hand);
      }
    }
    if (s.group === 'fc' && s.fv) p.set('fv', s.fv);
    if (s.group === 'roll' && s.rm && s.rm !== 'woba') p.set('rm', s.rm);
    if (s.group === 'swtk') {
      if (s.sy && s.sy !== 'season') p.set('sy', s.sy);
      if (s.spt) p.set('spt', s.spt);
      if (s.sy !== 'season' && s.smin) p.set('smin', String(s.smin));
    }
    if (s.season) p.set('season', String(s.season));
    if (s.team) p.set('team', s.team);
    if (s.tab === 'bat' && s.pos) p.set('pos', s.pos);
    if (s.min !== 'q') p.set('min', String(s.min));
    if (s.sort) { p.set('sort', s.sort); p.set('dir', s.dir || 'desc'); }
    if (s.page > 0) p.set('page', String(s.page + 1));
    if (s.size !== 50) p.set('size', s.size ? String(s.size) : 'all');
    if (s.group === 'custom' && s.cols && s.cols.length) p.set('cols', s.cols.join(','));
    return '?' + p.toString();
  }

  /** 예측 묶음의 보기(탭과 fv)마다 칸과 문구를 만드는 모듈입니다. */
  function forecastOf(tab, fv) {
    if (tab === 'pit') return fv === 'rp' ? TS.pitForecast.RP : TS.pitForecast.SP;
    return fv === 'war' ? TS.warForecast : TS.forecast;
  }

  /** 그 보기의 자료를 두는 자리 이름입니다. 선발과 구원은 한 번 받은 자료를 함께 씁니다. */
  function forecastSlot(tab, fv) { return tab === 'pit' ? 'pitForecast' : fv === 'war' ? 'warForecast' : 'forecast'; }

  /** 지금 보일 칸입니다. view 는 '구종' 묶음과 '예측' 묶음의 보기입니다. */
  function visibleKeys(tab, group, season, custom, view) {
    const C = TS.columns;
    const G = C.PGROUPS[tab];
    let keys;
    if (tab === 'pit' && group === 'pitch') return C.pitchKeys(view || 'stats').filter(k => C.pdef(tab, k));
    if (group === 'pct') return TS.pctboard.keys(tab);
    if (group === 'roll') return TS.rollboard.keys();
    if (group === 'swtk') return TS.swtake.keys();
    if (group === 'fc') return forecastOf(tab, view).keys();
    if (group === 'custom') keys = (custom && custom.length ? custom : G.dash).slice();
    else keys = (G[group] || G.dash).slice();
    // 2007 이전은 wRC+ 가 비므로 대시보드에 OPS+ 를 붙입니다(팀 통계와 같음).
    if (tab === 'bat' && group === 'dash' && season < PBP_MIN && !keys.includes('opsp')) {
      const i = keys.indexOf('wrcp');
      keys.splice(i < 0 ? keys.length : i + 1, 0, 'opsp');
    }
    return keys.filter(k => C.pdef(tab, k));
  }

  const SORT_PREF = {
    bat: [['wrcp', 'desc'], ['opsp', 'desc'], ['avg', 'desc'], ['ops', 'desc']],
    sit: [['risp', 'desc'], ['pa', 'desc']],
    val: [['war', 'desc'], ['pa', 'desc']],
    pit: [['era', 'asc'], ['fip', 'asc'], ['whip', 'asc']],
    // 구종 묶음: 구종별 성적은 Run Value(Savant 기본), 구종 구성은 포심 칸 순입니다.
    pitch: [['tdiff', 'desc'], ['terr', 'desc'], ['rv', 'desc'], ['ff', 'desc'], ['n', 'desc']],
    // 백분위 묶음: Run Value 백분위(Savant 기본과 비슷하게 가장 앞 칸).
    pct: [['pr_prv', 'desc'], ['pr_brv', 'desc']],
    swtk: [['st_all', 'desc']],
    loc: [['gl', 'desc'], ['gln', 'desc']],
    fc: [['fc_1', 'desc'], ['fc_2', 'desc'], ['fc_3', 'desc'], ['fw_1', 'desc'], ['fw_2', 'desc'], ['fw_3', 'desc']],
  };

  // rows 를 주면 모든 선수가 값 없음(null)인 칸(예: 2007년 이전 wRC+)은 기본 정렬에서 건너뜁니다.
  function hasValue(rows, k) {
    return !rows || !rows.length || rows.some(r => r && r[k] != null && !Number.isNaN(r[k]));
  }

  function defaultSort(tab, group, keys, rows) {
    const has = k => hasValue(rows, k);
    const pref = tab === 'bat' && (group === 'sit' || group === 'val') ? SORT_PREF[group]
      : tab === 'pit' && group === 'pitch' ? SORT_PREF.pitch
        : group === 'pct' ? SORT_PREF.pct
            : group === 'swtk' || group === 'loc' || group === 'fc' ? SORT_PREF[group] : SORT_PREF[tab];
    for (const [k, d] of pref) if (keys.includes(k) && has(k)) return { key: k, dir: d };
    return { key: keys[0], dir: 'desc' };
  }

  function pickSort(st, keys, rows) {
    if (st.sort && keys.includes(st.sort) && hasValue(rows, st.sort)) return { key: st.sort, dir: st.dir || 'desc' };
    return defaultSort(st.tab, st.group, keys, rows);
  }

  /**
   * 고른 조건(팀·포지션·최소)에 맞는 선수입니다. 규정 이상(min 'q')은
   * qualOf(row) 가 준 기준 { pa, outs } 로 보고, 기준을 모르면(null) 뺍니다.
   * 투수는 이닝을 아웃 수(outs)로 비교하고 포지션은 보지 않습니다.
   */
  function filterRows(rows, st, qualOf) {
    return (rows || []).filter(function (r) {
      if (st.team && r.team !== st.team) return false;
      if (st.tab === 'bat' && st.pos && r.pos !== st.pos) return false;
      if (st.min === 'all') return true;
      // 타석이 빈 줄(2017 일부)은 하한값(paMin)으로 봅니다. 하한값이 기준을 넘으면 실제 타석도 넘습니다.
      const pa = r.pa === null && r.paMin !== undefined ? r.paMin : r.pa;
      if (typeof st.min === 'number') return st.tab === 'bat' ? pa >= st.min : r.outs >= st.min * 3;
      const q = qualOf(r);
      if (!q) return false;
      return st.tab === 'bat' ? pa >= q.pa : r.outs >= q.outs;
    });
  }

  /** 순위표에 경기 수가 없는 팀이 있으면 true 입니다(그때만 시즌 공통 규정을 받습니다). */
  function needRegulation(teams, rank) {
    return (teams || []).some(t => !(rank && rank[t] && rank[t].g > 0));
  }

  // 팀 통계 고르개와 같은 순서입니다(한글 팀 먼저, 다음 영문 팀).
  function teamsOf(rows) {
    return [...new Set((rows || []).map(r => r.team).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'ko'));
  }

  function positionsOf(rows) {
    const order = p => { const i = POS_ORDER.indexOf(p); return i < 0 ? POS_ORDER.length : i; };
    return [...new Set((rows || []).map(r => r.pos).filter(Boolean))]
      .sort((a, b) => order(a) - order(b) || a.localeCompare(b, 'ko'));
  }

  /** 규정 최소의 이름입니다. 타자는 규정 타석, 투수는 규정 이닝입니다(evan 26-12-20). */
  function qualLabel(tab) { return tab === 'bat' ? '규정 타석 이상' : '규정 이닝 이상'; }

  function minOptions(tab) {
    const unit = tab === 'bat' ? '타석' : '이닝';
    return [{ v: 'q', label: qualLabel(tab) }, { v: 'all', label: '전체' }]
      .concat(MIN_STEPS[tab].map(n => ({ v: n, label: `${n}${unit}` })));
  }

  function minLabel(tab, min) {
    if (min === 'q') return qualLabel(tab);
    if (min === 'all') return '전체';
    return `${min}${tab === 'bat' ? '타석' : '이닝'} 이상`;
  }

  /** 표 제목입니다. 예: 타자 (2026, 규정 타석 이상 62명) */
  function titleText(st, n) {
    const parts = [String(st.season)];
    if (st.team) parts.push(st.team);
    if (st.tab === 'bat' && st.pos) parts.push(st.pos);
    parts.push(`${minLabel(st.tab, st.min)} ${n}명`);
    return `${st.tab === 'bat' ? '타자' : '투수'} (${parts.join(', ')})`;
  }

  /** 구종 묶음 표 제목입니다. n 은 투수 수입니다(구종별 성적도 줄 수가 아니라 사람 수, evan 26-12-20). 예: 구종별 성적 (2026, 30이닝 이상, 포심, Qualified, 54명) */
  function pitchTitleText(st, n) {
    const parts = [String(st.season)];
    if (st.team) parts.push(st.team);
    if (st.view === 'tunnel') {
      parts.push(st.vs === 'L' ? '좌타 상대' : '우타 상대');
      if (st.pr) parts.push(TS.tunnel.pairLabel(st.pr));
      parts.push(`구종마다 ${st.tn}구 이상`);
      return `구종 구분 (${parts.join(', ')}, ${n}명)`;
    }
    parts.push(minLabel(st.tab, st.min));
    if (st.view === 'arsenal') {
      if (st.hand) parts.push(st.hand === 'L' ? '좌투' : '우투');
      return `구종 구성 (${parts.join(', ')}, ${n}명)`;
    }
    if (st.pt) parts.push(TS.arsenal.LONG[st.pt] || st.pt);
    parts.push(st.mp === 'q' ? 'Qualified' : `${st.mp}구 이상`);
    if (st.mpa > 1) parts.push(`${st.mpa}타석 이상`);
    return `구종별 성적 (${parts.join(', ')}, ${n}명)`;
  }

  /** 표 위(제목 줄)·아래 쪽 넘기기를 같은 내용으로 그립니다(evan 26-12-20: 위에서도 넘기기). */
  function setPager(html) {
    $('ts-pager').innerHTML = html;
    $('ts-pager-top').innerHTML = html;
  }

  /** 제목 옆 ? 단추의 도움말입니다(예측·롤링). */
  function setHelp(text) { $('fc-help').dataset.tip = $('fc-help-text').textContent = text; }

  /** 표 아래 쪽 넘기기 줄입니다. pg 는 table.pageOf 결과, size 는 한 쪽 인원(0 = 전체)입니다. */
  function pagerHtml(pg, total, size) {
    const btn = (k, label, off) => `<button type="button" class="tabbtn" data-page="${k}"${off ? ' disabled' : ''}>${label}</button>`;
    let h = `<span class="text-muted">${total}명 중 ${total ? pg.start + 1 : 0}~${pg.end}</span>`;
    if (pg.count > 1) {
      h += btn('prev', '이전', pg.index === 0)
        + `<span class="ts-pager-no">${pg.index + 1} / ${pg.count}쪽</span>`
        + btn('next', '다음', pg.index >= pg.count - 1);
    }
    h += '<label>한 쪽 <select class="input ts-page-size">'
      + SIZES.map(v => `<option value="${v}"${v === size ? ' selected' : ''}>${v ? v + '명' : '전체'}</option>`).join('')
      + '</select></label>';
    return h;
  }

  // 표 아래 출처·주의 문구 카드는 지웠습니다(evan 26-12-20). 칸 뜻은 칸 제목 툴팁에 있습니다.

  function isPitchGroup(st) { return st.tab === 'pit' && st.group === 'pitch'; }
  function isTunnel(st) { return isPitchGroup(st) && st.view === 'tunnel'; }

  /** 지금 상태를 그리는 데 필요한 시즌 기록(구종 묶음이면 구종 집계까지)이 왔는지 봅니다. */
  function dataReady(st, store) {
    if (!(store.season && store.season[st.season])) return false;
    if (st.group === 'pct') {
      return st.tab === 'pit' ? !!(store.arsenal && store.arsenal[st.season])
        : !!(store.batVals && store.batVals[st.season]);
    }
    if (st.group === 'roll') return !!(store.rolls && store.rolls[rollKey(st)]);
    if (st.group === 'swtk') return !!(store.swtk && store.swtk[swtkKey(st)]);
    if (st.group === 'fc') return !!store[forecastSlot(st.tab, st.fv)];
    if (st.group === 'loc') return !!locMissing(st.season) || !!(store.loc && store.loc[st.season]);
    if (isTunnel(st)) return !!(store.tunnel && store.tunnel[st.season]);
    return !isPitchGroup(st) || !!(store.arsenal && store.arsenal[st.season]);
  }

  /** WAR 칸이 있는 보기인지 봅니다. 2007년 이전은 문자중계가 없어 WAR 도 없습니다. */
  function needWar(st) { return st.season >= PBP_MIN && ['dash', 'val', 'custom'].includes(st.group); }

  function warKey(st) { return st.season + ':' + st.tab; }

  /** 선수 줄에 WAR 과 항목을 붙입니다. values 는 loadWar 의 { 선수 ID: 행 } 입니다. 없으면 null 입니다. */
  function addWar(rows, values) {
    return rows.map(function (r) {
      const w = (values || {})[String(r.id)] || {};
      const sum = (a, b) => (typeof w[a] === 'number' && typeof w[b] === 'number' ? w[a] + w[b] : null);
      const one = k => (typeof w[k] === 'number' ? w[k] : null);
      return Object.assign({}, r, { wbat: one('bat'), wrun: sum('sb_runs', 'gdp_runs'), wpos: one('pos'),
        wrep: sum('lg', 'rep'), war: one('war') });
    });
  }

  // 위치 묶음 칸마다 더할 [구종 묶음, 카운트]입니다. 빈 값은 전부, 'bb' 는 빠른 공이 아닌 모든 공입니다.
  const LOC_CELLS = { gl: ['', ''], glfb: ['fb', ''], glbb: ['bb', ''], glah: ['', 'ahead'], glev: ['', 'even'],
    glbh: ['', 'behind'], glsl: ['sl', ''], glcu: ['cu', ''], glch: ['ch', ''], glfs: ['fs', ''] };

  /** 집계 줄([구종 묶음, 카운트, 공, 1점, 2점, 위치 가치 합])을 위치 묶음 칸 값으로 바꿉니다. 공이 모자라면 null 입니다. */
  function locValues(cells) {
    const out = { gln: cells.length ? cells.reduce((s, c) => s + c[2], 0) : null };
    Object.keys(LOC_CELLS).forEach(function (k) {
      const g = LOC_CELLS[k][0], c = LOC_CELLS[k][1];
      let n = 0, pts = 0;
      cells.forEach(function (x) {
        if ((g && (g === 'bb' ? x[0] === 'fb' : x[0] !== g)) || (c && x[1] !== c)) return;
        n += x[2];
        pts += x[3] + 2 * x[4];
      });
      out[k] = n >= TS.columns.LOC_MIN ? 100 * pts / n : null;
    });
    // 위치 가치 합이 빈 줄이 하나라도 있으면(표를 다시 채우기 전) 비웁니다.
    out.lv = out.gln >= TS.columns.LV_MIN && cells.every(x => typeof x[5] === 'number')
      ? 100 * cells.reduce((s, x) => s + x[5], 0) / out.gln : null;
    return out;
  }

  /** 선수 줄과 리그 줄에 위치 묶음 칸을 붙입니다. 리그는 그 시즌 모든 투수의 합입니다. */
  function addLoc(tbl, values) {
    const v = values || {};
    return { rows: tbl.rows.map(r => Object.assign({}, r, locValues(v[String(r.id)] || []))),
      league: Object.assign({}, tbl.league, locValues([].concat.apply([], Object.keys(v).map(k => v[k])))) };
  }

  /** 위치 묶음에 값이 없는 시즌의 안내입니다. 값이 있는 시즌은 null 입니다. */
  function locMissing(season) {
    return season < 2017 ? '공 위치 자료가 모자라 GoodLOC%는 2017년부터 있습니다.' : null;
  }

  /** 롤링 묶음 데이터 키입니다(시즌·역할, 세 구간을 한 번에 받음). */
  function rollKey(st) { return st.season + ':' + (st.tab === 'pit' ? 'P' : 'B'); }

  /** Swing/Take 데이터 키입니다(연도 또는 all·career, 역할, 구종). */
  function swtkKey(st) { return (st.sy === 'season' ? st.season : st.sy) + ':' + (st.tab === 'pit' ? 'P' : 'B') + ':' + (st.spt || ''); }
  /** 여러 시즌 보기의 최소 타석(고르지 않았으면 모드 기본값). */
  function sminNow(st) { return st.smin || SMIN_DEFAULT[st.sy] || 1; }

  // 휴대폰에서 '조건' 단추로 접는 고르기입니다(player-stats.html 의 #ps-cond 안과 같은 순서).
  const COND = ['pt', 'pr', 'vs', 'val', 'hand', 'spt', 'pos', 'min', 'smin', 'mp', 'tn', 'mpa'];

  /** 지금 화면에서 쓰는 접는 고르기입니다. { 이름: 기본값과 다르게 골랐는지 } 로 줍니다. */
  function condOf(st) {
    const o = {}, sw = st.group === 'swtk', multi = sw && st.sy !== 'season', pg = isPitchGroup(st), tun = isTunnel(st);
    if (pg && st.view === 'stats') Object.assign(o, { pt: !!st.pt, mp: st.mp !== 'q', mpa: st.mpa !== 1 });
    if (pg && st.view === 'arsenal') Object.assign(o, { val: st.val !== 'pct', hand: !!st.hand });
    if (tun) Object.assign(o, { pr: !!st.pr, vs: st.vs !== 'R', tn: st.tn !== TN_DEFAULT });
    if (sw) o.spt = !!st.spt;
    if (st.tab === 'bat') o.pos = !!st.pos;
    // 여러 시즌 보기는 규정이 뜻이 없어 최소 타석(smin)으로 고릅니다. 롤링은 'THEN·NOW 를 다 채운 선수(2N타석)'가
    // 기준이라 최소를 쓰지 않습니다(evan 26-12-21). 예측은 마지막 시즌 100타석(투수는 30이닝) 이상이 정해진 대상입니다.
    if (multi) o.smin = sminNow(st) !== SMIN_DEFAULT[st.sy];
    else if (st.group !== 'roll' && st.group !== 'fc' && !tun) o.min = st.min !== 'q';
    return o;
  }

  /** '조건' 단추의 글자입니다. 기본값과 다르게 고른 조건이 있으면 개수를 붙입니다. */
  function condLabel(st) {
    const o = condOf(st), n = Object.keys(o).filter(k => o[k]).length;
    return n ? `조건 ${n}` : '조건';
  }

  /** 정렬한 칸을 굵게 표시합니다. phone 이면 그 칸을 맨 앞(이름 바로 옆)으로 옮깁니다. 칸 정의는 바꾸지 않습니다(팀 통계와 같음). */
  function sortedCols(cols, key, phone) {
    const out = cols.map(c => (c.key === key ? Object.assign({}, c, { cls: [c.cls, 'ts-sorted'].filter(Boolean).join(' ') }) : c));
    if (!phone) return out;
    return out.filter(c => c.key === key).concat(out.filter(c => c.key !== key));
  }

  // ===== 화면(브라우저에서만) =====

  const S = {
    st: null, seasons: [], refs: { errors: [] },
    season: {}, standings: null, reg: null,
    // 시즌별 구종 집계(loadArsenal 결과)입니다. 구종 묶음·투수 백분위를 열 때만 받습니다.
    arsenal: {},
    // 시즌별 비교 구종 오답률(loadTunnel 결과)입니다. '구종 구분' 보기를 열 때만 받습니다.
    tunnel: {},
    // 시즌별 타자 가치·선구(loadBatterValues 결과)입니다. 타자 백분위를 열 때만 받습니다.
    batVals: {},
    // 롤링 순위표(loadRolling 결과, 세 구간)입니다. 키는 rollKey(시즌:역할)입니다.
    rolls: {},
    // 롤링 카드 '전체 보기' 상태입니다(구간 → true).
    rollOpen: {},
    // Swing/Take(loadSwingTake 결과)입니다. 키는 swtkKey(연도:역할:구종)입니다.
    swtk: {},
    // 수비 제외 WAR(loadWar 결과)입니다. 키는 warKey(시즌:탭)입니다.
    war: {},
    // wRC+ 예측(loadForecast 결과)입니다. 시즌과 상관없이 한 벌입니다.
    forecast: null,
    // 타자 타석·WAR 예측과 투수 이닝·WAR 예측(loadWarForecast 결과)입니다.
    warForecast: null,
    pitForecast: null,
    // 좋은 위치 집계(loadGoodLocation 결과)입니다. 키는 시즌입니다.
    loc: {},
    custom: { bat: null, pit: null }, panelOpen: false, condOpen: false, strip: '',
    seasonErrors: [], seq: 0, last: null,
    // 한국 시각 올해 시즌의 진행 중 판단(js/stats/season.js loadSeasonState 결과)입니다. init 에서 채웁니다.
    liveState: null,
  };

  let tipHide = function () {};

  function $(id) { return document.getElementById(id); }
  const PHONE = typeof root.matchMedia === 'function' ? root.matchMedia('(max-width: 640px)') : { matches: false };
  /** 화면에 그릴 칸입니다. 묶음 머리글이 있는 표는 칸을 옮기면 묶음이 깨지므로 순서를 그대로 둡니다. */
  function viewCols(cols, sort, grouped) { return sortedCols(cols, sort.key, PHONE.matches && !grouped); }

  /** 묶음 단추 줄의 양 끝을 흐리게 할지 정합니다. 가려진 단추가 있는 쪽만 흐립니다. */
  function stripEdges() {
    const el = $('ts-groups');
    el.classList.toggle('ps-left', el.scrollLeft > 1);
    el.classList.toggle('ps-right', el.scrollLeft + el.clientWidth < el.scrollWidth - 1);
  }

  /** 탭이나 묶음이 바뀌면 고른 묶음 단추가 보이게 옆으로 밉니다. */
  function showGroup() {
    const el = $('ts-groups'), on = el.querySelector('.active'), key = S.st.tab + ':' + S.st.group;
    if (on && S.strip !== key) el.scrollLeft = on.offsetLeft - (el.clientWidth - on.offsetWidth) / 2;
    S.strip = key;
    stripEdges();
  }
  function keysNow() { return visibleKeys(S.st.tab, S.st.group, S.st.season, S.custom[S.st.tab], S.st.group === 'fc' ? S.st.fv : S.st.view); }
  function forecastData() { return S[forecastSlot(S.st.tab, S.st.fv)]; }

  /** 진행 중인 시즌(없으면 null)입니다. 한국 시각 올해 시즌만 진행 중일 수 있습니다. */
  function liveYear() {
    return S.liveState && S.liveState.live ? S.liveState.season : null;
  }

  function writeUrl(replace) {
    const st = S.st;
    st.cols = st.group === 'custom' ? (S.custom[st.tab] || []) : [];
    const url = location.pathname + toSearch(st);
    if (replace) history.replaceState(null, '', url);
    else history.pushState(null, '', url);
  }

  /** 상태를 받은 시즌 목록에 맞춥니다. */
  function normalize() {
    const st = S.st;
    if (!st.season || !S.seasons.includes(st.season)) st.season = S.seasons[0];
    if (st.group === 'custom' && st.cols.length) S.custom[st.tab] = st.cols.slice();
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

  /**
   * 규정에 쓸 순위표 { rank, live } 입니다. 진행 중인 시즌은 실시간 순위, 아니면 저장된
   * 순위표입니다. 실시간 순위를 못 받으면 alerts 에 알리고 저장된 순위표로 갑니다.
   */
  function rankNow(alerts) {
    const M = TS.metrics, y = S.st.season;
    if (y === liveYear() && S.standings) {
      if (!S.standings.errors.length && S.standings.teams.length) {
        return { rank: M.rankFromStandings(S.standings.teams), live: true };
      }
      if (alerts) {
        errAlerts(alerts, S.standings.errors);
        alerts.push({ kind: 'warn', text: '실시간 순위를 받지 못해 저장된 순위표의 팀 경기 수로 규정을 셉니다. 저장된 순위표는 시즌 중 갱신이 늦을 수 있습니다.' });
      }
    }
    return { rank: M.rankFor(S.refs.rank, y), live: false };
  }

  /** 지금 화면에 필요한 데이터를 받습니다. 받은 것은 기억하고, 실패한 것은 다시 받습니다. */
  async function ensureData() {
    const st = S.st, y = st.season, D = TS.data, base = root.KBO_API_BASE;
    const stale = x => !x || x.errors.length > 0;
    const jobs = [];
    if (stale(S.season[y])) jobs.push(D.loadSeason(base, y).then(r => { S.season[y] = r; }));
    // 구종 묶음을 볼 때만 그 시즌 구종 집계를 받습니다(GET /stats/pitch_arsenal).
    const pctPit = st.group === 'pct' && st.tab === 'pit', pctBat = st.group === 'pct' && st.tab === 'bat';
    if (isTunnel(st) && stale(S.tunnel[y])) jobs.push(D.loadTunnel(base, y).then(r => { S.tunnel[y] = r; }));
    if (((isPitchGroup(st) && !isTunnel(st)) || pctPit) && stale(S.arsenal[y])) jobs.push(D.loadArsenal(base, y).then(r => { S.arsenal[y] = r; }));
    if (pctBat && stale(S.batVals[y])) jobs.push(D.loadBatterValues(base, y).then(r => { S.batVals[y] = r; }));
    if (st.group === 'swtk') {
      const sk = swtkKey(st);
      if (stale(S.swtk[sk])) {
        jobs.push(D.loadSwingTake(base, st.sy === 'season' ? y : st.sy, st.tab === 'pit' ? 'P' : 'B', st.spt).then(r => { S.swtk[sk] = r; }));
      }
    }
    if (st.group === 'roll') {
      const rk = rollKey(st);
      if (stale(S.rolls[rk])) jobs.push(D.loadRolling(base, y, st.tab === 'pit' ? 'P' : 'B').then(r => { S.rolls[rk] = r; }));
    }
    if (needWar(st) && stale(S.war[warKey(st)])) jobs.push(D.loadWar(base, y, st.tab).then(r => { S.war[warKey(st)] = r; }));
    if (st.group === 'fc' && stale(forecastData())) {
      const slot = forecastSlot(st.tab, st.fv);
      jobs.push((slot === 'forecast' ? D.loadForecast(base) : D.loadWarForecast(base, st.tab)).then(r => { S[slot] = r; }));
    }
    if (st.group === 'loc' && !locMissing(y) && stale(S.loc[y])) jobs.push(D.loadGoodLocation(base, y).then(r => { S.loc[y] = r; }));
    // 롤링과 예측은 최소(규정)를 쓰지 않아 순위표가 필요 없습니다.
    const needGames = (st.min === 'q' && st.group !== 'roll' && st.group !== 'fc') || (isPitchGroup(st) && st.view === 'stats' && st.mp === 'q');
    if (needGames && y === liveYear() && stale(S.standings)) jobs.push(D.loadStandings(base).then(r => { S.standings = r; }));
    await Promise.all(jobs);
    // 순위표에 경기 수가 없는 팀이 있을 때만 시즌 공통 규정을 받습니다.
    if (st.min === 'q' && st.group !== 'fc' && stale(S.reg)) {
      const sd = S.season[y];
      const list = (st.tab === 'bat' ? sd.batters : sd.pitchers) || [];
      if (needRegulation(list.map(p => p.player_team).filter(Boolean), rankNow(null).rank)) {
        S.reg = await D.loadRegulation(base);
      }
    }
  }

  function fillSeasons() {
    const el = $('season-select');
    el.innerHTML = S.seasons.map(y => `<option value="${y}">${y}</option>`).join('');
    el.value = String(S.st.season);
  }

  /** 팀·포지션 고르개를 채웁니다. 주소에 있던 값이 목록에 없으면 '전체'로 둡니다. */
  function fillSelect(id, list, key) {
    const el = $(id), esc = TS.table.esc;
    if (S.st[key] && !list.includes(S.st[key])) S.st[key] = '';
    // 휴대폰에서는 팀의 이름표를 숨기므로 칸 안에 '팀 전체'라고 적습니다.
    el.innerHTML = `<option value="">${key === 'team' && PHONE.matches ? '팀 전체' : '전체'}</option>`
      + list.map(v => `<option value="${esc(v)}">${esc(v)}</option>`).join('');
    el.value = S.st[key];
  }

  function fillMin() {
    const el = $('min-select');
    el.innerHTML = minOptions(S.st.tab).map(o => `<option value="${o.v}">${o.label}</option>`).join('');
    el.value = String(S.st.min);
  }

  function syncTabs() {
    const st = S.st;
    document.querySelectorAll('#ts-tabs [data-tab]').forEach(b => b.classList.toggle('active', b.dataset.tab === st.tab));
    document.querySelectorAll('#ts-groups [data-group]').forEach(b => b.classList.toggle('active', b.dataset.group === st.group));
    $('ts-intro').textContent = INTRO[st.tab];
    $('group-sit').hidden = st.tab !== 'bat';
    $('group-val').hidden = st.tab !== 'bat';
    $('group-fc').title = st.tab === 'bat' ? '앞으로 3년의 wRC+, 타석, WAR 예측과 범위' : '앞으로 3년의 이닝과 WAR 예측, 범위';
    $('group-pitch').hidden = st.tab !== 'pit';
    $('group-loc').hidden = st.tab !== 'pit';
    const cond = condOf(st);
    COND.forEach(k => { $(k + '-group').hidden = !(k in cond); });
    $('cond-btn').hidden = !Object.keys(cond).length;
    $('cond-btn').textContent = condLabel(st);
    $('cond-btn').setAttribute('aria-expanded', String(S.condOpen));
    $('ps-cond').classList.toggle('open', S.condOpen);
    $('pv-group').hidden = !isPitchGroup(st);
    $('pv-select').value = st.view;
    $('pt-select').value = st.pt || '';
    $('mp-select').value = String(st.mp);
    $('mpa-select').value = String(st.mpa);
    $('val-select').value = st.val;
    $('hand-select').value = st.hand;
    $('vs-select').value = st.vs;
    $('tn-select').value = String(st.tn);
    $('rm-group').hidden = st.group !== 'roll';
    const sw = st.group === 'swtk', multi = sw && st.sy !== 'season';
    $('sy-group').hidden = !sw;
    // 휴대폰에서는 이름표('연도')를 숨기고 칸도 좁아서 짧게 적습니다. 자세한 말은 표 제목에 있습니다.
    (PHONE.matches ? ['한 시즌', '모든 시즌', '통산'] : ['시즌', '모든 시즌(나눔)', '통산(2016~)']).forEach((t, i) => { $('sy-select').options[i].textContent = t; });
    $('sy-select').value = st.sy || 'season';
    if (sw && !$('spt-select').options.length) {
      $('spt-select').innerHTML = TS.swtake.PTS.map(p => `<option value="${p[0]}">${p[1]}</option>`).join('');
    }
    $('spt-select').value = st.spt || '';
    if (multi) {
      const unit = st.tab === 'pit' ? '타자' : '타석';
      $('smin-select').innerHTML = SMIN_STEPS.map(v => `<option value="${v}">${v}${unit} 이상</option>`).join('');
      $('smin-select').value = String(sminNow(st));
    }
    // 예측은 시즌을 고르지 않습니다.
    const fc = st.group === 'fc';
    $('season-group').hidden = fc;
    $('fv-group').hidden = !fc;
    document.querySelectorAll('#fv-group [data-fv]').forEach(function (b) {
      b.hidden = (b.dataset.fvTab || 'bat') !== st.tab;
      b.classList.toggle('active', b.dataset.fv === (st.fv || ''));
    });
    $('season-select').disabled = multi;
    $('rm-select').value = st.rm || 'woba';
    $('col-panel').classList.toggle('hidden', !(st.group === 'custom' && S.panelOpen));
    showGroup();
  }

  /** 사용자 지정 칸입니다. 비어 있으면 대시보드 칸을 켠 것으로 봅니다(표와 패널이 같은 기준). */
  function customOrDash(tab) {
    const c = S.custom[tab];
    return c && c.length ? c : TS.columns.PGROUPS[tab].dash;
  }

  function renderColPanel() {
    const tab = S.st.tab, C = TS.columns, esc = TS.table.esc;
    const on = new Set(customOrDash(tab));
    const defs = C.PORDER[tab].map(k => C.pdef(tab, k));
    $('col-list').innerHTML = defs.map(d => `<label class="${on.has(d.key) ? '' : 'off'}" title="${esc(d.desc)}">`
      + `<input type="checkbox" data-col="${d.key}"${on.has(d.key) ? ' checked' : ''}>${esc(d.label)}</label>`).join('');
    $('col-count').textContent = `${defs.filter(d => on.has(d.key)).length}개 / ${defs.length}개`;
  }

  // 팀 이름 → 로고 코드(/logo/:code, team_logos)입니다. 옛 이름은 지금 구단 로고로 잇습니다.
  const TEAM_LOGO = { '한화': 'HH', 'KIA': 'HT', 'KT': 'KT', 'LG': 'LG', '롯데': 'LT', 'NC': 'NC', '두산': 'OB',
    'SSG': 'SK', 'SK': 'SK', '삼성': 'SS', '키움': 'WO', '넥센': 'WO' };

  /** 구종 묶음 앞 칸입니다(사진+이름, 팀 로고, 구종 배지 또는 손). HTML 은 여기서 이스케이프합니다. */
  /**
   * 이름(얼굴 사진 + 이름, 선수 분석으로 가는 링크)·팀(팀 이름 + 로고) 칸입니다. 모든 묶음이 씁니다.
   * phone 이면 팀 칸을 없애고 이름 아래에 팀 이름을 적습니다. tag(줄) 은 이름(휴대폰에서는 팀 이름) 옆에 붙일 HTML 입니다. 로고가 없는 옛 팀은 같은 너비의 빈칸을 둡니다.
   * 사진은 원(.ts-ph) 안에서 얼굴 쪽을 키워 보입니다(원본 210×262, 모자·어깨까지 찍힘). 사진이 없으면 원을 지웁니다.
   */
  function idCols(phone, tag) {
    const esc = TS.table.esc, base = root.KBO_API_BASE;
    const mark = r => (tag ? tag(r) : ''), after = r => (phone ? '' : mark(r));
    const who = r => `<span class="ps-who">${esc(r.name)}${phone && (r.team || mark(r)) ? `<span class="ps-sub">${esc(r.team)}${mark(r)}</span>` : ''}</span>`;
    const name = {
      key: 'name', label: '이름', cls: 'ts-name',
      html: r => (r.id === null || r.id === undefined || r.id === '' ? who(r)
        : `<a class="player-link ts-pl" href="player-analytics?id=${encodeURIComponent(r.id)}">`
          + `<span class="ts-ph"><img src="${esc(base)}/photo/${encodeURIComponent(r.id)}" alt="" loading="lazy" onerror="this.parentNode.remove()"></span>`
          + `${who(r)}</a>`) + after(r),
    };
    if (phone) return [name];
    const team = {
      key: 'team', label: '팀', cls: 'ts-pteam',
      html: r => '<span class="ts-tm">'
        + (TEAM_LOGO[r.team] ? `<img class="ts-logo" src="${esc(base)}/logo/${TEAM_LOGO[r.team]}" alt="" loading="lazy">` : '<span class="ts-logo"></span>')
        + `${esc(r.team)}</span>`,
    };
    return [name, team];
  }

  function pitchIdCols(view) {
    const esc = TS.table.esc, A = TS.arsenal;
    const ids = idCols(PHONE.matches);
    if (view === 'tunnel') {
      const bd = c => `<span class="ts-badge" style="background:${esc(A.COLORS[c])};color:${A.textColor(A.COLORS[c])}">${esc(A.NAMES[c])}</span>`;
      return [...ids, { key: 'pair', label: '비교 구종', cls: 'ts-pitch', html: r => `${bd(r.a)} vs ${bd(r.b)}` }];
    }
    if (view === 'arsenal') {
      return [...ids, { key: 'hand', label: '손', cls: 'ts-hand', html: r => (r.hand === 'L' ? '좌투' : r.hand === 'R' ? '우투' : '-') }];
    }
    return [...ids, {
      key: 'pitch', label: '구종', cls: 'ts-pitch',
      html: r => `<span class="ts-badge" style="background:${esc(r.color)};color:${A.textColor(r.color)}">${esc(r.pitch)}</span>`,
    }];
  }

  /**
   * 구종 묶음(Savant 모양)을 그립니다. pitchers 는 팀·최소(이닝)로 거른 투수 줄입니다.
   * 구종별 성적은 줄 = 투수 × 구종, 구종 구성은 줄 = 투수입니다(js/stats/arsenal.js).
   */
  function renderPitchGroup(tbl, pitchers, ix, alerts) {
    const st = S.st, C = TS.columns, T = TS.table, A = TS.arsenal, y = st.season;
    const tun = isTunnel(st), ars = tun ? S.tunnel[y] : S.arsenal[y];
    errAlerts(alerts, ars.errors);
    let rows, keys, opt;
    if (tun) {
      const list = TS.tunnel.options(TS.tunnel.parse(ars.tunnel));
      $('pr-select').innerHTML = '<option value="">전체</option>' + (st.pr && !list.some(o => o[0] === st.pr) ? [[st.pr, TS.tunnel.pairLabel(st.pr)]] : []).concat(list)
        .map(o => `<option value="${T.esc(o[0])}">${T.esc(o[1])}</option>`).join('');
      $('pr-select').value = st.pr;
      rows = TS.tunnel.rows(pitchers, ars.tunnel, { pr: st.pr, vs: st.vs, tn: st.tn });
      keys = C.pitchKeys('tunnel');
      opt = {};
    } else if (st.view === 'arsenal') {
      C.setArsenalVal(st.val);
      const res = A.arsenalRows(pitchers, ars.arsenal, { val: st.val, hand: st.hand });
      rows = res.rows;
      keys = ['n'].concat(res.codes.map(c => c.toLowerCase()));
      opt = { heat: (r, c) => (r.heat && Object.prototype.hasOwnProperty.call(r.heat, c.key) ? r.heat[c.key] : null) };
    } else {
      // Qualified(팀 경기당 2.5구)의 팀 경기 수: 순위표, 없으면 그 시즌 공통 규정 경기 수.
      const rk = rankNow(null);
      const reg = S.reg && S.reg.regulation ? S.reg.regulation[String(y)] || null : null;
      const gamesOf = team => (rk.rank[team] && rk.rank[team].g > 0 ? rk.rank[team].g : (reg && reg.team_games) || null);
      rows = A.statsRows(pitchers, ars.arsenal, ix.weights[y] || null, { pt: st.pt, mp: st.mp, mpa: st.mpa, gamesOf: gamesOf });
      keys = C.pitchKeys('stats');
      opt = { groups: C.PITCH_STATS_GROUPS.map(g => ({ label: g[0], span: g[1] })), shadeSorted: true };
    }
    keys = keys.filter(k => C.pdef(st.tab, k));
    const cols = keys.map(k => C.pdef(st.tab, k));
    const sort = pickSort(st, keys, rows);
    const pg = T.pageOf(rows.length, { size: st.size, index: st.page });
    if (pg.index !== st.page) { st.page = pg.index; writeUrl(true); }
    const idCols = pitchIdCols(st.view);
    S.last = { cols: cols, rows: rows, league: null, sort: sort, idCols: idCols, all: rows };
    $('ts-title').textContent = pitchTitleText(st, new Set(rows.map(r => r.id)).size);
    if (!tbl.rows.length) {
      $('ts-table').innerHTML = createEmptyState('해당 시즌 기록이 없습니다.');
    } else if (tun && !(ars.tunnel.rows || []).length) {
      $('ts-table').innerHTML = createEmptyState(y < TS.tunnel.FIRST_SEASON ? '궤적 기록은 2017년부터 있습니다.' : '이 시즌은 아직 비교할 만큼 던진 투수가 없습니다.');
    } else if (!tun && !(ars.arsenal.rows || []).length) {
      $('ts-table').innerHTML = createEmptyState('이 시즌은 구종 집계가 없습니다(2016년부터 있습니다).');
    } else {
      $('ts-table').innerHTML = (rows.length ? '' : '<p class="text-muted ts-empty">조건에 맞는 줄이 없습니다.</p>')
        + T.renderTable(Object.assign({ cols: viewCols(cols, sort, !!opt.groups), rows: rows, league: null, sort: sort, idCols: idCols,
          page: { size: st.size, index: st.page } }, opt));
    }
    setPager(rows.length ? pagerHtml(pg, rows.length, st.size).replace(/명/g, st.view === 'arsenal' ? '명' : '줄') : '');
  }

  /** 받은 데이터로 지금 탭을 그립니다. 서버를 부르지 않습니다. 데이터가 아직이면 그리지 않습니다. */
  function render() {
    if (!dataReady(S.st, S)) return;
    tipHide();
    const st = S.st, C = TS.columns, M = TS.metrics, T = TS.table;
    const y = st.season;
    const alerts = [];
    errAlerts(alerts, S.seasonErrors);
    errAlerts(alerts, S.refs.errors);
    // 진행 중 판단을 못 받았으면 올해 시즌을 진행 중으로 보고 있음을 알립니다(올해 시즌을 볼 때만).
    if (S.liveState && S.liveState.failed && y === S.liveState.season) alerts.push({ kind: 'warn', text: TS.season.FAIL_TEXT });
    const sd = S.season[y];
    // 지금 탭에 필요한 기록의 실패만 알립니다.
    const otherTab = st.tab === 'bat' ? '투수 기록' : '타자 기록';
    errAlerts(alerts, (sd.errors || []).filter(e => e.what !== otherTab));
    syncTabs();

    const ix = M.indexRefs(S.refs);
    const tbl = st.tab === 'bat' ? M.playerBatting(sd.batters, y, ix) : M.playerPitching(sd.pitchers, y, ix);
    if (needWar(st)) {
      const w = S.war[warKey(st)];
      errAlerts(alerts, w && w.errors);
      tbl.rows = addWar(tbl.rows, w && w.values);
    }
    if (st.group === 'loc') {
      const lc = S.loc[y], miss = locMissing(y);
      if (miss) alerts.push({ kind: 'info', text: miss });
      errAlerts(alerts, lc && lc.errors);
      Object.assign(tbl, addLoc(tbl, lc && lc.values));
    }
    $('ts-note').hidden = !(needWar(st) && keysNow().includes('war'));
    const roll = st.group === 'roll';
    $('fc-help').hidden = !(roll || st.group === 'fc');
    $('fc-help').setAttribute('aria-label', roll ? '롤링 설명' : '예측 설명');
    const lead = roll ? TS.rollboard.lead(st.tab) : isTunnel(st) && y >= TS.tunnel.FIRST_SEASON ? `${TS.tunnel.TERM}<br>${TS.tunnel.CUTOFF}.<br>${TS.tunnel.LEAD}` : '';
    if (lead) $('ts-lead').innerHTML = lead;
    $('ts-lead').hidden = !(lead || (st.group === 'fc' && forecastOf(st.tab, st.fv).LINE));
    if (st.group === 'fc') {
      renderForecastGroup(alerts);
      renderAlerts(alerts);
      return;
    }
    let qualOf = () => null;
    if (st.min === 'q' && !isTunnel(st)) {
      const rk = rankNow(alerts);
      const reg = S.reg && S.reg.regulation ? S.reg.regulation[String(y)] || null : null;
      const miss = teamsOf(tbl.rows).filter(t => !(rk.rank[t] && rk.rank[t].g > 0));
      // 규정 기준은 순위표에 없는 팀이 있어 실제로 필요할 때만 알립니다.
      if (S.reg && miss.length) errAlerts(alerts, S.reg.errors);
      if (miss.length && reg) {
        alerts.push({ kind: 'info', text: `순위표에 없는 팀(${miss.join(', ')})은 그 시즌 공통 규정(${reg.qual_pa}타석, ${reg.qual_ip}이닝)으로 셉니다.` });
      } else if (miss.length) {
        alerts.push({ kind: 'warn', text: `규정을 셀 팀 경기 수를 몰라 ${miss.join(', ')} 선수는 규정 이상에서 빠집니다. 최소를 '전체'로 바꾸면 보입니다.` });
      }
      qualOf = r => M.qualFor(r.team, rk.rank, reg);
    }

    fillSelect('team-select', teamsOf(tbl.rows), 'team');
    if (st.tab === 'bat') fillSelect('pos-select', positionsOf(tbl.rows), 'pos');
    fillMin();

    if (isPitchGroup(st)) {
      // 구종 구분은 이닝 대신 구종마다 최소 투구 수로 고릅니다.
      renderPitchGroup(tbl, filterRows(tbl.rows, isTunnel(st) ? Object.assign({}, st, { min: 'all' }) : st, qualOf), ix, alerts);
      renderAlerts(alerts);
      return;
    }
    if (st.group === 'pct') {
      renderPctGroup(tbl, qualOf, alerts);
      renderAlerts(alerts);
      return;
    }
    if (st.group === 'roll') {
      renderRollGroup(tbl, qualOf, alerts);
      renderAlerts(alerts);
      return;
    }
    if (st.group === 'swtk') {
      renderSwtkGroup(tbl, qualOf, alerts);
      renderAlerts(alerts);
      return;
    }

    const keys = keysNow();
    const cols = keys.map(k => C.pdef(st.tab, k));
    const shown = filterRows(tbl.rows, st, qualOf);
    const sort = pickSort(st, keys, tbl.rows);
    const league = tbl.rows.length ? tbl.league : null;
    const pg = T.pageOf(shown.length, { size: st.size, index: st.page });
    if (pg.index !== st.page) { st.page = pg.index; writeUrl(true); }

    const ids = idCols(PHONE.matches);
    S.last = { cols: cols, rows: shown, league: league, sort: sort, idCols: ids, all: tbl.rows };
    $('ts-title').textContent = titleText(st, shown.length);
    if (!tbl.rows.length) {
      $('ts-table').innerHTML = createEmptyState('해당 시즌 기록이 없습니다.');
    } else {
      $('ts-table').innerHTML = (shown.length ? '' : '<p class="text-muted ts-empty">조건에 맞는 선수가 없습니다.</p>')
        + T.renderTable({ cols: viewCols(cols, sort), rows: shown, league: league, sort: sort, idCols: ids, page: { size: st.size, index: st.page } });
    }
    setPager(shown.length ? pagerHtml(pg, shown.length, st.size) : '');
    renderAlerts(alerts);
    if (!$('col-panel').classList.contains('hidden')) renderColPanel();
  }

  /**
   * 백분위 묶음(Savant Percentile Rankings 순위표)을 그립니다. 비교 대상은 고른 '최소' 를 넘는 선수 전체
   * (팀·포지션 고르기와 무관), 보이는 줄은 팀·포지션까지 거른 선수입니다. 칸 값은 백분위(1~100)이고
   * 50 에서 멀수록 빨강(상위)·파랑(하위)이 진합니다(js/stats/pctboard.js).
   */
  function renderPctGroup(tbl, qualOf, alerts) {
    const st = S.st, T = TS.table, B = TS.pctboard, y = st.season;
    const extra = st.tab === 'pit' ? S.arsenal[y] : S.batVals[y];
    errAlerts(alerts, (extra && extra.errors) || []);
    const pool = filterRows(tbl.rows, Object.assign({}, st, { team: '', pos: '' }), qualOf);
    const shown = filterRows(tbl.rows, st, qualOf);
    const rows = B.rows(st.tab, pool, shown, st.tab === 'pit' ? extra.arsenal : extra.values);
    const keys = B.keys(st.tab);
    const cols = keys.map(k => B.def(st.tab, k));
    const sort = pickSort(st, keys, rows);
    const pg = T.pageOf(rows.length, { size: st.size, index: st.page });
    if (pg.index !== st.page) { st.page = pg.index; writeUrl(true); }
    const ids = idCols(PHONE.matches);
    S.last = { cols: cols, rows: rows, league: null, sort: sort, idCols: ids, all: rows };
    $('ts-title').textContent = titleText(st, rows.length).replace(/^(타자|투수) \(/, '$1 백분위 (') + ` · 비교 대상 ${pool.length}명`;
    if (!tbl.rows.length) {
      $('ts-table').innerHTML = createEmptyState('해당 시즌 기록이 없습니다.');
    } else {
      $('ts-table').innerHTML = (rows.length ? '' : '<p class="text-muted ts-empty">조건에 맞는 선수가 없습니다.</p>')
        + T.renderTable({ cols: viewCols(cols, sort), rows: rows, league: null, sort: sort, idCols: ids,
          page: { size: st.size, index: st.page }, heat: (r, c) => B.heat(r[c.key]) });
    }
    setPager(rows.length ? pagerHtml(pg, rows.length, st.size) : '');
  }

  /**
   * 롤링 묶음(Savant Rolling Windows 모양)을 그립니다. 카드 세 장(50·100·250타석, 투수는 상대 타자)에
   * THEN(직전 N타석)·NOW(시즌 마지막 N타석)·Δ 를 보이고, 많이 좋아진 5명 · 점선 · 많이 나빠진 5명을 둡니다.
   * 선수는 팀·포지션으로 거른 선수 통계 줄 가운데 시즌 타석이 2N 이상인 선수입니다(최소는 쓰지 않음).
   */
  function renderRollGroup(tbl, qualOf, alerts) {
    const st = S.st, B = TS.rollboard, esc = TS.table.esc;
    const res = S.rolls[rollKey(st)];
    errAlerts(alerts, (res && res.errors) || []);
    const wins = B.byWin(res ? res.values : null);
    const shown = filterRows(tbl.rows, Object.assign({}, st, { min: 'all' }), qualOf);
    const name = idCols(false)[0], base = root.KBO_API_BASE;
    // Savant 처럼 팀 로고 · 얼굴 · 이름 순입니다(로고가 없는 옛 팀은 빈 자리).
    const who = r => '<span class="rl-tm">'
      + (TEAM_LOGO[r.team] ? `<img class="ts-logo" src="${esc(base)}/logo/${TEAM_LOGO[r.team]}" alt="${esc(r.team)}" title="${esc(r.team)}" loading="lazy">` : '')
      + '</span>' + name.html(r);
    S.last = null;
    const parts = [String(st.season)];
    if (st.team) parts.push(st.team);
    if (st.tab === 'bat' && st.pos) parts.push(st.pos);
    $('ts-title').textContent = `${st.tab === 'pit' ? '투수' : '타자'} 롤링 ${B.metricName(st.tab, st.rm)} (${parts.join(', ')})`;
    if (!tbl.rows.length) {
      $('ts-table').innerHTML = createEmptyState('해당 시즌 기록이 없습니다.');
    } else {
      $('ts-table').innerHTML = '<div class="rl-cards">'
        + B.WINDOWS.map(w => B.cardHtml({ tab: st.tab, win: w, metric: st.rm, open: !!S.rollOpen[w],
          rows: B.cardRows(shown, wins[w], st.rm, st.tab), who: who })).join('')
        + '</div>';
    }
    setHelp(B.helpText(st.tab));
    setPager('');
  }

  /**
   * Swing/Take 묶음(Savant Swing/Take 순위표)을 그립니다. 연도 '시즌' 은 선수 통계 줄(최소·팀)과 같은 선수,
   * '모든 시즌'·'통산' 은 API 줄을 팀·최소 타석으로 거릅니다. Run Value 칸은 + 빨강, − 파랑입니다.
   */
  function renderSwtkGroup(tbl, qualOf, alerts) {
    const st = S.st, T = TS.table, B = TS.swtake;
    const res = S.swtk[swtkKey(st)];
    errAlerts(alerts, (res && res.errors) || []);
    const api = B.fromApi(res ? res.data : null);
    const multi = st.sy !== 'season';
    const rows = multi ? B.filterMulti(api, st.team, sminNow(st)) : B.joinSeason(filterRows(tbl.rows, st, qualOf), api);
    if (multi) fillSelect('team-select', [...new Set(api.map(r => r.team).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'ko')), 'team');
    const keys = B.keys();
    const cols = keys.map(k => B.def(st.tab, k));
    const sort = pickSort(st, keys, rows);
    const pg = T.pageOf(rows.length, { size: st.size, index: st.page });
    if (pg.index !== st.page) { st.page = pg.index; writeUrl(true); }
    const ids = idCols(PHONE.matches).concat(st.sy === 'all' ? [{ key: 'season', label: '시즌', cls: 'ts-season' }] : []);
    S.last = { cols: cols, rows: rows, league: null, sort: sort, idCols: ids, all: rows };
    const sc = B.scales(rows);
    const ptName = (B.PTS.find(p => p[0] === (st.spt || '')) || B.PTS[0])[1];
    const who = st.tab === 'pit' ? '투수' : '타자';
    const yr = st.sy === 'season' ? null : (st.sy === 'all' ? '모든 시즌 2016~' : '통산 2016~');
    $('ts-title').textContent = yr
      ? `${who} Swing/Take (${yr}, ${ptName}, ${sminNow(st)}${st.tab === 'pit' ? '타자' : '타석'} 이상, ${rows.length}${st.sy === 'all' ? '줄' : '명'})`
      : titleText(st, rows.length).replace(/^(타자|투수) \(/, `$1 Swing/Take (${ptName}, `);
    if (!multi && !tbl.rows.length) {
      $('ts-table').innerHTML = createEmptyState('해당 시즌 기록이 없습니다.');
    } else {
      $('ts-table').innerHTML = (rows.length ? '' : '<p class="text-muted ts-empty">조건에 맞는 선수가 없습니다(Swing/Take는 2016년부터 있습니다).</p>')
        + T.renderTable({ cols: viewCols(cols, sort, true), rows: rows, league: null, sort: sort, idCols: ids, groups: B.groups(),
          page: { size: st.size, index: st.page }, heat: (r, c) => B.heat(c.key, r[c.key], sc[c.key]) });
    }
    setPager(rows.length ? pagerHtml(pg, rows.length, st.size).replace(/명/g, st.sy === 'all' ? '줄' : '명') : '');
  }

  /**
   * 예측 묶음(타자 wRC+, 타석·WAR, 선발·구원 이닝·WAR)을 그립니다. 대상은 API 가 정하므로 팀·포지션만 거릅니다. 팀은 겨울에 옮긴
   * 새 팀이라 고르개도 예측 줄로 채웁니다. 미필 선수는 이름 옆에 표시합니다.
   */
  function renderForecastGroup(alerts) {
    const st = S.st, T = TS.table, B = forecastOf(st.tab, st.fv), esc = T.esc, got = forecastData();
    errAlerts(alerts, got.errors);
    const base = got.data.base_season, all = B.rows(got.data);
    $('ts-lead').textContent = B.LINE || '';
    fillSelect('team-select', teamsOf(all), 'team');
    fillSelect('pos-select', positionsOf(all), 'pos');
    const rows = filterRows(all, Object.assign({}, st, { min: 'all' }), () => null);
    const keys = B.keys(), cols = keys.map(k => B.def(k, base));
    const sort = pickSort(st, keys, all);
    const pg = T.pageOf(rows.length, { size: st.size, index: st.page });
    if (pg.index !== st.page) { st.page = pg.index; writeUrl(true); }
    const ids = idCols(PHONE.matches, r => (r.note ? ` <span class="fc-tag">${esc(r.note)}</span>` : ''));
    S.last = { cols: cols, rows: rows, league: null, sort: sort, idCols: ids, all: all };
    $('ts-title').textContent = B.title(st, base, rows.length);
    if (!all.length) {
      $('ts-table').innerHTML = createEmptyState('예측 자료가 없습니다.');
    } else {
      $('ts-table').innerHTML = (rows.length ? '' : '<p class="text-muted ts-empty">조건에 맞는 선수가 없습니다.</p>')
        + T.renderTable({ cols: viewCols(cols, sort), rows: rows, league: null, sort: sort, idCols: ids, page: { size: st.size, index: st.page } });
    }
    setHelp(B.helpText());
    setPager(rows.length ? pagerHtml(pg, rows.length, st.size) : '');
  }

  /** 다른 묶음 칸 정의(columns.pdef)에 없는 백분위·롤링·Swing/Take·예측 칸 정의입니다. */
  function extraDef(key) {
    if (S.st.group === 'pct' && TS.pctboard) return TS.pctboard.def(S.st.tab, key);
    if (S.st.group === 'roll' && TS.rollboard) return TS.rollboard.def(S.st.tab, key, S.st.rm);
    if (S.st.group === 'swtk' && TS.swtake) return TS.swtake.def(S.st.tab, key);
    if (S.st.group === 'fc') { const got = forecastData(); return forecastOf(S.st.tab, S.st.fv).def(key, got && got.data.base_season); }
    return null;
  }

  /** 주소를 쓰고, 필요한 데이터를 받은 뒤 그립니다. 늦게 온 이전 응답은 버립니다. */
  async function refresh(opt) {
    opt = opt || {};
    const seq = ++S.seq;
    if (!opt.noUrl) writeUrl(opt.replace);
    $('ts-table').innerHTML = createLoadingSpinner();
    setPager('');
    try {
      await ensureData();
    } catch (e) {
      if (seq !== S.seq) return;
      console.error(e);
      $('ts-table').innerHTML = createErrorMessage('선수 기록을 불러오는데 실패했습니다.');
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
      if (!(e.target.closest && e.target.closest('.ts-term'))) hideTip();
    }, { passive: true });
    document.addEventListener('mouseover', function (e) {
      const el = e.target.closest && e.target.closest('.ts-term[data-col]');
      if (!el) return;
      const d = TS.columns.pdef(S.st.tab, el.dataset.col) || extraDef(el.dataset.col);
      if (!d) return;
      if (!box) {
        box = document.createElement('div');
        box.className = 'tip-box';
        document.body.appendChild(box);
      }
      box.innerHTML = TS.table.tipHtml(d);
      box.style.display = 'block';
      const r = el.getBoundingClientRect();
      box.style.left = Math.max(8, Math.min(r.left, window.innerWidth - box.offsetWidth - 12)) + 'px';
      box.style.top = (r.bottom + 6) + 'px';
    });
    document.addEventListener('mouseout', function (e) {
      if (e.target.closest && e.target.closest('.ts-term[data-col]')) hideTip();
    });
  }

  /** 정렬·쪽을 처음으로 돌립니다(탭·묶음을 바꿀 때). */
  function resetView() {
    S.st.sort = '';
    S.st.dir = '';
    S.st.page = 0;
  }

  function bind() {
    $('ts-tabs').addEventListener('click', function (e) {
      const b = e.target.closest('[data-tab]');
      if (!b || b.dataset.tab === S.st.tab) return;
      const st = S.st;
      st.tab = b.dataset.tab;
      if (!GROUPS_BY_TAB[st.tab].includes(st.group)) st.group = 'dash';
      // 보기(fv)는 탭마다 뜻이 다릅니다.
      st.fv = '';
      if (!isPitchGroup(st)) Object.assign(st, { view: 'stats', pt: '', mp: 'q', mpa: 1, val: 'pct', hand: '' });
      // 숫자 최소값(50타석 등)은 탭마다 뜻이 달라 규정 이상으로 돌립니다.
      if (typeof st.min === 'number') st.min = 'q';
      if (st.tab !== 'bat') st.pos = '';
      resetView();
      refresh();
    });
    $('ts-groups').addEventListener('click', function (e) {
      const b = e.target.closest('[data-group]');
      if (!b) return;
      const g = b.dataset.group;
      if (g === 'custom') S.panelOpen = S.st.group === 'custom' ? !S.panelOpen : true;
      if (g !== S.st.group) {
        S.st.group = g;
        if (g !== 'fc') S.st.fv = '';
        if (g !== 'pitch') Object.assign(S.st, { view: 'stats', pt: '', mp: 'q', mpa: 1, val: 'pct', hand: '' });
        resetView();
        // 구종 묶음은 구종 집계를 따로 받아야 해서 refresh 로 갑니다(이미 받았으면 바로 그림).
        if (isPitchGroup(S.st) || g === 'pct' || g === 'roll' || g === 'swtk' || g === 'loc' || g === 'fc' || needWar(S.st)) { refresh(); return; }
        writeUrl();
      }
      render();
    });
    $('fv-group').addEventListener('click', function (e) {
      const b = e.target.closest('[data-fv]');
      if (!b || b.dataset.fv === (S.st.fv || '')) return;
      S.st.fv = b.dataset.fv;
      resetView();
      refresh();
    });
    $('pt-select').addEventListener('change', function (e) {
      S.st.pt = PT_CODES.includes(e.target.value) ? e.target.value : '';
      S.st.page = 0;
      writeUrl();
      render();
    });
    $('pv-select').addEventListener('change', function (e) {
      S.st.view = VIEWS.includes(e.target.value) ? e.target.value : 'stats';
      resetView();
      // 구종별 성적의 Qualified 는 진행 중 시즌 순위표가 필요할 수 있어 refresh 로 갑니다.
      refresh();
    });
    $('mp-select').addEventListener('change', function (e) {
      const v = e.target.value;
      S.st.mp = MP_STEPS.includes(Number(v)) ? Number(v) : 'q';
      S.st.page = 0;
      refresh();
    });
    $('mpa-select').addEventListener('change', function (e) {
      S.st.mpa = MPA_STEPS.includes(Number(e.target.value)) ? Number(e.target.value) : 1;
      S.st.page = 0;
      writeUrl();
      render();
    });
    $('sy-select').addEventListener('change', function (e) {
      S.st.sy = SY_MODES.includes(e.target.value) ? e.target.value : 'season';
      S.st.smin = 0;
      S.st.page = 0;
      refresh();
    });
    $('spt-select').addEventListener('change', function (e) {
      S.st.spt = SPT_KEYS.includes(e.target.value) ? e.target.value : '';
      S.st.page = 0;
      refresh();
    });
    $('smin-select').addEventListener('change', function (e) {
      S.st.smin = SMIN_STEPS.includes(Number(e.target.value)) ? Number(e.target.value) : 0;
      S.st.page = 0;
      writeUrl();
      render();
    });
    $('rm-select').addEventListener('change', function (e) {
      S.st.rm = TS.rollboard.metricOf(e.target.value);
      writeUrl();
      render();
    });
    $('val-select').addEventListener('change', function (e) {
      S.st.val = VAL_KEYS.includes(e.target.value) ? e.target.value : 'pct';
      S.st.page = 0;
      writeUrl();
      render();
    });
    [['pr-select', 'pr', String], ['vs-select', 'vs', String], ['tn-select', 'tn', Number]].forEach(function (a) {
      $(a[0]).addEventListener('change', function (e) {
        S.st[a[1]] = a[2](e.target.value);
        S.st.page = 0;
        writeUrl();
        render();
      });
    });
    $('hand-select').addEventListener('change', function (e) {
      S.st.hand = e.target.value === 'R' || e.target.value === 'L' ? e.target.value : '';
      S.st.page = 0;
      writeUrl();
      render();
    });
    $('season-select').addEventListener('change', function (e) {
      S.st.season = Number(e.target.value);
      S.st.page = 0;
      refresh();
    });
    $('team-select').addEventListener('change', function (e) {
      S.st.team = e.target.value;
      S.st.page = 0;
      writeUrl();
      render();
    });
    $('pos-select').addEventListener('change', function (e) {
      S.st.pos = e.target.value;
      S.st.page = 0;
      writeUrl();
      render();
    });
    $('min-select').addEventListener('change', function (e) {
      const v = e.target.value;
      S.st.min = v === 'q' || v === 'all' ? v : Number(v);
      S.st.page = 0;
      refresh();
    });
    $('link-btn').addEventListener('click', copyLink);
    $('cond-btn').addEventListener('click', function () { S.condOpen = !S.condOpen; syncTabs(); });
    $('ts-groups').addEventListener('scroll', stripEdges, { passive: true });
    root.addEventListener('resize', stripEdges);
    // 글꼴이 늦게 오면 단추 너비가 바뀌므로 고른 단추를 다시 맞춥니다.
    if (document.fonts && document.fonts.addEventListener) document.fonts.addEventListener('loadingdone', function () { S.strip = ''; showGroup(); });
    if (PHONE.addEventListener) PHONE.addEventListener('change', function () { S.strip = ''; syncTabs(); render(); });
    $('ts-table').addEventListener('click', function (e) {
      // 롤링 카드 '전체 보기'·'접기'입니다. 주소에는 적지 않습니다.
      const tg = e.target.closest('[data-rl-toggle]');
      if (tg) {
        const w = tg.dataset.rlToggle;
        S.rollOpen[w] = !S.rollOpen[w];
        render();
        return;
      }
      const th = e.target.closest('th.sortable');
      if (!th) return;
      const k = th.dataset.key;
      const cur = pickSort(S.st, keysNow(), S.last && S.last.all);
      if (cur.key === k) S.st.dir = cur.dir === 'asc' ? 'desc' : 'asc';
      else {
        const d = TS.columns.pdef(S.st.tab, k) || extraDef(k);
        S.st.dir = d && d.better === 'low' ? 'asc' : 'desc';
      }
      S.st.sort = k;
      S.st.page = 0;
      render();
      writeUrl(true);
    });
    const onPage = function (e) {
      const b = e.target.closest('[data-page]');
      if (!b || b.disabled) return;
      S.st.page += b.dataset.page === 'next' ? 1 : -1;
      writeUrl();
      render();
      // 표 위가 화면 밖이면 표 제목이 보이게 올립니다(위 고정 머리 높이만큼 띄움).
      const top = $('ts-title').getBoundingClientRect().top;
      if (top < 0) window.scrollBy(0, top - 80);
    };
    const onSize = function (e) {
      if (!e.target.classList.contains('ts-page-size')) return;
      S.st.size = Number(e.target.value);
      S.st.page = 0;
      writeUrl();
      render();
    };
    ['ts-pager', 'ts-pager-top'].forEach(id => {
      $(id).addEventListener('click', onPage);
      $(id).addEventListener('change', onSize);
    });
    $('col-list').addEventListener('change', function (e) {
      const k = e.target.getAttribute('data-col');
      if (!k) return;
      const tab = S.st.tab;
      const on = new Set(customOrDash(tab));
      if (e.target.checked) on.add(k); else on.delete(k);
      S.custom[tab] = TS.columns.PORDER[tab].filter(x => on.has(x));
      writeUrl(true);
      render();
    });
    document.querySelectorAll('[data-col-preset]').forEach(function (b) {
      b.addEventListener('click', function () {
        const tab = S.st.tab;
        S.custom[tab] = b.dataset.colPreset === 'all' ? TS.columns.PORDER[tab].slice() : TS.columns.PGROUPS[tab].dash.slice();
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
      S.panelOpen = S.st.group === 'custom';
      fillSeasons();
      refresh({ noUrl: true });
    });
    bindTips();
  }

  async function init() {
    try {
      S.st = parseState(location.search);
      $('ts-table').innerHTML = createLoadingSpinner();
      const base = root.KBO_API_BASE;
      // 한국 시각 올해 시즌만 진행 중일 수 있어, 그 해 판단을 시즌 목록과 함께 받습니다.
      const kst = TS.season.kstToday();
      const got = await Promise.all([TS.data.loadSeasons(base), TS.data.loadRefs(base), TS.season.loadSeasonState(base, kst.y)]);
      S.seasons = got[0].seasons;
      S.seasonErrors = got[0].errors;
      S.refs = got[1];
      S.liveState = got[2];
      if (S.liveState.failed) console.warn(TS.season.FAIL_TEXT, S.liveState.error);
      normalize();
      if (S.st.group === 'custom') S.panelOpen = true;
      fillSeasons();
      bind();
      await refresh({ replace: true });
    } catch (e) {
      console.error(e);
      $('ts-table').innerHTML = createErrorMessage('선수 기록을 불러오는데 실패했습니다.');
    }
  }

  const api = {
    INTRO, COND, condOf, condLabel, sortedCols, idCols, parseState, toSearch, forecastSlot, visibleKeys, defaultSort, pickSort, filterRows, needRegulation,
    teamsOf, positionsOf, minOptions, minLabel, titleText, pagerHtml, dataReady,
    isPitchGroup, needWar, addWar, locValues, addLoc, locMissing, PT_CODES, VIEWS, MP_STEPS, MPA_STEPS, VAL_KEYS, pitchTitleText, TEAM_LOGO,
  };
  TS.playerPage = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (typeof document !== 'undefined' && document.getElementById('ps-page')) {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
    else init();
  }
})(typeof window !== 'undefined' ? window : globalThis);
