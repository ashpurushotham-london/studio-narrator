/* Track lab v2 UI: renders the three ring boards from layouts.js (window.MRR) and reads their analysis. */
(function () {
  'use strict';
  const M = window.MRR, root = window;
  const IDS = ['W', 'A', 'B'];
  const CAPF = { quarter: 0.25, semi: 0.5, full: 0.75 };
  const NAME = { H: 'Human', C: 'Car', B: 'Bus' };
  const ICON = { H: 'human', C: 'car', B: 'bus' };
  const LETTER = 'ABCDEF';
  const $ = s => document.querySelector(s);
  const f1 = v => (Math.round(v * 10) / 10).toFixed(1);
  const f0 = v => String(Math.round(v));
  const pct = v => Math.round(v * 100) + '%';
  const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');

  const state = { layout: 'W', player: 0, spot: 0, lens: 'all', N: 8, limit: 'semi', entry: 'start', mix: 'mixed', wshort: true, marsh: [], flood: false, boardwalk: true, layers: { spaces: true, half: true, power: true } };
  let LS = {};
  const actFor = L => M.activeGates(state.N, L.variant === 'W' ? L.S : undefined);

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
  const gateOf = L => { const a = actFor(L || LS[state.layout]); return a[Math.min(state.player, a.length - 1)]; };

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
    const mini = !!o.mini, m = gateOf(L), deg = degMap(L);
    const r = Math.max(2.4, Math.min(5.6, L.spacing * 0.27));
    const E = L.edges;
    const groundE = E.filter(e => !e.elev && e.type !== 'ped' && !e.core), pedE = E.filter(e => e.type === 'ped' && !e.elev), elevE = E.filter(e => e.elev);
    const coreE = E.filter(e => e.core);
    const dm = e => `data-m="${dmOf(e, m)}"`;
    let h = `<svg viewBox="0 0 1000 1000" role="img" aria-label="${esc(L.meta.name)} board layout" xmlns="http://www.w3.org/2000/svg">`;
    h += `<defs><filter id="sh${mini ? 'm' + L.variant : ''}" x="-10%" y="-10%" width="120%" height="120%"><feDropShadow dx="0" dy="3" stdDeviation="2.6" flood-color="#10202b" flood-opacity=".38"/></filter></defs>`;
    h += `<rect width="1000" height="1000" fill="#c9d6c3"/>`;
    h += decorSvg(L);
    if (!mini) {
      const bz = L.belt, wetSet = new Set(state.marsh);
      h += '<g class="cells">' + Array.from({ length: bz.n }, (_, c) => {
        const wd = 360 / bz.n, a0 = bz.off + wd * c, a1 = a0 + wd, p0 = P(bz.r0, a0), p1 = P(bz.r1, a0), p2 = P(bz.r1, a1), p3 = P(bz.r0, a1), wet = wetSet.has(c);
        return `<path class="cell${wet ? ' wet' : ''}" data-cell="${c}" d="M${p0.x.toFixed(1)} ${p0.y.toFixed(1)}L${p1.x.toFixed(1)} ${p1.y.toFixed(1)}A${bz.r1} ${bz.r1} 0 0 1 ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}L${p3.x.toFixed(1)} ${p3.y.toFixed(1)}A${bz.r0} ${bz.r0} 0 0 0 ${p0.x.toFixed(1)} ${p0.y.toFixed(1)}Z"><title>Marsh cell ${c + 1}: click to ${wet ? 'drain' : 'flood'}</title></path>`;
      }).join('') + '</g>';
    }
    // ground roads
    h += '<g>' + groundE.map(e => `<path class="cas" ${dm(e)} d="${pd(e.pts)}" stroke-width="${W[e.type] + 3.4}"/>`).join('') + '</g>';
    h += '<g>' + groundE.map(e => `<path class="fil" ${dm(e)} d="${pd(e.pts)}" stroke-width="${W[e.type]}"><title>${TYPE_LABEL[e.type]} · ${e.n} space${e.n > 1 ? 's' : ''}${e.oneway ? ' · one way' : ''}</title></path>`).join('') + '</g>';
    if (!mini) h += '<g>' + groundE.filter(e => e.type === 'twolane').map(e => `<path class="mark" ${dm(e)} d="${pd(e.pts)}" stroke="#d9a400" stroke-width="1.4" stroke-dasharray="6 5"/>`).join('') + '</g>';
    // footpaths, spokes, other players' core roads
    const bwE = E.filter(e => e.boardwalk), pedLike = pedE.filter(e => !e.boardwalk && !(e.spoke && e.owner === m)).concat(coreE.filter(e => e.owner !== m));
    const ownRoad = coreE.filter(e => e.owner === m).concat(E.filter(e => e.spoke && e.owner === m));
    h += '<g>' + pedLike.map(e => `<path class="pedu${e.owner != null && e.owner !== m ? ' dim' : ''}" ${dm(e)} d="${pd(e.pts)}" stroke-width="9"/>`).join('') + '</g>';
    h += '<g>' + pedLike.map(e => `<path class="ped${e.owner != null && e.owner !== m ? ' dim' : ''}" ${dm(e)} d="${pd(e.pts)}" stroke-width="3.6" stroke-dasharray="0.1 6.2"><title>${e.core ? 'Core road (this owner, after the lap)' : e.spoke ? 'Spoke: footpath until its owner has finished the lap' : TYPE_LABEL.ped} · ${e.n} space${e.n > 1 ? 's' : ''}</title></path>`).join('') + '</g>';
    h += '<g>' + bwE.map(e => `<path class="bwu" ${dm(e)} d="${pd(e.pts)}" stroke-width="9"/>`).join('') + bwE.map(e => `<path class="bw" ${dm(e)} d="${pd(e.pts)}" stroke-width="5"><title>Boardwalk: dry above the marsh · ${e.n} spaces · walkers only</title></path>`).join('') + '</g>';
    // the selected player's core road: wide once the lap is done
    h += '<g>' + ownRoad.map(e => `<path class="cas gold" ${dm(e)} d="${pd(e.pts)}" stroke-width="${W.main + 5}"/><path class="fil" ${dm(e)} d="${pd(e.pts)}" stroke-width="${W.main}"><title>Wide road to the Core, opens after your lap · ${e.n} spaces</title></path>`).join('') + '</g>';
    if (state.flood && L.variant === 'W') h += coreE.filter(e => e.owner === m).map(e => `<path d="${pd(e.pts)}" fill="none" stroke="#2f86c8" stroke-width="20" stroke-linecap="round" opacity=".6"><title>Flood attack: the last road to the Core is flooded</title></path>`).join('');
    // elevated: bridges, causeways, expressways
    h += `<g filter="url(#sh${mini ? 'm' + L.variant : ''})">` + elevE.map(e => {
      if (e.type === 'ped') return `<path class="pedu" ${dm(e)} d="${pd(e.pts)}" stroke-width="9"/><path class="ped" ${dm(e)} d="${pd(e.pts)}" stroke-width="3.6" stroke-dasharray="0.1 6.2"><title>Footbridge · ${e.n} spaces · walkers only</title></path>`;
      const x = e.type === 'express', w = e.causeway ? 4.2 : W[e.type];
      return `<path class="cas ${x ? 'x' : 'br'}" ${dm(e)} d="${pd(e.pts)}" stroke-width="${w + 3.6}"/><path class="fil ${x ? 'x' : ''}" ${dm(e)} d="${pd(e.pts)}" stroke-width="${w}"><title>Causeway${e.oneway ? ' · one way' : ''} · ${e.n} spaces</title></path>`;
    }).join('') + '</g>';
    if (mini) {
      h += actFor(L).map(g => `<circle cx="${L.nodes['G' + g].x}" cy="${L.nodes['G' + g].y}" r="26" fill="#14212b" stroke="#fff" stroke-width="5"/>`).join('');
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
      if ((e.core || e.spoke) && e.owner !== m && e.core) return;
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
    // access key portals
    const cands = M.candidates(L, m, L.opts.spots);
    Object.values(L.nodes).filter(n => n.kind === 'tip').forEach(n => {
      const ci = cands.indexOf(n.id), on = state.spot > 0 && ci === state.spot - 1;
      if (ci >= 0) h += `<g class="tipg" data-m="HCB"><circle class="tip cand" cx="${n.x.toFixed(1)}" cy="${n.y.toFixed(1)}" r="${on ? 17 : 14}"${on ? ' stroke="#e3a800" stroke-width="3.4"' : ''}/><text class="cand-l" x="${n.x.toFixed(1)}" y="${(n.y + 1).toFixed(1)}">${LETTER[ci]}</text><title>Access key portal ${ci + 1} (${LETTER[ci]}) for player ${state.player + 1}</title></g>`;
      else h += `<g class="tipg" data-m="HCB"><circle class="tip hid" cx="${n.x.toFixed(1)}" cy="${n.y.toFixed(1)}" r="11"/><text class="q-l" x="${n.x.toFixed(1)}" y="${(n.y + 1).toFixed(1)}">?</text><title>Access key portal, not on this player's list</title></g>`;
    });
    // core
    h += `<g class="core"><circle class="c2" cx="500" cy="500" r="${(L.coreR * 1.35).toFixed(1)}"/><circle class="c1" cx="500" cy="500" r="${L.coreR.toFixed(1)}"/><text x="500" y="501" style="font-size:${Math.max(9, Math.min(13, L.coreR * 0.24))}px">CORE</text></g>`;
    // gates
    L.gates.forEach((id, gi) => {
      const n = L.nodes[id], pi = actFor(L).indexOf(gi);
      if (pi < 0) { h += `<g class="gate ghost" data-m="HCB"><circle cx="${n.x.toFixed(1)}" cy="${n.y.toFixed(1)}" r="9"/><title>Empty start gate</title></g>`; return; }
      h += `<g class="gate${pi === state.player ? ' sel' : ''}" data-player="${pi}" data-m="HCB" tabindex="0" role="button" aria-label="Player ${pi + 1}"><circle class="ring" cx="${n.x.toFixed(1)}" cy="${n.y.toFixed(1)}" r="21"/><circle cx="${n.x.toFixed(1)}" cy="${n.y.toFixed(1)}" r="14.5"/><text x="${n.x.toFixed(1)}" y="${(n.y + 1).toFixed(1)}">${pi + 1}</text></g>`;
    });
    return h + '</svg>';
  }

  function routeSet(L, m) {
    const out = {}, spot = Math.min(state.spot, L.opts.spots);
    M.MODES.forEach(x => { out[x] = M.route(L, x, m, spot, state.marsh, state.flood ? [m] : []); });
    return out;
  }

  function routeSvg(L, m) {
    const R = routeSet(L, m), color = { H: '#d98200', C: '#c8372d', B: '#2a5fc4' };
    const modes = state.lens === 'all' ? ['B', 'C', 'H'] : [state.lens];
    const off = { B: 0, C: state.lens === 'all' ? -3.4 : 0, H: state.lens === 'all' ? 3.4 : 0 };
    let h = '<g class="routes">';
    if (state.marsh.length && (state.lens === 'all' || state.lens === 'H')) {
      const dry = M.route(L, 'H', m, Math.min(state.spot, L.opts.spots), []);
      if (dry) h += `<path class="route ghost" d="${pd(M.stepPts(dry.steps))}" stroke-width="3.2"/>`;
    }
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
      [road(7), 'Portal spur', 'H C B'],
      [sw('<path d="M3 8H41" stroke="#e5f2dd" stroke-width="9" stroke-linecap="round"/><path d="M3 8H41" stroke="#2f8650" stroke-width="3.6" stroke-linecap="round" stroke-dasharray="0.1 6.2"/>'), 'Walker footpath: connector, inner ring, arm', 'H'],
      [sw('<path d="M3 8H41" stroke="#efe3c6" stroke-width="9" stroke-linecap="round"/><path d="M3 8H41" stroke="#8a6537" stroke-width="5" stroke-dasharray="4 2.2"/>'), 'Boardwalk, dry over marsh', 'H'],
      [sw('<rect x="6" y="1" width="32" height="14" rx="4" fill="#7fa58a" stroke="#3f6a4e" stroke-width="1.6"/>'), 'Marsh (flooded cell)', ''],
      [sw('<path d="M3 8H41" stroke="#d9a400" stroke-width="12" stroke-linecap="round"/><path d="M3 8H41" stroke="#fff" stroke-width="8" stroke-linecap="round"/>'), 'Your spoke after the lap', 'H C B'],
      [sw('<path d="M12 1l2.6 5.2 5.7.8-4.1 4 1 5.6L12 14l-5.2 2.6 1-5.6-4.1-4 5.7-.8z" transform="translate(10 -1) scale(.9)" fill="#e3a800" stroke="#7a5b00"/>'), 'Power card', ''],
      [sw('<path d="M22 1.5L29 14H15Z" fill="#c8372d" stroke="#fff" stroke-width="1.4" stroke-linejoin="round"/>'), 'Hazard', ''],
      [sw('<circle cx="22" cy="8" r="6.4" fill="#2f9e5a" stroke="#fff" stroke-width="1.4"/><path d="M20 4.8L24.4 8L20 11.2" fill="none" stroke="#fff" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/>'), 'Boost', ''],
      [sw('<circle cx="22" cy="8" r="7" fill="#7b3fbf" stroke="#fff" stroke-width="1.6"/><text x="22" y="11.6" text-anchor="middle" font-size="10" font-weight="700" fill="#fff" font-family="sans-serif">A</text>'), 'Access key portal', '']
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
      <div class="facet"><h3>Access key</h3><p>${mt.treasure}</p></div>
      <div class="two"><div><div class="facet" style="margin:0"><h3>Strengths</h3></div><ul>${mt.strengths.map(s => `<li>${s}</li>`).join('')}</ul></div><div><div class="facet" style="margin:0"><h3>Watch for</h3></div><ul>${mt.risks.map(s => `<li>${s}</li>`).join('')}</ul></div></div>`;
  }

  function crossingCell(L, m, spot) {
    const r = M.route(L, 'H', m, spot, []);
    if (r) for (const st of r.steps) {
      if (st.e.wetCell != null) return st.e.wetCell;
      if (st.e.mud) { const c = st.e.mud.find(x => x >= 0); if (c != null) return c; }
    }
    return L.variant === 'W' ? mod(m + L.S / 2, L.S) : 0;
  }
  const mod = (c, n) => ((c % n) + n) % n;

  function plannerHtml(L) {
    const m = gateOf(L), A = L.analysis, R = routeSet(L, m), spot = Math.min(state.spot, L.opts.spots);
    const wet = state.marsh.length > 0;
    const rows = M.MODES.map(x => {
      const r = R[x];
      if (!r) return `<tr><th class="tr-${x}"><svg class="ic"><use href="#i-${ICON[x]}"/></svg>${NAME[x]}</th><td colspan="3">No route</td></tr>`;
      const extra = r.n - A.direct[x];
      return `<tr><th class="tr-${x}"><svg class="ic"><use href="#i-${ICON[x]}"/></svg>${NAME[x]}</th><td class="num">${r.n}</td><td class="num">${f1(r.n / M.AVG_MOVE[x])}</td><td class="num">${extra ? `<span class="delta">+${extra}</span>` : ''}</td></tr>`;
    }).join('');
    const players = actFor(L).map((g, i) => `<button type="button" class="pick" data-player="${i}" aria-pressed="${state.player === i}">${i + 1}</button>`).join('');
    const spotBtns = ['<button type="button" class="pick site" data-spot="0" aria-pressed="' + (spot === 0) + '">None</button>'].concat(Array.from({ length: L.opts.spots }, (_, j) => `<button type="button" class="pick site" data-spot="${j + 1}" aria-pressed="${spot === j + 1}">${j + 1} · ${LETTER[j]}</button>`)).join('');
    $('#planner').className = 'card planner';
    $('#planner').innerHTML = `<h2 style="font-size:20px;margin-bottom:12px">Route planner</h2>
      <h3>Player</h3><div class="row">${players}</div>
      <h3>Access key is at spot</h3><div class="row">${spotBtns}</div>
      <table class="res"><thead><tr><th>Transport</th><th>Spaces</th><th>Turns</th><th>Extra</th></tr></thead><tbody>${rows}</tbody></table>
      <p class="note">Gate to Core, including one full lap and ${spot ? 'visits to portals ' + Array.from({ length: spot }, (_, j) => LETTER[j]).join(', ') + ' in order' : 'no access key search'}. Each portal visit costs ${M.PORTAL_RT.H} spaces for a walker, ${M.PORTAL_RT.C} for a car, ${M.PORTAL_RT.B} for a bus. Cars and buses cannot use shortcuts, so their run is the plain lap (${A.plain.C}). The walker saves ${A.saving.H}${wet ? ', before marsh' : ''}. "Extra" is search${wet ? ' and marsh' : ''} on top of the dry direct run.</p>
      <p class="note">${state.lens === 'all' ? 'Lines: car solid, bus dashed, human dotted' + (wet ? ', grey dots: the walker\'s dry route' : '') + '.' : `Numbered discs mark where an average ${NAME[state.lens].toLowerCase()} turn ends (${f1(M.AVG_MOVE[state.lens])} spaces).`}</p>`;
  }

  function marshHtml(L) {
    const m = gateOf(L), spot = Math.min(state.spot, L.opts.spots), isA = L.variant === 'A', isW = L.variant === 'W';
    const dry = M.route(L, 'H', m, spot, [], []), now = M.route(L, 'H', m, spot, state.marsh, state.flood ? [m] : []), d = now.n - dry.n;
    const withL = isA ? (state.boardwalk ? LS.A : LS.Aalt) : L, withoutL = isA ? (state.boardwalk ? LS.Aalt : LS.A) : null;
    const cell = (x, key, size) => `${f1(x.analysis[key][size].mean)} avg · ${x.analysis[key][size].max} worst`;
    const hasMid = !!L.analysis.marshMid;
    const rows = [[isW ? 'Walker on the spoke route, 1 cell' : 'At the crossing, 1 cell', 'marsh', 1], [isW ? 'Walker on the spoke route, 3 cells' : 'At the crossing, 3 cells', 'marsh', 3]].concat(hasMid ? [[isW ? 'Walker on the footpath ring, 1 cell' : 'Halfway across, 1 cell', 'marshMid', 1], [isW ? 'Walker on the footpath ring, 3 cells' : 'Halfway across, 3 cells', 'marshMid', 3]] : []);
    const tr = rows.map(([t, k, s]) => `<tr><th>${t}</th><td class="num">${cell(withL, k, s)}</td>${isA ? `<td class="num">${cell(withoutL, k, s)}</td>` : ''}</tr>`).join('');
    const f = state.flood && isW;
    $('#marsh').className = 'card planner';
    $('#marsh').innerHTML = `<h2 style="font-size:20px;margin-bottom:4px">Marsh${isW ? ' and flood' : 'land'}</h2>
      <p class="note" style="margin-top:0">${isW ? 'A Marsh Attack is played on a player standing in the farmland, and only that sector turns to marsh. A car or bus must skip a chance. A walker may skip a chance or roll and use the footpath (4 spaces between spokes). A Flood Attack does the same between the inner ring and the Core. Here a flooded sector costs a walker +4 spaces, about one skipped chance.' : 'Dry by default. A power card floods a 30° cell of the belt: each marsh space costs four moves. Walkers must cross the belt to use a shortcut, so they reroute. Cars and buses never enter it.'}</p>
      <div class="btnrow"><button type="button" class="btn" data-act="flood1">Marsh the walker's route</button><button type="button" class="btn" data-act="flood3">Marsh 3 cells</button><button type="button" class="btn" data-act="clear">Clear</button>${isW ? `<button type="button" class="btn${f ? ' on' : ''}" data-act="floodatk">Flood attack on my approach</button>` : ''}</div>
      ${isA ? `<div class="btnrow" role="group" aria-label="Boardwalk"><button type="button" class="btn${state.boardwalk ? ' on' : ''}" data-act="bwon">Boardwalk on</button><button type="button" class="btn${!state.boardwalk ? ' on' : ''}" data-act="bwoff">Boardwalk off</button></div>` : ''}
      <div class="mgrid"><div class="stat"><b>${now.n}</b>walker spaces now${state.marsh.length || f ? ` (${d ? '+' + d : 'no change'} vs dry)` : ''}</div><div class="stat"><b>${state.marsh.length}</b>cells marsh${state.marsh.length ? ': ' + state.marsh.slice().sort((a, b) => a - b).map(c => c + 1).join(', ') : '. Click the farmland to flood.'}</div></div>
      <h3 style="font:600 13px var(--body);margin:8px 0 4px">Extra spaces when a card lands</h3>
      <table class="res"><thead><tr><th></th><th>${isA ? 'With boardwalk' : 'This board'}</th>${isA ? '<th>Without</th>' : ''}</tr></thead><tbody>${tr}</tbody></table>
      ${isW ? `<p class="note">Flood attack on the final approach: +${L.analysis.flood.H} spaces for anyone, about one skipped chance. A walker needs ${f1(L.analysis.flood.H / M.AVG_MOVE.H)} of their turns to absorb it, a car ${f1(L.analysis.flood.C / M.AVG_MOVE.C)}.</p>` : ''}
      <p class="note">${isA ? 'Boardwalk is a dry raised footpath ring through the middle of the belt. It matters most when the walker is already inside the belt and the cell floods: they step sideways instead of wading.' : isW ? 'The walker mostly rides the spokes and inner ring. The attack is played on someone already in the farmland, so the cost lands on whoever is in that sector.' : 'The pinwheel has no boardwalk, so a flooded arm can only be waded or avoided.'}</p>`;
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
      <p class="sub">Measured on the graph: a ${cn.lap}-space outer lap, ${state.N} player${state.N === 1 ? '' : 's'}, ${n} access key portals, ${state.limit === 'full' ? 'shortcuts skipping at most three quarters' : state.limit === 'semi' ? 'shortcuts skipping at most a semicircle' : 'shortcuts skipping at most a quarter'}. Dry board.</p>
      <div class="tiles">
        <div class="tile"><div class="lab">Outer lap, same for all</div><div class="big">${cn.lap} <small>spaces</small></div><p>Start fairness: ${A.spread === 0 ? 'every checked gate has an identical route' : 'gates differ by up to ' + A.spread + ' spaces'}. About ${f1(per)} lap spaces per player at ${state.N}.</p></div>
        <div class="tile"><div class="lab">Walker shortcut saving</div><div class="big">${A.saving.H} <small>spaces · ${pct(A.saving.H / A.plain.H)}</small></div><p>Walker run ${A.direct.H} against ${A.plain.H} on the plain lap. Cars and buses cannot use shortcuts.</p></div>
        <div class="tile"><div class="lab">Walker path vs car path</div><div class="big">${pct(A.ratio)}</div><div class="meter" aria-hidden="true"><i style="width:${Math.min(100, A.ratio * 50)}%"></i><b style="left:${par * 50}%"></b></div><p>Marker is parity at ${pct(par)}: the walker would need a path that short to match the car on turns.</p></div>
        <div class="tile"><div class="lab">Access key search, walker</div><div class="big">+${f1(A.extra.H)} <small>spaces</small></div><p>About +${f1(A.extra.H / M.AVG_MOVE.H)} turns on average. First spot +${A.spot.H[0] - A.direct.H}, last spot +${A.spot.H[n - 1] - A.direct.H}.</p></div>
      </div>
      <div class="pair">
        <div class="panel"><h3>Estimated turns to finish</h3><div class="bars">${M.MODES.map(bar).join('')}</div><div class="legend-key"><span><i style="background:var(--ink)"></i>direct to the Core</span><span><i style="background:var(--ink);opacity:.35"></i>including the average access key search</span></div></div>
        <div class="panel"><h3>Spaces if the access key is at spot…</h3><table class="matrix"><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table><p class="note">The first spot is the quickest finish, the last the slowest. Direct is a run with no search.</p></div>
      </div>`;
  }

  function compareHtml() {
    const A = id => LS[id].analysis;
    const mm = (id, k, s) => A(id)[k] && isFinite(A(id)[k][s].mean) ? `${f1(A(id)[k][s].mean)} avg · ${A(id)[k][s].max} worst` : 'not applicable';
    const rows = [
      ['grp', 'The lap rule'],
      ['Outer lap', id => A(id).counts.lap + ' spaces', 'Identical for every player on a board. 48 for up to eight players, 72 for nine to twelve.'],
      ['Start fairness', id => A(id).spread === 0 ? 'identical' : A(id).spread + ' spaces apart', 'Gap between gate 1 and gate 2 walker routes. Zero means every player starts equal.'],
      ['Lap spaces per player', id => `${f1(A(id).counts.lap / state.N)} at ${state.N} players`, 'Ring room each player gets.'],
      ['grp', 'Walker shortcuts (from the start, at least a semicircle of outer ring)'],
      ['Best run, H / C / B', id => [A(id).direct.H, A(id).direct.C, A(id).direct.B].join(' / '), 'Gate to Core with no access key search, in spaces. Only the walker gets a shortcut.'],
      ['Walker saving', id => `${A(id).saving.H} spaces · ${pct(A(id).saving.H / A(id).plain.H)}`, 'Against the same walker on the plain lap.'],
      ['Walker path vs car', id => pct(A(id).ratio), `Walkers break even on turns at ${pct(M.AVG_MOVE.H / M.AVG_MOVE.C)} because they roll one die against the car's two.`],
      ['Turns, direct (H / C / B)', id => [A(id).turns.H, A(id).turns.C, A(id).turns.B].map(f1).join(' / '), 'Average path divided by average roll (3.5 / 7 / 4.5).'],
      ['grp', 'Attacks'],
      ['Marsh on the walker\'s route, 1 cell', id => mm(id, 'marsh', 1), 'Extra walker spaces when one cell floods.'],
      ['Marsh, 3 cells', id => mm(id, 'marsh', 3), 'Same with three neighbouring cells.'],
      ['Marsh while walker is on it, 1 cell', id => mm(id, 'marshMid', 1), 'Walker already on the footpath ring or inside the belt.'],
      ['Flood attack, final approach', id => A(id).flood ? '+' + A(id).flood.H + ' spaces' : 'not applicable', 'About one skipped chance on the last road to the Core.'],
      ['grp', 'Access key'],
      ['Search cost, walker', id => `+${f1(A(id).extra.H)} sp / +${f1(A(id).extra.H / M.AVG_MOVE.H)} turns`, 'Expected extra travel before the Core, spots searched in order.'],
      ['Turns with search (H / C / B)', id => [A(id).turnsSearch.H, A(id).turnsSearch.C, A(id).turnsSearch.B].map(f1).join(' / '), 'The length of a game from first roll to finish.'],
      ['grp', 'Board'],
      ['Junctions', id => String(A(id).counts.junctions), 'More junctions mean more route choices and more reading.'],
      ['Walker-only footpaths', id => String(A(id).counts.ped), 'Edges only a walker may use.'],
      ['Card · hazard · boost', id => `${A(id).counts.card} · ${A(id).counts.hazard} · ${A(id).counts.boost}`, 'Power spaces on the whole board, including the walker footpaths.']
    ];
    $('#compare').innerHTML = `<h2>Side by side</h2><p class="sub">${state.N} players: a ${LS.W.analysis.counts.lap}-space lap and ${LS.W.opts.spots} access key portals after halfway, on each board. A and B are the earlier sketches, 12 slots.</p>
      <div class="cmp"><table><thead><tr><th></th>${IDS.map(id => `<th>${LS[id].meta.key === 'W' ? 'Your wheel' : LS[id].meta.key + '. ' + LS[id].meta.name}</th>`).join('')}<th>What it tells you</th></tr></thead><tbody>${rows.map(r => r[0] === 'grp' ? `<tr class="grp"><th colspan="5">${r[1]}</th></tr>` : `<tr><th>${r[0]}</th>${IDS.map(id => `<td${id === state.layout ? ' class="hl"' : ''}>${r[1](id)}</td>`).join('')}<td class="why">${r[2]}</td></tr>`).join('')}</tbody></table></div>`;
  }

  function nextHtml() {
    const W = LS.W.analysis, par = M.AVG_MOVE.H / M.AVG_MOVE.C, AM = M.AVG_MOVE, T = M.PORTAL_RT;
    $('#next').className = 'block next';
    $('#next').innerHTML = `<h2>What this suggests</h2><p class="sub">Findings from your rules, and the decisions they leave open.</p>
      <ol>
        <li><b>The speed gap is by design, so the tools matter</b>A walker needs about ${f1(W.turns.H)} turns against ${f1(W.turns.C)} for a car and ${f1(W.turns.B)} for a bus, before any search. Walker path is ${pct(W.ratio)} of the car's. Turbo 10 is worth ${f1(10 / AM.H)} walker turns, and a transport swap changes the dice. Ring traffic (below) narrows it a little: at 8 players it adds about 2 turns to a walker's lap, so the shortcut's value is mostly avoiding hits after halfway, not saving distance.</li>
        <li><b>The bus is the slow, sturdy one</b>It takes the higher die, about ${f1(AM.B)} a turn. Its portal visit costs ${T.B} spaces against ${T.C} for a car and ${T.H} for a walker, so it pays the most for the access key. Precision needs a swap to walker.</li>
        <li><b>Shortcuts save ${W.saving.H} spaces</b>${state.entry === 'start' ? `The lap is complete after a semicircle of outer ring, but the walker must be back at their own start to enter the spoke. Going in by a spoke, along the inner ring or footpath ring and out by another costs 4 + 12 + 4 = 20 spaces against 24 on the outer ring for a semicircle, and 14 against 12 for a quarter, so a quarter skip never pays. The walker saves ${W.saving.H} spaces (${f1(W.saving.H / AM.H)} turns).` : `The lap is complete after a semicircle of outer ring, so a walker can drive the first part, drop in by a spoke, ride the inner ring and enter the Core by their own spoke without coming back out. That saves ${W.saving.H} spaces (${f1(W.saving.H / AM.H)} walker turns), and even a quarter skip saves 6.`} The footpath ring never counts as outer ring.</li>
        <li><b>The access key costs a walker ${f1(W.extra.H / AM.H)} turns on average</b>Searching four portals in order adds +${f1(W.extra.H)} spaces for a walker, +${f1(W.extra.C)} for a car and +${f1(W.extra.B)} for a bus (${f1(W.extra.B / AM.B)} bus turns).</li>
        <li><b>Marsh and flood are a one-turn tax, not a wall</b>They hit one player in one sector and cost about a skipped chance (${f1(AM.H)} walker spaces, ${f1(AM.C)} car, ${f1(AM.B)} bus). The walker's footpath option is the only real choice. Say what the footpath costs and I can model it.</li>
      </ol>`;
  }

  function cardsHtml() {
    const A = M.AVG_MOVE, T = M.PORTAL_RT, t10 = x => f1(10 / A[x]);
    const rows = [
      ['Turbo 10', 'Add 10 to the roll you just made, then move. Portal visits and marsh still apply on the way.', `Worth ${t10('H')} walker turns, ${t10('B')} bus turns or ${t10('C')} car turns. Biggest swing for a walker. A mover is never hit while moving forward.`],
      ['Reverse 10', 'Move your roll as normal. A chosen opponent goes back the 10 spaces they most recently travelled, along their own path.', `Costs the victim the same ${t10('H')} / ${t10('B')} / ${t10('C')} turns. The escape from a bus about to hit you.`],
      ['Shield 2', 'For the next 2 chances of the other players, you cannot be hit by a car or bus. Works for any transport. It does not stop power cards.', 'Defensive: it protects the lead, it does not move you.'],
      ['Invincible', 'For the next 2 chances of the other players, you are safe from hits and power cards.', 'The strong version of Shield.'],
      ['Rain Pain', 'For one turn, the victim moves half of what they roll, rounded up.', `Costs about half a turn: ${f1(A.H / 2)} walker, ${f1(A.B / 2)} bus or ${f1(A.C / 2)} car spaces.`],
      ['Position Swap', 'Swap places with an opponent. Outer ring only: if the target is not on the outer ring, the card has no effect and is lost.', 'Hurts most just before an access key portal. A walker on a spoke, the inner ring or the footpath ring is immune.'],
      ['Traffic Miss 1 / 2', 'Victim skips one or two chances.', `A skipped chance costs ${f1(A.H)} spaces (walker), ${f1(A.B)} (bus), ${f1(A.C)} (car) on average.`],
      ['Marsh Attack', 'Played on a player standing in the farmland. Only that sector turns to marsh. A car or bus must skip a chance. A walker may skip a chance, or roll and move along the footpath and join the inner or outer ring by another spoke.', 'About one skipped chance. Spokes in other sectors are not affected.'],
      ['Flood Attack', 'Same, for a player between the inner ring and the Core. Only that sector floods.', 'Same cost: one skipped chance, or the footpath for a walker.']
    ].map(r => `<tr><th>${r[0]}</th><td>${r[1]}</td><td class="why">${r[2]}</td></tr>`).join('');
    $('#cards').innerHTML = `<h2>Power cards and turn order</h2>
      <p class="sub">Roll first and look at the number. Then decide whether to play a card and on whom. Only then move. Once you have moved, you cannot play a card that turn.</p>
      <div class="cmp"><table><thead><tr><th>Card</th><th>Rule</th><th>What it is worth</th></tr></thead><tbody>${rows}</tbody></table></div>
      <p class="note" style="margin-top:12px"><b>Access key portal:</b> going from the ring to a portal and back uses ${T.H} spaces for a walker, ${T.C} for a car and ${T.B} for a bus. A car on the ring in front of a portal that rolls 6 spends 3 on the visit and moves the other 3. Bus precision comes from swapping to walker.</p>`;
  }

  function trafficHtml() {
    const T = root.MRRT, S = state.N <= 8 ? 8 : 12, games = 300, sv = LS.W.analysis.saving.H;
    const mixes = [['mixed', 'Mixed field'], ['C', 'All cars'], ['B', 'All buses'], ['H', 'All walkers']];
    const o = T.sim(state.N, S, state.mix, state.wshort, games, sv);
    const row = x => o[x] ? `<tr><th class="tr-${x}">${NAME[x]}</th><td class="num">${f1(o[x].base)}</td><td class="num">${f1(o[x].turns)}</td><td class="num">${o[x].turns - o[x].base >= 0.05 ? '<span class="delta">+' + f1(o[x].turns - o[x].base) + '</span>' : '0'}</td><td class="num">${f1(o[x].skips)}</td></tr>` : '';
    const Ns = [2, 4, 6, 8, 10, 12];
    const sweep = Ns.map(n => { const r = T.sim(n, n <= 8 ? 8 : 12, state.mix, state.wshort, games, sv); const c = x => r[x] ? `<td class="num">+${f1(r[x].turns - r[x].base)}</td>` : '<td class="num">·</td>'; return `<tr${n === state.N ? ' class="hl"' : ''}><th>${n} players <small>${n <= 8 ? 48 : 72} spaces</small></th>${c('H')}${c('C')}${c('B')}</tr>`; }).join('');
    $('#traffic').innerHTML = `<h2>Ring traffic</h2>
      <p class="sub">The outer ring holds one car or bus per space, plus any walkers. Moving into a car takes 2 hits to dislodge it, a bus takes 3, and each hit uses one step of the roll. Moving into a walker costs no step but the walker skips a chance. A hit piece is shifted just outside the ring to be repaired, loses one chance, then returns to the space it was hit in, sharing it if another vehicle has moved in. Walkers are never hit by anything they walk past, and cars and buses cannot hit a walker on a portal spur. Simulated here with ${games} lap races per case, random dice, no cards.</p>
      <div class="btnrow" role="group" aria-label="Who is on the ring">${mixes.map(m => `<button type="button" class="btn${state.mix === m[0] ? ' on' : ''}" data-tmix="${m[0]}">${m[1]}</button>`).join('')}<button type="button" class="btn${state.wshort ? ' on' : ''}" data-tshort="1">Walkers take the shortcut</button></div>
      <div class="pair">
        <div class="panel"><h3>${state.N} players, one lap of ${S * 6} spaces</h3><table class="res"><thead><tr><th>Transport</th><th>Empty ring</th><th>With traffic</th><th>Extra</th><th>Skips</th></tr></thead><tbody>${['H', 'C', 'B'].map(row).join('')}</tbody></table><p class="note">Turns to complete the lap. Skips are chances lost to hits, per player per lap.</p></div>
        <div class="panel"><h3>Extra turns by player count</h3><table class="res"><thead><tr><th></th><th>Walker</th><th>Car</th><th>Bus</th></tr></thead><tbody>${sweep}</tbody></table><p class="note">Ring space stays at 6 per player, yet delays grow with the player count because there are more encounters. Walkers lose the most because every car or bus that passes through them costs them a chance.</p></div>
      </div>`;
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
    document.querySelectorAll('#entrySeg button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.v === state.entry)));
    document.querySelectorAll('#limitSeg button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.v === state.limit)));
    document.querySelectorAll('#layerChips button').forEach(b => b.setAttribute('aria-pressed', String(!!state.layers[b.dataset.l])));
    $('#players').value = state.N; $('#playersOut').textContent = state.N;
  }
  function renderAll() {
    const L = LS[state.layout];
    renderBoardOnly(); conceptHtml(L); plannerHtml(L); marshHtml(L); numbersHtml(L); compareHtml(); cardsHtml(); trafficHtml(); nextHtml(); syncControls();
    save();
  }
  function rebuild() {
    state.player = Math.min(state.player, state.N - 1);
    const small = state.N <= 8, S = small ? 8 : 12, k = small ? 2 : 3, spots = S / 2, capFrac = CAPF[state.limit], rejoin = state.entry === 'start';
    state.spot = Math.min(state.spot, spots);
    const bo = { k, spots, capFrac, rejoin };
    LS.W = M.build('W', { S, spots, capFrac, rejoin });
    LS.A = M.build('A', Object.assign({ boardwalk: state.boardwalk }, bo)); LS.Aalt = M.build('A', Object.assign({ boardwalk: !state.boardwalk }, bo)); LS.B = M.build('B', bo);
    optionsHtml();
  }
  function save() { try { window.claude && window.claude.hot && window.claude.hot.snapshot(() => JSON.parse(JSON.stringify(state))); } catch (e) { /* ignore */ } }
  function pickPlayer(el) { const g = el && el.closest('[data-player]'); if (g) { state.player = +g.dataset.player; renderAll(); } }

  function bind() {
    $('#options').addEventListener('click', e => { const b = e.target.closest('.opt'); if (b) { state.layout = b.dataset.id; renderAll(); } });
    $('#lensSeg').addEventListener('click', e => { const b = e.target.closest('button'); if (b) { state.lens = b.dataset.v; renderAll(); } });
    $('#entrySeg').addEventListener('click', e => { const b = e.target.closest('button'); if (b) { state.entry = b.dataset.v; rebuild(); renderAll(); } });
    $('#limitSeg').addEventListener('click', e => { const b = e.target.closest('button'); if (b) { state.limit = b.dataset.v; rebuild(); renderAll(); } });
    $('#layerChips').addEventListener('click', e => { const b = e.target.closest('button'); if (b) { state.layers[b.dataset.l] = !state.layers[b.dataset.l]; renderAll(); } });
    let raf = 0;
    const slider = (id, key) => $(id).addEventListener('input', e => { state[key] = +e.target.value; cancelAnimationFrame(raf); raf = requestAnimationFrame(() => { rebuild(); renderAll(); }); });
    slider('#players', 'N');
    $('#planner').addEventListener('click', e => {
      const p = e.target.closest('[data-player]'), s = e.target.closest('[data-spot]');
      if (p) state.player = +p.dataset.player; if (s) state.spot = +s.dataset.spot;
      if (p || s) renderAll();
    });
    $('#board').addEventListener('click', e => {
      const c = e.target.closest && e.target.closest('[data-cell]');
      if (c) { const k = +c.dataset.cell, i = state.marsh.indexOf(k); if (i >= 0) state.marsh.splice(i, 1); else state.marsh.push(k); renderAll(); return; }
      pickPlayer(e.target);
    });
    $('#marsh').addEventListener('click', e => {
      const b = e.target.closest('[data-act]'); if (!b) return;
      const L = LS[state.layout], c = crossingCell(L, gateOf(L), Math.min(state.spot, L.opts.spots)), act = b.dataset.act, n = L.belt.n;
      if (act === 'flood1') state.marsh = [c];
      else if (act === 'flood3') state.marsh = [mod(c - 1, n), c, mod(c + 1, n)];
      else if (act === 'clear') { state.marsh = []; state.flood = false; }
      else if (act === 'floodatk') state.flood = !state.flood;
      else { state.boardwalk = act === 'bwon'; rebuild(); }
      renderAll();
    });
    $('#traffic').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.tmix) state.mix = b.dataset.tmix; else if (b.dataset.tshort) state.wshort = !state.wshort; renderAll(); });
    $('#board').addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { const g = e.target.closest && e.target.closest('[data-player]'); if (g) { e.preventDefault(); pickPlayer(g); } } });
  }

  function start(d) {
    if (d && typeof d === 'object') { ['layout', 'player', 'spot', 'lens', 'N', 'limit', 'entry', 'mix', 'wshort', 'marsh', 'flood', 'boardwalk'].forEach(k => { if (k in d) state[k] = d[k]; }); if (d.layers) Object.assign(state.layers, d.layers); }
    if (!CAPF[state.limit]) state.limit = 'semi';
    if (!IDS.includes(state.layout)) state.layout = 'W';
    if (!Array.isArray(state.marsh)) state.marsh = [];
    state.N = Math.max(2, Math.min(12, +state.N || 8));
    legend(); rebuild(); bind(); renderAll();
  }
  const hot = window.claude && window.claude.hot;
  if (hot && hot.ready) hot.ready(start); else start((hot && hot.data) || {});
})();
