/*
 * 요인 통계 화면(파크 팩터, 득점 기대값)의 그림과 표를 HTML 글로 만듭니다(evan 26-12-30 시안).
 * 자료 받기와 버튼 처리는 pages/factor-stats.html 이 하고, 여기 함수는 받은 행만 봅니다.
 * 파크 팩터 원본은 1000 이 리그 평균인 정수라 화면에는 10 으로 나눠 적습니다.
 */
(function (root) {
  'use strict';
  const METRICS = [['run_pf', '득점'], ['single_pf', '1루타'], ['double_pf', '2루타'], ['triple_pf', '3루타'], ['hr_pf', '홈런'], ['slg_pf', '장타']];
  // 구장을 홈으로 쓰는 구단의 로고입니다. 옛 구장도 지금 구단 로고로 잇습니다. 없는 구장은 로고 없이 나옵니다.
  const LOGOS = {
    '사직야구장': ['LT'], '대전 한화생명 볼파크': ['HH'], '대전 한밭야구장': ['HH'], '대구 삼성 라이온즈파크': ['SS'],
    '대구시민운동장 야구장': ['SS'], '인천 SSG 랜더스필드': ['SK'], '케이티위즈파크': ['KT'], '창원NC파크': ['NC'],
    '마산종합운동장 야구장': ['NC'], '광주-KIA 챔피언스 필드': ['HT'], '무등야구장': ['HT'], '서울종합운동장 야구장': ['OB', 'LG'],
    '고척스카이돔': ['WO'], '목동야구장': ['WO'],
  };
  const TREND_FROM = 2010; // 2008·2009년 값은 2010년과 같은 3년(2008~2010)을 묶은 것이라 그리지 않습니다.
  const HALF = 400;        // 막대 눈금: 100 에서 양쪽으로 40

  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const f1 = v => (v == null ? '–' : (v / 10).toFixed(1));
  const label = m => (METRICS.find(x => x[0] === m) || METRICS[0])[1];

  /** 그 시즌 구장을 고른 지표가 높은 순서로 돌려줍니다. 값이 없는 구장은 맨 뒤입니다. */
  function pfRows(rows, season, metric) {
    const v = r => (r[metric] == null ? -Infinity : r[metric]);
    return rows.filter(r => r.season === season)
      .sort((a, b) => (v(a) === v(b) ? String(a.stadium).localeCompare(b.stadium, 'ko') : v(b) - v(a)));
  }

  function tint(v) {
    if (v == null) return '';
    const a = Math.min(1, Math.abs(v - 1000) / HALF) * 0.62;
    return a < 0.012 ? '' : ` style="background:rgba(var(--fs-${v > 1000 ? 'hit' : 'pit'}-t),${a.toFixed(2)})"`;
  }

  function bar(v) {
    if (v == null) return '<div class="fs-trk"></div>';
    const w = Math.min(50, Math.abs(v - 1000) / HALF * 50);
    return `<div class="fs-trk"><i class="${v >= 1000 ? 'h' : 'p'}" style="width:${w.toFixed(2)}%"></i></div>`;
  }

  function pfTable(list, metric) {
    const on = k => (k === metric ? ' on' : '');
    const head = METRICS.map(x => `<th scope="col" class="v${on(x[0])}">${x[1]}</th>`).join('');
    const body = list.map(function (r) {
      const logos = (LOGOS[r.stadium] || []).map(c => `<img src="../assets/logos/${c}.png" alt="" loading="lazy">`).join('');
      const cells = METRICS.map(x => `<td class="v${on(x[0])}"><span${tint(r[x[0]])}>${f1(r[x[0]])}</span></td>`).join('');
      return `<tr><th scope="row" class="nm"><div><span class="lg">${logos}</span>${esc(r.stadium)}<span class="big">${f1(r[metric])}</span></div></th>`
        + `<td class="bar">${bar(r[metric])}</td>${cells}<td class="g">${esc(r.games)}</td></tr>`;
    }).join('');
    return '<table class="fs-pf"><thead><tr><th scope="col" class="nm">구장</th>'
      + '<th scope="col" class="bar"><div class="ax"><span>투수에게 유리</span><span>100</span><span>타자에게 유리</span></div></th>'
      + `${head}<th scope="col" class="g">경기</th></tr></thead><tbody>${body}</tbody></table>`;
  }

  /** '2024,2025,2026' → '2024~2026년', '2015' → '2015년' */
  function span(win) {
    const y = String(win || '').split(',').filter(Boolean);
    if (!y.length) return '';
    return y.length === 1 ? `${y[0]}년` : `${y[0]}~${y[y.length - 1]}년`;
  }

  /** 표 아래 설명입니다. 다른 구장보다 적은 햇수로 계산한 구장은 이름을 적습니다. */
  function pfNote(list, season) {
    if (!list.length) return '';
    const years = String(list[0].window || '').split(',').filter(Boolean).length;
    const short = {};
    list.forEach(function (r) { if (r.yrs && r.yrs < years) (short[r.yrs] = short[r.yrs] || []).push(r.stadium); });
    const parts = ['막대 눈금은 60에서 140까지입니다.'];
    if (years) parts.push(`${span(list[0].window)} 기록${years > 1 ? '을 묶어' : '으로'} 계산했습니다.`);
    Object.keys(short).sort().forEach(k => parts.push(`${short[k].join(', ')}만 ${k}년 치입니다.`));
    parts.push(`경기 수는 ${season}년 경기만 센 값입니다.`);
    const at = String(list[0].captured_at || '').slice(0, 10);
    if (at) parts.push(`${at}에 갱신했습니다.`);
    return parts.join(' ');
  }

  /** 그 시즌 구장마다 연도별 선 그래프를 그립니다. 눈금은 모든 구장이 같습니다. width = 그래프 한 칸의 화면 너비(px, 글씨 크기가 그대로 보이게). */
  function trend(rows, list, season, metric, width) {
    const names = new Set(list.map(r => r.stadium));
    const use = rows.filter(r => names.has(r.stadium) && r.season >= TREND_FROM && r[metric] != null);
    if (!use.length) return '';
    const vals = use.map(r => r[metric]), last = Math.max(...rows.map(r => r.season));
    const lo = Math.min(...vals, 960) - 15, hi = Math.max(...vals, 1040) + 15;
    const W = Math.max(120, Math.round(width || 340)), narrow = W < 190, H = narrow ? 92 : 104, step = (W - 16) / Math.max(1, last - TREND_FROM);
    const X = s => 6 + (s - TREND_FROM) * step, Y = v => 8 + (hi - v) / (hi - lo) * (H - 30);
    return list.map(function (l) {
      const R = use.filter(r => r.stadium === l.stadium).sort((a, b) => a.season - b.season);
      const e = R.find(r => r.season === Math.max(season, TREND_FROM)), n = esc(l.stadium);
      const line = R.length ? `<polyline class="ln" points="${R.map(r => `${X(r.season).toFixed(1)},${Y(r[metric]).toFixed(1)}`).join(' ')}"/>` : '';
      const dot = e ? `<circle class="${e[metric] >= 1000 ? 'h' : 'p'}" cx="${X(e.season).toFixed(1)}" cy="${Y(e[metric]).toFixed(1)}" r="5"/>` : '';
      const hit = R.map(r => `<rect class="hit" x="${(X(r.season) - step / 2).toFixed(1)}" y="0" width="${step.toFixed(1)}" height="${H - 18}"`
        + ` data-tip="${n}\n${r.season}년 ${label(metric)} ${f1(r[metric])}\n${span(r.window)} 기록"/>`).join('');
      const mid = narrow ? '' : `<text x="${X(2018).toFixed(1)}" y="${H - 3}" text-anchor="middle">2018</text>`;
      return `<div><h3><span>${n}</span><b>${f1(l[metric])}</b></h3>`
        + `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${n} 연도별 ${label(metric)} 파크 팩터">`
        + `<line class="mid" x1="0" x2="${W}" y1="${Y(1000).toFixed(1)}" y2="${Y(1000).toFixed(1)}"/>${line}${dot}`
        + `<text x="0" y="${H - 3}">${TREND_FROM}</text>${mid}<text x="${W}" y="${H - 3}" text-anchor="end">${last}</text>${hit}</svg></div>`;
    }).join('');
  }

  // ===== 득점 기대값(RE24) =====
  // base_state 는 100 = 1루, 10 = 2루, 1 = 3루 를 더한 값입니다.
  const BASES = [[0, '없음'], [100, '1루'], [10, '2루'], [1, '3루'], [110, '1, 2루'], [101, '1, 3루'], [11, '2, 3루'], [111, '만루']];
  // 플레이 = [이름, 전 주자, 전 아웃, 후 주자, 후 아웃, 그사이 낸 점수]
  const PLAYS = [['희생번트', 100, 0, 10, 1, 0], ['2루 도루 성공', 100, 0, 10, 0, 0], ['2루 도루 실패', 100, 0, 0, 1, 0], ['만루 병살타, 1득점', 111, 0, 1, 2, 1]];

  function diamond(code) {
    const s = String(code).padStart(3, '0');
    const b = (x, y, o) => `<rect class="${o === '1' ? 'f' : 'o'}" x="${x - 5}" y="${y - 5}" width="10" height="10" transform="rotate(45 ${x} ${y})"/>`;
    return `<svg class="fs-dia" width="40" height="28" viewBox="0 0 40 28" aria-hidden="true">${b(20, 9, s[1])}${b(31, 19, s[0])}${b(9, 19, s[2])}</svg>`;
  }

  const reCell = (rows, base, outs) => rows.find(r => r.base_state === base && r.outs_before === outs);
  const situation = (base, outs) => `${outs}아웃 ${base === 0 ? '주자 없음' : BASES.find(x => x[0] === base)[1]}`;

  /** rows = 그 시즌 24칸, range = [가장 작은 값, 가장 큰 값](모든 시즌), play = PLAYS 순번 */
  function reTable(rows, range, play) {
    const p = PLAYS[play];
    const body = BASES.map(function (b) {
      const tds = [0, 1, 2].map(function (o) {
        const c = reCell(rows, b[0], o);
        if (!c || c.re_value == null) return '<td>–</td>';
        const t = Math.max(0, Math.min(1, (c.re_value - range[0]) / (range[1] - range[0] || 1)));
        const sel = (p[1] === b[0] && p[2] === o) || (p[3] === b[0] && p[4] === o);
        return `<td${sel ? ' class="sel"' : ''} style="background:rgba(var(--fs-heat),calc(.05 + var(--fs-heat-x) * ${t.toFixed(3)}))">`
          + `${c.re_value.toFixed(3)}<small>${Number(c.n_obs || 0).toLocaleString('en-US')}</small></td>`;
      }).join('');
      return `<tr><th scope="row" class="b"><div>${diamond(b[0])}${b[1]}</div></th>${tds}</tr>`;
    }).join('');
    return `<table class="fs-re"><thead><tr><th scope="col" class="b">주자</th><th scope="col">0아웃</th><th scope="col">1아웃</th><th scope="col">2아웃</th></tr></thead><tbody>${body}</tbody></table>`;
  }

  /** 플레이의 득점 가치 = 후 - 전 + 그사이 낸 점수. 칸이 비면 null 입니다. */
  function playValue(rows, play) {
    const p = PLAYS[play], a = reCell(rows, p[1], p[2]), b = reCell(rows, p[3], p[4]);
    if (!a || !b || a.re_value == null || b.re_value == null) return null;
    return { before: a.re_value, after: b.re_value, runs: p[5], value: b.re_value - a.re_value + p[5] };
  }

  function playCard(rows, play) {
    const p = PLAYS[play], v = playValue(rows, play);
    if (!v) return '<p class="fs-note">이 시즌은 계산할 자료가 없습니다.</p>';
    const row = (k, base, outs, x) => `<div class="fs-stp">${diamond(base)}<div><span>${k}</span>${situation(base, outs)}</div><strong>${x.toFixed(3)}점</strong></div>`;
    // 화면에 적힌 세 자리 값끼리 셈이 맞도록 반올림한 값으로 뺍니다.
    const shown = Number(v.after.toFixed(3)) - Number(v.before.toFixed(3)) + v.runs;
    return row('플레이 전', p[1], p[2], v.before) + row('플레이 후', p[3], p[4], v.after)
      + (v.runs ? `<div class="fs-stp"><i></i><div>그사이 낸 점수</div><strong>+${v.runs}점</strong></div>` : '')
      + `<div class="fs-res"><span>득점 가치</span><b>${shown > 0 ? '+' : (shown < 0 ? '−' : '')}${Math.abs(shown).toFixed(3)}점</b></div>`
      + `<p class="fs-note">${v.runs ? '플레이 후 값에 그사이 낸 점수를 더하고 플레이 전 값을 뺍니다.' : '플레이 후 값에서 플레이 전 값을 뺍니다.'}`
      + ' 리그 평균으로 계산한 값이라 실제 경기에서는 다음 타자에 따라 달라집니다.</p>';
  }

  const chips = (items, on, attr) => items.map(x => `<button type="button" class="tabbtn${x[0] === on ? ' active' : ''}" aria-pressed="${x[0] === on}" data-${attr}="${x[0]}">${x[1]}</button>`).join('');

  root.FactorStats = {
    METRICS, PLAYS, label, pfRows, pfTable, pfNote, trend, reTable, playValue, playCard, diamond,
    metricChips: on => chips(METRICS, on, 'metric'),
    playChips: on => chips(PLAYS.map((p, i) => [i, p[0]]), on, 'play'),
  };
})(window);
