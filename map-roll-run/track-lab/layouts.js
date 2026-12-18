/*
 * Map, Roll & Run: track lab v2 (lap rules)
 *
 * Rules modelled here:
 *  - Every player runs ONE full revolution of the outer ring (clockwise, one way) and must finish it
 *    back on their own start node. The ring is the same length for everyone.
 *  - Access key portals appear only after the player passes the halfway line (180 degrees round from their start).
 *    One of the player's candidate spots holds the access key. Searching in order, finding it early is cheaper.
 *  - Only after the lap is complete does the player's own spoke open to every transport and lead to the Core.
 *    Before that the spoke is a footpath (humans only), and other players' spokes always are.
 *  - Shortcuts: inner-ring semicircle via connectors (A), spiral arms (B), lake causeways and footbridges (C).
 *
 * State for route search: (node, halfPassed, lapDone, innerRingUsed, spotsFoundInOrder).
 */
(function (root) {
  'use strict';

  const CX = 500, CY = 500;
  const MODES = ['H', 'C', 'B'];
  const ALLOW = { main: 'HCB', twolane: 'HCB', narrow: 'HCB', express: 'CB', ped: 'H' };
  // Average movement per turn: human 2d6 summed, car 3d6 summed, bus best two of 3d6.
  // Access-key portal: spaces used for the round trip ring -> portal -> ring, by transport
  const PORTAL_RT = { H: 2, C: 3, B: 4 };
  const AVG_MOVE = { H: 3.5, C: 7, B: 161 / 36 };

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
      key: 'A', name: 'Two rings', tagline: 'Ring road for everyone, an inner footpath ring for walkers, and a marsh belt between.',
      layout: 'Up to twelve start gates on the corners and sides of a square board. Everyone runs one clockwise lap of the outer ring road. Inside it sit farmland, a marsh belt, an inner footpath ring, a lake and the Core. Each start has its own spoke to the Core: a footpath until its owner finishes the lap, then a wide road for every transport.',
      shortcuts: 'Shortcuts are for walkers only. Twelve footpath connectors cross the belt, and a walker can step onto the inner ring, ride up to a semicircle, and step back out. Cars and buses stay on the faster ring road. A boardwalk ring sits above the marsh as a second, slower way through.',
      treasure: 'Spots hang off the outside of the ring. Once you pass the halfway line your candidate spots appear, and finding the access key at the first one is the quick finish.',
      strengths: ['Your sketch, with a real reason for walkers to cut through', 'Marsh cards give other players a way to disturb walkers', 'The boardwalk gives a flooded walker somewhere to go'],
      risks: ['With twelve connectors a one-cell flood rarely hurts much, so card strength matters', 'Shortcuts alone do not close the speed gap between walker and car']
    },
    B: {
      key: 'B', name: 'Pinwheel rings', tagline: 'The same two rings, joined by one-way spiral arms for walkers.',
      layout: 'The same lap, belt and marsh as option A, but the two rings are joined only by spiral arms. A walker goes in along one arm, rides the inner ring, and leaves along a later arm.',
      shortcuts: 'The arms lean forward and count toward the shortcut limit, so a whole shortcut, arms included, skips at most a semicircle of the outer ring. Cars and buses cannot use the arms or the inner ring.',
      treasure: 'Same outward spots as option A, so you can compare the shortcuts without changing the search.',
      strengths: ['Shortcuts have a direction, so walker traffic flows one way', 'Long arms cross the marsh, so floods bite harder here', 'Looks different from A on the same rules'],
      risks: ['Fewer entry points, so alternate gates differ slightly at long laps', 'No boardwalk: a flooded arm has no easy way round']
    }
  };

  /* ---------- ring boards ---------- */
  function ringBoard(v, o) {
    const b = Builder();
    const Ro = 345, Ri = 160, Rm = 252, Rc = 66, bw = v === 'A' && o.boardwalk !== false;
    const BELT = { r0: Rm - 36, r1: Rm + 36 };
    const SP = Ro * (Math.PI / 12) / o.k;                      // outer ring space spacing, px
    const gateNode = m => 'G' + m, startNode = m => 'O' + (2 * m + 1);
    for (let i = 0; i < 24; i++) b.node('O' + i, polar(Ro, 15 * i), 'ring', { ang: 15 * i, ring: 'o', i });
    for (let i = 0; i < 24; i += (v === 'A' ? 2 : 1)) b.node('I' + i, polar(Ri, 15 * i), 'ring', { ang: 15 * i, ring: 'i', i });
    if (v === 'A') for (let i = 0; i < 24; i += 2) b.node('M' + i, polar(Rm, 15 * i), 'ring', { ang: 15 * i, ring: 'm', i });
    b.node('core', { x: CX, y: CY }, 'core');
    // gates on the corners and sides; side lanes wind so every approach has the same length
    for (let m = 0; m < 12; m++) {
      const a = 15 + 30 * m, corner = m % 3 === 1, rg = corner ? 522 : 458;
      b.node(gateNode(m), polar(rg, a), 'gate', { ang: a, m, num: m + 1, corner });
      b.edge(gateNode(m), startNode(m), 'main', lane(polar(rg, a), polar(Ro, a), 522 - Ro, 1.5), { kind: 'gate' });
    }
    // outer ring road, one way, with card / hazard / boost spaces
    for (let i = 0; i < 24; i++) {
      const marks = {}, n = o.k, mid = Math.floor((n - 1) / 2);
      if (n >= 2) { if (i % 4 === 0) marks[mid] = 'card'; else if (i % 4 === 2) marks[mid] = 'hazard'; else if (i % 8 === 5) marks[0] = 'boost'; }
      b.edge('O' + i, 'O' + (i + 1) % 24, 'twolane', arc(Ro, 15 * i, 15 * i + 15), { oneway: true, ring: 'o', marks, arrow: i % 2 === 1 });
    }
    // inner footpath ring (walkers only), one way
    if (v === 'A') {
      for (let k = 0; k < 12; k++) b.edge('I' + 2 * k, 'I' + (2 * k + 2) % 24, 'ped', arc(Ri, 30 * k, 30 * k + 30), { oneway: true, ring: 'i', units: 2, nFix: 2, sc: true, marks: k % 4 === 1 ? { 0: 'hazard' } : k % 4 === 3 ? { 0: 'card' } : {}, arrow: k % 3 === 1 });
    } else {
      for (let i = 0; i < 24; i++) b.edge('I' + i, 'I' + (i + 1) % 24, 'ped', arc(Ri, 15 * i, 15 * i + 15), { oneway: true, ring: 'i', units: 1, nFix: 1, sc: true, arrow: i % 4 === 2 });
    }
    // access key spurs, outside the ring
    for (let k = 0; k < 12; k++) {
      b.node('T' + k, polar(Ro + 54, 30 * k), 'tip', { ang: 30 * k, k });
      b.edge('O' + 2 * k, 'T' + k, 'main', null, { kind: 'spur' });
    }
    // spokes: straight start to Core. Only the owner, and only after the lap, may use it.
    for (let m = 0; m < 12; m++) b.edge(startNode(m), 'core', 'main', [polar(Ro, 15 + 30 * m), polar(Rc, 15 + 30 * m)], { core: true, owner: m, oneway: true, free: true, raised: true });
    if (v === 'A') {
      for (let k = 0; k < 12; k++) {
        const a = 30 * k;
        b.edge('O' + 2 * k, 'M' + 2 * k, 'ped', [polar(Ro, a), polar(Rm, a)], { sc: true, conn: true, marks: { 1: k % 2 ? 'card' : 'hazard' } });
        b.edge('M' + 2 * k, 'I' + 2 * k, 'ped', [polar(Rm, a), polar(Ri, a)], { sc: true, conn: true, marks: k % 3 === 0 ? { 0: 'boost' } : {} });
        if (bw) b.edge('M' + 2 * k, 'M' + (2 * k + 2) % 24, 'ped', arc(Rm, a, a + 30), { sc: true, boardwalk: true, raised: true, units: 2, ring: 'm', marks: { 1: k % 2 ? 'hazard' : 'card' } });
      }
    } else {
      for (let j = 0; j < 6; j++) {
        b.edge('O' + 4 * j, 'I' + (4 * j + 2) % 24, 'ped', spiral(Ro, 60 * j, Ri, 60 * j + 30), { sc: true, oneway: true, arm: true, units: 2, arrow: true, marks: { 3: 'hazard' } });
        b.edge('I' + (4 * j + 4) % 24, 'O' + (4 * j + 6) % 24, 'ped', spiral(Ri, 60 * j + 60, Ro, 60 * j + 90), { sc: true, oneway: true, arm: true, units: 2, arrow: true, marks: { 3: 'card' } });
      }
    }
    // decor: farm strips either side of the marsh belt, lake, island, ponds, forests, gate pads, corner bases
    const dec = [{ t: 'rect', x: 6, y: 6, w: 988, h: 988, rx: 36, f: 'ground' }];
    const sector = (r0, r1, a0, a1) => { const p = polar(r0, a0), q = polar(r1, a0), s = polar(r1, a1), t = polar(r0, a1); return `M${p.x.toFixed(1)} ${p.y.toFixed(1)}L${q.x.toFixed(1)} ${q.y.toFixed(1)}A${r1} ${r1} 0 0 1 ${s.x.toFixed(1)} ${s.y.toFixed(1)}L${t.x.toFixed(1)} ${t.y.toFixed(1)}A${r0} ${r0} 0 0 0 ${p.x.toFixed(1)} ${p.y.toFixed(1)}Z`; };
    for (let i = 0; i < 24; i++) {
      dec.push({ t: 'path', d: sector(BELT.r1 + 6, Ro - 16, 15 * i + 3.4, 15 * i + 11.6), f: 'crop' + (1 + (i * 5) % 4) });
      dec.push({ t: 'path', d: sector(Ri + 16, BELT.r0 - 6, 15 * i + 3.4, 15 * i + 11.6), f: 'crop' + (1 + (i * 3) % 4) });
    }
    dec.push({ t: 'circle', x: CX, y: CY, r: Ri - 12, f: 'water' });
    dec.push({ t: 'circle', x: CX, y: CY, r: Rc + 16, f: 'island' });
    for (let k = 0; k < 4; k++) { const p = polar(455, 90 * k); dec.push({ t: 'ellipse', x: p.x, y: p.y, rx: 34, ry: 20, rot: 90 * k + 90, f: 'water' }); }
    for (let k = 0; k < 12; k++) {
      const a = 30 * k + 22.5, p = polar(452, a);
      dec.push({ t: 'circle', x: p.x, y: p.y, r: 15, f: 'forest' }, { t: 'circle', x: p.x + 14, y: p.y - 9, r: 11, f: 'forest' });
    }
    for (let m = 0; m < 12; m++) { const p = polar(m % 3 === 1 ? 535 : 466, 15 + 30 * m); dec.push({ t: 'circle', x: p.x, y: p.y, r: 27, f: 'pad' }); }
    for (let j = 0; j < 4; j++) { const p = polar(690, 45 + 90 * j); dec.push({ t: 'tri', x: p.x, y: p.y, rot: 45 + 90 * j, f: 'base' }); }
    return { b, decor: dec, coreR: Rc, belt: { r0: BELT.r0, r1: BELT.r1, n: 12, off: -15 }, ringR: { Ro, Ri, Rm }, spacing: SP, meta: META[v], variant: v, boardwalk: bw, innerUnits: 24 };
  }

  /* ---------- the wheel, as drawn: S spokes, S access key portals, one inner ring, a footpath ring in the farmland ---------- */
  META.W = {
    key: 'W', name: 'Your wheel', tagline: 'Eight spokes, one outer lap of 48 spaces, a farmland footpath ring and an inner ring.',
    layout: 'The board as you drew it. Up to eight players start at the ends of eight spokes, and the outer ring road is 48 spaces. With nine to twelve players it grows to twelve spokes and 72 spaces. Inside it sit farmland with a footpath ring, the inner ring road, a lake, and the Core. Access key portals hang outside the ring between the spokes.',
    shortcuts: 'A lap ends back at your own start on the outer ring, and at least a semicircle of it must have been driven on the outer ring. Footpaths, spokes and the inner ring never count towards that. A walker may leave the outer ring at any time by a spoke, ride the inner ring or the farmland footpath, and come out by another spoke. Cars and buses cannot. Walkers may use the spokes of other players to dodge or cut across, but never to reach the Core: only your own spoke goes in, and it opens to every transport once you have finished the lap and found your access key.',
    treasure: 'Each player has one hidden access key, in one of the portals they pass after halfway. They search them in order or gamble, and cannot enter the Core without it. A visit from the ring to a portal and back uses 2 spaces for a walker, 3 for a car and 4 for a bus.',
    strengths: ['Every player is identical by symmetry, so no gate is luckier', 'Eight spokes double as shortcuts and the road to the Core', 'Marsh and flood attacks have clear places to land'],
    risks: ['A walker rolls one die, so even a good shortcut leaves them far slower than a car', 'Spokes are the only crossings, so a walker has few alternatives to a blocked spoke']
  };
  function wheelBoard(o) {
    const S = o.S, b = Builder(), unit = 360 / S;
    const Ro = 345, Ri = 160, Rm = 252, Rc = 66, BELT = { r0: Rm - 36, r1: Rm + 36, n: S, off: 0 };
    const SP = Ro * (Math.PI / S) / 3, IN = o.innerN || 3, SN = o.spokeN || 2;
    for (let j = 0; j < 2 * S; j++) b.node('O' + j, polar(Ro, j * unit / 2), 'ring', { ang: j * unit / 2, ring: 'o', i: j });
    for (let i = 0; i < S; i++) {
      b.node('I' + i, polar(Ri, i * unit), 'ring', { ang: i * unit, ring: 'i', i });
      b.node('M' + i, polar(Rm, i * unit), 'ring', { ang: i * unit, ring: 'm', i });
      b.node('G' + i, polar(Ro + 70, i * unit), 'gate', { ang: i * unit, m: i, num: i + 1, corner: i % 2 === 1 });
      b.node('T' + i, polar(Ro + 66, (i + 0.5) * unit), 'tip', { ang: (i + 0.5) * unit, k: i });
    }
    b.node('core', { x: CX, y: CY }, 'core');
    for (let i = 0; i < S; i++) b.edge('G' + i, 'O' + 2 * i, 'main', null, { kind: 'gate', nFix: 2 });
    for (let j = 0; j < 2 * S; j++) {
      const marks = {};
      if (j % 4 === 0) marks[1] = 'card'; else if (j % 4 === 2) marks[1] = 'hazard'; else if (j % 8 === 5) marks[0] = 'boost';
      b.edge('O' + j, 'O' + (j + 1) % (2 * S), 'twolane', arc(Ro, j * unit / 2, j * unit / 2 + unit / 2), { oneway: true, ring: 'o', nFix: 3, marks, arrow: j % 2 === 1 });
    }
    for (let i = 0; i < S; i++) {
      b.edge('O' + (2 * i + 1), 'T' + i, 'main', null, { kind: 'spur', nFix: 2 });
      b.edge('I' + i, 'I' + (i + 1) % S, 'ped', arc(Ri, i * unit, i * unit + unit), { oneway: true, ring: 'i', nFix: IN, units: IN, sc: true, marks: IN > 1 ? (i % 2 ? { 1: 'card' } : { 1: 'hazard' }) : {}, arrow: i % 2 === 0 });
      b.edge('M' + i, 'M' + (i + 1) % S, 'ped', arc(Rm, i * unit, i * unit + unit), { oneway: true, ring: 'm', nFix: 4, units: 4, sc: true, wetCell: i, marks: i % 2 ? { 1: 'hazard' } : { 1: 'card' } });
      const a = i * unit;
      b.edge('O' + 2 * i, 'M' + i, 'ped', [polar(Ro, a), polar(Rm, a)], { sc: true, spoke: true, owner: i, nFix: SN });
      b.edge('M' + i, 'I' + i, 'ped', [polar(Rm, a), polar(Ri, a)], { sc: true, spoke: true, owner: i, nFix: SN, marks: { 0: i % 2 ? 'boost' : 'card' } });
      b.edge('I' + i, 'core', 'main', [polar(Ri, a), polar(Rc, a)], { core: true, owner: i, oneway: true, free: true, raised: true, floodOwner: i, nFix: SN });
    }
    const dec = [{ t: 'rect', x: 6, y: 6, w: 988, h: 988, rx: 36, f: 'ground' }];
    const sector = (r0, r1, a0, a1) => { const p = polar(r0, a0), q = polar(r1, a0), s = polar(r1, a1), t = polar(r0, a1); return `M${p.x.toFixed(1)} ${p.y.toFixed(1)}L${q.x.toFixed(1)} ${q.y.toFixed(1)}A${r1} ${r1} 0 0 1 ${s.x.toFixed(1)} ${s.y.toFixed(1)}L${t.x.toFixed(1)} ${t.y.toFixed(1)}A${r0} ${r0} 0 0 0 ${p.x.toFixed(1)} ${p.y.toFixed(1)}Z`; };
    const half = unit / 2;
    for (let j = 0; j < 2 * S; j++) {
      dec.push({ t: 'path', d: sector(BELT.r1 + 6, Ro - 16, j * half + half * 0.22, j * half + half * 0.78), f: 'crop' + (1 + (j * 5) % 4) });
      dec.push({ t: 'path', d: sector(Ri + 16, BELT.r0 - 6, j * half + half * 0.22, j * half + half * 0.78), f: 'crop' + (1 + (j * 3) % 4) });
    }
    dec.push({ t: 'circle', x: CX, y: CY, r: Ri - 12, f: 'water' });
    dec.push({ t: 'circle', x: CX, y: CY, r: Rc + 16, f: 'island' });
    for (let k = 0; k < 2 * S; k++) {
      const p = polar(462, (k + 0.5) * half);
      dec.push({ t: 'circle', x: p.x, y: p.y, r: 15, f: 'forest' }, { t: 'circle', x: p.x + 14, y: p.y - 9, r: 11, f: 'forest' });
    }
    for (let i = 0; i < S; i++) { const p = polar(Ro + 78, i * unit); dec.push({ t: 'circle', x: p.x, y: p.y, r: 27, f: 'pad' }); }
    for (let j = 0; j < 4; j++) { const p = polar(690, 45 + 90 * j); dec.push({ t: 'tri', x: p.x, y: p.y, rot: 45 + 90 * j, f: 'base' }); }
    return { b, decor: dec, coreR: Rc, belt: BELT, ringR: { Ro, Ri, Rm }, spacing: SP, meta: META.W, variant: 'W', S, boardwalk: false, innerUnits: 3 * S };
  }

  /* ---------- graph, route search ---------- */
  function finalize(L, spacing) {
    const { nodes, edges } = L.b;
    L.nodes = nodes; L.edges = edges; L.spacing = spacing;
    edges.forEach(e => { e.marks = {}; }); // no card, hazard or boost spaces: cards come from the opening hand and portals
    L.nodeList = Object.keys(nodes); L.nIdx = {}; L.nodeList.forEach((id, i) => { L.nIdx[id] = i; });
    L.out = L.nodeList.map(() => []);
    L.arrows = [];
    edges.forEach(e => {
      e.len = polyLen(e.pts);
      e.n = e.nFix || Math.max(1, Math.round(e.len / spacing));
      e.mud = null;
      if (!e.raised && !e.core && L.variant !== 'W') {
        const m = []; let any = false;
        for (let k = 1; k <= e.n; k++) {
          const q = pointAt(e.pts, e.len * k / e.n), r = Math.hypot(q.x - CX, q.y - CY);
          if (r >= L.belt.r0 && r <= L.belt.r1) { m.push(mod(Math.round(mod(Math.atan2(q.y - CY, q.x - CX) * 180 / Math.PI, 360) / 30), 12)); any = true; } else m.push(-1);
        }
        if (any) e.mud = m;
      }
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
    if (L.variant === 'W') { for (let j = 0; j < n; j++) out.push('T' + mod(m + Math.ceil(L.S / 2) + j, L.S)); return out; }
    for (let j = 0; j < n; j++) out.push('T' + mod(m + 7 + Math.round(j * 6 / n), 12));
    return out;
  }

  function solve(L, mode, m, o) {
    o = o || {};
    if (L.lapN == null) L.lapN = L.edges.filter(e => e.ring === 'o').reduce((t, e) => t + e.n, 0);
    // a lap needs at least (1 - skip) of the outer ring driven; the rest may be skipped by walker shortcuts
    const need = o.plain ? L.lapN : Math.ceil((1 - L.opts.capFrac) * L.lapN - 1e-9), cands = o.cands || candidates(L, m, L.opts.spots), C = cands.length;
    const N = L.nodeList.length, W = need + 1, Q = C + 1;
    const enc = (n, h, l, inn, c) => ((((n * 2 + h) * 2 + l) * W + inn) * Q + c);
    const size = N * 2 * 2 * W * Q;
    const dist = new Float64Array(size).fill(Infinity), prev = new Int32Array(size).fill(-1), pedge = new Int32Array(size).fill(-1);
    const startId = L.variant === 'W' ? 'O' + 2 * m : 'O' + (2 * m + 1), startIdx = L.nIdx[startId], gateIdx = L.nIdx['G' + m], coreIdx = L.nIdx.core;
    const sAng = L.nodes['G' + m].ang;
    const pAng = n => { const a = L.nodes[L.nodeList[n]].ang; return a == null ? null : mod(a - sAng, 360); };
    const candIdx = {}; cands.forEach((id, j) => { candIdx[L.nIdx[id]] = j; });
    const mset = new Set(o.marsh || []), fset = new Set(o.flood || []), cost = L.edges.map(e => e.kind === 'spur' ? PORTAL_RT[mode] / 2 : e.n + (e.mud && mset.size ? 3 * e.mud.filter(c => c >= 0 && mset.has(c)).length : 0) + (e.wetCell != null && mset.has(e.wetCell) ? 4 : 0) + (e.floodOwner != null && fset.has(e.floodOwner) ? 4 : 0));
    const fromIdx = o.from ? L.nIdx[o.from] : gateIdx, inn0 = o.from ? need : 0, fh = o.from && pAng(fromIdx) != null && pAng(fromIdx) >= 180 ? 1 : 0;
    const heap = new Heap(), s0 = enc(fromIdx, fh, 0, inn0, 0);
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
        let inn2 = inn; if (e.ring === 'o') inn2 = Math.min(need, inn + e.n);
        const v = ent.to, pu = pAng(n), pv = pAng(v);
        let h2 = h; if (!h && pu != null && pv != null && pu < 180 && pv >= 180 && pv - pu < 180) h2 = 1;
        let l2 = l; if (inn2 >= need && v === startIdx && e.ring === 'o') l2 = 1; // lap: back at your own start on the outer ring, with at least `need` outer spaces travelled
        let c2 = c; if (h2 && candIdx[v] === c) c2 = c + 1;
        const ns = enc(v, h2, l2, inn2, c2), nd = d + cost[e.id];
        if (nd < dist[ns]) { dist[ns] = nd; prev[ns] = s; pedge[ns] = e.id * 2 + (ent.fwd ? 0 : 1); heap.push(nd, ns); }
      }
    }
    return { dist, prev, pedge, enc, dims: { N, W, Q, coreIdx }, cands, m };
  }
  // cheapest finish needing at least `need` spots found in order (0 = no access key needed)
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
  // route for a player at gate m with the access key at spot `spot` (1-based) or no access key (0)
  function route(L, mode, m, spot, marsh, flood) {
    const res = solve(L, mode, m, { marsh, flood });
    const f = finish(L, res, spot || 0);
    if (!isFinite(f.n)) return null;
    return { n: f.n, steps: stepsOf(L, res, f.state), cands: res.cands };
  }

  function analyze(L) {
    const A = { gates: [0, 1], direct: {}, plain: {}, spot: {}, extra: {}, turns: {}, turnsSearch: {}, spread: 0 };
    const n = L.opts.spots;
    MODES.forEach(mode => {
      const per = A.gates.map(m => {
        const res = solve(L, mode, m), plain = solve(L, mode, m, { plain: true });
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
    const cnt = t => L.edges.reduce((s, e) => s + Object.values(e.marks || {}).filter(x => x === t).length, 0);
    const lap = outerE.reduce((s, e) => s + e.n, 0);
    A.counts = {
      lap, perPlayer12: lap / 12, perPlayer2: lap / 2,
      junctions: Object.keys(deg).filter(k => deg[k] >= 3 && L.nodes[k].kind !== 'core' && L.nodes[k].kind !== 'gate').length,
      ped: L.edges.filter(e => e.type === 'ped').length, narrow: L.edges.filter(e => e.type === 'narrow').length,
      card: cnt('card'), hazard: cnt('hazard'), boost: cnt('boost')
    };
    if (L.variant === 'W') {
      A.marsh = {}; A.marshMid = {};
      [1, 3].forEach(size => {
        const ex = [], em = [];
        for (let c = 0; c < L.S; c++) {
          const cells = []; for (let j = 0; j < size; j++) cells.push(mod(c - Math.floor((size - 1) / 2) + j, L.S));
          ex.push(finish(L, solve(L, 'H', 0, { marsh: cells }), 0).n - A.direct.H);
          if (c >= L.S / 2) em.push(finish(L, solve(L, 'H', 0, { from: 'M' + c, marsh: cells }), 0).n - finish(L, solve(L, 'H', 0, { from: 'M' + c }), 0).n);
        }
        A.marsh[size] = { max: Math.max.apply(null, ex), mean: mean(ex), hit: ex.filter(v => v > 0).length };
        A.marshMid[size] = { max: Math.max.apply(null, em), mean: mean(em) };
      });
      A.flood = { H: finish(L, solve(L, 'H', 0, { flood: [0] }), 0).n - A.direct.H, C: finish(L, solve(L, 'C', 0, { flood: [0] }), 0).n - A.direct.C };
      return A;
    }
    // marsh: a card lands as the walker reaches the crossing they were about to use.
    // Extra spaces to the Core compared with the same moment on a dry board, for every crossing.
    A.marsh = {};
    [1, 3].forEach(size => {
      const ex = [];
      for (let k = 0; k < 12; k++) {
        const cells = []; for (let j = 0; j < size; j++) cells.push(mod(k - (size - 1) / 2 + j, 12));
        const from = 'O' + 2 * k;
        ex.push(finish(L, solve(L, 'H', 0, { from, marsh: cells }), 0).n - finish(L, solve(L, 'H', 0, { from }), 0).n);
      }
      A.marsh[size] = { max: Math.max.apply(null, ex), mean: mean(ex), hit: ex.filter(v => v > 0).length };
    });
    if (L.variant === 'A') {
      A.marshMid = {};
      [1, 3].forEach(size => {
        const ex = [];
        for (let k = 0; k < 12; k++) {
          const cells = []; for (let j = 0; j < size; j++) cells.push(mod(k - (size - 1) / 2 + j, 12));
          const from = 'M' + 2 * k;
          ex.push(finish(L, solve(L, 'H', 0, { from, marsh: cells }), 0).n - finish(L, solve(L, 'H', 0, { from }), 0).n);
        }
        A.marshMid[size] = { max: Math.max.apply(null, ex), mean: mean(ex) };
      });
    }
    return A;
  }

  function activeGates(N, S) {
    const out = [];
    if (S) { for (let i = 0; i < N; i++) out.push(Math.round(i * S / N) % S); return out; }
    for (let i = 0; i < N; i++) out.push((1 + Math.round(i * 12 / N)) % 12);
    return out;
  }

  const LAPK = { short: 2, standard: 3, long: 4 };
  function build(id, opts) {
    opts = Object.assign({ k: 2, spots: 4, S: 8, capFrac: 0.5 }, opts || {});
    const L = id === 'W' ? wheelBoard(opts) : ringBoard(id, opts);
    L.opts = opts;
    finalize(L, L.spacing);
    L.analysis = analyze(L);
    return L;
  }

  const API = { PORTAL_RT, build, route, solve, finish, stepsOf, stepPts, stepSpaces, candidates, activeGates, MODES, AVG_MOVE, LAPK, polar, CX, CY };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.MRR = API;
})(typeof window !== 'undefined' ? window : globalThis);
