/*
 * 선수 분석 '게임 로그' 탭(Savant Game Logs 모양, 2026-12-31)을 만드는 순수 함수입니다. 화면(DOM)에는 손대지 않습니다.
 * GET /players/{id}/game_log 응답(정규시즌 한 시즌의 경기별 기록)을 받아 경기 줄·월 합계 줄·시즌 합계 줄을 만듭니다.
 * 경기 줄의 ERA·WHIP·AVG·OPS 는 그 경기까지의 시즌 누적이고, 월 합계 줄은 그달만의 값입니다(Savant 와 같음).
 */
(function (root) {
  'use strict';
  const PA = root.PlayerAnalytics = root.PlayerAnalytics || {};
  const CARD_FIRST = 2016;   // 공 추적 자료가 있는 첫 시즌입니다. 이때부터 투수 표에 Card 칸(게임 카드)이 붙습니다.
  const FIRST = 2008, NO_PITCHER = 2011;   // 투수의 2011 년은 원천(박스스코어)에 투수 기록이 없습니다.

  function esc(s) {
    return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; });
  }
  function int(v) { return v === null || v === undefined ? '-' : String(v); }
  function two(v) { return v === null ? '-' : v.toFixed(2); }
  function rate(v) { return v === null ? '-' : v.toFixed(3).replace(/^0/, ''); }
  function ip(v) { return root.PlayerAnalytics.futtables.ipText(v); }
  function div(a, b) { return b > 0 ? a / b : null; }

  const TEAM = { HH: '한화', HT: 'KIA', KT: 'KT', LG: 'LG', LT: '롯데', NC: 'NC', OB: '두산', SS: '삼성' };
  /** 구단 코드의 그해 이름입니다. */
  function teamName(code, season) {
    if (code === 'SK') return season < 2021 ? 'SK' : 'SSG';
    if (code === 'WO') return season < 2010 ? '히어로즈' : season < 2019 ? '넥센' : '키움';
    return TEAM[code] || code;
  }

  const SO_FAR = ' 경기 줄은 그 경기까지의 시즌 누적, 월 줄은 그달만의 값입니다.';
  // 칸: [키, 제목, 설명, 글자 만들기]
  const COLS = {
    pitcher: [
      ['w', 'W', '승', int], ['l', 'L', '패', int],
      ['era', 'ERA', '평균자책점 = ER × 9 ÷ IP.' + SO_FAR, two],
      ['g', 'G', '경기', int], ['gs', 'GS', '선발 등판', int], ['sv', 'SV', '세이브', int], ['outs', 'IP', '이닝', ip],
      ['h', 'H', '피안타', int], ['r', 'R', '실점', int], ['er', 'ER', '자책점', int], ['hr', 'HR', '피홈런', int],
      ['bb', 'BB', '볼넷(고의4구 포함)', int], ['so', 'SO', '탈삼진', int],
      ['whip', 'WHIP', '이닝당 출루 허용 = (BB + H) ÷ IP.' + SO_FAR, two],
    ],
    batter: [
      ['pa', 'PA', '타석', int], ['ab', 'AB', '타수', int], ['r', 'R', '득점', int], ['h', 'H', '안타', int],
      ['b2', '2B', '2루타', int], ['b3', '3B', '3루타', int], ['hr', 'HR', '홈런', int], ['rbi', 'RBI', '타점', int],
      ['sb', 'SB', '도루. 박스스코어에 도루가 없는 경기(2024년 이전 대부분)는 문자중계에서 센 값입니다.', int],
      ['bb', 'BB', '볼넷(고의4구 포함)', int], ['so', 'SO', '삼진', int],
      ['avg', 'AVG', '타율 = H ÷ AB.' + SO_FAR, rate],
      ['ops', 'OPS', '출루율 + 장타율.' + SO_FAR, rate],
    ],
  };

  function mayHave(player, isPitcher) {
    return ((player && (isPitcher ? player.pitcher_seasons : player.batter_seasons)) || []).some(function (s) {
      const y = Number(s.season);
      return y >= FIRST && !(isPitcher && y === NO_PITCHER);
    });
  }

  /** 응답 행을 객체로 바꿉니다. */
  function fromApi(res) {
    if (!res || !res.cols) return [];
    return (res.rows || []).map(function (a) {
      const o = {};
      res.cols.forEach(function (c, i) { o[c] = a[i]; });
      return o;
    });
  }

  /** 기록이 빈 경기인지입니다. 투수는 투구 기록 전체, 타자는 타석·2루타·3루타·사구·희생플라이가 빕니다. */
  function blank(kind, r) { return (kind === 'pitcher' ? r.outs : r.pa) === null; }

  /** 경기 줄들의 합계와 비율입니다. 빈 칸은 더하지 않고, OPS 는 기록이 온전한 경기로만 셉니다. */
  function total(kind, rows) {
    const t = { g: rows.length };
    const add = function (list, k) { return list.reduce(function (s, r) { return s + (r[k] || 0); }, 0); };
    (kind === 'pitcher' ? ['w', 'l', 'gs', 'sv', 'outs', 'h', 'r', 'er', 'hr', 'bb', 'so']
      : ['pa', 'ab', 'r', 'h', 'b2', 'b3', 'hr', 'rbi', 'sb', 'bb', 'so']).forEach(function (k) { t[k] = add(rows, k); });
    const full = rows.filter(function (r) { return !blank(kind, r); });
    if (kind === 'pitcher') {
      if (rows.length && !full.length) ['outs', 'h', 'r', 'er', 'hr', 'bb', 'so'].forEach(function (k) { t[k] = null; });
      t.era = div(t.er * 27, t.outs);
      t.whip = div((t.bb + t.h) * 3, t.outs);
      return t;
    }
    t.avg = div(t.h, t.ab);
    const s = {};
    ['ab', 'h', 'b2', 'b3', 'hr', 'bb', 'hbp', 'sf'].forEach(function (k) { s[k] = add(full, k); });
    const obp = div(s.h + s.bb + s.hbp, s.ab + s.bb + s.hbp + s.sf), slg = div(s.h + s.b2 + 2 * s.b3 + 3 * s.hr, s.ab);
    t.ops = obp === null ? null : obp + (slg || 0);
    return t;
  }

  /** 경기 줄(누적 비율을 붙임)·월 줄·시즌 줄을 차례로 냅니다: { type: 'game'·'month'·'season', … } */
  function lines(kind, rows) {
    const out = [], rates = kind === 'pitcher' ? ['era', 'whip'] : ['avg', 'ops'];
    let month = [];
    rows.forEach(function (r, i) {
      const soFar = total(kind, rows.slice(0, i + 1)), v = Object.assign({ type: 'game', g: 1 }, r);
      rates.forEach(function (k) { v[k] = kind === 'pitcher' && blank(kind, r) ? null : soFar[k]; });
      out.push(v);
      month.push(r);
      const m = Math.floor(r.game_date / 100), next = rows[i + 1];
      if (!next || Math.floor(next.game_date / 100) !== m) {
        out.push(Object.assign({ type: 'month', month: m % 100 }, total(kind, month)));
        month = [];
      }
    });
    if (rows.length) out.push(Object.assign({ type: 'season' }, total(kind, rows)));
    return out;
  }

  function dateText(d) { const s = String(d); return s.slice(0, 4) + '-' + s.slice(4, 6) + '-' + s.slice(6); }
  /** 더블헤더면 ' (1)'·' (2)' 입니다. 경기 ID 는 날짜 8자리·원정 2자리·홈 2자리 뒤에 순번이 옵니다. */
  function nth(id) { const n = String(id).charAt(12); return n === '1' || n === '2' ? ' (' + n + ')' : ''; }

  function teamCell(code, season, own) {
    return '<td class="pa-gl-team' + (own ? ' pa-gl-own' : '') + '"><img src="../assets/logos/' + esc(code) + '.png" alt=""><span class="pa-gl-name">' + esc(teamName(code, season)) + '</span></td>';
  }

  function tableHtml(kind, rows, season) {
    if (!rows.length) return '<p class="pa-zc-empty">경기 기록이 없습니다.</p>';
    const cols = COLS[kind], card = kind === 'pitcher' && Number(season) >= CARD_FIRST;
    const head = [['Date', '경기 날짜. (1)·(2)는 더블헤더 순서입니다.'], ['Home', '홈 팀'], ['Away', '원정 팀']].concat(cols.map(function (c) { return [c[1], c[2]]; }))
      .map(function (h) { return '<th scope="col" data-tip="' + esc(h[0] + '\n' + h[1]) + '">' + h[0] + '</th>'; }).join('')
      + (card ? '<th scope="col" class="pa-gl-card" data-tip="Card\n그 경기의 게임 카드를 엽니다. 투구 추적 자료가 있는 경기에만 단추가 있습니다.">Card</th>' : '');
    const body = lines(kind, rows).map(function (v) {
      const cells = cols.map(function (c) { return '<td>' + c[3](v[c[0]]) + '</td>'; }).join('');
      if (v.type === 'game') {
        return '<tr><th scope="row"><span class="pa-gl-year">' + dateText(v.game_date).slice(0, 5) + '</span>' + dateText(v.game_date).slice(5) + nth(v.game_id) + '</th>'
          + teamCell(v.home, season, v.side === 'H') + teamCell(v.away, season, v.side === 'A') + cells
          + (card ? '<td class="pa-gl-card" data-game="' + esc(v.game_id) + '"></td>' : '') + '</tr>';
      }
      const label = v.type === 'month' ? v.month + '월' : season + ' 시즌';
      return '<tr class="pa-gl-' + v.type + '"><th scope="row">' + label + '</th><td colspan="2" class="pa-gl-team">'
        + (kind === 'batter' ? v.g + '경기' : '') + '</td>' + cells + (card ? '<td></td>' : '') + '</tr>';
    }).join('');
    return '<div class="table-container"><table class="table pa-gl-table"><thead><tr>' + head + '</tr></thead><tbody>' + body + '</tbody></table></div>'
      + noteHtml(kind, rows);
  }

  function noteHtml(kind, rows) {
    const days = rows.filter(function (r) { return blank(kind, r); }).map(function (r) { return dateText(r.game_date); });
    if (!days.length) return '';
    return '<p class="pa-zc-note">' + days.join(', ') + (kind === 'pitcher'
      ? ' 경기는 박스스코어에 투구 기록이 없어 \'-\'로 두었습니다. 누적과 합계에도 들어 있지 않아 시즌 기록과 다릅니다.'
      : ' 경기는 박스스코어에 타석·2루타·3루타 기록이 없어 \'-\'로 두었습니다. 이 칸들의 합계와 OPS에는 들어 있지 않습니다.') + '</p>';
  }

  function helpText(isPitcher) {
    return '게임 로그 읽는 법\n정규시즌 경기만 나옵니다(순위결정전 제외). 경기 줄의 ' + (isPitcher ? 'ERA와 WHIP' : 'AVG와 OPS')
      + '는 그 경기까지의 시즌 누적이고, 월 줄은 그달만의 기록입니다.'
      + (isPitcher ? ' 2011년은 경기별 투수 기록이 없어 고를 수 없습니다. Card 칸의 단추를 누르면 그 경기의 게임 카드가 열립니다(2016년부터, 투구 추적 자료가 있는 경기만).' : '') + '\n출처: 네이버 스포츠 박스스코어(2008년부터)';
  }

  const api = { COLS, mayHave, fromApi, teamName, total, lines, tableHtml, helpText };
  PA.gamelog = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
