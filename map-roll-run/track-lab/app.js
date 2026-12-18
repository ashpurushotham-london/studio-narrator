/* Track lab v2 UI: renders the three ring boards from layouts.js (window.MRR) and reads their analysis. */
(function () {
  'use strict';
  const M = window.MRR;
  const IDS = ['A', 'B', 'C'];
  const NAME = { H: 'Human', C: 'Car', B: 'Bus' };
  const ICON = { H: 'human', C: 'car', B: 'bus' };
  const CAP = { quarter: 6, semi: 12, full: 24 };
  const LETTER = 'ABCDEF';
  const $ = s => document.querySelector(s);
  const f1 = v => (Math.round(v * 10) / 10).toFixed(1);
  const f0 = v => String(Math.round(v));
  const pct = v => Math.round(v * 100) + '%';
  const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');

  const state = { layout: 'A', player: 0, spot: 0, lens: 'all', N: 8, lap: 'standard', spots: 3, limit: 'semi', layers: { spaces: true, half: true, power: true } };
  let LS = {}, ACT = [];

  /* ---------- svg helpers ---------- */
  const W = { main: 9, twolane: 15, narrow: 6, express: 11, ped: 3.6 };
  const TYPE_LABEL = { main: 'Main road', twolane: 'Ring road', narrow: 'Narrow road', express: 'Vehicle expressway', ped: 'Footpath' };
  const pd = pts => 'M' + pts.map(p => p.x.toFixed(1) + ' ' + p.y.toFixed(1)).join('L');
  const P = (r, a) => M.polar(r, a);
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
  const gateOf = () => ACT[Math.min(state.player, ACT.length - 1)];

  function decorSvg(L) {
    return L.decor.map(d => {
      const fill = /^crop/.test(d.f) ? ` fill="url(#${d.f})"` : '', cls = /^crop/.test(d.f) ? 'f-crop' : 'f-' + d.f;
      if (d.t === 'rect') return `<rect class="${cls}" x="${d.x}" y="${d.y}" width="${d.w}" height="${d.h}" rx="${d.rx || 0}"/>`;
      if (d.t === 'circle') return `<circle class="${cls}"${fill} cx="${d.x.toFixed(1)}" cy="${d.y.toFixed(1)}" r="${d.r}"/>`;
      if (d.t === 'ellipse') return `<ellipse class="${cls}" cx="${d.x.toFixed(1)}" cy="${d.y.toFixed(1)}" rx="${d.rx}" ry="${d.ry}" transform="rotate(${d.rot} ${d.x.toFixed(1)} ${d.y.toFixed(1)})"/>`;
      if (d.t === 'path') return `<path class="${cls}"${fill} d="${d.d}"/>`;
      if (d.t === 'tri') {
        const cx = d.x > 500 ? 994 : 6, cy = d.y > 500 ? 994 : 6, sx = cx > 500 ? -1 : 1, sy = cy > 500 ? -1 : 1, n = Math.round(d.rot / 90) % 4;
        return `<path class="f-base b${n}" d="M${cx} ${cy}L${cx + sx * 150} ${cy}L${cx} ${cy + sy * 150}Z"/>`;
      }
      return '';
    }).join('');
  }

  function degMap(L) {
    if (L._deg) return L._deg;
    const d = {}; L.edges.forEach(e => { d[e.a] = (d[e.a] || 0) + 1; d[e.b] = (d[e.b] || 0) + 1; });
    return (L._deg = d);
  }
  const dmOf = (e, m) => e.spoke ? (e.owner === m ? 'HCB' : 'H') : e.core ? (e.owner === m ? 'HCB' : 'H') : e.modes;

  function boardSvg(L, o) {
    o = o || {};
    const mini = !!o.mini, m = gateOf(), deg = degMap(L);
    const r = Math.max(2.4, Math.min(5.6, L.spacing * 0.27));
    const E = L.edges;
    const groundE = E.filter(e => !e.elev && e.type !== 'ped' && !e.core), pedE = E.filter(e => e.type === 'ped' && !e.elev), elevE = E.filter(e => e.elev);
    const coreE = E.filter(e => e.core);
    const dm = e => `data-m="${dmOf(e, m)}"`;
    let h = `<svg viewBox="0 0 1000 1000" role="img" aria-label="${esc(L.meta.name)} board layout" xmlns="http://www.w3.org/2000/svg">`;
    h += `<defs><filter id="sh${mini ? 'm' + L.variant : ''}" x="-10%" y="-10%" width="120%" height="120%"><feDropShadow dx="0" dy="3" stdDeviation="2.6" flood-color="#10202b" flood-opacity=".38"/></filter></defs>`;
    h += `<rect width="1000" height="1000" fill="#c9d6c3"/>`;
    h += decorSvg(L);
    // ground roads
    h += '<g>' + groundE.map(e => `<path class="cas" ${dm(e)} d="${pd(e.pts)}" stroke-width="${W[e.type] + 3.4}"/>`).join('') + '</g>';
    h += '<g>' + groundE.map(e => `<path class="fil" ${dm(e)} d="${pd(e.pts)}" stroke-width="${W[e.type]}"><title>${TYPE_LABEL[e.type]} · ${e.n} space${e.n > 1 ? 's' : ''}${e.oneway ? ' · one way' : ''}</title></path>`).join('') + '</g>';
    if (!mini) h += '<g>' + groundE.filter(e => e.type === 'twolane').map(e => `<path class="mark" ${dm(e)} d="${pd(e.pts)}" stroke="#d9a400" stroke-width="1.4" stroke-dasharray="6 5"/>`).join('') + '</g>';
    // footpaths, spokes, other players' core roads
    const pedLike = pedE.concat(coreE.filter(e => e.owner !== m));
    h += '<g>' + pedLike.map(e => `<path class="pedu${e.owner != null && e.owner !== m ? ' dim' : ''}" ${dm(e)} d="${pd(e.pts)}" stroke-width="9"/>`).join('') + '</g>';
    h += '<g>' + pedLike.map(e => `<path class="ped${e.owner != null && e.owner !== m ? ' dim' : ''}" ${dm(e)} d="${pd(e.pts)}" stroke-width="3.6" stroke-dasharray="0.1 6.2"><title>${e.core ? 'Core road (this owner, after the lap)' : e.spoke ? 'Spoke: footpath until its owner has finished the lap' : TYPE_LABEL.ped} · ${e.n} space${e.n > 1 ? 's' : ''}</title></path>`).join('') + '</g>';
    // the selected player's core road: wide once the lap is done
    h += '<g>' + coreE.filter(e => e.owner === m).map(e => `<path class="cas gold" ${dm(e)} d="${pd(e.pts)}" stroke-width="${W.main + 5}"/><path class="fil" ${dm(e)} d="${pd(e.pts)}" stroke-width="${W.main}"><title>Wide road to the Core, opens after your lap · ${e.n} spaces</title></path>`).join('') + '</g>';
    // elevated: bridges, causeways, expressways
    h += `<g filter="url(#sh${mini ? 'm' + L.variant : ''})">` + elevE.map(e => {
      if (e.type === 'ped') return `<path class="pedu" ${dm(e)} d="${pd(e.pts)}" stroke-width="9"/><path class="ped" ${dm(e)} d="${pd(e.pts)}" stroke-width="3.6" stroke-dasharray="0.1 6.2"><title>Footbridge · ${e.n} spaces · walkers only</title></path>`;
      const x = e.type === 'express', w = e.causeway ? 4.2 : W[e.type];
      return `<path class="cas ${x ? 'x' : 'br'}" ${dm(e)} d="${pd(e.pts)}" stroke-width="${w + 3.6}"/><path class="fil ${x ? 'x' : ''}" ${dm(e)} d="${pd(e.pts)}" stroke-width="${w}"><title>Causeway${e.oneway ? ' · one way' : ''} · ${e.n} spaces</title></path>`;
    }).join('') + '</g>';
    if (mini) {
      h += ACT.map(g => `<circle cx="${L.nodes['G' + g].x}" cy="${L.nodes['G' + g].y}" r="26" fill="#14212b" stroke="#fff" stroke-width="5"/>`).join('');
      h += `<circle cx="500" cy="500" r="${Math.max(L.coreR, 48)}" fill="#fff" stroke="#14212b" stroke-width="8"/>`;
      return h + '</svg>';
    }
    // halfway line for the selected player, from their start angle + 180
    const ah = L.nodes['G' + m].ang + 180;
    h += `<g class="halfg"><path class="halfline" d="M${P(120, ah).x.toFixed(1)} ${P(120, ah).y.toFixed(1)}L${P(425, ah).x.toFixed(1)} ${P(425, ah).y.toFixed(1)}"/>`;
    const hp = P(L.variant === 'C' ? 408 : 408, ah);
    h += `<rect class="halfbg" x="${(hp.x - 33).toFixed(1)}" y="${(hp.y - 9).toFixed(1)}" width="66" height="18" rx="9"/><text class="halflab" x="${hp.x.toFixed(1)}" y="${(hp.y + 4).toFixed(1)}">HALFWAY</text></g>`;
    // one-way arrows
    h += '<g>' + L.arrows.map(a => `<path class="arrow" d="M5.5 0L-4 -4.8L-4 4.8Z" transform="translate(${a.x.toFixed(1)} ${a.y.toFixed(1)}) rotate(${a.rot.toFixed(1)})"/>`).join('') + '</g>';
    // spaces, with card / hazard / boost marks
    h += '<g class="spaces">';
    E.forEach(e => {
      if (e.core && e.owner !== m) return;
      const cls = e.type === 'ped' ? 'sp p' : 'sp';
      const rr = e.elev ? r * 0.6 : r;
      e.spaces.forEach((p, i) => {
        h += `<circle class="${cls}" ${dm(e)} cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="${rr.toFixed(1)}"/>`;
        const mk = e.marks && e.marks[i];
        if (!mk) return;
        if (mk === 'card') h += `<path class="star mk-card" ${dm(e)} d="${starPath(p.x, p.y, r * 2.5)}"><title>Power card space</title></path>`;
        else if (mk === 'hazard') h += `<path class="star mk-haz" ${dm(e)} d="M${p.x.toFixed(1)} ${(p.y - r * 2.2).toFixed(1)}L${(p.x + r * 2.1).toFixed(1)} ${(p.y + r * 1.6).toFixed(1)}L${(p.x - r * 2.1).toFixed(1)} ${(p.y + r * 1.6).toFixed(1)}Z"><title>Hazard space: lose a move</title></path>`;
        else {
          const ang = Math.atan2(p.y - 500, p.x - 500) * 180 / Math.PI + 90;
          h += `<g class="star" ${dm(e)} transform="translate(${p.x.toFixed(1)} ${p.y.toFixed(1)}) rotate(${ang.toFixed(1)})"><circle class="mk-boost" r="${(r * 1.9).toFixed(1)}"/><path d="M${(-r * 0.7).toFixed(1)} ${(-r * 0.9).toFixed(1)}L${(r * 0.7).toFixed(1)} 0L${(-r * 0.7).toFixed(1)} ${(r * 0.9).toFixed(1)}" fill="none" stroke="#fff" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/><title>Boost space</title></g>`;
        }
      });
    });
    Object.values(L.nodes).forEach(n => {
      if (n.kind !== 'ring' && n.kind !== 'junction') return;
      if ((deg[n.id] || 0) >= 3 && n.kind === 'ring') h += `<circle class="jn sp" data-m="HCB" cx="${n.x.toFixed(1)}" cy="${n.y.toFixed(1)}" r="${(r * 1.3).toFixed(1)}"/>`;
      else h += `<circle class="sp" data-m="HCB" cx="${n.x.toFixed(1)}" cy="${n.y.toFixed(1)}" r="${(n.kind === 'junction' ? r * 0.7 : r).toFixed(1)}"/>`;
    });
    h += '</g>';
    // route overlays
    h += routeSvg(L, m);
    // treasure spots
    const cands = M.candidates(L, m, state.spots);
    Object.values(L.nodes).filter(n => n.kind === 'tip').forEach(n => {
      const ci = cands.indexOf(n.id), on = state.spot > 0 && ci === state.spot - 1;
      if (ci >= 0) h += `<g class="tipg" data-m="HCB"><circle class="tip cand" cx="${n.x.toFixed(1)}" cy="${n.y.toFixed(1)}" r="${on ? 17 : 14}"${on ? ' stroke="#e3a800" stroke-width="3.4"' : ''}/><text class="cand-l" x="${n.x.toFixed(1)}" y="${(n.y + 1).toFixed(1)}">${LETTER[ci]}</text><title>Treasure spot ${ci + 1} (${LETTER[ci]}) for player ${state.player + 1}</title></g>`;
      else h += `<g class="tipg" data-m="HCB"><circle class="tip hid" cx="${n.x.toFixed(1)}" cy="${n.y.toFixed(1)}" r="11"/><text class="q-l" x="${n.x.toFixed(1)}" y="${(n.y + 1).toFixed(1)}">?</text><title>Treasure spot, not on this player's list</title></g>`;
    });
    // core
    h += `<g class="core"><circle class="c2" cx="500" cy="500" r="${(L.coreR * 1.35).toFixed(1)}"/><circle class="c1" cx="500" cy="500" r="${L.coreR.toFixed(1)}"/><text x="500" y="501" style="font-size:${Math.max(9, Math.min(13, L.coreR * 0.24))}px">CORE</text></g>`;
    // gates
    L.gates.forEach((id, gi) => {
      const n = L.nodes[id], pi = ACT.indexOf(gi);
      if (pi < 0) { h += `<g class="gate ghost" data-m="HCB"><circle cx="${n.x.toFixed(1)}" cy="${n.y.toFixed(1)}" r="9"/><title>Empty start gate</title></g>`; return; }
      h += `<g class="gate${pi === state.player ? ' sel' : ''}" data-player="${pi}" data-m="HCB" tabindex="0" role="button" aria-label="Player ${pi + 1}"><circle class="ring" cx="${n.x.toFixed(1)}" cy="${n.y.toFixed(1)}" r="21"/><circle cx="${n.x.toFixed(1)}" cy="${n.y.toFixed(1)}" r="14.5"/><text x="${n.x.toFixed(1)}" y="${(n.y + 1).toFixed(1)}">${pi + 1}</text></g>`;
    });
    return h + '</svg>';
  }

  function routeSet(L, m) {
    const out = {}, spot = Math.min(state.spot, L.opts.spots);
    M.MODES.forEach(x => { out[x] = M.route(L, x, m, spot); });
    return out;
  }

  function routeSvg(L, m) {
    const R = routeSet(L, m), color = { H: '#d98200', C: '#c8372d', B: '#2a5fc4' };
    const modes = state.lens === 'all' ? ['B', 'C', 'H'] : [state.lens];
    const off = { B: 0, C: state.lens === 'all' ? -3.4 : 0, H: state.lens === 'all' ? 3.4 : 0 };
    let h = '<g class="routes">';
    modes.forEach(x => {
      if (!R[x]) return;
      const pts = offsetPts(M.stepPts(R[x].steps), off[x]);
      h += `<path class="route" d="${pd(pts)}" stroke="#fff" stroke-width="${state.lens === 'all' ? 6.4 : 8}" opacity=".92"/>`;
      h += `<path class="route" d="${pd(pts)}" stroke="${color[x]}" stroke-width="${state.lens === 'all' ? 3.4 : 4.6}"${x === 'B' ? ' stroke-dasharray="9 5"' : x === 'H' ? ' stroke-dasharray="1 6" stroke-linecap="round"' : ''}/>`;
    });
    if (state.lens !== 'all' && R[state.lens]) {
      const x = state.lens, seq = M.stepSpaces(L, R[x].steps), avg = M.AVG_MOVE[x];
      for (let k = 1; Math.round(k * avg) <= seq.length; k++) {
        const i = Math.round(k * avg) - 1, p = seq[i];
        if (i >= seq.length - 1) break;
        h += `<g class="tick"><circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="10" fill="${color[x]}"/><text x="${p.x.toFixed(1)}" y="${(p.y + 0.5).toFixed(1)}">${k}</text></g>`;
      }
    }
    return h + '</g>';
  }

  /* ---------- legend ---------- */
  function legend() {
    const sw = inner => `<svg class="sw" viewBox="0 0 44 16" aria-hidden="true">${inner}</svg>`;
    const road = (w, extra) => sw(`<path d="M3 8H41" stroke="#8d9aa4" stroke-width="${w + 3.4}" stroke-linecap="round"/><path d="M3 8H41" stroke="#fff" stroke-width="${w}" stroke-linecap="round"/>${extra || ''}`);
    const items = [
      [road(11, '<path d="M5 8H39" stroke="#d9a400" stroke-width="1.3" stroke-dasharray="5 4"/>'), 'Ring road, one way', 'H C B'],
      [road(7), 'Inner ring and spurs', 'H C B'],
      [road(4.5), 'Narrow link or causeway', 'H C B'],
      [sw('<path d="M3 8H41" stroke="#e5f2dd" stroke-width="9" stroke-linecap="round"/><path d="M3 8H41" stroke="#2f8650" stroke-width="3.6" stroke-linecap="round" stroke-dasharray="0.1 6.2"/>'), 'Footpath, footbridge, early spoke', 'H'],
      [sw('<path d="M3 8H41" stroke="#d9a400" stroke-width="12" stroke-linecap="round"/><path d="M3 8H41" stroke="#fff" stroke-width="8" stroke-linecap="round"/>'), 'Your spoke after the lap', 'H C B'],
      [sw('<path d="M12 1l2.6 5.2 5.7.8-4.1 4 1 5.6L12 14l-5.2 2.6 1-5.6-4.1-4 5.7-.8z" transform="translate(10 -1) scale(.9)" fill="#e3a800" stroke="#7a5b00"/>'), 'Power card', ''],
      [sw('<path d="M22 1.5L29 14H15Z" fill="#c8372d" stroke="#fff" stroke-width="1.4" stroke-linejoin="round"/>'), 'Hazard', ''],
      [sw('<circle cx="22" cy="8" r="6.4" fill="#2f9e5a" stroke="#fff" stroke-width="1.4"/><path d="M20 4.8L24.4 8L20 11.2" fill="none" stroke="#fff" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/>'), 'Boost', ''],
      [sw('<circle cx="22" cy="8" r="7" fill="#7b3fbf" stroke="#fff" stroke-width="1.6"/><text x="22" y="11.6" text-anchor="middle" font-size="10" font-weight="700" fill="#fff" font-family="sans-serif">A</text>'), 'Treasure spot', '']
    ];
    $('#legend').innerHTML = items.map(([s, t, w]) => `<span>${s}${t}${w ? ` <span class="who">${w}</span>` : ''}</span>`).join('');
  }

  /* ---------- panels ---------- */
  function optionsHtml() {
    $('#options').innerHTML = IDS.map(id => {
      const L = LS[id], mt = L.meta;
      return `<button type="button" class="opt" data-id="${id}" aria-pressed="${state.layout === id}"><span class="thumb">${boardSvg(L, { mini: true })}</span><span><span class="k">OPTION ${mt.key}</span><span class="n">${mt.name}</span><span class="t">${mt.tagline}</span></span></button>`;
    }).join('');
  }

  function conceptHtml(L) {
    const mt = L.meta;
    $('#concept').innerHTML = `<h2>${mt.name}</h2><p class="tag">${mt.tagline}</p>
      <div class="facet"><h3>Layout</h3><p>${mt.layout}</p></div>
      <div class="facet"><h3>Shortcuts</h3><p>${mt.shortcuts}</p></div>
      <div class="facet"><h3>Treasure</h3><p>${mt.treasure}</p></div>
      <div class="two"><div><div class="facet" style="margin:0"><h3>Strengths</h3></div><ul>${mt.strengths.map(s => `<li>${s}</li>`).join('')}</ul></div><div><div class="facet" style="margin:0"><h3>Watch for</h3></div><ul>${mt.risks.map(s => `<li>${s}</li>`).join('')}</ul></div></div>`;
  }

  function plannerHtml(L) {
    const m = gateOf(), A = L.analysis, R = routeSet(L, m), spot = Math.min(state.spot, L.opts.spots);
    const rows = M.MODES.map(x => {
      const r = R[x];
      if (!r) return `<tr><th class="tr-${x}"><svg class="ic"><use href="#i-${ICON[x]}"/></svg>${NAME[x]}</th><td colspan="3">No route</td></tr>`;
      const extra = spot ? `<span class="delta">+${r.n - A.direct[x]}</span>` : '';
      return `<tr><th class="tr-${x}"><svg class="ic"><use href="#i-${ICON[x]}"/></svg>${NAME[x]}</th><td class="num">${r.n}</td><td class="num">${f1(r.n / M.AVG_MOVE[x])}</td><td class="num">${extra}</td></tr>`;
    }).join('');
    const players = ACT.map((g, i) => `<button type="button" class="pick" data-player="${i}" aria-pressed="${state.player === i}">${i + 1}</button>`).join('');
    const spotBtns = ['<button type="button" class="pick site" data-spot="0" aria-pressed="' + (spot === 0) + '">None</button>'].concat(Array.from({ length: L.opts.spots }, (_, j) => `<button type="button" class="pick site" data-spot="${j + 1}" aria-pressed="${spot === j + 1}">${j + 1} · ${LETTER[j]}</button>`)).join('');
    const plain = A.plain.C, save = A.saving.C;
    $('#planner').className = 'card planner';
    $('#planner').innerHTML = `<h2 style="font-size:20px;margin-bottom:12px">Route planner</h2>
      <h3>Player</h3><div class="row">${players}</div>
      <h3>Treasure is at spot</h3><div class="row">${spotBtns}</div>
      <table class="res"><thead><tr><th>Transport</th><th>Spaces</th><th>Turns</th><th>${spot ? 'Search' : ''}</th></tr></thead><tbody>${rows}</tbody></table>
      <p class="note">Spaces count the whole run, gate to Core, including one full lap and ${spot ? 'the visits to spots ' + Array.from({ length: spot }, (_, j) => LETTER[j]).join(', ') + ' in order' : 'no treasure search'}. The same lap with no shortcuts is ${plain} spaces, so shortcuts save ${save}${save ? ` (${pct(save / plain)})` : ''}.</p>
      <p class="note">${state.lens === 'all' ? 'Lines: car solid, bus dashed, human dotted.' : `Numbered discs mark where an average ${NAME[state.lens].toLowerCase()} turn ends (${f1(M.AVG_MOVE[state.lens])} spaces).`} Searching in order means the treasure at A is found quickest, and at ${LETTER[L.opts.spots - 1]} slowest.</p>`;
  }

  function numbersHtml(L) {
    const A = L.analysis, T = A.turns, TS = A.turnsSearch, cn = A.counts, n = L.opts.spots;
    const maxT = Math.max.apply(null, IDS.flatMap(id => M.MODES.map(x => LS[id].analysis.turnsSearch[x]))) * 1.06;
    const colors = { H: 'var(--human)', C: 'var(--car)', B: 'var(--bus)' };
    const bar = x => `<div class="bar"><span class="tx tr-${x}"><svg class="ic"><use href="#i-${ICON[x]}"/></svg>${NAME[x]}</span><div class="track"><div class="s" style="width:${(TS[x] / maxT * 100).toFixed(1)}%;background:${colors[x]}"></div><div class="d" style="width:${(T[x] / maxT * 100).toFixed(1)}%;background:${colors[x]}"></div><span class="v">${f1(T[x])} → ${f1(TS[x])}</span></div></div>`;
    const par = A.parity, per = cn.lap / state.N;
    const head = '<th></th><th>Direct</th>' + Array.from({ length: n }, (_, j) => `<th>${LETTER[j]}</th>`).join('');
    const body = M.MODES.map(x => `<tr><th class="tr-${x}">${NAME[x]}</th><td>${A.direct[x]}</td>${A.spot[x].map(v => `<td>${v}</td>`).join('')}</tr>`).join('');
    $('#numbers').innerHTML = `<h2>What the numbers say about ${L.meta.name}</h2>
      <p class="sub">Measured on the graph: a ${cn.lap}-space outer lap, ${state.N} player${state.N === 1 ? '' : 's'}, ${n} treasure spots, ${state.limit === 'full' ? 'no limit on shortcut road' : state.limit === 'semi' ? 'a semicircle of shortcut road' : 'a quarter of shortcut road'}.</p>
      <div class="tiles">
        <div class="tile"><div class="lab">Outer lap, same for all</div><div class="big">${cn.lap} <small>spaces</small></div><p>Start fairness: ${A.spread === 0 ? 'every checked gate has an identical route' : 'gates differ by up to ' + A.spread + ' spaces'}. About ${f1(per)} lap spaces per player at ${state.N}.</p></div>
        <div class="tile"><div class="lab">Shortcut saving, car</div><div class="big">${A.saving.C} <small>spaces · ${pct(A.saving.C / A.plain.C)}</small></div><p>Best run ${A.direct.C} spaces against ${A.plain.C} with no shortcuts. Walker saves ${A.saving.H}.</p></div>
        <div class="tile"><div class="lab">Human path vs car path</div><div class="big">${pct(A.ratio)}</div><div class="meter" aria-hidden="true"><i style="width:${Math.min(100, A.ratio * 50)}%"></i><b style="left:${par * 50}%"></b></div><p>Marker is parity at ${pct(par)}: below it the walker needs fewer turns than the car.</p></div>
        <div class="tile"><div class="lab">Treasure search, car</div><div class="big">+${f1(A.extra.C)} <small>spaces</small></div><p>About +${f1(A.extra.C / M.AVG_MOVE.C)} turns on average. First spot +${A.spot.C[0] - A.direct.C}, last spot +${A.spot.C[n - 1] - A.direct.C}.</p></div>
      </div>
      <div class="pair">
        <div class="panel"><h3>Estimated turns to finish</h3><div class="bars">${M.MODES.map(bar).join('')}</div><div class="legend-key"><span><i style="background:var(--ink)"></i>direct to the Core</span><span><i style="background:var(--ink);opacity:.35"></i>including the average treasure search</span></div></div>
        <div class="panel"><h3>Spaces if the treasure is at spot…</h3><table class="matrix"><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table><p class="note">The first spot is the quickest finish, the last the slowest, which is your "found it early" reward. Direct is a run with no search.</p></div>
      </div>`;
  }

  function compareHtml() {
    const A = id => LS[id].analysis;
    const rows = [
      ['grp', 'The lap rule'],
      ['Outer lap', id => A(id).counts.lap + ' spaces', 'Identical for every player on every board.'],
      ['Start fairness', id => A(id).spread === 0 ? 'identical' : A(id).spread + ' spaces apart', 'Gap between gate 1 and gate 2 routes. Zero means every player starts equal.'],
      ['Lap spaces per player', id => `${f1(A(id).counts.perPlayer12)} at 12 · ${f1(A(id).counts.perPlayer2)} at 2`, 'Ring room each player gets: tight with twelve, empty with two.'],
      ['grp', 'Shortcuts'],
      ['Best run, H / C / B', id => [A(id).direct.H, A(id).direct.C, A(id).direct.B].join(' / '), 'Gate to Core with no treasure search, in spaces.'],
      ['Plain run, no shortcuts', id => String(A(id).plain.C), 'The same run staying on the outer ring and the spoke.'],
      ['Saving, car / walker', id => `${A(id).saving.C} / ${A(id).saving.H}`, 'How much the shortcut network is worth.'],
      ['Human path vs car', id => pct(A(id).ratio), 'Walkers break even at 67%. Lower favours the walker.'],
      ['Turns, direct (H / C / B)', id => [A(id).turns.H, A(id).turns.C, A(id).turns.B].map(f1).join(' / '), 'Average path divided by average roll.'],
      ['grp', 'Treasure'],
      ['Search cost, car', id => `+${f1(A(id).extra.C)} sp / +${f1(A(id).extra.C / M.AVG_MOVE.C)} turns`, 'Expected extra travel before the Core, spots searched in order.'],
      ['Turns with search (H / C / B)', id => [A(id).turnsSearch.H, A(id).turnsSearch.C, A(id).turnsSearch.B].map(f1).join(' / '), 'The length of a game from first roll to finish.'],
      ['grp', 'Board'],
      ['Junctions', id => String(A(id).counts.junctions), 'More junctions mean more route choices and more reading.'],
      ['Footpaths / narrow links', id => A(id).counts.ped + ' / ' + A(id).counts.narrow, 'Walker-only roads and bus-blockable roads.'],
      ['Card · hazard · boost', id => `${A(id).counts.card} · ${A(id).counts.hazard} · ${A(id).counts.boost}`, 'Power spaces on one outer lap.']
    ];
    $('#compare').innerHTML = `<h2>Side by side</h2><p class="sub">The same ${LS.A.analysis.counts.lap}-space lap, ${state.spots} spots and ${state.N} players, on each board.</p>
      <div class="cmp"><table><thead><tr><th></th>${IDS.map(id => `<th>${LS[id].meta.key}. ${LS[id].meta.name}</th>`).join('')}<th>What it tells you</th></tr></thead><tbody>${rows.map(r => r[0] === 'grp' ? `<tr class="grp"><th colspan="5">${r[1]}</th></tr>` : `<tr><th>${r[0]}</th>${IDS.map(id => `<td${id === state.layout ? ' class="hl"' : ''}>${r[1](id)}</td>`).join('')}<td class="why">${r[2]}</td></tr>`).join('')}</tbody></table></div>`;
  }

  function nextHtml() {
    const A = id => LS[id].analysis, sv = id => pct(A(id).saving.C / A(id).plain.C);
    $('#next').className = 'block next';
    $('#next').innerHTML = `<h2>What this suggests</h2><p class="sub">Decisions to make before the rules are written, and where I would start.</p>
      <ol>
        <li><b>Start with Two rings</b>It is your sketch and the easiest to read. Shortcuts save about ${sv('A')} of a car run here, so the ring limit control is the main balance dial.</li>
        <li><b>Decide how strong shortcuts should be</b>Savings range from ${sv('A')} (Two rings) to ${sv('B')} (Pinwheel) and ${sv('C')} (Lake). Try the quarter-circle limit and see which board still feels worth detouring for.</li>
        <li><b>Set a budget for the treasure search</b>Searching in order costs about ${f1(A('A').extra.C / M.AVG_MOVE.C)} car turns on average. For a bigger gamble, add spots or lengthen the spurs.</li>
        <li><b>Check twelve-player crowding</b>A standard lap gives ${f1(A('A').counts.perPlayer12)} ring spaces per player at twelve. Try Long lap with all twelve gates before choosing.</li>
        <li><b>Let walkers earn their footpaths</b>The lake board is the only one where footbridges beat roads (walker ${pct(A('C').ratio)} of the car path, break-even 67%). Decide if walkers need more help on the other two.</li>
      </ol>`;
  }

  /* ---------- wiring ---------- */
  function renderBoardOnly() {
    const L = LS[state.layout], el = $('#board');
    el.dataset.lens = state.lens;
    el.className = 'board' + (state.layers.spaces ? '' : ' hide-spaces') + (state.layers.half ? '' : ' hide-half') + (state.layers.power ? '' : ' hide-power');
    el.innerHTML = boardSvg(L);
  }
  function syncControls() {
    document.querySelectorAll('#options .opt').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.id === state.layout)));
    document.querySelectorAll('#lensSeg button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.v === state.lens)));
    document.querySelectorAll('#lapSeg button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.v === state.lap)));
    document.querySelectorAll('#limitSeg button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.v === state.limit)));
    document.querySelectorAll('#layerChips button').forEach(b => b.setAttribute('aria-pressed', String(!!state.layers[b.dataset.l])));
    $('#players').value = state.N; $('#playersOut').textContent = state.N;
    $('#spots').value = state.spots; $('#spotsOut').textContent = state.spots;
  }
  function renderAll() {
    const L = LS[state.layout];
    renderBoardOnly(); conceptHtml(L); plannerHtml(L); numbersHtml(L); compareHtml(); nextHtml(); syncControls();
    save();
  }
  function rebuild() {
    ACT = M.activeGates(state.N);
    state.player = Math.min(state.player, state.N - 1);
    state.spot = Math.min(state.spot, state.spots);
    IDS.forEach(id => { LS[id] = M.build(id, { k: M.LAPK[state.lap], cap: CAP[state.limit], spots: state.spots }); });
    optionsHtml();
  }
  function save() { try { window.claude && window.claude.hot && window.claude.hot.snapshot(() => JSON.parse(JSON.stringify(state))); } catch (e) { /* ignore */ } }
  function pickPlayer(el) { const g = el && el.closest('[data-player]'); if (g) { state.player = +g.dataset.player; renderAll(); } }

  function bind() {
    $('#options').addEventListener('click', e => { const b = e.target.closest('.opt'); if (b) { state.layout = b.dataset.id; renderAll(); } });
    $('#lensSeg').addEventListener('click', e => { const b = e.target.closest('button'); if (b) { state.lens = b.dataset.v; renderAll(); } });
    $('#lapSeg').addEventListener('click', e => { const b = e.target.closest('button'); if (b) { state.lap = b.dataset.v; rebuild(); renderAll(); } });
    $('#limitSeg').addEventListener('click', e => { const b = e.target.closest('button'); if (b) { state.limit = b.dataset.v; rebuild(); renderAll(); } });
    $('#layerChips').addEventListener('click', e => { const b = e.target.closest('button'); if (b) { state.layers[b.dataset.l] = !state.layers[b.dataset.l]; renderAll(); } });
    let raf = 0;
    const slider = (id, key) => $(id).addEventListener('input', e => { state[key] = +e.target.value; cancelAnimationFrame(raf); raf = requestAnimationFrame(() => { rebuild(); renderAll(); }); });
    slider('#players', 'N'); slider('#spots', 'spots');
    $('#planner').addEventListener('click', e => {
      const p = e.target.closest('[data-player]'), s = e.target.closest('[data-spot]');
      if (p) state.player = +p.dataset.player; if (s) state.spot = +s.dataset.spot;
      if (p || s) renderAll();
    });
    $('#board').addEventListener('click', e => pickPlayer(e.target));
    $('#board').addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { const g = e.target.closest && e.target.closest('[data-player]'); if (g) { e.preventDefault(); pickPlayer(g); } } });
  }

  function start(d) {
    if (d && typeof d === 'object') { ['layout', 'player', 'spot', 'lens', 'N', 'lap', 'spots', 'limit'].forEach(k => { if (k in d) state[k] = d[k]; }); if (d.layers) Object.assign(state.layers, d.layers); }
    if (!CAP[state.limit]) state.limit = 'semi';
    if (!M.LAPK[state.lap]) state.lap = 'standard';
    state.N = Math.max(2, Math.min(12, +state.N || 8)); state.spots = Math.max(2, Math.min(6, +state.spots || 3));
    legend(); rebuild(); bind(); renderAll();
  }
  const hot = window.claude && window.claude.hot;
  if (hot && hot.ready) hot.ready(start); else start((hot && hot.data) || {});
})();
