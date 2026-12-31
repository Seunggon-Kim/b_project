/*
 * 선수 통계 투구 탭 '구종' 묶음의 '구종 구분' 보기입니다(2026-12-30). 한 줄 = 투수 × 상대 타자 손 × 비교 구종.
 * 값은 GET /stats/pitch_tunnel(pitch_tunnel_pair)입니다. 화면(DOM)에는 손대지 않습니다.
 */
(function (root) {
  'use strict';
  const TS = root.TeamStats = root.TeamStats || {};

  const LEAGUE_MIN = 15;     // 리그 평균을 내는 최소 줄 수(src/routes/pitchTunnel.js 와 같음)
  const FIRST_SEASON = 2017;
  const WHAT = '궤적 겹침은 타자 눈에서 볼 때 결정 시점까지 두 구종의 궤적이 겹치는 정도입니다.';
  // 표 위 안내입니다. 순위가 투수의 성적으로 읽히지 않게 합니다(2026-12-31).
  const LEAD = WHAT + '<br>리그 대비가 높을수록 두 구종이 리그 평균보다 많이 겹칩니다. 성적이 좋다는 뜻은 아닙니다.';

  // 용어 설명과 근거입니다. 선수 분석의 궤적 카드도 같은 문장을 씁니다. 링크는 터널링 아티클과 같습니다(2026-12-31).
  const TERM = '피치 터널링은 서로 다른 구종을 비슷한 궤적으로 던지는 것을 말합니다. <a href="article#tunneling">아티클에서 자세히 보기</a>';
  const CUTOFF = '결정 시점은 포심이 홈에 닿기 <a href="https://tangotiger.com/index.php/site/comments/statcast-lab-markov-sequences-4-seamers-on-0-1-counts" target="_blank" rel="noopener">0.167초</a> 전입니다';

  const nameOf = c => TS.arsenal.NAMES[c] || c;
  const pairLabel = key => key.split('-').map(nameOf).join(' vs ');

  /**
   * 궤적 겹침(%)입니다(2026-12-31, evan). DB의 err 는 컴퓨터가 궤적만 보고 두 구종을 틀리게 고를 확률이고, 두 궤적이 똑같으면 50입니다.
   * 2를 곱해 완전히 겹치면 100, 전혀 안 겹치면 0으로 보여 줍니다. 공이 적으면 err 가 50을 조금 넘기도 해 100에서 자릅니다.
   * 선수 통계, 선수 분석, 아티클이 모두 이 함수를 씁니다.
   */
  const overlap = err => Math.min(100, err * 2);

  /** 궤적 겹침 칸 색입니다. 0% 옅은 파랑, 100% 짙은 파랑. 바탕색이 정해져 있어 다크 모드도 같습니다. */
  function shade(v) {
    const t = Math.max(0, Math.min(1, v / 100)), a = [239, 246, 255], b = [29, 78, 216];
    return `background:rgb(${a.map((c, i) => Math.round(c + (b[i] - c) * t)).join(',')});color:${t > .78 ? '#fff' : '#0f172a'}`;
  }

  /** 응답(cols + rows)을 객체 줄로 바꿉니다. */
  function parse(data) {
    const cols = (data && data.cols) || [];
    return ((data && data.rows) || []).map(function (a) {
      const r = {};
      cols.forEach((c, i) => { r[c] = a[i]; });
      r.pair = r.code_a + '-' + r.code_b;
      return r;
    });
  }

  /** 비교 구종마다 리그 평균 궤적 겹침입니다. err 를 평균한 뒤 바꿉니다(60구 이상 모든 줄, 두 타자 손 함께). */
  function league(list) {
    const acc = {}, out = {};
    list.forEach(r => { const a = acc[r.pair] || (acc[r.pair] = [0, 0]); a[0] += r.err; a[1] += 1; });
    Object.keys(acc).forEach(k => { if (acc[k][1] >= LEAGUE_MIN) out[k] = overlap(acc[k][0] / acc[k][1]); });
    return out;
  }

  /** 고르기에 넣을 비교 구종 [키, 이름] 목록입니다. 줄이 많은 순서입니다. */
  function options(list) {
    const n = {};
    list.forEach(r => { n[r.pair] = (n[r.pair] || 0) + 1; });
    return Object.keys(n).filter(k => n[k] >= LEAGUE_MIN).sort((a, b) => n[b] - n[a] || (a < b ? -1 : 1)).map(k => [k, pairLabel(k)]);
  }

  /** 표 줄입니다. pitchRows 는 선수 투구 표 줄(id·name·team). opt: { pr, vs: 'R'|'L', tn } */
  function rows(pitchRows, data, opt) {
    const list = parse(data), lg = league(list), who = {};
    (pitchRows || []).forEach(p => { who[String(p.id)] = p; });
    return list.filter(r => r.side === opt.vs && (!opt.pr || r.pair === opt.pr) && Math.min(r.n_a, r.n_b) >= opt.tn && who[String(r.pitcher_ID)])
      .map(function (r) {
        const p = who[String(r.pitcher_ID)], v = overlap(r.err), l = Object.prototype.hasOwnProperty.call(lg, r.pair) ? lg[r.pair] : null;
        return { id: p.id, name: p.name, team: p.team, a: r.code_a, b: r.code_b, na: r.n_a, nb: r.n_b,
          tn: Math.min(r.n_a, r.n_b), terr: v, tlg: l, tdiff: l === null ? null : v - l,
          tdec: r.gap_dec_cm, thome: r.gap_home_cm, tlate: Math.abs(r.late_ms) };
      });
  }

  const api = { LEAGUE_MIN, FIRST_SEASON, WHAT, LEAD, TERM, CUTOFF, pairLabel, overlap, shade, parse, league, options, rows };
  TS.tunnel = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
