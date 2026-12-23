import { useEffect, useMemo, useRef, useState } from 'react';
import { BOARD_H, BOARD_W, CENTER, RING_LENGTH, SCALES, coords, outside, portalCoords, portalRingSpace, ringHeading, ringLen, warp } from './shared/board';
import type { BlockerView, Plan, PublicPlayer } from './shared/types';
import type { Burst, CardFx, MoveAnim } from './useGameEvents';
import { color } from './palette';
import { HomeIcon } from './HomeIcon';
import { Pieces } from './Pieces';
import { ROAD, SceneryDefs, Still, Trees } from './Scenery';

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
  /** tapping a play button that leads to one route moves there at once, and every route is drawn from the start */
  onGo?: (planIndex: number) => void;
  blockers?: BlockerView[];
  turnId?: string | null;
  bursts?: Burst[];
  /** portals whose key has been found, and by whom: everyone sees these */
  spent?: { portal: number; by: string }[];
  /** moves to play out: pieces drive along the roads */
  anims?: MoveAnim[];
  /** cards that just landed, for their effects on the board */
  cardFx?: CardFx[];
  /** show the whole board instead of zooming in on the chosen move (the camera that follows a moving piece is not affected) */
  wide?: boolean;
  /** while true a finger or mouse can draw a route on the board */
  drawing?: boolean;
  /** how the drawn line was judged: allowed (green), not allowed (red), or not yet (yellow) */
  verdict?: 'ok' | 'bad' | null;
  onStroke?: (points: [number, number][]) => void;
  /** the line so far, while the finger is still down */
  onLive?: (points: [number, number][]) => void;
  /** the stretch of road the drawn line is following right now, drawn as a green ghost under the finger */
  ghost?: string[];
  /** a spot the player zoomed in on by double-tapping the board (null: not zoomed in that way) */
  zoomAt?: { x: number; y: number } | null;
  onZoomAt?: (at: { x: number; y: number } | null) => void;
}

const BASE = [0, 0, BOARD_W, BOARD_H];
const ASPECT = BOARD_H / BOARD_W;
const pos = (id: string, S: number) => (id[0] === 'P' ? portalCoords(Number(id.slice(1)), S) : coords(id, S));

/** The window of the board that shows a move: where you are, where you could end up and a little around it. It keeps the board's shape. */
function fit(points: { x: number; y: number }[]): number[] {
  if (!points.length) return BASE;
  const xs = points.map((p) => p.x), ys = points.map((p) => p.y);
  const pad = 130;
  const minx = Math.min(...xs) - pad, maxx = Math.max(...xs) + pad, miny = Math.min(...ys) - pad, maxy = Math.max(...ys) + pad;
  const w = Math.min(BOARD_W, Math.max(maxx - minx, (maxy - miny) / ASPECT, 340));
  const h = w * ASPECT;
  const cx = (minx + maxx) / 2, cy = (miny + maxy) / 2;
  return [Math.min(Math.max(cx - w / 2, 0), BOARD_W - w), Math.min(Math.max(cy - h / 2, 0), BOARD_H - h), w, h];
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

export function Board({ S, players, youId, portals, visited, plans = [], visible, sel = null, onPick, onGo, turnId, bursts = [], blockers = [], spent = [], anims = [], cardFx = [], wide = false, drawing = false, verdict = null, onStroke, onLive, ghost = [], zoomAt = null, onZoomAt }: Props) {
  const N = ringLen(S);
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
  // two quick taps on the board (not on a play button) zoom in on that spot; two more zoom back out
  const lastTap = useRef<{ t: number; x: number; y: number } | null>(null);
  const tapBoard = (e: React.PointerEvent<SVGSVGElement>) => {
    if (drawing || !onZoomAt || (e.target as Element).closest('[data-testid^="dest-"]')) return;
    const now = performance.now(), prev = lastTap.current;
    lastTap.current = { t: now, x: e.clientX, y: e.clientY };
    if (!prev || now - prev.t > 320 || Math.hypot(e.clientX - prev.x, e.clientY - prev.y) > 36) return;
    lastTap.current = null;
    if (zoomAt) { onZoomAt(null); return; }
    const svg = e.currentTarget, m = svg.getScreenCTM();
    if (!m) return;
    const q = svg.createSVGPoint(); q.x = e.clientX; q.y = e.clientY;
    const r = q.matrixTransform(m.inverse());
    onZoomAt({ x: r.x, y: r.y });
  };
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
  const homeClear = useMemo(() => Array.from({ length: S }, (_, i) => ({ ...outside(ROAD + 20, (6 * i) / N), r: 80 })), [S, N]);

  const destGroups = new Map<string, number[]>();
  plans.forEach((p, i) => { if (p.path.length > 0 && (!visible || visible.includes(i))) destGroups.set(p.dest, [...(destGroups.get(p.dest) ?? []), i]); });
  const selected = sel != null && plans[sel]?.path.length ? plans[sel] : null;
  const pathPts = selected ? selected.path : [];

  // zoom to the chosen move
  const target = useMemo(() => {
    if (!selected || !you || wide) return BASE;
    return fit([coords(you.space, S), ...selected.path.map((id) => pos(id, S))]);
  }, [selected, you, S, wide]);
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
  // double-tap zoom: a way to look closely at a crowded spot. It lets go when a piece moves or a route is chosen.
  const zoomWin = useMemo(() => {
    if (!zoomAt) return null;
    const w = BOARD_W * 0.42, h = w * ASPECT;
    return [Math.min(Math.max(zoomAt.x - w / 2, 0), BOARD_W - w), Math.min(Math.max(zoomAt.y - h / 2, 0), BOARD_H - h), w, h];
  }, [zoomAt]);
  const selKey = selected ? `${selected.dest}|${selected.path.length}` : '';
  useEffect(() => { onZoomAt?.(null); }, [selKey, !!follow]); // eslint-disable-line react-hooks/exhaustive-deps
  const camera = zoomWin && !drawing ? zoomWin : !selected && follow && !drawing ? fit(follow.pts) : target;
  const vb = useViewBox(camera);

  return (
    <svg ref={svgRef} viewBox={vb.join(' ')} className="board" role="img" aria-label="Game board" onPointerUp={tapBoard} style={drawing ? { touchAction: 'none' } : undefined}>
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
        <SceneryDefs />
        <filter id="shadow" x="-30%" y="-30%" width="160%" height="160%"><feDropShadow dx="0" dy="2.5" stdDeviation="3" floodOpacity="0.4" /></filter>
      </defs>

      <Still S={S} />

      {/* spokes: narrow footpaths, until their owner holds the key (and has driven half the ring): then the way to the Core is a wide road like the outer ring */}
      {Array.from({ length: S }, (_, i) => {
        const a = warp(SCALES.outer, i / S), b = warp(SCALES.core, i / S);
        const mine = i === ownSpoke;
        const owner = players.find((p) => p.spoke === i);
        const wide = !!owner && owner.lap && owner.hasKey;
        return (
          <g key={i} data-testid={wide ? `wide-spoke-${i}` : undefined}>
            {wide ? (
              <>
                <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={color(owner!.color)} strokeWidth="50" />
                <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#1d2026" strokeWidth="43" />
                <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#464c56" strokeWidth="37" />
                <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#fff" strokeOpacity=".6" strokeWidth="3" strokeDasharray="14 14" />
              </>
            ) : (
              <>
                <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={mine ? '#c9962b' : '#b79a52'} strokeWidth={mine ? 20 : 14} strokeLinecap="round" opacity=".55" />
                <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={mine ? '#ffe9a0' : '#f6e9bb'} strokeWidth={mine ? 15 : 10} strokeLinecap="round" />
              </>
            )}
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
        const fc = finder ? color(finder.color) : '';
        const label = finder ? (finder.id === youId ? 'You' : finder.name.length > 7 ? finder.name.slice(0, 6) + '…' : finder.name) : '';
        const w = label.length * 11 + 22;
        const dy = c.y - CENTER.y;
        // the name tag sits just above (top half of the board) or below the portal, kept inside the board
        const tx = Math.max(BASE[0] + w / 2 + 2, Math.min(BASE[0] + BASE[2] - w / 2 - 2, c.x));
        const ty = Math.max(BASE[1] + 14, Math.min(BASE[1] + BASE[3] - 14, c.y + (dy < -60 ? -48 : 48)));
        return (
          <g key={j} opacity={open || finder ? 1 : 0.5} data-testid={finder ? `spent-${j}` : undefined}>
            <line x1={r.x} y1={r.y} x2={c.x} y2={c.y} stroke="#8a6d1d" strokeWidth="7" strokeLinecap="round" />
            {finder && <circle cx={c.x} cy={c.y} r="36" fill="none" stroke={fc} strokeWidth="3.5" opacity=".55" className="pulse" />}
            <circle cx={c.x} cy={c.y} r="26" fill={finder ? fc : seen ? '#dcdcdc' : open ? '#ffd23f' : '#f3e7b0'} stroke={finder ? '#fff' : '#6b5310'} strokeWidth="4" filter="url(#shadow)" />
            <text x={c.x} y={c.y + 10} textAnchor="middle" fontSize="27">{finder ? '🔑' : seen ? '✖' : '🗝️'}</text>
            {finder && (
              <g>
                <rect x={tx - w / 2} y={ty - 14} width={w} height="28" rx="14" fill={fc} stroke="#fff" strokeWidth="2.5" />
                <text x={tx} y={ty + 6} textAnchor="middle" fontSize="17" fontWeight="900" fill="#fff">{label}</text>
              </g>
            )}
          </g>
        );
      })}

      {/* space dots */}
      {ringSpaces.map((s) => {
        if (s.n % 6 === 0) return null;
        return <circle key={s.n} cx={s.x} cy={s.y} r="6.5" fill="#fff" fillOpacity="0.8" />;
      })}
      {Array.from({ length: S }, (_, i) => (
        <g key={i}>
          {[`A${i}`, `B${i}`, `C${i}`].map((id) => { const c = coords(id, S); return <circle key={id} cx={c.x} cy={c.y} r="5.4" fill="#8a6d1d" fillOpacity=".55" />; })}
          {[0, 1, 2].map((k) => { const c = coords(`I${i}.${k}`, S); return <circle key={`i${k}`} cx={c.x} cy={c.y} r="4.8" fill="#8a6d1d" fillOpacity=".5" />; })}
          {[0, 1, 2, 3].map((k) => { const c = coords(`M${i}.${k}`, S); return <circle key={`m${k}`} cx={c.x} cy={c.y} r="4.8" fill="#8a6d1d" fillOpacity=".5" />; })}
        </g>
      ))}

      {/* every start space is a colour-coded home: a glowing pad on the road, a chequered finish line just before it, and a name flag outside the road */}
      {ringSpaces.filter((s) => s.n % 6 === 0).map((s) => {
        const i = s.n / 6, f = s.n / N;
        const owner = players.find((p) => p.spoke === i);
        const mineHome = i === ownSpoke;
        const c = owner ? color(owner.color) : '#ffffff';
        const head = ringHeading(f);
        const line = warp(SCALES.outer, f - (mineHome ? 84 : 72) / RING_LENGTH); // just clear of the home disc
        const homeR = mineHome ? 66 : 54; // the icon is as big as the home disc used to be
        const name = mineHome ? 'HOME' : owner ? (owner.name.length > 8 ? owner.name.slice(0, 7) + '…' : owner.name).toLowerCase() : '';
        return (
          <g key={s.n} data-testid={mineHome ? 'my-home' : undefined}>
            {owner && (
              <g transform={`translate(${line.x} ${line.y}) rotate(${head})`}>
                <rect x="-13" y="-32.5" width="26" height="65" fill="url(#chequer)" stroke="#111" strokeWidth="2" />
              </g>
            )}
            {/* a home with nobody in it is a plain white disc; otherwise the home icon itself sits on the start space, painted in its owner's colour */}
            {!owner && <circle cx={s.x} cy={s.y} r={44} fill="#ffffff" stroke="#c4ccd6" strokeWidth="3" filter="url(#shadow)" />}
            {owner && (
              <g pointerEvents="none">
                {/* your home is the round badge with a white house; the others' homes are plain houses. Both are as big as the old home disc */}
                <g filter="url(#shadow)">
                  <HomeIcon mine={mineHome} tint={c} size={2 * homeR} x={s.x - homeR} y={s.y - homeR} />
                </g>
                {/* the name sits outside the racetrack, on the grass: above, below, or to the side of the home (written upright on the left and right edges) */}
                {(() => {
                  const hr = (head * Math.PI) / 180, nx = Math.sin(hr), ny = -Math.cos(hr);
                  const size = mineHome ? 34 : 24, w = name.length * size * 0.62 + 12;
                  const sideways = Math.abs(nx) > 0.85;
                  const base = outside(ROAD + 8, f);
                  const reach = sideways ? size * 0.6 : Math.abs(nx) * (w / 2) + Math.abs(ny) * size * 0.6;
                  const tx = base.x + nx * reach, ty = base.y + ny * reach;
                  return (
                    <text transform={`translate(${tx} ${ty + size * 0.34})${sideways ? ` rotate(${nx < 0 ? -90 : 90} 0 ${-size * 0.34})` : ''}`} textAnchor="middle" fontSize={size} fontWeight="900" fill="#fff" stroke="#10202b" strokeWidth={mineHome ? 7 : 6} strokeLinejoin="round" paintOrder="stroke" letterSpacing={mineHome ? 2 : 0} data-testid="home-name">{name}</text>
                  );
                })()}
              </g>
            )}
          </g>
        );
      })}

      {/* trees stand over the grass and farmland */}
      <Trees S={S} keepClear={homeClear} />

      {/* the road the drawn line is following: a green ghost snapped to the spaces */}
      {ghost.length > 0 && you && (
        <g pointerEvents="none">
          <polyline points={[coords(you.space, S), ...ghost.map((id) => pos(id, S))].map((c) => `${c.x},${c.y}`).join(' ')}
            fill="none" stroke="#2bb673" strokeOpacity=".55" strokeWidth="22" strokeLinecap="round" strokeLinejoin="round" />
          {ghost.map((id, i) => { if (id[0] === 'P') return null; const c = pos(id, S); return <circle key={`${id}-${i}`} cx={c.x} cy={c.y} r="7" fill="#fff" stroke="#2bb673" strokeWidth="3" />; })}
        </g>
      )}

      {/* every route on offer is drawn from the start, so a tap on its play button needs no preview */}
      {onGo && !drawing && you && [...destGroups.values()].flat().filter((i) => i !== sel).map((i) => (
        <polyline key={`route-${i}`} pointerEvents="none"
          points={[coords(you.space, S), ...plans[i].path.map((id) => pos(id, S))].map((c) => `${c.x},${c.y}`).join(' ')}
          fill="none" stroke="#22d3ee" strokeWidth="9" strokeLinecap="round" strokeLinejoin="round" strokeOpacity="0.95" strokeDasharray="1 15" />
      ))}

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
        const head = ringHeading(b.space.startsWith('R') ? Number(b.space.slice(1)) / N : 0);
        const k = S > 8 ? 1.3 : 1.7;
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
      {/* destinations: the play buttons are drawn last of all the pieces, so nothing can cover the one you tap */}
      {[...destGroups.entries()].map(([dest, idxs]) => {
        const c = pos(dest, S);
        const isSel = sel != null && idxs.includes(sel);
        return (
          <g key={dest} onClick={() => (onGo && idxs.length === 1 ? onGo(idxs[0]) : onPick?.(isSel && idxs.length > 1 ? idxs[(idxs.indexOf(sel!) + 1) % idxs.length] : idxs[0]))} style={{ cursor: 'pointer' }} data-testid={`dest-${dest}`}>
            <circle cx={c.x} cy={c.y} r="36" fill="transparent" />
            <circle cx={c.x} cy={c.y} r="31" fill={isSel ? '#ff3d81' : '#ffffff'} fillOpacity={isSel ? 0.97 : 0.9} stroke="#ff3d81" strokeWidth="5" className={isSel ? '' : 'pulse'} filter="url(#shadow)" />
            <text x={c.x} y={c.y + 9} textAnchor="middle" fontSize="25" fontWeight="900" fill={isSel ? '#fff' : '#ff3d81'}>{idxs.length > 1 ? idxs.length + '×' : plans[idxs[0]].bump ? '💥' : plans[idxs[0]].stopShort === 'bus' ? '💢' : plans[idxs[0]].stopShort ? '✋' : '▶'}</text>
            {onGo && !drawing && (() => {
              const txt = idxs.length === 1 ? 'Move here' : 'Pick a route';
              const w = txt.length * 12.5 + 24;
              const lx = Math.max(w / 2 + 3, Math.min(BOARD_W - w / 2 - 3, c.x));
              const ly = c.y < 95 ? c.y + 58 : c.y - 56;
              return (
                <g pointerEvents="none" data-testid="move-label">
                  <rect x={lx - w / 2} y={ly - 15} width={w} height="30" rx="15" fill="#ffd23f" stroke="#fff" strokeWidth="3" filter="url(#shadow)" />
                  <text x={lx} y={ly + 7} textAnchor="middle" fontSize="19" fontWeight="900" fill="#4a3300">{txt}</text>
                </g>
              );
            })()}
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
        <rect x="-300" y="-300" width="1600" height="1920" fill="transparent" data-testid="draw-pad" style={{ touchAction: 'none', cursor: 'crosshair' }}
          onPointerDown={penDown} onPointerMove={penMove} onPointerUp={penUp} onPointerCancel={penCancel} />
      )}
    </svg>
  );
}
