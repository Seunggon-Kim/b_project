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
