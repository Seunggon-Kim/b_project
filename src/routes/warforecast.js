// 타석·WAR 3년 예측입니다(2026-12-25).
//
//     GET /stats/war-forecast?kind=bat    선수 통계 '예측' 묶음의 '타석·WAR' 보기
//     GET /players/:id/war-forecast       선수 분석의 예측 카드
//
// 표 batter_war_forecast 는 주간 작업(forecast/build_war_forecast.py)이 미리 계산합니다. 국내 타자만 있습니다.
// 값은 그해 100타석 이상 들어섰을 때의 값이고, chance 는 그럴 가능성(0~1)입니다.
// 병역은 wRC+ 예측(forecast.js)과 같이 '군 복무'와 '미필' 두 표시로만 나갑니다. '군 복무'인 해는
// 값, 범위, 가능성을 모두 보내지 않습니다.
import { json, dbError } from '../lib/respond.js';
import { AWAY, group, isAway } from './forecast.js';
import { loadMoves, robustPlayerLookup } from './players.js';

const SELECT = {
  bat: `SELECT f.player_id, f.season, f.base_season, f.pa AS vol, f.pa_lo AS vol_lo, f.pa_hi AS vol_hi,
    f.war, f.war_lo AS lo, f.war_hi AS hi, f.chance,
    p.player_name AS name, p.position AS pos, p.birthday, o.player_team AS team, w.war AS base_war, w.pa AS base_vol,
    m.status, m.out_from, m.out_to
  FROM batter_war_forecast f
  JOIN players p ON p.player_id = f.player_id
  LEFT JOIN kbo_official_batter_stats o ON o.player_id = f.player_id AND o.season = f.base_season
  LEFT JOIN batter_war_season w ON w.player_id = f.player_id AND w.season = f.base_season
  LEFT JOIN player_military m ON m.player_id = f.player_id`,
};
export const LIST_SQL = { bat: `${SELECT.bat} ORDER BY f.player_id, f.season` };
export const ONE_SQL = { bat: `${SELECT.bat} WHERE f.player_id = ? ORDER BY f.season` };
export const HISTORY_SQL = { bat: 'SELECT season, war FROM batter_war_season WHERE player_id = ? AND season <= ? ORDER BY season' };

const VALUES = ['vol', 'vol_lo', 'vol_hi', 'war', 'lo', 'hi', 'chance'];

/** 한 해의 예측입니다. 빠질 시즌이면 값 대신 '군 복무'만 담습니다. */
function cell(r) {
  const season = Number(r.season);
  if (isAway(r)) return { season, note: AWAY };
  return { season, ...Object.fromEntries(VALUES.map((k) => [k, Number(r[k])])) };
}

/** 앞 칸(이름, 팀, 나이, 병역 표시)은 wRC+ 예측과 같은 함수가 만듭니다. */
const players = (rows, moves) => group(rows, moves, { cell, base: ['base_war', 'base_vol'] });

export async function warForecastList(request, env) {
  const kind = new URL(request.url).searchParams.get('kind') || '';
  if (!Object.hasOwn(LIST_SQL, kind)) return json({ detail: "kind 는 'bat' 입니다" }, 400);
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
    const { results } = await db.prepare(ONE_SQL.bat).bind(id).all();
    const rows = results || [];
    // 예측 대상이 아닌 선수(외국인, 마지막 시즌 100타석 미만 등)입니다.
    if (!rows.length) return json({ player_id: id, forecast: [] });
    const [me] = players(rows, []);
    const base = Number(rows[0].base_season);
    const history = await db.prepare(HISTORY_SQL.bat).bind(id, base).all();
    return json({
      player_id: id, kind: 'bat', base_season: base, note: me.note, forecast: me.forecast,
      history: (history.results || []).map((r) => ({ season: Number(r.season), war: Number(r.war) })),
      comps: [],
    });
  } catch (err) {
    return dbError(err);
  }
}
