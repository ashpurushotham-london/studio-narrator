import { useEffect, useLayoutEffect, useReducer, useRef } from 'react';
import { CENTER, SCALES, bandPath, coords, outside, portalCoords, ringHeading, ringLen, sectorOf, warp, type Transport } from './shared/board';
import type { PublicPlayer } from './shared/types';
import type { CardFx, MoveAnim } from './useGameEvents';
import { COLORS, color, luma } from './palette';

const mixHex = (hex: string, to: number, k: number) => {
  const n = parseInt(hex.slice(1), 16);
  return '#' + [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => Math.round(v + (to - v) * k).toString(16).padStart(2, '0')).join('');
};
/** A light pastel of the player's colour: the picture of the transport is painted in it. */
const pastel = (hex: string) => mixHex(hex, 255, 0.8);
/** The solid disc behind a piece is exactly the player's colour. */
const discOf = (hex: string) => hex;
/** The picture on the disc: a light pastel of the colour, or, on a light colour (amber, ivory), a dark shade of it, so it always reads. */
const inkOf = (hex: string) => (luma(hex) > 0.6 ? mixHex(hex, 0, 0.72) : pastel(hex));
/** The line around your own piece: a neon colour, magenta for the one player colour that is cyan, so you can always find yourself. */
const neonFor = (hex: string) => (hex === COLORS[5] ? '#ff2bd6' : '#00f0ff');
import { TransportIcon, iconFacesLeft } from './TransportIcon';

type Pt = { x: number; y: number };
const pos = (id: string, S: number): Pt => (id[0] === 'P' ? portalCoords(Number(id.slice(1)), S) : coords(id, S));
const TOKEN_R = { H: 33, C: 40, B: 47 } as const;

/** People who ask their phone for less motion get pieces that simply arrive. */
const reduceMotion = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

interface Run {
  pts: Pt[];
  speed: number; // board units per second
  t0: number;
  hold: number; // seconds to wait at the start (while a card is still flying in)
  kind: MoveAnim['kind'];
  turbo: boolean;
  transport: Transport;
  cur: Pt;
  heading: number; // degrees
  lastPuff: number;
  steps: number; // footstep counter
}
interface Puff { id: number; x: number; y: number; t: number; kind: 'dust' | 'step' | 'flame' | 'ghost'; color?: string; rot: number; r: number }

const polyLen = (pts: Pt[]) => pts.reduce((n, p, i) => (i ? n + Math.hypot(p.x - pts[i - 1].x, p.y - pts[i - 1].y) : 0), 0);

/** The point `d` units along a polyline, and the direction of travel there. */
function along(pts: Pt[], d: number): { p: Pt; heading: number } | null {
  let left = d;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i];
    const l = Math.hypot(b.x - a.x, b.y - a.y);
    if (l < 0.001) continue;
    if (left <= l) {
      const k = left / l;
      return { p: { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k }, heading: (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI };
    }
    left -= l;
  }
  return null; // past the end
}

const PUFF_LIFE = { dust: 650, step: 1300, flame: 420, ghost: 700 } as const;
let puffId = 0;

interface Props {
  S: number;
  players: PublicPlayer[];
  youId: string;
  turnId?: string | null;
  anims: MoveAnim[];
  cardFx: CardFx[];
}

/**
 * Every piece on the board. Pieces drive along the roads when a move is announced (cars and buses kick up dust, walkers leave
 * footprints, Turbo trails flames), and the board shows what cards are doing to them: rain, mud, flood water, bubbles and auras.
 * It redraws on every animation frame while something moves, which is why it sits apart from the (heavy, still) board scenery.
 */
export function Pieces({ S, players, youId, turnId, anims, cardFx }: Props) {
  const [, force] = useReducer((n: number) => n + 1, 0);
  const runs = useRef(new Map<string, Run>());
  const lastTarget = useRef(new Map<string, Pt>());
  const seen = useRef(new Set<number>());
  const puffs = useRef<Puff[]>([]);
  const raf = useRef(0);
  const timers = useRef<number[]>([]);
  const N = ringLen(S);
  const heads = useRef(new Map<string, number>());

  const bySpace = new Map<string, PublicPlayer[]>();
  for (const p of players) bySpace.set(p.space, [...(bySpace.get(p.space) ?? []), p]);
  const targetOf = (p: PublicPlayer): Pt => {
    const c = coords(p.space, S);
    const mates = bySpace.get(p.space) ?? [p];
    if (p.repair) { // shifted just off the road, out to the grass
      if (p.space[0] === 'R') return outside(70, Number(p.space.slice(1)) / N);
      const dx = c.x - CENTER.x, dy = c.y - CENTER.y, len = Math.hypot(dx, dy) || 1;
      return { x: c.x + (dx / len) * 34, y: c.y + (dy / len) * 34 };
    }
    if (mates.length > 1) {
      const ang = (mates.indexOf(p) / mates.length) * Math.PI * 2 - Math.PI / 2;
      return { x: c.x + Math.cos(ang) * 20, y: c.y + Math.sin(ang) * 20 };
    }
    return c;
  };

  const frame = (now: number) => {
    raf.current = 0;
    for (const [pid, run] of runs.current) {
      const elapsed = (now - run.t0) / 1000 - run.hold;
      if (elapsed < 0) { run.cur = run.pts[0]; continue; }
      const ramp = 0.18;
      const d = elapsed < ramp ? (run.speed * elapsed * elapsed) / (2 * ramp) : run.speed * (elapsed - ramp / 2);
      const at = along(run.pts, d);
      if (!at) { runs.current.delete(pid); continue; } // arrived: the piece settles on its real space
      run.cur = at.p; run.heading = at.heading;
      if (now - run.lastPuff > (run.transport === 'H' ? 170 : 62)) {
        run.lastPuff = now; run.steps++;
        const rad = (at.heading * Math.PI) / 180;
        if (run.kind === 'rewind') puffs.current.push({ id: ++puffId, x: at.p.x, y: at.p.y, t: now, kind: 'ghost', rot: at.heading, r: 0, color: pid });
        else if (run.transport === 'H') {
          const side = run.steps % 2 ? 1 : -1;
          puffs.current.push({ id: ++puffId, x: at.p.x - Math.sin(rad) * 7 * side, y: at.p.y + Math.cos(rad) * 7 * side, t: now, kind: 'step', rot: at.heading, r: 3 });
        } else puffs.current.push({ id: ++puffId, x: at.p.x - Math.cos(rad) * 14, y: at.p.y - Math.sin(rad) * 14, t: now, kind: 'dust', rot: at.heading, r: 5 + Math.random() * 3 });
        if (run.turbo) puffs.current.push({ id: ++puffId, x: at.p.x - Math.cos(rad) * 20, y: at.p.y - Math.sin(rad) * 20, t: now, kind: 'flame', rot: at.heading, r: 14 });
      }
    }
    puffs.current = puffs.current.filter((q) => now - q.t < PUFF_LIFE[q.kind]);
    force();
    if (runs.current.size > 0 || puffs.current.length > 0) raf.current = requestAnimationFrame(frame);
  };
  const kick = () => { if (!raf.current) raf.current = requestAnimationFrame(frame); };

  // announce new moves: start from where the piece was drawn last, before this render moved it to its real space
  useLayoutEffect(() => {
    const motion = !reduceMotion();
    for (const a of anims) {
      if (seen.current.has(a.id)) continue;
      seen.current.add(a.id);
      if (!motion) continue;
      const startRun = () => {
        const player = players.find((p) => p.id === a.pid);
        if (!player) return;
        const live = runs.current.get(a.pid);
        // start from the space the event says the piece left, or from where it was last drawn when that is the same place
        const shownBefore = lastTarget.current.get(a.pid);
        const named = a.from ? pos(a.from, S) : null;
        const from = live?.cur ?? (named && !(shownBefore && Math.hypot(shownBefore.x - named.x, shownBefore.y - named.y) < 45) ? named : shownBefore ?? named ?? targetOf(player));
        const pts = a.spaces.map((id) => pos(id, S));
        if (live && live.kind !== 'rewind') { // a slide-back after a crash carries on from the end of the drive
          live.pts.push(...pts);
          return;
        }
        const all = [from, ...pts];
        const len = polyLen(all);
        if (len < 1) return;
        const run: Run = { pts: all, speed: len / (a.ms / 1000), t0: performance.now(), hold: 0, kind: a.kind, turbo: !!a.turbo, transport: a.transport, cur: from, heading: 0, lastPuff: 0, steps: 0 };
        runs.current.set(a.pid, run);
        kick();
      };
      const player = players.find((p) => p.id === a.pid);
      if (a.delay && player) {
        // hold the piece where it was until the card has landed
        const from = lastTarget.current.get(a.pid) ?? targetOf(player);
        const run: Run = { pts: [from, from], speed: 1, t0: performance.now(), hold: (a.delay + 4000) / 1000, kind: a.kind, turbo: false, transport: 'C', cur: from, heading: 0, lastPuff: 0, steps: 0 };
        runs.current.set(a.pid, run);
        kick();
        timers.current.push(window.setTimeout(() => { runs.current.delete(a.pid); startRun(); kick(); }, a.delay));
      } else startRun();
    }
    for (const p of players) lastTarget.current.set(p.id, runs.current.get(p.id)?.cur ?? targetOf(p));
    force();
  }, [anims]); // eslint-disable-line react-hooks/exhaustive-deps
  useLayoutEffect(() => { for (const p of players) if (!runs.current.has(p.id)) lastTarget.current.set(p.id, targetOf(p)); });
  useEffect(() => () => { cancelAnimationFrame(raf.current); timers.current.forEach(clearTimeout); }, []);

  const now = performance.now();
  const shown = (p: PublicPlayer): Pt => runs.current.get(p.id)?.cur ?? targetOf(p);
  const colorOf = (pid: string) => { const q = players.find((x) => x.id === pid); return q ? color(q.color) : '#fff'; };

  return (
    <g data-testid="pieces">
      {/* footprints, dust and flames behind moving pieces */}
      {puffs.current.map((q) => {
        const age = (now - q.t) / PUFF_LIFE[q.kind];
        if (q.kind === 'step') return <ellipse key={q.id} cx={q.x} cy={q.y} rx="4" ry="2.6" transform={`rotate(${q.rot} ${q.x} ${q.y})`} fill="#3b2a14" opacity={0.45 * (1 - age)} />;
        if (q.kind === 'dust') return <circle key={q.id} cx={q.x} cy={q.y} r={q.r * (1 + age * 1.1)} fill="#efe3c4" opacity={0.55 * (1 - age)} />;
        if (q.kind === 'flame') return <text key={q.id} x={q.x} y={q.y + 6} textAnchor="middle" fontSize={q.r * (1.3 - age * 0.6)} opacity={1 - age}>🔥</text>;
        const ghost = players.find((x) => x.id === q.color);
        return <circle key={q.id} cx={q.x} cy={q.y} r={ghost ? TOKEN_R[ghost.transport] * (1 - age * 0.3) : 20} fill={ghost ? color(ghost.color) : '#fff'} opacity={0.5 * (1 - age)} stroke="#fff" strokeWidth="2" strokeDasharray="4 4" />;
      })}

      {/* marsh: the farmland between two spokes turns to bubbling mud, and stays that way until the player has dealt with it */}
      {players.filter((p) => p.pending === 'marsh').map((p) => {
        const i = sectorOf(p.space) ?? 0;
        const k0 = SCALES.inner + 0.03, k1 = SCALES.outer - 0.1;
        const d = bandPath((i + 0.04) / S, (i + 0.96) / S, k0, k1, 16);
        return (
          <g key={`marsh-${p.id}`} pointerEvents="none" className="marsh" data-testid="marsh-fx">
            <path d={d} fill="#5c4026" opacity=".82" />
            <path d={d} fill="url(#mudBlobs)" opacity=".5" />
            {Array.from({ length: 9 }, (_, k) => {
              const q = warp(k0 + 0.03 + (((k * 37) % 100) / 100) * (k1 - k0 - 0.06), (i + 0.1 + (((k * 53) % 100) / 100) * 0.8) / S);
              return <circle key={k} cx={q.x} cy={q.y} r={4 + (k % 3) * 2} className="mud-bubble" style={{ animationDelay: `${(k % 5) * 0.35}s` }} fill="#8b6a3f" stroke="#d1b17b" strokeWidth="1.5" />;
            })}
          </g>
        );
      })}

      {/* flood: water fills the last road between the inner ring and the Core */}
      {players.filter((p) => p.pending === 'flood').map((p) => {
        const m = /^C(\d+)$/.exec(p.space);
        const i = m ? Number(m[1]) : null;
        if (i == null) return null;
        const a = warp(SCALES.inner - 0.012, i / S), b = warp(SCALES.core + 0.03, i / S);
        const len = Math.hypot(a.x - b.x, a.y - b.y);
        return (
          <g key={`flood-${p.id}`} pointerEvents="none" data-testid="flood-fx">
            <line x1={b.x} y1={b.y} x2={a.x} y2={a.y} stroke="#1f6fb8" strokeWidth="34" strokeLinecap="round" opacity=".55" />
            <line x1={b.x} y1={b.y} x2={a.x} y2={a.y} stroke="#4fb4ff" strokeWidth="26" strokeLinecap="round" className="flood-rise" style={{ strokeDasharray: len, ['--len' as string]: len } as React.CSSProperties} />
            <line x1={b.x} y1={b.y} x2={a.x} y2={a.y} stroke="#e8f7ff" strokeWidth="3" strokeLinecap="round" strokeDasharray="6 12" className="flood-wave" opacity=".8" />
          </g>
        );
      })}

      {/* the pieces */}
      {players.map((p) => {
        const c = shown(p);
        const run = runs.current.get(p.id);
        const rad = TOKEN_R[p.transport];
        const turn = p.id === turnId, me = p.id === youId;
        const tags = [p.pending === 'marsh' ? '🌾' : p.pending === 'flood' ? '🌊' : '', p.skip > 0 && !p.repair ? '⏭️' : '', p.repair ? '🔧' : '', p.dented && !p.repair ? '💢' : ''].filter(Boolean).join('');
        const bob = run && now - run.t0 > run.hold * 1000 ? (run.transport === 'H' ? Math.abs(Math.sin(now / 90)) * -3 : Math.sin(now / 60) * 0.8) : 0;
        const seat = players.indexOf(p);
        const head = run ? run.heading : p.space[0] === 'R' ? ringHeading(Number(p.space.slice(1)) / N) : heads.current.get(p.id) ?? 0;
        heads.current.set(p.id, head);
        // facing: along the travel direction when it goes sideways; on the up and down stretches by the half of the board it is on
        // (right half faces right, left half faces left), so a piece going round the loop never flips mid-side
        const cosH = Math.cos((head * Math.PI) / 180);
        const right = Math.abs(cosH) > 0.3 ? cosH > 0 : c.x >= CENTER.x;
        // On the ring, "out" is the way to the grass (left of the way of travel) and "in" the way to the middle of the board.
        // The name tag always goes on the inside of the track, the turn arrow and status icons on the outside, so neither covers the road ahead.
        const onRingNow = p.space[0] === 'R' && (!run || run.pts.every((q) => Math.hypot(q.x - CENTER.x, q.y - CENTER.y) > 300));
        const hr = (head * Math.PI) / 180;
        const out = onRingNow ? { x: Math.sin(hr), y: -Math.cos(hr) } : { x: 0, y: -1 };
        const inn = { x: -out.x, y: -out.y };
        const nameDir = p.repair ? out : inn; // a piece in repair stands out on the grass: its name stays off the road
        const mates = bySpace.get(p.space) ?? [p];
        const stack = mates.length > 1 ? mates.indexOf(p) * 34 : 0;
        const lift = turn ? 44 : 0; // status icons sit beyond the turn arrow
        const ink = p.repair ? '#dfe3e8' : inkOf(color(p.color));
        const light = luma(color(p.color)) > 0.6;
        const neon = neonFor(color(p.color));
        const fxFor = cardFx.filter((f) => (f.to ?? f.by) === p.id && f.card !== 'reverse');
        return (
          <g key={p.id} data-pid={p.id} data-moving={run ? '1' : undefined} style={{ transform: `translate(${c.x}px, ${c.y}px)`, transition: run ? 'none' : 'transform .45s ease-out' }}>
            {p.repair && <circle r={rad + 9} fill="#000" fillOpacity=".25" stroke="#ffb703" strokeWidth="4" />}
            {/* a bubble (Shield) or a golden aura (Invincible) around the piece for as long as it protects */}
            {p.shield === 'shield' && (
              <g className="bubble" data-testid="shield-fx">
                <circle r={rad + 14} fill="url(#bubbleFill)" stroke="#d9f3ff" strokeWidth="4" strokeOpacity=".95" />
                <path d={`M${-(rad + 8)},${-4} A${rad + 8},${rad + 8} 0 0 1 ${-5},${-(rad + 8)}`} fill="none" stroke="#fff" strokeWidth="5" strokeLinecap="round" opacity=".9" />
              </g>
            )}
            {p.shield === 'invincible' && (
              <g data-testid="invincible-fx">
                <circle r={rad + 20} fill="url(#auraFill)" className="aura" />
                <g className="aura-rays">
                  {Array.from({ length: 10 }, (_, k) => <line key={k} x1="0" y1={-(rad + 12)} x2="0" y2={-(rad + 32)} stroke="#ffd23f" strokeWidth="5" strokeLinecap="round" transform={`rotate(${k * 36})`} />)}
                </g>
              </g>
            )}
            <g opacity={p.repair ? 0.7 : 1} transform={`translate(0 ${bob})`}>
              {/* a solid disc in the player's own colour, with the transport's picture painted in a light pastel of it, turned the way it is travelling */}
              {me && !p.repair && <circle r={rad + 5} fill="none" stroke={neon} strokeWidth="15" strokeOpacity=".32" />}
              <circle r={me ? rad + 3 : rad} fill={p.repair ? '#6b7480' : discOf(color(p.color))} stroke={p.repair ? '#3f4650' : me ? neon : mixHex(discOf(color(p.color)), 0, light ? 0.5 : 0.3)} strokeWidth={me ? 9 : 5} filter="url(#shadow)" />
              <g transform={`scale(${(right ? 1 : -1) * (iconFacesLeft(p.transport, seat) ? -1 : 1)} 1)`}>
                <TransportIcon t={p.transport} seat={seat} tint={ink} size={rad * 1.74} x={-rad * 0.87} y={-rad * 0.87} />
              </g>
              {p.hasKey && <text x={rad * 0.5} y={-rad * 0.5} fontSize="20">🗝️</text>}
            </g>
            {/* the player's name, in capitals, floats on the inside of the track and travels with the piece */}
            {(() => {
              const nm = (p.name.length > 9 ? p.name.slice(0, 8) + '…' : p.name).toUpperCase();
              const w = Math.max(58, nm.length * 17.5 + 20);
              const dc = p.repair ? '#6b7480' : discOf(color(p.color));
              // the tag's centre: just past the disc, far enough along its own direction that the whole tag is clear of the piece
              const dist = rad + (me ? 9 : 6) + Math.abs(nameDir.x) * (w / 2) + Math.abs(nameDir.y) * 15 + stack;
              // keep the whole tag on the board: a repaired piece stands out on the grass, close to the edge
              const tx = Math.min(Math.max(c.x + nameDir.x * dist, w / 2 + 6), 1000 - w / 2 - 6) - c.x;
              return (
                <g transform={`translate(${tx} ${nameDir.y * dist})`} pointerEvents="none" data-testid="piece-name">
                  <rect x={-w / 2} y={-15} width={w} height={30} rx={15} fill={mixHex(dc, 0, light && !p.repair ? 0.55 : 0.15)} stroke="#fff" strokeWidth="2.5" />
                  <text y={8} textAnchor="middle" fontSize="22" fontWeight="900" fill="#fff" stroke="#10202b" strokeWidth="3.2" strokeLinejoin="round" paintOrder="stroke">{nm}</text>
                </g>
              );
            })()}
            {tags && <text transform={`translate(${out.x * (rad + 16 + lift)} ${out.y * (rad + 16 + lift) + 7})`} textAnchor="middle" fontSize="22">{tags}</text>}
            {/* whose turn it is: a bouncing arrow over the piece (a ring would look like a Shield) */}
            {turn && (
              <g transform={`translate(${out.x * (rad + 24)} ${out.y * (rad + 24)}) rotate(${(Math.atan2(-out.y, -out.x) * 180) / Math.PI - 90})`} pointerEvents="none" data-testid="turn-arrow">
                <g className="turn-arrow">
                  <path d="M-17,-15 L17,-15 L0,14 Z" fill={color(p.color)} stroke="#fff" strokeWidth="4.5" strokeLinejoin="round" />
                </g>
              </g>
            )}
            {/* rain: a small grey cloud drizzling on a player whose next roll is halved */}
            {p.rain && (
              <g transform={`translate(${out.x * (rad + 26 + lift)} ${out.y * (rad + 26 + lift)})`} data-testid="rain-fx">
                <ellipse cx="-9" cy="2" rx="13" ry="9" fill="#8d9aa8" /><ellipse cx="7" cy="-2" rx="15" ry="11" fill="#a3afbc" /><ellipse cx="0" cy="5" rx="19" ry="8" fill="#8d9aa8" />
                {[-10, 0, 10].map((x, k) => <line key={k} x1={x} y1="12" x2={x - 3} y2="22" className="drop" style={{ animationDelay: `${k * 0.22}s` }} stroke="#6ec6ff" strokeWidth="2.5" strokeLinecap="round" />)}
              </g>
            )}
            {/* moments: the card has just landed on this piece */}
            {fxFor.map((f) => {
              const ms = f.delay;
              if (f.card === 'rain') {
                return (
                  <g key={f.id} className="fx-rain" style={{ animationDelay: `${ms}ms`, animationDuration: `${f.dur}ms` }} pointerEvents="none" data-testid="fx-rain">
                    <g transform={`translate(0 ${-rad - 46}) scale(2.3)`}>
                      <ellipse cx="-14" cy="3" rx="16" ry="11" fill="#5c6877" /><ellipse cx="8" cy="-3" rx="19" ry="13" fill="#6f7c8c" /><ellipse cx="0" cy="6" rx="24" ry="10" fill="#5c6877" />
                    </g>
                    {Array.from({ length: 14 }, (_, k) => <line key={k} x1={-46 + k * 7} y1={-rad - 20} x2={-52 + k * 7} y2={-rad - 4} className="drop heavy" style={{ animationDelay: `${ms + (k % 5) * 110}ms`, animationIterationCount: Math.round(f.dur / 520) }} stroke="#9bd8ff" strokeWidth="3" strokeLinecap="round" />)}
                  </g>
                );
              }
              if (f.card === 'turbo') {
                return (
                  <g key={f.id} className="fx-turbo" style={{ animationDelay: `${ms}ms`, animationDuration: `${f.dur}ms` }} pointerEvents="none" data-testid="fx-turbo">
                    {Array.from({ length: 12 }, (_, k) => <line key={k} x1="0" y1={-(rad + 8)} x2="0" y2={-(rad + 44)} stroke={k % 2 ? '#ff9f1c' : '#ffe27a'} strokeWidth="5" strokeLinecap="round" transform={`rotate(${k * 30})`} />)}
                    {[-26, -9, 9, 26].map((x, k) => <text key={k} x={x} y={rad + 30} textAnchor="middle" fontSize="34" className="flame">🔥</text>)}
                  </g>
                );
              }
              if (f.card === 'shield' || f.card === 'invincible') {
                return <circle key={f.id} r={rad + 12} className="fx-pop" style={{ animationDelay: `${ms}ms`, animationIterationCount: Math.max(1, Math.round(f.dur / 900)) }} fill="none" stroke={f.card === 'invincible' ? '#ffd23f' : '#9be3ff'} strokeWidth="6" pointerEvents="none" />;
              }
              return null;
            })}
          </g>
        );
      })}

      {/* reverse: ghosts of the spaces the piece slid back through, fading in turn */}
      {cardFx.filter((f) => f.card === 'reverse' && f.path?.length).map((f) => (
        <g key={f.id} pointerEvents="none" data-testid="fx-reverse">
          {f.path!.map((id, k) => {
            const c = pos(id, S);
            return (
              <g key={k} className="fx-ghost" style={{ animationDelay: `${f.delay + k * 70}ms` }}>
                <circle cx={c.x} cy={c.y} r="15" fill={colorOf(f.to ?? f.by)} stroke="#fff" strokeWidth="2.5" strokeDasharray="4 4" />
                <text x={c.x} y={c.y + 6} textAnchor="middle" fontSize="16">⏪</text>
              </g>
            );
          })}
        </g>
      ))}
    </g>
  );
}
