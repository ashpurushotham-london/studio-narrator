/**
 * The wheel board, as a graph of named spaces.
 *
 *   R<n>      outer ring space n, clockwise, 6 spaces between one spoke and the next
 *   A<i>      spoke i, between the outer ring and the farmland footpath ring
 *   M<i>.<k>  farmland footpath ring: k = 0 is the spoke node, 1..3 are the spaces towards spoke i+1
 *   B<i>      spoke i, between the footpath ring and the inner ring
 *   I<i>.<k>  inner ring: k = 0 is the spoke node, 1..2 are the spaces towards spoke i+1
 *   C<i>      spoke i, between the inner ring and the Core
 *   CORE
 *
 * Distances match the rulebook: 6 outer, 4 footpath, 3 inner, 4 from the outer ring to the inner ring.
 */
export type Transport = 'H' | 'C' | 'B';

export const spokesFor = (players: number) => (players <= 8 ? 8 : 12);
export const ringLen = (S: number) => 6 * S;
/** Outer-ring spaces a player must drive themselves before a lap counts: a semicircle. */
export const halfRing = (S: number) => 3 * S;
/** Round trip from the ring to an access key portal and back, in steps: one step in (to take the key and a card) and one step back out, for every transport. */
export const PORTAL_COST: Record<Transport, number> = { H: 2, C: 2, B: 2 };

export const mod = (a: number, n: number) => ((a % n) + n) % n;

export type Parsed =
  | { t: 'R'; n: number }
  | { t: 'A' | 'B' | 'C'; i: number }
  | { t: 'M' | 'I'; i: number; k: number }
  | { t: 'CORE' };

export function parse(id: string): Parsed {
  if (id === 'CORE') return { t: 'CORE' };
  const t = id[0] as 'R' | 'A' | 'B' | 'C' | 'M' | 'I';
  const rest = id.slice(1);
  if (t === 'R') return { t, n: Number(rest) };
  if (t === 'M' || t === 'I') {
    const [i, k] = rest.split('.').map(Number);
    return { t, i, k };
  }
  return { t, i: Number(rest) };
}

export const ringId = (n: number, S: number) => `R${mod(n, ringLen(S))}`;
export const startSpace = (spoke: number) => `R${6 * spoke}`;
export const portalRingSpace = (j: number) => `R${6 * j + 3}`;

export const isRing = (id: string) => id[0] === 'R';
/** Every start space on the wheel is a home, and homes are safe: nobody can be hit or attacked there, whether or not a player sits at that seat. */
export const isStartSpace = (id: string) => id[0] === 'R' && Number(id.slice(1)) % 6 === 0;
export const isFarmland = (id: string) => id[0] === 'A' || id[0] === 'B' || id[0] === 'M';
export const isFootpathRing = (id: string) => id[0] === 'M';
export const isInnerRing = (id: string) => id[0] === 'I';

/** The spoke a space belongs to, for spoke spaces and nodes. */
export function spokeOf(id: string): number | null {
  const p = parse(id);
  if (p.t === 'A' || p.t === 'B' || p.t === 'C') return p.i;
  if ((p.t === 'M' || p.t === 'I') && p.k === 0) return p.i;
  if (p.t === 'R' && p.n % 6 === 0) return p.n / 6;
  return null;
}

/** Farmland sector (between spokes i and i+1) a space lies in. Spoke spaces belong to the sector after their spoke. */
export function sectorOf(id: string): number | null {
  const p = parse(id);
  if (p.t === 'A' || p.t === 'B') return p.i;
  if (p.t === 'M') return p.i;
  return null;
}

/** Position round the wheel in outer-ring space units, for deciding when halfway has been passed. */
export function angleOf(id: string): number | null {
  const p = parse(id);
  switch (p.t) {
    case 'R': return p.n;
    case 'A': case 'B': case 'C': return 6 * p.i;
    case 'M': return 6 * p.i + 1.5 * p.k;
    case 'I': return 6 * p.i + 2 * p.k;
    default: return null;
  }
}

export const progressOf = (id: string, spoke: number, S: number): number | null => {
  const a = angleOf(id);
  return a == null ? null : mod(a - 6 * spoke, ringLen(S));
};

/** The portals (indices 0..S-1) that open for a player starting on `spoke`: the second half of their lap. */
export function portalsFor(spoke: number, S: number): number[] {
  const out: number[] = [];
  for (let j = 0; j < S; j++) {
    const prog = mod(6 * j + 3 - 6 * spoke, ringLen(S));
    if (prog > halfRing(S)) out.push(j);
  }
  return out.sort((a, b) => mod(a - spoke, S) - mod(b - spoke, S));
}

export interface Edge { to: string; ring?: boolean; }

/** No spoke but the mover's own is open (the default). */
const NO_SPOKES: ReadonlySet<number> = new Set<number>();

/**
 * Neighbours of a space for a mover.
 * `own` is the spoke the mover owns (its Core road), `unlocked` is true once their lap is done and they hold their key.
 * Cars and buses only use the outer ring and, once unlocked, their own spoke.
 */
export function neighbours(id: string, S: number, t: Transport, own: number, unlocked: boolean, ready: ReadonlySet<number> = NO_SPOKES): Edge[] {
  const p = parse(id);
  const out: Edge[] = [];
  const walker = t === 'H';
  // once the mover's own lap and key are done, a spoke is an open road into the Core if it is theirs or if its owner's lap and key are done too
  const open = (i: number) => unlocked && (i === own || ready.has(i));
  const spokeOk = (i: number) => walker || open(i);
  const coreOk = (i: number) => open(i);
  const L = ringLen(S);
  switch (p.t) {
    case 'R':
      out.push({ to: `R${mod(p.n + 1, L)}`, ring: true });
      if (p.n % 6 === 0 && spokeOk(p.n / 6)) out.push({ to: `A${p.n / 6}` });
      break;
    case 'A':
      if (spokeOk(p.i)) { out.push({ to: `M${p.i}.0` }); if (walker) out.push({ to: `R${6 * p.i}` }); }
      break;
    case 'M':
      if (p.k === 0) {
        if (walker) out.push({ to: `M${p.i}.1` });
        if (spokeOk(p.i)) { out.push({ to: `B${p.i}` }); if (walker) out.push({ to: `A${p.i}` }); }
      } else if (walker) out.push({ to: p.k === 3 ? `M${mod(p.i + 1, S)}.0` : `M${p.i}.${p.k + 1}` });
      break;
    case 'B':
      if (spokeOk(p.i)) { out.push({ to: `I${p.i}.0` }); if (walker) out.push({ to: `M${p.i}.0` }); }
      break;
    case 'I':
      if (p.k === 0) {
        if (walker) out.push({ to: `I${p.i}.1` });
        if (coreOk(p.i)) out.push({ to: `C${p.i}` });
        if (walker) out.push({ to: `B${p.i}` });
      } else if (walker) out.push({ to: p.k === 2 ? `I${mod(p.i + 1, S)}.0` : `I${p.i}.${p.k + 1}` });
      break;
    case 'C':
      if (coreOk(p.i)) { out.push({ to: 'CORE' }); if (walker) out.push({ to: `I${p.i}.0` }); }
      break;
    default:
      break;
  }
  return out;
}

/** Can this transport stand on this space at all? Used for the free transport swap. */
export function vehicleSpace(id: string, own: number, unlocked: boolean, ready: ReadonlySet<number> = NO_SPOKES): boolean {
  if (isRing(id)) return true;
  if (!unlocked) return false;
  const p = parse(id);
  const open = (i: number) => i === own || ready.has(i);
  if (p.t === 'A' || p.t === 'B' || p.t === 'C') return open(p.i);
  if ((p.t === 'M' || p.t === 'I') && p.k === 0) return open(p.i);
  return p.t === 'CORE';
}

// ----- drawing coordinates (viewBox 1000 x 1360): a tall octagon with rounded corners, as big as the board allows -----
//
// The ring road is a closed, smooth curve shaped like a tall octagon. Spaces sit at equal distances along it, spoke i at i/S of the way
// round, starting at the middle of the top side and running clockwise. Every other ring is a scaled copy of that curve about the centre,
// so a spoke is a straight line through the centre. Nothing here changes how the board plays, only where things are drawn.
export const BOARD_W = 1000;
export const BOARD_H = 1360;
export const CENTER = { x: 500, y: 680 };
/** The octagon of the outer road: half width, half height, and how much each corner is cut off. */
export const OCT = { a: 395, b: 590, dx: 170, dy: 185, round: 100 };
/** Each ring as a fraction of the outer ring's size. */
export const SCALES = { outer: 1, foot: 0.72, inner: 0.455, core: 0.19 };
/** How far outside the ring road a portal sits. */
export const PORTAL_OFFSET = 60;

type Pt = { x: number; y: number };

const SAMPLES = 1440; // points along the ring road, evenly spaced by distance

/** The outer road's centre line: a tall octagon with smooth corners. */
const ring: { pts: Pt[]; normals: Pt[]; length: number } = (() => {
  const { a, b, dx, dy, round } = OCT;
  const cx = CENTER.x, cy = CENTER.y, tw = a - dx;
  // clockwise from the right end of the top side
  const V: Pt[] = [
    { x: cx + tw, y: cy - b }, { x: cx + a, y: cy - b + dy }, { x: cx + a, y: cy + b - dy }, { x: cx + tw, y: cy + b },
    { x: cx - tw, y: cy + b }, { x: cx - a, y: cy + b - dy }, { x: cx - a, y: cy - b + dy }, { x: cx - tw, y: cy - b },
  ];
  const dense: Pt[] = [];
  const lerp = (p: Pt, q: Pt, t: number): Pt => ({ x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t });
  const back = (v: Pt, from: Pt) => { const d = Math.hypot(from.x - v.x, from.y - v.y); return lerp(v, from, Math.min(0.45, round / d)); };
  V.forEach((v, i) => {
    const prev = V[(i + V.length - 1) % V.length], next = V[(i + 1) % V.length];
    const A = back(v, prev), B = back(v, next);
    for (let k = 0; k <= 24; k++) { // a quadratic curve round the corner
      const t = k / 24, u = 1 - t;
      dense.push({ x: u * u * A.x + 2 * u * t * v.x + t * t * B.x, y: u * u * A.y + 2 * u * t * v.y + t * t * B.y });
    }
  });
  // start at the middle of the top side, which is the point halfway between the last corner and the first
  dense.push(dense[0]);
  const cum = [0];
  for (let i = 1; i < dense.length; i++) cum.push(cum[i - 1] + Math.hypot(dense[i].x - dense[i - 1].x, dense[i].y - dense[i - 1].y));
  const total = cum[cum.length - 1];
  const at = (d: number): Pt => {
    const dd = ((d % total) + total) % total;
    let lo = 0, hi = cum.length - 1;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (cum[m] <= dd) lo = m; else hi = m; }
    const t = (dd - cum[lo]) / Math.max(1e-9, cum[hi] - cum[lo]);
    return lerp(dense[lo], dense[hi], t);
  };
  // the top side's midpoint is half the first straight run before the first corner: find the point at x = centre on the top edge
  const topMid = (() => { for (let i = 1; i < dense.length; i++) if (dense[i - 1].y === cy - b && dense[i].y === cy - b && dense[i - 1].x < cx + 1 && dense[i].x >= cx) return cum[i - 1] + (cx - dense[i - 1].x); return 0; })();
  const pts: Pt[] = [];
  for (let k = 0; k < SAMPLES; k++) pts.push(at(topMid + (k / SAMPLES) * total));
  const normals = pts.map((_, k) => {
    const p0 = pts[(k + SAMPLES - 2) % SAMPLES], p1 = pts[(k + 2) % SAMPLES];
    const tx = p1.x - p0.x, ty = p1.y - p0.y, l = Math.hypot(tx, ty) || 1;
    return { x: ty / l, y: -tx / l }; // to the left of the way of travel is outside, because the road runs clockwise
  });
  return { pts, normals, length: total };
})();
export const RING_LENGTH = ring.length;

const frac = (f: number) => { const g = f - Math.floor(f); return g * SAMPLES; };
/** The ring road's centre line `f` of the way round (0 to 1), plus its outward direction. */
export function ringAt(f: number): Pt & { nx: number; ny: number } {
  const u = frac(f), i = Math.floor(u) % SAMPLES, j = (i + 1) % SAMPLES, t = u - Math.floor(u);
  const p = ring.pts[i], q = ring.pts[j], n = ring.normals[i], m = ring.normals[j];
  const nx = n.x + (m.x - n.x) * t, ny = n.y + (m.y - n.y) * t, l = Math.hypot(nx, ny) || 1;
  return { x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t, nx: nx / l, ny: ny / l };
}
/** A point on the ring of size `k` (1 is the outer road) `f` of the way round. */
export function warp(k: number, f: number): Pt {
  const p = ringAt(f);
  return { x: CENTER.x + (p.x - CENTER.x) * k, y: CENTER.y + (p.y - CENTER.y) * k };
}
/** A point `d` units outside (or, if negative, inside) the outer road. */
export function outside(d: number, f: number): Pt {
  const p = ringAt(f);
  return { x: p.x + p.nx * d, y: p.y + p.ny * d };
}
/** The way a piece faces at that point of the ring road, in degrees (0 is to the right, clockwise). */
export function ringHeading(f: number): number {
  const a = ringAt(f - 0.002), b = ringAt(f + 0.002);
  return (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI;
}

const poly = (pts: Pt[], close = false) => pts.map((p, i) => `${i ? 'L' : 'M'}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join('') + (close ? 'Z' : '');
/** The whole ring of size `k` as a closed path. */
export const ringPath = (k: number) => poly(Array.from({ length: 360 }, (_, i) => warp(k, i / 360)), true);
/** The same curve pushed `d` units outside the outer road. */
export const outsidePath = (d: number) => poly(Array.from({ length: 360 }, (_, i) => outside(d, i / 360)), true);
/** A strip of ground between two rings, from `f0` to `f1` of the way round. */
export function bandPath(f0: number, f1: number, k0: number, k1: number, steps = 14): string {
  const outer: Pt[] = [], inner: Pt[] = [];
  for (let i = 0; i <= steps; i++) { const f = f0 + ((f1 - f0) * i) / steps; outer.push(warp(k1, f)); inner.push(warp(k0, f)); }
  return poly([...outer, ...inner.reverse()], true);
}

export function coords(id: string, S: number): Pt {
  const p = parse(id);
  switch (p.t) {
    case 'R': return warp(SCALES.outer, p.n / (6 * S));
    case 'A': return warp((SCALES.outer + SCALES.foot) / 2, p.i / S);
    case 'B': return warp((SCALES.foot + SCALES.inner) / 2, p.i / S);
    case 'C': return warp((SCALES.inner + SCALES.core) / 2, p.i / S);
    case 'M': return warp(SCALES.foot, (p.i + p.k / 4) / S);
    case 'I': return warp(SCALES.inner, (p.i + p.k / 3) / S);
    default: return { ...CENTER };
  }
}
export const portalCoords = (j: number, S: number) => outside(PORTAL_OFFSET, (j + 0.5) / S);
/** How far round the board spoke `i` is (0 to 1). */
export const spokeF = (i: number, S: number) => i / S;
