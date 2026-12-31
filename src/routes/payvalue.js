// 연봉 효율입니다(2026-12-26). 설계: docs/superpowers/specs/2026-12-26-pay-value-design.md
//
//     GET /stats/pay_value    팀 통계 화면의 '연봉 효율' 탭
//     → { season, min_salary, price, price_multi, price_single, teams, players, next: { seasons, contracts } | null }
//
// 금액 차이 = WAR × 1승 값 − 최저 연봉을 넘는 보수. 금액은 모두 만원입니다.
// players·teams 는 지난 시즌 평가, next 는 다년 계약의 남은 보수와 예측 WAR 을 견준 값입니다.
// 보수는 그 시즌에 걸린 계약이 있으면 계약 평균((계약금 + 연봉 총액) ÷ 보장 기간), 없으면 시즌 연봉입니다. 옵션은 뺍니다.
// 외국인은 연봉 표(player_salary_season)에 없습니다. 병역은 '군 복무'로 뺀 해만 내보냅니다.
import { json, dbError } from '../lib/respond.js';
import { AWAY, isAway } from './forecast.js';
import { applyMove, loadMoves } from './players.js';

const NO_AVERAGE = '계약 평균을 알 수 없음';
const NO_FORECAST = '예측 없음';

const SQL_SEASON = `SELECT MAX(s.season) AS s FROM player_salary_season s
  WHERE EXISTS (SELECT 1 FROM batter_war_season b WHERE b.season = s.season)
    AND EXISTS (SELECT 1 FROM pitcher_war_season w WHERE w.season = s.season)`;
const SQL_PLAYERS = `SELECT s.player_id, s.team_id, s.salary_manwon, p.player_name, p.position
  FROM player_salary_season s JOIN players p ON p.player_id = s.player_id WHERE s.season = ?`;
const SQL_WAR = `SELECT player_id, war, 'bat' AS kind FROM batter_war_season WHERE season = ?
  UNION ALL SELECT player_id, war, 'pit' AS kind FROM pitcher_war_season WHERE season = ?`;
const SQL_CONTRACTS = `SELECT player_id, player_name, signed_team, announced, first_season, last_season, years, total_manwon, bonus_manwon, salary_manwon
  FROM fa_contracts WHERE voided = 0 AND player_id IS NOT NULL`;
const forecastOf = (kind, table) => `SELECT f.player_id, f.season, f.war, f.war_lo AS lo, f.war_hi AS hi, f.chance, '${kind}' AS kind, m.out_from, m.out_to
  FROM ${table} f LEFT JOIN player_military m ON m.player_id = f.player_id`;
const SQL_FORECAST = `${forecastOf('bat', 'batter_war_forecast')} UNION ALL ${forecastOf('pit', 'pitcher_war_forecast')}`;

const num = (v) => (v === null || v === undefined ? null : Number(v));
const sum = (rows, f) => rows.reduce((a, r) => a + f(r), 0);
/** 금액 차이가 큰 순입니다. 값이 없는 줄은 맨 아래로 갑니다. */
const byDiff = (a, b) => (b.diff ?? -Infinity) - (a.diff ?? -Infinity) || a.name.localeCompare(b.name, 'ko');

/** 최저 연봉(만원)입니다. 2027시즌에 3,000만 원에서 3,300만 원으로 올랐습니다. */
export function minSalary(season) { return season >= 2027 ? 3300 : 3000; }

/** 계약 평균(만원)입니다. 연봉 총액이 공개되지 않았으면 null 입니다. */
export function averagePay(c) {
  const salary = num(c.salary_manwon);
  return salary === null ? null : ((num(c.bonus_manwon) || 0) + salary) / Number(c.years);
}

const day = (v) => String(v || '').slice(0, 10);

/**
 * 남은 계약 평가에 적는 구단입니다. 이미 시작한 계약은 이적을 반영한 지금 구단입니다. 다음 시즌에 시작하는 계약은 계약한 구단이고,
 * 계약한 날이나 그 뒤에 옮겼으면(사인 앤드 트레이드) 옮긴 구단입니다. capcontracts.js 의 '2027 계약'과 같은 기준입니다.
 */
function teamOf(c, p, moves, season, starts) {
  const got = applyMove({ player_id: Number(c.player_id) }, moves, season);
  if (starts) return got.team_id && day(got.move.announced) >= day(c.announced) ? got.team_id : c.signed_team;
  return got.team_id || (p ? p.team_id : c.signed_team);
}

const covers = (c, season) => Number(c.first_season) <= season && season <= Number(c.last_season);

/** 1승 값입니다. 최저를 넘는 보수의 합 ÷ WAR 합. WAR 합이 0 이하이면 null 입니다. */
function priceOf(rows) {
  const war = sum(rows, (r) => r.war);
  return war > 0 ? sum(rows, (r) => r.over) / war : null;
}

/** 지난 시즌 평가입니다(순수 함수, 반올림하지 않음). */
export function evaluate({ season, players, war, contracts }) {
  const least = minSalary(season);
  const wars = new Map(), kinds = new Map();
  for (const r of war) {
    const id = Number(r.player_id);
    wars.set(id, (wars.get(id) || 0) + Number(r.war || 0));
    kinds.set(id, r.kind);
  }
  const live = new Map(contracts.filter((c) => covers(c, season)).map((c) => [Number(c.player_id), c]));
  const rows = players.map((p) => {
    const id = Number(p.player_id), c = live.get(id), avg = c ? averagePay(c) : null;
    const pay = avg ?? Number(p.salary_manwon) + (c ? (num(c.bonus_manwon) || 0) / Number(c.years) : 0);
    return {
      player_id: id, name: p.player_name, team: p.team_id,
      kind: p.position ? (p.position === '투수' ? 'pit' : 'bat') : kinds.get(id) ?? null,
      pay, over: Math.max(pay - least, 0), war: wars.get(id) || 0,
      multi: Boolean(c), played: wars.has(id), avg_unknown: Boolean(c) && avg === null,
    };
  });
  const price = priceOf(rows);
  for (const r of rows) r.diff = price === null ? null : r.war * price - r.over;
  const teams = [...new Set(rows.map((r) => r.team))].map((team) => {
    const t = rows.filter((r) => r.team === team);
    return {
      team, name: team, players: t.length, pay: sum(t, (r) => r.pay), over: sum(t, (r) => r.over), war: sum(t, (r) => r.war),
      diff: price === null ? null : sum(t, (r) => r.diff),
    };
  });
  return {
    season, min_salary: least, price,
    price_multi: priceOf(rows.filter((r) => r.multi)), price_single: priceOf(rows.filter((r) => !r.multi)),
    teams: teams.sort(byDiff), players: rows.sort(byDiff),
  };
}

/**
 * 남은 계약 평가입니다(순수 함수, 반올림하지 않음). price 는 다년 계약 선수의 1승 값입니다.
 * 예측이 있는 해와 계약 기간이 겹치는 해만 봅니다. 군 복무로 빠지는 해는 보수와 WAR 을 모두 뺍니다.
 */
export function outlook({ season, price, players, contracts, forecast, moves }) {
  const seasons = [...new Set(forecast.map((f) => Number(f.season)))].filter((s) => s > season).sort((a, b) => a - b);
  const first = seasons[0] ?? season + 1;
  const cells = new Map(forecast.map((f) => [`${f.player_id}:${f.season}`, f]));
  const known = new Map(players.map((p) => [Number(p.player_id), p]));
  const rows = contracts.filter((c) => Number(c.last_season) >= first).map((c) => {
    const id = Number(c.player_id), p = known.get(id);
    const years = seasons.filter((s) => covers(c, s)), found = years.map((s) => cells.get(`${id}:${s}`));
    const away = years.filter((s, i) => found[i] && isAway(found[i]));
    const left = found.filter((f) => f && !isAway(f)), pay = averagePay(c);
    const starts = Number(c.first_season) >= first;
    const row = {
      player_id: id, name: c.player_name,
      team: teamOf(c, p, moves, season, starts),
      kind: p && p.position ? (p.position === '투수' ? 'pit' : 'bat') : (found.find(Boolean) || {}).kind ?? null,
      first: Number(c.first_season), last: Number(c.last_season), years: Number(c.years), total: num(c.total_manwon), pay_year: pay,
      from: years[0] ?? null, to: years.at(-1) ?? null, away,
      war: null, diff: null, diff_lo: null, diff_hi: null, why: null,
    };
    if (!years.length || found.some((f) => !f)) return { ...row, why: NO_FORECAST };
    if (!left.length) return { ...row, why: AWAY };
    const expect = (k) => sum(left, (f) => Number(f[k]) * Number(f.chance));
    row.war = expect('war');
    if (pay === null) return { ...row, why: NO_AVERAGE };
    if (price === null) return row;
    const cost = sum(left, (f) => Math.max(pay - minSalary(Number(f.season)), 0));
    return { ...row, diff: row.war * price - cost, diff_lo: expect('lo') * price - cost, diff_hi: expect('hi') * price - cost };
  });
  // 금액 차이가 없는 줄은 예측 WAR 이 큰 순으로 이어 둡니다.
  rows.sort((a, b) => (a.diff === null && b.diff === null ? (b.war ?? -Infinity) - (a.war ?? -Infinity) || a.name.localeCompare(b.name, 'ko') : byDiff(a, b)));
  return { seasons, contracts: rows };
}

const whole = (v) => (v === null ? null : Math.round(v));
const two = (v) => (v === null ? null : Math.round(v * 100) / 100);

export async function payValue(request, env) {
  try {
    const db = env.MYSQL;
    const cur = await db.prepare(SQL_SEASON).first();
    const season = cur && cur.s ? Number(cur.s) : null;
    if (!season) return json({ season: null, min_salary: null, price: null, price_multi: null, price_single: null, teams: [], players: [], next: null });
    const all = async (sql, ...args) => (await (args.length ? db.prepare(sql).bind(...args) : db.prepare(sql)).all()).results || [];
    const [players, war, contracts] = await Promise.all([all(SQL_PLAYERS, season), all(SQL_WAR, season, season), all(SQL_CONTRACTS)]);
    const r = evaluate({ season, players, war, contracts });
    // 예측 표만 못 읽었거나 비었으면 지난 시즌 평가는 그대로 보냅니다.
    let next = null;
    try {
      const forecast = await all(SQL_FORECAST);
      if (forecast.length) {
        const moves = await loadMoves(db, contracts.map((c) => c.player_id));
        next = outlook({ season, price: r.price_multi, players, contracts, forecast, moves });
      }
    } catch (e) { next = null; }
    return json({
      season, min_salary: r.min_salary, price: whole(r.price), price_multi: whole(r.price_multi), price_single: whole(r.price_single),
      teams: r.teams.map((t) => ({ team: t.team, players: t.players, pay: whole(t.pay), over: whole(t.over), war: two(t.war), diff: whole(t.diff) })),
      players: r.players.map((p) => ({
        player_id: p.player_id, name: p.name, team: p.team, kind: p.kind, pay: whole(p.pay), war: two(p.war), diff: whole(p.diff),
        multi: p.multi, played: p.played, avg_unknown: p.avg_unknown,
      })),
      next: next && {
        seasons: next.seasons,
        contracts: next.contracts.map((c) => ({
          ...c, pay_year: whole(c.pay_year), war: two(c.war), diff: whole(c.diff), diff_lo: whole(c.diff_lo), diff_hi: whole(c.diff_hi),
        })),
      },
    });
  } catch (err) {
    return dbError(err);
  }
}
