/*
 * 팀 기록실 정식 구단 이름과 시즌 표시(2026-12-21, evan 제안)의 순수 함수입니다. 화면(DOM)에는 손대지 않습니다.
 *
 * - 정식 이름: 머리 제목·시대 줄에 '두산' 대신 '두산 베어스'처럼 씁니다. 옛 이름(OB 베어스)과 없어진 구단
 *   (청보 핀토스)까지 팀 고르개의 이름 23개를 모두 둡니다. 2009년 히어로즈는 기업 이름 없이 '히어로즈'였습니다.
 * - 시즌 표시: 시즌별 성적 표에 정규시즌 1위(순위 1)와 한국시리즈 우승(/teams 의 champions.seasons)을 배지로
 *   답니다. 양대리그 해(league 가 '단일'이 아닌 해)의 1위는 리그 1위입니다. 한국시리즈 없이 우승으로 센 해
 *   (champions.no_series, 1985 삼성)는 '통합우승'입니다.
 */
(function (root) {
  'use strict';

  const FULL_NAMES = {
    // 지금 뛰는 열 구단
    KIA: 'KIA 타이거즈', 삼성: '삼성 라이온즈', LG: 'LG 트윈스', 두산: '두산 베어스', 롯데: '롯데 자이언츠',
    한화: '한화 이글스', SSG: 'SSG 랜더스', 키움: '키움 히어로즈', NC: 'NC 다이노스', KT: 'KT 위즈',
    // 옛 이름
    해태: '해태 타이거즈', MBC: 'MBC 청룡', OB: 'OB 베어스', 빙그레: '빙그레 이글스', SK: 'SK 와이번스',
    넥센: '넥센 히어로즈', 히어로즈: '히어로즈', 우리: '우리 히어로즈',
    // 없어진 구단
    현대: '현대 유니콘스', 태평양: '태평양 돌핀스', 청보: '청보 핀토스', 삼미: '삼미 슈퍼스타즈', 쌍방울: '쌍방울 레이더스',
  };

  /** 정식 이름입니다. 모르는 이름은 그대로 돌려줍니다. */
  function fullName(name) { return FULL_NAMES[name] || name; }

  /** 그 시즌의 표시 목록입니다: 'first'(정규·리그 1위), 'ks'(한국시리즈 우승), 'combined'(시리즈 없는 우승). */
  function marks(s, champions) {
    const out = [];
    if (s && s.rank === 1) out.push('first');
    const ch = champions || {};
    if ((ch.seasons || []).includes(s.season)) out.push((ch.no_series || []).includes(s.season) ? 'combined' : 'ks');
    return out;
  }

  /** 표시 배지 HTML 입니다. 없으면 빈 글자. */
  function marksHtml(s, champions) {
    const split = s.league && s.league !== '단일';
    return marks(s, champions).map(function (m) {
      if (m === 'first') {
        return `<span class="tr-badge tr-b-first" title="${split ? '양대리그 해의 리그 1위입니다.' : '정규시즌 1위입니다.'}">${split ? '리그 1위' : '정규 1위'}</span>`;
      }
      if (m === 'combined') return '<span class="tr-badge tr-b-ks" title="한국시리즈 없이 우승으로 셉니다(전·후기 모두 1위).">통합우승</span>';
      return '<span class="tr-badge tr-b-ks" title="한국시리즈 우승입니다.">한국시리즈 우승</span>';
    }).join('');
  }

  /**
   * 통산 전적·승률 줄 [이름, 값] 두 개입니다. 순위 기록은 2008년부터만 있어, 그 전부터 뛴 팀은 이름에
   * 시작 해를 적고, 기록이 하나도 없는 팀은 0승이 아니라 '기록 없음'으로 둡니다(2026-12-31).
   * rows 는 화면에 보일 시즌 행, first 는 그 팀이 뛰기 시작한 해, pct 는 이미 글자로 바꾼 승률입니다.
   */
  function careerRows(rows, first, career, pct) {
    if (!(rows || []).length) return [['통산 전적', '기록 없음'], ['통산 승률', '기록 없음']];
    const from = Math.min.apply(null, rows.map(function (r) { return Number(r.season); }));
    const tail = Number(first) < from ? ` (${from}년부터)` : '';
    const c = career || {};
    return [
      [`통산 전적${tail}`, `${c.wins || 0}승 ${c.losses || 0}패 ${c.draws || 0}무`],
      [`통산 승률${tail}`, pct],
    ];
  }

  const api = { FULL_NAMES, fullName, marks, marksHtml, careerRows };
  root.TeamRecordNames = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
