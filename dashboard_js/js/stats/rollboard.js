/*
 * 선수 통계 '롤링' 묶음(Savant Rolling Windows 모양, 2026-12-20, THEN·NOW·Δ 카드로 바꿈 2026-12-21)의
 * 순수 함수입니다. 화면(DOM)에는 손대지 않고 카드 HTML 문자열만 만듭니다.
 *
 * 카드 한 장이 구간 하나(50·100·250타석, 투수는 상대한 타자 수)입니다. 줄마다 THEN(직전 N타석)·NOW(시즌
 * 마지막 N타석)·Δ(NOW − THEN)를 보이고, 많이 좋아진 5명 · 점선 · 많이 나빠진 5명을 보입니다. '전체 보기'는
 * 카드 높이를 그대로 두고 안에서 모든 줄을 스크롤합니다. 타석은 시즌을 넘어 잇지 않아 시즌 타석이 2N 이상인
 * 선수만 카드에 듭니다(evan). 값은 GET /stats/rolling(rolling_leaderboard, 미리 셈)이고 계산은 선수 분석
 * '타격 흐름'과 같습니다. 타자는 높을수록, 투수는 낮을수록 좋습니다.
 */
(function (root) {
  'use strict';
  const TS = root.TeamStats = root.TeamStats || {};

  const WINDOWS = [50, 100, 250];
  // [키, 이름, 투수 이름, Δ 색의 기준 폭(이만큼 차이 나면 가장 진함)]
  const METRICS = [['woba', 'wOBA', '피wOBA', 0.1], ['ba', '타율', '피안타율', 0.1], ['slg', '장타율', '피장타율', 0.2]];
  const SHOW = 5;

  function num(v) {
    if (v === null || v === undefined || v === '') return null;
    const n = Number(v);
    return Number.isFinite(n) ? n : null;
  }
  function esc(s) {
    return String(s === null || s === undefined ? '' : s)
      .replace(/[&<>"]/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[m]));
  }
  function metric(key) { return METRICS.find(m => m[0] === key) || METRICS[0]; }

  /** URL 의 지표 값입니다. 모르는 값은 wOBA 입니다. */
  function metricOf(v) { return metric(v)[0]; }

  /** 카드 제목·설명에 쓰는 지표 이름입니다(투수는 피안타율처럼). */
  function metricName(tab, key) { const m = metric(key); return tab === 'pit' ? m[2] : m[1]; }

  /** /stats/rolling 줄(세 구간)을 { 구간: { 선수 ID: 줄 } } 로 묶습니다. */
  function byWin(rows) {
    const out = {};
    WINDOWS.forEach(w => { out[w] = {}; });
    (rows || []).forEach(function (r) {
      const w = Number(r.win);
      if (out[w]) out[w][String(r.player_id)] = r;
    });
    return out;
  }

  /**
   * 카드 한 장의 줄입니다. shown = 선수 통계 줄(id·name·team, 팀·포지션으로 거른 것),
   * data = 그 구간 { 선수 ID: /stats/rolling 줄 }. THEN·NOW 가 다 있는 선수만 두고, 좋아진 순(타자는 Δ 큰 순,
   * 투수는 Δ 작은 순)으로 늘어놓습니다. 같으면 이름순입니다.
   */
  function cardRows(shown, data, key, tab) {
    const k = metricOf(key);
    const out = [];
    (shown || []).forEach(function (r) {
      const x = data ? data[String(r.id)] : null;
      if (!x) return;
      const now = num(x[k]), then = num(x['t_' + k]);
      if (now === null || then === null) return;
      out.push(Object.assign({}, r, { then: then, now: now, d: now - then }));
    });
    const sign = tab === 'pit' ? 1 : -1;
    return out.sort((a, b) => sign * (a.d - b.d) || String(a.name).localeCompare(String(b.name), 'ko'));
  }

  /** 위(좋아진) 5명과 아래(나빠진) 5명입니다. 열 줄 이하면 반씩 겹치지 않게 나눕니다. */
  function split(rows) {
    const n = (rows || []).length;
    const top = rows.slice(0, Math.min(SHOW, Math.ceil(n / 2)));
    return { top: top, bottom: rows.slice(Math.max(top.length, n - SHOW)) };
  }

  /** 값 글자입니다. .456 처럼 앞 0 을 빼고, 1 이상(장타율)은 1.032 그대로입니다. */
  function fmtVal(v) {
    const n = num(v);
    if (n === null) return '-';
    const s = n.toFixed(3);
    return s.charAt(0) === '0' ? s.slice(1) : s;
  }
  function round3(v) { return Math.round(v * 1000) / 1000; }
  /** Δ 글자입니다(+.280, -.173). 셋째 자리로 반올림해 0 이면 .000 입니다. */
  function fmtDelta(v) {
    const n = num(v);
    if (n === null) return '-';
    const r = round3(n);
    if (r === 0) return '.000';
    const s = Math.abs(r).toFixed(3);
    return (r > 0 ? '+' : '-') + (s.charAt(0) === '0' ? s.slice(1) : s);
  }
  /** Δ 화살표입니다. 값의 방향(오름 ↑, 내림 ↓) 그대로이고, 0 이면 – 입니다. */
  function arrow(v) {
    const n = num(v);
    if (n === null) return '';
    const r = round3(n);
    return r > 0 ? '↑' : r < 0 ? '↓' : '–';
  }

  /** Δ 칸 색(-1~1, + 가 빨강)입니다. 좋아지면 빨강: 타자는 +, 투수는 − Δ 입니다. */
  function heat(tab, key, v) {
    const n = num(v);
    if (n === null) return null;
    const h = Math.max(-1, Math.min(1, n / metric(key)[3]));
    return tab === 'pit' ? -h : h;
  }

  /** 설명 창 칸 키입니다(카드 머리글 THEN·NOW·Δ). */
  function keys() { return ['rl_then', 'rl_now', 'rl_d']; }

  /** 칸 정의입니다(머리글 설명 창). tab = 'bat' | 'pit', key = 지표 키. */
  function def(tab, col, key) {
    const pit = tab === 'pit';
    const unit = pit ? '타자' : '타석';
    const what = metricName(tab, key);
    const calc = metricOf(key) === 'woba' ? '가중치는 선수 통계와 같습니다.' : metricOf(key) === 'ba' ? '안타 ÷ 타수입니다.' : '루타 ÷ 타수입니다.';
    const good = pit ? '낮을수록 좋습니다.' : '높을수록 좋습니다.';
    if (col === 'rl_then') {
      return { key: col, label: 'THEN', desc: 'NOW 바로 앞 N' + unit + '(시즌 끝에서 N+1~2N번째)의 ' + what + '입니다. '
        + '타석은 시즌을 넘어 잇지 않아 시즌 ' + (pit ? '상대 타자' : '타석') + ' 수가 2N 이상인 선수만 나옵니다.' };
    }
    if (col === 'rl_now') {
      return { key: col, label: 'NOW', desc: '시즌 마지막 N' + unit + '의 ' + what + '입니다. ' + calc + ' ' + good };
    }
    if (col === 'rl_d') {
      return { key: col, label: 'Δ', desc: 'NOW − THEN 입니다. ' + (pit ? '− 면 요즘 더 잘 막고 있습니다.' : '+ 면 요즘 더 잘 치고 있습니다.')
        + '\n빨강은 좋아짐, 파랑은 나빠짐입니다. 화살표는 값이 오르면 ↑, 내리면 ↓ 입니다.' };
    }
    return null;
  }

  /** 카드 위 설명 상자입니다(Savant Rolling Windows 머리 안내문 모양, evan 26-12-21). tab = 'bat' | 'pit'. */
  function infoHtml(tab) {
    const pit = tab === 'pit';
    const n = pit ? 'N타자' : 'N타석';
    const line = (k, t) => `<p><b>${k}</b> ${t}</p>`;
    return '<div class="rl-info"><p class="rl-info-lead">바로 앞 구간과 비교해 성적이 크게 오르거나 떨어진 '
      + (pit ? '투수' : '선수') + '를 찾는 표입니다.</p>'
      + line('THEN', `NOW 바로 앞 ${n}의 기록입니다. N은 카드 제목의 ${pit ? '타자' : '타석'} 수(50·100·250)입니다.`)
      + line('NOW', `시즌 마지막 ${n}의 기록입니다.`)
      + line('Δ', 'NOW에서 THEN을 뺀 값입니다. 좋아지면 빨강, 나빠지면 파랑으로 칠합니다.'
        + (pit ? ' 투수는 수치가 내려가야 좋아진 것이라 Δ가 음수면 빨강입니다.' : ''))
      + line('참고', '타석은 시즌을 넘겨 이어 세지 않습니다. 그래서 그 시즌에 '
        + (pit ? '타자 2N명 이상을 상대한 투수' : '2N타석 이상 나온 선수') + '만 보입니다. '
        + '이름을 누르면 선수 분석 화면으로 갑니다. 2016년부터 볼 수 있습니다.')
      + '</div>';
  }

  // Δ 칸 색입니다(선수 통계 표 칠하기 table.js 와 같은 색·진하기: 빨강 높음, 파랑 낮음, 진하면 흰 글자).
  const HOT = '214, 39, 40';
  const COLD = '41, 98, 255';
  function bg(h) {
    if (h === null) return '';
    const al = Math.max(0, Math.min(0.85, Math.abs(h) * 0.8));
    if (al < 0.02) return '';
    return ` style="background:rgba(${h >= 0 ? HOT : COLD}, ${al.toFixed(2)})${al > 0.5 ? ';color:#fff' : ''}"`;
  }

  function rowHtml(o, r) {
    return `<tr><td class="rl-who">${o.who(r)}</td><td class="rl-v">${fmtVal(r.then)}</td><td class="rl-v">${fmtVal(r.now)}</td>`
      + `<td class="rl-d"${bg(heat(o.tab, o.metric, r.d))}>${fmtDelta(r.d)} ${arrow(r.d)}</td></tr>`;
  }

  /**
   * 카드 한 장 HTML 입니다. o = { tab, win, metric, rows(cardRows 결과), open(전체 보기), who(줄) → 이름 칸 HTML }.
   * who 는 부르는 쪽이 이스케이프합니다(사진·로고·링크).
   */
  function cardHtml(o) {
    const unit = o.tab === 'pit' ? '타자' : '타석';
    const rows = o.rows || [];
    const more = rows.length > SHOW * 2;
    let h = `<div class="rl-card${o.open ? ' rl-open' : ''}"><div class="rl-head"><span class="rl-title">${o.win}${unit} ${esc(metricName(o.tab, o.metric))}</span>`;
    if (more) h += `<button type="button" class="tabbtn rl-btn" data-rl-toggle="${o.win}">${o.open ? '접기' : '전체 보기'}</button>`;
    h += '</div>';
    if (!rows.length) {
      return h + `<p class="text-muted rl-empty">조건에 맞고 ${o.win * 2}${unit} 이상인 선수가 없습니다.</p></div>`;
    }
    h += '<div class="rl-scroll"><table class="rl-table"><thead><tr><th></th>'
      + keys().map(k => `<th class="rl-${k === 'rl_d' ? 'd' : 'v'}"><span class="ts-term" data-col="${k}">${esc(def(o.tab, k, o.metric).label)}</span></th>`).join('')
      + '</tr></thead><tbody>';
    if (o.open) {
      rows.forEach(r => { h += rowHtml(o, r); });
    } else {
      const s = split(rows);
      s.top.forEach(r => { h += rowHtml(o, r); });
      if (s.bottom.length) h += '<tr class="rl-gap" aria-hidden="true"><td colspan="4"></td></tr>';
      s.bottom.forEach(r => { h += rowHtml(o, r); });
    }
    return h + '</tbody></table></div></div>';
  }

  const api = { WINDOWS, METRICS, metricOf, metricName, byWin, cardRows, split, fmtVal, fmtDelta, arrow, heat, keys, def, cardHtml, infoHtml };
  TS.rollboard = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
