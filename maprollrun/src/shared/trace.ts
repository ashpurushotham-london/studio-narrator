// Matching a finger-drawn line to a legal route. Everything is in board units (the 1000-wide SVG space).
export type Pt = [number, number];

export const TRACE = {
  near: 48, // a space further than this from the drawn line is not on the route
  maxScore: 32, // mean distance between line and route, both ways
  endTol: 42, // the line must finish within about one space of the route's end
  startTol: 80, // and start on the piece
  minLen: 40, // anything shorter is a tap, not a route
  touch: 38, // the line has gone out to a portal if it comes this close to it (the spur is 62 long)
  portalPenalty: 14, // a route that visits a portal the line never went to, or skips one it did go to, is a worse match
};

const d2 = (a: Pt, b: Pt) => Math.hypot(a[0] - b[0], a[1] - b[1]);

function distToSeg(p: Pt, a: Pt, b: Pt): number {
  const dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy;
  if (l2 === 0) return d2(p, a);
  const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l2));
  return Math.hypot(p[0] - (a[0] + t * dx), p[1] - (a[1] + t * dy));
}

export function distToPoly(p: Pt, poly: Pt[]): number {
  if (poly.length === 0) return Infinity;
  if (poly.length === 1) return d2(p, poly[0]);
  let best = Infinity;
  for (let i = 1; i < poly.length; i++) best = Math.min(best, distToSeg(p, poly[i - 1], poly[i]));
  return best;
}

export function polyLen(poly: Pt[]): number {
  let l = 0;
  for (let i = 1; i < poly.length; i++) l += d2(poly[i - 1], poly[i]);
  return l;
}

/** n points spread evenly along the line. */
export function resample(poly: Pt[], n: number): Pt[] {
  const total = polyLen(poly);
  if (poly.length === 0) return [];
  if (poly.length === 1 || total === 0) return Array.from({ length: n }, () => poly[0]);
  const out: Pt[] = [];
  let seg = 1, acc = 0;
  for (let k = 0; k < n; k++) {
    const target = (total * k) / (n - 1);
    while (seg < poly.length - 1 && acc + d2(poly[seg - 1], poly[seg]) < target) { acc += d2(poly[seg - 1], poly[seg]); seg++; }
    const a = poly[seg - 1], b = poly[seg], l = d2(a, b) || 1;
    const t = Math.max(0, Math.min(1, (target - acc) / l));
    out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
  }
  return out;
}

const mean = (xs: number[]) => xs.reduce((s, x) => s + x, 0) / (xs.length || 1);

/** How well a drawn line follows a route: lower is better. Both must cover each other, and the ends must meet. */
export function traceScore(stroke: Pt[], route: Pt[]): { score: number; worst: number; end: number } {
  const a = mean(resample(stroke, 40).map((p) => distToPoly(p, route)));
  const b = mean(resample(route, 40).map((p) => distToPoly(p, stroke)));
  const end = d2(stroke[stroke.length - 1], route[route.length - 1]);
  return { score: a + b + end * 0.5, worst: Math.max(a, b), end };
}

/** If the line runs on past the end of a route, drop the extra: the route is what counts. */
export function trimToEnd(stroke: Pt[], route: Pt[]): Pt[] {
  const end = route[route.length - 1], need = polyLen(route) * 0.7;
  let acc = 0;
  for (let i = 0; i < stroke.length; i++) {
    if (i > 0) acc += d2(stroke[i - 1], stroke[i]);
    if (acc >= need && d2(stroke[i], end) <= 24) return stroke.slice(0, i + 1);
  }
  return stroke;
}

export interface PrefixHit {
  /** the first `k` items of the route that the line follows */
  path: string[];
  k: number;
  score: number;
  /** the line went past the end of this stretch and the extra was ignored */
  trimmed: boolean;
}

/**
 * Which stretch of road does the line follow? Every route starts the same way as others, so each distinct beginning
 * is scored once. The line may end early (the rest of the route is filled in later) or run on past the end of the
 * route (the extra is ignored). Among equally good stretches the longer one wins.
 */
export function bestPrefix(stroke: Pt[], start: Pt, paths: string[][], at: (id: string) => Pt, startId?: string): PrefixHit | null {
  const complete = new Set(paths.map((p) => p.join('>'))); // only a whole route can have an overshoot trimmed
  if (stroke.length < 2) return null;
  // which portals did the finger actually go out to? (a portal visit is a spur off the ring, easy to skim past on a long line)
  const portalIds = new Set<string>();
  for (const p of paths) for (const id of p) if (id[0] === 'P') portalIds.add(id);
  const touched = new Set<string>();
  for (const id of portalIds) if (distToPoly(at(id), stroke) <= TRACE.touch) touched.add(id);
  const memo = new Map<string, PrefixHit | null>();
  const hits: PrefixHit[] = [];
  const cache = new Map<string, Pt>();
  const pt = (id: string) => { let v = cache.get(id); if (!v) { v = at(id); cache.set(id, v); } return v; };
  for (const path of paths) {
    for (let k = 1; k <= path.length; k++) {
      const pre = path.slice(0, k), key = pre.join('>');
      if (memo.has(key)) continue;
      memo.set(key, null);
      const route: Pt[] = [start, ...pre.map(pt)];
      const tip = route[route.length - 1];
      if (distToPoly(tip, stroke) > TRACE.endTol) continue; // the line never gets near where this stretch ends
      let best: PrefixHit | null = null;
      for (const trimmed of [false, true]) {
        const used = trimmed ? trimToEnd(stroke, route) : stroke;
        if (trimmed && (used === stroke || !complete.has(key))) continue;
        const sc = traceScore(used, route);
        if (sc.worst > TRACE.maxScore || sc.end > TRACE.endTol) continue;
        // portals: visit exactly the ones the line went out to (among the ring spaces this stretch passes)
        let adj = 0;
        const has = new Set(pre);
        for (const id of startId ? [startId, ...pre] : pre) {
          if (id[0] === 'P' && !touched.has(id)) adj += TRACE.portalPenalty;
          const m = /^R(\d+)$/.exec(id);
          if (m && Number(m[1]) % 6 === 3) { const pid = `P${(Number(m[1]) - 3) / 6}`; if (touched.has(pid) && !has.has(pid)) adj += TRACE.portalPenalty; }
        }
        const score = sc.score + adj;
        if (!best || score < best.score) best = { path: pre, k, score, trimmed };
      }
      memo.set(key, best);
      if (best) hits.push(best);
    }
  }
  if (hits.length === 0) return null;
  const min = Math.min(...hits.map((h) => h.score));
  // a longer stretch wins unless it is clearly worse
  return hits.filter((h) => h.score <= min + 4).sort((a, b) => b.k - a.k || a.score - b.score)[0];
}
