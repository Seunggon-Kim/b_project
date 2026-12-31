// 다음 시즌 연봉 예상입니다(2026-12-31). 설계: docs/superpowers/specs/2026-12-31-salary-forecast-design.md
//
//     GET /stats/salary_forecast    팀 통계 화면 '연봉 효율' 탭의 '연봉 예상'
//     → { season, base_season, min_salary, known: { count, inside }, players }
//
// 예상은 salary_forecast 표에 미리 넣어 둔 값이고, 금액은 모두 만원입니다. 발표가 나와도 예상은 바꾸지 않습니다.
// 예상을 넣은 뒤 다년 계약을 맺었거나 은퇴한 선수는 여기서 뺍니다. 병역은 '군 복무'인지만 내보냅니다.
import { json, dbError } from '../lib/respond.js';
import { AWAY, isAway } from './forecast.js';
import { minSalary } from './payvalue.js';
import { applyMove, loadMoves } from './players.js';

const SQL_CUR = 'SELECT season, base_season FROM salary_forecast ORDER BY season DESC LIMIT 1';
const SQL_ROWS = `SELECT f.player_id, f.salary_lo AS lo, f.salary_mid AS mid, f.salary_hi AS hi, p.player_name, p.position,
    s.team_id, s.salary_manwon AS pay, m.out_from, m.out_to
  FROM salary_forecast f JOIN players p ON p.player_id = f.player_id
    JOIN player_salary_season s ON s.player_id = f.player_id AND s.season = f.base_season
    LEFT JOIN player_military m ON m.player_id = f.player_id
  WHERE f.season = ?`;
const SQL_WAR = `SELECT player_id, war, 'bat' AS kind FROM batter_war_season WHERE season = ?
  UNION ALL SELECT player_id, war, 'pit' AS kind FROM pitcher_war_season WHERE season = ?`;
const SQL_CONTRACTS = `SELECT player_id FROM fa_contracts
  WHERE voided = 0 AND player_id IS NOT NULL AND first_season <= ? AND last_season >= ?`;
const SQL_OFFICIAL = 'SELECT player_id, salary_manwon FROM player_salary_season WHERE season = ?';
const SQL_NEWS = 'SELECT player_id, salary_manwon, source_title, source_url, source_date FROM player_salary_news WHERE season = ?';

const byId = (rows) => new Map(rows.map((r) => [Number(r.player_id), r]));

/** 표에서 읽은 줄로 응답을 만듭니다(순수 함수). */
export function shape({ season, base, rows, war, contracts, official, news, moves }) {
  const wars = new Map(), signed = byId(contracts), paid = byId(official), told = byId(news);
  const until = moves.filter((m) => Number(m.season) <= season);
  for (const r of war) {
    const id = Number(r.player_id);
    wars.set(id, { war: (wars.get(id)?.war || 0) + Number(r.war || 0), kind: r.kind });
  }
  const players = [];
  for (const r of rows) {
    const id = Number(r.player_id), got = applyMove({ player_id: id }, until, base);
    if (signed.has(id) || (got.move && !got.is_active)) continue;
    const away = isAway({ ...r, season }), article = told.get(id), found = paid.get(id) || article;
    const actual = found ? Number(found.salary_manwon) : null;
    players.push({
      player_id: id, name: r.player_name, team: got.team_id || r.team_id,
      kind: r.position ? (r.position === '투수' ? 'pit' : 'bat') : wars.get(id)?.kind ?? null,
      pay: Number(r.pay), war: Math.round((wars.get(id)?.war || 0) * 100) / 100,
      lo: away ? null : Number(r.lo), mid: away ? null : Number(r.mid), hi: away ? null : Number(r.hi), why: away ? AWAY : null,
      actual,
      source: article && Number(article.salary_manwon) === actual
        ? { title: article.source_title, date: String(article.source_date).slice(0, 10), url: article.source_url } : null,
    });
  }
  players.sort((a, b) => b.pay - a.pay || a.name.localeCompare(b.name, 'ko'));
  const known = players.filter((p) => p.actual !== null && !p.why);
  return {
    season, base_season: base, min_salary: minSalary(season),
    known: { count: known.length, inside: known.filter((p) => p.lo <= p.actual && p.actual <= p.hi).length },
    players,
  };
}

export async function salaryForecast(request, env) {
  try {
    const db = env.MYSQL;
    const cur = await db.prepare(SQL_CUR).first();
    if (!cur) return json({ season: null, base_season: null, min_salary: null, known: { count: 0, inside: 0 }, players: [] });
    const season = Number(cur.season), base = Number(cur.base_season);
    const all = async (sql, ...args) => (await db.prepare(sql).bind(...args).all()).results || [];
    const [rows, war, contracts, official, news] = await Promise.all([
      all(SQL_ROWS, season), all(SQL_WAR, base, base), all(SQL_CONTRACTS, season, season), all(SQL_OFFICIAL, season), all(SQL_NEWS, season),
    ]);
    const moves = await loadMoves(db, rows.map((r) => r.player_id));
    return json(shape({ season, base, rows, war, contracts, official, news, moves }));
  } catch (err) {
    return dbError(err);
  }
}
