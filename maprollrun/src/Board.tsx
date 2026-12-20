import { useEffect, useMemo, useRef, useState } from 'react';
import { RADII, coords, portalCoords, portalRingSpace, polar, ringLen, spokeAngle } from './shared/board';
import type { BlockerView, Plan, PublicPlayer } from './shared/types';
import type { Burst, CardFx, MoveAnim } from './useGameEvents';
import { color } from './palette';
import { Pieces } from './Pieces';

interface Props {
  S: number;
  players: PublicPlayer[];
  youId: string;
  portals: number[]; // portals that open for you
  visited: number[];
  keyFound: boolean;
  plans?: Plan[];
  visible?: number[]; // indices of plans to draw
  sel?: number | null;
  onPick?: (planIndex: number) => void;
  blockers?: BlockerView[];
  turnId?: string | null;
  bursts?: Burst[];
  /** portals whose key has been found, and by whom: everyone sees these */
  spent?: { portal: number; by: string }[];
  /** moves to play out: pieces drive along the roads */
  anims?: MoveAnim[];
  /** cards that just landed, for their effects on the board */
  cardFx?: CardFx[];
  /** while true a finger or mouse can draw a route on the board */
  drawing?: boolean;
  /** how the drawn line was judged: allowed (green), not allowed (red), or not yet (yellow) */
  verdict?: 'ok' | 'bad' | null;
  onStroke?: (points: [number, number][]) => void;
  /** the line so far, while the finger is still down */
  onLive?: (points: [number, number][]) => void;
  /** the stretch of road the drawn line is following right now, drawn as a green ghost under the finger */
  ghost?: string[];
}

const BASE = [76, 76, 848, 848];
const pos = (id: string, S: number) => (id[0] === 'P' ? portalCoords(Number(id.slice(1)), S) : coords(id, S));

function seeded(seed: number) {
  let a = seed >>> 0;
  return () => { a = (Math.imul(a, 1664525) + 1013904223) >>> 0; return a / 4294967296; };
}

/** The window of the board that shows a move: where you are, where you could end up and a little around it. */
function fit(points: { x: number; y: number }[]): number[] {
  if (!points.length) return BASE;
  const xs = points.map((p) => p.x), ys = points.map((p) => p.y);
  const pad = 105;
  const minx = Math.min(...xs) - pad, maxx = Math.max(...xs) + pad, miny = Math.min(...ys) - pad, maxy = Math.max(...ys) + pad;
  const size = Math.min(848, Math.max(maxx - minx, maxy - miny, 330));
  const cx = (minx + maxx) / 2, cy = (miny + maxy) / 2;
  const x = Math.min(Math.max(cx - size / 2, 76), 924 - size);
  const y = Math.min(Math.max(cy - size / 2, 76), 924 - size);
  return [x, y, size, size];
}

function useViewBox(target: number[]) {
  const key = target.map((n) => Math.round(n)).join(',');
  const [vb, setVb] = useState(target);
  const cur = useRef(target);
  useEffect(() => {
    const from = cur.current, to = key.split(',').map(Number);
    const t0 = performance.now();
    let raf = 0;
    const step = (t: number) => {
      const k = Math.min(1, (t - t0) / 560);
      const e = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
      const v = from.map((a, i) => a + (to[i] - a) * e);
      cur.current = v;
      setVb(v);
      if (k < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [key]);
  return vb;
}

function Tree({ x, y, r, tone }: { x: number; y: number; r: number; tone: number }) {
  const dark = ['#2c7a3a', '#2f8541', '#27703a'][tone % 3], mid = ['#3f9d4a', '#46a84f', '#3a9246'][tone % 3], light = ['#6cc66a', '#79d070', '#62bb62'][tone % 3];
  return (
    <g transform={`translate(${x} ${y})`}>
      <ellipse cx="0" cy={r * 0.95} rx={r * 0.95} ry={r * 0.32} fill="#000" opacity=".2" />
      <rect x={-r * 0.14} y={r * 0.25} width={r * 0.28} height={r * 0.75} rx={r * 0.06} fill="#7a5230" />
      <circle cx="0" cy="0" r={r} fill={dark} />
      <circle cx={-r * 0.12} cy={-r * 0.14} r={r * 0.82} fill={mid} />
      <circle cx={-r * 0.3} cy={-r * 0.34} r={r * 0.38} fill={light} opacity=".85" />
    </g>
  );
}

function Bush({ x, y, r }: { x: number; y: number; r: number }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <ellipse cx="0" cy={r * 0.55} rx={r * 1.1} ry={r * 0.3} fill="#000" opacity=".18" />
      <ellipse cx={-r * 0.45} cy="0" rx={r * 0.7} ry={r * 0.6} fill="#3b8e3f" />
      <ellipse cx={r * 0.45} cy="0" rx={r * 0.7} ry={r * 0.6} fill="#3b8e3f" />
      <ellipse cx="0" cy={-r * 0.2} rx={r * 0.8} ry={r * 0.7} fill="#4fae4d" />
      <circle cx={-r * 0.2} cy={-r * 0.35} r={r * 0.22} fill="#8fe08a" opacity=".8" />
      <circle cx={r * 0.32} cy={-r * 0.05} r={r * 0.1} fill="#ff8fa3" />
      <circle cx={-r * 0.5} cy={r * 0.05} r={r * 0.09} fill="#ffe27a" />
    </g>
  );
}

export function Board({ S, players, youId, portals, visited, plans = [], visible, sel = null, onPick, turnId, bursts = [], blockers = [], spent = [], anims = [], cardFx = [], drawing = false, verdict = null, onStroke, onLive, ghost = [] }: Props) {
  const N = ringLen(S);
  const unit = 360 / S;
  const you = players.find((p) => p.id === youId);
  const ownSpoke = you?.spoke ?? 0;

  // drawing a route: the line is kept in board units so the server can compare it with the roads
  const [pts, setPts] = useState<[number, number][]>([]);
  const down = useRef(false);
  const liveRef = useRef<[number, number][]>([]);
  const liveAt = useRef(0);
  const svgRef = useRef<SVGSVGElement>(null);
  // a finger on the board must draw, not scroll the page: the browser only honours this with a listener that is allowed to cancel
  useEffect(() => {
    const el = svgRef.current;
    if (!drawing || !el) return;
    const stop = (e: TouchEvent) => { if (e.cancelable) e.preventDefault(); };
    el.addEventListener('touchstart', stop, { passive: false });
    el.addEventListener('touchmove', stop, { passive: false });
    return () => { el.removeEventListener('touchstart', stop); el.removeEventListener('touchmove', stop); };
  }, [drawing]);
  const svgPoint = (e: React.PointerEvent<SVGRectElement>): [number, number] => {
    const svg = e.currentTarget.ownerSVGElement!;
    const m = svg.getScreenCTM();
    if (!m) return [0, 0];
    const q = svg.createSVGPoint(); q.x = e.clientX; q.y = e.clientY;
    const r = q.matrixTransform(m.inverse());
    return [Math.round(r.x * 10) / 10, Math.round(r.y * 10) / 10];
  };
  const penDown = (e: React.PointerEvent<SVGRectElement>) => {
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    down.current = true;
    setPts([svgPoint(e)]);
    liveRef.current = [svgPoint(e)];
    onStroke?.([]); // a new line wipes the last verdict
  };
  const penMove = (e: React.PointerEvent<SVGRectElement>) => {
    if (!down.current) return;
    const q = svgPoint(e);
    const now = performance.now();
    if (now - liveAt.current > 90) { liveAt.current = now; onLive?.([...liveRef.current, q]); }
    setPts((cur) => {
      const last = cur[cur.length - 1];
      return last && Math.hypot(q[0] - last[0], q[1] - last[1]) < 4 ? cur : [...cur, q];
    });
    liveRef.current.push(q);
  };
  const penUp = () => {
    if (!down.current) return;
    down.current = false;
    // keep at most 150 points, spread along the whole line
    const keep = pts.length > 150 ? Array.from({ length: 150 }, (_, i) => pts[Math.round((i * (pts.length - 1)) / 149)]) : pts;
    onLive?.([]);
    onStroke?.(keep);
  };
  const penCancel = () => { if (down.current) { down.current = false; setPts([]); onLive?.([]); } }; // the browser took the gesture: nothing was drawn
  useEffect(() => { if (!drawing || (verdict === null && !down.current)) setPts([]); }, [drawing, verdict]);

  const ringSpaces = useMemo(() => Array.from({ length: N }, (_, n) => ({ n, ...coords(`R${n}`, S) })), [N, S]);

  // trees and bushes: placed once per board size, away from roads, spokes and portals
  const scenery = useMemo(() => {
    const rnd = seeded(S * 7919 + 13);
    const trees: { x: number; y: number; r: number; tone: number }[] = [];
    const bushes: { x: number; y: number; r: number }[] = [];
    const away = (a: number, step: number, margin: number) => { const m = ((a % step) + step) % step; return Math.min(m, step - m) >= margin; };
    // grass outside the road, between the portals
    for (let k = 0; k < S * 4; k++) {
      const a = (k + 0.5) * (360 / (S * 4)) + (rnd() - 0.5) * 4;
      if (!away(a - unit / 2, unit, 7)) continue; // portals sit half way between spokes
      const q = polar(374 + rnd() * 52, a);
      trees.push({ x: q.x, y: q.y, r: 9 + rnd() * 6, tone: Math.floor(rnd() * 3) });
    }
    // farmland: bushes and a few small trees, between the roads
    for (let i = 0; i < S; i++) {
      for (const [r0, r1] of [[258, 298], [170, 212]] as const) {
        const n = 2 + Math.floor(rnd() * 2);
        for (let t = 0; t < n; t++) {
          const a = (i + 0.2 + rnd() * 0.6) * unit;
          const q = polar(r0 + rnd() * (r1 - r0), a);
          if (rnd() < 0.35) trees.push({ x: q.x, y: q.y, r: 6.5 + rnd() * 2.5, tone: Math.floor(rnd() * 3) });
          else bushes.push({ x: q.x, y: q.y, r: 5 + rnd() * 3 });
        }
      }
    }
    trees.sort((a, b) => a.y - b.y);
    return { trees, bushes };
  }, [S, unit]);

  const destGroups = new Map<string, number[]>();
  plans.forEach((p, i) => { if (p.path.length > 0 && (!visible || visible.includes(i))) destGroups.set(p.dest, [...(destGroups.get(p.dest) ?? []), i]); });
  const selected = sel != null && plans[sel]?.path.length ? plans[sel] : null;
  const pathPts = selected ? selected.path : [];

  // zoom to the chosen move
  const target = useMemo(() => {
    if (!selected || !you) return BASE;
    return fit([coords(you.space, S), ...selected.path.map((id) => pos(id, S))]);
  }, [selected, you, S]);
  // while a piece drives, the camera follows the stretch it covers
  const [follow, setFollow] = useState<{ pts: { x: number; y: number }[]; until: number } | null>(null);
  const followed = useRef(new Set<number>());
  useEffect(() => {
    const fresh = anims.filter((a) => !followed.current.has(a.id));
    if (!fresh.length) return;
    const now = performance.now();
    for (const a of fresh) followed.current.add(a.id);
    setFollow((f) => {
      const live = f && f.until > now ? f : null;
      const pts = [...(live?.pts ?? []), ...fresh.flatMap((a) => a.spaces.map((id) => pos(id, S)))];
      const until = Math.max(live?.until ?? 0, ...fresh.map((a) => now + (a.delay ?? 0) + a.ms + 500));
      return { pts, until };
    });
  }, [anims, S]);
  // a card landing on a piece: the camera swings in so the effect can be seen
  useEffect(() => {
    const fresh = cardFx.filter((f) => !followed.current.has(-f.id));
    if (!fresh.length) return;
    const now = performance.now();
    for (const f of fresh) followed.current.add(-f.id);
    setFollow((cur) => {
      const live = cur && cur.until > now ? cur : null;
      const add = fresh.flatMap((f) => {
        if (f.path?.length) return f.path.map((id) => pos(id, S));
        const who = players.find((x) => x.id === (f.to ?? f.by));
        return who ? [coords(who.space, S)] : [];
      });
      if (!add.length) return live;
      return { pts: [...(live?.pts ?? []), ...add], until: Math.max(live?.until ?? 0, now + Math.max(...fresh.map((f) => f.dur)) + 400) };
    });
  }, [cardFx]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!follow) return;
    const id = window.setTimeout(() => setFollow(null), Math.max(0, follow.until - performance.now()));
    return () => window.clearTimeout(id);
  }, [follow]);
  const camera = !selected && follow && !drawing ? fit(follow.pts) : target;
  const vb = useViewBox(camera);

  const sector = (i: number, r0: number, r1: number, fill: string) => {
    const a0 = (i - 0.5) * unit, a1 = (i + 0.5) * unit;
    const [o0, o1, i1, i0] = [polar(r1, a0), polar(r1, a1), polar(r0, a1), polar(r0, a0)];
    const d = `M${o0.x},${o0.y} A${r1},${r1} 0 0 1 ${o1.x},${o1.y} L${i1.x},${i1.y} A${r0},${r0} 0 0 0 ${i0.x},${i0.y} Z`;
    return <path key={`${i}-${r0}`} d={d} fill={fill} />;
  };

  return (
    <svg ref={svgRef} viewBox={vb.join(' ')} className="board" role="img" aria-label="Game board" style={drawing ? { touchAction: 'none' } : undefined}>
      <defs>
        <radialGradient id="grass" cx="50%" cy="50%" r="60%">
          <stop offset="0%" stopColor="#8bd06f" />
          <stop offset="70%" stopColor="#5fae4f" />
          <stop offset="100%" stopColor="#3f8f45" />
        </radialGradient>
        <radialGradient id="lake" cx="45%" cy="40%" r="65%">
          <stop offset="0%" stopColor="#9be0ff" />
          <stop offset="55%" stopColor="#47a8e6" />
          <stop offset="100%" stopColor="#2a7fc4" />
        </radialGradient>
        <linearGradient id="soilA" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#d9b574" /><stop offset="1" stopColor="#c39a52" /></linearGradient>
        <linearGradient id="soilB" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#c6dc6a" /><stop offset="1" stopColor="#a7c94c" /></linearGradient>
        <radialGradient id="coreGlow" cx="50%" cy="50%" r="50%"><stop offset="0" stopColor="#fff6c9" /><stop offset="1" stopColor="#f2cf6b" /></radialGradient>
        <radialGradient id="bubbleFill" cx="40%" cy="35%" r="70%"><stop offset="0" stopColor="#ffffff" stopOpacity=".18" /><stop offset="65%" stopColor="#7fd3ff" stopOpacity=".42" /><stop offset="100%" stopColor="#2f9bff" stopOpacity=".75" /></radialGradient>
        <radialGradient id="auraFill" cx="50%" cy="50%" r="50%"><stop offset="0" stopColor="#fff3b0" stopOpacity=".1" /><stop offset="60%" stopColor="#ffd23f" stopOpacity=".35" /><stop offset="100%" stopColor="#ffb300" stopOpacity=".05" /></radialGradient>
        <pattern id="mudBlobs" width="30" height="30" patternUnits="userSpaceOnUse"><circle cx="8" cy="9" r="6" fill="#3f2b17" /><circle cx="22" cy="21" r="8" fill="#7a5a35" /><circle cx="25" cy="6" r="3.5" fill="#3f2b17" /></pattern>
        <filter id="shadow" x="-30%" y="-30%" width="160%" height="160%"><feDropShadow dx="0" dy="2.5" stdDeviation="3" floodOpacity="0.4" /></filter>
      </defs>

      <circle cx="500" cy="500" r="446" fill="#2c6e3a" />
      <circle cx="500" cy="500" r="440" fill="url(#grass)" />
      {/* farmland strips, alternating crops and soil */}
      {Array.from({ length: S }, (_, i) => sector(i, RADII.inner, RADII.outer - 8, i % 2 ? 'url(#soilA)' : 'url(#soilB)'))}
      {/* crop rows */}
      {Array.from({ length: S * 6 }, (_, i) => {
        const a = (i + 0.5) * (360 / (S * 6)) - unit / 2 + unit / 2;
        const p0 = polar(RADII.inner + 6, a), p1 = polar(RADII.outer - 14, a);
        return <line key={i} x1={p0.x} y1={p0.y} x2={p1.x} y2={p1.y} stroke="#6f5a22" strokeOpacity="0.16" strokeWidth="2" />;
      })}

      {/* lake and Core */}
      <circle cx="500" cy="500" r={RADII.inner - 6} fill="#e8d28a" />
      <circle cx="500" cy="500" r={RADII.inner - 12} fill="url(#lake)" />
      {Array.from({ length: 10 }, (_, k) => {
        const q = polar(70 + (k % 3) * 22, k * 36 + 12);
        return <path key={k} d={`M${q.x - 10},${q.y} q5,-5 10,0 t10,0`} fill="none" stroke="#fff" strokeOpacity=".5" strokeWidth="2.5" strokeLinecap="round" />;
      })}
      <circle cx="500" cy="500" r={RADII.core + 10} fill="url(#coreGlow)" opacity=".55" />
      <circle cx="500" cy="500" r={RADII.core} fill="url(#coreGlow)" stroke="#a37d1c" strokeWidth="5" filter="url(#shadow)" />
      <text x="500" y="514" textAnchor="middle" fontSize="54">🏰</text>
      <text x="500" y="552" textAnchor="middle" fontSize="14" fontWeight="900" fill="#6b5310" stroke="#fff6c9" strokeWidth="3" paintOrder="stroke" letterSpacing="2">CORE</text>

      {/* scenery under the roads */}
      {scenery.bushes.map((b, i) => <Bush key={`b${i}`} {...b} />)}

      {/* outer road */}
      <circle cx="500" cy="500" r={RADII.outer} fill="none" stroke="#2c3036" strokeWidth="40" />
      <circle cx="500" cy="500" r={RADII.outer} fill="none" stroke="#454b54" strokeWidth="34" />
      <circle cx="500" cy="500" r={RADII.outer - 15} fill="none" stroke="#e8e8e8" strokeOpacity=".35" strokeWidth="1.5" />
      <circle cx="500" cy="500" r={RADII.outer + 15} fill="none" stroke="#e8e8e8" strokeOpacity=".35" strokeWidth="1.5" />
      <circle cx="500" cy="500" r={RADII.outer} fill="none" stroke="#fff" strokeOpacity=".5" strokeWidth="2.5" strokeDasharray="12 14" />
      {/* footpath ring and inner ring */}
      <circle cx="500" cy="500" r={RADII.foot} fill="none" stroke="#f6e9bb" strokeWidth="11" strokeOpacity=".9" />
      <circle cx="500" cy="500" r={RADII.foot} fill="none" stroke="#b79a52" strokeWidth="2" strokeDasharray="3 8" strokeLinecap="round" />
      <circle cx="500" cy="500" r={RADII.inner} fill="none" stroke="#f6e9bb" strokeWidth="13" strokeOpacity=".95" />
      <circle cx="500" cy="500" r={RADII.inner} fill="none" stroke="#b79a52" strokeWidth="2" strokeDasharray="3 8" strokeLinecap="round" />

      {/* spokes */}
      {Array.from({ length: S }, (_, i) => {
        const a = polar(RADII.outer, spokeAngle(i, S)), b = polar(RADII.core, spokeAngle(i, S));
        const mine = i === ownSpoke;
        return (
          <g key={i}>
            <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={mine ? '#c9962b' : '#b79a52'} strokeWidth={mine ? 16 : 11} strokeLinecap="round" opacity=".55" />
            <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={mine ? '#ffe9a0' : '#f6e9bb'} strokeWidth={mine ? 12 : 8} strokeLinecap="round" />
          </g>
        );
      })}

      {/* portals: a portal whose key was found shows the finder's name to everybody; a miss is only ever shown to the one who opened it */}
      {Array.from({ length: S }, (_, j) => {
        const c = portalCoords(j, S), r = coords(portalRingSpace(j), S);
        const open = portals.includes(j);
        const seen = visited.includes(j);
        const by = spent.find((x) => x.portal === j)?.by;
        const finder = by ? players.find((p) => p.id === by) : undefined;
        const fi = finder ? players.indexOf(finder) : -1;
        const label = finder ? (finder.id === youId ? 'You' : finder.name.length > 7 ? finder.name.slice(0, 6) + '…' : finder.name) : '';
        const w = label.length * 10 + 18;
        const dy = c.y - 500;
        // the name tag sits just above (top half of the board) or below the portal, kept inside the board
        const tx = Math.max(BASE[0] + w / 2 + 2, Math.min(BASE[0] + BASE[2] - w / 2 - 2, c.x));
        const ty = Math.max(BASE[1] + 12, Math.min(BASE[1] + BASE[3] - 12, c.y + (dy < -60 ? -40 : 40)));
        return (
          <g key={j} opacity={open || finder ? 1 : 0.5} data-testid={finder ? `spent-${j}` : undefined}>
            <line x1={r.x} y1={r.y} x2={c.x} y2={c.y} stroke="#8a6d1d" strokeWidth="6" strokeLinecap="round" />
            {finder && <circle cx={c.x} cy={c.y} r="30" fill="none" stroke={color(fi)} strokeWidth="3" opacity=".55" className="pulse" />}
            <circle cx={c.x} cy={c.y} r="21" fill={finder ? color(fi) : seen ? '#dcdcdc' : open ? '#ffd23f' : '#f3e7b0'} stroke={finder ? '#fff' : '#6b5310'} strokeWidth="3.5" filter="url(#shadow)" />
            <text x={c.x} y={c.y + 8} textAnchor="middle" fontSize="22">{finder ? '🔑' : seen ? '✖' : '🗝️'}</text>
            {finder && (
              <g>
                <rect x={tx - w / 2} y={ty - 12} width={w} height="24" rx="12" fill={color(fi)} stroke="#fff" strokeWidth="2.5" />
                <text x={tx} y={ty + 5.5} textAnchor="middle" fontSize="15" fontWeight="900" fill="#fff">{label}</text>
              </g>
            )}
          </g>
        );
      })}

      {/* space dots */}
      {ringSpaces.map((s) => {
        if (s.n % 6 === 0) return null;
        return <circle key={s.n} cx={s.x} cy={s.y} r="5.5" fill="#fff" fillOpacity="0.78" />;
      })}
      {Array.from({ length: S }, (_, i) => (
        <g key={i}>
          {[`A${i}`, `B${i}`, `C${i}`].map((id) => { const c = coords(id, S); return <circle key={id} cx={c.x} cy={c.y} r="4.6" fill="#8a6d1d" fillOpacity=".55" />; })}
          {[0, 1, 2].map((k) => { const c = coords(`I${i}.${k}`, S); return <circle key={`i${k}`} cx={c.x} cy={c.y} r="4" fill="#8a6d1d" fillOpacity=".5" />; })}
          {[0, 1, 2, 3].map((k) => { const c = coords(`M${i}.${k}`, S); return <circle key={`m${k}`} cx={c.x} cy={c.y} r="4" fill="#8a6d1d" fillOpacity=".5" />; })}
        </g>
      ))}

      {/* start spaces: only your own home is big and labelled; everybody else's is a small quiet marker (still a safe space) */}
      {ringSpaces.filter((s) => s.n % 6 === 0).map((s) => {
        const mineHome = s.n / 6 === ownSpoke;
        if (!mineHome) {
          return (
            <g key={s.n}>
              <circle cx={s.x} cy={s.y} r="14" fill="#f3efe0" stroke="#fff" strokeWidth="3" filter="url(#shadow)" />
              <text x={s.x} y={s.y + 5} textAnchor="middle" fontSize="12">🏁</text>
            </g>
          );
        }
        const dx = s.x - 500, dy = s.y - 500, len = Math.hypot(dx, dy) || 1;
        const lx = s.x + (dx / len) * 54, ly = s.y + (dy / len) * 54;
        const c = you ? color(you.color) : '#ffd666';
        return (
          <g key={s.n} data-testid="my-home">
            <circle cx={s.x} cy={s.y} r="40" fill={c} fillOpacity=".28" className="pulse" />
            <circle cx={s.x} cy={s.y} r="31" fill={c} stroke="#fff" strokeWidth="5" filter="url(#shadow)" />
            <text x={s.x} y={s.y + 10} textAnchor="middle" fontSize="27">🏠</text>
            <rect x={lx - 30} y={ly - 12} width="60" height="24" rx="12" fill={c} stroke="#fff" strokeWidth="2.5" />
            <text x={lx} y={ly + 5} textAnchor="middle" fontSize="14" fontWeight="900" fill="#fff" letterSpacing="1.5">HOME</text>
          </g>
        );
      })}

      {/* trees stand over the grass and farmland */}
      {scenery.trees.map((t, i) => <Tree key={`t${i}`} {...t} />)}

      {/* the road the drawn line is following: a green ghost snapped to the spaces */}
      {ghost.length > 0 && you && (
        <g pointerEvents="none">
          <polyline points={[coords(you.space, S), ...ghost.map((id) => pos(id, S))].map((c) => `${c.x},${c.y}`).join(' ')}
            fill="none" stroke="#2bb673" strokeOpacity=".55" strokeWidth="22" strokeLinecap="round" strokeLinejoin="round" />
          {ghost.map((id, i) => { if (id[0] === 'P') return null; const c = pos(id, S); return <circle key={`${id}-${i}`} cx={c.x} cy={c.y} r="7" fill="#fff" stroke="#2bb673" strokeWidth="3" />; })}
        </g>
      )}

      {/* selected route */}
      {selected && (
        <polyline
          points={[coords(you!.space, S), ...pathPts.map((id) => pos(id, S))].map((c) => `${c.x},${c.y}`).join(' ')}
          fill="none" stroke="#ff3d81" strokeWidth="9" strokeLinecap="round" strokeLinejoin="round" strokeOpacity="0.9" strokeDasharray="1 15"
        />
      )}

      {/* roadblocks: neutral vehicles that cars and buses cannot pass. They turn left and drive off the board when their time is up. */}
      {blockers.map((b) => {
        const c = coords(b.space, S);
        const head = (Math.atan2(c.y - 500, c.x - 500) * 180) / Math.PI + 90;
        const k = S > 8 ? 1 : 1.3;
        return (
          <g key={`${b.id}:${b.gen}`} transform={`translate(${c.x} ${c.y}) rotate(${head})`} data-testid="roadblock">
            <g className={b.leaving ? 'blk blk-out' : 'blk blk-in'}>
              <g transform={`scale(${k})`} filter="url(#shadow)">
                <rect x="-26" y="-14" width="52" height="28" rx="6" fill="#f2b705" stroke="#1b1b1b" strokeWidth="3" />
                <path d="M-22,-14 L-14,-14 L-6,14 L-14,14 Z M-6,-14 L2,-14 L10,14 L2,14 Z" fill="#1b1b1b" />
                <rect x="12" y="-14" width="14" height="28" rx="5" fill="#59616c" stroke="#1b1b1b" strokeWidth="3" />
                <rect x="18" y="-9" width="6" height="18" rx="2" fill="#bfe3ff" />
                <circle cx="-2" cy="0" r="4.5" fill="#ff6b3d" stroke="#1b1b1b" strokeWidth="1.5" className="blk-light" />
              </g>
            </g>
          </g>
        );
      })}

      {/* destinations */}
      {[...destGroups.entries()].map(([dest, idxs]) => {
        const c = pos(dest, S);
        const isSel = sel != null && idxs.includes(sel);
        return (
          <g key={dest} onClick={() => onPick?.(isSel && idxs.length > 1 ? idxs[(idxs.indexOf(sel!) + 1) % idxs.length] : idxs[0])} style={{ cursor: 'pointer' }} data-testid={`dest-${dest}`}>
            <circle cx={c.x} cy={c.y} r="30" fill="transparent" />
            <circle cx={c.x} cy={c.y} r="26" fill={isSel ? '#ff3d81' : '#ffffff'} fillOpacity={isSel ? 0.97 : 0.9} stroke="#ff3d81" strokeWidth="5" className={isSel ? '' : 'pulse'} filter="url(#shadow)" />
            <text x={c.x} y={c.y + 7} textAnchor="middle" fontSize="20" fontWeight="900" fill={isSel ? '#fff' : '#ff3d81'}>{idxs.length > 1 ? idxs.length + '×' : plans[idxs[0]].bump ? '💥' : plans[idxs[0]].stopShort ? '✋' : '▶'}</text>
          </g>
        );
      })}

      {/* pieces drive along the roads; cards show their effects on them */}
      <Pieces S={S} players={players} youId={youId} turnId={turnId} anims={anims} cardFx={cardFx} />

      {/* hit and card bursts */}
      {bursts.map((b) => {
        const c = coords(b.space, S);
        return (
          <g key={b.id} transform={`translate(${c.x} ${c.y})`} pointerEvents="none">
            <circle r="22" className="burst-ring" />
            <circle r="22" className="burst-ring two" />
            <text className="burst-icon" textAnchor="middle" y="16" fontSize="50">{b.icon}</text>
          </g>
        );
      })}
      {pts.length > 1 && (
        <g pointerEvents="none">
          <polyline points={pts.map((q) => q.join(',')).join(' ')} fill="none" stroke="#000" strokeOpacity=".35" strokeWidth="15" strokeLinecap="round" strokeLinejoin="round" />
          <polyline points={pts.map((q) => q.join(',')).join(' ')} fill="none" stroke={verdict === 'bad' ? '#ff4d4d' : verdict === 'ok' ? '#2ee59d' : '#ffd23f'} strokeWidth="9" strokeLinecap="round" strokeLinejoin="round" />
        </g>
      )}
      {drawing && (
        <rect x="-200" y="-200" width="1400" height="1400" fill="transparent" data-testid="draw-pad" style={{ touchAction: 'none', cursor: 'crosshair' }}
          onPointerDown={penDown} onPointerMove={penMove} onPointerUp={penUp} onPointerCancel={penCancel} />
      )}
    </svg>
  );
}
