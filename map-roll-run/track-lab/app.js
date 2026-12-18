/* Track lab UI: renders the three layouts from layouts.js (window.MRR) and reads their analysis. */
(function () {
  'use strict';
  const M = window.MRR;
  const IDS = ['A', 'B', 'C'];
  const NAME = { H: 'Human', C: 'Car', B: 'Bus' };
  const $ = s => document.querySelector(s);
  const f1 = v => (Math.round(v * 10) / 10).toFixed(1);
  const f0 = v => String(Math.round(v));
  const pct = v => Math.round(v * 100) + '%';
  const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');

  const state = { layout: 'A', gate: 0, site: '', lens: 'all', race: 48, cluster: false, layers: { spaces: true, half: true, power: true } };
  let LS = {};

  /* ---------- svg helpers ---------- */
  const W = { main: 9, twolane: 15, narrow: 6, express: 11, ped: 3.6 };
  const TYPE_LABEL = { main: 'Main road', twolane: 'Two-lane road', narrow: 'Narrow road', express: 'Vehicle expressway', ped: 'Pedestrian path' };
  const pd = pts => 'M' + pts.map(p => p.x.toFixed(1) + ' ' + p.y.toFixed(1)).join('L');
  function offsetPts(pts, off) {
    if (!off) return pts;
    return pts.map((p, i) => {
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
      const dx = b.x - a.x, dy = b.y - a.y, L = Math.hypot(dx, dy) || 1;
      return { x: p.x - dy / L * off, y: p.y + dx / L * off };
    });
  }
  function starPath(x, y, r) {
    const pts = [];
    for (let i = 0; i < 10; i++) { const rr = i % 2 ? r * 0.45 : r, a = -Math.PI / 2 + i * Math.PI / 5; pts.push((x + rr * Math.cos(a)).toFixed(1) + ' ' + (y + rr * Math.sin(a)).toFixed(1)); }
    return 'M' + pts.join('L') + 'Z';
  }
  const midPt = pts => { let s = 0; for (let i = 1; i < pts.length; i++) s += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y); let a = 0; for (let i = 1; i < pts.length; i++) { const d = Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y); if (a + d >= s / 2) { const t = (s / 2 - a) / d; return { x: pts[i - 1].x + (pts[i].x - pts[i - 1].x) * t, y: pts[i - 1].y + (pts[i].y - pts[i - 1].y) * t }; } a += d; } return pts[0]; };

  function decorSvg(L) {
    return L.decor.map(d => {
      if (d.t === 'circle') return `<circle class="f-${d.f}" cx="${d.x.toFixed(1)}" cy="${d.y.toFixed(1)}" r="${d.r}"/>`;
      if (d.t === 'poly') return `<path class="f-${d.f}" d="${pd(d.pts)}Z"/>`;
      if (d.t === 'path') return `<path class="f-${d.f}" d="${d.d}"/>`;
      if (d.t === 'line') return `<path class="s-${d.f}" d="${pd(d.pts)}" stroke-width="${d.w}"/>`;
      if (d.t === 'ring') return `<circle class="s-${d.f}" cx="500" cy="500" r="${d.r}" stroke-width="${d.w}"/>`;
      return '';
    }).join('') + (L.labels || []).map(l => {
      let r = l.rot; r = ((r % 360) + 360) % 360; if (r > 90 && r < 270) r += 180;
      return `<text class="lbl" transform="translate(${l.x.toFixed(1)} ${l.y.toFixed(1)}) rotate(${r.toFixed(1)})">${l.text}</text>`;
    }).join('');
  }

  function routeSet(L) {
    const gate = L.gates[state.gate], site = state.site ? 'S' + state.site : null;
    const out = {};
    M.MODES.forEach(m => { out[m] = M.route(L, m, gate, site && L.nodes[site] ? site : null); });
    return out;
  }

  function boardSvg(L, o) {
    o = o || {};
    const mini = !!o.mini, A = L.analysis;
    const r = Math.max(2.4, Math.min(5.6, L.spacing * 0.27));
    const E = L.edges, groundE = E.filter(e => !e.elev && e.type !== 'ped'), pedE = E.filter(e => e.type === 'ped' && !e.elev), elevE = E.filter(e => e.elev);
    const dm = e => `data-m="${e.modes}"`;
    let h = `<svg viewBox="0 0 1000 1000" role="img" aria-label="${esc(L.meta.name)} board layout" xmlns="http://www.w3.org/2000/svg">`;
    h += `<defs><filter id="sh${mini ? 'm' : ''}" x="-10%" y="-10%" width="120%" height="120%"><feDropShadow dx="0" dy="3" stdDeviation="2.6" flood-color="#10202b" flood-opacity=".38"/></filter></defs>`;
    h += `<rect width="1000" height="1000" fill="#cfd9d6"/>`;
    h += decorSvg(L);
    // ground roads
    h += '<g>' + groundE.map(e => `<path class="cas" ${dm(e)} d="${pd(e.pts)}" stroke-width="${W[e.type] + 3.4}"/>`).join('') + '</g>';
    h += '<g>' + groundE.map(e => `<path class="fil" ${dm(e)} d="${pd(e.pts)}" stroke-width="${W[e.type]}"><title>${TYPE_LABEL[e.type]} · ${e.n} space${e.n > 1 ? 's' : ''}</title></path>`).join('') + '</g>';
    if (!mini) h += '<g>' + groundE.filter(e => e.type === 'twolane').map(e => `<path class="mark" ${dm(e)} d="${pd(e.pts)}" stroke="#d9a400" stroke-width="1.4" stroke-dasharray="6 5"/>`).join('') + '</g>';
    // pedestrian paths
    h += '<g>' + pedE.map(e => `<path class="pedu" ${dm(e)} d="${pd(e.pts)}" stroke-width="9"/>`).join('') + '</g>';
    h += '<g>' + pedE.map(e => `<path class="ped" ${dm(e)} d="${pd(e.pts)}" stroke-width="3.6" stroke-dasharray="0.1 6.2"><title>${TYPE_LABEL.ped} · ${e.n} spaces</title></path>`).join('') + '</g>';
    // elevated: expressways and bridges
    h += `<g filter="url(#sh${mini ? 'm' : ''})">` + elevE.map(e => {
      const x = e.type === 'express', w = x ? 11 : e.type === 'ped' ? 3.6 : W[e.type];
      if (e.type === 'ped') return `<path class="pedu" ${dm(e)} d="${pd(e.pts)}" stroke-width="9"/><path class="ped" ${dm(e)} d="${pd(e.pts)}" stroke-width="3.6" stroke-dasharray="0.1 6.2"/>`;
      return `<path class="cas ${x ? 'x' : 'br'}" ${dm(e)} d="${pd(e.pts)}" stroke-width="${w + 3.6}"/><path class="fil ${x ? 'x' : ''}" ${dm(e)} d="${pd(e.pts)}" stroke-width="${w}"><title>${TYPE_LABEL[e.type]}${e.bridge ? ' (bridge)' : ''} · ${e.n} spaces</title></path>` + (x ? `<path class="mark" ${dm(e)} d="${pd(e.pts)}" stroke="#fff" stroke-width="1.3" stroke-dasharray="7 6"/>` : '');
    }).join('') + '</g>';
    if (mini) {
      h += L.gates.map(g => `<circle cx="${L.nodes[g].x}" cy="${L.nodes[g].y}" r="22" fill="#14212b" stroke="#fff" stroke-width="5"/>`).join('');
      h += L.sites.map(s => `<rect x="${L.nodes[s].x - 20}" y="${L.nodes[s].y - 20}" width="40" height="40" rx="9" fill="#7b3fbf" stroke="#fff" stroke-width="5"/>`).join('');
      h += `<circle cx="500" cy="500" r="${Math.max(L.coreR, 48)}" fill="#fff" stroke="#14212b" stroke-width="8"/>`;
      return h + '</svg>';
    }
    // halfway line + treasure zone
    h += `<g class="halfg"><circle class="zone" cx="500" cy="500" r="${A.halfRadius.toFixed(1)}"/><circle class="half" cx="500" cy="500" r="${A.halfRadius.toFixed(1)}"/>`;
    h += '</g>';
    // badges on long special roads
    const badges = E.filter(e => {
      if (e.type === 'ped' || e.type === 'express') return e.len > 95;
      if (e.type === 'narrow') { const m = midPt(e.pts); return e.len > 70 && Math.hypot(m.x - 500, m.y - 500) > 150; }
      return false;
    });
    h += '<g class="bdgs">' + badges.map(e => {
      const m = midPt(e.pts), ic = e.type === 'ped' ? 'i-human' : e.type === 'express' ? 'i-car' : 'i-narrow';
      return `<g class="bdg ${e.type === 'ped' ? 'p' : ''}" ${dm(e)} transform="translate(${m.x.toFixed(1)} ${m.y.toFixed(1)})"><circle r="8.5"/><use href="#${ic}" x="-5.5" y="-5.5" width="11" height="11"/></g>`;
    }).join('') + '</g>';
    // spaces on roads
    h += '<g class="spaces">';
    E.forEach(e => {
      const cls = e.type === 'ped' ? 'sp p' : e.type === 'express' ? 'sp x' : 'sp';
      e.spaces.forEach((p, i) => {
        if (e.power && e.n >= 2 && i === Math.floor(e.n / 2) - 1) h += `<path class="star" ${dm(e)} d="${starPath(p.x, p.y, r * 2.3)}"/>`;
        else h += `<circle class="${cls}" ${dm(e)} cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="${r.toFixed(1)}"/>`;
      });
    });
    Object.values(L.nodes).forEach(n => {
      if (n.kind !== 'junction') return;
      if (n.power) h += `<path class="star" data-m="${n.modes}" d="${starPath(n.x, n.y, r * 2.5)}"/>`;
      else h += `<circle class="jn sp" data-m="${n.modes}" cx="${n.x.toFixed(1)}" cy="${n.y.toFixed(1)}" r="${(r * 1.3).toFixed(1)}"/>`;
    });
    h += '</g>';
    // routes
    h += routeSvg(L);
    const hl = { x: 500 - A.halfRadius, y: 500 };
    h += `<g class="halfg"><rect class="halfbg" x="${hl.x - 54}" y="${hl.y - 10}" width="108" height="20" rx="10"/><text class="halflab" x="${hl.x}" y="${hl.y + 4}">HALFWAY LINE</text></g>`;
    // sites, core, gates
    L.sites.forEach(id => {
      const n = L.nodes[id], sel = state.site === n.letter;
      h += `<g class="site${sel ? ' sel' : ''}" data-m="HCB"><rect x="${n.x - 14}" y="${n.y - 14}" width="28" height="28" rx="7"/><text x="${n.x}" y="${n.y + 1}">${n.letter}</text><title>Treasure site ${n.letter}</title></g>`;
    });
    h += `<g class="core"><circle class="c2" cx="500" cy="500" r="${(L.coreR * 1.35).toFixed(1)}"/><circle class="c1" cx="500" cy="500" r="${L.coreR.toFixed(1)}"/><text x="500" y="501" style="font-size:${Math.max(9, Math.min(13, L.coreR * 0.24))}px">CORE</text></g>`;
    L.gates.forEach((id, i) => {
      const n = L.nodes[id];
      h += `<g class="gate${i === state.gate ? ' sel' : ''}" data-gate="${i}" data-m="HCB" tabindex="0" role="button" aria-label="Start gate ${n.num}"><circle class="ring" cx="${n.x.toFixed(1)}" cy="${n.y.toFixed(1)}" r="21"/><circle cx="${n.x.toFixed(1)}" cy="${n.y.toFixed(1)}" r="14.5"/><text x="${n.x.toFixed(1)}" y="${(n.y + 1).toFixed(1)}">${n.num}</text></g>`;
    });
    return h + '</svg>';
  }

  function routeSvg(L) {
    const R = routeSet(L), color = { H: '#d98200', C: '#c8372d', B: '#2a5fc4' };
    const modes = state.lens === 'all' ? ['B', 'C', 'H'] : [state.lens];
    const off = { B: 0, C: state.lens === 'all' ? -3.4 : 0, H: state.lens === 'all' ? 3.4 : 0 };
    let h = '<g class="routes">';
    modes.forEach(m => {
      if (!R[m]) return;
      const pts = offsetPts(M.stepPts(R[m].steps), off[m]);
      h += `<path class="route" d="${pd(pts)}" stroke="#fff" stroke-width="${state.lens === 'all' ? 6.4 : 8}" opacity=".92"/>`;
      h += `<path class="route" d="${pd(pts)}" stroke="${color[m]}" stroke-width="${state.lens === 'all' ? 3.4 : 4.6}"${m === 'B' ? ' stroke-dasharray="9 5"' : m === 'H' ? ' stroke-dasharray="1 6" stroke-linecap="round"' : ''}/>`;
    });
    if (state.lens !== 'all' && R[state.lens]) {
      const m = state.lens, seq = M.stepSpaces(L, R[m].steps), avg = M.AVG_MOVE[m];
      for (let k = 1; Math.round(k * avg) <= seq.length; k++) {
        const i = Math.round(k * avg) - 1, p = seq[i];
        if (i >= seq.length - 1) break;
        h += `<g class="tick"><circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="10" fill="${color[m]}"/><text x="${p.x.toFixed(1)}" y="${(p.y + 0.5).toFixed(1)}">${k}</text></g>`;
      }
    }
    return h + '</g>';
  }

  /* ---------- legend ---------- */
  function legend() {
    const sw = (inner) => `<svg class="sw" viewBox="0 0 44 16" aria-hidden="true">${inner}</svg>`;
    const road = (w, extra) => sw(`<path d="M3 8H41" stroke="#8d9aa4" stroke-width="${w + 3.4}" stroke-linecap="round"/><path d="M3 8H41" stroke="#fff" stroke-width="${w}" stroke-linecap="round"/>${extra || ''}`);
    const items = [
      [road(7), 'Main road', 'H C B'],
      [road(11, '<path d="M5 8H39" stroke="#d9a400" stroke-width="1.3" stroke-dasharray="5 4"/>'), 'Two-lane: overtaking', 'H C B'],
      [road(4.5), 'Narrow: bus can block', 'H C B'],
      [sw('<path d="M3 8H41" stroke="#1b252e" stroke-width="13" stroke-linecap="round"/><path d="M3 8H41" stroke="#34424e" stroke-width="9.5" stroke-linecap="round"/><path d="M6 8H38" stroke="#fff" stroke-width="1.3" stroke-dasharray="6 5"/>'), 'Expressway', 'C B'],
      [sw('<path d="M3 8H41" stroke="#e5f2dd" stroke-width="9" stroke-linecap="round"/><path d="M3 8H41" stroke="#2f8650" stroke-width="3.6" stroke-linecap="round" stroke-dasharray="0.1 6.2"/>'), 'Footpath', 'H'],
      [sw('<path d="M12 1l2.6 5.2 5.7.8-4.1 4 1 5.6L12 14l-5.2 2.6 1-5.6-4.1-4 5.7-.8z" transform="translate(10 -1) scale(.9)" fill="#e3a800" stroke="#7a5b00"/>'), 'Power space', ''],
      [sw('<rect x="14" y="1" width="14" height="14" rx="4" fill="#7b3fbf"/><text x="21" y="12" text-anchor="middle" font-size="10" font-weight="700" fill="#fff" font-family="sans-serif">A</text>'), 'Treasure site', '']
    ];
    $('#legend').innerHTML = items.map(([s, t, w]) => `<span>${s}${t}${w ? ` <span class="who">${w}</span>` : ''}</span>`).join('');
  }

  /* ---------- panels ---------- */
  function optionsHtml() {
    $('#options').innerHTML = IDS.map(id => {
      const L = LS[id], m = L.meta;
      return `<button type="button" class="opt" data-id="${id}" aria-pressed="${state.layout === id}"><span class="thumb">${boardSvg(L, { mini: true })}</span><span><span class="k">OPTION ${m.key}</span><span class="n">${m.name}</span><span class="t">${m.tagline}</span></span></button>`;
    }).join('');
  }

  function conceptHtml(L) {
    const m = L.meta;
    $('#concept').innerHTML = `<h2>${m.name}</h2><p class="tag">${m.tagline}</p>
      <div class="facet"><h3>Layout</h3><p>${m.layout}</p></div>
      <div class="facet"><h3>Shortcuts</h3><p>${m.shortcuts}</p></div>
      <div class="facet"><h3>Treasure</h3><p>${m.treasure}</p></div>
      <div class="two"><div><div class="facet" style="margin:0"><h3>Strengths</h3></div><ul>${m.strengths.map(s => `<li>${s}</li>`).join('')}</ul></div><div><div class="facet" style="margin:0"><h3>Watch for</h3></div><ul>${m.risks.map(s => `<li>${s}</li>`).join('')}</ul></div></div>`;
  }

  function plannerHtml(L) {
    const R = routeSet(L), direct = {};
    M.MODES.forEach(m => { direct[m] = M.route(L, m, L.gates[state.gate], null); });
    const rows = M.MODES.map(m => {
      const r = R[m], d = direct[m];
      if (!r) return `<tr><th class="tr-${m}"><svg class="ic"><use href="#i-${m === 'H' ? 'human' : m === 'C' ? 'car' : 'bus'}"/></svg>${NAME[m]}</th><td colspan="3">No route</td></tr>`;
      const extra = state.site ? `<span class="delta">+${r.n - d.n}</span>` : '';
      return `<tr><th class="tr-${m}"><svg class="ic"><use href="#i-${m === 'H' ? 'human' : m === 'C' ? 'car' : 'bus'}"/></svg>${NAME[m]}</th><td class="num">${r.n}</td><td class="num">${f1(r.n / M.AVG_MOVE[m])}</td><td class="num">${extra}</td></tr>`;
    }).join('');
    const sites = ['', 'A', 'B', 'C'].map(s => `<button type="button" class="pick site" data-site="${s}" aria-pressed="${state.site === s}">${s || 'Direct'}</button>`).join('');
    const gates = L.gates.map((g, i) => `<button type="button" class="pick" data-gate="${i}" aria-pressed="${state.gate === i}">${L.nodes[g].num}</button>`).join('');
    $('#planner').className = 'card planner';
    $('#planner').innerHTML = `<h2 style="font-size:20px;margin-bottom:12px">Route planner</h2>
      <h3>Start gate</h3><div class="row">${gates}</div>
      <h3>Go via treasure site</h3><div class="row">${sites}</div>
      <table class="res"><thead><tr><th>Transport</th><th>Spaces</th><th>Turns</th><th>${state.site ? 'Detour' : ''}</th></tr></thead><tbody>${rows}</tbody></table>
      <p class="note">${state.lens === 'all' ? 'Lines on the board: car solid, bus dashed, human dotted. Choose a transport above the board to see where each average turn ends.' : `Numbered discs mark where an average ${NAME[state.lens].toLowerCase()} turn ends (${f1(M.AVG_MOVE[state.lens])} spaces).`} Turns are an estimate: spaces divided by the average roll.</p>`;
  }

  function numbersHtml(L) {
    const A = L.analysis, T = A.turns, TS = A.turnsSearch, m = state.lens === 'all' ? 'C' : state.lens;
    const maxT = Math.max.apply(null, IDS.flatMap(id => M.MODES.map(x => LS[id].analysis.turnsSearch[x]))) * 1.06;
    const colors = { H: 'var(--human)', C: 'var(--car)', B: 'var(--bus)' };
    const bar = x => `<div class="bar"><span class="tx tr-${x}"><svg class="ic"><use href="#i-${x === 'H' ? 'human' : x === 'C' ? 'car' : 'bus'}"/></svg>${NAME[x]}</span><div class="track"><div class="s" style="width:${(TS[x] / maxT * 100).toFixed(1)}%;background:${colors[x]}"></div><div class="d" style="width:${(T[x] / maxT * 100).toFixed(1)}%;background:${colors[x]}"></div><span class="v">${f1(T[x])} → ${f1(TS[x])}</span></div></div>`;
    const vmax = Math.max.apply(null, A.via[m].flat().concat([1]));
    const head = L.sites.map(s => `<th>${L.nodes[s].letter}</th>`).join('');
    const body = L.gates.map((g, gi) => `<tr><th>Gate ${L.nodes[g].num}</th>${A.via[m][gi].map(v => `<td style="background:rgba(123,63,191,${(0.08 + 0.55 * v / vmax).toFixed(2)});color:${v / vmax > 0.6 ? '#fff' : 'var(--ink)'}">+${f0(v)}</td>`).join('')}</tr>`).join('');
    const par = A.parity.H;
    $('#numbers').innerHTML = `<h2>What the numbers say about ${L.meta.name}</h2>
      <p class="sub">Measured on the graph at a race length of ${state.race} spaces. Search cost assumes the treasure is equally likely at each site and the player checks them in the cheapest order.</p>
      <div class="tiles">
        <div class="tile"><div class="lab">Car, gate to Core</div><div class="big">${f1(A.avgDirect.C)} <small>spaces</small></div><p>About ${f1(T.C)} turns. Start spread across the six gates: ${A.spread.C} space${A.spread.C === 1 ? '' : 's'}.</p></div>
        <div class="tile"><div class="lab">Human path vs car path</div><div class="big">${pct(A.ratio.H)}</div><div class="meter" aria-hidden="true"><i style="width:${Math.min(100, A.ratio.H * 50)}%"></i><b style="left:${par * 50}%"></b></div><p>Marker is parity at ${pct(par)}: below it the walker needs fewer turns than the car.</p></div>
        <div class="tile"><div class="lab">Treasure search, ${NAME[m].toLowerCase()}</div><div class="big">+${f1(A.search[m].extra)} <small>spaces</small></div><p>About +${f1(A.search[m].extra / M.AVG_MOVE[m])} turns on average. Cheapest order: ${A.search[m].order.join(' then ')}.</p></div>
        <div class="tile"><div class="lab">Bus plugs a narrow road</div><div class="big">+${f1(A.blockPenalty)} <small>spaces</small></div><p>Worst case for a car on its best route, averaged over the gates.</p></div>
      </div>
      <div class="pair">
        <div class="panel"><h3>Estimated turns to finish</h3><div class="bars">${M.MODES.map(bar).join('')}</div><div class="legend-key"><span><i style="background:var(--ink)"></i>direct to the Core</span><span><i style="background:var(--ink);opacity:.35"></i>including the treasure search</span></div></div>
        <div class="panel"><h3>Extra spaces to visit one site (${NAME[m].toLowerCase()})</h3><table class="matrix"><thead><tr><th></th>${head}</tr></thead><tbody>${body}</tbody></table><p class="note">Each cell is the detour from that gate's best route. Site spread averaged over gates: ${f1(A.siteSpread[m])} space${A.siteSpread[m] === 1 ? '' : 's'}. Change the transport above the board to switch.</p></div>
      </div>`;
  }

  function compareHtml() {
    const A = id => LS[id].analysis;
    const rows = [
      ['grp', 'Fairness'],
      ['Start fairness', id => A(id).spread.C === 0 ? 'identical' : A(id).spread.C + ' spaces apart', 'Gap between the shortest and longest car route from a gate. Zero means every player starts equal.'],
      ['Site fairness', id => f1(A(id).siteSpread.C) + ' spaces', 'Gap between the cheapest and dearest treasure site, averaged over the six gates.'],
      ['grp', 'Transport balance'],
      ['Human path vs car', id => pct(A(id).ratio.H), 'Humans break even at 67%. Lower favours the walker, higher favours the car.'],
      ['Turns, direct (H / C / B)', id => [A(id).turns.H, A(id).turns.C, A(id).turns.B].map(f1).join(' / '), 'Average path divided by average roll.'],
      ['Chokepoint cost', id => '+' + f1(A(id).blockPenalty) + ' spaces', 'What a car loses when a bus plugs the worst narrow road on its route.'],
      ['grp', 'Treasure'],
      ['Search cost, car', id => `+${f1(A(id).search.C.extra)} sp / +${f1(A(id).search.C.extra / M.AVG_MOVE.C)} turns`, 'Expected extra travel before the Core, best search order.'],
      ['Turns with search (H / C / B)', id => [A(id).turnsSearch.H, A(id).turnsSearch.C, A(id).turnsSearch.B].map(f1).join(' / '), 'The real length of a game from the first roll to the finish.'],
      ['grp', 'Board'],
      ['Spaces on board', id => String(A(id).counts.spaces), 'Everything a physical board would have to print.'],
      ['Junctions', id => String(A(id).counts.junctions), 'More junctions mean more route decisions and more reading.'],
      ['Human-only / vehicle-only links', id => A(id).counts.ped + ' / ' + A(id).counts.express, 'How many shortcut roads exist for each side.'],
      ['Narrow roads', id => String(A(id).counts.narrow), 'Places a bus can block a car.']
    ];
    $('#compare').innerHTML = `<h2>Side by side</h2><p class="sub">The same ${state.race}-space race, ${state.cluster ? 'clustered' : 'spread-out'} treasure sites, on each board.</p>
      <div class="cmp"><table><thead><tr><th></th>${IDS.map(id => `<th>${LS[id].meta.key}. ${LS[id].meta.name}</th>`).join('')}<th>What it tells you</th></tr></thead><tbody>${rows.map(r => r[0] === 'grp' ? `<tr class="grp"><th colspan="5">${r[1]}</th></tr>` : `<tr><th>${r[0]}</th>${IDS.map(id => `<td${id === state.layout ? ' class="hl"' : ''}>${r[1](id)}</td>`).join('')}<td class="why">${r[2]}</td></tr>`).join('')}</tbody></table></div>`;
  }

  function nextHtml() {
    $('#next').className = 'block next';
    $('#next').innerHTML = `<h2>What this suggests</h2><p class="sub">Three decisions to make before the rules are written, and where I would start.</p>
      <ol>
        <li><b>Start with the Pinwheel</b>Every gate is identical, so any difference you see in a playtest comes from the dice, the transports or the cards, not from the board. Use it to tune movement and the search rule.</li>
        <li><b>Set a budget for the treasure search</b>On every board the search adds roughly two to three car turns. Switch the sites to clustered and watch it drop. Pick a target before choosing where the sites go.</li>
        <li><b>Decide if unequal gates are a feature</b>Three districts rewards matching transport to gate, and makes placement a real bluff. It also needs a rule for who gets which gate. Try it second.</li>
        <li><b>Keep Honeycomb as a stress test</b>It has the most route choice and the least forced blocking. Build it once the movement rules are stable and you want to see if players read the roads without the rulebook.</li>
      </ol>`;
  }

  /* ---------- wiring ---------- */
  function renderBoardOnly() {
    const L = LS[state.layout];
    const el = $('#board');
    el.dataset.lens = state.lens;
    el.className = 'board' + (state.layers.spaces ? '' : ' hide-spaces') + (state.layers.half ? '' : ' hide-half') + (state.layers.power ? '' : ' hide-power');
    el.innerHTML = boardSvg(L);
  }
  function renderAll() {
    const L = LS[state.layout];
    renderBoardOnly(); conceptHtml(L); plannerHtml(L); numbersHtml(L); compareHtml();
    document.querySelectorAll('#options .opt').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.id === state.layout)));
    document.querySelectorAll('#lensSeg button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.v === state.lens)));
    document.querySelectorAll('#clusterSeg button').forEach(b => b.setAttribute('aria-pressed', String((b.dataset.v === 'cluster') === state.cluster)));
    document.querySelectorAll('#layerChips button').forEach(b => b.setAttribute('aria-pressed', String(!!state.layers[b.dataset.l])));
    $('#race').value = state.race; $('#raceOut').textContent = state.race + ' spaces';
    save();
  }
  function rebuild() {
    IDS.forEach(id => { LS[id] = M.build(id, state.race, { cluster: state.cluster }); });
    optionsHtml();
  }
  function save() { try { window.claude && window.claude.hot && window.claude.hot.snapshot(() => JSON.parse(JSON.stringify(state))); } catch (e) { /* ignore */ } }

  function bind() {
    $('#options').addEventListener('click', e => { const b = e.target.closest('.opt'); if (b) { state.layout = b.dataset.id; renderAll(); } });
    $('#lensSeg').addEventListener('click', e => { const b = e.target.closest('button'); if (b) { state.lens = b.dataset.v; renderAll(); } });
    $('#clusterSeg').addEventListener('click', e => { const b = e.target.closest('button'); if (b) { state.cluster = b.dataset.v === 'cluster'; rebuild(); renderAll(); } });
    $('#layerChips').addEventListener('click', e => { const b = e.target.closest('button'); if (b) { state.layers[b.dataset.l] = !state.layers[b.dataset.l]; renderAll(); } });
    let raf = 0;
    $('#race').addEventListener('input', e => { state.race = +e.target.value; $('#raceOut').textContent = state.race + ' spaces'; cancelAnimationFrame(raf); raf = requestAnimationFrame(() => { rebuild(); renderAll(); }); });
    $('#planner').addEventListener('click', e => {
      const g = e.target.closest('[data-gate]'), s = e.target.closest('[data-site]');
      if (g) state.gate = +g.dataset.gate; if (s) state.site = s.dataset.site;
      if (g || s) renderAll();
    });
    $('#board').addEventListener('click', e => { const g = e.target.closest('.gate'); if (g) { state.gate = +g.dataset.gate; renderAll(); } });
    $('#board').addEventListener('keydown', e => { const g = e.target.closest && e.target.closest('.gate'); if (g && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); state.gate = +g.dataset.gate; renderAll(); } });
  }

  function start(d) {
    if (d && typeof d === 'object') { ['layout', 'gate', 'site', 'lens', 'race', 'cluster'].forEach(k => { if (k in d) state[k] = d[k]; }); if (d.layers) Object.assign(state.layers, d.layers); }
    legend(); rebuild(); nextHtml(); bind(); renderAll();
  }
  const hot = window.claude && window.claude.hot;
  if (hot && hot.ready) hot.ready(start); else start((hot && hot.data) || {});
})();
