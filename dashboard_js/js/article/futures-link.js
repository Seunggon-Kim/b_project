/*
 * 아티클 '퓨처스 기록과 이듬해 1군 성적의 관계'의 계산과 그림입니다(2026-12-31). 글은 pages/article.html 에 있습니다.
 * 산점도와 '확인하기'는 ../data/futures_link_bat.json, _pit.json 을, 나머지 그림은 ../data/futures_link_summary.json 을 씁니다
 * (data_collection/futures_link.py 가 만듦). '1군에서 달라지는 기록'의 평균만 실제 값이고, 나머지는 그해 리그 평균과의 차이입니다.
 */
(function (root) {
  'use strict';
  const METRICS = {
    // 열쇠, 이름, 단위, 함께 적는 약자입니다.
    bat: [['k', '삼진 비율', '%p', 'K%'], ['bb', '볼넷 비율', '%p', 'BB%'], ['iso', '순수 장타율', '', 'ISO'], ['ops', 'OPS', '']],
    pit: [['k', '삼진 비율', '%p', 'K%'], ['bb', '볼넷 비율', '%p', 'BB%'], ['era', '평균자책점', '']],
  };
  // 고를 수 있는 최소 기준입니다. 표의 크기가 투수는 아웃 수라 이닝에 3을 곱해 견줍니다.
  const ROLES = {
    bat: { name: '타자', unit: '타석', per: 1, futures: [50, 100, 150, 200], top: [50, 100, 200], start: 100 },
    pit: { name: '투수', unit: '이닝', per: 3, futures: [20, 30, 40, 50], top: [20, 30, 50], start: 30 },
  };
  const metric = (role, key) => { const m = METRICS[role].find(x => x[0] === key); return { key: m[0], name: m[1], unit: m[2], abbr: m[3] || '', label: m[1] + (m[3] ? '(' + m[3] + ')' : '') }; };

  // ---- 계산 ----
  function regression(p) {
    const n = p.length;
    let mx = 0, my = 0, xy = 0, xx = 0, yy = 0;
    for (const d of p) { mx += d[0]; my += d[1]; }
    mx /= n; my /= n;
    for (const d of p) { xy += (d[0] - mx) * (d[1] - my); xx += (d[0] - mx) ** 2; yy += (d[1] - my) ** 2; }
    const slope = xx ? xy / xx : null;
    return { n: n, r: xx * yy > 0 ? xy / Math.sqrt(xx * yy) : null, slope: slope, intercept: slope === null ? null : my - slope * mx };
  }
  /** 선수 단위로 400번 다시 뽑은 95% 구간입니다. futures_link_calc.interval 과 같은 난수, 같은 차례입니다. */
  function interval(points) {
    const by = new Map();
    points.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2])
      .forEach(function (p) { if (!by.has(p[0])) by.set(p[0], []); by.get(p[0]).push([p[1], p[2]]); });
    const groups = Array.from(by.values()), out = [];
    let seed = 7;
    for (let i = 0; i < 400; i += 1) {
      const sample = [];
      for (let j = 0; j < groups.length; j += 1) {
        seed = seed * 48271 % 2147483647;
        for (const d of groups[Math.floor(seed * groups.length / 2147483647)]) sample.push(d);
      }
      const r = regression(sample).r;
      if (r !== null) out.push(r);
    }
    out.sort((a, b) => a - b);
    const cut = Math.floor(out.length / 40);
    return [out[cut], out[out.length - 1 - cut]];
  }
  function points(data, key, minFutures, minTop) {
    const at = c => data.cols.indexOf(c), per = ROLES[data.role].per, f = at(key + '_f'), m = at(key + '_m');
    return data.rows.filter(r => r[2] >= minFutures * per && r[3] >= minTop * per && r[f] !== null && r[m] !== null)
      .map(r => ({ id: r[0], season: r[1], name: data.names[r[0]] || '이름 없음', x: r[f], y: r[m] }));
  }
  const xy = p => p.map(d => [d.x, d.y]);
  const people = p => new Set(p.map(d => d.id)).size;

  const percent = g => 100 * g[1] / g[0];              // [시즌 수, 이듬해 기준을 채운 수]

  /** 글에 적은 숫자입니다. test/futures_link_article.test.js 가 글과 대조합니다. */
  function facts(s) {
    const out = { first: String(s.bat.first), last: String(s.bat.last), 'pit.blank': String(s.pit.pairs - s.pit.metrics.k.n),
      'pit.rated': String(s.pit.change.k.n), 'bat.kops': s.bat.k_ops.toFixed(2).replace('-', '−'), 'bat.ops.lower': (100 * s.bat.change.ops.lower / s.bat.change.ops.n).toFixed(0),
      'bat.tenk': (10 * s.bat.metrics.k.slope).toFixed(1), 'tbf.over': s.pit.tbf_estimate.over_pct.toFixed(1), 'tbf.k': Math.abs(s.pit.tbf_estimate.k_diff).toFixed(2) };
    ['bat', 'pit'].forEach(function (r) {
      out[r + '.pairs'] = String(s[r].pairs);
      out[r + '.min'] = String(s[r].min[0]);
      out[r + '.reach'] = (100 * s[r].reached / s[r].eligible).toFixed(0);
      out[r + '.eligible'] = s[r].eligible.toLocaleString('ko-KR');
      out[r + '.top'] = percent(s[r].groups[0]).toFixed(0);
      out[r + '.bottom'] = percent(s[r].groups[4]).toFixed(0);
      Object.entries(s[r].change).forEach(function ([k, c]) {
        const d = { k: 1, bb: 1, era: 2 }[k] || 3;
        out[r + '.' + k + '.f'] = c.f.toFixed(d);
        out[r + '.' + k + '.m'] = c.m.toFixed(d);
      });
      Object.keys(s[r].metrics).forEach(function (k) {
        out[r + '.' + k] = s[r].metrics[k].r.toFixed(2);
        out[r + '.' + k + '.base'] = s[r].metrics[k].base_r.toFixed(2);
      });
    });
    return out;
  }

  // ---- 그림 ----
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const signed = (v, d) => { const s = Math.abs(v).toFixed(d); return (Number(s) === 0 ? '' : v > 0 ? '+' : '−') + s; };
  function ticks(range, count) {
    const raw = (range[1] - range[0]) / count, e = Math.pow(10, Math.floor(Math.log10(raw)));
    const step = [1, 2, 5, 10].map(k => k * e).find(k => k >= raw * (1 - 1e-9)), out = [];
    for (let i = Math.floor(range[0] / step + 1e-9); ; i += 1) {
      out.push(Number((i * step).toFixed(6)));
      if (i * step >= range[1] - 1e-9) return out;
    }
  }
  const digits = t => { const s = t[1] - t[0]; return s < 0.095 ? 2 : s < 0.95 ? 1 : 0; };

  /** 그림 왼쪽의 지표 이름입니다. 좁은 화면에서는 약자를 아랫줄에 적습니다. */
  const rowName = (m, y, small) => small && m.abbr ? `<text x="0" y="${y - 3}">${m.name}</text><text class="fl-abbr" x="0" y="${y + 11}">${m.abbr}</text>` : `<text x="0" y="${y + 4}">${m.label}</text>`;

  /** W 는 그릴 자리의 실제 너비입니다. 크게 그려 줄이면 휴대폰에서 글자가 같이 작아집니다. */
  function scatterSvg(p, m, W) {
    const small = W < 520, H = small ? 330 : 420, R = 16, T = 12, B = 46, n = small ? 4 : 7;
    const ext = a => [Math.min(0, ...a), Math.max(0, ...a)], tx = ticks(ext(p.map(d => d.x)), n), ty = ticks(ext(p.map(d => d.y)), 7);
    const L = !small ? 52 : digits(ty) === 2 ? 48 : 40;             // '+0.20' 처럼 긴 눈금은 왼쪽을 더 비웁니다.
    const X = v => L + (v - tx[0]) / (tx[tx.length - 1] - tx[0]) * (W - L - R), Y = v => H - B - (v - ty[0]) / (ty[ty.length - 1] - ty[0]) * (H - B - T);
    const line = (x1, x2, y1, y2, c) => `<line class="${c}" x1="${x1.toFixed(1)}" x2="${x2.toFixed(1)}" y1="${y1.toFixed(1)}" y2="${y2.toFixed(1)}"/>`;
    const dx = digits(tx), dy = digits(ty), vd = m.unit ? 1 : dx === 0 ? 2 : 3, r = regression(xy(p));
    let s = '';
    tx.forEach(v => { s += line(X(v), X(v), T, H - B, v ? 'fl-grid' : 'fl-zero') + `<text x="${X(v).toFixed(1)}" y="${H - B + 18}" text-anchor="middle">${signed(v, dx)}</text>`; });
    ty.forEach(v => { s += line(L, W - R, Y(v), Y(v), v ? 'fl-grid' : 'fl-zero') + `<text x="${L - 8}" y="${(Y(v) + 4).toFixed(1)}" text-anchor="end">${signed(v, dy)}</text>`; });
    p.forEach(d => {
      s += `<circle cx="${X(d.x).toFixed(1)}" cy="${Y(d.y).toFixed(1)}" r="${small ? 3.5 : 4}" data-tip="${esc(d.name)}\n${d.season}년 퓨처스 ${signed(d.x, vd)}${m.unit}\n${d.season + 1}년 1군 ${signed(d.y, vd)}${m.unit}"/>`;
    });
    if (r.slope !== null) {
      const a = Math.min(...p.map(d => d.x)), b = Math.max(...p.map(d => d.x));
      s += line(X(a), X(b), Y(r.intercept + r.slope * a), Y(r.intercept + r.slope * b), 'fl-fit');
    }
    s += `<text x="${(L + W - R) / 2}" y="${H - 6}" text-anchor="middle">퓨처스 ${m.label || m.name}, 리그 평균과의 차이${m.unit ? '(' + m.unit + ')' : ''}</text><text x="${L + 6}" y="${T + 14}">↑ 이듬해 1군</text>`;
    return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="퓨처스 ${m.name}과 이듬해 1군 ${m.name}의 산점도, ${p.length}쌍">${s}</svg>`;
  }

  /** 지표별 상관계수와 95% 구간입니다. */
  function forestSvg(sum, W) {
    const small = W < 520, L = small ? 78 : 120, X = v => L + v / 0.85 * (W - L - 16);
    let y = 18, s = '', grid = '';
    ['bat', 'pit'].forEach(function (role) {
      s += `<text class="fl-head" x="0" y="${y + 4}">${ROLES[role].name}</text>`;
      y += 32;
      Object.entries(sum[role].metrics).sort((a, b) => b[1].r - a[1].r).forEach(function ([key, m]) {
        const info = metric(role, key), name = info.label;
        // 두 점이 가까우면 숫자가 겹치지 않게 서로 반대쪽으로 밉니다.
        const push = Math.max(0, 34 - Math.abs(X(m.base_r) - X(m.r))) / 2 * (m.r < m.base_r ? 1 : -1);
        s += `<g data-tip="${ROLES[role].name} ${name}\n퓨처스 → 이듬해 1군 ${m.r.toFixed(2)} (95% 구간 ${m.lo.toFixed(2)}~${m.hi.toFixed(2)}, ${m.n}쌍)\n1군 → 이듬해 1군 ${m.base_r.toFixed(2)} (${m.base_n.toLocaleString('ko-KR')}쌍)">`
          + `<rect x="0" y="${y - 22}" width="${W}" height="36" fill="transparent"/>${rowName(info, y, small)}<line class="fl-ci" x1="${X(m.lo).toFixed(1)}" x2="${X(m.hi).toFixed(1)}" y1="${y}" y2="${y}"/>`
          + [[m.r, 'fl-a', -push], [m.base_r, 'fl-b', push]].map(d => `<circle class="${d[1]}" cx="${X(d[0]).toFixed(1)}" cy="${y}" r="6"/><text class="fl-val" x="${(X(d[0]) + d[2]).toFixed(1)}" y="${y - 10}" text-anchor="middle">${d[0].toFixed(2)}</text>`).join('') + '</g>';
        y += 36;
      });
      y += 4;
    });
    [0, 0.2, 0.4, 0.6, 0.8].forEach(v => { grid += `<line class="fl-grid" x1="${X(v)}" x2="${X(v)}" y1="8" y2="${y - 18}"/><text x="${X(v)}" y="${y}" text-anchor="middle">${v.toFixed(1)}</text>`; });
    return `<svg viewBox="0 0 ${W} ${y + 8}" role="img" aria-label="지표별 상관계수. 퓨처스 기록과 이듬해 1군 기록, 1군 기록과 이듬해 1군 기록을 비교합니다.">${grid}${s}</svg>`;
  }

  /** 설명 그림: 퓨처스 시즌과 이듬해 1군 시즌을 한 쌍으로 잇는 기준입니다. 선수와 타석 수는 예시입니다. */
  function linkSvg(W) {
    const small = W < 520, L = small ? 46 : 90, gap = small ? 58 : 150, bw = (W - L - gap - 2) / 2, bh = 50;
    const x1 = L, x2 = L + bw + gap, H = 30 + 3 * 66;
    let s = `<text class="fl-head" x="${x1 + bw / 2}" y="16" text-anchor="middle">올해 퓨처스</text><text class="fl-head" x="${x2 + bw / 2}" y="16" text-anchor="middle">이듬해 1군</text>`;
    [['선수 A', 320, 210], ['선수 B', 280, 40], ['선수 C', 150, 0]].forEach(function ([name, f, m], i) {
      const y = 30 + i * 66, mid = y + bh / 2, ok = m >= 100;
      s += `<text class="fl-val" x="0" y="${mid + 4}">${name}</text><rect class="fl-box-a" x="${x1}" y="${y}" width="${bw}" height="${bh}" rx="6"/><text class="fl-val" x="${x1 + bw / 2}" y="${mid + 5}" text-anchor="middle">${f}타석</text>`
        + `<rect class="${ok ? 'fl-box-b' : 'fl-box-x'}" x="${x2}" y="${y}" width="${bw}" height="${bh}" rx="6"/><text class="fl-val" x="${x2 + bw / 2}" y="${mid - 3}" text-anchor="middle">${m ? m + '타석' : '출장 없음'}</text><text x="${x2 + bw / 2}" y="${mid + 15}" text-anchor="middle">${ok ? '기준 충족' : '기준 미달'}</text>`
        + `<line class="${ok ? 'fl-on' : 'fl-off'}" x1="${x1 + bw + 6}" x2="${x2 - (ok ? 13 : 6)}" y1="${mid}" y2="${mid}"/>` + (ok ? `<path class="fl-tip" d="M${x2 - 5} ${mid}l-9 -5v10z"/>` : '')
        + `<text class="${ok ? 'fl-val' : ''}" x="${x1 + bw + gap / 2}" y="${mid - 9}" text-anchor="middle">${ok ? '한 쌍' : '제외'}</text>`;
    });
    return `<svg viewBox="0 0 ${W} ${H - 12}" role="img" aria-label="퓨처스 시즌과 이듬해 1군 시즌이 모두 100타석 이상이면 한 쌍으로 셉니다.">${s}</svg>`;
  }

  /** 설명 그림: 100건 가운데 기준을 채운 수입니다. */
  function hundredSvg(sum, W) {
    const small = W < 520, half = W / 2, step = Math.min(24, (half - 14) / 10), r = step * 0.36, top = small ? 64 : 52;
    const count = role => Math.round(100 * sum[role].reached / sum[role].eligible);
    let s = '';
    ['bat', 'pit'].forEach(function (role, i) {
      const n = count(role), x0 = i * half + (half - 10 * step) / 2;
      s += `<text class="fl-big" x="${x0 + r * 0.4}" y="${small ? 44 : 30}">${n}건</text><text x="${small ? x0 + r * 0.4 : x0 + 10 * step - r * 0.4}" y="${small ? 14 : 29}" text-anchor="${small ? 'start' : 'end'}">${ROLES[role].name} 100건 중</text>`;
      for (let k = 0; k < 100; k += 1) s += `<circle class="${k < n ? 'fl-a' : 'fl-n'}" cx="${(x0 + (k % 10 + 0.5) * step).toFixed(1)}" cy="${(top + Math.floor(k / 10) * step).toFixed(1)}" r="${r.toFixed(1)}"/>`;
    });
    return `<svg viewBox="0 0 ${W} ${Math.ceil(top + 9.6 * step)}" role="img" aria-label="퓨처스 시즌 100건 가운데 이듬해 1군 기준을 채운 수. 타자 ${count('bat')}건, 투수 ${count('pit')}건">${s}</svg>`;
  }

  /** 퓨처스 OPS 다섯 묶음의 기준 충족 비율입니다. */
  function groupsSvg(sum, W) {
    const small = W < 520, L = small ? 84 : 120, X = v => L + v / 35 * (W - L - 40), names = ['상위 20%', '20~40%', '40~60%', '60~80%', '하위 20%'];
    let s = '';
    sum.bat.groups.forEach(function (g, i) {
      const v = percent(g), y = 6 + i * 38;
      s += `<g data-tip="OPS ${names[i]}\n${g[0]}건 가운데 ${g[1]}건 (${v.toFixed(1)}%)"><rect x="0" y="${y - 5}" width="${W}" height="36" fill="transparent"/><text x="0" y="${y + 17}">${names[i]}</text>`
        + `<path class="fl-a" d="M${L} ${y}H${(X(v) - 4).toFixed(1)}a4 4 0 0 1 4 4v18a4 4 0 0 1 -4 4H${L}z"/><text class="fl-val" x="${(X(v) + 8).toFixed(1)}" y="${y + 18}">${v.toFixed(0)}%</text></g>`;
    });
    return `<svg viewBox="0 0 ${W} 192" role="img" aria-label="퓨처스 OPS 다섯 묶음별 이듬해 1군 100타석 충족 비율"><line class="fl-zero" x1="${L}" x2="${L}" y1="0" y2="190"/>${s}</svg>`;
  }

  /** 같은 선수의 퓨처스 평균과 이듬해 1군 평균입니다. */
  function changeSvg(sum, W) {
    const small = W < 520, L = small ? 78 : 120, X = v => L + v / 25 * (W - L - 16);
    let y = 18, s = '', grid = '';
    ['bat', 'pit'].forEach(function (role) {
      s += `<text class="fl-head" x="0" y="${y + 4}">${ROLES[role].name}</text>`; y += 30;
      ['k', 'bb'].forEach(function (key) {
        const c = sum[role].change[key], info = metric(role, key), d = c.m > c.f ? 1 : -1;
        const label = (v, side) => `<text class="fl-val" x="${(X(v) + side * 11).toFixed(1)}" y="${y + 4}" text-anchor="${side > 0 ? 'start' : 'end'}">${v.toFixed(1)}</text>`;
        s += `<g data-tip="${ROLES[role].name} ${info.label} (${c.n}쌍)\n퓨처스 ${c.f.toFixed(1)}%\n이듬해 1군 ${c.m.toFixed(1)}%"><rect x="0" y="${y - 17}" width="${W}" height="34" fill="transparent"/>${rowName(info, y, small)}`
          + `<line class="fl-gap" x1="${X(c.f).toFixed(1)}" x2="${X(c.m).toFixed(1)}" y1="${y}" y2="${y}"/><circle class="fl-a" cx="${X(c.f).toFixed(1)}" cy="${y}" r="6"/><circle class="fl-b" cx="${X(c.m).toFixed(1)}" cy="${y}" r="6"/>${label(c.f, -d)}${label(c.m, d)}</g>`;
        y += 34;
      });
      y += 6;
    });
    [0, 5, 10, 15, 20, 25].forEach(v => { grid += `<line class="fl-grid" x1="${X(v)}" x2="${X(v)}" y1="8" y2="${y - 18}"/><text x="${X(v)}" y="${y}" text-anchor="middle">${v}%</text>`; });
    return `<svg viewBox="0 0 ${W} ${y + 8}" role="img" aria-label="삼진 비율과 볼넷 비율의 퓨처스 평균과 이듬해 1군 평균">${grid}${s}</svg>`;
  }

  // ---- 화면 ----
  const $ = id => document.getElementById(id);
  const cache = {};
  let tab = 'text', ready = false, turn = 0;
  function get(url) {
    cache[url] = cache[url] || fetch(url).then(r => { if (!r.ok) throw new Error(r.status); return r.json(); }).catch(e => { delete cache[url]; throw e; });
    return cache[url];
  }
  const pairs = role => get('../data/futures_link_' + role + '.json');
  const width = el => Math.max(280, Math.round(el.clientWidth));
  const failed = el => () => { el.innerHTML = '<p class="fl-msg">자료를 불러오지 못했습니다.</p>'; };

  function drawText() {
    const box = ['fl-link', 'fl-hundred', 'fl-groups', 'fl-change', 'fl-forest', 'fl-scatter'].map($), b = box[5], figures = [hundredSvg, groupsSvg, changeSvg, forestSvg];
    box[0].innerHTML = linkSvg(width(box[0]));
    get('../data/futures_link_summary.json').then(s => figures.forEach((f, i) => { box[i + 1].innerHTML = f(s, width(box[i + 1])); }))
      .catch(() => box.slice(1, 5).forEach(el => failed(el)()));
    pairs('bat').then(d => { b.innerHTML = scatterSvg(points(d, 'k', ROLES.bat.start, ROLES.bat.start), metric('bat', 'k'), width(b)); }).catch(failed(b));
  }
  const options = (el, list, v) => { el.innerHTML = list.map(o => `<option value="${o[0]}"${String(o[0]) === String(v) ? ' selected' : ''}>${o[1]}</option>`).join(''); };
  const picked = name => { const el = document.querySelector('#view-futures-link input[name="' + name + '"]:checked'); return el && el.value; };
  /** 타자와 투수를 바꾸면 지표 탭과 최소 기준을 다시 채웁니다. 양쪽에 다 있는 지표를 보고 있었으면 그대로 둡니다. */
  function pickRole() {
    const role = picked('fl-role'), r = ROLES[role], list = METRICS[role], now = picked('fl-metric'), on = list.some(m => m[0] === now) ? now : list[0][0];
    $('fl-metric').innerHTML = list.map(m => `<label><input type="radio" name="fl-metric" value="${m[0]}"${m[0] === on ? ' checked' : ''}><span>${m[1]}${m[3] ? `<small>${m[3]}</small>` : ''}</span></label>`).join('');
    options($('fl-min-f'), r.futures.map(v => [v, v + r.unit]), r.start);
    options($('fl-min-m'), r.top.map(v => [v, v + r.unit]), r.start);
    drawCheck();
  }
  function drawCheck() {
    const role = picked('fl-role'), r = ROLES[role], m = metric(role, picked('fl-metric')), a = Number($('fl-min-f').value), b = Number($('fl-min-m').value);
    const now = ++turn, el = $('fl-check-scatter');
    $('fl-check-title').textContent = r.name + ' ' + m.label + ', 퓨처스와 이듬해 1군';
    $('fl-check-sub').textContent = '점 하나가 한 선수의 한 시즌입니다. 퓨처스 ' + a + r.unit + ' 이상, 1군 ' + b + r.unit + ' 이상';
    pairs(role).then(function (d) {
      if (now !== turn) return;
      const row = v => { const p = points(d, m.key, v, b), c = interval(p.map(x => [x.id, x.x, x.y])); return { p: p, reg: regression(xy(p)), ci: c[0].toFixed(2) + '~' + c[1].toFixed(2) }; };
      const rows = r.futures.map(v => [v, row(v)]), on = rows.find(x => x[0] === a)[1];
      el.innerHTML = scatterSvg(on.p, m, width(el));
      $('fl-kpi').innerHTML = [['상관계수', on.reg.r.toFixed(2), '95% 구간 ' + on.ci], ['기울기', on.reg.slope.toFixed(2), '퓨처스에서 1만큼 차이 날 때'],
        ['표본', on.p.length + '쌍', '선수와 시즌의 짝'], ['선수', people(on.p) + '명', '여러 시즌은 한 명으로']]
        .map(k => `<div class="kpi-card"><div class="kpi-label">${k[0]}</div><div class="kpi-value">${k[1]}</div><div class="kpi-sub">${k[2]}</div></div>`).join('');
      $('fl-table').innerHTML = '<thead><tr><th class="left">퓨처스 최소</th><th>1군 최소</th><th>표본</th><th>선수</th><th>상관계수</th><th>95% 구간</th></tr></thead><tbody>'
        + rows.map(([v, x]) => `<tr${v === a ? ' class="on"' : ''}><td class="left">${v}${r.unit}</td><td>${b}${r.unit}</td><td>${x.p.length}쌍</td><td>${people(x.p)}명</td><td>${x.reg.r.toFixed(2)}</td><td>${x.ci}</td></tr>`).join('') + '</tbody>';
    }).catch(function () { if (now === turn) { failed(el)(); $('fl-kpi').innerHTML = ''; $('fl-table').innerHTML = ''; } });
  }
  function show(t) {
    tab = t;
    document.querySelectorAll('#view-futures-link .atab').forEach(b => b.classList.toggle('active', b.dataset.tab === t));
    $('fl-text').classList.toggle('hidden', t !== 'text');
    $('fl-check').classList.toggle('hidden', t !== 'check');
    if (t === 'text') drawText();
    else if (picked('fl-metric')) drawCheck();
    else pickRole();
  }
  function init() {
    ready = true;
    document.querySelectorAll('#view-futures-link .atab').forEach(b => b.addEventListener('click', () => show(b.dataset.tab)));
    document.querySelectorAll('#view-futures-link input[name="fl-role"]').forEach(el => el.addEventListener('change', pickRole));
    ['fl-metric', 'fl-min-f', 'fl-min-m'].forEach(i => $(i).addEventListener('change', drawCheck));
    let last = root.innerWidth, wait = 0;
    root.addEventListener('resize', function () {
      if (root.innerWidth === last) return;          // 휴대폰에서 주소 줄이 접힐 때는 다시 그리지 않습니다.
      last = root.innerWidth;
      clearTimeout(wait);
      wait = setTimeout(() => { if (!$('view-futures-link').classList.contains('hidden')) (tab === 'text' ? drawText : drawCheck)(); }, 150);
    });
  }
  function open() { if (!ready) init(); show('text'); }

  root.FuturesLinkArticle = { open, facts, regression, interval, points, ticks, scatterSvg, forestSvg, linkSvg, hundredSvg, groupsSvg, changeSvg };
})(window);
