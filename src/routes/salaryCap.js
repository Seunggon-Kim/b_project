// 경쟁균형세(샐러리캡) 자료입니다(2026-12-21).
//
// 팀 통계 화면의 '샐러리캡' 탭이 부릅니다. 한 번에 모든 시즌을 줍니다(합쳐 수백 줄).
//
//     GET /stats/salary_cap
//     → { seasons: [{ season, cap, floor, floor_estimated, note, source }],
//         teams: [{ season, team, total, source }],
//         estimate: { season, as_of, teams: [{ team, total, bonus_total, counted, eligible, foreign, rookie, players(tenure 포함), contracts }] } | null }
//
// 금액은 모두 만원입니다. seasons·teams 는 KBO 보도자료의 숫자를 사람이 넣은 표
// (salary_cap_season·salary_cap_team, migration/mysql/salary_cap.sql)입니다.
//
// estimate 는 players 표의 연봉으로 공식 기록이 있는 가장 최근 시즌(currentSeason)만 셉니다.
// KBO 산식(외국인·신인을 뺀 상위 40명)을 따릅니다. FA·비FA 다년 계약금은 fa_contracts(기사·구단
// 발표를 사람이 옮긴 표, migration/mysql/fa_contracts.sql)에서 그 시즌에 걸린 계약의 '계약금 ÷ 보장
// 기간'을 그 선수 연봉에 더합니다(2026-12-21). 옵션 실지급액과 예외 선수 50% 규정은 자료가 없어 넣지
// 않고, 계약금이 공개되지 않은 계약도 더하지 않습니다. 계약 표를 못 읽으면 계약 없이 셉니다.
import { json, dbError } from '../lib/respond.js';
import { currentSeason } from './players.js';

export const TOP_N = 40;
// players.salary 는 국내 선수는 원, 외국인 선수는 달러로 들어 있습니다. 국내 최저 연봉
// (3,000만 원)보다 한참 작은 값은 달러로 보고 외국인으로 셉니다.
export const FOREIGN_BELOW = 10000000;

const SQL_SEASONS = `SELECT season, cap_manwon, floor_manwon, floor_estimated, note, source_title, source_date, source_url
  FROM salary_cap_season ORDER BY season`;
const SQL_TEAMS = `SELECT season, team_id, top40_total_manwon, source_title, source_date, source_url
  FROM salary_cap_team ORDER BY season, top40_total_manwon DESC`;
const SQL_PLAYERS = `SELECT player_id, player_name, team_id, position, draft_year, salary, updated_at
  FROM players WHERE salary > 0 AND team_id IS NOT NULL`;
export const SQL_CONTRACTS = `SELECT contract_id, player_id, player_name, contract_type, signed_team, first_season, last_season, years,
  total_manwon, bonus_manwon, option_max_manwon, option_years, source_title, source_date, source_url
  FROM fa_contracts WHERE voided = 0`;
// 선수별·팀 이름별 1군 공식 기록 시즌 수(2008~)입니다. 예외 선수(한 구단 7시즌 이상) 고르기 참고 표시에 씁니다.
const SQL_TENURE = `SELECT u.player_id, u.player_team, COUNT(DISTINCT u.season) AS n FROM (
  SELECT player_id, player_team, season FROM kbo_official_batter_stats
  UNION ALL SELECT player_id, player_team, season FROM kbo_official_pitcher_stats) u
  WHERE u.player_id IN (SELECT player_id FROM players WHERE salary > 0 AND team_id IS NOT NULL)
  GROUP BY u.player_id, u.player_team`;
// 공식 기록의 그해 팀 이름 → 지금 구단 이름입니다(SK→SSG, 우리·히어로즈·넥센→키움).
const FRANCHISE = { SK: 'SSG', 우리: '키움', 히어로즈: '키움', 넥센: '키움' };

/** SQL_TENURE 행 → { 선수 ID: { 지금 구단: 시즌 수 } }. */
export function tenureMap(rows) {
  const m = {};
  for (const r of rows || []) {
    const id = String(r.player_id), team = FRANCHISE[r.player_team] || r.player_team;
    (m[id] = m[id] || {})[team] = (m[id][team] || 0) + Number(r.n || 0);
  }
  return m;
}

const num = (v) => (v === null || v === undefined ? null : Number(v));
const source = (r) => (r.source_url ? { title: r.source_title, date: r.source_date, url: r.source_url } : null);

/** 그 시즌 입단 신인인지입니다. draft_year 는 '26SSG'처럼 입단 연도 뒤 두 자리로 시작합니다. */
export function isRookie(draftYear, season) {
  return String(draftYear || '').slice(0, 2) === String(season % 100).padStart(2, '0');
}

/**
 * 그 시즌에 걸린 계약입니다(시작 ≤ 시즌 ≤ 끝). bonus_year = 계약금 ÷ 보장 기간(만원, 반올림), 계약금을 모르면 null.
 * option_year = 옵션 최대 ÷ 옵션이 걸친 기간(option_years, 비어 있으면 보장 기간). 실지급액이 아니라 해마다 똑같이 나눈 최대치입니다.
 */
export function contractsIn(contracts, season) {
  return (contracts || [])
    .filter((c) => Number(c.first_season) <= season && season <= Number(c.last_season))
    .map((c) => {
      const bonus = num(c.bonus_manwon), years = Number(c.years) || null;
      const option = num(c.option_max_manwon), optionYears = Number(c.option_years) || years;
      return {
        contract_id: Number(c.contract_id), player_id: c.player_id === null || c.player_id === undefined ? null : String(c.player_id),
        name: c.player_name, type: c.contract_type, signed_team: c.signed_team,
        first: Number(c.first_season), last: Number(c.last_season), years,
        total: num(c.total_manwon), bonus, bonus_year: bonus !== null && years ? Math.round(bonus / years) : null,
        option_max: option, option_years: optionYears,
        option_year: option !== null && optionYears ? Math.round(option / optionYears) : null, source: source(c),
      };
    });
}

/**
 * 구단별 상위 40명 합계 추정입니다(순수 함수).
 * players: SQL_PLAYERS 행, contracts: SQL_CONTRACTS 행(없으면 계약금 없이). 구단마다 명단을 '연봉 + 계약금 연평균'
 * (pay) 높은 순으로 주고(option 은 옵션 최대 연평균이며 합계·순위에는 넣지 않고 화면이 범위를 셀 때 씀), 외국인·신인은 뺀 까닭을 붙입니다. 구단마다 그 시즌 계약 현황(contracts)을 붙입니다.
 */
export function estimateTop40(players, season, contracts, tenure) {
  const live = contractsIn(contracts, season);
  const bonusOf = new Map(), optionOf = new Map();
  for (const c of live) {
    if (c.player_id && c.bonus_year) bonusOf.set(c.player_id, (bonusOf.get(c.player_id) || 0) + c.bonus_year);
    if (c.player_id && c.option_year) optionOf.set(c.player_id, (optionOf.get(c.player_id) || 0) + c.option_year);
  }
  const byTeam = new Map(), teamOf = new Map();
  let asOf = '';
  for (const p of players || []) {
    const sal = Number(p.salary);
    if (!p.team_id || !(sal > 0)) continue;
    if (!byTeam.has(p.team_id)) byTeam.set(p.team_id, []);
    const row = { player_id: String(p.player_id), name: p.player_name, position: p.position || '' };
    if (sal < FOREIGN_BELOW) Object.assign(row, { status: 'foreign', salary_usd: sal, salary: null });
    else {
      const base = Math.round(sal / 10000), bonus = bonusOf.get(row.player_id) || 0;
      Object.assign(row, { status: isRookie(p.draft_year, season) ? 'rookie' : 'in', salary: base, bonus, pay: base + bonus, option: optionOf.get(row.player_id) || 0 });
      // 지금 구단에서 뛴 시즌 수(2008~ 1군 공식 기록)입니다. 모르면 null.
      row.tenure = tenure ? ((tenure[row.player_id] || {})[p.team_id] || 0) : null;
    }
    teamOf.set(row.player_id, p.team_id);
    byTeam.get(p.team_id).push(row);
    const u = String(p.updated_at || '').slice(0, 10);
    if (u > asOf) asOf = u;
  }
  const teams = [];
  for (const [team, rows] of byTeam) {
    const elig = rows.filter((r) => r.status === 'in').sort((a, b) => b.pay - a.pay || a.name.localeCompare(b.name, 'ko'));
    elig.forEach((r, i) => { r.rank = i + 1; if (i >= TOP_N) r.status = 'out'; });
    const rest = rows.filter((r) => r.status !== 'in' && r.status !== 'out')
      .sort((a, b) => (a.status === b.status ? (b.salary ?? b.salary_usd) - (a.salary ?? a.salary_usd) : a.status === 'rookie' ? -1 : 1));
    const counted = elig.slice(0, TOP_N);
    teams.push({
      team,
      total: counted.reduce((a, r) => a + r.pay, 0),
      bonus_total: counted.reduce((a, r) => a + r.bonus, 0),
      counted: counted.length,
      eligible: elig.length,
      foreign: rest.filter((r) => r.status === 'foreign').length,
      rookie: rest.filter((r) => r.status === 'rookie').length,
      players: elig.concat(rest),
      // 계약 현황: 그 시즌에 걸린 계약 가운데 지금 이 구단 선수의 계약입니다(계약금 미공개 포함).
      contracts: live.filter((c) => c.player_id && teamOf.get(c.player_id) === team)
        .sort((a, b) => (b.total ?? 0) - (a.total ?? 0) || a.name.localeCompare(b.name, 'ko')),
    });
  }
  teams.sort((a, b) => b.total - a.total);
  return { season, as_of: asOf || null, teams };
}

export async function salaryCap(request, env) {
  try {
    const db = env.MYSQL;
    const [s, t, p, cur] = await Promise.all([
      db.prepare(SQL_SEASONS).all(),
      db.prepare(SQL_TEAMS).all(),
      db.prepare(SQL_PLAYERS).all(),
      currentSeason(db),
    ]);
    const seasons = (s.results || []).map((r) => ({
      season: Number(r.season),
      cap: num(r.cap_manwon),
      floor: num(r.floor_manwon),
      floor_estimated: Number(r.floor_estimated) === 1,
      note: r.note || '',
      source: source(r),
    }));
    const teams = (t.results || []).map((r) => ({
      season: Number(r.season), team: r.team_id, total: num(r.top40_total_manwon), source: source(r),
    }));
    const rows = p.results || [];
    // 계약 표는 따로 읽고, 못 읽으면(표를 만들기 전 등) 계약 없이 셉니다.
    let contracts = [];
    try {
      const r = (await db.prepare(SQL_CONTRACTS).all()).results;
      contracts = Array.isArray(r) ? r : [];
    } catch (e) { contracts = []; }
    // 시즌 수도 따로 읽고, 못 읽으면 표시 없이 셉니다.
    let tenure = null;
    try {
      const r = (await db.prepare(SQL_TENURE).all()).results;
      tenure = Array.isArray(r) ? tenureMap(r) : null;
    } catch (e) { tenure = null; }
    const estimate = cur && rows.length ? estimateTop40(rows, cur, contracts, tenure) : null;
    return json({ seasons, teams, estimate });
  } catch (err) {
    return dbError(err);
  }
}
