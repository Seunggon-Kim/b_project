# 지명·이적 탭 Implementation Plan (2/2)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 팀 통계에 '지명·이적' 탭을 만듭니다. 구단마다 신인지명과 트레이드, 2차 드래프트, FA로 얻고 잃은 WAR을 견주고, 구단별 이력과 연표를 봅니다.

**Architecture:** 주소 두 개가 손 입력 표 세 개와 `player_war_team_season`을 읽어 요청 때 계산합니다. 구단 합계, 정렬, 고르기는 화면이 받은 자료로 합니다. 화면 파일 셋은 HTML 문자열만 만들고, 상태와 이벤트는 `page.js`가 맡습니다.

**Tech Stack:** Cloudflare Workers, Cloud SQL MySQL 8.4(Hyperdrive), 프레임워크 없는 브라우저 JavaScript, node:test

설계: `docs/superpowers/specs/2026-12-27-draft-moves-design.md`(5·6·8·9장). 앞 계획: `docs/superpowers/plans/2026-12-27-draft-moves-data.md`

## Global Constraints

- 작업 위치는 worktree `C:/tmp/b_project_weekly`, 브랜치 `feat/draft-moves`입니다. 명령은 worktree 루트에서 Git Bash로 돌리고 Python은 `py -X utf8`로 부릅니다.
- **push, Worker 배포, Pages 배포, 주간 작업, 운영 DB 쓰기는 한 건마다 evan 허락을 받습니다.** 앞 단계의 성공을 확인한 뒤 다음을 시작합니다. push 직전에 origin/main을 다시 확인하고 이 작업의 커밋만 올립니다.
- koreabaseball.com과 KBO 이미지 서버는 코드·손 실행·웹 조사 어디서도 열지 않습니다.
- 저장소가 공개이므로 테스트에는 지어낸 이름과 기록만 씁니다. 군 복무로 빠진 선수의 이름, 인원, 까닭은 화면과 API로 내보내지 않습니다.
- 화면 글과 주석은 한국어 '~습니다'체이고 줄표를 쓰지 않습니다. 여백은 `--sp-*`만 쓰고 사이트 글꼴을 그대로 씁니다.
- 새 화면 문구는 배포 전에 humanize-korean으로 검사하고 전후 표와 미리보기를 evan에게 먼저 보입니다.
- Worker의 CPU 한도는 10ms입니다. 운영에서 잰 중앙값이 7ms를 넘으면 WAR 합을 MySQL에서 계산하도록 옮깁니다.
- 3307 포트를 다른 프로그램이 쓰고 있으면 끄지 말고 기다립니다. 직접 띄운 프로그램만 끕니다.
- 줄 끝은 파일마다 그대로 둡니다. 저장소 파일에 `sed -i`와 `git stash`를 쓰지 않습니다.
- 커밋은 `git -c user.name=Seunggon-Kim -c user.email=wk120481@gmail.com commit`이고, 메시지 끝에 `Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>`을 붙입니다.

코드 블록의 `file=`은 새 파일 전체이고, `edit=`은 있는 파일의 `<<<<` 아래 글을 `====` 아래 글로 바꾸는 것입니다. `<<<<` 아래 글은 그 파일에 한 번만 나옵니다.

## 파일

| 파일 | 하는 일 |
|---|---|
| `src/routes/draftmoves.js` | 두 주소. 한 구단에서 낸 WAR, 지명자, 거래 손익 |
| `src/index.js` | (고침) 주소 등록 |
| `dashboard_js/js/team-stats/draft.js` | 자료 받기, 지명 성과 카드, 구단별 이력의 명단, 세 보기 조립 |
| `dashboard_js/js/team-stats/deals.js` | 이적 손익 카드와 거래 상자 |
| `dashboard_js/js/team-stats/timeline.js` | 연표와 구단별 이력의 이적 |
| `dashboard_js/js/team-stats/page.js`, `pages/team-stats.html`, `css/stats.css` | (고침) 탭, 보기 단추, 고르기, 주소, 스타일 |
| `dashboard_js/data/table_lineage.json` | (고침) `scripts/build_lineage.py`로 다시 만듦 |
| `test/draftmoves.test.js`, `draftmoves_view.test.js`, `draftmoves_page.test.js` | API, 화면 글, 주소와 HTML |

## 설계에서 구체화한 것

1. **지명 응답은 배열입니다.** `/stats/draft`는 `{ season, years, keys, picks: [[...]] }`로 보내고 `draft.js`의 `load`가 이름을 붙입니다. 1,100줄에 칸 이름을 되풀이하면 응답이 281KB이고, 배열로 바꾸면 113KB입니다. `/stats/roster_deals`는 설계대로 객체입니다.
2. **지명자의 `note`는 보내지 않습니다.** 자료를 확인하며 적은 메모라 화면에 쓰지 않습니다.
3. **FA의 `note`는 '퓨처스 FA'만, 트레이드의 `note`는 모두, 2차 드래프트의 `note`는 라운드로 보입니다.**
4. **자료의 종류 이름은 `2차드래프트`(붙여 씀)이고 화면에서는 `2차 드래프트`입니다.**
5. **세 구단 트레이드가 한 건 있습니다.** 거래 상자는 손익이 가장 큰 구단과 가장 작은 구단을 양쪽에 두고 나머지를 아래에 적습니다. 연표는 하나씩 어디서 어디로 갔는지 적습니다.
6. **결과 비교에서 팀을 고르면** 세 표에서 그 구단의 줄을 칠하고, 손익이 컸던 거래를 그 구단의 거래로 좁힙니다. 구단 이름을 누르면 구단별 이력으로 갑니다.
7. **두 표가 주소의 `sort` 하나를 나눠 씁니다.** 칸 이름이 겹치지 않습니다. 한 표를 정렬하면 다른 표는 기본 순서로 돌아갑니다.
8. **연표와 구단별 이적은 최근 세 해만 먼저 보입니다.** 모두 펼치면 177줄입니다. '모두 보기'를 누르면 주소에 `all=1`이 남습니다.
9. **시안의 구단별 이력에 있던 '보기' 고르기는 넣지 않습니다.** 설계에 없고, 지명과 이적이 한 화면에 이어서 보입니다.

## 미리 확인한 것(2026-12-30)

저장소 밖 사본(`C:/tmp/bstats27/repo`, `4ba10d6` 위)에서 먼저 돌려 봤습니다.

- **운영 자료:** 새 SQL을 운영 MySQL에서 읽기 전용으로 돌려 만든 두 응답이, 입력 파일로 계산한 응답과 모두 같았습니다(지명 1,100줄, 거래 204건).
- **질의 시간:** 이적의 WAR 질의를 `IN (… UNION …)`으로 쓰면 1.33초가 걸렸습니다. 번호 목록을 먼저 만들어 이으니 35ms입니다. `warSql`을 고칠 때 되돌리지 않습니다.
- **CPU:** evan PC의 Node에서 잰 중앙값이 돌릴 때마다 지명 4.8~6.6ms, 이적 4.6~6.8ms였습니다(배열로 바꾸기 전 지명은 7.1ms). 기준에 가까우므로 운영에서 다시 잽니다(Task 5).
- **값:** 지명 통산 WAR은 KT 58.1, 삼성 57.4, LG 55.9 순이고 키움이 5.4로 가장 낮습니다. 이적 손익은 KT +46.8, LG +39.7 순이고 두산이 -59.2로 가장 낮습니다. 모든 구단의 손익 합은 -0.01입니다(거래마다 소수 둘째 자리로 반올림한 차이).
- **화면:** 너비 1200, 768, 390, 360에서 페이지가 옆으로 넘치지 않습니다. 결과 비교의 표는 휴대폰에서 표 안에서 옆으로 밉니다. 누르기, 주소, 뒤로 가기, 한쪽 주소 실패를 실제 브라우저에서 확인했습니다.
- **전체 테스트:** 계획의 블록을 새 사본에 작업 순서대로 옮겨, 작업마다 테스트가 먼저 실패하고 코드를 넣으면 통과하는지 봤습니다. 마지막 파일은 시험한 사본과 모두 같았고 전체 테스트는 JS 786개, Python 1,507개 통과(2개 건너뜀)입니다.

아직 돌려 보지 않은 것은 배포와 운영 CPU입니다.

### 블록 옮기기

```bash
py -X utf8 C:/tmp/bstats19/apply_plan.py docs/superpowers/plans/2026-12-30-draft-moves-tab.md <작업 번호> tests   # 그 작업의 테스트만
py -X utf8 C:/tmp/bstats19/apply_plan.py docs/superpowers/plans/2026-12-30-draft-moves-tab.md <작업 번호> code    # 나머지
```

바꿀 글이 정확히 한 번 나오지 않으면 아무 파일도 쓰지 않고 멈춥니다. 이 도구가 없으면 블록을 손으로 옮깁니다.

---

### Task 1: API

**Files:**
- Create: `src/routes/draftmoves.js`, `test/draftmoves.test.js`
- Modify: `src/index.js`, `dashboard_js/data/table_lineage.json`

**Interfaces:**
- Consumes: `jsonRowsOnce(db, cols, from, binds, orderSql)`와 `JSON_CONCAT_MAX`(`src/lib/jsonrows.js`), `json`·`dbError`(`src/lib/respond.js`), `kstToday()`(`src/lib/kst.js`)
- Produces:
  - `GET /stats/draft` → `{ season, years, keys, picks }`. `keys`는 `year, held_on, kind, round, overall, team, from_team, player_id, name, position, school, signed, war, war_team, last_team`
  - `GET /stats/roster_deals` → `{ season, deals: [{ deal_id, kind, season, announced, note, source_url, played, items, net }] }`. `items`는 `item, role, from, to, player_id, name, position, pick_year, pick_round, pick_owner, pick_player, pick_team, amount(만원), announced, source_url, war`

- [ ] **Step 1: 실패하는 테스트 쓰기**

```javascript file=test/draftmoves.test.js
// GET /stats/draft, /stats/roster_deals (팀 통계 '지명·이적' 탭, 2026-12-30). 이름과 기록은 지어낸 것입니다.
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { dealsOf, draft, draftOf, indexMoves, lastFinished, lastTeam, rosterDeals, warAt } from '../src/routes/draftmoves.js';

const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} ≠ ${b}`);
const M = (from, to, date) => ({ from, to, date });

test('끝난 시즌: 10월까지는 그해를 넣지 않습니다', () => {
  assert.equal(lastFinished(2027, '2027-10-31'), 2026);
  assert.equal(lastFinished(2027, '2027-11-01'), 2027);
  assert.equal(lastFinished(2026, '2027-04-01'), 2026);
  assert.equal(lastFinished(null, '2027-04-01'), null);
});

test('한 구단에서 낸 WAR: 떠난 뒤와 돌아온 뒤는 빼고, 기록이 빈 시즌은 이어집니다', () => {
  // 2020 LG, 2021~2022 기록 없음, 2023 LG, 2024 LG 에서 KT 로, 2025 KT, 2026 LG 로 돌아옴
  const rows = [[2020, 'LG', 1], [2023, 'LG', 2], [2024, 'KT', 0.5], [2024, 'LG', 0.25], [2025, 'KT', 3], [2026, 'LG', 9]];
  near(warAt(rows, [], 'LG', 2020, '2019-08-26'), 3.25);
  near(warAt(rows, [], 'KT', 2024, '2024-06-01'), 3.5);     // 첫 시즌의 LG 기록은 오기 전 것입니다
  near(warAt(rows, [], 'LG', 2026, '2025-12-01'), 9);
});

test('한 구단에서 낸 WAR: 1군 기록 없이 거쳐 간 구단은 거래로 압니다', () => {
  // LG 가 2021년 11월에 NC 로 보냈고 NC 에서는 1군 기록이 없다가 2023년에 LG 로 돌아왔습니다.
  const rows = [[2021, 'LG', 1], [2023, 'LG', 4]];
  near(warAt(rows, [M('LG', 'NC', '2021-11-20')], 'LG', 2020, '2019-08-26'), 1);
  near(warAt(rows, [M('LG', 'NC', '2021-11-20')], 'NC', 2022, '2021-11-20'), 0);
  // 오기 전에 이 구단이 내보낸 거래는 보지 않습니다.
  near(warAt(rows, [M('LG', 'NC', '2021-11-20')], 'LG', 2023, '2022-12-01'), 4);
});

test('마지막 1군 구단: 두 구단에서 뛴 시즌이면 그해 거래, 선수 표, 둘 다 적기 순서로 정합니다', () => {
  const rows = [[2025, 'LG', 1], [2026, 'KT', 1], [2026, 'LG', 1]];
  assert.equal(lastTeam([], [], 'LG'), null);
  assert.equal(lastTeam(rows.slice(0, 1), [], 'KT'), 'LG');
  assert.equal(lastTeam(rows, [M('LG', 'KT', '2026-05-01')], 'LG'), 'KT');
  assert.equal(lastTeam(rows, [M('KT', 'LG', '2026-11-20')].slice(1), 'LG'), 'LG');
  assert.equal(lastTeam(rows, [], null), 'KT·LG');
});

test('거래 기록은 날짜 순서로 놓습니다', () => {
  const by = indexMoves([{ player_id: 1, from_team: 'KT', to_team: 'LG', date: '2024-01-01' }, { player_id: '1', from_team: 'LG', to_team: 'KT', date: '2020-01-01' }]);
  assert.deepEqual(by.get(1).map((m) => m.to), ['KT', 'LG']);
});

const pick = (x) => ({ draft_year: 2019, held_on: '2018-09-10', kind: '2차', round: 1, overall: 1, team_id: 'LG', from_team: null, player_id: null,
  school: '가나고', signed: 1, name: '가', position: '투수', now_team: null, ...x });
const WAR = '[1,[2019,"LG",2],[2021,"KT",3.005]],[2,[2018,"LG",7],[2020,"LG",-1.5]],[3,[2020,"LG",5]],[4,[2020,"KT",1],[2021,"KT",2]]';

test('지명자: 통산과 지명 구단 WAR, 입단하지 않은 선수, 1군 기록 없는 선수', () => {
  const r = draftOf({ picks: [pick({ player_id: 1 }), pick({ player_id: 2, overall: 2 }), pick({ player_id: 3, signed: 0, overall: 3 }), pick({ player_id: 9, overall: 4 }), pick({ overall: 5 })], war: WAR, moves: [] });
  assert.deepEqual(r.map((p) => p.war), [5.01, -1.5, 0, 0, 0]);
  assert.deepEqual(r.map((p) => p.war_team), [2, -1.5, 0, 0, 0]);         // 지명 전 시즌(2018)의 WAR 은 넣지 않습니다
  assert.deepEqual(r.map((p) => p.last_team), ['KT', 'LG', null, null, null]);
  assert.deepEqual(r.map((p) => p.player_id), [1, 2, null, null, null]);  // 1군 기록이 없으면 링크를 걸지 않습니다
  assert.equal(r[2].signed, false);
});

const deal = (id, kind, season, announced) => ({ deal_id: id, kind, season, announced, note: null, source_url: 'https://x.test/1' });
const item = (id, x) => ({ deal_id: id, item: '선수', role: null, from_team: 'LG', to_team: 'KT', player_id: null, pick_year: null, pick_round: null, pick_owner: null,
  amount_manwon: null, announced: null, source_url: null, name: '가', position: '투수', pick_player: null, pick_player_id: null, pick_team: null, pick_held_on: null, pick_signed: null, ...x });
const net = (deals, items, season = 2026) => dealsOf({ season, war: WAR, deals, items }).map((d) => d.net);

test('손익: 2대1 트레이드와 지명권, 두 구단의 합은 0 입니다', () => {
  const items = [
    item(1, { player_id: 1 }), item(1, { player_id: 77 }),
    item(1, { item: '지명권', from_team: 'KT', to_team: 'LG', pick_year: 2020, pick_round: 3, pick_owner: 'KT', pick_team: 'LG', pick_player: '다', pick_player_id: 3, pick_held_on: '2019-08-26', pick_signed: 1 }),
  ];
  const [n] = net([deal(1, '트레이드', 2021, '2021-05-01')], items);
  assert.deepEqual(n, { KT: -2, LG: 2 });          // 3.005 - 5 = -1.995. 두 구단이 같은 크기로 반올림됩니다
});

test('손익: 받은 구단이 다시 넘긴 지명권, 입단하지 않은 지명자, 아직 쓰지 않은 지명권은 0 입니다', () => {
  const p = { item: '지명권', pick_year: 2020, pick_round: 3, pick_owner: 'LG', pick_player: '라', pick_player_id: 4, pick_held_on: '2019-08-26', pick_signed: 1 };
  const D = [deal(1, '트레이드', 2019, '2019-05-01')];
  assert.deepEqual(net(D, [item(1, { ...p, pick_team: 'KT' })]), [{ KT: 3, LG: -3 }]);
  assert.deepEqual(net(D, [item(1, { ...p, pick_team: 'NC' })]), [{ KT: 0, LG: 0 }]);
  assert.deepEqual(net(D, [item(1, { ...p, pick_team: 'KT', pick_signed: 0 })]), [{ KT: 0, LG: 0 }]);
  assert.deepEqual(net(D, [item(1, { ...p, pick_year: 2028, pick_team: null, pick_player_id: null })]), [{ KT: 0, LG: 0 }]);
});

test('손익: FA 와 보상선수는 한 건이고, 돈은 손익에 들어가지 않습니다', () => {
  const items = [
    item(1, { player_id: 4, role: 'FA', amount_manwon: 400000 }),
    item(1, { player_id: 3, role: '보상선수', from_team: 'KT', to_team: 'LG', announced: '2019-12-20' }),
    item(1, { item: '돈', role: '보상금', from_team: 'KT', to_team: 'LG', amount_manwon: 50000 }),
  ];
  const [d] = dealsOf({ season: 2026, war: WAR, deals: [deal(1, 'FA', 2020, '2019-12-01')], items });
  assert.deepEqual(d.net, { KT: -2, LG: 2 });
  assert.deepEqual(d.items.map((i) => i.war), [3, 5, null]);
  assert.deepEqual(d.items.map((i) => i.announced), ['2019-12-01', '2019-12-20', '2019-12-01']);
});

test('적용 시즌이 끝나지 않은 거래는 손익이 없습니다', () => {
  const [d] = dealsOf({ season: 2026, war: WAR, deals: [deal(1, '트레이드', 2027, '2026-12-01')], items: [item(1, { player_id: 4 })] });
  assert.deepEqual([d.played, d.net, d.items[0].war], [false, null, null]);
});

// jsonRowsOnce 가 보내는 질의의 칸 이름은 응답과 이어지지 않으므로, 가짜 DB 는 JSON 배열을 칸 순서대로 만듭니다.
const PICK_KEYS = ['draft_year', 'held_on', 'kind', 'round', 'overall', 'team_id', 'from_team', 'player_id', 'school', 'signed', 'name', 'position', 'now_team'];
const DEAL_KEYS = ['deal_id', 'kind', 'season', 'announced', 'note', 'source_url'];
const ITEM_KEYS = ['deal_id', 'item', 'role', 'from_team', 'to_team', 'player_id', 'pick_year', 'pick_round', 'pick_owner', 'amount_manwon', 'announced', 'source_url',
  'name', 'position', 'pick_player', 'pick_player_id', 'pick_team', 'pick_held_on', 'pick_signed'];
const packed = (rows, keys) => ({ n: rows.length, j: rows.length ? rows.map((r) => JSON.stringify(keys.map((k) => r[k]))).join(',') : null });
function db({ top = 2026, picks = [], deals = [], items = [], fail = null } = {}) {
  const answer = (sql) => {
    if (fail && sql.includes(fail)) throw new Error('접속 실패');
    if (sql.includes('MAX(season)')) return { s: top };
    if (sql.includes('JOIN player_war_team_season w')) return { j: WAR };
    if (sql.includes('FROM draft_picks d')) return packed(picks, PICK_KEYS);
    if (sql.includes('JOIN roster_deals r')) return packed([], []);
    if (sql.includes('FROM roster_deal_items i LEFT')) return packed(items, ITEM_KEYS);
    if (sql.includes('FROM roster_deals')) return packed(deals, DEAL_KEYS);
    throw new Error(`모르는 질의: ${sql}`);
  };
  const stmt = (sql) => ({ bind: () => stmt(sql), first: async () => answer(sql), raw: async () => { throw new Error('줄마다 읽지 않아야 합니다'); } });
  return { MYSQL: { prepare: stmt } };
}
const call = async (f, d) => { const r = await f(new Request('https://x.test/'), db(d)); return { status: r.status, body: await r.json() }; };

test('GET /stats/draft: 순위에 넣는 연도는 끝난 시즌까지입니다', async () => {
  const { body } = await call(draft, { picks: [pick({ player_id: 1 }), pick({ draft_year: 2027, held_on: '2026-09-21', kind: '전면' })] });
  assert.deepEqual([body.season, body.years, body.picks.length], [2026, [2019], 2]);
  assert.equal(body.picks[0][body.keys.indexOf('war')], 5.01);
  assert.ok(body.picks.every((p) => p.length === body.keys.length));
});

test('GET /stats/roster_deals: 거래와 손익', async () => {
  const { body } = await call(rosterDeals, { deals: [deal(1, '트레이드', 2020, '2019-12-01')], items: [item(1, { player_id: 4 })] });
  assert.deepEqual(body.deals[0].net, { KT: 3, LG: -3 });
});

test('자료가 없으면 빈 목록, 표를 못 읽으면 오류입니다', async () => {
  assert.deepEqual((await call(draft, { top: null })).body, { season: null, years: [], keys: [], picks: [] });
  assert.deepEqual((await call(rosterDeals, { top: null })).body, { season: null, deals: [] });
  assert.ok((await call(draft, { fail: 'draft_picks d' })).status >= 500);
  assert.ok((await call(rosterDeals, { fail: 'MAX(season)' })).status >= 500);
});
```

- [ ] **Step 2: 실패 확인**

Run: `node --test test/draftmoves.test.js`
Expected: `Cannot find module` 로 실패합니다.

- [ ] **Step 3: 구현**

```javascript file=src/routes/draftmoves.js
// 지명·이적입니다(2026-12-30). 설계: docs/superpowers/specs/2026-12-27-draft-moves-design.md
//
//     GET /stats/draft           지명자 목록과 통산 WAR, 지명 구단 WAR
//     GET /stats/roster_deals    거래 목록과 오간 것마다의 WAR, 구단별 손익
//
// WAR 은 player_war_team_season(시즌 WAR 을 뛴 구단마다 나눈 값)을 더합니다. 구단별 합계와 순위는 화면에서 셉니다.
// 한 구단에서 낸 WAR(warAt)은 그 구단에 온 시즌부터 떠날 때까지입니다. 돌아와서 낸 WAR 은 넣지 않습니다.
import { json, dbError } from '../lib/respond.js';
import { JSON_CONCAT_MAX, jsonRowsOnce } from '../lib/jsonrows.js';
import { kstToday } from '../lib/kst.js';

const FIRST = 2018;
const SEASON_ENDS = '11-01';       // 정규시즌은 10월에 끝납니다. 그 전에는 그해를 끝나지 않은 시즌으로 봅니다

const cols = (names, extra = {}) => [...names.map((n) => ({ expr: n, name: n.split('.').pop() })), ...Object.entries(extra).map(([name, expr]) => ({ expr, name }))];

const PICKS = [cols(['d.draft_year', 'd.held_on', 'd.kind', 'd.round', 'd.overall', 'd.team_id', 'd.from_team', 'd.player_id', 'd.school', 'd.signed'],
  { name: 'COALESCE(p.player_name, d.player_name)', position: 'COALESCE(p.position, d.position)', now_team: 'p.team_id' }),
'FROM draft_picks d LEFT JOIN players p ON p.player_id = d.player_id', 'd.pick_id'];
const MOVES = [cols(['i.player_id', 'i.from_team', 'i.to_team'], { date: 'COALESCE(i.announced, r.announced)' }),
  "FROM roster_deal_items i JOIN roster_deals r ON r.deal_id = i.deal_id WHERE i.item = '선수' AND i.player_id IS NOT NULL", 'i.deal_id, i.item_no'];
const DEALS = [cols(['deal_id', 'kind', 'season', 'announced', 'note', 'source_url']), 'FROM roster_deals', 'deal_id'];
const ITEMS = [cols(['i.deal_id', 'i.item', 'i.role', 'i.from_team', 'i.to_team', 'i.player_id', 'i.pick_year', 'i.pick_round', 'i.pick_owner', 'i.amount_manwon', 'i.announced', 'i.source_url'],
  { name: 'COALESCE(p.player_name, i.player_name)', position: 'COALESCE(p.position, i.position)', pick_player: 'COALESCE(kp.player_name, k.player_name)',
    pick_player_id: 'k.player_id', pick_team: 'k.team_id', pick_held_on: 'k.held_on', pick_signed: 'k.signed' }),
`FROM roster_deal_items i LEFT JOIN players p ON p.player_id = i.player_id
  LEFT JOIN draft_picks k ON k.pick_id = i.pick_id LEFT JOIN players kp ON kp.player_id = k.player_id`, 'i.deal_id, i.item_no'];

// 선수마다 [번호, [시즌, 구단, WAR], ...] 로 묶은 글자 한 칸으로 받습니다. 줄마다 받으면 푸는 데 CPU 를 세 배 씁니다.
// 번호 목록은 먼저 만들어 잇습니다. IN (… UNION …) 으로 쓰면 MySQL 이 WAR 줄마다 다시 찾아 느립니다.
const warSql = (ids) => `SELECT /*+ SET_VAR(group_concat_max_len = ${JSON_CONCAT_MAX}) */ GROUP_CONCAT(t.j SEPARATOR ',') AS j
  FROM (SELECT CONCAT('[', w.player_id, ',', GROUP_CONCAT(JSON_ARRAY(w.season, w.team_id, w.war) ORDER BY w.season, w.team_id SEPARATOR ','), ']') AS j
    FROM (${ids}) x JOIN player_war_team_season w ON w.player_id = x.player_id WHERE w.season >= ${FIRST} GROUP BY w.player_id) t`;
const DRAFT_IDS = 'SELECT DISTINCT player_id FROM draft_picks WHERE player_id IS NOT NULL';
const DEAL_IDS = `SELECT player_id FROM roster_deal_items WHERE player_id IS NOT NULL
  UNION SELECT k.player_id FROM roster_deal_items i JOIN draft_picks k ON k.pick_id = i.pick_id WHERE k.player_id IS NOT NULL`;

/** 소수 둘째 자리입니다. 거래의 두 구단이 부호만 다른 값이 되게 크기로 반올림합니다. */
const two = (v) => (v === null ? null : (Math.sign(v) * Math.round(Math.abs(v) * 100)) / 100 || 0);
const day = (v) => (v === null || v === undefined ? null : String(v).slice(0, 10));
const year = (date) => Number(date.slice(0, 4));

/** 마지막으로 끝난 시즌입니다. WAR 표의 가장 새 시즌이 아직 진행 중이면 그 앞 시즌입니다. */
export function lastFinished(newest, today) {
  if (!newest) return null;
  return today < `${newest}-${SEASON_ENDS}` ? newest - 1 : newest;
}

/** 묶어 받은 WAR 을 선수 번호 → 시즌 순서의 [시즌, 구단, WAR] 목록으로 바꿉니다. */
export function indexWar(text) {
  return new Map(JSON.parse(`[${text || ''}]`).map(([id, ...rows]) => [id, rows]));
}

/** 선수 번호 → 날짜 순서의 [{ from, to, date }] 입니다. 거래로 옮긴 기록입니다. */
export function indexMoves(moves) {
  const by = new Map();
  for (const m of moves) {
    const id = Number(m.player_id), x = { from: m.from_team, to: m.to_team, date: day(m.date) };
    if (by.has(id)) by.get(id).push(x); else by.set(id, [x]);
  }
  for (const list of by.values()) list.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  return by;
}

/**
 * 한 구단에서 낸 WAR 입니다. rows 는 그 선수의 [시즌, 구단, WAR], moves 는 거래로 옮긴 기록입니다.
 * start 는 그 구단의 첫 시즌, since 는 그 구단으로 온 날입니다.
 * 첫 시즌 뒤에 다른 구단의 기록이 나온 시즌, 또는 이 구단이 내보낸 해까지만 더합니다.
 * 첫 시즌에 함께 있는 다른 구단의 기록은 오기 전 것으로 봅니다. 기록이 없는 시즌은 떠난 것이 아닙니다.
 */
export function warAt(rows, moves, team, start, since) {
  const out = moves.find((m) => m.from === team && m.date > since), other = rows.find((r) => r[0] > start && r[1] !== team);
  const last = Math.min(out ? year(out.date) : Infinity, other ? other[0] : Infinity);
  return rows.reduce((a, r) => (r[1] === team && r[0] >= start && r[0] <= last ? a + r[2] : a), 0);
}

/** 마지막 1군 구단입니다. 그 시즌에 두 구단에서 뛰었으면 그해 마지막 거래로 간 구단이고, 거래로 모르면 선수 표의 구단입니다. */
export function lastTeam(rows, moves, now) {
  if (!rows.length) return null;
  const season = rows[rows.length - 1][0], teams = rows.filter((r) => r[0] === season).map((r) => r[1]);
  if (teams.length === 1) return teams[0];
  const m = moves.filter((x) => year(x.date) === season && teams.includes(x.to)).pop();
  return m ? m.to : teams.includes(now) ? now : teams.join('·');
}

const NONE = [];

/** 지명자 목록입니다. 입단하지 않은 선수의 WAR 은 0 이고, player_id 는 1군 기록이 있을 때만 보냅니다. */
export function draftOf({ picks, war, moves }) {
  const ix = indexWar(war), by = indexMoves(moves);
  return picks.map((p) => {
    const id = p.player_id === null ? null : Number(p.player_id), from = Number(p.draft_year), signed = Number(p.signed) === 1;
    const rows = signed && id !== null ? (ix.get(id) || NONE).filter((r) => r[0] >= from) : NONE, mine = by.get(id) || NONE;
    return {
      year: from, held_on: day(p.held_on), kind: p.kind, round: p.round, overall: p.overall, team: p.team_id, from_team: p.from_team,
      player_id: rows.length ? id : null, name: p.name, position: p.position, school: p.school, signed,
      war: two(rows.reduce((a, r) => a + r[2], 0)), war_team: two(warAt(rows, mine, p.team_id, from, day(p.held_on))),
      last_team: lastTeam(rows, mine, p.now_team),
    };
  });
}

/** 거래 목록입니다. net 은 구단마다 받은 것의 WAR 에서 보낸 것의 WAR 을 뺀 값이고, 적용 시즌이 끝나지 않았으면 null 입니다. */
export function dealsOf({ season, war, deals, items }) {
  const ix = indexWar(war), when = new Map(deals.map((d) => [Number(d.deal_id), day(d.announced)]));
  const dateOf = (i) => day(i.announced) || when.get(Number(i.deal_id));
  const by = indexMoves(items.filter((i) => i.item === '선수' && i.player_id !== null).map((i) => ({ ...i, date: dateOf(i) })));
  const warOf = (id, team, start, since) => (id === null ? 0 : warAt(ix.get(Number(id)) || NONE, by.get(Number(id)) || NONE, team, start, since));
  const group = new Map(deals.map((d) => [Number(d.deal_id), []]));
  for (const i of items) group.get(Number(i.deal_id)).push(i);
  return deals.map((d) => {
    const start = Number(d.season), played = start <= season, net = {};
    const list = group.get(Number(d.deal_id)).map((i) => {
      let v = null;
      if (played && i.item === '선수') v = warOf(i.player_id, i.to_team, start, dateOf(i));
      // 지명권은 받은 구단이 직접 썼을 때만 셉니다. 다시 넘긴 지명권은 실제로 쓴 구단의 거래에 들어갑니다.
      if (played && i.item === '지명권' && i.pick_team === i.to_team && Number(i.pick_year) <= season) {
        v = Number(i.pick_signed) === 1 ? warOf(i.pick_player_id, i.to_team, Number(i.pick_year), day(i.pick_held_on)) : 0;
      }
      if (played) { net[i.to_team] = (net[i.to_team] || 0) + (v || 0); net[i.from_team] = (net[i.from_team] || 0) - (v || 0); }
      return {
        item: i.item, role: i.role, from: i.from_team, to: i.to_team, player_id: i.player_id !== null && ix.has(Number(i.player_id)) ? Number(i.player_id) : null,
        name: i.name, position: i.position, pick_year: i.pick_year, pick_round: i.pick_round, pick_owner: i.pick_owner, pick_player: i.pick_player, pick_team: i.pick_team,
        amount: i.amount_manwon === null ? null : Number(i.amount_manwon), announced: dateOf(i), source_url: i.source_url, war: two(v),
      };
    });
    return {
      deal_id: Number(d.deal_id), kind: d.kind, season: start, announced: day(d.announced), note: d.note, source_url: d.source_url, played,
      items: list, net: played ? Object.fromEntries(Object.entries(net).map(([t, v]) => [t, two(v)])) : null,
    };
  });
}

const rowsOf = (db, [c, from, order]) => jsonRowsOnce(db, c, from, [], order);
const warText = async (db, ids) => ((await db.prepare(warSql(ids)).first()) || {}).j;
async function finished(db) {
  const top = await db.prepare('SELECT MAX(season) AS s FROM player_war_team_season').first();
  return lastFinished(top && top.s ? Number(top.s) : null, kstToday());
}

export async function draft(request, env) {
  try {
    const db = env.MYSQL;
    const [season, picks, moves, war] = await Promise.all([finished(db), rowsOf(db, PICKS), rowsOf(db, MOVES), warText(db, DRAFT_IDS)]);
    const list = season ? draftOf({ picks, moves, war }) : [];
    // 1,100줄에 칸 이름을 되풀이하면 응답 글자를 만드는 CPU 가 두 배로 듭니다. 이름은 한 번만 보내고 화면이 다시 붙입니다.
    return json({ season, years: [...new Set(list.map((p) => p.year))].filter((y) => y <= season), keys: Object.keys(list[0] || {}), picks: list.map((p) => Object.values(p)) });
  } catch (err) {
    return dbError(err);
  }
}

export async function rosterDeals(request, env) {
  try {
    const db = env.MYSQL;
    const [season, deals, items, war] = await Promise.all([finished(db), rowsOf(db, DEALS), rowsOf(db, ITEMS), warText(db, DEAL_IDS)]);
    return json({ season, deals: season ? dealsOf({ season, deals, items, war }) : [] });
  } catch (err) {
    return dbError(err);
  }
}
```

```javascript edit=src/index.js
<<<<
import { depthChart } from './routes/depthchart.js';
====
import { depthChart } from './routes/depthchart.js';
import { draft, rosterDeals } from './routes/draftmoves.js';
>>>>
<<<<
router.add('GET', '/stats/depth_chart', depthChart);
====
router.add('GET', '/stats/depth_chart', depthChart);
// 신인지명과 이적. 손 입력 표와 구단별 WAR 표를 읽어 요청 때 계산합니다.
router.add('GET', '/stats/draft', draft);
router.add('GET', '/stats/roster_deals', rosterDeals);
>>>>
```

- [ ] **Step 4: 통과 확인**

Run: `node --test test/draftmoves.test.js`
Expected: `pass 13`, `fail 0`

- [ ] **Step 5: 운영 자료로 확인(읽기만)**

3307이 비었는지 먼저 봅니다. 질의는 읽기 전용이고 하나가 10초를 넘으면 멈춥니다. `C:/tmp/bstats27`의 스크립트는 `repo/src/routes/draftmoves.js`를 읽으므로 저장소의 파일과 같은지부터 봅니다.

```bash
diff --strip-trailing-cr src/routes/draftmoves.js C:/tmp/bstats27/repo/src/routes/draftmoves.js && cd C:/tmp/bstats27 && node sql_dump.mjs && py -X utf8 sql_run.py && node sql_cmp.mjs
```

Expected: 두 줄 모두 '운영 자료의 응답이 파일로 계산한 응답과 같습니다', `경고 0`

- [ ] **Step 6: 계보와 커밋**

```bash
py -X utf8 scripts/build_lineage.py && node --test test/draftmoves.test.js test/forecast.test.js && git diff --stat
git add src/routes/draftmoves.js src/index.js test/draftmoves.test.js dashboard_js/data/table_lineage.json
git -c user.name=Seunggon-Kim -c user.email=wk120481@gmail.com commit -m "feat: add draft and roster deals API" -m "Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>"
```

---

### Task 2: 화면 글(세 파일)과 스타일

**Files:**
- Create: `dashboard_js/js/team-stats/draft.js`, `deals.js`, `timeline.js`, `test/draftmoves_view.test.js`
- Modify: `dashboard_js/css/stats.css`

**Interfaces:**
- Consumes: Task 1의 두 응답, `TeamStats.table.esc`·`sortRows`(`js/stats/table.js`)
- Produces(Task 3이 씁니다):
  - `TeamStats.draft.load(base, old, fetchImpl)` → `{ ok, draft: { ok, data | error }, deals: { ok, data | error } }`. `old`에 받아 둔 쪽은 다시 받지 않습니다.
  - `TeamStats.draft.html(c, st)`, `teams(c)`, `teamOf(c, st)`, `TIPS`, `CAVEAT`
  - 상태 `st`: `dview`(`cmp`·`team`·`line`), `team`, `year`(숫자나 null), `mk`(`''`·`draft`·`trade`·`second`·`fa`), `sort`, `dir`, `all`
  - 누를 자리: `[data-team]`, `[data-mk]`, `[data-all]`, `th.sortable[data-key]`

- [ ] **Step 1: 실패하는 테스트 쓰기**

```javascript file=test/draftmoves_view.test.js
// 팀 통계 '지명·이적' 탭 화면(dashboard_js/js/team-stats/ 의 draft·deals·timeline.js, 2026-12-30). 이름과 기록은 지어낸 것입니다.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const ctx = vm.createContext({ console });
for (const f of ['stats/table.js', 'team-stats/draft.js', 'team-stats/deals.js', 'team-stats/timeline.js']) {
  vm.runInContext(readFileSync(`dashboard_js/js/${f}`, 'utf8'), ctx);
}
const { draft, deals, timeline } = ctx.TeamStats;
const plain = (x) => JSON.parse(JSON.stringify(x));     // vm 안에서 만든 배열은 원형이 달라 그대로 견줄 수 없습니다
const text = (h) => h.replace(/<br>/g, ' / ').replace(/<[^>]+>/g, '');
const body = (h, n = 0) => [...h.split('<tbody>')[n + 1].split('</tbody>')[0].matchAll(/<tr.*?<\/tr>/g)].map((m) => [...m[0].matchAll(/<td.*?<\/td>/g)].map((c) => text(c[0])));

const P = (team, name, war, x = {}) => ({ year: 2020, held_on: '2019-08-26', kind: '2차', round: 2, overall: 11, team, from_team: null, player_id: war === null ? null : 7,
  name, position: '투수', school: '가나고', signed: true, war: war || 0, war_team: war || 0, last_team: war === null ? null : team, ...x });
const picks = () => ({ season: 2026, years: [2019, 2020], picks: [
  P('LG', '김하나', 6), P('LG', '김두리', -1.5, { overall: 5, round: 1, war_team: 0.5, last_team: 'KT' }), P('LG', '김세찌', null, { kind: '1차', round: null, overall: null, held_on: '2019-07-01' }),
  P('KT', '이하나', 2, { year: 2019, held_on: '2018-09-10', from_team: 'NC' }), P('KT', '이두리', null, { signed: false }),
  P('KT', '이세찌', null, { year: 2027, held_on: '2026-09-21', kind: '전면' }),
] });
const I = (from, to, name, war, x = {}) => ({ item: '선수', role: null, from, to, player_id: war === null ? null : 9, name, position: '내야수', pick_year: null, pick_round: null, pick_owner: null,
  pick_player: null, pick_team: null, amount: null, announced: null, source_url: null, war, ...x });
const cash = (from, to, amount, role = null) => I(from, to, null, null, { item: '돈', role, amount });
const pickRight = (from, to, x) => I(from, to, null, 1.2, { item: '지명권', pick_year: 2022, pick_round: 3, pick_owner: from, pick_player: '박지명', pick_team: to, ...x });
const X = (kind, announced, items, net, x = {}) => ({ deal_id: 1, kind, season: 2021, announced, note: null, source_url: 'https://news.test/a?b=1&c=2', played: true, items, net, ...x });
const moves = () => ({ season: 2026, deals: [
  X('트레이드', '2021-05-12', [I('LG', 'KT', '가선수', 7), pickRight('LG', 'KT'), I('KT', 'LG', '나선수', 1.9), cash('KT', 'LG', 10000)], { KT: 6.3, LG: -6.3 }),
  X('2차드래프트', '2019-11-20', [I('NC', 'LG', '다선수', -0.5), cash('LG', 'NC', 30000)], { LG: -0.5, NC: 0.5 }, { note: '1라운드' }),
  X('FA', '2020-12-10', [I('NC', 'KT', '라선수', 8, { role: 'FA', amount: 400000 }), I('KT', 'NC', '마선수', 2.5, { role: '보상선수', announced: '2020-12-20' }), cash('KT', 'NC', 23000, '보상금')], { KT: 5.5, NC: -5.5 }),
  X('트레이드', '2026-12-21', [I('LG', 'NC', '바선수', null)], null, { season: 2027, played: false }),
] });
const both = () => ({ ok: true, draft: { ok: true, data: picks() }, deals: { ok: true, data: moves() } });
const st = (x = {}) => ({ dview: 'cmp', team: '', year: null, mk: '', sort: '', dir: '', all: false, ...x });

test('지명 성과: 구단마다 세고, 끝나지 않은 지명 연도는 뺍니다', () => {
  const rows = body(draft.html(both(), st()));
  assert.deepEqual(rows.map((r) => [r[0], r[1], r[2], r[4], r[5], r[6], r[7]]), [
    ['1', 'LG', '4.5', '6.5', '1명', '2명', '김하나 6.0 (2020 2R 11순위)'], ['2', 'KT', '2.0', '2.0', '0명', '1명', '이하나 2.0 (2019 2R 11순위)']]);
  assert.deepEqual(body(draft.html(both(), st()), 1), [['LG', '0.0', '4.5'], ['KT', '2.0', '0.0']]);
  assert.match(draft.html(both(), st()), /2027년 지명자는 아직/);
});

test('지명 성과: 정렬해도 순위 번호는 값이 높은 순서이고, 연도를 고르면 그해만 셉니다', () => {
  assert.deepEqual(body(draft.html(both(), st({ sort: 'five', dir: 'asc' }))).map((r) => r.slice(0, 2)), [['2', 'KT'], ['1', 'LG']]);
  assert.deepEqual(body(draft.html(both(), st({ year: 2019 }))).map((r) => [r[1], r[2]]), [['KT', '2.0']]);
  // 이적 표의 정렬 칸은 지명 표에 영향을 주지 않습니다.
  assert.deepEqual(body(draft.html(both(), st({ sort: 'net', dir: 'asc' }))).map((r) => r[1]), ['LG', 'KT']);
});

test('이적 손익: 종류마다 건수와 손익을 세고 모든 구단의 합은 0 입니다', () => {
  const rows = body(draft.html(both(), st()), 2);
  assert.deepEqual(rows, [
    ['1', 'KT', '+11.8', '1', '+6.3', '0', '0.0', '1', '+5.5'],
    ['2', 'NC', '-5.0', '0', '0.0', '1', '+0.5', '1', '-5.5'],
    ['3', 'LG', '-6.8', '1', '-6.3', '1', '-0.5', '0', '0.0']]);
  assert.ok(Math.abs(deals.byTeam(moves()).reduce((a, r) => a + r.net, 0)) < 1e-9);
});

const boxes = (h) => h.split('<div class="dm-deal">').slice(1).map((x) => text(x.split('<p class="sc-note">')[0]));
test('거래 상자: 손익이 큰 순서이고, 종류와 구단으로 좁힙니다', () => {
  const all = boxes(draft.html(both(), st()));
  assert.deepEqual(all, [
    'KT +6.3가선수(내야수) 7.0 / 2022년 3라운드 지명권 → 박지명 1.2트레이드 /  2021.05.12 /  기사LG -6.3나선수(내야수) 1.9 / 현금 1억 원',
    'KT +5.5라선수(내야수) 8.0 · 총액 40억 원FA /  2020.12.10 /  기사NC -5.5보상선수 마선수(내야수) 2.5 / 보상금 2억 3000만 원',
    'NC +0.5양도금 3억 원2차 드래프트 /  2019.11.20 /  기사LG -0.5다선수(내야수) -0.5']);
  assert.equal(boxes(draft.html(both(), st({ mk: 'fa' }))).length, 1);
  assert.equal(boxes(draft.html(both(), st({ team: 'LG' }))).length, 2);
  assert.match(draft.html(both(), st({ mk: 'second', team: 'KT' })), /조건에 맞는 거래가 없습니다/);
});

test('거래 상자: 세 구단 거래, 다시 넘긴 지명권, 받은 것이 없는 구단', () => {
  const c = both();
  c.deals.data.deals = [X('트레이드', '2021-05-12', [I('LG', 'KT', '가선수', 3), I('KT', 'NC', '나선수', 1), pickRight('NC', 'KT', { pick_team: 'SSG', war: null })], { KT: 2, NC: 1, LG: -3 })];
  const [b] = boxes(draft.html(c, st()));
  assert.match(b, /^KT \+2\.0가선수\(내야수\) 3\.0 \/ 2022년 3라운드 지명권 → SSG에 다시 넘김/);
  assert.match(b, /LG -3\.0받은 것 없음NC \+1\.0나선수/);
  assert.match(text(timeline.html(c, st())), /가선수\(LG → KT\), 나선수\(KT → NC\)/);
});

test('구단별 이력: 요약, 지명 순서, 지명권·입단·1군 기록 표시', () => {
  const h = draft.html(both(), st({ dview: 'team', team: 'LG' }));
  assert.deepEqual([...h.matchAll(/<div class="sc-kpi">(.*?)<\/div>/g)].map((m) => text(m[1])), ['지명 통산 WAR4.5', '지명 구단 WAR6.5', 'WAR 5 이상1명', '이적 손익-6.8']);
  assert.deepEqual(body(h).map((r) => [r[0], r[1], r[4], r[5], r[6]]), [
    ['1차', '김세찌', '-', '-', '-'], ['1R 5순위', '김두리', '-1.5', '0.5', 'KT'], ['2R 11순위', '김하나', '6.0', '6.0', 'LG']]);
  assert.ok(!/href[^>]*>김세찌/.test(h) && /href="player-analytics\?id=7">김하나/.test(h));
  const kt = draft.html(both(), st({ dview: 'team', team: 'KT' }));
  assert.match(text(kt), /2027년 신인지명아직 1군 기록 없음/);
  assert.match(text(kt), /이하나NC 지명권/);
  assert.match(text(kt), /이두리입단하지 않음/);
  assert.match(kt, /<details class="dm-det" open><summary>2020년/);
});

test('구단별 이력: 구단을 고르지 않았거나 없는 이름이면 목록의 첫 구단입니다', () => {
  assert.deepEqual(plain(draft.teams(both())), ['KT', 'LG', 'NC']);
  assert.equal(draft.teamOf(both(), st()), 'KT');
  assert.equal(draft.teamOf(both(), st({ team: '없음' })), 'KT');
  assert.match(draft.html(both(), st({ dview: 'team' })), /KT 신인지명/);
});

const lines = (h) => [...h.matchAll(/<div class="dm-ev">(.*?)<\/div><\/div>/g)].map((m) => text(m[1]));
test('연표: 새로운 일부터, 보상선수는 발표한 날에 따로 적습니다', () => {
  const l = lines(timeline.html(both(), st({ all: true })));
  assert.deepEqual(l.map((x) => x.slice(0, 5)), ['12.21', '09.21', '05.12', '12.20', '12.10', '11.20', '08.26', '07.01', '09.10']);
  assert.equal(l[0], '12.21트레이드바선수 LG → NC2027시즌부터 적용 · 아직 기록 없음 · 기사');
  assert.equal(l[2], '05.12트레이드가선수·2022년 3라운드 지명권(박지명)(LG) ↔ 나선수·현금 1억 원(KT)손익 KT +6.3 · LG -6.3 · 기사');
  assert.equal(l[3], '12.20보상선수마선수 KT → NC라선수 FA 보상 · 기사');
  assert.equal(l[4], '12.10FA라선수 NC → KT총액 40억 원 · 보상금 2억 3000만 원 · 손익 KT +5.5 · NC -5.5 · 기사');
  assert.match(l[6], /2020년 신인 2차 지명 3명/);
  assert.match(l[6], /통산 WAR 상위: 김하나\(LG\) 6\.0$/);
});

test('연표: 최근 세 해만 보이다가 모두 보고, 구단과 종류로 좁힙니다', () => {
  const years = (x) => [...timeline.html(both(), st(x)).matchAll(/<h4>(\d+)<\/h4>/g)].map((m) => m[1]);
  assert.deepEqual(years({}), ['2026', '2021', '2020']);
  assert.match(timeline.html(both(), st()), /data-all="1">2018년까지 모두 보기/);
  assert.deepEqual(years({ all: true }), ['2026', '2021', '2020', '2019', '2018']);
  assert.deepEqual(years({ mk: 'second' }), ['2019']);
  assert.deepEqual(lines(timeline.html(both(), st({ team: 'NC', all: true }))).map((x) => x.slice(5, 9)), ['트레이드', '보상선수', 'FA라선', '2차 드']);
  assert.match(timeline.html(both(), st({ team: '없음' })), /조건에 맞는 지명이나 이적이 없습니다/);
});

test('한쪽 주소만 실패하면 그 카드에만 적고, 다시 받을 때 받은 쪽은 두 번 받지 않습니다', async () => {
  const wire = { season: 2026, years: [2020], keys: ['year', 'team', 'war'], picks: [[2020, 'LG', 1.5]] }, called = [];
  const net = (bad) => async (url) => { called.push(url.split('/').pop()); const k = url.endsWith('draft') ? wire : moves(); return url.endsWith(bad) ? { ok: false, status: 503 } : { ok: true, json: async () => plain(k) }; };
  const first = await draft.load('b', null, net('deals'));
  assert.deepEqual([first.ok, first.draft.ok, first.deals.error], [false, true, 'HTTP 503']);
  assert.deepEqual(plain(first.draft.data.picks), [{ year: 2020, team: 'LG', war: 1.5 }]);
  const again = await draft.load('b', first, net('없음'));
  assert.deepEqual([again.ok, called], [true, ['draft', 'roster_deals', 'roster_deals']]);

  const c = both();
  c.deals = { ok: false, error: 'x' };
  for (const dview of ['cmp', 'team', 'line']) assert.equal((draft.html(c, st({ dview })).match(/이적 자료를 불러오지 못했습니다/g) || []).length, 1, dview);
  assert.match(draft.html(c, st()), /지명 연도별 통산 WAR/);
  const d = both();
  d.draft = { ok: false, error: 'x' };
  for (const dview of ['cmp', 'team', 'line']) assert.equal((draft.html(d, st({ dview })).match(/신인지명 자료를 불러오지 못했습니다/g) || []).length, 1, dview);
  assert.match(draft.html(d, st()), /손익이 컸던 거래/);
  assert.deepEqual((await draft.load('b', null, async () => ({ ok: true, json: async () => ({}) }))).draft.error, '응답 모양이 다릅니다');
});

test('글자는 바꿔 적고, http 가 아닌 출처는 링크로 만들지 않습니다', () => {
  const c = both();
  c.deals.data.deals = [X('트레이드', '2021-05-12', [I('LG', 'KT', '<b>가</b>', 7)], { KT: 7, LG: -7 }, { source_url: 'javascript:alert(1)' })];
  for (const dview of ['cmp', 'line']) {
    const h = draft.html(c, st({ dview }));
    assert.ok(!h.includes('<b>가</b>') && !h.includes('javascript:'), dview);
  }
});

test('금액과 도움말', () => {
  assert.deepEqual([30000, 23000, 5000, 0].map(deals.won), ['3억 원', '2억 3000만 원', '5000만 원', '0 원']);
  for (const [k, t] of Object.entries(draft.TIPS)) assert.ok(t.html || (t.label && t.desc), k);
  const used = new Set([...`${draft.html(both(), st())}`.matchAll(/data-tip="(\w+)"/g)].map((m) => m[1]));
  for (const k of used) assert.ok(draft.TIPS[k], k);
});
```

- [ ] **Step 2: 실패 확인**

Run: `node --test test/draftmoves_view.test.js`
Expected: `ENOENT ... draft.js` 로 실패합니다.

- [ ] **Step 3: 구현**

```javascript file=dashboard_js/js/team-stats/draft.js
/*
 * 팀 통계 '지명·이적' 탭입니다(2026-12-30). 자료 받기, 지명 성과 카드, 구단별 이력의 지명 명단을 맡고 세 보기를 조립합니다.
 * 이적은 deals.js, 연표는 timeline.js 가 합니다. 상태와 이벤트는 page.js 가 맡습니다. table.js 가 먼저 로드되어야 합니다.
 *
 * 자료는 GET /stats/draft 와 /stats/roster_deals 입니다. 한쪽을 못 받으면 그 카드에만 적습니다.
 *   상태: dview(cmp·team·line), team, year(지명 연도), mk(이동 종류), sort·dir, all(연표 모두 보기)
 */
(function (root) {
  'use strict';
  const TS = root.TeamStats = root.TeamStats || {};
  const esc = s => TS.table.esc(s);

  /** 소수 첫째 자리입니다. 0 으로 반올림되면 부호를 뗍니다. */
  function n1(v, signed) {
    const t = Math.abs(v).toFixed(1);
    return `${t === '0.0' ? '' : v < 0 ? '-' : signed ? '+' : ''}${t}`;
  }
  const tone = v => (n1(v) === '0.0' ? '' : v > 0 ? 'sc-pos' : 'sc-neg');
  const sum = (rows, k) => rows.reduce((a, r) => a + r[k], 0);
  const link = (id, name) => (id ? `<a class="player-link" href="player-analytics?id=${encodeURIComponent(id)}">${esc(name)}</a>` : esc(name));
  const teamBtn = t => `<button type="button" class="dm-team" data-team="${esc(t)}">${esc(t)}</button>`;

  const HELP = {
    draft: ['지명 성과를 계산하는 방법', [
      '통산 WAR은 지명된 선수가 지금까지 1군에서 낸 WAR을 모두 더한 값입니다. 다른 구단으로 옮긴 뒤의 WAR도 들어갑니다. 입단하지 않았거나 1군 기록이 없는 선수는 0으로 셉니다.',
      '지명 구단 WAR은 지명한 구단을 떠날 때까지 낸 WAR입니다. 돌아와서 낸 WAR은 넣지 않습니다. 떠난 뒤에 마이너스를 기록한 선수가 있으면 통산 WAR보다 클 수 있습니다.',
      '넘겨받은 지명권으로 뽑은 선수는 실제로 뽑은 구단에 넣습니다.',
      'WAR에는 수비가 들어 있지 않습니다. 신인을 많이 기용한 구단은 마이너스 WAR이 쌓여 낮게 나올 수 있습니다.',
      '최근에 지명된 선수는 뛴 시즌이 적어 낮게 나옵니다. 지명 순서가 앞선 구단이 유리한 점은 보정하지 않았습니다.',
      '2022년까지는 연고 지역에서 한 명씩 먼저 뽑는 1차 지명이 있었고, 2023년부터는 모두 전면 드래프트로 뽑습니다.',
    ]],
    deals: ['이적 손익을 계산하는 방법', [
      '받은 것의 WAR에서 보낸 것의 WAR을 뺍니다. 선수는 받은 구단에서 떠날 때까지 낸 WAR을 셉니다. 두 구단의 거래라면 한쪽이 얻은 만큼 다른 쪽이 잃습니다.',
      '지명권은 그 지명권으로 뽑은 선수가 받은 구단에서 낸 WAR로 셉니다.',
      'FA로 선수를 내준 구단은 그 선수가 새 구단에서 낸 WAR만큼 마이너스이고, 보상선수가 낸 WAR만큼 다시 더해집니다.',
      '현금, 보상금, 양도금은 손익에 넣지 않습니다.',
      '첫 시즌이 아직 끝나지 않은 거래는 손익과 건수에서 뺍니다.',
      'WAR에는 수비가 들어 있지 않습니다.',
    ]],
  };
  const helpHtml = ([title, list]) => ({ html: `<b>${title}</b><ul class="pv-help">${list.map(x => `<li>${x}</li>`).join('')}</ul>` });
  const TIPS = {
    draft: helpHtml(HELP.draft),
    deals: helpHtml(HELP.deals),
    war: { label: '통산 WAR', desc: '지명된 선수가 지금까지 1군에서 낸 WAR의 합입니다. 옮긴 뒤의 WAR도 들어갑니다.' },
    own: { label: '지명 구단 WAR', desc: '지명한 구단을 떠날 때까지 낸 WAR의 합입니다.' },
    five: { label: 'WAR 5 이상', desc: '통산 WAR이 5 이상인 지명자 수입니다.' },
    played: { label: '1군 출전', desc: '지명 뒤 1군 기록이 한 번이라도 있는 선수 수입니다.' },
    net: { label: '손익 합계', desc: '트레이드, 2차 드래프트, FA의 손익을 더한 값입니다. 모든 구단을 더하면 0입니다.' },
  };
  const CAVEAT = '지명과 이적은 2018년 신인지명과 2018시즌에 적용된 이적부터 언론 기사로 하나씩 확인해 넣었습니다. 외국인 선수의 계약과 방출은 넣지 않았습니다. WAR은 수비를 뺀 값이고 정규시즌 기록만 셉니다.';

  function card(title, tip, body) {
    return `<div class="card ts-card"><div class="card-header"><div class="ts-head"><h3 class="card-title">${title}</h3>`
      + `<button type="button" class="fc-help" data-tip="${tip}" aria-label="${HELP[tip][0]}">?</button></div></div><div class="card-body">${body}</div></div>`;
  }
  const failed = what => `<p class="text-muted">${what} 자료를 불러오지 못했습니다.</p>`;

  /** 정렬 칸 머리입니다. cur 는 지금 정렬 { key, dir } 입니다. */
  function th(cur, key, label, tip, cls) {
    const on = cur.key === key, text = tip ? `<span class="ts-term" data-tip="${tip}">${label}</span>` : label;
    return `<th class="sortable${on ? ' sorted' : ''}${cls ? ' ' + cls : ''}" data-key="${key}">${text}${on ? `<span class="sort-ind">${cur.dir === 'asc' ? '▲' : '▼'}</span>` : ''}</th>`;
  }
  /** 주소의 정렬이 이 표의 칸이면 그 칸, 아니면 표의 기본 칸입니다. 두 표의 칸 이름이 겹치지 않아 주소 하나로 나눠 씁니다. */
  function sortOf(st, keys) {
    return keys.includes(st.sort) ? { key: st.sort, dir: st.dir || 'desc' } : { key: keys[0], dir: 'desc' };
  }
  /** 정렬한 줄에 순위를 붙입니다. 순위는 값이 높은 순서이고, 낮은 순으로 정렬해도 같습니다. */
  function ranked(rows, cur) {
    const no = new Map(TS.table.sortRows(rows, cur.key, 'desc').map((r, i) => [r, i + 1]));
    return TS.table.sortRows(rows, cur.key, cur.dir).map(r => ({ r, no: no.get(r) }));
  }

  // ---- 지명 ----
  const KEYS = ['war', 'own', 'five', 'played'];
  const pickName = p => (p.kind === '1차' ? '1차' : `${p.round}R ${p.overall}순위`);
  const order = (a, b) => (a.kind === '1차' ? 0 : a.overall) - (b.kind === '1차' ? 0 : b.overall);
  const best = rows => rows.filter(p => p.last_team).reduce((a, p) => (!a || p.war > a.war ? p : a), null);

  /** 구단마다 센 지명 성과입니다. year 가 있으면 그 지명 연도만 셉니다. */
  function byTeam(d, year) {
    const years = year ? [year] : d.years, map = new Map();
    d.picks.forEach(function (p) {
      if (!years.includes(p.year)) return;
      if (map.has(p.team)) map.get(p.team).push(p); else map.set(p.team, [p]);
    });
    return [...map].map(([team, rows]) => ({
      team, rows, war: sum(rows, 'war'), own: sum(rows, 'war_team'), five: rows.filter(p => p.war >= 5).length,
      played: rows.filter(p => p.last_team).length, best: best(rows),
    }));
  }

  function draftCard(d, st) {
    const cur = sortOf(st, KEYS), rows = ranked(byTeam(d, st.year), cur), max = Math.max(...rows.map(x => x.r.war), 0.1);
    const span = st.year ? `${st.year}` : `${d.years[0]}~${d.years[d.years.length - 1]}`, on = t => (t === st.team ? ' class="dm-on"' : '');
    let h = `<p class="ts-lead">${span}년 지명자가 지금까지 1군에서 낸 WAR의 합입니다. 구단을 누르면 지명 명단이 열립니다.</p>`
      + `<div class="table-container ts-wrap"><table class="table ts-table dm-table"><thead><tr><th class="ts-rank">#</th><th class="ts-team">구단</th>${th(cur, 'war', '통산 WAR', 'war')}<th class="dm-bar"></th>`
      + `${th(cur, 'own', '지명 구단 WAR', 'own')}${th(cur, 'five', 'WAR 5 이상', 'five')}${th(cur, 'played', '1군 출전', 'played')}<th class="sc-left">가장 높은 선수</th></tr></thead><tbody>`;
    rows.forEach(function ({ r, no }) {
      const b = r.best;
      h += `<tr${on(r.team)}><td class="ts-rank">${no}</td><td class="ts-team">${teamBtn(r.team)}</td><td><b>${n1(r.war)}</b></td>`
        + `<td class="dm-bar"><i style="width:${(Math.max(r.war, 0) / max * 100).toFixed(1)}%"></i></td><td>${n1(r.own)}</td><td>${r.five}명</td><td>${r.played}명</td>`
        + `<td class="sc-left">${b ? `${link(b.player_id, b.name)} ${n1(b.war)} <span class="text-muted">(${b.year} ${pickName(b)})</span>` : '-'}</td></tr>`;
    });
    h += '</tbody></table></div><h4 class="dm-sub">지명 연도별 통산 WAR</h4>'
      + `<div class="table-container ts-wrap"><table class="table ts-table dm-grid"><thead><tr><th class="ts-team">구단</th>${d.years.map(y => `<th>${y}</th>`).join('')}</tr></thead><tbody>`;
    rows.forEach(function ({ r }) {
      h += `<tr${on(r.team)}><td class="ts-team">${teamBtn(r.team)}</td>`;
      d.years.forEach(function (y) {
        const w = sum(d.picks.filter(p => p.year === y && p.team === r.team), 'war');
        h += `<td class="${w >= 20 ? 'ts-up3' : w >= 10 ? 'ts-up2' : w >= 4 ? 'ts-up1' : ''}">${n1(w)}</td>`;
      });
      h += '</tr>';
    });
    const later = [...new Set(d.picks.map(p => p.year))].filter(y => !d.years.includes(y));
    return card('신인지명 성과', 'draft', h + '</tbody></table></div><p class="sc-note">색이 진할수록 WAR이 높습니다(4 이상, 10 이상, 20 이상).'
      + `${later.length ? ` ${later.join('·')}년 지명자는 아직 1군에서 뛸 기회가 없어 순위에서 뺐습니다.` : ''}</p>`);
  }

  const COLS = '<thead><tr><th class="sc-left">지명</th><th class="sc-left">선수</th><th class="sc-left dm-wide">포지션</th><th class="sc-left dm-wide">학교</th>'
    + '<th>통산 WAR</th><th>지명 구단 WAR</th><th class="sc-left">마지막 1군 구단</th></tr></thead>';
  /** 한 구단의 한 해 지명 명단입니다. */
  function pickTable(rows) {
    const tag = p => (p.from_team ? `<span class="sc-tag">${esc(p.from_team)} 지명권</span>` : '') + (p.signed ? '' : '<span class="sc-tag">입단하지 않음</span>');
    return `<div class="table-container ts-wrap"><table class="table ts-table dm-table dm-picks">${COLS}<tbody>${rows.slice().sort(order).map(p => `<tr><td class="sc-left">${pickName(p)}</td>`
      + `<td class="sc-left">${link(p.player_id, p.name)}${tag(p)}</td><td class="sc-left dm-wide">${esc(p.position || '-')}</td><td class="sc-left dm-wide">${esc(p.school || '-')}</td>`
      + (p.last_team ? `<td><b>${n1(p.war)}</b></td><td>${n1(p.war_team)}</td><td class="sc-left">${esc(p.last_team)}</td>` : '<td>-</td><td>-</td><td class="sc-left">-</td>') + '</tr>').join('')}</tbody></table></div>`;
  }

  function teamCard(d, net, team) {
    const mine = d.picks.filter(p => p.team === team), all = byTeam(d).find(r => r.team === team) || { war: 0, own: 0, five: 0 };
    const kpi = (label, v, cls) => `<div class="sc-kpi"><span>${label}</span><b${cls ? ` class="${cls}"` : ''}>${v}</b></div>`;
    let h = `<div class="sc-kpis">${kpi('지명 통산 WAR', n1(all.war))}${kpi('지명 구단 WAR', n1(all.own))}${kpi('WAR 5 이상', `${all.five}명`)}${kpi('이적 손익', net === null ? '-' : n1(net, true), net === null ? '' : tone(net))}</div>`;
    [...new Set(mine.map(p => p.year))].sort((a, b) => b - a).forEach(function (y) {
      const rows = mine.filter(p => p.year === y), b = best(rows), done = d.years.includes(y);
      h += `<details class="dm-det"${y === d.years[d.years.length - 1] ? ' open' : ''}><summary>${y}년 신인지명<span>${done ? `통산 WAR ${n1(sum(rows, 'war'))}${b && b.war >= 1 ? ` · ${esc(b.name)} ${n1(b.war)}` : ''}` : '아직 1군 기록 없음'}</span></summary>${pickTable(rows)}</details>`;
    });
    return card(`${esc(team)} 신인지명`, 'draft', `${h}<p class="sc-note">1군 기록이 없는 선수는 '-'로 적었습니다.</p>`);
  }

  // ---- 조립 ----
  /** 자료에 나오는 구단입니다. 한쪽만 받았으면 받은 쪽에서 셉니다. */
  function teams(c) {
    const a = c.draft.ok ? c.draft.data.picks.map(p => p.team) : [], b = c.deals.ok ? c.deals.data.deals.flatMap(d => d.items.map(i => i.to)) : [];
    return [...new Set([...a, ...b])].sort((x, y) => x.localeCompare(y, 'ko'));
  }
  /** 구단별 이력에서 볼 구단입니다. 고르지 않았거나 없는 이름이면 목록의 첫 구단입니다. */
  function teamOf(c, st) {
    const list = teams(c);
    return list.includes(st.team) ? st.team : list[0] || '';
  }

  function html(c, st) {
    const D = TS.deals, pick = c.draft, deal = c.deals, no = (t, tip, what) => card(t, tip, failed(what));
    if (st.dview === 'line') return card('지명·이적 연표', 'deals', (pick.ok ? '' : failed('신인지명')) + (deal.ok ? '' : failed('이적')) + TS.timeline.html(c, st));
    if (st.dview === 'team') {
      const team = teamOf(c, st);
      return (pick.ok ? teamCard(pick.data, deal.ok ? D.netOf(deal.data, team) : null, team) : no(`${esc(team)} 신인지명`, 'draft', '신인지명'))
        + (deal.ok ? card(`${esc(team)} 이적`, 'deals', TS.timeline.moves(deal.data, team, st.all)) : no(`${esc(team)} 이적`, 'deals', '이적'));
    }
    return (pick.ok ? draftCard(pick.data, st) : no('신인지명 성과', 'draft', '신인지명')) + (deal.ok ? D.html(deal.data, st) : no('이적 손익', 'deals', '이적'));
  }

  async function get(f, url, shape) {
    try {
      const res = await f(url);
      if (!res.ok) return { ok: false, error: `HTTP ${res.status}` };
      const data = await res.json();
      return shape(data) ? { ok: true, data } : { ok: false, error: '응답 모양이 다릅니다' };
    } catch (e) {
      return { ok: false, error: String((e && e.message) || e) };
    }
  }
  /** 두 주소를 받습니다. old 에 이미 받은 것이 있으면 못 받은 쪽만 다시 받습니다. */
  async function load(base, old, fetchImpl) {
    const f = fetchImpl || root.fetch.bind(root), keep = k => old && old[k] && old[k].ok && old[k];
    const [draft, deals] = await Promise.all([
      keep('draft') || get(f, `${base}/stats/draft`, d => d && Array.isArray(d.picks) && Array.isArray(d.keys)).then(function (r) {
        // 지명자는 칸 이름을 한 번만 보내는 배열로 옵니다(Worker CPU). 여기서 이름을 붙입니다.
        if (r.ok) r.data.picks = r.data.picks.map(v => Object.fromEntries(r.data.keys.map((k, i) => [k, v[i]])));
        return r;
      }),
      keep('deals') || get(f, `${base}/stats/roster_deals`, d => d && Array.isArray(d.deals)),
    ]);
    return { ok: draft.ok && deals.ok, draft, deals };
  }

  const api = { load, html, teams, teamOf, byTeam, card, th, sortOf, ranked, n1, tone, link, teamBtn, pickName, pickTable, TIPS, CAVEAT };
  TS.draft = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
```

```javascript file=dashboard_js/js/team-stats/deals.js
/*
 * 팀 통계 '지명·이적' 탭의 이적 손익 카드와 거래 상자입니다(2026-12-30). HTML 문자열만 만듭니다.
 * draft.js 의 공용 함수(card·th·n1 등)를 부를 때 찾으므로 로드 순서는 상관없습니다.
 */
(function (root) {
  'use strict';
  const TS = root.TeamStats = root.TeamStats || {};
  const esc = s => TS.table.esc(s);
  const TOP = 5;
  // 주소에 쓰는 이름 → [자료의 종류, 화면 이름]
  const KIND = { trade: ['트레이드', '트레이드'], second: ['2차드래프트', '2차 드래프트'], fa: ['FA', 'FA·보상선수'] };
  const KEYS = ['net', 'trade', 'second', 'fa'];

  /** 만원 → '3억 원', '2억 3000만 원', '5000만 원' */
  function won(v) {
    const a = Math.floor(v / 10000), b = v % 10000;
    return `${[a ? `${a}억` : '', b ? `${b}만` : ''].filter(Boolean).join(' ') || '0'} 원`;
  }
  const dot = d => d.replace(/-/g, '.');
  const sideTeams = d => [...new Set(d.items.flatMap(i => [i.to, i.from]))];

  /** 구단마다 센 손익과 건수입니다. 적용 시즌이 끝난 거래만 셉니다. */
  function byTeam(d) {
    const map = new Map();
    d.deals.filter(x => x.played).forEach(function (x) {
      const k = Object.keys(KIND).find(key => KIND[key][0] === x.kind);
      Object.entries(x.net).forEach(function ([team, v]) {
        if (!map.has(team)) map.set(team, { team, net: 0, trade: 0, second: 0, fa: 0, n: { trade: 0, second: 0, fa: 0 } });
        const r = map.get(team);
        r.net += v;
        r[k] += v;
        r.n[k] += 1;
      });
    });
    return [...map.values()];
  }
  function netOf(d, team) {
    const r = byTeam(d).find(x => x.team === team);
    return r ? r.net : 0;
  }

  /** 오간 것 하나의 글입니다. withWar 이면 받은 구단에서 낸 WAR 을 붙입니다. */
  function itemText(d, i, withWar) {
    const war = withWar && i.war !== null ? ` ${TS.draft.n1(i.war)}` : '';
    if (i.item === '돈') return `${i.role || (d.kind === '2차드래프트' ? '양도금' : '현금')}${i.amount === null ? '(금액 비공개)' : ` ${won(i.amount)}`}`;
    if (i.item === '지명권') {
      const got = !i.pick_player ? '' : i.pick_team === i.to ? ` → ${esc(i.pick_player)}${war}` : ` → ${esc(i.pick_team)}에 다시 넘김`;
      return `${i.pick_year}년 ${i.pick_round}라운드 지명권${withWar || !got ? got : `(${esc(i.pick_player)})`}`;
    }
    const pos = withWar && i.position ? `(${esc(i.position)})` : '';
    return `${i.role === '보상선수' && withWar ? '보상선수 ' : ''}${TS.draft.link(i.player_id, i.name)}${pos}${war}${withWar && i.role === 'FA' && i.amount !== null ? ` · 총액 ${won(i.amount)}` : ''}`;
  }

  /** 거래 상자입니다. 손익이 큰 구단이 왼쪽이고, 구단마다 받은 것을 적습니다. */
  function box(d) {
    const D = TS.draft, list = sideTeams(d).sort((a, b) => d.net[b] - d.net[a]);
    const side = (t, cls) => `<div class="${cls}"><b>${D.teamBtn(t)} <span class="${D.tone(d.net[t])}">${D.n1(d.net[t], true)}</span></b>`
      + `<p>${d.items.filter(i => i.to === t).map(i => itemText(d, i, true)).join('<br>') || '받은 것 없음'}</p></div>`;
    const url = /^https?:\/\//.test(d.source_url || '') ? `<br> <a class="dm-src" href="${esc(d.source_url)}" target="_blank" rel="noopener">기사</a>` : '';
    return `<div class="dm-deal">${side(list[0], 'dm-l')}<div class="dm-mid">${d.kind === '2차드래프트' ? '2차 드래프트' : d.kind}<br> ${dot(d.announced)}${url}</div>${side(list[list.length - 1], 'dm-r')}`
      + `${list.slice(1, -1).map(t => side(t, 'dm-3')).join('')}</div>`;
  }

  function html(d, st) {
    const D = TS.draft, cur = D.sortOf(st, KEYS), cell = v => `<td class="${D.tone(v)}">${D.n1(v, true)}</td>`, kind = KIND[st.mk] ? st.mk : '';
    let h = '<p class="ts-lead">받은 선수가 새 구단에서 낸 WAR에서, 보낸 선수가 상대 구단에서 낸 WAR을 뺀 값입니다. 2차 드래프트와 FA도 같은 방법으로 셉니다.</p>'
      + '<div class="table-container ts-wrap"><table class="table ts-table dm-table dm-net"><thead>'
      + `<tr class="ts-colgroups"><th colspan="3"></th>${Object.values(KIND).map(k => `<th colspan="2">${k[1]}</th>`).join('')}</tr>`
      + `<tr><th class="ts-rank">#</th><th class="ts-team">구단</th>${D.th(cur, 'net', '손익 합계', 'net')}${Object.keys(KIND).map(k => `<th>건수</th>${D.th(cur, k, '손익')}`).join('')}</tr></thead><tbody>`;
    D.ranked(byTeam(d), cur).forEach(function ({ r, no }) {
      h += `<tr${r.team === st.team ? ' class="dm-on"' : ''}><td class="ts-rank">${no}</td><td class="ts-team">${D.teamBtn(r.team)}</td>${cell(r.net)}${Object.keys(KIND).map(k => `<td>${r.n[k]}</td>${cell(r[k])}`).join('')}</tr>`;
    });
    const size = x => Math.max(...Object.values(x.net).map(Math.abs));
    const top = d.deals.filter(x => x.played && (!kind || x.kind === KIND[kind][0]) && (!st.team || st.team in x.net)).sort((a, b) => size(b) - size(a)).slice(0, TOP);
    h += `</tbody></table></div><h4 class="dm-sub">${st.team ? `${esc(st.team)}의 ` : ''}손익이 컸던 거래</h4>`
      + `<div class="ts-groups">${[['', '전체'], ...Object.entries(KIND).map(([k, v]) => [k, v[1]])].map(([k, t]) => `<button type="button" class="tabbtn${k === kind ? ' active' : ''}" data-mk="${k}">${t}</button>`).join('')}</div>`
      + (top.map(box).join('') || '<p class="text-muted">조건에 맞는 거래가 없습니다.</p>')
      + '<p class="sc-note">구단마다 받은 것을 적었습니다. 선수 옆의 숫자는 그 구단에서 낸 WAR입니다. 금액은 손익에 들어 있지 않습니다.</p>';
    return D.card('이적 손익', 'deals', h);
  }

  const api = { html, byTeam, netOf, itemText, sideTeams, won, KIND };
  TS.deals = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
```

```javascript file=dashboard_js/js/team-stats/timeline.js
/*
 * 팀 통계 '지명·이적' 탭의 연표입니다(2026-12-30). 구단별 이력의 이적 목록도 같은 줄로 그립니다. HTML 문자열만 만듭니다.
 *
 * 줄 하나는 { date, type, kind, teams, main, small, list } 입니다.
 *   kind 는 고르기에 쓰는 이름(draft·trade·second·fa), list 는 눌러서 여는 명단입니다.
 */
(function (root) {
  'use strict';
  const TS = root.TeamStats = root.TeamStats || {};
  const esc = s => TS.table.esc(s);
  const TOP = 3;
  const YEARS = 3;      // 처음에는 최근 세 해만 보입니다
  const CLS = { 신인지명: 'd', '2차 드래프트': 'd', 트레이드: 't', FA: 'f', 보상선수: 'f' };

  function source(url) {
    return /^https?:\/\//.test(url || '') ? `<a class="dm-src" href="${esc(url)}" target="_blank" rel="noopener">기사</a>` : '';
  }
  const groupBy = (rows, key) => rows.reduce((m, r) => (m.has(key(r)) ? m.get(key(r)).push(r) : m.set(key(r), [r]), m), new Map());

  /** 신인지명은 하루에 한 줄입니다. 구단을 고르면 그 구단이 뽑은 선수만 셉니다. */
  function draftRows(d, team) {
    const D = TS.draft, picks = d.picks.filter(p => !team || p.team === team);
    return [...groupBy(picks, p => `${p.held_on} ${p.year} ${p.kind}`).values()].map(function (rows) {
      const p = rows[0], top = rows.filter(x => x.last_team && x.war >= 1).sort((a, b) => b.war - a.war).slice(0, TOP);
      const names = [...groupBy(rows, x => x.team)].sort((a, b) => a[0].localeCompare(b[0], 'ko'))
        .map(([t, list]) => `<li><b>${esc(t)}</b> ${list.map(x => `${D.link(x.player_id, x.name)}${x.kind === '1차' ? '' : ` ${x.overall}`}`).join(', ')}</li>`).join('');
      return {
        date: p.held_on, type: '신인지명', kind: 'draft', main: `${p.year}년 신인 ${p.kind === '전면' ? '전면 드래프트' : `${p.kind} 지명`} ${rows.length}명`,
        small: top.length ? [`통산 WAR 상위: ${top.map(x => `${esc(x.name)}${team ? '' : `(${esc(x.team)})`} ${D.n1(x.war)}`).join(', ')}`] : [],
        list: `<ul class="dm-names">${names}</ul>${p.kind === '1차' ? '' : '<p class="sc-note">이름 옆의 숫자는 전체 지명 순위입니다.</p>'}`,
      };
    });
  }

  function netText(x, team) {
    const D = TS.draft;
    if (!x.played) return `${x.season}시즌부터 적용 · 아직 기록 없음`;
    const list = team ? [team] : Object.keys(x.net).sort((a, b) => x.net[b] - x.net[a]);
    return `손익 ${list.map(t => `${team ? '' : `${esc(t)} `}<span class="${D.tone(x.net[t])}">${D.n1(x.net[t], true)}</span>`).join(' · ')}`;
  }

  /** 트레이드에서 오간 것입니다. 두 구단이면 '가(LG) ↔ 나(KT)', 셋이면 하나씩 어디서 어디로 갔는지 적습니다. */
  function tradeText(x) {
    const text = i => TS.deals.itemText(x, i, false), from = groupBy(x.items, i => i.from);
    if (TS.deals.sideTeams(x).length > 2) return x.items.map(i => `${text(i)}(${esc(i.from)} → ${esc(i.to)})`).join(', ');
    const parts = [...from].map(([t, list]) => `${list.map(text).join('·')}(${esc(t)})`);
    return parts.length > 1 ? parts.join(' ↔ ') : `${x.items.map(text).join('·')} ${esc(x.items[0].from)} → ${esc(x.items[0].to)}`;
  }

  /** 이적 줄입니다. 2차 드래프트는 하루에 한 줄, FA 의 보상선수는 발표한 날에 따로 한 줄입니다. */
  function dealRows(d, team) {
    const D = TS.draft, W = TS.deals.won, has = x => !team || x.items.some(i => i.from === team || i.to === team), out = [];
    const deals = d.deals.filter(has), move = i => `${D.link(i.player_id, i.name)} ${esc(i.from)} → ${esc(i.to)}`;
    deals.filter(x => x.kind === '트레이드').forEach(x => out.push({
      date: x.announced, type: '트레이드', kind: 'trade', main: tradeText(x), small: [x.note && esc(x.note.replace(/\.$/, '')), netText(x, team), source(x.source_url)],
    }));
    deals.filter(x => x.kind === 'FA').forEach(function (x) {
      const fa = x.items.find(i => i.role === 'FA'), money = x.items.find(i => i.item === '돈');
      out.push({
        date: x.announced, type: 'FA', kind: 'fa', main: move(fa),
        small: [x.note === '퓨처스 FA' && '퓨처스 FA', fa.amount !== null && `총액 ${W(fa.amount)}`, money && money.amount !== null && `보상금 ${W(money.amount)}`, netText(x, team), source(x.source_url)],
      });
      x.items.filter(i => i.role === '보상선수').forEach(i => out.push({
        date: i.announced, type: '보상선수', kind: 'fa', main: move(i), small: [`${esc(fa.name)} FA 보상`, source(i.source_url || x.source_url)],
      }));
    });
    groupBy(deals.filter(x => x.kind === '2차드래프트'), x => x.announced).forEach(function (list, date) {
      const net = team ? list.reduce((a, x) => a + (x.played ? x.net[team] : 0), 0) : null;
      out.push({
        date, type: '2차 드래프트', kind: 'second', main: `${date.slice(0, 4)}년 2차 드래프트 ${list.length}명 이동`,
        small: [team && list.some(x => x.played) && `손익 <span class="${D.tone(net)}">${D.n1(net, true)}</span>`],
        list: `<ul class="dm-names">${list.map(x => `<li>${move(x.items.find(i => i.item === '선수'))} <span class="text-muted">${[esc(x.note || ''), netText(x, team), source(x.source_url)].filter(Boolean).join(' · ')}</span></li>`).join('')}</ul>`,
      });
    });
    return out;
  }

  function row(e) {
    const small = (e.small || []).filter(Boolean).join(' · ');
    const main = e.list ? `<details class="dm-day"><summary>${e.main}</summary>${e.list}</details>` : e.main;
    return `<div class="dm-ev"><time datetime="${e.date}">${e.date.slice(5).replace('-', '.')}</time><span class="dm-type dm-${CLS[e.type]}">${e.type}</span><div>${main}${small ? `<small>${small}</small>` : ''}</div></div>`;
  }
  /** 새로운 일부터 해마다 묶습니다. all 이 아니면 최근 몇 해만 보이고 단추를 답니다. */
  function years(rows, all) {
    const by = groupBy(rows.slice().sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0)), e => e.date.slice(0, 4));
    const more = by.size > YEARS ? `<div class="pv-more"><button type="button" class="tabbtn" data-all="${all ? '' : '1'}">${all ? `최근 ${YEARS}년만 보기` : `${[...by.keys()].pop()}년까지 모두 보기`}</button></div>` : '';
    return [...by].slice(0, all ? by.size : YEARS).map(([y, list]) => `<div class="dm-year"><h4>${y}</h4><div>${list.map(row).join('')}</div></div>`).join('') + more || '<p class="text-muted">조건에 맞는 지명이나 이적이 없습니다.</p>';
  }

  function html(c, st) {
    const rows = [...(c.draft.ok ? draftRows(c.draft.data, st.team) : []), ...(c.deals.ok ? dealRows(c.deals.data, st.team) : [])];
    return `<p class="ts-lead">일이 있었던 날짜로 가장 새로운 것부터 보입니다. 신인지명과 2차 드래프트를 누르면 명단이 열립니다.</p>${years(rows.filter(e => !st.mk || e.kind === st.mk), st.all)}`;
  }
  const moves = (d, team, all) => `<p class="ts-lead">받은 것의 WAR에서 보낸 것의 WAR을 뺀 값이 손익입니다.</p>${years(dealRows(d, team), all)}`;

  const api = { html, moves, draftRows, dealRows };
  TS.timeline = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
```

```css edit=dashboard_js/css/stats.css
<<<<
}
/* 휴대폰에서 탭 여섯 개가 두 줄에 들어가게 합니다. */
@media (max-width: 640px) { #ts-tabs .fs-tab { padding-left: var(--sp-3); padding-right: var(--sp-3); } }
====
}
/* ===== 팀 통계 '지명·이적' 탭 ===== */
.dm > .card + .card { margin-top: var(--sp-6); }
.dm-table td, .dm-table th, .dm-grid td, .dm-grid th { white-space: nowrap; }
.dm tr.dm-on td { background: var(--bg-tertiary); }
.dm-team { font: inherit; font-weight: 600; color: inherit; background: none; border: 0; padding: 0; cursor: pointer; }
.dm-team:hover { color: var(--primary); text-decoration: underline; text-underline-offset: 2px; }
.ts-table .dm-bar { width: 22%; min-width: 120px; text-align: left; }
.dm-bar i { display: block; height: 9px; border-radius: 2px; background: #3b82f6; }
.dm-sub { font-size: 0.95rem; font-weight: 700; margin: var(--sp-6) 0 var(--sp-2); }
.ts-table.dm-grid th, .ts-table.dm-grid td { text-align: center; }
.ts-table.dm-grid th.ts-team, .ts-table.dm-grid td.ts-team { left: 0; text-align: left; }
.dm-net .ts-colgroups th { border-right: none; }
.dm-deal { display: grid; grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr); gap: var(--sp-3) var(--sp-4); align-items: center; border: 1px solid var(--border-color); border-radius: 10px; padding: var(--sp-3) var(--sp-4); margin-bottom: var(--sp-3); }
.dm-deal b { font-size: 0.95rem; }
.dm-deal p { margin: var(--sp-1) 0 0; font-size: 0.85rem; color: var(--text-secondary); word-break: keep-all; }
.dm-mid { text-align: center; font-size: 0.8rem; color: var(--text-muted); }
.dm-r { text-align: right; }
.dm-3 { grid-column: 1 / -1; border-top: 1px solid var(--border-color); padding-top: var(--sp-3); }
.dm-src { color: var(--primary); text-decoration: underline; text-underline-offset: 2px; }
[data-theme="dark"] .dm-src, [data-theme="dark"] .dm-team:hover { color: var(--primary-light); }
.dm-det { border-top: 1px solid var(--border-color); padding: var(--sp-3) 0; }
.dm-det summary { cursor: pointer; font-weight: 600; font-size: 0.92rem; }
.dm-det summary span { color: var(--text-muted); font-weight: 400; margin-left: var(--sp-2); }
.dm-det[open] summary { margin-bottom: var(--sp-2); }
.dm-year { display: grid; grid-template-columns: 72px minmax(0, 1fr); gap: var(--sp-4); border-top: 1px solid var(--border-color); padding: var(--sp-4) 0; }
.dm-year h4 { margin: 0; font-size: 1.05rem; }
.dm-ev { display: grid; grid-template-columns: 44px 88px minmax(0, 1fr); gap: var(--sp-3); padding: var(--sp-1) 0; font-size: 0.88rem; align-items: baseline; }
.dm-ev > div { word-break: keep-all; }
.dm-ev time { color: var(--text-muted); font-variant-numeric: tabular-nums; }
.dm-ev small { display: block; color: var(--text-muted); }
.dm-type { font-size: 0.75rem; font-weight: 600; border: 1px solid currentColor; border-radius: 4px; text-align: center; white-space: nowrap; }
.dm-d { color: #2563eb; } .dm-t { color: #b45309; } .dm-f { color: #047857; }
[data-theme="dark"] .dm-d { color: #60a5fa; } [data-theme="dark"] .dm-t { color: #fbbf24; } [data-theme="dark"] .dm-f { color: #34d399; }
.dm-day summary { cursor: pointer; }
.dm-names { margin: var(--sp-2) 0; padding-left: var(--sp-4); font-size: 0.85rem; }
.dm-names li + li { margin-top: var(--sp-1); }
@media (max-width: 900px) { .ts-table .dm-bar { display: none; } }
@media (max-width: 640px) {
    .dm-table .dm-wide { display: none; }
    .dm-deal { grid-template-columns: minmax(0, 1fr); gap: var(--sp-2); }
    .dm-mid { order: -1; }
    .dm-mid, .dm-r { text-align: left; }
    .dm-mid br { display: none; }
    .dm-year { grid-template-columns: minmax(0, 1fr); gap: var(--sp-2); }
    .dm-ev { grid-template-columns: 44px 80px minmax(0, 1fr); gap: var(--sp-1) var(--sp-2); padding: var(--sp-2) 0; }
    .dm-ev > div { grid-column: 1 / -1; }
    .dm-table th, .dm-table td { padding-left: var(--sp-1); padding-right: var(--sp-1); }
    .dm-table th, .dm-picks td:last-child { white-space: normal; word-break: keep-all; letter-spacing: 0; }
    .dm-picks .sc-tag { display: block; width: fit-content; margin-left: 0; }
}
/* 가장 좁은 휴대폰: 지명 명단이 옆으로 넘치지 않게 글자와 순위 칸을 줄입니다. */
@media (max-width: 380px) {
    .ts-table.dm-picks th, .ts-table.dm-picks td { font-size: 0.75rem; }
    .dm-picks td:first-child { white-space: normal; }
}
/* 휴대폰에서 탭 일곱 개가 두 줄에 들어가게 합니다. */
@media (max-width: 640px) { #ts-tabs .fs-tab { padding-left: var(--sp-3); padding-right: var(--sp-3); } }
>>>>
```

- [ ] **Step 4: 통과 확인**

Run: `node --test test/draftmoves_view.test.js test/spacing_rule.test.js`
Expected: `fail 0`. 여백 규칙 테스트가 새 스타일도 봅니다.

- [ ] **Step 5: 커밋**

```bash
git add dashboard_js/js/team-stats/draft.js dashboard_js/js/team-stats/deals.js dashboard_js/js/team-stats/timeline.js dashboard_js/css/stats.css test/draftmoves_view.test.js
git -c user.name=Seunggon-Kim -c user.email=wk120481@gmail.com commit -m "feat: render draft results, roster deals and timeline" -m "Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>"
```

---

### Task 3: 탭 붙이기

**Files:**
- Create: `test/draftmoves_page.test.js`
- Modify: `dashboard_js/js/team-stats/page.js`, `dashboard_js/pages/team-stats.html`, `dashboard_js/data/table_lineage.json`

**Interfaces:**
- Consumes: Task 2의 `TeamStats.draft`
- Produces: 주소 `?tab=draft`, `&view=team&team=KT`, `&view=line&kind=trade&all=1`, `&year=2020&sort=net&dir=asc`

- [ ] **Step 1: 실패하는 테스트 쓰기**

```javascript file=test/draftmoves_page.test.js
// 팀 통계 '지명·이적' 탭의 주소와 페이지 연결(dashboard_js/js/team-stats/page.js, pages/team-stats.html, 2026-12-30).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const ctx = vm.createContext({ console, URLSearchParams });
vm.runInContext(readFileSync('dashboard_js/js/team-stats/page.js', 'utf8'), ctx);
const { page } = ctx.TeamStats;

test('주소: 보기마다 쓰는 값만 남고 다시 읽으면 같습니다', () => {
  const s = (q) => page.parseState(q), round = (q) => page.toSearch(s(q));
  assert.equal(round('?tab=draft'), '?tab=draft');
  for (const q of ['?tab=draft&team=KT&view=team', '?tab=draft&view=line&kind=trade&all=1', '?tab=draft&year=2020&kind=fa&sort=net&dir=asc']) assert.equal(decodeURIComponent(round(q)), q);
  assert.equal(round('?tab=draft&view=team&year=2020&kind=fa&season=2025&start=2025-05-01&end=2025-05-10'), '?tab=draft&view=team');
  assert.deepEqual([s('?tab=draft&view=next').dview, s('?tab=draft&kind=bat').mk, s('?tab=draft&year=20').year], ['cmp', '', null]);
  assert.equal(s('?tab=pay&view=next&kind=bat').view, 'next');
  assert.equal(page.dataReady(s('?tab=draft'), {}), false);
});

test('HTML: 탭·보기·고르기 자리가 있고, 스크립트는 page.js 보다 먼저 싣습니다', () => {
  const html = readFileSync('dashboard_js/pages/team-stats.html', 'utf8'), js = readFileSync('dashboard_js/js/team-stats/page.js', 'utf8');
  for (const id of new Set([...js.matchAll(/\$\('((?:ts-)?draft[\w-]*)'\)/g)].map((m) => m[1]))) assert.ok(html.includes(`id="${id}"`), id);
  assert.match(html, /data-tab="draft">지명·이적</);
  assert.deepEqual([...html.matchAll(/id="ts-draft-view"[\s\S]*?<\/div>/g)][0][0].match(/data-view="\w+"/g), ['data-view="cmp"', 'data-view="team"', 'data-view="line"']);
  const at = (f) => html.indexOf(`js/team-stats/${f}.js`);
  for (const f of ['draft', 'deals', 'timeline']) assert.ok(at(f) > 0 && at(f) < at('page'), f);
});
```

- [ ] **Step 2: 실패 확인**

Run: `node --test test/draftmoves_page.test.js`
Expected: 주소 테스트는 `?tab=bat...` 과 달라서, HTML 테스트는 탭 단추가 없어서 실패합니다.

- [ ] **Step 3: 구현**

```javascript edit=dashboard_js/js/team-stats/page.js
<<<<
 * 계산은 metrics.js, 칸 정의는 columns.js, 데이터는 data.js, 표는
 * table.js, 상대 전적·월별은 record.js, 샐러리캡 탭은 cap.js, 연봉 효율 탭은 pay.js, 뎁스차트 탭은 depth.js 가
 * 합니다. 위쪽 순수 함수는 Node 로 검증하고, 아래 화면 부분은 브라우저에서만 돕니다.
 */
====
 * 계산은 metrics.js, 칸 정의는 columns.js, 데이터는 data.js, 표는
 * table.js, 상대 전적·월별은 record.js, 샐러리캡 탭은 cap.js, 연봉 효율 탭은 pay.js, 뎁스차트 탭은 depth.js,
 * 지명·이적 탭은 draft.js(이적은 deals.js, 연표는 timeline.js)가 합니다. 위쪽 순수 함수는 Node 로 검증하고, 아래 화면 부분은 브라우저에서만 돕니다.
 */
>>>>
<<<<

  const TABS = ['bat', 'pit', 'rec', 'cap', 'pay', 'depth'];
  // 지표 묶음(대시보드·표준·고급·사용자 지정)이 없는 탭입니다.
  const NO_GROUP = ['rec', 'cap', 'pay', 'depth'];
  // 자료와 시즌을 따로 갖고 자기 자리(ts-cap·ts-pay·ts-depth)에 그리는 탭입니다. 기간은 고르지 않습니다.
  const OWN = ['cap', 'pay', 'depth'];
  // 시즌을 고르지 않는 탭입니다.
  const NO_SEASON = ['pay', 'depth'];
  const GROUP_KEYS = ['dash', 'std', 'adv', 'custom'];
====

  const TABS = ['bat', 'pit', 'rec', 'cap', 'pay', 'depth', 'draft'];
  // 지표 묶음(대시보드·표준·고급·사용자 지정)이 없는 탭입니다.
  const NO_GROUP = ['rec', 'cap', 'pay', 'depth', 'draft'];
  // 자료와 시즌을 따로 갖고 자기 자리(ts-cap·ts-pay·ts-depth·ts-draft)에 그리는 탭입니다. 기간은 고르지 않습니다.
  const OWN = ['cap', 'pay', 'depth', 'draft'];
  // 시즌을 고르지 않는 탭입니다.
  const NO_SEASON = ['pay', 'depth', 'draft'];
  const GROUP_KEYS = ['dash', 'std', 'adv', 'custom'];
>>>>
<<<<
      look: g('view') === 'last' ? 'last' : 'next',
====
      look: g('view') === 'last' ? 'last' : 'next',
      // 지명·이적 탭: 보기(cmp 는 결과 비교), 지명 연도, 이동 종류입니다. view 와 kind 는 다른 탭과 같은 주소 칸을 씁니다.
      dview: oneOf(g('view'), ['team', 'line']) || 'cmp',
      year: /^\d{4}$/.test(g('year')) ? Number(g('year')) : null,
      mk: oneOf(g('kind'), ['draft', 'trade', 'second', 'fa']),
>>>>
<<<<
    if (s.tab === 'depth' && s.look === 'last') p.set('view', 'last');
====
    if (s.tab === 'depth' && s.look === 'last') p.set('view', 'last');
    if (s.tab === 'draft') {
      if (s.dview !== 'cmp') p.set('view', s.dview);
      if (s.dview === 'cmp' && s.year) p.set('year', String(s.year));
      if (s.dview !== 'team' && s.mk) p.set('kind', s.mk);
      if (s.dview !== 'cmp' && s.all) p.set('all', '1');
    }
>>>>
<<<<
    // kst: 한국 시각 오늘. state: 시즌 → season.js loadSeasonState 결과(진행 중 판단·기간 기본값).
    seasonErrors: [], seq: 0, last: null, pbpMax: 0, cap: null, pay: null, depth: null,
    kst: null, state: {}, stateLoading: {},
====
    // kst: 한국 시각 오늘. state: 시즌 → season.js loadSeasonState 결과(진행 중 판단·기간 기본값).
    seasonErrors: [], seq: 0, last: null, pbpMax: 0, cap: null, pay: null, depth: null, draft: null,
    kst: null, state: {}, stateLoading: {},
>>>>
<<<<
      if (!S.depth || !S.depth.ok) S.depth = await TS.depth.load(base);
      return;
    }
====
      if (!S.depth || !S.depth.ok) S.depth = await TS.depth.load(base);
      return;
    }
    if (st.tab === 'draft') {
      if (!S.draft || !S.draft.ok) S.draft = await TS.draft.load(base, S.draft);
      return;
    }
>>>>
<<<<
    document.querySelectorAll('#ts-groups [data-group]').forEach(b => b.classList.toggle('active', b.dataset.group === st.group));
    const own = OWN.includes(st.tab), pay = st.tab === 'pay', depth = st.tab === 'depth';
    $('ts-groups').hidden = NO_GROUP.includes(st.tab);
====
    document.querySelectorAll('#ts-groups [data-group]').forEach(b => b.classList.toggle('active', b.dataset.group === st.group));
    const own = OWN.includes(st.tab), pay = st.tab === 'pay', depth = st.tab === 'depth', draft = st.tab === 'draft';
    $('ts-groups').hidden = NO_GROUP.includes(st.tab);
>>>>
<<<<
    $('ts-depth').hidden = $('ts-depth-view').hidden = !depth;
====
    $('ts-depth').hidden = $('ts-depth-view').hidden = !depth;
    $('ts-draft').hidden = $('ts-draft-view').hidden = !draft;
    $('ts-draft-year').hidden = !draft || st.dview !== 'cmp';
    $('ts-draft-kind').hidden = !draft || st.dview !== 'line';
>>>>
<<<<
    $('ts-season-ctrl').hidden = NO_SEASON.includes(st.tab);
====
    $('ts-season-ctrl').hidden = NO_SEASON.includes(st.tab);
    if (draft) {
      document.querySelectorAll('#ts-draft-view [data-view]').forEach(b => b.classList.toggle('active', b.dataset.view === st.dview));
      $('draft-kind').value = st.mk;
    }
>>>>
<<<<
    if (st.tab === 'depth') return !!store.depth;
====
    if (st.tab === 'depth') return !!store.depth;
    if (st.tab === 'draft') return !!store.draft;
>>>>
<<<<
    if (S.st.tab === 'depth') { renderDepth(); return; }
====
    if (S.st.tab === 'depth') { renderDepth(); return; }
    if (S.st.tab === 'draft') { renderDraft(); return; }
>>>>
<<<<
    box.innerHTML = D.html(d, st);
  }

====
    box.innerHTML = D.html(d, st);
  }

  /** 지명·이적 탭을 그립니다. 구단별 이력에는 '전체'가 없고, 고르지 않았으면 목록의 첫 구단을 보입니다. */
  function renderDraft() {
    const st = S.st, c = S.draft, box = $('ts-draft'), D = TS.draft, years = c.draft.ok ? c.draft.data.years : [];
    if (st.year && c.draft.ok && !years.includes(st.year)) st.year = null;
    syncTabs();
    $('caveat-note').textContent = D.CAVEAT;
    renderAlerts([['draft', '신인지명'], ['deals', '이적']].filter(x => !c[x[0]].ok).map(x => ({ kind: 'warn', text: `${x[1]} 자료를 받지 못했습니다 (${c[x[0]].error}).` })));
    if (c.ok && !years.length) { box.innerHTML = createEmptyState('지명·이적 자료가 없습니다.'); return; }
    if (!c.draft.ok && !c.deals.ok) { box.innerHTML = createErrorMessage('지명·이적 자료를 불러오지 못했습니다.'); return; }
    if (years.length) {
      const sel = $('draft-year');
      sel.innerHTML = `<option value="">${years[0]}~${years[years.length - 1]}</option>` + years.slice().reverse().map(y => `<option value="${y}">${y}</option>`).join('');
      sel.value = st.year ? String(st.year) : '';
    }
    fillTeams(D.teams(c));
    if (st.dview === 'team') {
      $('team-select').options[0].remove();
      $('team-select').value = D.teamOf(c, st);
    }
    const left = [...box.querySelectorAll('.ts-wrap')].map(x => x.scrollLeft);
    box.innerHTML = D.html(c, st);
    // 정렬할 때 표를 옆으로 민 자리를 그대로 둡니다(휴대폰).
    box.querySelectorAll('.ts-wrap').forEach((x, i) => { x.scrollLeft = left[i] || 0; });
  }

>>>>
<<<<
      S.st.look = b.dataset.view;
      writeUrl();
      render();
    });
====
      S.st.look = b.dataset.view;
      writeUrl();
      render();
    });
    // 지명·이적 탭: 보기를 바꾸면 고른 구단만 남깁니다. 구단 이름을 누르면 구단별 이력으로 갑니다.
    const draftView = (dview, more) => payChange(Object.assign({ dview, year: null, mk: '', sort: '', dir: '', all: false }, more));
    $('ts-draft-view').addEventListener('click', function (e) {
      const b = e.target.closest('[data-view]');
      if (b && b.dataset.view !== S.st.dview) draftView(b.dataset.view);
    });
    $('draft-year').addEventListener('change', e => payChange({ year: Number(e.target.value) || null }));
    $('draft-kind').addEventListener('change', e => payChange({ mk: e.target.value }));
    $('ts-draft').addEventListener('click', function (e) {
      const team = e.target.closest('[data-team]'), mk = e.target.closest('[data-mk]'), more = e.target.closest('[data-all]'), h = e.target.closest('th.sortable');
      if (team) { draftView('team', { team: team.dataset.team }); window.scrollTo(0, 0); }
      else if (mk) payChange({ mk: mk.dataset.mk });
      else if (more) payChange({ all: more.dataset.all === '1' });
      else if (h) {
        const on = h.classList.contains('sorted'), asc = on && h.querySelector('.sort-ind').textContent === '▼';
        payChange({ sort: h.dataset.key, dir: asc ? 'asc' : 'desc' });
      }
    });
>>>>
```

```html edit=dashboard_js/pages/team-stats.html
<<<<
    <title>팀 통계 - Bstats</title>
    <meta name="description" content="KBO 팀별 타격·투구·팀 성적 (시즌 누적·기간별, wOBA·wRC+·FIP·상대 전적)과 샐러리캡(경쟁균형세), 연봉 효율">

====
    <title>팀 통계 - Bstats</title>
    <meta name="description" content="KBO 팀별 타격·투구·팀 성적 (시즌 누적·기간별, wOBA·wRC+·FIP·상대 전적)과 샐러리캡(경쟁균형세), 연봉 효율, 신인지명과 이적">

>>>>
<<<<
        <h1 class="fade-in">팀 통계</h1>
        <p class="text-secondary mb-3">KBO 팀별 기록입니다. 묶음 탭으로 지표 묶음을 바꿉니다. 샐러리캡 탭에서는 구단별 연봉 상위 40명 합계와 상한액을, 연봉 효율 탭에서는 보수와 WAR을 견줍니다. 뎁스차트 탭에서는 구단마다 어느 포지션을 누가 맡는지 봅니다. <span class="ts-term">점선 밑줄</span>이 있는 지표에 마우스를 올리면 뜻과 계산식이 나오고, 누르면 정렬됩니다.</p>

====
        <h1 class="fade-in">팀 통계</h1>
        <p class="text-secondary mb-3">KBO 팀별 기록입니다. 묶음 탭으로 지표 묶음을 바꿉니다. 샐러리캡 탭에서는 구단별 연봉 상위 40명 합계와 상한액을, 연봉 효율 탭에서는 보수와 WAR을 견줍니다. 뎁스차트 탭에서는 구단마다 어느 포지션을 누가 맡는지 봅니다. 지명·이적 탭에서는 신인지명과 트레이드, 2차 드래프트, FA로 얻은 WAR을 구단끼리 견줍니다. <span class="ts-term">점선 밑줄</span>이 있는 지표에 마우스를 올리면 뜻과 계산식이 나오고, 누르면 정렬됩니다.</p>

>>>>
<<<<
            <button type="button" class="fs-tab" data-tab="depth">뎁스차트</button>
====
            <button type="button" class="fs-tab" data-tab="depth">뎁스차트</button>
            <button type="button" class="fs-tab" data-tab="draft">지명·이적</button>
>>>>
<<<<
            <button type="button" class="tabbtn" data-view="last">지난 시즌 실제 기용</button>
        </div>

====
            <button type="button" class="tabbtn" data-view="last">지난 시즌 실제 기용</button>
        </div>

        <div class="ts-groups" id="ts-draft-view" hidden>
            <button type="button" class="tabbtn active" data-view="cmp">결과 비교</button>
            <button type="button" class="tabbtn" data-view="team">구단별 이력</button>
            <button type="button" class="tabbtn" data-view="line">연표</button>
        </div>

>>>>
<<<<
                        <option value="">불러오는 중…</option>
                    </select>
                </div>
====
                        <option value="">불러오는 중…</option>
                    </select>
                </div>
                <div class="ctrl-group" id="ts-draft-year" hidden>
                    <label for="draft-year"><strong>지명 연도</strong></label>
                    <select id="draft-year" class="input" style="max-width:150px;"></select>
                </div>
>>>>
<<<<
                    <select id="team-select" class="input" style="max-width:120px;">
                        <option value="">전체</option>
====
                    <select id="team-select" class="input" style="max-width:120px;">
                        <option value="">전체</option>
                    </select>
                </div>
                <div class="ctrl-group" id="ts-draft-kind" hidden>
                    <label for="draft-kind"><strong>종류</strong></label>
                    <select id="draft-kind" class="input" style="max-width:170px;">
                        <option value="">전체</option>
                        <option value="draft">신인지명</option>
                        <option value="trade">트레이드</option>
                        <option value="second">2차 드래프트</option>
                        <option value="fa">FA·보상선수</option>
>>>>
<<<<
            <div id="ts-depth" hidden></div>
====
            <div id="ts-depth" hidden></div>
            <div id="ts-draft" class="dm" hidden></div>
>>>>
<<<<
    <script src="../js/team-stats/depth.js"></script>
====
    <script src="../js/team-stats/depth.js"></script>
    <script src="../js/team-stats/draft.js"></script>
    <script src="../js/team-stats/deals.js"></script>
    <script src="../js/team-stats/timeline.js"></script>
>>>>
```

- [ ] **Step 4: 통과 확인**

Run: `node --test test/draftmoves_page.test.js test/draftmoves_view.test.js test/depth_view.test.js test/payvalue_view.test.js test/salarycap_view.test.js`
Expected: `fail 0`. 같은 `page.js`를 쓰는 다른 탭의 테스트도 함께 봅니다.

- [ ] **Step 5: 브라우저 확인**

운영 API를 부르지 않고 파일 자료로 화면을 띄웁니다. 두 명령은 함께 돌려도 됩니다.

```bash
(SITE=C:/tmp/b_project_weekly/dashboard_js K=1 node C:/tmp/bstats27/click.mjs & SITE=C:/tmp/b_project_weekly/dashboard_js K=2 DARK=1 node C:/tmp/bstats27/shots.mjs & SITE=C:/tmp/b_project_weekly/dashboard_js K=3 node C:/tmp/bstats27/shots.mjs & wait)
```

Expected: 누르기 24가지가 모두 '통과'이고, 어느 화면에도 `page`(페이지 넘침)와 `잘림`이 없고, 오류는 0입니다. 그림은 `C:/tmp/bstats27/out/`에 있습니다.

- [ ] **Step 6: 계보, 전체 테스트, 커밋**

```bash
py -X utf8 scripts/build_lineage.py
mkdir -p C:/tmp/bstats27/t; F=($(ls tests/test_*.py)); (node --test > C:/tmp/bstats27/t/js.log 2>&1 &
for g in 0 1 2 3 4 5; do L=(); for ((i=g;i<${#F[@]};i+=6)); do L+=("${F[$i]}"); done; py -X utf8 -m pytest -q -p no:cacheprovider "${L[@]}" > C:/tmp/bstats27/t/py$g.log 2>&1 & done; wait)
grep -E "^ℹ (pass|fail)" C:/tmp/bstats27/t/js.log; tail -qn1 C:/tmp/bstats27/t/py?.log
git add dashboard_js/js/team-stats/page.js dashboard_js/pages/team-stats.html dashboard_js/data/table_lineage.json test/draftmoves_page.test.js
git -c user.name=Seunggon-Kim -c user.email=wk120481@gmail.com commit -m "feat: add draft and moves tab" -m "Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>"
```

Expected: JS와 Python 여섯 묶음 모두 실패가 없습니다.

---

### Task 4: 문구 검사와 미리보기

- [ ] **Step 1:** 새 문구(탭 설명, 카드 앞글, 도움말 두 개, 짧은 도움말 다섯 개, 아래 글)를 뽑아 humanize-korean으로 검사하고, 바꿀 문장만 전후 표로 만듭니다. 숫자와 계산 설명은 바꾸지 않습니다.
- [ ] **Step 2:** 바탕화면 폴더 `bstats_지명이적_미리보기_<날짜>`에 세 보기의 밝은·다크 모드와 휴대폰 그림을 넣고 대화창에도 보입니다. **evan이 문구와 화면을 확인할 때까지 배포하지 않습니다.**
- [ ] **Step 3:** 고친 문구를 넣고 Task 3의 Step 4~6을 다시 돌린 뒤 커밋합니다(`fix: polish draft and moves wording`). 고칠 것이 없으면 건너뜁니다.

---

### Task 5: 배포

단계마다 evan 허락을 받습니다.

- [ ] **Step 1: push(허락 1)**

```bash
git fetch origin && git log --oneline origin/main..HEAD && git diff --stat origin/main..HEAD | tail -1
git push origin HEAD:refs/heads/main
gh api repos/Seunggon-Kim/b_project/commits/main --jq .sha
```

origin/main이 움직였으면 rebase하고 Task 3 Step 6의 테스트를 다시 돌린 뒤 올립니다. Pages는 손으로 배포하므로 이때 화면은 바뀌지 않습니다.

- [ ] **Step 2: Worker 배포(허락 2)**

`npx wrangler@4 deployments list`로 지금 버전 ID를 보고 `~/.bstats/notes/kbo-api-rollback-version.txt`에 적은 뒤 `npx wrangler@4 deploy`를 돌립니다.

- [ ] **Step 3: 운영 응답과 CPU**

```bash
node C:/tmp/bstats27/prod_check.mjs
timeout 50 npx wrangler@4 tail kbo-api --format json > C:/tmp/bstats27/tail.txt & sleep 12
for i in $(seq 1 12); do for p in draft roster_deals; do curl -s -o /dev/null "https://kbo-api.bstats-baseball.workers.dev/stats/$p?cpu=$i"; sleep 1; done; done; wait
py -X utf8 - <<'P'
import re, statistics
t = open('C:/tmp/bstats27/tail.txt', encoding='utf8').read()
for p in ('draft', 'roster_deals'):
    v = [int(float(re.search(r'"cpuTime":\s*([\d.]+)', b).group(1))) for b in re.split(r'\n(?=\{)', t) if '/stats/%s?cpu=' % p in b and '"cpuTime"' in b]
    print(p, len(v), '중앙값', statistics.median(v) if v else '없음', v)
P
```

Expected: 두 주소가 200이고 '파일과 같음', 병역 글자 '없음', 다른 세 주소도 200입니다. 계산한 요청이 주소마다 10개 이상이고 중앙값이 7ms 이하입니다.

그 사이 자료를 고쳤으면 다른 줄이 그 자료인지 봅니다. 중앙값이 7ms를 넘으면 Pages를 배포하지 않습니다. 통산 WAR과 마지막 시즌을 `warSql`에서 세어 한 줄로 받게 바꾸고, 떠난 해를 가려야 하는 선수만 시즌별 줄을 받습니다.

- [ ] **Step 4: Pages 배포(허락 3)**

```bash
npx wrangler@4 pages deploy dashboard_js --project-name bstats --branch main --commit-hash $(git rev-parse HEAD) --commit-message "feat: add draft and moves tab"
```

1분쯤은 옛 파일이 섞여 나옵니다. 새 파일로 바뀐 뒤 세 보기, 밝은·다크 모드, 휴대폰 너비를 보고 다른 여섯 탭도 엽니다.

- [ ] **Step 5: 주간 작업(허락 4)**

```bash
export GH_TOKEN=$(gh auth token --user Seunggon-Kim)
gh workflow run weekly.yml -R Seunggon-Kim/b_project --ref main
gh run list -R Seunggon-Kim/b_project --workflow weekly.yml --limit 1
```

Expected: '빅쿼리 복사'가 성공하고 로그에 `draft_picks` 1,100줄, `roster_deals` 204줄, `roster_deal_items` 487줄이 보입니다.

### 되돌리기

나중에 한 것부터, 단계마다 evan 허락을 받습니다.

1. Pages: 직전 배포로 되돌립니다. 탭이 사라집니다.
2. Worker: `npx wrangler@4 rollback <적어 둔 버전 ID>`
3. 코드: Task 1~4 커밋을 `git revert`로 되돌려 push합니다.
4. 표: 다른 화면이 읽지 않으므로 남겨 두어도 됩니다.
