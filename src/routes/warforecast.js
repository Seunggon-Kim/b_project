// 타자 타석·WAR 과 투수 이닝·WAR 의 3년 예측입니다(2026-12-25).
//
//     GET /stats/war-forecast?kind=bat    선수 통계 타격 탭 '예측' 묶음의 '타석·WAR' 보기
//     GET /stats/war-forecast?kind=pit    선수 통계 투구 탭의 '예측' 묶음(선발·구원)
//     GET /players/:id/war-forecast       선수 분석의 예측 카드
//
// 표 batter_war_forecast·pitcher_war_forecast 는 주간 작업(forecast/build_war_forecast.py)이 미리 계산합니다.
// 국내 선수만 있습니다. 값은 그해 100타석 이상 들어섰을 때(투수는 30이닝 이상 던졌을 때)의 값이고,
// chance 는 그럴 가능성(0~1)입니다. vol 은 타석 또는 이닝, 투수의 role 은 SP(선발)나 RP(구원)입니다.
// 병역은 wRC+ 예측(forecast.js)과 같이 '군 복무'와 '미필' 두 표시로만 나갑니다. '군 복무'인 해는
// 값, 범위, 가능성을 모두 보내지 않습니다.
import { json, dbError } from '../lib/respond.js';
import { AWAY, group, isAway } from './forecast.js';
import { loadMoves, robustPlayerLookup } from './players.js';

const SELECT = {
  bat: `SELECT f.player_id, f.season, f.base_season, f.pa AS vol, f.pa_lo AS vol_lo, f.pa_hi AS vol_hi,
    f.war, f.war_lo AS lo, f.war_hi AS hi, f.chance, f.comps,
    p.player_name AS name, p.position AS pos, p.birthday, o.player_team AS team, w.war AS base_war, w.pa AS base_vol,
    m.status, m.out_from, m.out_to
  FROM batter_war_forecast f
  JOIN players p ON p.player_id = f.player_id
  LEFT JOIN kbo_official_batter_stats o ON o.player_id = f.player_id AND o.season = f.base_season
  LEFT JOIN batter_war_season w ON w.player_id = f.player_id AND w.season = f.base_season
  LEFT JOIN player_military m ON m.player_id = f.player_id`,
  pit: `SELECT f.player_id, f.season, f.base_season, f.role, f.ip AS vol, f.ip_lo AS vol_lo, f.ip_hi AS vol_hi,
    f.war, f.war_lo AS lo, f.war_hi AS hi, f.chance, f.comps,
    p.player_name AS name, p.position AS pos, p.birthday, o.player_team AS team, w.war AS base_war, w.ip_sp + w.ip_rp AS base_vol,
    m.status, m.out_from, m.out_to
  FROM pitcher_war_forecast f
  JOIN players p ON p.player_id = f.player_id
  LEFT JOIN kbo_official_pitcher_stats o ON o.player_id = f.player_id AND o.season = f.base_season
  LEFT JOIN pitcher_war_season w ON w.player_id = f.player_id AND w.season = f.base_season
  LEFT JOIN player_military m ON m.player_id = f.player_id`,
};
export const LIST_SQL = { bat: `${SELECT.bat} ORDER BY f.player_id, f.season`, pit: `${SELECT.pit} ORDER BY f.player_id, f.season` };
export const ONE_SQL = {
  bat: `${SELECT.bat} WHERE f.player_id = ? ORDER BY f.season`,
  pit: `${SELECT.pit} WHERE f.player_id = ? ORDER BY f.season`,
};
export const HISTORY_SQL = {
  bat: 'SELECT season, war FROM batter_war_season WHERE player_id = ? AND season <= ? ORDER BY season',
  pit: 'SELECT season, war FROM pitcher_war_season WHERE player_id = ? AND season <= ? ORDER BY season',
};

const VALUES = ['vol', 'vol_lo', 'vol_hi', 'war', 'lo', 'hi', 'chance'];

/** 한 해의 예측입니다. 빠질 시즌이면 값 대신 '군 복무'만 담습니다. */
function cell(r) {
  const season = Number(r.season);
  if (isAway(r)) return { season, note: AWAY };
  return { season, ...Object.fromEntries(VALUES.map((k) => [k, Number(r[k])])) };
}

/** 앞 칸(이름, 팀, 나이, 병역 표시)은 wRC+ 예측과 같은 함수가 만듭니다. 투수는 역할을 붙입니다. */
function players(rows, moves) {
  const role = new Map(rows.map((r) => [Number(r.player_id), r.role]));
  return group(rows, moves, { cell, base: ['base_war', 'base_vol'] })
    .map((p) => (role.get(p.player_id) ? { ...p, role: role.get(p.player_id) } : p));
}

const WAR_TABLE = { bat: 'batter_war_season', pit: 'pitcher_war_season' };

/** 비슷했던 선수의 [선수, 시즌]에 이름과 그해 WAR 을 붙입니다. 순서는 가까운 순입니다. */
async function withNames(db, kind, comps) {
  if (!comps.length) return [];
  const { results } = await db.prepare(
    `SELECT p.player_id, p.player_name, w.season, w.war FROM players p
     LEFT JOIN ${WAR_TABLE[kind]} w ON w.player_id = p.player_id WHERE p.player_id IN (${comps.map(() => '?').join(',')})`,
  ).bind(...comps.map((c) => c[0])).all();
  const names = new Map(), war = new Map();
  for (const r of results || []) {
    names.set(Number(r.player_id), r.player_name);
    if (r.war !== null && r.war !== undefined) war.set(`${r.player_id}:${r.season}`, Number(r.war));
  }
  return comps.filter((c) => names.has(c[0]))
    .map(([id, season]) => ({ player_id: id, name: names.get(id), season, war: war.get(`${id}:${season}`) ?? null }));
}

export async function warForecastList(request, env) {
  const kind = new URL(request.url).searchParams.get('kind') || '';
  if (!Object.hasOwn(LIST_SQL, kind)) return json({ detail: "kind 는 'bat' 이나 'pit' 입니다" }, 400);
  try {
    const db = env.MYSQL;
    const { results } = await db.prepare(LIST_SQL[kind]).all();
    const rows = results || [];
    const moves = await loadMoves(db, rows.map((r) => r.player_id));
    return json({
      kind,
      base_season: rows.length ? Number(rows[0].base_season) : null,
      seasons: [...new Set(rows.map((r) => Number(r.season)))].sort((a, b) => a - b),
      players: players(rows, moves),
    });
  } catch (err) {
    return dbError(err);
  }
}

export async function playerWarForecast(request, env, ctx, params) {
  try {
    const db = env.MYSQL;
    const player = await robustPlayerLookup(db, params.id);
    if (!player) return json({ detail: 'Player not found' }, 404);
    const id = Number(player.player_id);
    // 한 선수는 두 표 가운데 한 곳에만 있습니다. 타자 표에 없으면 투수 표를 봅니다.
    let kind = 'bat', rows = [];
    for (kind of ['bat', 'pit']) {
      rows = (await db.prepare(ONE_SQL[kind]).bind(id).all()).results || [];
      if (rows.length) break;
    }
    // 예측 대상이 아닌 선수(외국인, 마지막 시즌 100타석이나 30이닝 미만 등)입니다.
    if (!rows.length) return json({ player_id: id, forecast: [] });
    const [me] = players(rows, []);
    const base = Number(rows[0].base_season);
    const history = await db.prepare(HISTORY_SQL[kind]).bind(id, base).all();
    return json({
      player_id: id, kind, ...(me.role ? { role: me.role } : {}), base_season: base, note: me.note, forecast: me.forecast,
      history: (history.results || []).map((r) => ({ season: Number(r.season), war: Number(r.war) })),
      comps: await withNames(db, kind, JSON.parse(rows[0].comps)),
    });
  } catch (err) {
    return dbError(err);
  }
}
