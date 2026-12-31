// 팀 통계 '뎁스차트' 탭 화면(dashboard_js/js/team-stats/ 의 parks·depth-field·depth.js, 2026-12-26). 이름과 기록은 지어낸 것입니다.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const ctx = vm.createContext({ console, URLSearchParams });
for (const f of ['stats/table.js', 'team-stats/logo.js', 'team-stats/parks.js', 'team-stats/depth-field.js', 'team-stats/depth.js', 'team-stats/page.js']) {
  vm.runInContext(readFileSync(`dashboard_js/js/${f}`, 'utf8'), ctx);
}
const { parks, depthField, depth, page } = ctx.TeamStats;

const SPOTS = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'SP', 'RP'];
let id = 0;
const A = (name, n, share, more = {}) => ({ player_id: ++id, name, tag: null, birth: null, main: true, n, share, ...more });
const N = (name, vol, war, more = {}) => ({ player_id: ++id, name, tag: null, birth: null, main: true, foreign: false, fa: false, vol, war, wrc: 100, share: 50, ...more });
const actual = () => Object.fromEntries(SPOTS.map((p) => [p, [A(`지난${p}`, 3000, 60)]]));
const next = () => Object.fromEntries(SPOTS.map((p) => [p, { war: 1.25, plus: false, players: [N(`다음${p}`, p.length > 1 && p !== '10' ? 60 : 400, 1.25)] }]));
/** 열 구단 자료입니다. edit 로 고칩니다. */
function data(edit) {
  const d = { season: 2026, next_season: 2027, open: [], actual: {}, next: {} };
  for (const t of parks.TEAMS) { d.actual[t] = actual(); d.next[t] = next(); }
  if (edit) edit(d);
  return d;
}
const html = (d, team = '', look = 'next') => depth.html(d, { team, look });
const lines = (h) => [...h.matchAll(/<li>(.*?)<\/li>/g)].map((m) => m[1].replace(/<[^>]+>/g, ''));

// ---- 구장 ----
test('구장: LG와 두산만 해에 따라 다르고, 윤곽이나 어림 거리 가운데 하나는 있습니다', () => {
  for (const t of ['LG', '두산']) {
    assert.equal(parks.park(t, 2026).name, '잠실야구장');
    assert.ok(parks.park(t, 2026).outline);
    assert.equal(parks.park(t, 2027).name, '잠실주경기장');
    assert.equal(parks.park(t, 2027).outline, null);
  }
  assert.equal(parks.TEAMS.length, 10);
  for (const t of parks.TEAMS) for (const y of [2026, 2027]) {
    const p = parks.park(t, y);
    assert.ok(p.name && !!p.outline !== !!p.guess, `${t} ${y}`);
    if (!['LG', '두산'].includes(t)) assert.equal(p.key, parks.park(t, 2026).key);
  }
});

test('색: 윤곽 위의 흰 글자와 다크 모드의 이름이 배경에서 읽힙니다', () => {
  const lum = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
    .reduce((a, v, i) => a + v * [0.2126, 0.7152, 0.0722][i], 0);
  const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
  const css = readFileSync('dashboard_js/css/style.css', 'utf8');
  const card = /\[data-theme="dark"\][^{]*\{[^}]*--bg-secondary:\s*(#[0-9a-f]{6})/i.exec(css)[1];
  for (const t of parks.TEAMS) {
    const [light, dark, name] = parks.COLOR[t];
    assert.ok(ratio('#ffffff', light) >= 4, `${t} 밝은 ${ratio('#ffffff', light)}`);
    assert.ok(ratio('#ffffff', dark) >= 4.5, `${t} 다크 ${ratio('#ffffff', dark)}`);
    assert.ok(ratio(name, card) >= 4.5, `${t} 이름 ${ratio(name, card)}`);
  }
});

// ---- 그림 ----
const draw = (spots, more = {}) => depthField.svg({ park: parks.park('LG', 2027), spots, isNext: true, narrow: false, id: 'x', label: 'LG', ...more });
const texts = (s, pos) => [...s.matchAll(new RegExp(`<text class="[^"]*" data-p="${pos}"[^>]*font-size="([\\d.]+)"[^>]*>(.*?)</text>`, 'g'))].map((m) => [m[2].replace(/<[^>]+>/g, '|'), Number(m[1])]);

test('그림: 다음 시즌은 외국인과 국내 세 명, 지난 시즌은 세 명을 적고 합계는 한 번 적습니다', () => {
  const s = next();
  s[3] = { war: 3.04, plus: true, players: [N('외인', null, null, { foreign: true }), ...['가', '나', '다', '라'].map((x) => N(x, 300, 1))] };
  assert.deepEqual(texts(draw(s), 3).map((x) => x[0]), ['외인*', '가', '나', '다', '3.0+']);
  const a = actual();
  a[3] = ['가', '나', '다', '라'].map((x, i) => A(x, 100, 40 - i * 10));
  assert.deepEqual(texts(draw(a, { isNext: false }), 3).map((x) => x[0]), ['가|40%|', '나|30%|', '다|20%|']);
});

test('그림: 이름 크기는 예측 타석이나 기용 비율을 따르고 위아래 한계가 있습니다', () => {
  const s = next();
  s[8].players = [N('많음', 600, 3), N('중간', 270, 1), N('적음', 10, 0)];
  const size = texts(draw(s), 8).map((x) => x[1]);
  assert.equal(size[0], 24);
  assert.ok(size[1] < 24 && size[1] > 12);
  assert.equal(size[2], 12);
});

test('그림: 휴대폰에서는 외야수를 윤곽 밖에 두고 선으로 잇습니다', () => {
  const out = (s) => [...s.matchAll(/<text class="(\w*)" data-p="([789])"/g)].map((m) => m[1]);
  assert.deepEqual([...new Set(out(draw(next())))], ['in']);
  assert.deepEqual([...new Set(out(draw(next(), { narrow: true })))], ['']);
});

test('그림: 어느 구장이든 같은 실선 윤곽이고, 사람이 없는 자리는 비웁니다. 깨진 숫자는 없습니다', () => {
  const s = next();
  s[4] = { war: 0, plus: false, players: [] };
  for (const [t, y] of parks.TEAMS.flatMap((x) => [[x, 2026], [x, 2027]])) for (const narrow of [false, true]) {
    const park = parks.park(t, y), g = draw(s, { park, narrow });
    assert.equal((g.match(/class="dc-park"/g) || []).length, 1, t);
    assert.doesNotMatch(g, /dash/);
    assert.doesNotMatch(g, /NaN|undefined|Infinity/);
    assert.doesNotMatch(g, /data-p="4"/);
  }
});

test('그림: 이름 옆에 태어난 해와 FA 를 작게 적고, 글자는 모두 이스케이프합니다', () => {
  const s = next();
  s[2].players = [N('<b>가</b>', 300, 1, { tag: '02년생', fa: true })];
  const g = draw(s, { label: '"><script>' });
  assert.equal(texts(g, 2)[0][0], '&lt;b&gt;가&lt;/b&gt;|02년생||FA|');
  assert.doesNotMatch(g, /<b>|<script>/);
});

test('WAR 은 한 자리로 적고, 0 으로 반올림되는 음수에는 부호를 붙이지 않습니다', () => {
  assert.deepEqual([1.25, -0.04, -0.06, -1.26, 0].map(depthField.war), ['1.3', '0.0', '−0.1', '−1.3', '0.0']);
});

// ---- 화면 ----
test('구단을 고르지 않았거나 없는 구단이면 목록의 첫 구단을 보입니다', () => {
  const d = data();
  assert.equal(depth.teamOf(d, { team: '' }), 'LG');
  assert.equal(depth.teamOf(d, { team: '현대' }), 'LG');
  assert.match(html(d), /LG 2027년 예상/);
  assert.match(html(d, 'KT', 'last'), /KT 2026년 실제 기용/);
  assert.match(html(d, 'KT'), new RegExp(`--dc-light:${parks.COLOR.KT[0]};--dc-dark:${parks.COLOR.KT[1]};--dc-dark-name:${parks.COLOR.KT[2]}`));
});

test('구단별 합계 표는 다음 시즌에만 있고, 고른 구단의 줄을 강조하며 순위는 적지 않습니다', () => {
  const h = html(data((d) => { d.next.KT[9] = { ...d.next.KT[9], war: -0.31, plus: true }; }), 'KT');
  assert.match(h, /구단별 예측 WAR 합계/);
  // 넓은 화면의 표 하나와 좁은 화면의 타자·투수 표 둘입니다.
  assert.equal((h.match(/<tr class="dc-on"><th scope="row">(<img [^>]*>)?KT</g) || []).length, 3);
  assert.equal((h.match(/−0\.3<i>\+<\/i>/g) || []).length, 2);
  assert.doesNotMatch(h, /순위/);
  assert.doesNotMatch(html(data(), 'KT', 'last'), /구단별 예측 WAR 합계|WAR 합계입니다/);
});

test('발표되지 않은 외국인 자리: 구단 이름에 맞는 조사를 붙이고, 없으면 적지 않습니다', () => {
  const line = (open) => lines(html(data((d) => { d.open = open; }))).find((x) => x.includes('발표되지 않은'));
  assert.match(line(['NC', '두산']), /^두산과 NC는 아직/);
  assert.match(line(['KT']), /^KT는 아직/);
  assert.equal(line([]), undefined);
  assert.equal(depth.subject(['LG', '삼성', '키움']), 'LG, 삼성과 키움은');
  assert.equal(depth.subject(['KIA', '한화']), 'KIA와 한화는');
});

test('설명: *, +, FA 줄은 그 구단에 해당하는 선수가 있을 때만 나옵니다', () => {
  const has = (h) => ['* 표시는', '숫자를 비웠습니다', 'FA는 아직'].map((w) => lines(h).some((x) => x.includes(w)));
  const d = data((x) => {
    x.next.KT.SP.players.push(N('재계약', 150, 3, { foreign: true }));
    x.next.NC.RP.players.push(N('새얼굴', null, null, { foreign: true, player_id: null }));
    x.next.한화[2].players.push(N('자유', 200, 1, { fa: true }));
  });
  assert.deepEqual(has(html(d, 'LG')), [false, false, false]);
  assert.deepEqual(has(html(d, 'KT')), [true, false, false]);
  assert.deepEqual(has(html(d, 'NC')), [true, true, false]);
  assert.deepEqual(has(html(d, '한화')), [false, false, true]);
  assert.deepEqual(has(html(d, 'KT', 'last')), [false, false, false]);
});

test('설명: 구장 자료를 구장마다 다르게 밝힙니다', () => {
  const park = (t, look) => lines(html(data(), t, look))[0];
  assert.match(park('LG', 'last'), /^잠실야구장: .*© OpenStreetMap contributors 자료를 .*고친 것입니다/);
  // 윤곽 자료가 없는 구장은 구장 줄을 빼고 숫자 설명부터 시작합니다(evan 26-12-30).
  assert.match(park('LG'), /^포지션 옆 숫자는/);
  assert.match(park('한화'), /© OpenStreetMap contributors 자료입니다\.$/);
  assert.equal(park('삼성'), '대구 삼성 라이온즈파크: 담장은 발표된 거리로 그렸고, 파울 지역은 어림한 모양입니다.');
  // OpenStreetMap 자료를 쓴 구장에만 저작권 안내로 가는 링크가 있습니다.
  const link = '<a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© OpenStreetMap contributors</a>';
  for (const t of parks.TEAMS) assert.equal(html(data(), t).includes(link), park(t).includes('OpenStreetMap'), t);
  assert.equal(parks.TEAMS.filter((t) => park(t).includes('OpenStreetMap')).join(), 'KIA,SSG,한화,NC,KT');
  for (const t of parks.TEAMS) assert.equal(park(t).startsWith('포지션 옆 숫자는'), !parks.park(t, 2027).outline, t);
});

test('설명: 군 복무는 빠진 선수가 있는지와 관계없이 같은 문장 하나입니다', () => {
  for (const t of parks.TEAMS) assert.equal(lines(html(data(), t)).filter((x) => x === '군 복무로 2027년에 뛰지 못하는 선수는 뺐습니다.').length, 1);
});

test('다음 시즌 자료가 없으면 지난 시즌을 보입니다', () => {
  const d = data((x) => { x.next = null; });
  assert.equal(depth.isNext(d, { look: 'next' }), false);
  assert.match(html(d, 'KT', 'next'), /KT 2026년 실제 기용/);
});

// 선수 표에서 한 포지션의 묶음(tbody)만 잘라 냅니다.
const group = (h, pos) => h.split('<tbody>').find((x) => x.startsWith('<tr class="dc-group">') && x.includes(`>${pos}</th></tr>`)).split('</tbody>')[0];

test('선수 표: 타자와 투수가 표 하나씩이고, 포지션 칸은 그 포지션의 선수 수만큼 이어집니다', () => {
  for (const look of ['next', 'last']) {
    const d = data(), h = html(d, 'KT', look), P = { 포수: '2', 지명타자: '10', 선발투수: 'SP', 구원투수: 'RP' };
    assert.equal(h.split('dc-people').length, 3);
    assert.ok(h.indexOf('<h5>타자</h5>') < h.indexOf('<h5>투수</h5>'));
    for (const [pos, key] of Object.entries(P)) {
      const list = look === 'next' ? d.next.KT[key].players : d.actual.KT[key], g = group(h, pos);
      assert.match(g, new RegExp(`class="dc-pos" rowspan="${Math.max(1, list.length)}">${pos}<`));
      assert.equal((g.match(/class="dc-who"/g) || []).length, list.length);
    }
    assert.equal(h.includes('지명타자의 수비 타석 칸에는'), look === 'last');
  }
});

test('선수 표: 새 외국인은 링크가 없고, 값이 없으면 줄표, 주 포지션은 채운 점입니다', () => {
  const h = html(data((d) => {
    d.next.KT[8] = { war: 1, plus: true, players: [N('새얼굴', null, null, { foreign: true, player_id: null, wrc: null, share: null }),
      N('홍<길동', 120, 0.4, { player_id: 77, main: false, birth: '2002.03.05', fa: true })] };
  }), 'KT');
  const card = group(h, '중견수');
  assert.match(card, /class="dc-dot on"[^>]*><\/i>새얼굴\*<\/th><td>–<\/td><td>–<\/td><td>–<\/td><td>–<\/td>/);
  assert.match(card, /class="dc-dot" role="img" aria-label="다른 포지션이 주 포지션"><\/i><a class="player-link" href="player-analytics\?id=77">홍&lt;길동<\/a>/);
  assert.match(card, /2002\.03\.05/);
  assert.match(card, />FA</);
  assert.match(h, /<h5>타자<\/h5>.*?예측 타석.*?예측 WAR.*?예측 wRC\+.*?2026년 비율/);
});

test('선수 표: 지난 시즌은 타석이나 이닝과 비율이고, 비어 있는 포지션은 문장으로 알립니다', () => {
  const h = html(data((d) => { d.actual.KT[5] = []; }), 'KT', 'last');
  assert.match(h, /<h5>타자<\/h5>.*?수비 타석.*?비율/);
  assert.match(group(h, '포수'), /<td>3,000<\/td><td>60%<\/td>/);
  assert.match(group(h, '3루수'), /rowspan="1">3루수<\/th><td class="dc-none" colspan="3">해당하는 선수가 없습니다/);
  assert.match(h, /<h5>투수<\/h5>.*?이닝.*?비율/);
});

test('구원: 다음 시즌은 합계 하나만, 지난 시즌은 투수마다 이닝을 적습니다', () => {
  assert.equal((html(data(), 'KT').match(/class="dc-pen"/g) || []).length, 1);
  assert.equal((html(data(), 'KT').match(/class="dc-arm"/g) || []).length, 1);
  assert.equal((html(data(), 'KT', 'last').match(/class="dc-arm"/g) || []).length, 2);
});

test('도움말은 다섯 가지이고, 병역의 형태나 사유는 화면 글자에 없습니다', () => {
  assert.equal((depth.TIPS.help.html.match(/<li>/g) || []).length, 5);
  for (const f of ['depth.js', 'depth-field.js', 'parks.js']) {
    assert.doesNotMatch(readFileSync(`dashboard_js/js/team-stats/${f}`, 'utf8'), /상무|현역|공익|면제|사회복무/);
  }
});

// ---- 주소와 자료 ----
test('주소: 구단과 해를 남기고, 다른 탭의 주소는 그대로입니다', () => {
  const go = (q) => page.toSearch(page.parseState(q));
  assert.equal(go('?tab=depth&team=KT&view=last'), '?tab=depth&team=KT&view=last');
  assert.equal(go('?tab=depth&view=next&season=2025&group=adv&sort=war&dir=asc&start=2025-04-01&end=2025-04-30'), '?tab=depth');
  assert.equal(page.parseState('?tab=depth').team, '');
  assert.equal(page.parseState('?tab=depth').look, 'next');
  assert.equal(go('?tab=pay&view=last'), '?tab=pay');
  assert.equal(go('?tab=pay&view=next'), '?tab=pay&view=next');
  assert.equal(go('?tab=bat&view=last'), '?tab=bat&group=dash');
  assert.equal(page.dataReady({ tab: 'depth' }, { depth: null }), false);
  assert.equal(page.dataReady({ tab: 'depth' }, { depth: { ok: false } }), true);
});

test('자료 받기: 응답 모양이 다르거나 실패하면 까닭을 줍니다', async () => {
  const f = (status, b) => async () => ({ ok: status === 200, status, json: async () => b });
  assert.equal((await depth.load('b', f(200, data()))).ok, true);
  assert.equal((await depth.load('b', f(500, {}))).error, 'HTTP 500');
  assert.equal((await depth.load('b', f(200, {}))).ok, false);
  assert.equal((await depth.load('b', async () => { throw new Error('끊김'); })).error, '끊김');
});
