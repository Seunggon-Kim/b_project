// 다음 시즌에 걸린 계약입니다(2026-12-30). 설계: docs/superpowers/specs/2026-12-30-cap-contracts-design.md
//
//     GET /stats/cap_contracts    팀 통계 화면 '샐러리캡' 탭의 '2027 계약'
//     → { season, cap, floor, floor_estimated,
//         teams: [{ team, count, total, carried, started, option_total, open_fa, contracts }] }
//
// season 은 KBO 합계가 발표된 가장 최근 시즌의 다음 해입니다. 금액은 모두 만원이고, 구단 합계를 예측하지 않습니다.
// 계약이 없는 선수는 들어 있지 않습니다. 병역 자료는 읽지 않습니다.
import { json, dbError } from '../lib/respond.js';
import { applyMove, currentSeason } from './players.js';
import { contractsIn } from './salaryCap.js';
import CAP from '../../database/salary_cap.json' with { type: 'json' };

/** 샐러리캡 파일에서 상한액과, 합계가 발표된 가장 최근 시즌의 구단 줄을 고릅니다. */
export function capData(cap) {
  const last = Math.max(...cap.teams.map((t) => t.season));
  return { caps: cap.seasons, totals: cap.teams.filter((t) => t.season === last) };
}

const SQL_CONTRACTS = `SELECT contract_id, player_id, player_name, contract_type, signed_team, announced, first_season, last_season, years,
  total_manwon, bonus_manwon, salary_manwon, option_max_manwon, option_years, salary_years, guaranteed_manwon,
  source_title, source_date, source_url FROM fa_contracts WHERE voided = 0`;
const SQL_MOVES = 'SELECT move_id, player_id, from_team, to_team, move_type, season, announced FROM player_moves';
const SQL_FA = "SELECT season, player_id, player_name FROM depth_roster WHERE kind = 'FA'";
const SQL_PLAYERS = `SELECT player_id, team_id FROM players WHERE player_id IN (SELECT player_id FROM fa_contracts)
  OR player_id IN (SELECT player_id FROM depth_roster)`;

const num = (v) => (v === null || v === undefined ? null : Number(v));
const sum = (rows, f) => rows.reduce((a, r) => a + (f(r) || 0), 0);
const day = (v) => String(v || '').slice(0, 10);

/**
 * 계약의 한 해 평균(만원, 반올림하지 않음)입니다. 계약금은 보장 기간으로, 연봉 총액은 옵션 연도까지 넣은 기간(salary_years)으로 나눕니다.
 * 총액만 공개된 계약은 옵션이 섞여 있어 with_option 이 참입니다. 아무 금액도 모르면 value 가 null 입니다.
 */
export function averageOf(c) {
  const years = Number(c.years), span = Number(c.salary_years) || years;
  const bonus = num(c.bonus_manwon) || 0, salary = num(c.salary_manwon), sure = num(c.guaranteed_manwon), total = num(c.total_manwon);
  if (salary !== null) return { value: bonus / years + salary / span, with_option: false };
  if (sure !== null) return { value: sure / years, with_option: false };
  if (total !== null) return { value: bonus / years + (total - bonus) / span, with_option: true };
  return { value: null, with_option: false };
}

/** 계약한 선수의 구단입니다. 은퇴하거나 해외로 갔으면 null 입니다. last 는 공식 기록이 있는 가장 최근 시즌입니다. */
function teamOf(c, home, moves, last) {
  const got = applyMove({ player_id: c.player_id ?? undefined }, moves, last);
  if (got.move && !got.is_active) return null;
  if (got.move && day(got.move.announced) >= day(c.announced)) return got.team_id;
  if (Number(c.first_season) > last) return c.signed_team;
  return home.get(Number(c.player_id)) || c.signed_team;
}

/** 구단별 계약입니다(순수 함수). 다음 시즌의 상한액이 없으면 빈 응답입니다. */
export function capContracts({ caps, totals, contracts, moves, players, fa, last }) {
  const season = totals.length ? Number(totals[0].season) + 1 : null;
  const cap = caps.find((c) => Number(c.season) === season);
  if (!cap) return { season: null, teams: [] };
  const home = new Map(players.map((p) => [Number(p.player_id), p.team_id]));
  const raw = new Map(contracts.map((c) => [Number(c.contract_id), c]));
  const byTeam = new Map(totals.map((t) => [t.team_id, []]));
  const live = contractsIn(contracts, season);
  for (const c of live) {
    const r = raw.get(c.contract_id), rows = byTeam.get(teamOf(r, home, moves, last));
    if (!rows) continue;
    const { value, with_option } = averageOf(r);
    rows.push({
      contract_id: c.contract_id, player_id: c.player_id, name: c.name, type: c.type, signed_team: c.signed_team,
      first: c.first, last: c.last, years: c.years, total: c.total, bonus: c.bonus, salary: num(r.salary_manwon),
      guaranteed: num(r.guaranteed_manwon), salary_years: num(r.salary_years), option_max: c.option_max,
      option_years: c.option_years, option_year: c.option_year,
      average: value === null ? null : Math.round(value), with_option, source: c.source, exact: value,
    });
  }
  const signed = new Set(live.map((c) => Number(c.player_id)));
  const open = fa.filter((f) => Number(f.season) === season && !signed.has(Number(f.player_id))
    && !applyMove({ player_id: f.player_id }, moves, last).move);
  const teams = [...byTeam].map(([team, rows]) => {
    rows.sort((a, b) => (b.average ?? -1) - (a.average ?? -1) || a.name.localeCompare(b.name, 'ko'));
    const carried = Math.round(sum(rows.filter((r) => r.first < season), (r) => r.exact));
    const started = Math.round(sum(rows.filter((r) => r.first === season), (r) => r.exact));
    return {
      team, count: rows.length, total: carried + started, carried, started, option_total: sum(rows, (r) => r.option_year),
      open_fa: open.filter((f) => home.get(Number(f.player_id)) === team).map((f) => f.player_name),
      contracts: rows.map(({ exact, ...r }) => r),
    };
  });
  teams.sort((a, b) => b.total - a.total || a.team.localeCompare(b.team, 'ko'));
  return {
    season, cap: Number(cap.cap_manwon), floor: num(cap.floor_manwon), floor_estimated: Number(cap.floor_estimated) === 1, teams,
  };
}

export async function capContractsRoute(request, env) {
  try {
    const db = env.MYSQL, all = async (sql) => (await db.prepare(sql).all()).results || [];
    const [contracts, moves, players, fa, last] = await Promise.all([
      all(SQL_CONTRACTS), all(SQL_MOVES), all(SQL_PLAYERS), all(SQL_FA), currentSeason(db),
    ]);
    return json(capContracts({ ...capData(CAP), contracts, moves, players, fa, last }));
  } catch (err) {
    return dbError(err);
  }
}
