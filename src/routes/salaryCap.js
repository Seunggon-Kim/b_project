// 경쟁균형세(샐러리캡) 자료입니다(2026-12-21).
//
// 팀 통계 화면의 '샐러리캡' 탭이 부릅니다. 한 번에 모든 시즌을 줍니다(합쳐 수백 줄).
//
//     GET /stats/salary_cap
//     → { seasons: [{ season, cap, floor, floor_estimated, note, source }],
//         teams: [{ season, team, total, source }],
//         estimate: { season, as_of, teams: [{ team, total, counted, eligible, foreign, rookie, players }] } | null }
//
// 금액은 모두 만원입니다. seasons·teams 는 KBO 보도자료의 숫자를 사람이 넣은 표
// (salary_cap_season·salary_cap_team, migration/mysql/salary_cap.sql)입니다.
//
// estimate 는 players 표의 연봉으로 공식 기록이 있는 가장 최근 시즌(currentSeason)만 셉니다.
// KBO 산식(외국인·신인을 뺀 상위 40명)을 따르지만, 옵션 실지급액·FA 계약금 안분액·
// 예외 선수 50% 규정은 자료가 없어 넣지 않습니다. 그래서 발표 합계보다 작게 나옵니다.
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

const num = (v) => (v === null || v === undefined ? null : Number(v));
const source = (r) => (r.source_url ? { title: r.source_title, date: r.source_date, url: r.source_url } : null);

/** 그 시즌 입단 신인인지입니다. draft_year 는 '26SSG'처럼 입단 연도 뒤 두 자리로 시작합니다. */
export function isRookie(draftYear, season) {
  return String(draftYear || '').slice(0, 2) === String(season % 100).padStart(2, '0');
}

/**
 * 구단별 상위 40명 합계 추정입니다(순수 함수).
 * players: SQL_PLAYERS 행. 구단마다 명단을 연봉 높은 순으로 주고, 외국인·신인은 뺀 까닭을 붙입니다.
 */
export function estimateTop40(players, season) {
  const byTeam = new Map();
  let asOf = '';
  for (const p of players || []) {
    const sal = Number(p.salary);
    if (!p.team_id || !(sal > 0)) continue;
    if (!byTeam.has(p.team_id)) byTeam.set(p.team_id, []);
    const row = { player_id: String(p.player_id), name: p.player_name, position: p.position || '' };
    if (sal < FOREIGN_BELOW) Object.assign(row, { status: 'foreign', salary_usd: sal, salary: null });
    else Object.assign(row, { status: isRookie(p.draft_year, season) ? 'rookie' : 'in', salary: Math.round(sal / 10000) });
    byTeam.get(p.team_id).push(row);
    const u = String(p.updated_at || '').slice(0, 10);
    if (u > asOf) asOf = u;
  }
  const teams = [];
  for (const [team, rows] of byTeam) {
    const elig = rows.filter((r) => r.status === 'in').sort((a, b) => b.salary - a.salary || a.name.localeCompare(b.name, 'ko'));
    elig.forEach((r, i) => { r.rank = i + 1; if (i >= TOP_N) r.status = 'out'; });
    const rest = rows.filter((r) => r.status !== 'in' && r.status !== 'out')
      .sort((a, b) => (a.status === b.status ? (b.salary ?? b.salary_usd) - (a.salary ?? a.salary_usd) : a.status === 'rookie' ? -1 : 1));
    const counted = elig.slice(0, TOP_N);
    teams.push({
      team,
      total: counted.reduce((a, r) => a + r.salary, 0),
      counted: counted.length,
      eligible: elig.length,
      foreign: rest.filter((r) => r.status === 'foreign').length,
      rookie: rest.filter((r) => r.status === 'rookie').length,
      players: elig.concat(rest),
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
    const estimate = cur && rows.length ? estimateTop40(rows, cur) : null;
    return json({ seasons, teams, estimate });
  } catch (err) {
    return dbError(err);
  }
}
