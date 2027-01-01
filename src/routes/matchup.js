// 상대 전적(타자 대 투수)입니다(2026-12-31). 화면은 pages/matchup.html 입니다.
//
//     GET /matchup?batter=75847&pitcher=77637
//     → { batter, pitcher, pas: [{ d, g, st, inn, out, base, me, op, sm, so, res, c, desc, p: [공, …] }, …] }
//     GET /players/75847/opponents?role=batter   타자가 많이 상대한 투수 20명(role=pitcher 는 투수가 상대한 타자)
//     → { player_id, n, rows: [{ id, name, team, throw, bat, pa, ab, h, b2, b3, hr, bb, hbp, so, sf, wn, y0, y1 }, …] }
//
//     GET /players/56801/game_pas?game=20260904OBSK02026   투수가 한 경기에서 상대한 타석(게임 카드, 2027-01-01)
//     → { player_id, game, pas: [위 타석 + b 타자 이름, bid 타자 번호, bh 'L'·'R', …] }
//
// 모두 정규시즌만 셉니다. 월·연도·경기로 묶는 일과 비율은 화면이 합니다(js/matchup/view.js).
// 선수 전체 성적은 /players/:id, wOBA 가중치는 kbo_woba_weights_by_season 을 화면이 따로 읽습니다.
//
// 공 하나는 배열입니다: [구종, 구속, 결과, 볼, 스트라이크, px(피트), pz(피트), 좌우 무브먼트(cm), 상하 무브먼트(cm), sz_top, sz_bot].
// 볼·스트라이크와 타석의 out·base·점수는 마지막 공을 던지기 전 값입니다.
import { json, dbError } from '../lib/respond.js';
import { regularSeasonSql } from '../lib/gametype.js';
import { pbpLastSeason } from '../lib/pbpseasons.js';
import { movementCacheControl } from './movementAvg.js';
import { PA_LISTS, codeOf } from './palog.js';

const CLASS = { 1: '1B', 2: '2B', 3: '3B', H: 'HR', B: 'BB', P: 'HBP', F: 'SF', K: 'SO', O: 'OUT' };
/** 타석 결과의 분류입니다. 선수 분석(palog.js)의 글자에서 희생번트와 타격방해만 나눕니다. */
export function paClass(result) {
  const c = codeOf(result);
  if (c === 'X') return PA_LISTS.CI.includes(result) ? 'CI' : 'SH';
  return CLASS[c];
}

const PITCH = { 직구: '포심 패스트볼', 투심: '싱커', 포크: '스플리터' };
const TEAM = { HT: 'KIA', OB: '두산', LG: 'LG', LT: '롯데', SS: '삼성', HH: '한화', NC: 'NC', KT: 'KT' };
/** 문자중계 팀 코드의 그 시즌 이름입니다. */
export function teamName(code, season) {
  if (code === 'SK') return season < 2021 ? 'SK' : 'SSG';
  if (code === 'WO') return season < 2010 ? '히어로즈' : season < 2019 ? '넥센' : '키움';
  return TEAM[code] || code;
}

/** 화면에 보일 타석 결과입니다. '필드 아웃'·'포스 아웃'은 설명을 읽어 타구 종류로 바꿉니다. */
export function resultText(result, desc) {
  if (result !== '필드 아웃' && result !== '포스 아웃') return result;
  if (desc.includes('플라이')) return '뜬공';
  if (desc.includes('라인드라이브')) return '직선타';
  return /땅볼|번트/.test(desc) ? '땅볼' : '범타';
}

/** 설명에서 '타자 이름 : 결과;' 의 결과만 뽑습니다. 괄호부터는 버립니다. */
function descOf(row) {
  const mark = `${row.batter || ''} : `;
  const text = row.description || '';
  const at = text.indexOf(mark);
  if (at < 0) return row.pa_result;
  return text.slice(at + mark.length).split(';')[0].replace(/\s*\(.*/, '').trim();
}

const int = (v) => Number(v) || 0;
const orNull = (v) => (v === undefined ? null : v);
const cm = (inch) => (inch === null || inch === undefined ? null : Math.round(inch * 254) / 100);
const pitchOf = (r) => [PITCH[r.pitch_type] || r.pitch_type || '', r.speed ? Math.round(r.speed) : 0, r.pitch_result, int(r.balls), int(r.strikes),
  orNull(r.px), orNull(r.pz), cm(r.pfx_x), cm(r.pfx_z), orNull(r.sz_top), orNull(r.sz_bot)];

function paGroups(rows) {
  const groups = new Map();
  for (const r of rows) {
    const key = `${r.gameID}|${r.pa_number}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(r);
  }
  return [...groups.values()];
}

const lastOf = (list) => list.filter((r) => r.pa_result).pop();

/** 한 타석(list)을 응답 모양으로 바꿉니다. e 는 결과가 적힌 행이고, 결과 없이 끝난 타석이면 마지막 공입니다. */
function paOf(list, e) {
  const season = Math.floor(e.game_date / 10000);
  const top = e.inning_topbot === '초';
  const desc = e.pa_result ? descOf(e) : '';
  return {
    d: Number(e.game_date),
    g: e.gameID,
    st: e.stadium || '-',
    inn: `${e.inning}회${e.inning_topbot}`,
    out: int(e.outs),
    base: `${e.on_1b_id ? 1 : ''}${e.on_2b_id ? 2 : ''}${e.on_3b_id ? 3 : ''}`,
    me: teamName(top ? e.away : e.home, season),
    op: teamName(top ? e.home : e.away, season),
    sm: top ? e.score_away : e.score_home,
    so: top ? e.score_home : e.score_away,
    res: e.pa_result ? resultText(e.pa_result, desc) : '중단',
    c: e.pa_result ? paClass(e.pa_result) : '',
    desc,
    p: list.filter((r) => r.pitch_result).map(pitchOf),
  };
}

/** 날짜·경기·타석·공 순서로 늘어선 행을 타석으로 묶습니다. 결과가 없는 타석(이닝이 먼저 끝남)은 뺍니다. */
export function buildPas(rows) {
  return paGroups(rows).filter(lastOf).map((list) => paOf(list, lastOf(list)));
}

/**
 * 한 투수의 한 경기 타석입니다. 타자를 더하고, 결과 없이 끝난 타석(투수 교체, 주루사)도 공을 던졌으면 남깁니다.
 * 결과 없는 타석의 res 는 '중단', c 는 빈 글자입니다.
 * 자동 고의4구(2018~)의 '고의 볼'은 던지지 않은 공이라 뺍니다. 그래야 공식 투구 수와 맞습니다.
 */
export function buildGamePas(rows) {
  const side = (r) => (r.stands === '양' ? { 우: 'L', 좌: 'R' }[r.throws] : { 좌: 'L', 우: 'R' }[r.stands]) || null;
  return paGroups(rows).filter((list) => lastOf(list) || list.some((r) => r.pitch_result)).map((list) => {
    const e = lastOf(list) || list.filter((r) => r.pitch_result).pop();
    const thrown = e.pa_result === '자동 고의4구' ? list.filter((r) => r.pitch_result !== '고의 볼') : list;
    return { ...paOf(thrown, e), b: e.batter || '', bid: Number(e.batter_ID) || null, bh: side(e) };
  });
}

const PA_SELECT = `
  SELECT pbp.pbp_id, pbp.game_date, pbp.gameID, pbp.pa_number, pbp.stadium, pbp.inning, pbp.inning_topbot, pbp.home, pbp.away,
         pbp.balls, pbp.strikes, pbp.outs, pbp.pitch_type, pbp.speed, pbp.pitch_result, pbp.pa_result, pbp.description,
         pbp.on_1b_id, pbp.on_2b_id, pbp.on_3b_id, pbp.score_away, pbp.score_home,
         pbp.px, pbp.pz, pbp.pfx_x, pbp.pfx_z, pbp.sz_top, pbp.sz_bot, pbp.batter`;

/** 묶는 값은 (타자, 투수)입니다. 두 선수의 색인을 함께 써서 새 표 없이도 가볍습니다. */
export const matchupSql = () => `${PA_SELECT}
  FROM play_by_play pbp
  WHERE pbp.batter_ID = ? AND pbp.pitcher_ID = ?
  AND ${regularSeasonSql('pbp')}
  ORDER BY pbp.game_date, pbp.gameID, pbp.pa_number, pbp.pitch_number, pbp.pbp_id`;

const idOf = (v) => (/^\d{1,9}$/.test(v || '') ? Number(v) : null);

export async function matchup(request, env) {
  const q = new URL(request.url).searchParams;
  const batter = idOf(q.get('batter'));
  const pitcher = idOf(q.get('pitcher'));
  if (batter === null || pitcher === null) return json({ detail: 'batter 와 pitcher 는 선수 번호입니다' }, 400);
  try {
    const { results } = await env.MYSQL.prepare(matchupSql()).bind(batter, pitcher).all();
    const res = json({ batter, pitcher, pas: buildPas(results || []) });
    res.headers.set('cache-control', movementCacheControl(pbpLastSeason()));
    return res;
  } catch (err) {
    return dbError(err);
  }
}

/** 묶는 값은 (경기, 투수)입니다. 경기 색인(idx_pbp_game)으로 그 경기의 300행 남짓만 읽습니다. */
export const gamePasSql = () => `${PA_SELECT}, pbp.batter_ID, pbp.stands, pbp.throws
  FROM play_by_play pbp
  WHERE pbp.gameID = ? AND pbp.pitcher_ID = ?
  AND ${regularSeasonSql('pbp')}
  ORDER BY pbp.pa_number, pbp.pitch_number, pbp.pbp_id`;

export async function gamePas(request, env, ctx, params) {
  const id = idOf(params.id);
  const game = new URL(request.url).searchParams.get('game') || '';
  if (id === null || !/^\d{8}[A-Z]{4}\d{5}$/.test(game)) return json({ detail: '선수 번호와 game(경기 ID)이 필요합니다' }, 400);
  try {
    const { results } = await env.MYSQL.prepare(gamePasSql()).bind(game, id).all();
    const res = json({ player_id: id, game, pas: buildGamePas(results || []) });
    res.headers.set('cache-control', movementCacheControl(pbpLastSeason()));
    return res;
  } catch (err) {
    return dbError(err);
  }
}

export const OPPONENT_LIMIT = 20;
const { B1, BB, SO, HBP, SF, SAC, CI } = PA_LISTS;
const sum = (list) => `SUM(CASE WHEN x.res IN (${[...new Set(list)].map((r) => `'${r}'`).join(', ')}) THEN x.n ELSE 0 END)`;
const NOT_AB = [...BB, ...HBP, ...SAC, ...CI];
const OPP_SUMS = [
  ['pa', 'SUM(x.n)'],
  ['ab', `SUM(x.n) - ${sum(NOT_AB)}`],
  ['h', sum([...B1, '2루타', '3루타', '홈런'])],
  ['b2', sum(['2루타'])],
  ['b3', sum(['3루타'])],
  ['hr', sum(['홈런'])],
  ['bb', sum(BB)],
  ['hbp', sum(HBP)],
  ['so', sum(SO)],
  ['sf', sum(SF)],
];
// wOBA 분자입니다. 타석마다 그해 가중치를 씁니다. 가중치가 없는 시즌이 끼면 null 입니다.
const WN = `CASE WHEN COUNT(w.season) < COUNT(*) THEN NULL ELSE ${[[B1, 'fg_w1B'], [['2루타'], 'fg_w2B'], [['3루타'], 'fg_w3B'], [['홈런'], 'fg_wHR'], [BB, 'fg_wBB'], [HBP, 'fg_wHBP']]
  .map(([list, col]) => sum(list).replace('THEN x.n', `THEN x.n * w.${col}`)).join(' + ')} END`;

/**
 * 많이 상대한 선수입니다. 묶는 값은 선수 번호 하나입니다.
 * 그 선수의 모든 공을 읽어 2~6초 걸립니다. 표를 더 만들지 않고(2026-12-31 evan 결정) 엣지 캐시로 버팁니다.
 */
export function opponentsSql(role) {
  const [me, other] = role === 'batter' ? ['batter_ID', 'pitcher_ID'] : ['pitcher_ID', 'batter_ID'];
  return `
  SELECT t.*, p.player_name AS name, p.team_id AS team, p.throw AS throws, p.bat AS bat
  FROM (
    SELECT x.opp AS opp, ${OPP_SUMS.map(([k, e]) => `${e} AS ${k}`).join(',\n           ')},
           ${WN} AS wn, MIN(x.season) AS y0, MAX(x.season) AS y1, COUNT(*) OVER () AS total
    FROM (
      SELECT pbp.${other} AS opp, pbp.pa_result AS res, CAST(FLOOR(pbp.game_date / 10000) AS SIGNED) AS season, COUNT(*) AS n
      FROM play_by_play pbp
      WHERE pbp.${me} = ? AND pbp.${other} > 0 AND pbp.pa_result <> ''
      AND ${regularSeasonSql('pbp')}
      GROUP BY opp, res, season
    ) AS x
    LEFT JOIN kbo_woba_weights_by_season AS w ON w.season = x.season
    GROUP BY x.opp
    ORDER BY pa DESC, opp
    LIMIT ${OPPONENT_LIMIT}
  ) AS t
  JOIN players AS p ON p.player_id = t.opp
  ORDER BY t.pa DESC, t.opp`;
}

// 엣지에 일주일 둡니다. 새 기록을 넣으면 적재 작업이 엣지를 비웁니다(/admin/purge-cache).
const OPPONENT_CACHE = 'public, max-age=60, s-maxage=604800, stale-while-revalidate=2592000';

export async function opponents(request, env, ctx, params) {
  const role = new URL(request.url).searchParams.get('role');
  const id = idOf(params.id);
  if (id === null || (role !== 'batter' && role !== 'pitcher')) return json({ detail: "role 은 'batter' 나 'pitcher' 입니다" }, 400);
  try {
    const { results } = await env.MYSQL.prepare(opponentsSql(role)).bind(id).all();
    const rows = (results || []).map((r) => ({
      id: Number(r.opp),
      name: r.name,
      team: r.team || '',
      throw: r.throws || '',
      bat: r.bat || '',
      ...Object.fromEntries(OPP_SUMS.map(([k]) => [k, Number(r[k])])),
      wn: r.wn === null ? null : Number(r.wn),
      y0: Number(r.y0),
      y1: Number(r.y1),
    }));
    const res = json({ player_id: id, n: results && results.length ? Number(results[0].total) : 0, rows });
    res.headers.set('cache-control', OPPONENT_CACHE);
    return res;
  } catch (err) {
    return dbError(err);
  }
}
