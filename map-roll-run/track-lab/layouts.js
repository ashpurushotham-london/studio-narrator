/*
 * Map, Roll & Run: track lab v2 (lap rules)
 *
 * Rules modelled here:
 *  - Every player runs ONE full revolution of the outer ring (clockwise, one way) and must finish it
 *    back on their own start node. The ring is the same length for everyone.
 *  - Treasure spots appear only after the player passes the halfway line (180 degrees round from their start).
 *    One of the player's candidate spots holds the treasure. Searching in order, finding it early is cheaper.
 *  - Only after the lap is complete does the player's own spoke open to every transport and lead to the Core.
 *    Before that the spoke is a footpath (humans only), and other players' spokes always are.
 *  - Shortcuts: inner-ring semicircle via connectors (A), spiral arms (B), lake causeways and footbridges (C).
 *
 * State for route search: (node, halfPassed, lapDone, innerRingUsed, spotsFoundInOrder).
 */
(function (root) {
  'use strict';

  const CX = 500, CY = 500;
  const CH = 7, FB = 10;
  const MODES = ['H', 'C', 'B'];
  const ALLOW = { main: 'HCB', twolane: 'HCB', narrow: 'HCB', express: 'CB', ped: 'H' };
  // Average movement per turn: human 2d6 summed, car 3d6 summed, bus best two of 3d6.
  const AVG_MOVE = { H: 7, C: 10.5, B: 10.5 - 441 / 216 };

  const rad = d => d * Math.PI / 180;
  const polar = (r, a) => ({ x: CX + r * Math.cos(rad(a)), y: CY + r * Math.sin(rad(a)) });
  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const polyLen = pts => { let s = 0; for (let i = 1; i < pts.length; i++) s += dist(pts[i - 1], pts[i]); return s; };
  const mean = a => a.reduce((s, v) => s + v, 0) / (a.length || 1);
  const mod = (a, n) => ((a % n) + n) % n;

  function pointAt(pts, s) {
    let acc = 0;
    for (let i = 1; i < pts.length; i++) {
      const d = dist(pts[i - 1], pts[i]);
      if (acc + d >= s || i === pts.length - 1) {
        const t = d ? Math.min(1, Math.max(0, (s - acc) / d)) : 0;
        return { x: pts[i - 1].x + (pts[i].x - pts[i - 1].x) * t, y: pts[i - 1].y + (pts[i].y - pts[i - 1].y) * t };
      }
      acc += d;
    }
    return pts[0];
  }
  function arc(r, a0, a1) {
    const n = Math.max(2, Math.ceil(Math.abs(a1 - a0) / 2.5));
    const o = [];
    for (let i = 0; i <= n; i++) o.push(polar(r, a0 + (a1 - a0) * i / n));
    return o;
  }
  // spiral between two polar points (angle and radius interpolated)
  function spiral(r0, a0, r1, a1) {
    const n = 22, o = [];
    for (let i = 0; i <= n; i++) { const t = i / n; o.push(polar(r0 + (r1 - r0) * t, a0 + (a1 - a0) * t)); }
    return o;
  }
  function wiggle(p, q, amp, waves) {
    const L = dist(p, q), n = Math.max(8, Math.ceil(L / 6));
    const nx = -(q.y - p.y) / L, ny = (q.x - p.x) / L, o = [];
    for (let i = 0; i <= n; i++) {
      const t = i / n, env = Math.min(1, t * 4, (1 - t) * 4);
      const off = amp * Math.sin(2 * Math.PI * waves * t) * env;
      o.push({ x: p.x + (q.x - p.x) * t + nx * off, y: p.y + (q.y - p.y) * t + ny * off });
    }
    return o;
  }
  // winding lane of a given length between two points
  function lane(p, q, target, waves) {
    if (dist(p, q) >= target - 0.5) return [p, q];
    let lo = 0, hi = 160;
    for (let i = 0; i < 30; i++) { const mid = (lo + hi) / 2; if (polyLen(wiggle(p, q, mid, waves)) < target) lo = mid; else hi = mid; }
    return wiggle(p, q, (lo + hi) / 2, waves);
  }
  function segInt(a, b, c, d) {
    const r = { x: b.x - a.x, y: b.y - a.y }, s = { x: d.x - c.x, y: d.y - c.y };
    const den = r.x * s.y - r.y * s.x;
    if (Math.abs(den) < 1e-9) return null;
    const t = ((c.x - a.x) * s.y - (c.y - a.y) * s.x) / den, u = ((c.x - a.x) * r.y - (c.y - a.y) * r.x) / den;
    if (t > 0.02 && t < 0.98 && u > 0.02 && u < 0.98) return { t, u, x: a.x + t * r.x, y: a.y + t * r.y };
    return null;
  }

  function Builder() {
    const nodes = {}, edges = [];
    return {
      nodes, edges,
      node(id, p, kind, extra) { nodes[id] = Object.assign({ id, x: p.x, y: p.y, kind: kind || 'junction' }, extra || {}); return id; },
      edge(a, b, type, pts, extra) {
        const pa = nodes[a], pb = nodes[b];
        let path = pts ? pts.slice() : [{ x: pa.x, y: pa.y }, { x: pb.x, y: pb.y }];
        if (!(extra && extra.free)) { path[0] = { x: pa.x, y: pa.y }; path[path.length - 1] = { x: pb.x, y: pb.y }; }
        edges.push(Object.assign({ id: edges.length, a, b, type, pts: path }, extra || {}));
      }
    };
  }

  const META = {
    A: {
      key: 'A', name: 'Two rings', tagline: 'Outer ring road, inner ring road, a lake and a farm band between.',
      layout: 'A square board with up to twelve start gates on its corners and sides. Everyone runs one full lap of the outer ring road, clockwise, and finishes it on their own start space. An inner ring road and a lake sit inside, and the Core is the island in the lake.',
      shortcuts: 'Narrow connector roads join the rings every 30 degrees. Ride the inner ring for up to a semicircle, then rejoin the outer ring. Footpath spokes at every start gate give walkers a way in from the very first turn.',
      treasure: 'Spots hang off the outside of the outer ring. Once you pass the halfway line, your candidate spots appear. Finding the treasure at the first one is the quick finish.',
      strengths: ['Your own sketch, simple to read and to print', 'The lap is the same for every player', 'Works with two players or twelve'],
      risks: ['Inner ring is strong if its limit is loose', 'Twelve gates share one ring, so check crowding']
    },
    B: {
      key: 'B', name: 'Pinwheel rings', tagline: 'Two rings joined by one-way spiral arms.',
      layout: 'The same square board and lap rules, but the two rings are joined only by one-way spiral arms. Arms going in lean forward, arms going out lean forward again, so every trip through the inner ring gains ground.',
      shortcuts: 'Six inward arms and six outward arms replace the straight connectors. They are long, curved and single-lane, so a bus can plug them. Footpath spokes stay straight and human-only.',
      treasure: 'Same outward spots as option A, so you can compare the shortcuts without changing the search.',
      strengths: ['Shortcuts have a direction, so traffic flows', 'Curves slow cars on the arms, which helps walkers', 'Feels different from option A with the same rules'],
      risks: ['Forward lean can make shortcuts too strong', 'Arms repeat every 60 degrees, so alternate gates differ slightly at long laps']
    },
    C: {
      key: 'C', name: 'Lake causeways', tagline: 'One ring road round a lake, crossed by causeways and footbridges.',
      layout: 'No inner ring. The middle of the board is a lake with the Core on an island. Everyone still runs the full outer lap. Twelve one-way causeways and twelve footbridges cross the lake, so every gate sees the same crossings.',
      shortcuts: 'Causeways are single-lane roads open to every transport and meet at interchanges in the lake. Footbridges are for walkers only and span 150 degrees, the biggest saving on any board.',
      treasure: 'Candidate spots are small islands just inside the ring, reached by a short causeway. Spots are hidden until you pass halfway.',
      strengths: ['Water and bridges give the board character', 'Interchanges create blocking and overtaking moments', 'Walkers get a clear identity'],
      risks: ['Busiest board: 24 crossings need careful printing', 'Twelve-fold symmetry is what keeps gates fair, so thinning crossings needs a rethink']
    }
  };

  /* ---------- ring boards ---------- */
  function ringBoard(v, o) {
    const b = Builder();
    const Ro = 345, Ri = 160, Rc = v === 'C' ? 60 : 66, hasInner = v !== 'C';
    const SP = Ro * (Math.PI / 12) / o.k;                      // outer ring space spacing, px
    const gateNode = m => 'G' + m, startNode = m => 'O' + (2 * m + 1);
    for (let i = 0; i < 24; i++) b.node('O' + i, polar(Ro, 15 * i), 'ring', { ang: 15 * i, ring: 'o', i });
    if (hasInner) for (let i = 0; i < 24; i++) b.node('I' + i, polar(Ri, 15 * i), 'ring', { ang: 15 * i, ring: 'i', i });
    b.node('core', { x: CX, y: CY }, 'core');
    // gates on the corners and sides; side lanes wind so every approach has the same length
    for (let m = 0; m < 12; m++) {
      const a = 15 + 30 * m, corner = m % 3 === 1, rg = corner ? 522 : 458;
      b.node(gateNode(m), polar(rg, a), 'gate', { ang: a, m, num: m + 1, corner });
      b.edge(gateNode(m), startNode(m), 'main', lane(polar(rg, a), polar(Ro, a), 522 - Ro, 1.5), { kind: 'gate' });
    }
    // outer ring, one way, with card / hazard / boost spaces
    for (let i = 0; i < 24; i++) {
      const marks = {}, n = Math.max(1, Math.round(Ro * Math.PI / 12 / SP)), mid = Math.floor((n - 1) / 2);
      if (n >= 2) { if (i % 4 === 0) marks[mid] = 'card'; else if (i % 4 === 2) marks[mid] = 'hazard'; else if (i % 8 === 5) marks[0] = 'boost'; }
      b.edge('O' + i, 'O' + (i + 1) % 24, 'twolane', arc(Ro, 15 * i, 15 * i + 15), { oneway: true, ring: 'o', marks, arrow: i % 2 === 1 });
    }
    if (hasInner) {
      for (let i = 0; i < 24; i++) b.edge('I' + i, 'I' + (i + 1) % 24, 'main', arc(Ri, 15 * i, 15 * i + 15), { oneway: true, ring: 'i', units: 1, sc: true, arrow: i % 4 === 2 });
    }
    // treasure spots: twelve spurs, outside the ring (A, B) or onto lake islands (C)
    const Rt = v === 'C' ? Ro - 58 : Ro + 54;
    for (let k = 0; k < 12; k++) {
      b.node('T' + k, polar(Rt, 30 * k), 'tip', { ang: 30 * k, k });
      b.edge('O' + 2 * k, 'T' + k, 'main', null, { kind: 'spur' });
    }
    // spokes: footpath before the lap (A, B), road to the Core after it
    for (let m = 0; m < 12; m++) {
      const a = 15 + 30 * m;
      if (hasInner) {
        b.edge(startNode(m), 'I' + (2 * m + 1), 'ped', null, { sc: true, spoke: true, owner: m });
        b.edge('I' + (2 * m + 1), 'core', 'main', [polar(Ri, a), polar(Rc, a)], { core: true, owner: m, oneway: true, free: true });
      } else {
        b.edge(startNode(m), 'core', 'main', [polar(Ro, a), polar(Rc, a)], { core: true, owner: m, oneway: true, free: true });
      }
    }
    if (v === 'A') {
      for (let k = 0; k < 12; k++) b.edge('O' + 2 * k, 'I' + 2 * k, 'narrow', null, { sc: true, conn: true });
    }
    if (v === 'B') {
      for (let j = 0; j < 6; j++) {
        b.edge('O' + 4 * j, 'I' + (4 * j + 2) % 24, 'narrow', spiral(Ro, 60 * j, Ri, 60 * j + 30), { sc: true, oneway: true, arm: true, arrow: true });
        b.edge('I' + (4 * j + 4) % 24, 'O' + (4 * j + 6) % 24, 'narrow', spiral(Ri, 60 * j + 60, Ro, 60 * j + 90), { sc: true, oneway: true, arm: true, arrow: true });
      }
    }
    if (v === 'C') {
      // causeways: six one-way chords of 135 degrees, split at their crossings; footbridges: six of 150 degrees, over everything
      const chords = [];
      for (let j = 0; j < 12; j++) chords.push({ a: 'O' + 2 * j, b: 'O' + (2 * j + CH) % 24, hits: [] });
      const keyed = {};
      for (let p = 0; p < chords.length; p++) for (let q = p + 1; q < chords.length; q++) {
        const A = b.nodes[chords[p].a], B = b.nodes[chords[p].b], C = b.nodes[chords[q].a], D = b.nodes[chords[q].b];
        const h = segInt(A, B, C, D);
        if (!h) continue;
        const key = Math.round(h.x / 4) + '_' + Math.round(h.y / 4);
        if (!keyed[key]) { keyed[key] = 'X' + Object.keys(keyed).length; b.node(keyed[key], h, 'junction', { ang: mod(Math.atan2(h.y - CY, h.x - CX) * 180 / Math.PI, 360) }); }
        chords[p].hits.push({ t: h.t, id: keyed[key] }); chords[q].hits.push({ t: h.u, id: keyed[key] });
      }
      chords.forEach(c => {
        const seq = [{ t: 0, id: c.a }].concat(c.hits.filter((h, i, arr) => arr.findIndex(x => x.id === h.id) === i).sort((x, y) => x.t - y.t), [{ t: 1, id: c.b }]);
        for (let i = 0; i + 1 < seq.length; i++) b.edge(seq[i].id, seq[i + 1].id, 'narrow', null, { sc: true, oneway: true, bridge: true, causeway: true, units: 1, arrow: i === 0 });
      });
      for (let j = 0; j < 12; j++) b.edge('O' + (2 * j + 1), 'O' + (2 * j + 1 + FB) % 24, 'ped', null, { sc: true, oneway: true, bridge: true, foot: true });
    }
    // decor
    const dec = [{ t: 'rect', x: 6, y: 6, w: 988, h: 988, rx: 36, f: 'ground' }];
    const sector = (r0, r1, a0, a1) => { const p = polar(r0, a0), q = polar(r1, a0), s = polar(r1, a1), t = polar(r0, a1); return `M${p.x.toFixed(1)} ${p.y.toFixed(1)}L${q.x.toFixed(1)} ${q.y.toFixed(1)}A${r1} ${r1} 0 0 1 ${s.x.toFixed(1)} ${s.y.toFixed(1)}L${t.x.toFixed(1)} ${t.y.toFixed(1)}A${r0} ${r0} 0 0 0 ${p.x.toFixed(1)} ${p.y.toFixed(1)}Z`; };
    const fr0 = hasInner ? Ri + 20 : Ro + 24, fr1 = hasInner ? Ro - 16 : 478;
    for (let i = 0; i < 24; i++) {
      if (!hasInner && i % 2 === 0) continue;      // outside the ring keep spur lanes clear
      dec.push({ t: 'path', d: sector(fr0, fr1, 15 * i + 3.2, 15 * i + 11.8), f: 'crop' + (1 + (i * 5) % 4) });
    }
    if (hasInner) {
      dec.push({ t: 'circle', x: CX, y: CY, r: Ri - 12, f: 'water' });
      dec.push({ t: 'circle', x: CX, y: CY, r: Rc + 16, f: 'island' });
      for (let k = 0; k < 12; k++) { const p = polar(Ro + 30, 30 * k + 15); }
    } else {
      dec.push({ t: 'circle', x: CX, y: CY, r: Ro - 20, f: 'water' });
      dec.push({ t: 'circle', x: CX, y: CY, r: Rc + 14, f: 'island' });
      for (let k = 0; k < 12; k++) { const p = polar(Rt, 30 * k); dec.push({ t: 'circle', x: p.x, y: p.y, r: 21, f: 'island' }); }
    }
    for (let k = 0; k < 4; k++) { const p = polar(455, 90 * k); dec.push({ t: 'ellipse', x: p.x, y: p.y, rx: 34, ry: 20, rot: 90 * k + 90, f: 'water' }); }
    for (let k = 0; k < 12; k++) {
      const a = 30 * k + 22.5, p = polar(hasInner ? 452 : 482, a);
      dec.push({ t: 'circle', x: p.x, y: p.y, r: 15, f: 'forest' }, { t: 'circle', x: p.x + 14, y: p.y - 9, r: 11, f: 'forest' });
    }
    for (let m = 0; m < 12; m++) { const p = polar(m % 3 === 1 ? 535 : 466, 15 + 30 * m); dec.push({ t: 'circle', x: p.x, y: p.y, r: 27, f: 'pad' }); }
    for (let j = 0; j < 4; j++) { const p = polar(690, 45 + 90 * j); dec.push({ t: 'tri', x: p.x, y: p.y, rot: 45 + 90 * j, f: 'base' }); }
    return { b, decor: dec, coreR: Rc, ringR: { Ro, Ri: hasInner ? Ri : 0, Rt }, spacing: SP, meta: META[v], variant: v };
  }

  /* ---------- graph, route search ---------- */
  function finalize(L, spacing) {
    const { nodes, edges } = L.b;
    L.nodes = nodes; L.edges = edges; L.spacing = spacing;
    L.nodeList = Object.keys(nodes); L.nIdx = {}; L.nodeList.forEach((id, i) => { L.nIdx[id] = i; });
    L.out = L.nodeList.map(() => []);
    L.arrows = [];
    edges.forEach(e => {
      e.len = polyLen(e.pts);
      e.n = Math.max(1, Math.round(e.len / spacing));
      e.spaces = [];
      for (let k = 1; k < e.n; k++) e.spaces.push(pointAt(e.pts, e.len * k / e.n));
      e.modes = e.spoke ? 'HCB' : ALLOW[e.type];
      e.elev = !!(e.bridge || e.type === 'express');
      L.out[L.nIdx[e.a]].push({ to: L.nIdx[e.b], e, fwd: true });
      if (!e.oneway) L.out[L.nIdx[e.b]].push({ to: L.nIdx[e.a], e, fwd: false });
      if (e.arrow) {
        const s = e.len / 2, p = pointAt(e.pts, s), q = pointAt(e.pts, s + 3);
        L.arrows.push({ x: p.x, y: p.y, rot: Math.atan2(q.y - p.y, q.x - p.x) * 180 / Math.PI });
      }
    });
    L.gates = Object.values(nodes).filter(n => n.kind === 'gate').sort((a, c) => a.m - c.m).map(n => n.id);
    return L;
  }

  class Heap {
    constructor() { this.d = []; this.s = []; }
    get size() { return this.d.length; }
    push(d, s) {
      const D = this.d, S = this.s; let i = D.length; D.push(d); S.push(s);
      while (i > 0) { const p = (i - 1) >> 1; if (D[p] <= d) break; D[i] = D[p]; S[i] = S[p]; i = p; }
      D[i] = d; S[i] = s;
    }
    pop() {
      const D = this.d, S = this.s, top = S[0], ld = D.pop(), ls = S.pop();
      if (D.length) {
        let i = 0; const n = D.length;
        for (;;) { let c = 2 * i + 1; if (c >= n) break; if (c + 1 < n && D[c + 1] < D[c]) c++; if (D[c] >= ld) break; D[i] = D[c]; S[i] = S[c]; i = c; }
        D[i] = ld; S[i] = ls;
      }
      return top;
    }
  }

  // Candidate spots for gate m: of the six spurs after the halfway line, n spread evenly.
  function candidates(L, m, n) {
    const out = [];
    for (let j = 0; j < n; j++) out.push('T' + mod(m + 7 + Math.round(j * 6 / n), 12));
    return out;
  }

  function solve(L, mode, m, o) {
    o = o || {};
    const cap = o.cap == null ? L.opts.cap : o.cap, cands = o.cands || candidates(L, m, L.opts.spots), C = cands.length;
    const N = L.nodeList.length, W = cap + 1, Q = C + 1;
    const enc = (n, h, l, inn, c) => ((((n * 2 + h) * 2 + l) * W + inn) * Q + c);
    const size = N * 2 * 2 * W * Q;
    const dist = new Float64Array(size).fill(Infinity), prev = new Int32Array(size).fill(-1), pedge = new Int32Array(size).fill(-1);
    const startId = 'O' + (2 * m + 1), startIdx = L.nIdx[startId], gateIdx = L.nIdx['G' + m], coreIdx = L.nIdx.core;
    const sAng = L.nodes['G' + m].ang;
    const pAng = n => { const a = L.nodes[L.nodeList[n]].ang; return a == null ? null : mod(a - sAng, 360); };
    const candIdx = {}; cands.forEach((id, j) => { candIdx[L.nIdx[id]] = j; });
    const heap = new Heap(), s0 = enc(gateIdx, 0, 0, 0, 0);
    dist[s0] = 0; heap.push(0, s0);
    while (heap.size) {
      const s = heap.pop();
      let r = s; const c = r % Q; r = (r - c) / Q; const inn = r % W; r = (r - inn) / W; const l = r % 2; r = (r - l) / 2; const h = r % 2; const n = (r - h) / 2;
      const d = dist[s];
      if (n === coreIdx) continue;
      for (const ent of L.out[n]) {
        const e = ent.e;
        if (e.core && !(e.owner === m && l)) continue;
        let modes = e.modes;
        if (e.spoke) modes = (e.owner === m && l) ? 'HCB' : 'H';
        if (!modes.includes(mode)) continue;
        if (o.plain && e.sc && !(e.spoke && e.owner === m && l)) continue;
        let inn2 = inn; if (e.units) { inn2 = inn + e.units; if (inn2 > cap) continue; }
        const v = ent.to, pu = pAng(n), pv = pAng(v);
        let h2 = h; if (!h && pu != null && pv != null && pu < 180 && pv >= 180 && pv - pu < 180) h2 = 1;
        let l2 = l; if (v === startIdx && h2) l2 = 1;
        let c2 = c; if (h2 && candIdx[v] === c) c2 = c + 1;
        const ns = enc(v, h2, l2, inn2, c2), nd = d + e.n;
        if (nd < dist[ns]) { dist[ns] = nd; prev[ns] = s; pedge[ns] = e.id * 2 + (ent.fwd ? 0 : 1); heap.push(nd, ns); }
      }
    }
    return { dist, prev, pedge, enc, dims: { N, W, Q, coreIdx }, cands, m };
  }
  // cheapest finish needing at least `need` spots found in order (0 = no treasure needed)
  function finish(L, res, need) {
    const { enc, dims } = res; let best = Infinity, bs = -1;
    for (let inn = 0; inn < dims.W; inn++) for (let c = need; c < dims.Q; c++) for (let h = 0; h < 2; h++) {
      const s = enc(dims.coreIdx, h, 1, inn, c);
      if (res.dist[s] < best) { best = res.dist[s]; bs = s; }
    }
    return { n: best, state: bs };
  }
  function stepsOf(L, res, state) {
    const steps = [];
    let s = state;
    while (res.prev[s] >= 0) {
      const eid = res.pedge[s] >> 1, fwd = (res.pedge[s] & 1) === 0, e = L.edges[eid];
      steps.unshift({ e, from: fwd ? e.a : e.b, to: fwd ? e.b : e.a });
      s = res.prev[s];
    }
    return steps;
  }
  function stepPts(steps) {
    const out = [];
    steps.forEach(s => { const pts = s.e.a === s.from ? s.e.pts : s.e.pts.slice().reverse(); out.push.apply(out, out.length ? pts.slice(1) : pts); });
    return out;
  }
  function stepSpaces(L, steps) {
    const out = [];
    steps.forEach(s => { const sp = s.e.a === s.from ? s.e.spaces : s.e.spaces.slice().reverse(); out.push.apply(out, sp); const n = L.nodes[s.to]; out.push({ x: n.x, y: n.y }); });
    return out;
  }
  // route for a player at gate m with the treasure at spot `spot` (1-based) or no treasure (0)
  function route(L, mode, m, spot) {
    const res = solve(L, mode, m);
    const f = finish(L, res, spot || 0);
    if (!isFinite(f.n)) return null;
    return { n: f.n, steps: stepsOf(L, res, f.state), cands: res.cands };
  }

  function analyze(L) {
    const A = { gates: [0, 1], direct: {}, plain: {}, spot: {}, extra: {}, turns: {}, turnsSearch: {}, spread: 0 };
    const n = L.opts.spots;
    MODES.forEach(mode => {
      const per = A.gates.map(m => {
        const res = solve(L, mode, m), plain = solve(L, mode, m, { plain: true, cap: 0 });
        const direct = finish(L, res, 0).n, pl = finish(L, plain, 0).n;
        const spots = []; for (let j = 1; j <= n; j++) spots.push(finish(L, res, j).n);
        return { direct, plain: pl, spots };
      });
      A.direct[mode] = per[0].direct; A.plain[mode] = per[0].plain;
      A.spot[mode] = per[0].spots;
      A.extra[mode] = mean(per[0].spots.map(v => v - per[0].direct));
      A.turns[mode] = per[0].direct / AVG_MOVE[mode];
      A.turnsSearch[mode] = (per[0].direct + A.extra[mode]) / AVG_MOVE[mode];
      A.spread = Math.max(A.spread, Math.abs(per[0].direct - per[1].direct), Math.abs(per[0].plain - per[1].plain));
    });
    A.ratio = A.direct.H / A.direct.C; A.parity = AVG_MOVE.H / AVG_MOVE.C;
    A.saving = { H: A.plain.H - A.direct.H, C: A.plain.C - A.direct.C, B: A.plain.B - A.direct.B };
    const deg = {}; L.edges.forEach(e => { deg[e.a] = (deg[e.a] || 0) + 1; deg[e.b] = (deg[e.b] || 0) + 1; });
    const outerE = L.edges.filter(e => e.ring === 'o');
    const cnt = t => outerE.reduce((s, e) => s + Object.values(e.marks || {}).filter(x => x === t).length, 0);
    const lap = outerE.reduce((s, e) => s + e.n, 0);
    A.counts = {
      lap, perPlayer12: lap / 12, perPlayer2: lap / 2,
      junctions: Object.keys(deg).filter(k => deg[k] >= 3 && L.nodes[k].kind !== 'core' && L.nodes[k].kind !== 'gate').length,
      ped: L.edges.filter(e => e.type === 'ped').length, narrow: L.edges.filter(e => e.type === 'narrow').length,
      card: cnt('card'), hazard: cnt('hazard'), boost: cnt('boost')
    };
    return A;
  }

  function activeGates(N) {
    const out = []; for (let i = 0; i < N; i++) out.push((1 + Math.round(i * 12 / N)) % 12);
    return out;
  }

  const LAPK = { short: 2, standard: 3, long: 4 };
  function build(id, opts) {
    opts = Object.assign({ k: 3, cap: 12, spots: 3 }, opts || {});
    const L = ringBoard(id, opts);
    L.opts = opts;
    finalize(L, L.spacing);
    L.analysis = analyze(L);
    return L;
  }

  const API = { build, route, solve, finish, stepsOf, stepPts, stepSpaces, candidates, activeGates, MODES, AVG_MOVE, LAPK, polar, CX, CY };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.MRR = API;
})(typeof window !== 'undefined' ? window : globalThis);
