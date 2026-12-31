/*
 * 팀 통계의 구단 이름 앞에 붙이는 로고입니다(2026-12-31). HTML 문자열만 만듭니다.
 * 로고가 없는 옛 구단은 같은 너비의 빈칸을 두어 이름의 왼쪽 끝이 맞습니다.
 */
(function (root) {
  'use strict';
  const TS = root.TeamStats = root.TeamStats || {};
  const LOGO = { SSG: 'SK', SK: 'SK', KIA: 'HT', 두산: 'OB', LG: 'LG', 롯데: 'LT', 삼성: 'SS', 한화: 'HH', NC: 'NC', KT: 'KT', 키움: 'WO' };
  const known = t => Object.prototype.hasOwnProperty.call(LOGO, t);

  TS.logo = team => (known(team) ? `<img class="ts-logo" src="../assets/logos/${LOGO[team]}.png" alt="">` : '<span class="ts-logo"></span>');
  if (typeof module === 'object' && module.exports) module.exports = TS.logo;
})(typeof window !== 'undefined' ? window : globalThis);
