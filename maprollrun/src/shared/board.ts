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
/** Round trip from the ring to an access key portal and back, in steps. */
export const PORTAL_COST: Record<Transport, number> = { H: 2, C: 3, B: 4 };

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

/**
 * Neighbours of a space for a mover.
 * `own` is the spoke the mover owns (its Core road), `unlocked` is true once their lap is done and they hold their key.
 * Cars and buses only use the outer ring and, once unlocked, their own spoke.
 */
export function neighbours(id: string, S: number, t: Transport, own: number, unlocked: boolean): Edge[] {
  const p = parse(id);
  const out: Edge[] = [];
  const walker = t === 'H';
  const spokeOk = (i: number) => walker || (i === own && unlocked);
  const coreOk = (i: number) => i === own && unlocked;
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
export function vehicleSpace(id: string, own: number, unlocked: boolean): boolean {
  if (isRing(id)) return true;
  if (!unlocked) return false;
  const p = parse(id);
  if (p.t === 'A' || p.t === 'B' || p.t === 'C') return p.i === own;
  if ((p.t === 'M' || p.t === 'I') && p.k === 0) return p.i === own;
  return p.t === 'CORE';
}

// ----- drawing coordinates (viewBox 1000 x 1000) -----
export const RADII = { outer: 330, foot: 238, inner: 150, core: 62, portal: 392 };
const polar = (r: number, deg: number) => ({ x: 500 + r * Math.cos(((deg - 90) * Math.PI) / 180), y: 500 + r * Math.sin(((deg - 90) * Math.PI) / 180) });

export function coords(id: string, S: number): { x: number; y: number } {
  const p = parse(id);
  const unit = 360 / S; // degrees per spoke
  switch (p.t) {
    case 'R': return polar(RADII.outer, (p.n / 6) * unit);
    case 'A': return polar((RADII.outer + RADII.foot) / 2, p.i * unit);
    case 'B': return polar((RADII.foot + RADII.inner) / 2, p.i * unit);
    case 'C': return polar((RADII.inner + RADII.core) / 2, p.i * unit);
    case 'M': return polar(RADII.foot, (p.i + p.k / 4) * unit);
    case 'I': return polar(RADII.inner, (p.i + p.k / 3) * unit);
    default: return { x: 500, y: 500 };
  }
}
export const portalCoords = (j: number, S: number) => polar(RADII.portal, ((j + 0.5) * 360) / S);
export const spokeAngle = (i: number, S: number) => (i * 360) / S;
export { polar };
