/*
 * 팀 통계 '뎁스차트' 탭입니다(2026-12-26). 자료 받기와 HTML 문자열 만들기만 합니다.
 * 설계: docs/superpowers/specs/2026-12-26-depth-chart-design.md 5장
 * 상태·이벤트는 page.js 가 맡습니다. table.js, logo.js, parks.js, depth-field.js 가 먼저 로드되어야 합니다.
 *
 * 자료는 GET /stats/depth_chart 한 번입니다. 두 해와 모든 구단이 함께 옵니다.
 *   actual: 지난 시즌의 실제 기용,  next: 다음 시즌 예상(예측을 못 읽으면 null)
 */
(function (root) {
  'use strict';
  const TS = root.TeamStats = root.TeamStats || {};
  const esc = s => TS.table.esc(s);
  const war = v => TS.depthField.war(v);

  const BAT = ['2', '3', '4', '5', '6', '7', '8', '9', '10'], PIT = ['SP', 'RP'];
  const SHORT = { 2: '포수', 3: '1루', 4: '2루', 5: '3루', 6: '유격', 7: '좌익', 8: '중견', 9: '우익', 10: '지명타자', SP: '선발', RP: '구원' };
  const FULL = { 2: '포수', 3: '1루수', 4: '2루수', 5: '3루수', 6: '유격수', 7: '좌익수', 8: '중견수', 9: '우익수', 10: '지명타자', SP: '선발투수', RP: '구원투수' };

  const HELP = [
    '타자의 예측 타석과 WAR은 지난 시즌에 맡은 포지션의 비율대로 나눕니다. 지명타자로 나온 몫을 먼저 떼고, 나머지를 수비한 타석의 비율로 나눕니다.',
    '예측 WAR은 100타석(투수는 30이닝) 이상 뛰었을 때의 값입니다. 연봉 효율 탭의 \'남은 계약 평가\'는 여기에 1군에서 뛸 가능성을 곱하므로 숫자가 더 작습니다.',
    'WAR에는 수비가 들어 있지 않습니다. 수비를 잘하는 선수는 실제보다 낮게 나옵니다.',
    '재계약한 외국인 선수는 두 값을 반씩 섞습니다. 하나는 외국인 기록도 넣어 계산한 예측이고, 다른 하나는 과거에 이듬해에도 KBO에서 뛴 외국인 선수가 그 이듬해에 낸 WAR의 평균입니다. 아시아쿼터 선수는 국내 선수와 같은 방법으로 예측합니다.',
    '한 포지션에서 시즌 전체의 3% 이상을 맡은 선수만 올립니다. 예상에 나오는 국내 투수는 지난 시즌에 30이닝 이상 던진 선수입니다. 지난 시즌 1군 기록으로 만들기 때문에 신인과 2군에서만 뛴 선수, 부상 등으로 1군에서 뛰지 않은 선수는 없습니다.',
  ];
  const TIPS = { help: { html: `<b>뎁스차트를 만드는 방법</b><ul class="pv-help">${HELP.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` } };
  const OSM = '<a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© OpenStreetMap contributors</a>';
  const CAVEAT = '포지션별 기용은 정규시즌 경기 기록(PBP)에서 셉니다. 외국인 선수 계약과 아직 계약하지 않은 FA는 기사로 확인해 넣습니다.';

  const isNext = (d, st) => st.look !== 'last' && !!d.next;
  const teamOf = (d, st) => (d.actual[st.team] ? st.team : teams(d)[0]);
  /** 자료에 있는 구단을 화면 순서로 줍니다. */
  function teams(d) {
    const all = Object.keys(d.actual), T = TS.parks.TEAMS;
    return T.filter(t => all.includes(t));
  }

  // 받침이 있는 구단입니다. 영문 구단은 읽는 소리로 정합니다(엘지, 기아, 엔씨).
  const FINAL = ['두산', '삼성', '키움'];
  const withParticle = (t, a, b) => t + (FINAL.includes(t) ? a : b);
  /** ['두산', 'NC'] → '두산과 NC는' */
  function subject(list) {
    const last = withParticle(list[list.length - 1], '은', '는');
    if (list.length === 1) return last;
    return `${list.slice(0, -2).map(t => `${t}, `).join('')}${withParticle(list[list.length - 2], '과', '와')} ${last}`;
  }

  const small = t => (t ? `<small class="dc-note">${esc(t)}</small>` : '');
  const personOf = x => esc(x.name) + (x.foreign ? '*' : '');
  const clampSize = (v, a, b) => Math.max(12, Math.min(21, 12 + 9 * (v - a) / (b - a)));
  const listOf = (spots, p) => (Array.isArray(spots[p]) ? spots[p] : spots[p].players);

  // ---- 그림 ----
  function arms(spots, next, role) {
    const rows = listOf(spots, role), range = role === 'SP' ? [40, 140] : next ? [25, 65] : [20, 75];
    const size = x => { const v = next ? x.vol : x.n; return v === null ? 16 : clampSize(v, range[0], range[1]); };
    const name = x => `<span style="font-size:${size(x).toFixed(1)}px">${personOf(x)}${small(x.tag)}${small(x.fa ? 'FA' : '')}</span>`;
    const title = `<h4>${SHORT[role]}${next ? '' : '<small class="dc-note">이닝</small>'}</h4>`;
    if (next && role === 'RP') {
      return `<div class="dc-arms">${title}<div class="dc-pen"><div class="dc-names">${rows.map(x => `<div>${name(x)}</div>`).join('')}</div>`
        + `<div class="dc-brace"></div><b>${war(spots.RP.war)}${spots.RP.plus ? '+' : ''}</b></div></div>`;
    }
    return `<div class="dc-arms">${title}${rows.map(x => `<div class="dc-arm">${name(x)}<b>${next ? (x.war === null ? '' : war(x.war)) : x.n}</b></div>`).join('')}</div>`;
  }

  function notes(d, park, spots, next) {
    const all = BAT.concat(PIT).flatMap(p => (next ? spots[p].players : []));
    // 윤곽 자료가 없는 구장(주경기장·사직·고척)은 따로 적지 않습니다(evan 26-12-30).
    const shape = !park.outline ? ''
      : park.key === '대구' ? '담장은 발표된 거리로 그렸고, 파울 지역은 어림한 모양입니다.'
        : park.key === '대전' ? `구장 윤곽은 ${OSM} 자료입니다.`
          : `구장 윤곽은 ${OSM} 자료를 발표된 거리에 맞춰 고친 것입니다.`;
    const list = next ? [
      '포지션 옆 숫자는 그 포지션의 예측 WAR 합계입니다. 이름은 3명까지 적고, 합계에는 아래 표의 모든 선수를 넣습니다.',
      '예측 타석이나 이닝이 많을수록 이름을 크게 적습니다.',
      all.some(x => x.foreign) && '* 표시는 외국인 선수입니다. 재계약한 선수의 예측 오차는 국내 선수의 약 1.4~1.6배입니다.',
      all.some(x => x.foreign && x.war === null) && 'KBO 기록이 없거나 적은 외국인은 숫자를 비웠습니다. 이들이 합계에서 빠진 포지션에는 +를 붙였습니다.',
      all.some(x => x.fa) && 'FA는 아직 계약하지 않은 선수입니다. 지난 시즌 소속 구단에 두었고 합계에도 넣었습니다.',
      `군 복무로 ${d.next_season}년에 뛰지 못하는 선수는 뺐습니다.`,
    ] : [
      '이름 옆 숫자는 그 포지션의 팀 수비 타석 가운데 이 선수가 맡은 비율입니다. 지명타자는 지명타자 타석으로 셉니다.',
      '포지션마다 많이 나온 순서로 3명을 적습니다. 투수는 팀 선발 이닝이나 구원 이닝의 3% 이상을 던진 선수입니다.',
      `${d.season}년 정규시즌 기록입니다. 시즌 중에 팀을 옮긴 선수는 두 팀에 나눠 적습니다.`,
    ];
    return `<ul class="dc-notes">${shape && `<li>${esc(park.name)}: ${shape}</li>`}${list.filter(Boolean).map(x => `<li>${esc(x)}</li>`).join('')}</ul>`;
  }

  function chart(d, team, next) {
    const spots = (next ? d.next : d.actual)[team], season = next ? d.next_season : d.season, park = TS.parks.park(team, season);
    const field = narrow => `<div class="${narrow ? 'dc-narrow' : 'dc-wide'}">${TS.depthField.svg({
      park, spots, isNext: next, narrow, id: narrow ? 'dcn' : 'dcw', label: `${team} ${season}년 뎁스차트, ${park.name}` })}</div>`;
    return `<div class="dc-chart">${arms(spots, next, 'SP')}<div class="dc-field">${field(false)}${field(true)}</div>${arms(spots, next, 'RP')}</div>`
      + notes(d, park, spots, next);
  }

  // ---- 구단 비교 ----
  function sumTable(d, team, cols, cls) {
    const sep = p => (p === 'SP' && cols.length > 2 ? ' class="dc-sep"' : '');
    const head = p => (p === '10' ? '<span class="dc-wide">지명타자</span><span class="dc-narrow">지명<br>타자</span>' : SHORT[p]);
    const row = t => `<tr${t === team ? ' class="dc-on"' : ''}><th scope="row">${cls === 'dc-wide' ? TS.logo(t) : ''}${esc(t)}</th>`
      + cols.map(p => { const s = d.next[t][p]; return `<td${sep(p)}>${war(s.war)}${s.plus ? '<i>+</i>' : ''}</td>`; }).join('') + '</tr>';
    return `<table class="dc-table dc-sums ${cls}"><thead><tr><th scope="col">구단</th>${cols.map(p => `<th scope="col"${sep(p)}>${head(p)}</th>`).join('')}</tr></thead>`
      + `<tbody>${teams(d).map(row).join('')}</tbody></table>`;
  }
  function compare(d, team) {
    const list = ['+ 표시는 숫자를 비운 외국인이 합계에서 빠진 칸입니다. 실제 전력은 적힌 숫자와 다를 수 있습니다.'];
    const open = teams(d).filter(t => d.open.includes(t));
    if (open.length) list.push(`${subject(open)} 아직 발표되지 않은 외국인 선수가 있습니다. 이 선수들 몫으로는 +를 붙이지 않았습니다.`);
    return sumTable(d, team, BAT.concat(PIT), 'dc-wide') + `<div class="dc-narrow"><h5>타자</h5>${sumTable(d, team, BAT, '')}<h5>투수</h5>${sumTable(d, team, PIT, 'dc-few')}</div>`
      + `<ul class="dc-notes">${list.map(x => `<li>${esc(x)}</li>`).join('')}</ul>`;
  }

  // ---- 포지션별 선수 ----
  function people(d, team, next) {
    const spots = (next ? d.next : d.actual)[team], or = (v, f) => (v === null ? '–' : f ? f(v) : String(v));
    const name = function (x, bat) {
      const t = personOf(x), link = x.player_id ? `<a class="player-link" href="player-analytics?id=${encodeURIComponent(x.player_id)}">${t}</a>` : t;
      return `${bat ? `<i class="dc-dot${x.main ? ' on' : ''}" role="img" aria-label="${x.main ? '주 포지션' : '다른 포지션이 주 포지션'}"></i>` : ''}${link}${small(x.birth)}${small(x.fa ? 'FA' : '')}`;
    };
    // 타자와 투수를 표 하나씩으로 두고 포지션마다 묶습니다(evan 26-12-30). 포지션마다 표를 나누면 선수 수가 달라 줄이 어긋납니다.
    // 포지션 이름은 넓은 화면에서 왼쪽 칸(dc-pos), 좁은 화면에서 묶음 위의 줄(dc-group)에 적습니다. 둘 중 하나만 보입니다(stats.css).
    const table = function (title, list, bat) {
      const heads = next ? (bat ? ['예측 타석', '예측 WAR', '예측 wRC+', `${d.season}년 비율`] : ['예측 이닝', '예측 WAR']) : [bat ? '수비 타석' : '이닝', '비율'];
      const cells = x => (next ? [or(x.vol), or(x.war, war)].concat(bat ? [or(x.wrc), or(x.share, v => `${v}%`)] : []) : [x.n.toLocaleString('ko-KR'), `${x.share}%`]);
      const group = function (p) {
        const rows = listOf(spots, p).map(x => `<th scope="row" class="dc-who">${name(x, bat)}</th>${cells(x).map(c => `<td>${c}</td>`).join('')}`);
        if (!rows.length) rows.push(`<td class="dc-none" colspan="${heads.length + 1}">해당하는 선수가 없습니다.</td>`);
        return `<tbody><tr class="dc-group"><th scope="rowgroup" colspan="${heads.length + 1}">${FULL[p]}</th></tr>`
          + rows.map((r, i) => `<tr>${i ? '' : `<th scope="rowgroup" class="dc-pos" rowspan="${rows.length}">${FULL[p]}</th>`}${r}</tr>`).join('') + '</tbody>';
      };
      return `<div><h5>${title}</h5><table class="dc-table dc-people"><thead><tr><th scope="col" class="dc-pos">포지션</th><th scope="col" class="dc-who">선수</th>`
        + `${heads.map(h => `<th scope="col">${h}</th>`).join('')}</tr></thead>${list.map(group).join('')}</table></div>`;
    };
    return `<p class="dc-legend"><i class="dc-dot on"></i>주 포지션 <i class="dc-dot"></i>다른 포지션이 주 포지션${next ? '' : '<span>지명타자의 수비 타석 칸에는 지명타자 타석을 적습니다.</span>'}</p>`
      + `<div class="dc-cards">${table('타자', BAT, true)}${table('투수', PIT, false)}</div>`;
  }

  const section = (title, body, help) => `<div class="card ts-card mt-3"><div class="card-header"><div class="ts-head"><h3 class="card-title">${title}</h3>`
    + `${help ? '<button type="button" class="fc-help" data-tip="help" aria-label="뎁스차트를 만드는 방법">?</button>' : ''}</div></div><div class="card-body">${body}</div></div>`;

  /** 화면 전체입니다. st 는 { team, look } 이고, 구단을 고르지 않았으면 목록의 첫 구단입니다. */
  function html(d, st) {
    const team = teamOf(d, st), next = isNext(d, st), c = TS.parks.COLOR[team];
    return `<div class="dc" style="--dc-light:${c[0]};--dc-dark:${c[1]};--dc-dark-name:${c[2]}">`
      + section(`${esc(team)} ${next ? `${d.next_season}년 예상` : `${d.season}년 실제 기용`}`, chart(d, team, next), true)
      + (next ? section('구단별 예측 WAR 합계', compare(d, team)) : '') + section('포지션별 선수', people(d, team, next)) + '</div>';
  }

  /** GET /stats/depth_chart 를 받습니다. { ok, data } 또는 { ok:false, error }. */
  async function load(base, fetchImpl) {
    const f = fetchImpl || root.fetch.bind(root);
    try {
      const res = await f(`${base}/stats/depth_chart`);
      if (!res.ok) return { ok: false, error: `HTTP ${res.status}` };
      const data = await res.json();
      if (!data || typeof data.actual !== 'object' || !Array.isArray(data.open)) return { ok: false, error: '응답 모양이 다릅니다' };
      return { ok: true, data: data };
    } catch (e) {
      return { ok: false, error: String((e && e.message) || e) };
    }
  }

  const api = { load, html, teams, teamOf, isNext, subject, TIPS, CAVEAT };
  TS.depth = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
