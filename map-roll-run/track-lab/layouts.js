/*
 * Map, Roll & Run: track lab
 * Board layouts as graphs. Each layout is nodes (spaces that matter: gates, junctions,
 * treasure sites, the Core) plus edges (roads). Roads are sampled into board spaces at a
 * spacing chosen so the average car route gate -> Core hits a target race length.
 *
 * Road types and who may use them:
 *   main, twolane, narrow  H C B   (narrow = single lane, bus can block a car)
 *   express                C B     (vehicle only)
 *   ped                    H       (pedestrian only)
 *
 * The same graph can later drive the rules engine; `elev` edges are the bits that could
 * become 3D (viaducts, bridges).
 */
(function (root) {
  'use strict';

  const CX = 500, CY = 500;
  const MODES = ['H', 'C', 'B'];
  const ALLOW = { main: 'HCB', twolane: 'HCB', narrow: 'HCB', express: 'CB', ped: 'H' };
  // Average movement per turn from the concept dice rules.
  // Human: 2d6 summed (7). Car: 3d6 summed (10.5). Bus: best two of 3d6 (441/216 below the car mean).
  const AVG_MOVE = { H: 7, C: 10.5, B: 10.5 - 441 / 216 };

  const rad = d => d * Math.PI / 180;
  const polar = (r, a) => ({ x: CX + r * Math.cos(rad(a)), y: CY + r * Math.sin(rad(a)) });
  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const polyLen = pts => { let s = 0; for (let i = 1; i < pts.length; i++) s += dist(pts[i - 1], pts[i]); return s; };
  const mean = a => a.reduce((s, v) => s + v, 0) / (a.length || 1);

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
    const n = Math.max(2, Math.ceil(Math.abs(a1 - a0) / 3));
    const o = [];
    for (let i = 0; i <= n; i++) o.push(polar(r, a0 + (a1 - a0) * i / n));
    return o;
  }
  function wiggle(p, q, amp, waves) {
    const L = dist(p, q);
    const n = Math.max(6, Math.ceil(L / 6));
    const nx = -(q.y - p.y) / L, ny = (q.x - p.x) / L;
    const o = [];
    for (let i = 0; i <= n; i++) {
      const t = i / n, env = Math.min(1, t * 5, (1 - t) * 5);
      const off = amp * Math.sin(2 * Math.PI * waves * t) * env;
      o.push({ x: p.x + (q.x - p.x) * t + nx * off, y: p.y + (q.y - p.y) * t + ny * off });
    }
    return o;
  }

  function Builder() {
    const nodes = {}, edges = [];
    return {
      nodes, edges,
      node(id, p, kind, extra) {
        nodes[id] = Object.assign({ id, x: p.x, y: p.y, kind: kind || 'junction' }, extra || {});
        return id;
      },
      edge(a, b, type, pts, extra) {
        const pa = nodes[a], pb = nodes[b];
        let path = pts ? pts.slice() : [{ x: pa.x, y: pa.y }, { x: pb.x, y: pb.y }];
        if (!(extra && extra.free)) {
          path[0] = { x: pa.x, y: pa.y };
          path[path.length - 1] = { x: pb.x, y: pb.y };
        }
        edges.push(Object.assign({ id: edges.length, a, b, type, pts: path }, extra || {}));
      }
    };
  }

  /* ---------- A. Pinwheel: six spiral arms, three ring roads ---------- */
  function pinwheel(o) {
    o = Object.assign({ stairs: [0, 2], express: ['J1J2'], cluster: false }, o || {});
    const b = Builder();
    const C = 0.5;                          // degrees of spin per px of radius
    const Rg = 450, Rc = 58, rings = [330, 225, 94];
    const beta = k => -90 + 60 * k;
    const ang = (k, r) => beta(k) + (Rg - r) * C;
    const armPts = (k, r0, r1) => {
      const n = Math.ceil(Math.abs(r0 - r1) / 5), pts = [];
      for (let i = 0; i <= n; i++) { const r = r0 + (r1 - r0) * i / n; pts.push(polar(r, ang(k, r))); }
      return pts;
    };
    for (let k = 0; k < 6; k++) {
      b.node('G' + k, polar(Rg, beta(k)), 'gate', { num: k + 1 });
      rings.forEach((R, i) => b.node(`J${i + 1}_${k}`, polar(R, ang(k, R))));
    }
    b.node('core', { x: CX, y: CY }, 'core');
    const armType = ['twolane', 'main', 'narrow', 'narrow'];
    const radii = [Rg].concat(rings);
    for (let k = 0; k < 6; k++) {
      const chain = ['G' + k, 'J1_' + k, 'J2_' + k, 'J3_' + k];
      for (let i = 0; i < 3; i++) b.edge(chain[i], chain[i + 1], armType[i], armPts(k, radii[i], radii[i + 1]));
      b.edge('J3_' + k, 'core', armType[3], armPts(k, rings[2], Rc), { free: true });
    }
    // ring roads; arcs 0, 2, 4 of the inner ring carry a treasure block
    const ringType = ['twolane', 'main', 'narrow'];
    const letters = o.cluster ? { 0: 'A', 1: 'B', 2: 'C' } : { 0: 'A', 2: 'B', 4: 'C' };
    rings.forEach((R, i) => {
      for (let k = 0; k < 6; k++) {
        const a0 = ang(k, R), a1 = a0 + 60, from = `J${i + 1}_${k}`, to = `J${i + 1}_${(k + 1) % 6}`;
        if (i === 2 && letters[k]) {
          const p1 = `P1_${k}`, p2 = `P2_${k}`, s = 'S' + letters[k];
          b.node(p1, polar(R, a0 + 10)); b.node(p2, polar(R, a0 + 36));
          b.node(s, polar(140, a0 + 23), 'site', { letter: letters[k] });
          b.edge(from, p1, 'narrow', arc(R, a0, a0 + 10));
          b.edge(p1, p2, 'narrow', arc(R, a0 + 10, a0 + 36));
          b.edge(p2, to, 'narrow', arc(R, a0 + 36, a1));
          b.edge(p1, s, 'main'); b.edge(s, p2, 'main');
        } else {
          b.edge(from, to, ringType[i], arc(R, a0, a1), i === 0 ? { power: true } : {});
        }
      }
    });
    // shortcuts
    for (let k = 0; k < 6; k++) {
      const km = (k + 5) % 6;
      if (o.stairs.includes(0)) b.edge('G' + k, 'J1_' + km, 'ped');
      if (o.stairs.includes(1)) b.edge('J1_' + k, 'J2_' + km, 'ped');
      if (o.stairs.includes(2)) b.edge('J2_' + k, 'J3_' + km, 'ped');
      if (o.express.includes('J1J2')) b.edge('J1_' + k, 'J2_' + km, 'express');
      if (o.express.includes('J2core')) {
        const a = b.nodes['J2_' + k], th = Math.atan2(a.y - CY, a.x - CX) * 180 / Math.PI;
        b.edge('J2_' + k, 'core', 'express', [{ x: a.x, y: a.y }, polar(Rc, th)], { free: true });
      }
    }
    // decor
    const decor = [{ t: 'circle', x: CX, y: CY, r: 490, f: 'ground' }];
    for (let k = 0; k < 6; k++) {
      const p = r => polar(r, ang(k, r) + 30);
      let q = p(392); decor.push({ t: 'circle', x: q.x, y: q.y, r: 40, f: 'park' });
      q = p(278); decor.push({ t: 'circle', x: q.x, y: q.y, r: 34, f: 'park' });
      if (!letters[k]) { q = p(165); decor.push({ t: 'circle', x: q.x, y: q.y, r: 24, f: 'stone' }); }
    }
    return {
      b, decor, coreR: Rc,
      meta: {
        key: 'A', name: 'Pinwheel', tagline: 'Six spiral roads, one shared Core.',
        layout: 'Every gate starts on its own spiral arm. Three ring roads let players hop between arms, so the race is long and winding, but every start is identical.',
        shortcuts: 'Humans take straight stair streets that cut across the outer coils. Cars and buses take straight express lanes into the Core. The inner arms are narrow, so a bus can squeeze the final approach.',
        treasure: 'Three block-sized loops hang off the inner ring, 120 degrees apart. Each is a short out-and-back, so searching costs about the same wherever the treasure sits.',
        strengths: ['Same start for all six players', 'Easy to read and to print', 'Treasure cost is nearly equal at every site'],
        risks: ['Feels like a clean puzzle, with less local character', 'Only the ring roads create real interaction before the inner arms']
      }
    };
  }

  /* ---------- B. Three districts: themed quarters joined by bridges ---------- */
  function districts(o) {
    o = Object.assign({ cluster: false }, o || {});
    const b = Builder();
    const phis = [-30, 90, 210];
    const spec = [
      { key: 'harbor', name: 'HARBOR', letter: 'A', spine: 'express', feeder: 'main', ws: { amp: 8, waves: 1 }, wf: { amp: 10, waves: 1 }, wb: { amp: 22, waves: 2 }, ped: [['gL', 'Lm'], ['gR', 'Rm']] },
      { key: 'garden', name: 'GARDEN QUARTER', letter: 'B', spine: 'twolane', feeder: 'twolane', ws: { amp: 46, waves: 2 }, wf: { amp: 20, waves: 1.5 }, wb: { amp: 17, waves: 2 }, ped: [['gL', 'm2'], ['gR', 'm2'], ['m2', 'm3'], ['m3', 'core']] },
      { key: 'old', name: 'OLD TOWN', letter: 'C', spine: 'narrow', feeder: 'narrow', ws: { amp: 40, waves: 3.5 }, wf: { amp: 22, waves: 2 }, wb: { amp: 19, waves: 3 }, ped: [['gL', 'm1'], ['gR', 'm1'], ['m1', 'm2'], ['m2', 'm3'], ['m3', 'core']] }
    ];
    const P = (i, r, a) => polar(r, phis[i] + a);
    const bank = 52;
    const RR = 100;
    spec.forEach((s, i) => {
      const id = n => `d${i}_${n}`;
      b.node(id('gL'), P(i, 450, -24), 'gate', { num: 2 * i + 1 });
      b.node(id('gR'), P(i, 450, 24), 'gate', { num: 2 * i + 2 });
      b.node(id('m1'), P(i, 365, 0)); b.node(id('m2'), P(i, 265, 0)); b.node(id('m3'), P(i, 190, 0));
      [['L', -bank], ['R', bank]].forEach(([n, a]) => {
        b.node(id(n + '1'), P(i, 335, a)); b.node(id(n + 'm'), P(i, 262, a)); b.node(id(n + '2'), P(i, 195, a));
        b.node(id('c' + n), P(i, RR, a));
      });
      b.node(id('cC'), P(i, RR, 0));
    });
    // treasure sites sit on the Core circuit, one per district (spread) or straddling two canals (clustered)
    (o.cluster ? [[0, 26, 'A'], [1, -26, 'B'], [1, 26, 'C']] : [[0, 26, 'A'], [1, 26, 'B'], [2, 26, 'C']]).forEach(([i, a, letter]) => {
      b.node(`S${letter}`, P(i, 146, a), 'site', { letter, home: i, side: a < 0 ? 'L' : 'R' });
    });
    b.node('core', { x: CX, y: CY }, 'core');
    const sp = (p, q, w) => w ? wiggle(p, q, Math.min(w.amp, 26), Math.max(1, Math.round(dist(p, q) / 125))) : [p, q];
    const N = (i, n) => b.nodes[`d${i}_${n}`];
    Object.values(b.nodes).filter(n => n.kind === 'site').forEach(n => {
      const side = n.side, near = `d${n.home}_c${side}`, mid = `d${n.home}_cC`;
      b.edge(mid, n.id, 'main'); b.edge(n.id, near, 'main');
    });
    spec.forEach((s, i) => {
      const id = n => `d${i}_${n}`;
      const E = (a, c, type, w, extra) => b.edge(id(a), id(c), type, sp(N(i, a), N(i, c), w), extra);
      E('gL', 'm1', s.feeder, s.wf); E('gR', 'm1', s.feeder, s.wf);
      E('m1', 'm2', s.spine, s.ws); E('m2', 'm3', s.spine, s.ws); E('m3', 'cC', s.spine, null);
      ['L', 'R'].forEach(n => {
        E('g' + n, n + '1', 'main', s.wb);
        E(n + '1', n + 'm', 'main', s.wb); E(n + 'm', n + '2', 'main', s.wb);
        E(n + '2', 'c' + n, 'main', null);
      });
      // Core circuit: ring arcs inside the district, short spokes into the Core
      const ra = (a, c) => arc(RR, phis[i] + a, phis[i] + c);
      b.edge(id('cL'), id('cC'), 'narrow', ra(-bank, 0)); b.edge(id('cC'), id('cR'), 'narrow', ra(0, bank));
      ['cL', 'cC', 'cR'].forEach(n => {
        const th = Math.atan2(N(i, n).y - CY, N(i, n).x - CX) * 180 / Math.PI;
        b.edge(id(n), 'core', 'narrow', [{ x: N(i, n).x, y: N(i, n).y }, polar(60, th)], { free: true });
      });
      s.ped.forEach(([a, c]) => {
        if (c === 'core') { const end = P(i, 60, 0); b.edge(id(a), 'core', 'ped', [{ x: N(i, a).x, y: N(i, a).y }, end], { free: true }); }
        else E(a, c, 'ped');
      });
      // bridges and the ring link to the next district clockwise
      const j = (i + 1) % 3;
      b.edge(id('R1'), `d${j}_L1`, 'twolane', null, { elev: true, bridge: true, power: true });
      b.edge(id('Rm'), `d${j}_Lm`, 'ped', null, { elev: true, bridge: true });
      b.edge(id('R2'), `d${j}_L2`, 'narrow', null, { elev: true, bridge: true });
      b.edge(id('cR'), `d${j}_cL`, 'narrow', arc(RR, phis[i] + bank, phis[j] - bank + 360 * (j === 0 ? 1 : 0)), { elev: true, bridge: true });
    });
    // decor
    const decor = [{ t: 'circle', x: CX, y: CY, r: 490, f: 'ground' }];
    const sector = (phi, f) => {
      const p0 = polar(488, phi - 60), p1 = polar(488, phi + 60);
      return { t: 'path', d: `M${CX} ${CY} L${p0.x.toFixed(1)} ${p0.y.toFixed(1)} A488 488 0 0 1 ${p1.x.toFixed(1)} ${p1.y.toFixed(1)} Z`, f };
    };
    decor.push(sector(phis[0], 'harbor'), sector(phis[1], 'garden'), sector(phis[2], 'old'));
    [-90, 30, 150].forEach(psi => decor.push({ t: 'line', pts: [polar(66, psi), polar(488, psi)], w: 30, f: 'water' }));
    decor.push({ t: 'ring', r: 70, w: 16, f: 'water' });
    // district features
    [[0, 'harbor'], [1, 'garden'], [2, 'old']].forEach(([i]) => {
      const q1 = P(i, 300, -20), q2 = P(i, 150, -26), q3 = P(i, 395, 0);
      const f = ['water', 'park', 'stone'][i];
      [[q1, 30], [q2, 22]].forEach(([q, r]) => decor.push({ t: 'circle', x: q.x, y: q.y, r, f: i === 0 ? 'stone' : f }));
      if (i === 0) decor.push({ t: 'circle', x: q3.x, y: q3.y, r: 28, f: 'water' });
    });
    const labels = spec.map((s, i) => { const p = P(i, 468, 0); return { x: p.x, y: p.y, text: s.name, rot: phis[i] + 90 }; });
    return {
      b, decor, labels, coreR: 60,
      meta: {
        key: 'B', name: 'Three districts', tagline: 'Three neighbourhoods, two gates each, joined by bridges.',
        layout: 'The board is split into Harbor, Garden Quarter and Old Town by three canals. Each district has its own two gates and its own street pattern. Players cross canals on a wide bridge, a single-lane bridge or a footbridge, and a ring road circles the Core.',
        shortcuts: 'Harbor has a vehicle-only express spine and a long shore road for humans. Old Town is a maze of narrow streets that humans cut with alleys. Garden Quarter has a winding boulevard and straight park paths. The single-lane bridges are bus chokepoints.',
        treasure: 'Each district hides one treasure site (A Harbor, B Garden, C Old Town) beside the Core circuit. Your home district is the cheapest to search, so where the next player places your treasure matters.',
        strengths: ['Feels like a real map with places to name', 'Gate and transport choice interact, so a Harbor gate suits a car', 'Bridges create natural blocking and overtaking moments'],
        risks: ['Gates are not equal, so balance needs tuning', 'Far-district placement can make a search much longer']
      }
    };
  }

  /* ---------- C. Honeycomb: a web of short streets ---------- */
  function honeycomb(o) {
    o = Object.assign({ K: 4, parkRings: [2, 3], express: true, promenade: true, cluster: false, curve: 20 }, o || {});
    const b = Builder();
    const K = o.K, s3 = Math.sqrt(3);
    const e = 450 / (K * s3 + 0.866);
    const key = p => Math.round(p.x * 2) + '_' + Math.round(p.y * 2);
    const verts = new Map(), edgeCount = new Map(), cells = [];
    const vid = p => { const k = key(p); if (!verts.has(k)) verts.set(k, { id: 'v' + verts.size, x: p.x, y: p.y }); return verts.get(k); };
    for (let q = -K; q <= K; q++) {
      for (let r = Math.max(-K, -q - K); r <= Math.min(K, -q + K); r++) {
        const c = { x: CX + e * s3 * (q + r / 2), y: CY + e * 1.5 * r };
        const ring = Math.max(Math.abs(q), Math.abs(r), Math.abs(q + r));
        const vs = [];
        for (let j = 0; j < 6; j++) { const a = rad(30 + 60 * j); vs.push(vid({ x: c.x + e * Math.cos(a), y: c.y + e * Math.sin(a) })); }
        const cell = { q, r, ring, c, vs, ang: Math.atan2(c.y - CY, c.x - CX) * 180 / Math.PI };
        cells.push(cell);
        for (let j = 0; j < 6; j++) {
          const a = vs[j].id, d = vs[(j + 1) % 6].id, k = a < d ? a + '|' + d : d + '|' + a;
          edgeCount.set(k, (edgeCount.get(k) || 0) + 1);
        }
      }
    }
    const vlist = Array.from(verts.values());
    vlist.forEach(v => { v.r = Math.hypot(v.x - CX, v.y - CY); v.a = Math.atan2(v.y - CY, v.x - CX) * 180 / Math.PI; });
    const nearest = (p, pool) => pool.reduce((m, v) => (dist(v, p) < dist(m, p) ? v : m), pool[0]);
    // gates: the outer vertex just clockwise of each of the six corner cells
    const corners = cells.filter(c => c.ring === K && (Math.abs(c.q) === K || Math.abs(c.r) === K || Math.abs(c.q + c.r) === K) &&
      ((c.q === 0) + (c.r === 0) + (c.q + c.r === 0) === 1) && Math.abs(Math.hypot(c.c.x - CX, c.c.y - CY) - K * s3 * e) < 1);
    const gateVerts = corners.map(c => {
      const cands = c.vs.filter(v => { let d = v.a - c.ang; d = ((d + 540) % 360) - 180; return d > 0 && d < 30; });
      return cands.reduce((m, v) => (v.r > m.r ? v : m), cands[0]);
    }).sort((p, q) => ((p.a + 90 + 360) % 360) - ((q.a + 90 + 360) % 360));
    const gateSet = new Map(gateVerts.map((v, i) => [v.id, i + 1]));
    vlist.forEach(v => {
      if (gateSet.has(v.id)) b.node(v.id, v, 'gate', { num: gateSet.get(v.id) });
      else b.node(v.id, v, 'junction');
    });
    b.node('core', { x: CX, y: CY }, 'core');
    const coreCell = cells.find(c => c.ring === 0);
    const coreIds = new Set(coreCell.vs.map(v => v.id));
    // streets
    const done = new Set();
    cells.forEach(cell => {
      for (let j = 0; j < 6; j++) {
        const A = cell.vs[j], B = cell.vs[(j + 1) % 6], k = A.id < B.id ? A.id + '|' + B.id : B.id + '|' + A.id;
        if (done.has(k)) continue; done.add(k);
        let type = 'main';
        const rim = edgeCount.get(k) === 1;
        const bothCore = coreIds.has(A.id) && coreIds.has(B.id);
        if (rim) type = 'twolane'; else if (bothCore) type = 'narrow';
        const curved = !rim && !bothCore;
        b.edge(A.id, B.id, type, curved ? wiggle(A, B, o.curve * (((A.id.length + B.id.length + A.id.charCodeAt(1) + B.id.charCodeAt(1)) % 2) ? 1 : -1), 0.5) : null, rim ? { power: false } : {});
      }
    });
    coreCell.vs.forEach(v => {
      const th = Math.atan2(v.y - CY, v.x - CX) * 180 / Math.PI;
      b.edge(v.id, 'core', 'narrow', [{ x: v.x, y: v.y }, polar(0.62 * e, th)], { free: true });
    });
    // treasure vaults: three of the six blocks touching the Core, 120 degrees apart
    const siteCells = [];
    (o.cluster ? [60, 120, 180] : [60, 180, 300]).forEach((t, i) => {
      const cell = cells.filter(c => c.ring === 1).reduce((m, c) => {
        const d = c => Math.abs((((c.ang - t) + 540) % 360) - 180);
        return d(c) < d(m) ? c : m;
      });
      siteCells.push(cell);
      const letter = 'ABC'[i];
      b.node('S' + letter, cell.c, 'site', { letter });
      // enter and leave by the two corners shared with the Core block
      cell.vs.slice().sort((p, q) => p.r - q.r).slice(0, 2).forEach(v => b.edge('S' + letter, v.id, 'main'));
    });
    const siteSet = new Set(siteCells);
    // park courtyards: human-only chords through selected cells
    const parkCells = [];
    cells.forEach(cell => {
      if (!o.parkRings.includes(cell.ring) || siteSet.has(cell)) return;
      const radial = Math.atan2(cell.c.y - CY, cell.c.x - CX);
      let best = null;
      for (let j = 0; j < 3; j++) {
        const A = cell.vs[j], B = cell.vs[j + 3];
        const ch = Math.atan2(B.y - A.y, B.x - A.x);
        const al = Math.abs(Math.cos(ch - radial));
        if (!best || al > best.al) best = { A, B, al };
      }
      if (best.al < 0.8) return;
      parkCells.push(cell);
      b.edge(best.A.id, best.B.id, 'ped');
    });
    // promenades: long straight human-only walks from each gate to a Core corner
    if (o.promenade) {
      for (let g = 0; g < 6; g++) {
        const th = gateVerts[g].a + 30;
        const B = nearest(polar(1.0 * e, th), vlist.filter(v => coreIds.has(v.id)));
        b.edge(gateVerts[g].id, B.id, 'ped');
      }
    }
    // express tunnels: one per gate direction, from mid-board to a Core entry
    if (o.express) {
      for (let g = 0; g < 6; g++) {
        const th = gateVerts[g].a;
        const A = nearest(polar(4.2 * e, th), vlist.filter(v => !coreIds.has(v.id) && !gateSet.has(v.id)));
        const B = nearest(polar(1.0 * e, th), vlist.filter(v => coreIds.has(v.id)));
        b.edge(A.id, B.id, 'express');
      }
    }
    // power plazas
    for (let t = 0; t < 6; t++) {
      const v = nearest(polar(2.9 * e, 30 + 60 * t), vlist.filter(v => !coreIds.has(v.id) && !gateSet.has(v.id)));
      b.nodes[v.id].power = true;
    }
    // decor
    const decor = [{ t: 'circle', x: CX, y: CY, r: 490, f: 'ground' }];
    const park = new Set(parkCells);
    cells.forEach(cell => {
      if (cell.ring === 0) return;
      const f = siteSet.has(cell) ? 'vault' : park.has(cell) ? 'park' : 'stone';
      const pts = cell.vs.map(v => ({ x: cell.c.x + (v.x - cell.c.x) * 0.8, y: cell.c.y + (v.y - cell.c.y) * 0.8 }));
      decor.push({ t: 'poly', pts, f });
    });
    return {
      b, decor, coreR: 0.62 * e,
      meta: {
        key: 'C', name: 'Honeycomb', tagline: 'A web of short streets with many ways in.',
        layout: 'Six-sided blocks make a street web where every junction has three exits. The six gates sit at the corners of the outer hexagon, and the Core fills the centre block. Nothing forces a route, so players pick lines by road type.',
        shortcuts: 'Humans cross park blocks on courtyard paths and walk six straight promenades. Cars and buses drive six straight tunnels from mid-board to the Core ring. The streets around the Core are narrow, so a bus can plug the last block.',
        treasure: 'Three vault blocks touch the Core, 120 degrees apart. Each is entered from one Core-ring corner and left by the next, so the search happens on the last stretch before the finish.',
        strengths: ['The most route choice of the three', 'Many equal-length routes, so blocking is rarely unavoidable', 'Vaults close to the Core keep the search tense'],
        risks: ['Harder for new players to read at a glance', 'Late search means all players crowd near the Core']
      }
    };
  }

  /* ---------- graph engine ---------- */
  function finalize(L, spacing) {
    const { nodes, edges } = L.b;
    L.nodes = nodes; L.edges = edges; L.spacing = spacing;
    L.adj = { H: {}, C: {}, B: {} };
    Object.keys(nodes).forEach(id => MODES.forEach(m => { L.adj[m][id] = []; }));
    Object.values(nodes).forEach(n => { n.modes = ''; });
    edges.forEach(e => {
      e.len = polyLen(e.pts);
      e.n = Math.max(1, Math.round(e.len / spacing));
      e.spaces = [];
      for (let k = 1; k < e.n; k++) e.spaces.push(pointAt(e.pts, e.len * k / e.n));
      e.modes = ALLOW[e.type];
      e.elev = !!(e.elev || e.type === 'express');
      MODES.forEach(m => {
        if (!e.modes.includes(m)) return;
        L.adj[m][e.a].push({ to: e.b, e });
        L.adj[m][e.b].push({ to: e.a, e });
      });
      [e.a, e.b].forEach(id => { MODES.forEach(m => { if (e.modes.includes(m) && !nodes[id].modes.includes(m)) nodes[id].modes += m; }); });
    });
    L.gates = Object.values(nodes).filter(n => n.kind === 'gate').sort((a, c) => a.num - c.num).map(n => n.id);
    L.sites = Object.values(nodes).filter(n => n.kind === 'site').sort((a, c) => a.letter < c.letter ? -1 : 1).map(n => n.id);
    return L;
  }

  // Dijkstra over spaces (or px when w is supplied). The Core is a destination only.
  function dijkstra(L, mode, src, w) {
    const ids = Object.keys(L.nodes), distm = {}, prev = {}, count = {}, seen = {};
    ids.forEach(i => { distm[i] = Infinity; count[i] = 0; });
    distm[src] = 0; count[src] = 1;
    for (;;) {
      let u = null, best = Infinity;
      for (const i of ids) if (!seen[i] && distm[i] < best) { best = distm[i]; u = i; }
      if (u === null) break;
      seen[u] = true;
      if (u === 'core') continue;
      for (const { to, e } of L.adj[mode][u]) {
        const nd = best + (w ? w(e) : e.n);
        if (nd < distm[to] - 1e-9) { distm[to] = nd; prev[to] = { from: u, e }; count[to] = count[u]; }
        else if (Math.abs(nd - distm[to]) < 1e-9) count[to] += count[u];
      }
    }
    return { dist: distm, prev, count };
  }
  function stepsTo(res, src, dst) {
    const steps = [];
    let cur = dst;
    if (res.dist[dst] === Infinity) return null;
    while (cur !== src) { const p = res.prev[cur]; steps.unshift({ e: p.e, from: p.from, to: cur }); cur = p.from; }
    return steps;
  }
  function stepPts(steps) {
    const out = [];
    steps.forEach(s => {
      const pts = s.e.a === s.from ? s.e.pts : s.e.pts.slice().reverse();
      out.push.apply(out, out.length ? pts.slice(1) : pts);
    });
    return out;
  }
  function stepSpaces(L, steps) {
    const out = [];
    steps.forEach(s => {
      const sp = s.e.a === s.from ? s.e.spaces : s.e.spaces.slice().reverse();
      out.push.apply(out, sp);
      const n = L.nodes[s.to]; out.push({ x: n.x, y: n.y });
    });
    return out;
  }
  const sumN = steps => steps.reduce((s, st) => s + st.e.n, 0);

  // Route gate -> (site) -> Core for one transport.
  function route(L, mode, gate, site) {
    const r1 = dijkstra(L, mode, gate);
    if (!site) { const st = stepsTo(r1, gate, 'core'); return st && { steps: st, n: sumN(st) }; }
    const a = stepsTo(r1, gate, site);
    const r2 = dijkstra(L, mode, site);
    const c = stepsTo(r2, site, 'core');
    if (!a || !c) return null;
    const steps = a.concat(c);
    return { steps, n: sumN(steps), legs: [sumN(a), sumN(c)] };
  }

  function perms(a) { return a.length <= 1 ? [a] : a.flatMap((x, i) => perms(a.slice(0, i).concat(a.slice(i + 1))).map(p => [x].concat(p))); }

  function analyze(L) {
    const D = {};
    MODES.forEach(m => { D[m] = {}; L.gates.concat(L.sites).forEach(s => { D[m][s] = dijkstra(L, m, s); }); });
    const A = { direct: {}, avgDirect: {}, spread: {}, via: {}, siteAvg: {}, siteSpread: {}, search: {}, turns: {}, turnsSearch: {}, unreachable: [] };
    MODES.forEach(m => {
      A.direct[m] = L.gates.map(g => D[m][g].dist.core);
      A.avgDirect[m] = mean(A.direct[m]);
      A.spread[m] = Math.max.apply(null, A.direct[m]) - Math.min.apply(null, A.direct[m]);
      A.via[m] = L.gates.map((g, gi) => L.sites.map(s => D[m][g].dist[s] + D[m][s].dist.core - A.direct[m][gi]));
      A.siteAvg[m] = L.sites.map((s, si) => mean(A.via[m].map(r => r[si])));
      A.siteSpread[m] = Math.max.apply(null, A.siteAvg[m]) - Math.min.apply(null, A.siteAvg[m]);
      if (A.via[m].some(r => r.some(v => !isFinite(v)))) A.unreachable.push(m);
      // expected extra spaces if the treasure is equally likely at each site and the player searches in the best order
      let bestE = Infinity, bestOrder = null;
      perms(L.sites.map((_, i) => i)).forEach(order => {
        const perGate = L.gates.map((g, gi) => {
          let travelled = 0, prev = g, total = 0;
          order.forEach(si => {
            const s = L.sites[si];
            travelled += D[m][prev].dist[s]; prev = s;
            total += travelled + D[m][s].dist.core;
          });
          return total / order.length - A.direct[m][gi];
        });
        const E = mean(perGate);
        if (E < bestE) { bestE = E; bestOrder = order; }
      });
      A.search[m] = { extra: bestE, order: bestOrder.map(i => L.nodes[L.sites[i]].letter) };
      A.turns[m] = A.avgDirect[m] / AVG_MOVE[m];
      A.turnsSearch[m] = (A.avgDirect[m] + bestE) / AVG_MOVE[m];
    });
    A.ratio = { H: A.avgDirect.H / A.avgDirect.C, B: A.avgDirect.B / A.avgDirect.C };
    A.parity = { H: AVG_MOVE.H / AVG_MOVE.C, B: AVG_MOVE.B / AVG_MOVE.C };
    // chokepoint test: if a bus parks on one narrow road of the car's best route, how much longer is the next-best route?
    const pen = L.gates.map((g, gi) => {
      const st = stepsTo(D.C[g], g, 'core');
      let worst = 0;
      st.filter(x => x.e.type === 'narrow').forEach(x => {
        const d = dijkstra(L, 'C', g, e => (e === x.e ? Infinity : e.n)).dist.core;
        worst = Math.max(worst, d - A.direct.C[gi]);
      });
      return worst;
    });
    A.blockPenalty = mean(pen);
    // halfway line: mean radius of the middle space of each gate's shortest car route
    const rs = L.gates.map(g => {
      const st = stepsTo(D.C[g], g, 'core'), sp = stepSpaces(L, st), p = sp[Math.floor(sp.length / 2)];
      return Math.hypot(p.x - CX, p.y - CY);
    });
    A.halfRadius = mean(rs);
    A.sitesInside = L.sites.every(s => Math.hypot(L.nodes[s].x - CX, L.nodes[s].y - CY) < A.halfRadius);
    // board counts
    const spaces = Object.keys(L.nodes).length - 1 + L.edges.reduce((s, e) => s + e.n - 1, 0);
    const deg = {}; L.edges.forEach(e => { deg[e.a] = (deg[e.a] || 0) + 1; deg[e.b] = (deg[e.b] || 0) + 1; });
    A.counts = {
      spaces, junctions: Object.keys(deg).filter(k => deg[k] >= 3 && L.nodes[k].kind !== 'core').length,
      ped: L.edges.filter(e => e.type === 'ped').length, express: L.edges.filter(e => e.type === 'express').length,
      narrow: L.edges.filter(e => e.type === 'narrow').length
    };
    L.D = D;
    return A;
  }

  const BUILDERS = { A: pinwheel, B: districts, C: honeycomb };
  function build(id, race, opts) {
    const base = BUILDERS[id](opts);
    const L = Object.assign({ id }, base);
    finalize(L, 20);
    const px = L.gates.map(g => dijkstra(L, 'C', g, e => e.len).dist.core);
    finalize(L, mean(px) / race);
    L.pxAvg = mean(px);
    L.analysis = analyze(L);
    return L;
  }

  const API = { build, route, stepPts, stepSpaces, dijkstra, stepsTo, MODES, AVG_MOVE, ALLOW, CX, CY };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.MRR = API;
})(typeof window !== 'undefined' ? window : globalThis);
