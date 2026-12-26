// 뎁스차트입니다(2026-12-26). 설계: docs/superpowers/specs/2026-12-26-depth-chart-design.md
//
//     GET /stats/depth_chart    팀 통계 화면의 '뎁스차트' 탭
//     → { season, next_season, open: [구단],
//         actual: { 구단: { 자리: [{ player_id, name, tag, birth, main, n, share }] } },
//         next: { 구단: { 자리: { war, plus, players: [{ player_id, name, tag, birth, main, foreign, fa, vol, war, wrc, share }] } } } | null }
//
// 자리는 '2'~'10'(포수~우익수, 지명타자), 'SP', 'RP' 입니다. actual 은 마지막으로 끝난 시즌의 기용, next 는 그다음 시즌의 예상입니다.
// 병역 표는 뺄 선수를 가릴 때만 읽습니다. 빠진 선수의 이름·인원·까닭은 보내지 않습니다.
import { json, dbError } from '../lib/respond.js';
import { isAway } from './forecast.js';
import { applyMove, currentTeam, loadMoves } from './players.js';

const FIELD = [2, 3, 4, 5, 6, 7, 8, 9], DH = 10, PITCHER = 1, FIELDED_BAT = 0;
const BAT = [...FIELD, DH].map(String), PIT = ['SP', 'RP'];
export const SPOTS = [...BAT, ...PIT];
const LEAST = 0.03;          // 그 자리 한 시즌의 3% 이상을 맡은 선수만 올립니다
const SECOND = 0.3;          // 재계약 외국인 타자의 둘째 자리는 몫이 30% 이상일 때만 올립니다
const FOREIGN = '외국인', QUOTA = { 외국인: 3, 아시아쿼터: 1 };

const SQL_USAGE = `SELECT season, team_id, player_id, pos, n, is_foreign FROM depth_usage_season
  WHERE season = (SELECT MAX(season) FROM depth_usage_season)`;
const SQL_PLAYERS = `SELECT player_id, player_name, team_id, birthday FROM players
  WHERE player_id IN (SELECT player_id FROM depth_usage_season)`;
const SQL_INNINGS = 'SELECT player_id, ip_sp, ip_rp FROM pitcher_war_season WHERE season = ?';
const SQL_BAT = 'SELECT player_id, base_season, pa AS vol, war FROM batter_war_forecast WHERE season = ?';
const SQL_PIT = 'SELECT player_id, base_season, role, ip AS vol, war FROM pitcher_war_forecast WHERE season = ?';
const SQL_WRC = 'SELECT player_id, base_season, wrc_plus FROM batter_wrc_forecast WHERE season = ?';
const SQL_FOREIGN = 'SELECT player_id, base_season, role, vol_mix, war_mix, vol_dom, war_dom FROM foreign_war_forecast WHERE season = ?';
const SQL_ROSTER = 'SELECT kind, player_id, player_name, team_id, quota, is_new, pos FROM depth_roster WHERE season = ?';
const SQL_MILITARY = 'SELECT player_id, out_from, out_to FROM player_military';
const SQL_CONTRACTS = 'SELECT player_id FROM fa_contracts WHERE voided = 0 AND player_id IS NOT NULL AND first_season <= ? AND last_season >= ?';

const num = (v) => (v === null || v === undefined ? null : Number(v));
const sum = (rows, f) => rows.reduce((a, r) => a + f(r), 0);
const blank = (value) => Object.fromEntries(SPOTS.map((p) => [p, value()]));
const byId = (rows) => new Map(rows.map((r) => [Number(r.player_id), r]));

/** 기용 줄을 선수마다, 구단마다 묶고 자리의 기준을 구합니다. */
export function tally(usage) {
  const total = {}, players = new Map();
  for (const r of usage) {
    const id = Number(r.player_id), pos = Number(r.pos), n = Number(r.n), t = r.team_id;
    (total[t] ??= {})[pos] = (total[t][pos] || 0) + n;
    if (!players.has(id)) players.set(id, { foreign: false, all: {}, teams: {} });
    const p = players.get(id);
    p.foreign = p.foreign || Number(r.is_foreign) === 1;
    p.all[pos] = (p.all[pos] || 0) + n;
    (p.teams[t] ??= {})[pos] = (p.teams[t][pos] || 0) + n;
  }
  const teams = Object.keys(total);
  return {
    total, players, teams,
    leastField: (LEAST * sum(teams, (t) => sum(FIELD, (p) => total[t][p] || 0))) / FIELD.length / teams.length,
    leastDh: (LEAST * sum(teams, (t) => total[t][DH] || 0)) / teams.length,
  };
}

/**
 * 한 타자가 자리마다 맡은 몫입니다(순수 함수). c 는 { pos: 타석 } 입니다.
 * 기준에 못 미친 자리는 빼고 남은 몫의 합이 1입니다. 몫이 가장 큰 자리가 주 위치입니다.
 */
export function shares(c, { leastField, leastDh }) {
  const kept = FIELD.filter((p) => (c[p] || 0) >= leastField && c[p]);
  const dh = (c[DH] || 0) >= leastDh && c[DH] ? c[DH] : 0;
  const dhPart = !dh ? 0 : kept.length ? dh / (dh + (c[FIELDED_BAT] || 0)) : 1;
  const all = sum(kept, (p) => c[p]);
  const out = kept.map((p) => ({ pos: p, part: ((1 - dhPart) * c[p]) / all }));
  if (dh) out.push({ pos: DH, part: dhPart });
  const top = Math.max(...out.map((x) => x.part));
  return out.map((x) => ({ ...x, main: x.part === top }));
}

/** 투수의 이닝을 팀별로 나눕니다. 시즌 중에 옮긴 투수는 팀마다 상대한 타석의 비율로 나눕니다. */
function inningsByTeam(innings, base) {
  const out = Object.fromEntries(base.teams.map((t) => [t, { SP: [], RP: [] }]));
  for (const r of innings) {
    const p = base.players.get(Number(r.player_id));
    if (!p || !p.all[PITCHER]) continue;
    for (const [t, c] of Object.entries(p.teams)) {
      const part = (c[PITCHER] || 0) / p.all[PITCHER];
      for (const [role, ip] of [['SP', r.ip_sp], ['RP', r.ip_rp]]) {
        if (part && Number(ip)) out[t][role].push({ player_id: Number(r.player_id), n: Number(ip) * part });
      }
    }
  }
  return out;
}

/** 마지막으로 끝난 시즌의 기용입니다(순수 함수, 반올림하지 않음). */
export function actualOf(base, arms) {
  const out = Object.fromEntries(base.teams.map((t) => [t, blank(() => [])]));
  for (const [id, p] of base.players) {
    for (const [t, c] of Object.entries(p.teams)) {
      for (const { pos, main } of shares(c, base)) out[t][pos].push({ player_id: id, main, n: c[pos], share: c[pos] / base.total[t][pos] });
    }
  }
  for (const t of base.teams) {
    for (const role of PIT) {
      const all = sum(arms[t][role], (x) => x.n), other = byId(arms[t][role === 'SP' ? 'RP' : 'SP']);
      for (const x of arms[t][role]) {
        if (x.n >= LEAST * all) out[t][role].push({ ...x, main: x.n >= (other.get(x.player_id)?.n || 0), share: x.n / all });
      }
    }
    for (const p of SPOTS) out[t][p].sort((a, b) => b.n - a.n || a.player_id - b.player_id);
  }
  return out;
}

/** 지난 시즌에 그 자리에서 맡은 비율입니다. 지금 팀 기록이 없으면 그 자리를 가장 많이 맡은 팀의 비율입니다. */
function lastShare(base, arms, id, team, spot) {
  const at = (t) => {
    if (PIT.includes(spot)) {
      const n = arms[t][spot].find((x) => x.player_id === id)?.n || 0;
      return { n, share: n / sum(arms[t][spot], (x) => x.n) };
    }
    const n = base.players.get(id)?.teams[t]?.[spot] || 0;
    return { n, share: n / base.total[t][spot] };
  };
  const here = base.teams.includes(team) ? at(team) : { n: 0 };
  const best = here.n ? here : base.teams.map(at).reduce((a, b) => (b.n > a.n ? b : a));
  return best.n ? best.share : null;
}

/** 다음 시즌의 예상입니다(순수 함수, 반올림하지 않음). */
export function nextOf({ season, base, arms, players, moves, bat, pit, wrc, foreign, roster, military, contracts }) {
  const next = season + 1;
  const lists = Object.fromEntries(base.teams.map((t) => [t, blank(() => [])]));
  const known = byId(players), wrcs = byId(wrc), abroad = byId(foreign);
  const signed = new Set(contracts.map((c) => Number(c.player_id)));
  const listed = new Set(roster.filter((r) => r.kind === 'FA').map((r) => Number(r.player_id)));
  const away = new Set(military.filter((m) => isAway({ ...m, season: next })).map((m) => Number(m.player_id)));

  /** 지금 소속과 FA 표시입니다. 은퇴·해외·무소속이면 null 입니다. */
  const place = (id) => {
    const m = applyMove({ player_id: id }, moves, season);
    if (m.move && !m.is_active) return null;
    const fa = listed.has(id) && !signed.has(id) && !m.move;
    let team = m.team_id || currentTeam(known.get(id));
    if (!team && listed.has(id)) {
      // 소속 칸이 빈 FA 는 지난 시즌에 많이 뛴 팀에 둡니다.
      const c = Object.entries(base.players.get(id)?.teams || {}).map(([t, x]) => [t, sum(Object.values(x), Number)]);
      team = c.sort((a, b) => b[1] - a[1])[0]?.[0];
    }
    return base.teams.includes(team) ? { team, fa } : null;
  };
  const add = (team, spot, row) => lists[team][spot].push({
    foreign: false, fa: false, main: true, wrc: null, n: 0, ...row, share: row.player_id ? lastShare(base, arms, row.player_id, team, spot) : null,
  });

  const forecast = byId(bat);
  for (const [id, p] of base.players) {
    if (p.foreign || away.has(id)) continue;
    const spots = shares(p.all, base), at = spots.length ? place(id) : null;
    if (!at) continue;
    const f = forecast.get(id), w = wrcs.get(id);
    for (const { pos, part, main } of spots) {
      add(at.team, pos, {
        player_id: id, main, fa: at.fa, n: p.all[pos], vol: f ? Number(f.vol) * part : null, war: f ? Number(f.war) * part : null,
        wrc: w ? Number(w.wrc_plus) : null,
      });
    }
  }
  for (const f of pit) {
    const id = Number(f.player_id), at = away.has(id) ? null : place(id);
    if (at) add(at.team, f.role, { player_id: id, fa: at.fa, vol: Number(f.vol), war: Number(f.war) });
  }
  const hired = roster.filter((r) => r.kind === FOREIGN && base.teams.includes(r.team_id));
  for (const r of hired) {
    const id = num(r.player_id), f = id ? abroad.get(id) : null, asian = r.quota === '아시아쿼터';
    const vol = f ? num(asian ? f.vol_dom : f.vol_mix) : null, war = f ? num(asian ? f.war_dom : f.war_mix) : null;
    const row = { player_id: id, name: r.player_name, foreign: true };
    const value = (part) => (war === null ? { vol: null, war: null } : { vol: vol * part, war: war * part });
    if (r.pos) {
      add(r.team_id, f && PIT.includes(f.role) ? f.role : r.pos, { ...row, ...value(1) });
      continue;
    }
    const p = base.players.get(id), w = wrcs.get(id);
    const spots = (p ? shares(p.all, base) : []).filter((x) => x.main || x.part >= SECOND), all = sum(spots, (x) => x.part);
    for (const { pos, part, main } of spots) {
      add(r.team_id, pos, { ...row, main, n: p.all[pos], ...value(part / all), wrc: w ? Number(w.wrc_plus) : null });
    }
  }

  const teams = {};
  for (const t of base.teams) {
    teams[t] = blank(() => null);
    for (const p of SPOTS) {
      // 외국인이 맨 위이고, 예측이 많은 순, 예측이 없으면 지난 시즌 타석이 많은 순입니다.
      const rows = lists[t][p].sort((a, b) => b.foreign - a.foreign || (b.vol ?? -1) - (a.vol ?? -1) || b.n - a.n || a.player_id - b.player_id);
      teams[t][p] = { war: sum(rows, (x) => x.war || 0), plus: rows.some((x) => x.foreign && x.war === null), players: rows };
    }
  }
  const open = base.teams.filter((t) => Object.entries(QUOTA).some(([q, n]) => hired.filter((r) => r.team_id === t && r.quota === q).length < n));
  return { teams, open };
}

/**
 * 한 구단의 한 해에 같은 이름이 둘이면 태어난 해를 붙입니다. 해가 같으면 월, 월도 같으면 일까지 적습니다.
 * { 선수 번호: { tag: '02년생', birth: '2002.03.05' } } 입니다. people 은 [{ player_id, name, birthday }] 입니다.
 */
export function sameNames(people) {
  const out = {}, groups = new Map();
  for (const p of new Map(people.map((x) => [x.player_id ?? x.name, x])).values()) groups.set(p.name, [...(groups.get(p.name) || []), p]);
  for (const g of groups.values()) {
    if (g.length < 2) continue;
    const parts = g.map((p) => {
      const d = String(p.birthday || '').replace(/\D/g, '');
      return d.length === 8 ? [d.slice(0, 4), d.slice(4, 6), d.slice(6)] : null;
    });
    parts.forEach((d, i) => {
      if (!d) return;
      const clash = (n) => parts.some((o, j) => o && j !== i && o.slice(0, n).join() === d.slice(0, n).join());
      const year = `${d[0].slice(2)}년`, month = `${Number(d[1])}월`, day = `${Number(d[2])}일`;
      out[g[i].player_id] = { tag: `${!clash(1) ? year : !clash(2) ? `${year} ${month}` : `${year} ${month} ${day}`}생`, birth: d.join('.') };
    });
  }
  return out;
}

const whole = (v) => (v === null ? null : Math.round(v));
const four = (v) => (v === null ? null : Math.round(v * 1e4) / 1e4);

/** 내보낼 모양으로 바꿉니다. 이름을 붙이고 수를 맞춥니다. 합계는 반올림하지 않은 값으로 이미 더했습니다. */
function present(spots, known, shape) {
  const named = (x) => ({ player_id: x.player_id, name: x.name ?? known.get(x.player_id)?.player_name ?? '', birthday: known.get(x.player_id)?.birthday });
  const lists = SPOTS.map((p) => [p, Array.isArray(spots[p]) ? spots[p] : spots[p].players]);
  const tags = sameNames(lists.flatMap(([, l]) => l.map(named)));
  return Object.fromEntries(lists.map(([p, l]) => {
    const players = l.map((x) => ({
      player_id: x.player_id, name: named(x).name, tag: tags[x.player_id]?.tag ?? null, birth: tags[x.player_id]?.birth ?? null, main: x.main,
      ...shape(x), share: x.share === null ? null : Math.round(x.share * 100),
    }));
    return [p, Array.isArray(spots[p]) ? players : { war: four(spots[p].war), plus: spots[p].plus, players }];
  }));
}
const presentAll = (teams, known, shape) => Object.fromEntries(Object.entries(teams).map(([t, s]) => [t, present(s, known, shape)]));

export async function depthChart(request, env) {
  try {
    const db = env.MYSQL;
    const all = async (sql, ...args) => (await (args.length ? db.prepare(sql).bind(...args) : db.prepare(sql)).all()).results || [];
    const [usage, players] = await Promise.all([all(SQL_USAGE), all(SQL_PLAYERS)]);
    if (!usage.length) return json({ season: null, next_season: null, open: [], actual: {}, next: null });
    const season = Number(usage[0].season), next = season + 1;
    const base = tally(usage), arms = inningsByTeam(await all(SQL_INNINGS, season), base), known = byId(players);
    const actual = presentAll(actualOf(base, arms), known, (x) => ({ n: whole(x.n) }));
    // 예측·명단·병역 가운데 하나라도 못 읽거나 예측의 기준 시즌이 다르면 다음 시즌을 보이지 않습니다.
    // 병역을 못 읽은 채로 보이면 빠져야 할 선수가 나옵니다.
    let plan = null;
    try {
      const [bat, pit, wrc, foreign, roster, military, contracts] = await Promise.all([
        all(SQL_BAT, next), all(SQL_PIT, next), all(SQL_WRC, next), all(SQL_FOREIGN, next), all(SQL_ROSTER, next), all(SQL_MILITARY),
        all(SQL_CONTRACTS, next, next)]);
      if ([bat, pit, wrc, foreign].every((rows) => rows.length && rows.every((r) => Number(r.base_season) === season))) {
        const moves = await loadMoves(db, players.map((p) => p.player_id));
        plan = nextOf({ season, base, arms, players, moves, bat, pit, wrc, foreign, roster, military, contracts });
      }
    } catch (e) { plan = null; }
    return json({
      season, next_season: next, open: plan ? plan.open : [], actual,
      next: plan && presentAll(plan.teams, known, (x) => ({ foreign: x.foreign, fa: x.fa, vol: whole(x.vol), war: four(x.war), wrc: whole(x.wrc) })),
    });
  } catch (err) {
    return dbError(err);
  }
}
