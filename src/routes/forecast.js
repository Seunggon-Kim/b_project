// 타자 wRC+ 3년 예측입니다(2026-12-25).
//
//     GET /stats/forecast          선수 통계 타격 탭의 '예측' 보기
//     GET /players/:id/forecast    선수 분석의 예측 카드
//
// 표 batter_wrc_forecast 는 주간 작업(forecast/build_wrc_forecast.py)이 미리 계산합니다.
// 병역 표(player_military)는 여기서만 읽습니다. 밖으로는 '군 복무'와 '미필' 두 표시만 보냅니다.
// 상태·기간·출처는 보내지 않습니다. '군 복무'인 해는 값과 범위도 보내지 않습니다.
import { json, dbError } from '../lib/respond.js';
import { applyMove, loadMoves, robustPlayerLookup } from './players.js';

export const AWAY = '군 복무';
export const UNSERVED = '미필';

// wRC_half 는 선수 통계·선수 분석 화면의 wRC+ 와 같은 값입니다.
const SELECT = `SELECT f.player_id, f.season, f.base_season, f.wrc_plus, f.lo, f.hi, f.comps,
    p.player_name AS name, p.position AS pos, p.birthday, o.player_team AS team, w.wRC_half AS base_wrc,
    m.status, m.out_from, m.out_to
  FROM batter_wrc_forecast f
  JOIN players p ON p.player_id = f.player_id
  LEFT JOIN kbo_official_batter_stats o ON o.player_id = f.player_id AND o.season = f.base_season
  LEFT JOIN wrc_plus_comparison w ON w.batter_ID = f.player_id AND w.season = f.base_season
  LEFT JOIN player_military m ON m.player_id = f.player_id`;
export const LIST_SQL = `${SELECT} ORDER BY f.player_id, f.season`;
export const ONE_SQL = `${SELECT} WHERE f.player_id = ? ORDER BY f.season`;
export const HISTORY_SQL = 'SELECT season, wRC_half AS wrc FROM wrc_plus_comparison '
  + 'WHERE batter_ID = ? AND season <= ? AND wRC_half IS NOT NULL ORDER BY season';

const num = (v) => (v === null || v === undefined ? null : Number(v));

/** 예측하는 해가 복무로 빠질 시즌인지 봅니다. */
export function isAway(r) {
  const season = Number(r.season);
  return r.out_from !== null && r.out_from !== undefined && Number(r.out_from) <= season && season <= Number(r.out_to);
}

/** 한 해의 예측입니다. 빠질 시즌이면 값 대신 '군 복무'만 담습니다. */
function cell(r) {
  const season = Number(r.season);
  if (isAway(r)) return { season, note: AWAY };
  return { season, wrc: Number(r.wrc_plus), lo: Number(r.lo), hi: Number(r.hi) };
}

/**
 * 질의 줄(선수 × 해)을 선수마다 한 줄로 묶습니다. moves 는 이적 줄(player_moves)입니다.
 * 타석·WAR 예측(warforecast.js)도 씁니다. opt.cell 은 한 해의 값, opt.base 는 마지막 시즌 값의 칸 이름입니다.
 */
export function group(rows, moves, opt = { cell, base: ['base_wrc'] }) {
  const by = new Map();
  for (const r of rows || []) {
    const id = Number(r.player_id);
    if (!by.has(id)) {
      const base = Number(r.base_season);
      by.set(id, {
        player_id: id, name: r.name, pos: r.pos || null,
        team: applyMove({ player_id: id }, moves, base).team_id || r.team || null,
        // 화면의 나이는 선수 분석 표와 같이 연도 − 태어난 연도입니다(예측 첫 해 기준).
        age: r.birthday ? base + 1 - Number(String(r.birthday).slice(0, 4)) : null,
        ...Object.fromEntries(opt.base.map((k) => [k, num(r[k])])), note: r.status === UNSERVED ? UNSERVED : null, forecast: [],
      });
    }
    by.get(id).forecast.push(opt.cell(r));
  }
  return [...by.values()];
}

export async function forecastList(request, env) {
  try {
    const db = env.MYSQL;
    const { results } = await db.prepare(LIST_SQL).all();
    const rows = results || [];
    const moves = await loadMoves(db, rows.map((r) => r.player_id));
    return json({
      base_season: rows.length ? Number(rows[0].base_season) : null,
      seasons: [...new Set(rows.map((r) => Number(r.season)))].sort((a, b) => a - b),
      players: group(rows, moves),
    });
  } catch (err) {
    return dbError(err);
  }
}

/** 비슷했던 타자의 [선수, 시즌]에 이름과 그해 wRC+ 를 붙입니다. */
async function withNames(db, comps) {
  if (!comps.length) return [];
  const { results } = await db.prepare(
    `SELECT p.player_id, p.player_name, w.season, w.wRC_half AS wrc FROM players p
     LEFT JOIN wrc_plus_comparison w ON w.batter_ID = p.player_id WHERE p.player_id IN (${comps.map(() => '?').join(',')})`,
  ).bind(...comps.map((c) => c[0])).all();
  const names = new Map(), wrc = new Map();
  for (const r of results || []) {
    names.set(Number(r.player_id), r.player_name);
    wrc.set(`${r.player_id}:${r.season}`, num(r.wrc));
  }
  return comps.filter((c) => names.has(c[0]))
    .map(([id, season]) => ({ player_id: id, name: names.get(id), season, wrc: wrc.get(`${id}:${season}`) ?? null }));
}

export async function playerForecast(request, env, ctx, params) {
  try {
    const db = env.MYSQL;
    const player = await robustPlayerLookup(db, params.id);
    if (!player) return json({ detail: 'Player not found' }, 404);
    const id = Number(player.player_id);
    const { results } = await db.prepare(ONE_SQL).bind(id).all();
    const rows = results || [];
    // 예측 대상이 아닌 선수(투수, 마지막 시즌 100타석 미만 등)입니다. 화면은 카드를 보이지 않습니다.
    if (!rows.length) return json({ player_id: id, forecast: [] });
    const [me] = group(rows, []);
    const base = Number(rows[0].base_season);
    const history = await db.prepare(HISTORY_SQL).bind(id, base).all();
    return json({
      player_id: id, base_season: base, note: me.note, forecast: me.forecast,
      history: (history.results || []).map((r) => ({ season: Number(r.season), wrc: Number(r.wrc) })),
      comps: await withNames(db, JSON.parse(rows[0].comps)),
    });
  } catch (err) {
    return dbError(err);
  }
}
