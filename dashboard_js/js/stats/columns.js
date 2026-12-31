/*
 * 팀·선수 통계 표의 칸 정의입니다. 이름·형식·설명·계산식·시작 연도·기간별
 * 가능 여부를 한 곳에 둡니다. 화면(DOM)에는 손대지 않습니다.
 *
 *   kind   값 형식(fmt 참고)
 *   range  기간별(경기 기록)에서도 계산되면 true
 *   index  지수 칸(리그 평균 100). 'high' 는 높을수록, 'low' 는 낮을수록 좋음
 *   better 'low' 면 처음 정렬이 오름차순
 */
(function (root) {
  'use strict';
  const TS = root.TeamStats = root.TeamStats || {};

  const PF_NOTE = '구장 보정 = (홈구장 득점 파크팩터 + 1000) ÷ 2000';

  const BAT = {
    g: { label: 'G', kind: 'int', range: true, desc: '팀이 치른 경기 수입니다. 시즌은 공식 순위표, 기간별은 경기 기록에서 셉니다.' },
    pa: { label: 'PA', kind: 'int', range: true, desc: '타석입니다.' },
    ab: { label: 'AB', kind: 'int', range: true, desc: '타수입니다.' },
    h: { label: 'H', kind: 'int', range: true, desc: '안타입니다.' },
    single: { label: '1B', kind: 'int', range: true, desc: '단타입니다.', formula: 'H − 2B − 3B − HR' },
    d2: { label: '2B', kind: 'int', range: true, desc: '2루타입니다.' },
    d3: { label: '3B', kind: 'int', range: true, desc: '3루타입니다.' },
    hr: { label: 'HR', kind: 'int', range: true, desc: '홈런입니다.' },
    r: { label: 'R', kind: 'int', range: true, desc: '득점입니다.' },
    rbi: { label: 'RBI', kind: 'int', range: false, desc: '타점입니다.' },
    bb: { label: 'BB', kind: 'int', range: true, desc: '볼넷입니다. 고의4구를 포함합니다.' },
    ibb: { label: 'IBB', kind: 'int', range: false, desc: '고의4구입니다.' },
    so: { label: 'SO', kind: 'int', range: true, better: 'low', desc: '삼진입니다.' },
    hbp: { label: 'HBP', kind: 'int', range: true, desc: '몸에 맞는 공입니다.' },
    sf: { label: 'SF', kind: 'int', range: true, desc: '희생플라이입니다.' },
    sh: { label: 'SH', kind: 'int', range: true, desc: '희생번트입니다.' },
    gdp: { label: 'GDP', kind: 'int', range: false, better: 'low', desc: '병살타입니다.' },
    tb: { label: 'TB', kind: 'int', range: true, desc: '루타입니다.' },
    xbh: { label: 'XBH', kind: 'int', range: false, desc: '장타(2루타·3루타·홈런)입니다.' },
    multi: { label: '멀티히트', kind: 'int', range: false, desc: '한 경기에 안타 두 개 이상을 친 횟수의 합입니다.' },
    gw: { label: 'GW RBI', kind: 'int', range: false, desc: '결승타점입니다.' },
    go: { label: 'GO', kind: 'int', range: false, desc: '땅볼 아웃입니다.' },
    ao: { label: 'AO', kind: 'int', range: false, desc: '뜬공 아웃입니다.' },
    goao: { label: 'GO/AO', kind: 'f2', range: false, desc: '뜬공 아웃 하나당 땅볼 아웃입니다.', formula: 'GO ÷ AO' },
    avg: { label: 'AVG', kind: 'avg3', range: true, desc: '타율입니다.', formula: 'H ÷ AB' },
    obp: { label: 'OBP', kind: 'avg3', range: true, desc: '출루율입니다.', formula: '(H + BB + HBP) ÷ (AB + BB + HBP + SF)' },
    slg: { label: 'SLG', kind: 'avg3', range: true, desc: '장타율입니다.', formula: 'TB ÷ AB' },
    ops: { label: 'OPS', kind: 'avg3', range: true, desc: '출루율과 장타율의 합입니다.', formula: 'OBP + SLG' },
    iso: { label: 'ISO', kind: 'avg3', range: true, desc: '순수 장타력입니다.', formula: 'SLG − AVG' },
    babip: { label: 'BABIP', kind: 'avg3', range: true, desc: '인플레이 타구의 타율입니다. 삼진·홈런을 뺀 타구만 셉니다.', formula: '(H − HR) ÷ (AB − SO − HR + SF)' },
    kpct: { label: 'K%', kind: 'f1', range: true, better: 'low', desc: '타석 대비 삼진 비율입니다.', formula: 'SO ÷ PA × 100' },
    bbpct: { label: 'BB%', kind: 'f1', range: true, desc: '타석 대비 볼넷 비율입니다.', formula: 'BB ÷ PA × 100' },
    bbk: { label: 'BB/K', kind: 'f2', range: true, desc: '삼진 하나당 볼넷입니다.', formula: 'BB ÷ SO' },
    woba: { label: 'wOBA', kind: 'avg3', range: true, since: 2008, desc: '타격 결과마다 득점 가치를 달리 매긴 출루율입니다. 가중치는 KBO 경기 기록으로 시즌마다 구합니다.', formula: '(wBB·BB + wHBP·HBP + w1B·1B + w2B·2B + w3B·3B + wHR·HR) ÷ (AB + BB + SF + HBP)' },
    wraa: { label: 'wRAA', kind: 'f1', range: true, since: 2008, desc: '리그 평균 타선보다 더 만든 득점입니다. 0이 평균입니다.', formula: '(wOBA − 리그 wOBA) ÷ wOBA 척도 × PA' },
    wrc: { label: 'wRC', kind: 'int', range: true, since: 2008, desc: 'wOBA로 잰 팀 득점 생산량입니다.', formula: '(wRAA ÷ PA + 리그 득점/PA) × PA' },
    wrcp: { label: 'wRC+', kind: 'idx', range: true, since: 2008, index: 'high', desc: '타석당 득점 생산을 리그 평균 100에 맞춘 값입니다. 110이면 평균보다 10% 더 만듭니다. 홈구장 영향을 반만 덜어 냅니다(선수 wRC+와 같은 방식).', formula: '(wRAA ÷ PA) ÷ 리그 득점/PA × 100 + (2 − 구장 보정) × 100. ' + PF_NOTE },
    opsp: { label: 'OPS+', kind: 'idx', range: true, index: 'high', desc: 'OPS를 리그 평균 100에 맞춘 값입니다. 2008년부터 홈구장 영향을 반만 덜어 냅니다. 그 전은 파크팩터가 없어 보정하지 않습니다.', formula: '100 × (OBP ÷ 리그 OBP + SLG ÷ 리그 SLG − 1) ÷ 구장 보정. ' + PF_NOTE },
  };

  const PIT = {
    w: { label: 'W', kind: 'int', range: false, desc: '승리입니다.' },
    l: { label: 'L', kind: 'int', range: false, better: 'low', desc: '패배입니다.' },
    sv: { label: 'SV', kind: 'int', range: false, desc: '세이브입니다.' },
    hld: { label: 'HLD', kind: 'int', range: false, desc: '홀드입니다.' },
    bs: { label: 'BS', kind: 'int', range: false, better: 'low', desc: '블론 세이브입니다.' },
    svo: { label: 'SVO', kind: 'int', range: false, desc: '세이브 기회입니다.' },
    g: { label: 'G', kind: 'int', range: true, desc: '팀이 치른 경기 수입니다. 시즌은 공식 순위표, 기간별은 경기 기록에서 셉니다.' },
    gs: { label: 'GS', kind: 'int', range: false, desc: '선발 등판 수입니다.' },
    gf: { label: 'GF', kind: 'int', range: false, desc: '경기를 마무리한 횟수입니다.' },
    cg: { label: 'CG', kind: 'int', range: false, desc: '완투입니다.' },
    sho: { label: 'SHO', kind: 'int', range: false, desc: '완봉입니다.' },
    qs: { label: 'QS', kind: 'int', range: false, desc: '선발이 6이닝 이상 던지고 자책점 3점 이하로 막은 경기입니다.' },
    outs: { label: 'IP', kind: 'ip', range: true, desc: '던진 이닝입니다.' },
    tbf: { label: 'TBF', kind: 'int', range: false, desc: '상대한 타자 수입니다.' },
    np: { label: 'NP', kind: 'int', range: false, desc: '던진 공의 수입니다.' },
    h: { label: 'H', kind: 'int', range: true, better: 'low', desc: '내준 안타입니다.' },
    d2: { label: '2B', kind: 'int', range: false, better: 'low', desc: '내준 2루타입니다.' },
    d3: { label: '3B', kind: 'int', range: false, better: 'low', desc: '내준 3루타입니다.' },
    hr: { label: 'HR', kind: 'int', range: true, better: 'low', desc: '내준 홈런입니다.' },
    r: { label: 'R', kind: 'int', range: true, better: 'low', desc: '실점입니다.' },
    er: { label: 'ER', kind: 'int', range: false, better: 'low', desc: '자책점입니다.' },
    bb: { label: 'BB', kind: 'int', range: true, better: 'low', desc: '내준 볼넷입니다. 고의4구를 포함합니다.' },
    ibb: { label: 'IBB', kind: 'int', range: false, desc: '고의4구입니다.' },
    hbp: { label: 'HBP', kind: 'int', range: false, better: 'low', desc: '몸에 맞는 공입니다.' },
    so: { label: 'SO', kind: 'int', range: true, desc: '탈삼진입니다.' },
    wp: { label: 'WP', kind: 'int', range: false, better: 'low', desc: '폭투입니다.' },
    bk: { label: 'BK', kind: 'int', range: false, better: 'low', desc: '보크입니다.' },
    gidp: { label: 'GIDP', kind: 'int', range: false, desc: '유도한 병살입니다.' },
    go: { label: 'GO', kind: 'int', range: false, desc: '유도한 땅볼 아웃입니다.' },
    ao: { label: 'AO', kind: 'int', range: false, desc: '유도한 뜬공 아웃입니다.' },
    goao: { label: 'GO/AO', kind: 'f2', range: false, desc: '뜬공 아웃 하나당 땅볼 아웃입니다.', formula: 'GO ÷ AO' },
    era: { label: 'ERA', kind: 'f2', range: false, better: 'low', desc: '9이닝당 자책점입니다.', formula: 'ER × 9 ÷ IP' },
    ra9: { label: 'RA/9', kind: 'f2', range: true, better: 'low', desc: '9이닝당 실점입니다. 기간별은 자책점이 없어 ERA 대신 씁니다.', formula: 'R × 9 ÷ IP' },
    whip: { label: 'WHIP', kind: 'f2', range: true, better: 'low', desc: '이닝당 내준 안타와 볼넷입니다.', formula: '(H + BB) ÷ IP' },
    k9: { label: 'K/9', kind: 'f2', range: true, desc: '9이닝당 탈삼진입니다.', formula: 'SO × 9 ÷ IP' },
    bb9: { label: 'BB/9', kind: 'f2', range: true, better: 'low', desc: '9이닝당 볼넷입니다.', formula: 'BB × 9 ÷ IP' },
    h9: { label: 'H/9', kind: 'f2', range: true, better: 'low', desc: '9이닝당 피안타입니다.', formula: 'H × 9 ÷ IP' },
    hr9: { label: 'HR/9', kind: 'f2', range: true, better: 'low', desc: '9이닝당 피홈런입니다.', formula: 'HR × 9 ÷ IP' },
    kbb: { label: 'K/BB', kind: 'f2', range: true, desc: '볼넷 하나당 탈삼진입니다.', formula: 'SO ÷ BB' },
    kpct: { label: 'K%', kind: 'f1', range: false, desc: '상대 타자 대비 탈삼진 비율입니다.', formula: 'SO ÷ TBF × 100' },
    bbpct: { label: 'BB%', kind: 'f1', range: false, better: 'low', desc: '상대 타자 대비 볼넷 비율입니다.', formula: 'BB ÷ TBF × 100' },
    kbbpct: { label: 'K−BB%', kind: 'f1', range: false, desc: '탈삼진 비율에서 볼넷 비율을 뺀 값입니다.', formula: 'K% − BB%' },
    oavg: { label: 'AVG', kind: 'avg3', range: true, better: 'low', desc: '피안타율입니다.', formula: 'H ÷ (TBF − BB − HBP − SH − SF)' },
    babip: { label: 'BABIP', kind: 'avg3', range: false, better: 'low', desc: '인플레이 타구의 피안타율입니다.', formula: '(H − HR) ÷ (TBF − BB − HBP − SH − SO − HR)' },
    lobpct: { label: 'LOB%', kind: 'f1', range: false, desc: '잔루 처리율입니다. 내보낸 주자를 실점 없이 남긴 비율입니다.', formula: '(H + BB + HBP − R) ÷ (H + BB + HBP − 1.4 × HR) × 100' },
    pip: { label: 'P/IP', kind: 'f1', range: false, better: 'low', desc: '1이닝당 투구 수입니다.', formula: 'NP ÷ IP' },
    fip: { label: 'FIP', kind: 'f2', range: false, better: 'low', desc: '수비와 상관없는 홈런·볼넷·몸에 맞는 공·삼진만으로 매긴 평균자책점입니다. 리그 평균이 리그 ERA와 같도록 상수를 맞춥니다.', formula: '(13·HR + 3·(BB − IBB + HBP) − 2·SO) ÷ IP + 상수. 상수 = 리그 ERA − (13·리그 HR + 3·(리그 BB − 리그 IBB + 리그 HBP) − 2·리그 SO) ÷ 리그 IP' },
    ef: { label: 'E−F', kind: 'f2', range: false, desc: 'ERA에서 FIP를 뺀 값입니다. 양수면 수비나 운 때문에 실점이 더 났을 수 있습니다.', formula: 'ERA − FIP' },
    erap: { label: 'ERA-', kind: 'idx', range: false, index: 'low', better: 'low', desc: 'ERA를 리그 평균 100에 맞춘 값입니다. 낮을수록 좋습니다. 90이면 평균보다 10% 덜 내줍니다. 2008년부터 홈구장 영향을 반만 덜어 냅니다.', formula: '100 × ERA × (2 − 구장 보정) ÷ 리그 ERA. ' + PF_NOTE },
    fipp: { label: 'FIP-', kind: 'idx', range: false, index: 'low', better: 'low', desc: 'FIP를 리그 평균 100에 맞춘 값입니다. 낮을수록 좋습니다. 2008년부터 홈구장 영향을 반만 덜어 냅니다.', formula: '100 × FIP × (2 − 구장 보정) ÷ 리그 FIP. ' + PF_NOTE },
  };

  const REC = {
    g: { label: 'G', kind: 'int', range: true, desc: '치른 경기 수입니다.' },
    w: { label: 'W', kind: 'int', range: true, desc: '승리입니다.' },
    l: { label: 'L', kind: 'int', range: true, better: 'low', desc: '패배입니다.' },
    d: { label: 'D', kind: 'int', range: true, desc: '무승부입니다.' },
    pct: { label: '승률', kind: 'avg3', range: true, desc: '승률입니다. 시즌은 KBO 공식 승률입니다. 공식 승률은 시대마다 무승부를 다르게 셉니다(일부 옛 시즌은 0.5승, 2009·2010년은 패, 2011년부터는 뺍니다). 기간별은 무승부를 뺍니다.', formula: '기간별: W ÷ (W + L)' },
    gb: { label: '승차', kind: 'gb', range: true, better: 'low', desc: '1위와의 승차입니다. 시즌은 공식 순위표 값이고, 1999·2000년은 리그 안에서 잰 값입니다.', formula: '((1위 W − W) + (L − 1위 L)) ÷ 2' },
    r: { label: 'R', kind: 'int', range: true, desc: '팀 득점입니다. 2008년부터는 경기 점수 합이고, 그 전은 공식 타자 기록 합입니다.' },
    ra: { label: 'RA', kind: 'int', range: true, better: 'low', desc: '팀 실점입니다. 2008년부터는 경기 점수 합이고, 그 전은 공식 투수 기록 합입니다.' },
    diff: { label: '득실차', kind: 'signed0', range: true, desc: '득점에서 실점을 뺀 값입니다.', formula: 'R − RA' },
    pyth: { label: '피타고리안', kind: 'avg3', range: true, desc: '득점과 실점만으로 계산한 기대 승률입니다.', formula: 'R^1.83 ÷ (R^1.83 + RA^1.83)' },
    expw: { label: '기대 승', kind: 'f1', range: true, desc: '피타고리안 승률로 본 기대 승수입니다.', formula: '피타고리안 × (W + L)' },
    luck: { label: '승수 차', kind: 'signed1', range: true, desc: '실제 승수에서 기대 승수를 뺀 값입니다. 양수면 득실에 비해 많이 이겼습니다.', formula: 'W − 기대 승' },
    home: { label: '홈', kind: 'wl', range: true, since: 2008, desc: '홈 경기 승-패(-무)입니다.' },
    away: { label: '원정', kind: 'wl', range: true, since: 2008, desc: '원정 경기 승-패(-무)입니다.' },
    onerun: { label: '1점차', kind: 'wl', range: true, since: 2008, desc: '1점 차로 끝난 경기의 승-패입니다.' },
  };

  const GROUPS = {
    bat: {
      dash: ['g', 'pa', 'hr', 'r', 'rbi', 'bbpct', 'kpct', 'iso', 'babip', 'avg', 'obp', 'slg', 'woba', 'wrcp'],
      std: ['g', 'pa', 'ab', 'h', 'single', 'd2', 'd3', 'hr', 'r', 'rbi', 'bb', 'ibb', 'so', 'hbp', 'sf', 'sh', 'gdp', 'avg'],
      adv: ['pa', 'bbpct', 'kpct', 'bbk', 'avg', 'obp', 'slg', 'ops', 'iso', 'babip', 'woba', 'wraa', 'wrc', 'wrcp', 'opsp'],
    },
    pit: {
      dash: ['w', 'l', 'sv', 'g', 'gs', 'outs', 'k9', 'bb9', 'hr9', 'babip', 'lobpct', 'era', 'fip'],
      std: ['w', 'l', 'era', 'g', 'gs', 'cg', 'sho', 'sv', 'hld', 'outs', 'tbf', 'h', 'r', 'er', 'hr', 'bb', 'ibb', 'hbp', 'wp', 'bk', 'so'],
      adv: ['k9', 'bb9', 'kbb', 'hr9', 'kpct', 'bbpct', 'kbbpct', 'oavg', 'whip', 'babip', 'lobpct', 'erap', 'fipp', 'fip', 'ef'],
    },
  };
  const REC_KEYS = Object.keys(REC);
  const ORDER = { bat: Object.keys(BAT), pit: Object.keys(PIT) };
  const TABLES = { bat: BAT, pit: PIT, rec: REC };

  // ===== 선수 통계 칸 =====
  // 수비 제외 WAR 입니다(2026-12-24, GET /stats/war). 팀 통계에는 두지 않습니다.
  const WAR_DESC = '수비 기여를 뺀 WAR입니다. 언제든 구할 수 있는 대체 선수보다 팀에 몇 승을 더 보탰는지 보여 줍니다. ';
  // 팀 칸을 그대로 쓰고, 뜻이 다른 칸만 설명을 바꿉니다. 팀 표는 위 BAT·PIT 를 그대로 씁니다.
  const PBAT = Object.assign({}, BAT, {
    g: Object.assign({}, BAT.g, { desc: '선수가 출장한 경기 수입니다.' }),
    multi: Object.assign({}, BAT.multi, { desc: '한 경기에 안타 두 개 이상을 친 경기 수입니다.' }),
    gw: Object.assign({}, BAT.gw, { label: '결승타', desc: '이긴 경기에서 결승점을 낸 타점의 수입니다.' }),
    wraa: Object.assign({}, BAT.wraa, { desc: '리그 평균 타자보다 더 만든 득점입니다. 0이 평균입니다.' }),
    wrc: Object.assign({}, BAT.wrc, { desc: 'wOBA로 잰 득점 생산량입니다.' }),
    wrcp: Object.assign({}, BAT.wrcp, { desc: '타석당 득점 생산을 리그 평균 100에 맞춘 값입니다. 110이면 평균보다 10% 더 만듭니다. 소속팀 홈구장 영향을 반만 덜어 냅니다.' }),
    risp: { label: '득점권', kind: 'avg3', range: false, desc: '주자가 2루나 3루에 있을 때의 타율입니다. 네이버 문자중계로 셉니다. 중계가 끊긴 경기가 있는 시즌은 비워 둡니다.' },
    ph: { label: '대타', kind: 'avg3', range: false, desc: '대타로 나왔을 때의 타율입니다. 네이버 문자중계로 셉니다. 중계가 끊긴 경기가 있는 시즌은 비워 둡니다.' },
    xr: { label: 'XR', kind: 'f1', range: false, desc: '추정 득점입니다. 안타·볼넷·도루 같은 결과마다 득점 가치를 매겨 더합니다. 도루·도루자는 네이버 기록으로 계산합니다.' },
    gpa: { label: 'GPA', kind: 'avg3', range: false, desc: '출루율에 장타율보다 큰 무게를 둔 타격 지표입니다.', formula: '(1.8 × OBP + SLG) ÷ 4' },
    ppa: { label: 'P/PA', kind: 'f2', range: false, desc: '타석당 상대한 투구 수입니다. 네이버 문자중계로 셉니다. 중계가 끊긴 경기가 있는 시즌은 비워 둡니다.' },
    wbat: { label: '타격', kind: 'signed1', range: false, since: 2008, desc: '리그 평균 타자보다 타격으로 더 만든 점수입니다. 타석에 선 구장에 맞춰 보정합니다. 고의4구를 빼고 계산하므로, 고의4구를 볼넷으로 치는 wRAA와 조금 다릅니다.' },
    wrun: { label: '주루', kind: 'signed1', range: false, since: 2008, desc: '도루와 병살로 리그 평균보다 더 만든 점수입니다. 안타 때 한 베이스 더 간 것은 넣지 않습니다.' },
    wpos: { label: '포지션', kind: 'signed1', range: false, since: 2008, desc: '수비 포지션의 어려움을 점수로 매긴 값입니다. 포수·유격수는 더하고 1루수·지명타자는 뺍니다. 얼마나 잘 막았는지는 보지 않습니다.', formula: '포지션마다 (수비 이닝 ÷ 9 ÷ 162 × 포지션 값)의 합. 포수 +12.5, 유격수 +7.5, 2루수·3루수·중견수 +2.5, 좌익수·우익수 −7.5, 1루수 −12.5, 지명타자 −17.5' },
    wrep: { label: '조정+대체', kind: 'signed1', range: false, since: 2008, desc: '평균 선수와 대체 선수의 차이를 타석 수만큼 준 점수입니다. 앞 세 칸의 리그 합을 0으로 맞추는 조정을 더했습니다.' },
    war: { label: 'WAR', kind: 'f1', range: false, since: 2008, desc: WAR_DESC.trim(), formula: '(타격 + 주루 + 포지션 + 조정+대체) ÷ 승당 득점(10점 안팎)' },
  });
  const PPIT = Object.assign({}, PIT, {
    g: Object.assign({}, PIT.g, { desc: '등판한 경기 수입니다.' }),
    war: { label: 'WAR', kind: 'f1', range: false, since: 2008, desc: WAR_DESC + '투수가 내준 홈런·볼넷·몸에 맞는 공과 잡은 삼진으로 계산하고 구장을 보정합니다. 구원 등판은 중요한 순간일수록 더 쳐줍니다.', formula: '((리그 9이닝당 실점 − FIP 실점) ÷ 승당 득점 + 대체 몫) × IP ÷ 9. 대체 몫은 선발 0.12, 구원 0.03' },
  });

  // ===== 투구 탭 '위치' 묶음 칸(GoodLOC%, 2026-12-24) =====
  // Foolish Baseball(Bailey)의 배점을 그대로 씁니다. 구종별 칸은 원작에 없는 보강입니다.
  const LOC_MIN = 50;
  const LV_MIN = 200;   // 위치 가치의 최소 공 수입니다(200구씩 나눠 잰 일치가 0.52, 50구는 0.24).
  const LOC_FORMULA = '(좋은 위치 공 + 2 × 아주 좋은 위치 공) ÷ 공 수 × 100';
  const LOC_NOTE = '\n아주 좋은 위치를 두 번 세므로 100을 넘을 수 있습니다. ' + LOC_MIN + '구 미만이면 비웁니다.';
  const loc = (label, desc) => ({ label: label, kind: 'f1', range: false, desc: desc + LOC_NOTE, formula: LOC_FORMULA });
  const LOC = {
    gln: { label: '투구 수', kind: 'int', range: false, desc: '구종과 위치가 있는 공 수입니다(정규시즌).' },
    gl: loc('GoodLOC%', '좋은 위치에 던진 비율입니다. 카운트와 구종(빠른 공·변화구)에 따라 정한 좋은 위치는 1점, 아주 좋은 위치는 2점으로 셉니다. 배점은 Foolish Baseball이 직관으로 정했습니다.'),
    glfb: loc('빠른 공', '포심·싱커·커터의 GoodLOC%입니다.'),
    glbb: loc('변화구', '빠른 공이 아닌 모든 공의 GoodLOC%입니다.'),
    glah: loc('유리한 카운트', '투수에게 유리한 카운트(0-1·0-2·1-2)의 GoodLOC%입니다.'),
    glev: loc('같은 카운트', '볼과 스트라이크 수가 같은 카운트(0-0·1-1·2-2)의 GoodLOC%입니다.'),
    glbh: loc('불리한 카운트', '볼이 더 많은 카운트의 GoodLOC%입니다. 3-2도 여기에 듭니다.'),
    glsl: loc('슬라이더', '슬라이더·스위퍼의 GoodLOC%입니다. 배점은 다른 변화구와 같습니다.'),
    glcu: loc('커브', '커브의 GoodLOC%입니다. 배점은 다른 변화구와 같습니다.'),
    glch: loc('체인지업', '체인지업의 GoodLOC%입니다. 배점은 다른 변화구와 같습니다.'),
    glfs: loc('스플리터', '스플리터의 GoodLOC%입니다. 배점은 다른 변화구와 같습니다.'),
    // GoodLOC% 의 세부 칸 사이에 끼면 '빠른 공'·'변화구'가 위치 가치의 세부 값으로 읽혀 맨 끝에 둡니다(evan 2026-12-25).
    lv: { label: '위치 가치', kind: 'f2', range: false, desc: '공을 던진 자리가 실점을 얼마나 막는지 공 100개당 득점으로 나타냅니다. 0이 리그 평균이고 높을수록 좋습니다. '
      + '같은 구종과 카운트끼리 견줍니다. 포수가 요구한 자리와 구위는 반영하지 않습니다.\n' + LV_MIN + '구 미만이면 비웁니다.',
    formula: '(공마다 그 자리의 평균 득점 가치 − 같은 구종·카운트의 리그 평균)의 합 ÷ 공 수 × 100' },
  };

  const PGROUPS = {
    bat: {
      dash: GROUPS.bat.dash.concat('war'),
      std: GROUPS.bat.std.slice(),
      adv: GROUPS.bat.adv.slice(),
      sit: ['pa', 'risp', 'ph', 'gw', 'multi', 'xr', 'gpa'],
      val: ['pa', 'wbat', 'wrun', 'wpos', 'wrep', 'war'],
    },
    pit: {
      dash: GROUPS.pit.dash.concat('war'),
      std: GROUPS.pit.std.slice(),
      adv: GROUPS.pit.adv.slice(),
      loc: Object.keys(LOC),
    },
  };
  const PORDER = { bat: Object.keys(PBAT), pit: Object.keys(PPIT) };
  const PTABLES = { bat: PBAT, pit: PPIT };

  // ===== 투구 탭 '구종' 묶음 칸(Savant 모양, 2026-12-19) =====
  // 두 보기입니다. 구종별 성적(한 줄 = 투수 × 구종, Pitch Arsenal Stats)과 구종 구성(한 줄 = 투수,
  // Pitch Arsenals). 줄은 js/stats/arsenal.js 가 만듭니다. 칸이 많아 '사용자 지정' 목록(PORDER)에는
  // 넣지 않습니다. 추적 칸은 그 구종 추적된 공이 50구 이상일 때만 값이 있습니다. 정규시즌만 셉니다.
  // Savant 의 Statcast 타구 칸(xBA·xSLG·xwOBA·Hard Hit%)과 회전수는 데이터에 없어 두지 않습니다.
  const PITCH_MIN = 50;
  const MIN_NOTE = '\n그 구종 추적된 공이 ' + PITCH_MIN + '구 미만이면 비웁니다(2016은 추적이 절반쯤).';
  // 릴리스(홈에서 50ft 지점 공 위치)는 실제 릴리스와 달라 칸으로 두지 않습니다(evan 26-12-20).
  const VAA_DESC = '수직 진입각입니다. 공이 홈플레이트 앞면을 지날 때 위아래로 들어오는 각도이고 늘 -입니다. 0에 가까울수록 flat합니다. 포심은 flat할수록, 싱커는 로우존에서 steep할수록 헛스윙이 많았습니다(KBO 2023~2024 분석).';
  const VAA_FORMULA = 'vy_f = -√(vy0² - 2·ay·(y0 - 17/12)), t = (vy_f - vy0) ÷ ay, vz_f = vz0 + az·t, VAA = -atan(vz_f ÷ vy_f)';
  const PER_PA = '\n그 구종 공으로 끝난 타석으로 셉니다(Savant와 같음).';

  // 구종별 성적 칸입니다(Savant Pitch Arsenal Stats 순서).
  const PITCH_STATS = {
    rv100: { label: 'RV/100', kind: 'f1', range: false, desc: '공 100개당 구종 가치입니다. 실점을 막으면 +입니다. 볼카운트·주자·아웃별 기대 득점이 그 공으로 얼마나 바뀌었는지로 셉니다(폭투·포일·보크 제외).', formula: 'Run Value ÷ 가치를 잰 공 × 100' },
    rv: { label: 'Run Value', kind: 'int', range: false, desc: '이 구종으로 던진 공의 구종 가치 합(점)입니다. 실점을 막으면 +입니다. 선수 분석 구종별 Run Value와 같은 값입니다.' },
    n: { label: '투구 수', kind: 'int', range: false, desc: '이 구종으로 던진 공 수입니다(정규시즌).' },
    pct: { label: '%', kind: 'f1', range: false, desc: '그 투수가 그 시즌 던진 공 가운데 이 구종의 비율입니다.', formula: '구종 공 수 ÷ 구종이 있는 모든 공 × 100' },
    pa: { label: 'PA', kind: 'int', range: false, desc: '이 구종 공으로 끝난 타석 수입니다.' },
    ba: { label: 'BA', kind: 'avg3', range: false, better: 'low', desc: '피안타율입니다.' + PER_PA, formula: 'H ÷ AB' },
    slg: { label: 'SLG', kind: 'avg3', range: false, better: 'low', desc: '피장타율입니다.' + PER_PA, formula: '(1B + 2×2B + 3×3B + 4×HR) ÷ AB' },
    woba: { label: 'wOBA', kind: 'avg3', range: false, better: 'low', desc: '가중 출루율입니다. 시즌 가중치는 선수 통계와 같습니다.' + PER_PA, formula: '(wBB·BB + wHBP·HBP + w1B·1B + w2B·2B + w3B·3B + wHR·HR) ÷ (AB + BB + SF + HBP)' },
    whiff: { label: 'Whiff%', kind: 'f1', range: false, desc: '스윙 가운데 헛스윙 비율입니다. 공마다 셉니다. 번트 시도도 스윙입니다.', formula: '헛스윙 ÷ 스윙 × 100' },
    kpct: { label: 'K%', kind: 'f1', range: false, desc: '이 구종 공으로 끝난 타석 가운데 삼진 비율입니다(낫아웃 포함).', formula: '삼진 ÷ 타석 × 100' },
    putaway: { label: 'PutAway%', kind: 'f1', range: false, desc: '2스트라이크에서 던진 이 구종 공 가운데 삼진으로 끝난 비율입니다.', formula: '2스트라이크 삼진 ÷ 2스트라이크 공 × 100' },
    kmh: { label: 'km/h', kind: 'f1', range: false, desc: '평균 구속입니다.' + MIN_NOTE },
    ivb: { label: '수직', kind: 'f1', range: false, desc: '중력을 뺀 위아래 움직임 평균(cm, Induced)입니다. +는 솟는 쪽입니다.' + MIN_NOTE },
    hb: { label: '수평', kind: 'f1', range: false, desc: '중력을 뺀 좌우 움직임 평균(cm)입니다. 포수 시점, +는 1루 쪽입니다.' + MIN_NOTE },
    vaa: { label: 'VAA', kind: 'f2', range: false, desc: VAA_DESC + '\n포심 패스트볼·싱커만 보입니다.' + MIN_NOTE, formula: VAA_FORMULA },
  };
  // 구종별 성적의 묶음 머리글입니다(Savant 의 Usage·Standard·Statcast 자리). [이름, 칸 수]
  const PITCH_STATS_GROUPS = [['가치', 2], ['사용', 2], ['결과', 7], ['추적', 4]];

  // 구종 구성 칸입니다. 투구 수 다음에 구종마다 한 칸(소문자 코드, 값 고르기에 따라 뜻이 바뀜).
  const ARSENAL_CODES = ['ff', 'si', 'fc', 'sl', 'st', 'cu', 'ch', 'fs', 'kn', 'sv'];
  const ARSENAL_NAMES = { ff: '포심', si: '싱커', fc: '커터', sl: '슬라이더', st: '스위퍼', cu: '커브',
    ch: '체인지업', fs: '스플리터', kn: '너클볼', sv: '슬러브' };
  const ARSENAL_VAL_DESC = {
    pct: ['f1', '그 투수가 던진 공 가운데 이 구종의 비율(%)입니다. 1구라도 던졌으면 보입니다.'],
    kmh: ['f1', '이 구종의 평균 구속(km/h)입니다.' + MIN_NOTE],
    ivb: ['f1', '이 구종의 중력을 뺀 위아래 움직임 평균(cm)입니다. +는 솟는 쪽입니다.' + MIN_NOTE],
    hb: ['f1', '이 구종의 중력을 뺀 좌우 움직임 평균(cm)입니다. 포수 시점, +는 1루 쪽입니다. 칠하기는 같은 손 투수끼리 견줍니다.' + MIN_NOTE],
    vaa: ['f2', '이 구종의 ' + VAA_DESC + MIN_NOTE],
  };
  const HEAT_NOTE = '\n칸 색: 그 구종 리그 투수들의 평균보다 높으면 빨강, 낮으면 파랑입니다(표준편차 2배에서 가장 짙음).';

  /** 구종 구성 칸 정의입니다. val 은 값 고르기(pct·kmh·ivb·hb·vaa). */
  function arsenalDefs(val) {
    const v = ARSENAL_VAL_DESC[val] || ARSENAL_VAL_DESC.pct;
    const out = { n: { label: '투구 수', kind: 'int', range: false, desc: '그 시즌 던진 공 수(구종이 있는 공)입니다.' } };
    ARSENAL_CODES.forEach(function (k) {
      out[k] = { label: ARSENAL_NAMES[k], kind: v[0], range: false, desc: ARSENAL_NAMES[k] + ': ' + v[1] + HEAT_NOTE,
        formula: val === 'vaa' ? VAA_FORMULA : undefined };
    });
    return out;
  }

  // '구종 구분' 보기 칸입니다(2026-12-30, js/stats/tunnel.js 의 줄). 결정 시점은 포심이 홈에 닿기 0.167초 전입니다.
  const NEED = '\n결정 시점: 포심이 홈에 닿기 0.167초 전입니다.';
  const TUNNEL = {
    tn: { label: '투구 수', kind: 'int', range: false, desc: '고른 타자 손을 상대로 던진 두 구종의 투구 수입니다. 정렬은 적은 쪽을 기준으로 합니다.', html: r => `${r.na}구 vs ${r.nb}구` },
    terr: { label: '궤적 겹침', kind: 'f1', range: false, desc: '타자 눈에서 볼 때 결정 시점까지 두 구종의 궤적이 겹치는 정도(%)입니다. 100%에 가까울수록 구분하기 어렵고, 0%에 가까울수록 쉽습니다. 겹쳐 보여도 홈 간격이 작으면 비슷한 공일 뿐입니다. 투구 스타일을 보는 값이라 높다고 해서 성적이 좋은 것은 아닙니다.' + NEED, formula: '컴퓨터가 궤적만 보고 두 구종을 틀리게 고를 확률 × 2', html: r => `<span class="ts-err" style="${TS.tunnel.shade(r.terr)}">${fmt(r.terr, 'f1')}%</span>` },
    tlg: { label: '리그 평균', kind: 'f1', range: false, desc: '같은 비교 구종의 그 시즌 리그 평균 궤적 겹침입니다. 두 구종을 60구 이상 던진 기록이 15개 이상일 때만 냅니다. 한 투수도 우타·좌타 상대를 따로 셉니다.', html: r => (r.tlg === null ? '-' : fmt(r.tlg, 'f1') + '%') },
    tdiff: { label: '리그 대비', kind: 'f1', range: false, desc: '궤적 겹침에서 같은 비교의 리그 평균을 뺀 값(%p)입니다.', formula: '궤적 겹침 - 리그 평균', html: r => (r.tdiff === null ? '-' : fmt(r.tdiff, 'signed1') + '%p') },
    tdec: { label: '결정 시점 간격', kind: 'f1', range: false, desc: '결정 시점에 두 구종의 평균 위치가 떨어진 거리(cm)입니다.' + NEED, html: r => fmt(r.tdec, 'f1') + 'cm' },
    thome: { label: '홈 간격', kind: 'f1', range: false, desc: '홈플레이트 앞면에서 두 구종의 평균 위치가 떨어진 거리(cm)입니다.', html: r => fmt(r.thome, 'f1') + 'cm' },
    tlate: { label: '도착 시간 차', kind: 'f1', range: false, desc: '두 구종이 홈에 닿는 데 걸리는 평균 시간의 차이(초)입니다.', html: r => (r.tlate / 1000).toFixed(3) + '초' },
  };

  // pdef 가 찾는 구종 칸입니다. 구종 구성 칸은 고른 값에 따라 바뀌어 setArsenalVal 로 정합니다.
  let PITCH = Object.assign({}, PITCH_STATS, TUNNEL, arsenalDefs('pct'));
  function setArsenalVal(val) { PITCH = Object.assign({}, PITCH_STATS, TUNNEL, arsenalDefs(val)); }

  /** '구종' 묶음에서 보일 칸입니다. view: 'stats'(구종별 성적) | 'arsenal'(구종 구성) | 'tunnel'(구종 구분). */
  function pitchKeys(view) {
    if (view === 'tunnel') return Object.keys(TUNNEL);
    if (view === 'arsenal') return ['n'].concat(ARSENAL_CODES);
    return Object.keys(PITCH_STATS);
  }

  /** 선수 칸 정의를 key 를 붙여 돌려줍니다. 없으면 null. 투구 탭은 구종 칸도 찾습니다. */
  function pdef(tab, key) {
    const t = PTABLES[tab];
    let d = t && Object.prototype.hasOwnProperty.call(t, key) ? t[key] : null;
    if (!d && tab === 'pit' && Object.prototype.hasOwnProperty.call(PITCH, key)) d = PITCH[key];
    if (!d && tab === 'pit' && Object.prototype.hasOwnProperty.call(LOC, key)) d = LOC[key];
    return d ? Object.assign({ key: key }, d) : null;
  }

  /** 칸 정의를 key 를 붙여 돌려줍니다. 없으면 null. */
  function def(tab, key) {
    const t = TABLES[tab];
    const d = t && Object.prototype.hasOwnProperty.call(t, key) ? t[key] : null;
    return d ? Object.assign({ key: key }, d) : null;
  }

  /** 값을 화면 글자로 바꿉니다. 없거나 숫자가 아니면 '-'. */
  function fmt(v, kind) {
    if (v === null || v === undefined) return '-';
    if (kind === 'wl') {
      if (typeof v !== 'object') return '-';
      return v.d ? `${v.w}-${v.l}-${v.d}` : `${v.w}-${v.l}`;
    }
    const n = Number(v);
    if (!Number.isFinite(n)) return '-';
    // 반올림하면 0 이 되는 음수는 '-0.0' 대신 '0.0' 으로 보입니다.
    const noNegZero = s => (/^-[0.]+$/.test(s) ? s.slice(1) : s);
    switch (kind) {
      case 'avg3': return noNegZero(n.toFixed(3).replace(/^(-?)0\./, '$1.'));
      // 부호 있는 셋째 자리(+.032, 롤링 묶음 차이 칸, 2026-12-20). 0 은 부호 없이 .000.
      case 'signed3': {
        const t = noNegZero(n.toFixed(3).replace(/^(-?)0\./, '$1.'));
        return n > 0 && t !== '.000' ? '+' + t : t;
      }
      case 'f1': return noNegZero(n.toFixed(1));
      case 'f2': return noNegZero(n.toFixed(2));
      case 'idx': return String(Math.round(n));
      case 'ip': {
        const o = Math.round(n), w = Math.floor(o / 3), r = o % 3;
        return r ? `${w} ${r}/3` : String(w);
      }
      case 'signed0': {
        const s = Math.round(n);
        return s > 0 ? '+' + s : String(s === 0 ? 0 : s);
      }
      case 'signed1': {
        const s = n.toFixed(1);
        if (s === '-0.0' || s === '0.0') return '0.0';
        return n > 0 ? '+' + s : s;
      }
      case 'gb':
        if (n === 0) return '-';
        return Number.isInteger(n) ? String(n) : n.toFixed(1);
      case 'int':
      default:
        return String(Math.round(n));
    }
  }

  const api = { BAT, PIT, REC, ORDER, GROUPS, REC_KEYS, def, fmt, PBAT, PPIT, PGROUPS, PORDER, pdef,
    PITCH_STATS, PITCH_STATS_GROUPS, ARSENAL_CODES, PITCH_MIN, LOC_MIN, LV_MIN, pitchKeys, setArsenalVal, arsenalDefs };
  TS.columns = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
