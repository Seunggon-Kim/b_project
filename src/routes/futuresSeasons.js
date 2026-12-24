// 선수의 퓨처스(2군) 시즌 기록입니다(2026-12-24). 선수 분석 Standard 표의 '퓨처스' 보기가 부릅니다.
//
// 저장된 표(futures_season_stats)만 읽습니다. KBO 사이트를 그때그때 읽던 /futures/* 경로와 다릅니다.
// 그쪽은 410 그대로입니다(lib/respond.js 의 kboTosGone).
//
//     GET /players/90001/futures
//     → { player_id, batter: [{ season, team, G, … }], pitcher: [{ season, team, IP: '20 1/3', … }] }
import { json, dbError } from '../lib/respond.js';
import { robustPlayerLookup } from './players.js';

export const FUT_COLS = {
  batter: ['G', 'PA', 'AB', 'R', 'H', 'double_hit', 'triple_hit', 'HR', 'RBI', 'SB', 'BB', 'HBP', 'SO', 'AVG', 'OBP', 'SLG'],
  pitcher: ['W', 'L', 'ERA', 'G', 'SV', 'HLD', 'IP', 'TBF', 'H', 'R', 'ER', 'HR', 'BB', 'HBP', 'SO'],
};

// 한 해에 두 팀 줄이 있는 것은 2019년 경찰 야구단에서 전역한 선수뿐입니다. 먼저 뛴 경찰을 앞에 둡니다.
const ALL = [...new Set([...FUT_COLS.batter, ...FUT_COLS.pitcher])];
const SQL = `SELECT kind, season, team, ${ALL.map((c) => `\`${c}\``).join(', ')} FROM futures_season_stats
  WHERE player_id = ? ORDER BY season, kind, team = '경찰' DESC, team`;

/** 표의 칸은 모두 글자입니다. 이닝('20 1/3')만 글자로 두고 나머지는 숫자로 바꿉니다. */
function value(col, v) {
  if (v === null || v === undefined || v === '') return null;
  if (col === 'IP') return String(v);
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

export async function futuresSeasons(request, env, ctx, params) {
  try {
    const db = env.MYSQL;
    const player = await robustPlayerLookup(db, params.id);
    if (!player) return json({ detail: 'Player not found' }, 404);
    const { results } = await db.prepare(SQL).bind(Number(player.player_id)).all();
    const out = { player_id: params.id, batter: [], pitcher: [] };
    for (const r of results || []) {
      if (!FUT_COLS[r.kind]) continue;
      const o = { season: Number(r.season), team: r.team || null };
      for (const c of FUT_COLS[r.kind]) o[c] = value(c, r[c]);
      out[r.kind].push(o);
    }
    return json(out);
  } catch (err) {
    return dbError(err);
  }
}
