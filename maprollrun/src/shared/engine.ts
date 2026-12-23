import {
  PORTAL_COST, angleOf, isStartSpace, coords, halfRing, isFarmland, isRing, mod, neighbours, parse, portalRingSpace, portalsFor, progressOf,
  portalCoords, ringLen, sectorOf, spokesFor, startSpace, vehicleSpace, type Transport,
} from './board';
import { TRACE, bestPrefix, distToPoly, polyLen, type Pt } from './trace';
import { CARDS, CARD_KINDS, type CardKind } from './cards';
import type { Held, Look, Action, Blocker, GameEvent, Pending, Plan, Player, PublicPlayer, Room, Snapshot, Turn, View } from './types';

export type Rng = () => number;
export const MAX_PLAYERS = 12;
export const HAND_SIZE = 5;
const AWAY_MS = 75_000;
export const BOT_NAMES = ['Ada', 'Bolt', 'Cleo', 'Dash', 'Echo', 'Fizz', 'Gus', 'Hana', 'Iggy', 'Juno', 'Kit', 'Lumi'];
const MAX_PLANS = 500;
export const BLOCKER_LIFE_MS = 60_000; // a roadblock stays this long, then drives off and turns up somewhere else
export const BLOCKER_LEAVE_MS = 2_600; // time it takes to turn left and leave the board
export const BLOCKER_BACK = 3; // spaces a car or bus slides back after running into one

export type ActResult = { ok: true } | { ok: false; error: string };
const fail = (error: string): ActResult => ({ ok: false, error });
const OK: ActResult = { ok: true };

export const randomId = (rng: Rng, n = 12) => Array.from({ length: n }, () => 'abcdefghjkmnpqrstuvwxyz23456789'[Math.floor(rng() * 31)]).join('');
export const cleanName = (raw: string) => String(raw ?? '').replace(/\s+/g, ' ').trim().slice(0, 14);

function shuffle<T>(a: T[], rng: Rng): T[] {
  const out = a.slice();
  for (let i = out.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [out[i], out[j]] = [out[j], out[i]]; }
  return out;
}

export function freshDeck(rng: Rng): CardKind[] {
  const all: CardKind[] = [];
  for (const k of CARD_KINDS) for (let i = 0; i < CARDS[k].count; i++) all.push(k);
  return shuffle(all, rng);
}

function log(room: Room, text: string) {
  room.logN += 1;
  room.log.push({ n: room.logN, text });
  if (room.log.length > 40) room.log.splice(0, room.log.length - 40);
}

function emit(room: Room, ev: Omit<GameEvent, 'n'>) {
  room.eventN = (room.eventN ?? 0) + 1;
  (room.events ??= []).push({ n: room.eventN, ...ev });
  if (room.events.length > 40) room.events.splice(0, room.events.length - 40);
}

const active = (p: Player) => !p.out && p.finishedRank == null;
const byId = (room: Room, id: string) => room.players.find((p) => p.id === id);

function makePlayer(id: string, token: string, name: string, color: number, now: number): Player {
  return {
    id, token, name, color, spoke: 0, transport: 'H', space: 'R0', trail: [], outer: 0, half: false, lap: false, keyPortal: 0,
    hasKey: false, visited: [], hand: [], skip: 0, repair: false, dmg: 0, rain: false, shield: null, pending: null, footpathOnly: null,
    noCore: false, finishedRank: null, out: false, lastSeen: now,
  };
}

export function newRoom(code: string, hostName: string, now: number, rng: Rng) {
  const player = makePlayer(randomId(rng), randomId(rng, 20), hostName, 0, now);
  const room: Room = {
    code, version: 1, createdAt: now, updatedAt: now, phase: 'lobby', mode: 'first', hostId: player.id, S: 8, players: [player],
    deck: [], discard: [], turn: null, finished: [], log: [], logN: 0,
  };
  return { room, player };
}

export function joinRoom(room: Room, rawName: string, now: number, rng: Rng): { ok: true; player: Player } | { ok: false; error: string } {
  const name = cleanName(rawName);
  if (!name) return { ok: false, error: 'Pick a name between 1 and 14 characters.' };
  if (room.phase !== 'lobby') return { ok: false, error: 'That game has already started.' };
  if (room.players.length >= MAX_PLAYERS) return { ok: false, error: 'This room is full (12 players).' };
  if (room.players.some((p) => p.name.toLowerCase() === name.toLowerCase())) return { ok: false, error: 'Someone already has that name. Pick another.' };
  const player = makePlayer(randomId(rng), randomId(rng, 20), name, room.players.length, now);
  room.players.push(player);
  bump(room, now);
  return { ok: true, player };
}

export function touch(room: Room, playerId: string, now: number): boolean {
  const p = byId(room, playerId);
  if (!p) return false;
  const stale = now - p.lastSeen > 20_000;
  p.lastSeen = now;
  if (stale) { room.updatedAt = now; room.version += 1; }
  return stale;
}

function bump(room: Room, now: number) { room.updatedAt = now; room.version += 1; }

// ---------------------------------------------------------------- geometry helpers

export const ownerOfStart = (room: Room, space: string) => room.players.find((p) => active(p) && startSpace(p.spoke) === space);
export const isSafe = (_room: Room, space: string) => isStartSpace(space);
/** `lap` means the player has driven at least half the outer ring (a semicircle); with the key that opens their spoke into the Core. */
export const unlocked = (p: Pick<Player, 'lap' | 'hasKey'>) => p.lap && p.hasKey;

/** The spokes that are open roads into the Core: those of players who hold their key (and have driven half the ring), drawn wide on the board. */
export function readySpokes(room: Room): Set<number> {
  const out = new Set<number>();
  for (const o of room.players) if (unlocked(o)) out.add(o.spoke);
  return out;
}

function occupants(room: Room, space: string, except?: string) {
  return room.players.filter((o) => active(o) && !o.repair && o.space === space && o.id !== except);
}

// ---------------------------------------------------------------- roadblocks

/** Roadblocks appear only at small tables: 3 players or fewer. */
export const MAX_ROADBLOCK_PLAYERS = 3;

/** One roadblock per 24 outer-ring spaces: 2 on the 48-space board, 3 on the 72-space board. */
export const blockerCount = (S: number) => Math.max(1, Math.floor(ringLen(S) / 24));

/** A roadblock that is still in the way (one that is driving off no longer blocks). */
export const blockerAt = (room: Room, space: string): Blocker | undefined =>
  isRing(space) ? (room.blockers ?? []).find((b) => !b.leaving && b.space === space) : undefined;

/** A random free outer-ring space: not a start, not a portal space, nobody standing on it, and well away from other roadblocks. */
function pickBlockerSpace(room: Room, rng: Rng, avoid: Blocker | null): string | null {
  const L = ringLen(room.S);
  const taken = new Set(room.players.filter((o) => !o.out && o.finishedRank == null).map((o) => o.space));
  const others = (room.blockers ?? []).filter((b) => b !== avoid);
  const far = (n: number, gap: number) => others.every((b) => { const m = Number(b.space.slice(1)); const d = Math.abs(m - n); return Math.min(d, L - d) >= gap; });
  for (const gap of [8, 3, 1]) {
    const cands: string[] = [];
    for (let n = 0; n < L; n++) {
      if (n % 6 === 0 || n % 6 === 3) continue;
      const id = `R${n}`;
      if (taken.has(id) || !far(n, gap)) continue;
      if (avoid && avoid.space === id) continue;
      cands.push(id);
    }
    if (cands.length) return cands[Math.floor(rng() * cands.length)];
  }
  return null;
}

function spawnBlockers(room: Room, rng: Rng, now: number) {
  room.blockers = [];
  if (room.players.filter((p) => !p.out).length > MAX_ROADBLOCK_PLAYERS) return; // a crowded ring is busy enough without roadblocks
  for (let i = 0; i < blockerCount(room.S); i++) {
    const space = pickBlockerSpace(room, rng, null);
    if (space) room.blockers.push({ id: i, space, since: now, gen: 1 });
  }
}

/** Roadblocks come and go by the clock. Nothing changes while a player is choosing a move, so the routes they see stay true. */
function tickBlockers(room: Room, now: number, rng: Rng): boolean {
  if (room.phase !== 'playing' || !room.blockers?.length || room.turn?.stage === 'rolled') return false;
  let changed = false;
  for (const b of room.blockers) {
    if (b.leaving != null) {
      if (now - b.leaving < BLOCKER_LEAVE_MS) continue;
      const space = pickBlockerSpace(room, rng, b);
      if (!space) continue;
      b.space = space; b.since = now; b.gen += 1; delete b.leaving;
      changed = true;
    } else if (now - b.since >= BLOCKER_LIFE_MS) {
      b.leaving = now;
      changed = true;
    }
  }
  return changed;
}

/**
 * What a car or bus does to the pieces standing on a space it enters. The rules are simple:
 * walkers hit nothing; a car sends walkers and cars to repair; a bus takes two car hits (the first one stops the car just behind it);
 * a bus sends anything to repair in one hit. Start spaces, shields and freshly repaired pieces are safe.
 */
function clash(room: Room, p: Player, space: string): { hit: Player[]; dent: Player | null } {
  const none = { hit: [] as Player[], dent: null as Player | null };
  if (p.transport === 'H' || isSafe(room, space)) return none;
  const here = occupants(room, space, p.id).filter((o) => !o.shield);
  if (!here.length) return none;
  if (p.transport === 'B') return { hit: here, dent: null };
  const sturdy = here.find((o) => o.transport === 'B' && !o.dmg);
  if (sturdy) return { hit: [], dent: sturdy }; // the first hit on a bus only dents it, and the car stays behind it
  return { hit: here, dent: null };
}

// ---------------------------------------------------------------- planning a move

interface Sim {
  space: string; left: number; outer: number; half: boolean; lap: boolean; hasKey: boolean;
  visited: number[]; path: string[]; portals: number[];
  free?: boolean; // a drawn line has been followed to its end: the rest of the route is up to the game
}

function allowed(p: Player, to: string): boolean {
  if (p.footpathOnly != null) {
    const t = parse(to);
    if ((t.t === 'A' || t.t === 'B') && t.i === p.footpathOnly) return false;
  }
  if (p.noCore) {
    if (to === 'CORE') return false;
    if (to[0] === 'C') return false;
  }
  return true;
}

/** The portals still worth visiting for this player: their own window, minus any whose key another player has already taken. */
export function openPortals(room: Room, p: Player): number[] {
  return portalsFor(p.spoke, room.S).filter((j) => { const by = room.spent?.[j]; return by === undefined || by === p.id; });
}

/** Invincible drives straight through roadblocks. */
const ignoresRoadblocks = (p: Player) => p.shield != null; // Shield and Invincible both drive straight through

/** Give every player a different portal for their key, each inside their own window, in a random way. */
function assignKeys(windows: number[][], rng: Rng): number[] {
  const n = windows.length;
  const out = new Array<number>(n).fill(-1);
  const taken = new Set<number>();
  const order = shuffle(Array.from({ length: n }, (_, i) => i), rng);
  const solve = (k: number): boolean => {
    if (k === n) return true;
    const i = order[k];
    for (const j of shuffle(windows[i], rng)) {
      if (taken.has(j)) continue;
      taken.add(j); out[i] = j;
      if (solve(k + 1)) return true;
      taken.delete(j);
    }
    return false;
  };
  if (!solve(0)) windows.forEach((w, i) => { out[i] = w[Math.floor(rng() * w.length)]; });
  return out;
}

type Mover = { trail: Snapshot[]; space: string; outer: number; half: boolean; lap: boolean };

/** Send a mover back over the spaces they most recently travelled. */
function retrace(v: Mover, n: number, via?: string[]) {
  let snap: Snapshot | undefined;
  for (let i = 0; i < n && v.trail.length; i++) { snap = v.trail.shift(); if (snap && via) via.push(snap.space); }
  if (snap) { v.space = snap.space; v.outer = snap.outer; v.half = snap.half; v.lap = snap.lap; }
}

/** Cars and buses live on the outer ring (and their own open spoke). A piece pushed back onto a footpath carries on as a walker. */
function settleTransport(room: Room, v: Player) {
  if (v.transport !== 'H' && !vehicleSpace(v.space, v.spoke, unlocked(v), readySpokes(room))) {
    v.transport = 'H';
    log(room, `${v.name} ends up on a footpath, where only walkers can go, and carries on on foot.`);
  }
}

/** Walk a copy of a player along a path, so a roadblock's slide-back can be shown before the move is chosen. */
function stepSim(c: Mover, item: string, spoke: number, S: number) {
  c.trail.unshift({ space: c.space, outer: c.outer, half: c.half, lap: c.lap });
  if (c.trail.length > 12) c.trail.length = 12;
  const ring = isRing(c.space) && isRing(item);
  if (ring) c.outer += 1;
  c.space = item;
  const prog = progressOf(item, spoke, S);
  if (prog != null && prog >= halfRing(S)) c.half = true;
  if (c.outer >= halfRing(S)) c.lap = true; // half the outer ring driven
}

/**
 * A drawn line limits the search to spaces close to it, so even a very long roll can be checked against a stroke.
 * Once a route reaches the spot where the line ended (`endZone`) it is free to go anywhere: the game fills in the rest.
 */
interface Guide { near: (id: string) => boolean; endZone: (id: string) => boolean }

export function plansFor(room: Room, p: Player, steps: number, guide?: Guide): Plan[] {
  const near = guide?.near;
  const cap = guide ? 3000 : MAX_PLANS;
  const S = room.S, need = halfRing(S);
  const myPortals = openPortals(room, p);
  const ready = readySpokes(room);
  // the shortest way into the Core (a player holding the key counts the rest of the lap too)
  const toCore = p.hasKey ? stepsToCore(room, p, p.space, p.outer, p.lap || p.outer >= need) : 999;
  // the Core needs the exact roll, so a roll bigger than the shortest way in cannot use it. Such a roll may only be spent on moves that
  // finish closer to the Core than the piece is now (an exact road in through another open spoke, or part of the way along a longer
  // one); when there is none the piece simply waits for its next turn
  const coreOnly = toCore < 999 && steps > toCore;
  let budget = 150000; // a long roll for a walker near the Core has a great many roads to look at: stop looking after a while
  const wait: Plan = { path: [], dest: p.space, portals: [], steps: 0, outer: p.outer, lap: p.lap, stopShort: 'core' };
  const lb = (space: string, outer: number, lap: boolean) => stepsToCore(room, p, space, outer, lap);
  const out = new Map<string, Plan>();
  const record = (s: Sim, blocked: boolean) => {
    if (coreOnly && s.space !== 'CORE' && (blocked || lb(s.space, s.outer, s.lap) >= toCore)) return; // only moves that use the whole roll and end closer
    const key = s.path.join('>');
    if (!out.has(key)) out.set(key, { path: s.path, dest: s.space, portals: s.portals, blocked: blocked || undefined, steps: steps - s.left, outer: s.outer, lap: s.lap });
  };
  const go = (s: Sim) => {
    if (out.size >= cap || --budget < 0) return;
    if (s.space === 'CORE' || s.left === 0) return record(s, false);
    let moved = false;
    // standing beside a portal with too few steps left to open it: the player may stop here and open it next turn
    const here = parse(s.space);
    if (!coreOnly && here.t === 'R' && here.n % 6 === 3 && s.half && s.path.length > 0) {
      const jj = (here.n - 3) / 6;
      if (myPortals.includes(jj) && !s.visited.includes(jj) && s.left < PORTAL_COST[p.transport]) {
        const key = s.path.join('>');
        if (!out.has(key)) out.set(key, { path: s.path, dest: s.space, portals: s.portals, steps: steps - s.left, outer: s.outer, lap: s.lap, stopsAtPortal: jj });
        if (p.transport !== 'H') return; // a car or bus cannot drive on past a portal it has no steps left to open: it stops beside it
      }
    }
    // visit an access key portal from the ring
    const pr = parse(s.space);
    if (pr.t === 'R' && pr.n % 6 === 3 && s.half) {
      const j = (pr.n - 3) / 6;
      // a car or bus has no choice: every access key portal its road passes is opened (a walker may choose to walk on by)
      const forced = p.transport !== 'H';
      if (myPortals.includes(j) && !s.visited.includes(j) && s.left >= PORTAL_COST[p.transport] && (forced || !near || s.free || near(`P${j}`))) {
        const after: Sim = { ...s, left: s.left - PORTAL_COST[p.transport], visited: [...s.visited, j], hasKey: s.hasKey || p.keyPortal === j, path: [...s.path, `P${j}`], portals: [...s.portals, j] };
        const fits = !(coreOnly && lb(s.space, s.outer, s.lap) - after.left >= toCore); // (with a roll bigger than the shortest way in, only portals that still leave a way to end closer)
        if (fits) {
          moved = true;
          if (guide && !s.free && guide.endZone(`P${j}`)) after.free = true; // a line that ends at the portal: the game finishes the road from here
          go(after);
          if (forced) return;
        } else moved = true;
      }
    }
    const unl = s.lap && s.hasKey;
    for (const e of neighbours(s.space, S, p.transport, p.spoke, unl, ready)) {
      if (e.to === p.space || s.path.includes(e.to)) continue; // only ever forward: a route never doubles back over a space it has already used
      if (!allowed(p, e.to)) continue;
      if (near && !s.free && !near(e.to)) { moved = true; continue; } // off the drawn line: not a dead end, just not wanted
      // a car or bus that reaches a roadblock runs into it: the rest of the roll is lost and it slides back
      if (p.transport !== 'H' && !ignoresRoadblocks(p) && blockerAt(room, e.to)) {
        moved = true;
        if (coreOnly) continue;
        // the road ahead is blocked: the mover may stop just before it (the rest of the roll is lost) ...
        const sk = s.path.join('>');
        if (!out.has(sk)) out.set(sk, { path: s.path, dest: s.space, portals: s.portals, steps: steps - s.left, outer: s.outer, lap: s.lap, stopShort: 'roadblock' });
        if (s.left < 1) continue;
        const hit = advance(s, e.to, !!e.ring, 1, need, p.spoke, S);
        const key = hit.path.join('>');
        if (!out.has(key)) {
          const c: Mover = { trail: p.trail.map((x) => ({ ...x })), space: p.space, outer: p.outer, half: p.half, lap: p.lap };
          for (const item of hit.path) if (item[0] !== 'P') stepSim(c, item, p.spoke, S);
          retrace(c, BLOCKER_BACK);
          out.set(key, { path: hit.path, dest: e.to, portals: hit.portals, steps, outer: c.outer, lap: c.lap, bump: true, bounceTo: c.space });
        }
        continue;
      }
      // a car that meets a sturdy bus hits it once and stays right behind it: the rest of the roll is lost
      if (clash(room, p, e.to).dent) {
        moved = true;
        if (coreOnly) continue;
        const key = [...s.path, e.to].join('>');
        if (!out.has(key)) out.set(key, { path: [...s.path, e.to], dest: s.space, portals: s.portals, steps: steps - s.left, outer: s.outer, lap: s.lap, stopShort: 'bus' });
        continue;
      }
      // the Core needs an exact roll: it is entered with the very last step
      if (e.to === 'CORE' && s.left !== 1) continue;
      moved = true;
      const next = advance(s, e.to, !!e.ring, 1, need, p.spoke, S);
      if (coreOnly && e.to !== 'CORE' && lb(next.space, next.outer, next.lap) - next.left >= toCore) continue; // cannot end closer to the Core from there
      if (guide && !s.free && guide.endZone(e.to)) next.free = true;
      go(next);
    }
    if (!moved) record(s, true);
  };
  go({ space: p.space, left: steps, outer: p.outer, half: p.half, lap: p.lap || p.outer >= need, hasKey: p.hasKey, visited: p.visited.slice(), path: [], portals: [] });
  // the routes that use the whole roll going forward; a dead end that falls short is only kept when nothing else exists
  const all = [...out.values()];
  if (coreOnly) return all.length ? all : [wait];
  const full = all.filter((pl) => !pl.blocked);
  return full.length ? full : all;
}

/** What a drawn line turned into: one route, or a few ways to finish it for the player to choose from. */
interface Traced { options: Plan[]; drawn: number; total: number }

/**
 * Find the legal move that a drawn line follows, or say why there is none. The line does not have to be exactly the
 * length of the roll: extra at the end is ignored, and if it stops short the game finishes the route along the road.
 * When there is more than one way to finish, they are offered as choices.
 */
function traceMove(room: Room, p: Player, steps: number, points: unknown): Traced | string {
  const S = room.S;
  const raw = Array.isArray(points) ? points : [];
  const stroke: Pt[] = [];
  for (const q of raw.slice(0, 400)) {
    if (Array.isArray(q) && Number.isFinite(q[0]) && Number.isFinite(q[1])) stroke.push([Number(q[0]), Number(q[1])]);
  }
  if (stroke.length < 2 || polyLen(stroke) < TRACE.minLen) return 'Draw a longer line along the roads, starting on your piece.';
  const at = (id: string): Pt => { const c = id[0] === 'P' ? portalCoords(Number(id.slice(1)), S) : coords(id, S); return [c.x, c.y]; };
  const start = at(p.space);
  if (distToPoly(start, [stroke[0]]) > TRACE.startTol) return 'Start your line on your own piece.';
  const tip = stroke[stroke.length - 1];
  const plans = plansFor(room, p, steps, {
    near: (id) => distToPoly(at(id), stroke) <= TRACE.near,
    endZone: (id) => distToPoly(at(id), [tip]) <= TRACE.endTol,
  });
  if (plans.length === 1 && plans[0].path.length === 0 && plans[0].stopShort === 'core') return 'This roll is too big for the Core. You wait here until your next turn.';
  const moving = plans.filter((pl) => pl.dest !== p.space || pl.portals.length > 0 || pl.stopShort);
  const pool = (moving.length ? moving : plans).filter((pl) => pl.path.length > 0);
  const hit = bestPrefix(stroke, start, pool.map((pl) => pl.path), at, p.space);
  const none = `That path is not allowed. Start on your piece and follow the roads: ${steps} step${steps === 1 ? '' : 's'} in all.`;
  if (!hit) return none;
  const key = hit.path.join('>');
  // how many steps of the roll the drawn stretch uses: a portal visit costs more than a space
  const spaces = (path: string[]) => path.reduce((n, x) => n + (x[0] === 'P' ? PORTAL_COST[p.transport] : 1), 0);
  const exact = pool.find((pl) => pl.path.join('>') === key);
  // a line that ends exactly where a legal move ends is that move; otherwise the game finishes the route
  const matching = exact ? [exact] : pool.filter((pl) => pl.path.length > hit.k && pl.path.slice(0, hit.k).join('>') === key);
  if (matching.length === 0) return none;
  let options = matching;
  if (matching.length > 1) {
    const ranked = rankPlans(room, p, matching);
    const seen = new Set<string>();
    options = [];
    for (const pl of ranked) {
      const g = `${pl.kind}|${pl.portals.length > 0}|${pl.bump ? 'b' : ''}${pl.stopShort ?? ''}`;
      if (seen.has(g) || options.length >= 4) continue;
      seen.add(g);
      options.push(pl);
    }
  }
  return { options, drawn: spaces(hit.path), total: steps };
}

function advance(s: Sim, to: string, ring: boolean, cost: number, need: number, spoke: number, S: number): Sim {
  let { outer, half, lap } = s;
  if (ring) outer += 1;
  const prog = progressOf(to, spoke, S);
  if (prog != null && prog >= halfRing(S)) half = true;
  if (outer >= need) lap = true; // half the outer ring driven
  return { ...s, space: to, left: s.left - cost, outer, half, lap, path: [...s.path, to] };
}

// ---------------------------------------------------------------- game flow

export function startGame(room: Room, rng: Rng, now: number): ActResult {
  const n = room.players.filter((p) => !p.out).length;
  if (n < 2) return fail('You need at least 2 players.');
  room.S = spokesFor(n);
  room.deck = freshDeck(rng);
  room.discard = [];
  room.finished = [];
  room.log = [];
  room.logN = 0; room.events = []; room.eventN = 0; room.spent = {};
  const spokes = room.players.map((_, i) => Math.round((i * room.S) / n) % room.S);
  const keys = assignKeys(spokes.map((sp) => portalsFor(sp, room.S)), rng);
  room.players.forEach((p, i) => {
    const spoke = spokes[i];
    Object.assign(p, {
      spoke, transport: 'H' as Transport, space: startSpace(spoke), trail: [], outer: 0, half: false, lap: false,
      keyPortal: keys[i], hasKey: false, visited: [], hand: [], skip: 0, repair: false, dmg: 0,
      rain: false, shield: null, pending: null, footpathOnly: null, noCore: false, finishedRank: null,
    });
  });
  room.players.forEach((p) => { for (let i = 0; i < HAND_SIZE; i++) p.hand.push(draw(room, rng)); });
  room.phase = 'playing';
  room.turn = null;
  spawnBlockers(room, rng, now);
  log(room, 'The race is on. First to find their access key and reach the Core wins.');
  beginTurn(room, room.players.findIndex(active) - 1 + room.players.length);
  bump(room, now);
  return OK;
}

function draw(room: Room, rng: Rng): CardKind {
  if (!room.deck.length) { room.deck = shuffle(room.discard, rng); room.discard = []; }
  if (!room.deck.length) room.deck = freshDeck(rng);
  return room.deck.pop()!;
}

/** Start the turn of the next active player after index `from`, resolving skips and automatic effects. */
function beginTurn(room: Room, from: number) {
  const n = room.players.length;
  for (let guard = 0; guard < 200; guard++) {
    let idx = -1;
    for (let k = 1; k <= n; k++) { const c = mod(from + k, n); if (active(room.players[c])) { idx = c; break; } }
    if (idx < 0) { endGame(room); return; }
    const p = room.players[idx];
    // a Shield or Invincible lasts until its owner's own next turn comes round, whether they play it or lose it
    if (p.shield) { log(room, `${p.name}'s ${p.shield.kind === 'shield' ? 'Shield' : 'Invincible'} wears off.`); p.shield = null; }
    if (p.skip > 0) {
      p.skip -= 1;
      log(room, `${p.name} loses this chance.`);
      from = idx;
      continue;
    }
    if (p.pending) {
      // nobody can move through marshland or a flooded road: the turn is skipped, and everyone is told why
      const marsh = p.pending.kind === 'marsh';
      const text = `${p.name} cannot move: ${marsh ? 'the land is marshy' : 'the road to the Core is flooded'}, so they skip this turn`;
      log(room, `${text}.`);
      emit(room, { type: 'stuck', by: p.id, to: p.id, card: marsh ? 'marsh' : 'flood', text });
      p.pending = null;
      from = idx;
      continue;
    }
    // a piece hit earlier stays off the road through its lost chance and is back on it at the start of this, its next real turn,
    // so it moves before anyone else can touch it
    if (p.repair) { p.repair = false; log(room, `${p.name} is repaired and back on the road.`); }
    room.turn = { playerId: p.id, stage: 'start', swapped: false, cardPlayed: false, roll: null, turbo: 0 };
    return;
  }
  endGame(room);
}

/** A card played before a move lands when the player moves, so both pieces are actioned together: send what it held back. */
function flushHeld(room: Room) {
  const h = room.turn?.held;
  if (!h) return;
  room.turn!.held = undefined;
  for (const l of h.logs) log(room, l);
  if (h.event) emit(room, h.event);
}

const lookOf = (v: Player): Look => ({
  transport: v.transport, space: v.space, lap: v.lap, half: v.half, skip: v.skip, repair: v.repair,
  shield: v.shield?.kind ?? null, rain: v.rain, pending: v.pending?.kind ?? null,
});

function endTurn(room: Room) {
  const t = room.turn;
  if (!t) return;
  flushHeld(room);
  const cur = room.players.findIndex((p) => p.id === t.playerId);
  const p = room.players[cur];
  p.footpathOnly = null;
  p.noCore = false;
  if (room.phase !== 'playing') return;
  beginTurn(room, cur);
}

function endGame(room: Room) {
  room.phase = 'finished';
  room.turn = null;
}

function targetCount(room: Room) {
  const n = room.players.filter((p) => !p.out).length;
  return room.mode === 'top3' && n >= 4 ? 3 : 1;
}

function pushTrail(p: Player) {
  const snap: Snapshot = { space: p.space, outer: p.outer, half: p.half, lap: p.lap };
  p.trail.unshift(snap);
  if (p.trail.length > 12) p.trail.length = 12;
}

function hitPiece(room: Room, victim: Player, by: Player) {
  // the one rule everything else rests on: a walker never hits anybody. clash() already says so; this is a second lock on the same door,
  // so no future change to routes, cards or transport swaps can ever send a piece to repair because of a walker
  if (by.transport === 'H') return;
  const how = by.transport === 'B' ? 'bus' : 'car';
  victim.repair = true;
  victim.dmg = 0;
  victim.skip = Math.max(victim.skip, 1);
  log(room, `${by.name}'s ${how} hits ${victim.name}, who is shifted off the road for repairs and loses a chance.`);
  emit(room, { type: 'hit', by: by.id, to: victim.id, at: victim.space, transport: by.transport, text: `${by.name}'s ${how} hit ${victim.name}` });
}

/** The first car hit on a bus: it stays where it is, and so does the car. */
function dentBus(room: Room, bus: Player, by: Player) {
  bus.dmg = 1;
  log(room, `${by.name} hits ${bus.name}'s bus. It holds, but one more hit will send it to repair.`);
  emit(room, { type: 'dent', by: by.id, to: bus.id, at: bus.space, text: `${by.name} dented ${bus.name}'s bus` });
}

function visitPortal(room: Room, p: Player, j: number, rng: Rng) {
  p.visited.push(j);
  const card = draw(room, rng);
  p.hand.push(card);
  const found = p.keyPortal === j;
  if (found) {
    p.hasKey = true;
    (room.spent ??= {})[j] = p.id;
    log(room, `${p.name} opens a portal and finds their access key! They also take a card.${p.lap ? ' Their Path to Core is now a wide road into the Core.' : ''}`);
  } else log(room, `${p.name} checks a portal: no key here, but they take a card.`);
  // the card is only named to the player who took it; everyone else just learns that one was drawn
  emit(room, { type: 'portal', by: p.id, portal: j, card, found, need: Math.max(0, halfRing(room.S) - p.outer), text: `${p.name} opened a portal${found ? ' and found their access key' : ''} and took a power card` });
}

function execute(room: Room, p: Player, plan: Plan, rng: Rng, now: number) {
  const need = halfRing(room.S);
  for (const item of plan.path) {
    if (item[0] === 'P') { visitPortal(room, p, Number(item.slice(1)), rng); continue; }
    const from = p.space;
    const first = clash(room, p, item);
    if (first.dent) { dentBus(room, first.dent, p); break; } // the car stays behind the bus
    pushTrail(p);
    const ring = isRing(from) && isRing(item);
    if (ring) p.outer += 1;
    p.space = item;
    const prog = progressOf(item, p.spoke, room.S);
    if (prog != null && prog >= halfRing(room.S)) p.half = true;
    if (p.outer >= need && !p.lap) {
      p.lap = true;
      if (p.hasKey) log(room, `${p.name} has driven half the ring: their Path to Core is now a wide road into the Core.`);
    }
    const blk = p.transport !== 'H' && !ignoresRoadblocks(p) ? blockerAt(room, item) : undefined;
    if (blk) {
      const back: string[] = [];
      retrace(p, BLOCKER_BACK, back);
      settleTransport(room, p);
      blk.leaving = now;
      log(room, `${p.name} runs into a roadblock and slides back ${BLOCKER_BACK} spaces. The roadblock drives off.`);
      emit(room, { type: 'bump', by: p.id, at: item, path: back, text: `${p.name} crashed into a roadblock` });
      break;
    }
    for (const o of first.hit) hitPiece(room, o, p);
  }
  if (p.space === 'CORE') finishPlayer(room, p);
}

/**
 * The Core needs the exact roll. When the whole roll (Turbo included) is more than the Core needs, the piece stays where it is and
 * the turn passes on, with a short message for everyone. A roll that is too small can still be fixed with Turbo.
 */
/** How many steps the Core needs when this many steps would be more than that and no exact road in exists; null when the steps are playable. */
function overshootNeed(room: Room, p: Player, steps: number): number | null {
  if (!p.hasKey) return null;
  const need = stepsToCore(room, p, p.space, p.outer, p.lap || p.outer >= halfRing(room.S));
  if (need >= 999 || steps <= need) return null;
  if (plansFor(room, p, steps).some((pl) => pl.stopShort !== 'core')) return null; // an exact road in through another open spoke
  return need;
}

/** A Turbo that would carry the roll past the exact way into the Core only wastes the card and the move: say so instead of playing it. */
function turboWasted(room: Room, p: Player): string | null {
  const t = room.turn;
  if (!t || t.stage !== 'rolled' || !t.roll || !p.hasKey) return null;
  const steps = t.roll.steps + t.turbo + 10;
  const need = overshootNeed(room, p, steps);
  if (need == null) return null;
  return `Turbo would make this ${steps}, but the Core needs exactly ${need} and no move with that roll would get you any closer, so the move and the card would both be wasted. Keep it for later.`;
}

function waitIfTooBig(room: Room, p: Player): boolean {
  const t = room.turn;
  if (!t || t.stage !== 'rolled' || !t.roll || !p.hasKey) return false;
  const steps = t.roll.steps + t.turbo;
  const need = overshootNeed(room, p, steps);
  // not too big (any more): a Turbo card can turn a roll that was too big into one that fits an exact road, so the flag must go
  if (need == null) { t.tooBig = null; return false; }
  const text = `${p.name} rolled ${steps} but needs exactly ${need} to reach the Core`;
  t.tooBig = { need, steps };
  if (!t.tooBigSaid) {
    t.tooBigSaid = true;
    log(room, `${text}, and stays where they are.`);
    emit(room, { type: 'toobig', by: p.id, steps, need, text });
  }
  // the piece cannot move, but a card can still be played: the turn stays open for it unless there is nothing to play
  if (t.cardPlayed || canPlayAnyCard(room, p)) return true;
  flushHeld(room);
  endTurn(room);
  return true;
}

/** Is there a card in this hand that could be played right now? (A card that needs a target needs someone it can be played on.) */
function canPlayAnyCard(room: Room, p: Player): boolean {
  return p.hand.some((k) => CARDS[k].target === 'self' || cardTargets(room, p, k).length > 0);
}

function finishPlayer(room: Room, p: Player) {
  p.finishedRank = room.finished.length + 1;
  room.finished.push(p.id);
  log(room, `${p.name} reaches the Core in place ${p.finishedRank}!`);
  emit(room, { type: 'finish', by: p.id, text: `${p.name} reached the Core in place ${p.finishedRank}` });
  if (room.finished.length >= targetCount(room) || room.players.filter(active).length === 0) endGame(room);
}

// ---------------------------------------------------------------- cards

function cardTargets(room: Room, p: Player, kind: CardKind): string[] {
  const c = CARDS[kind];
  if (c.target === 'self') return ['self'];
  const others = room.players.filter((o) => o.id !== p.id && active(o));
  switch (kind) {
    case 'marsh': return others.filter((o) => isFarmland(o.space) && !isSafe(room, o.space)).map((o) => o.id);
    case 'flood': return others.filter((o) => o.space[0] === 'C').map((o) => o.id);
    default: return others.filter((o) => !isSafe(room, o.space)).map((o) => o.id);
  }
}

function playCard(room: Room, p: Player, index: number, targetId: string | undefined, rng: Rng): ActResult {
  const t = room.turn!;
  if (t.stage !== 'rolled') return fail('Roll first, then decide on a card.');
  if (t.cardPlayed) return fail('You can play one card per turn.');
  const kind = p.hand[index];
  if (!kind) return fail('That card is not in your hand.');
  const info = CARDS[kind];
  let target: Player | undefined;
  if (info.target === 'other') {
    if (!targetId || !cardTargets(room, p, kind).includes(targetId)) return fail('Pick a valid player for this card.');
    target = byId(room, targetId)!;
  }
  const waste = kind === 'turbo' ? turboWasted(room, p) : null;
  if (waste) return fail(waste);
  p.hand.splice(index, 1);
  room.discard.push(kind);
  t.cardPlayed = true;
  // a card lands on the board when the player moves; the rules already count it, but nobody sees it until then
  const held: Held = { card: kind, to: target?.id, event: null, logs: [], looks: {} };
  t.held = held;
  const say = (text: string) => held.logs.push(text);
  const out = (ev: Omit<GameEvent, 'n'>) => { held.event = ev; };
  const blocked = target?.shield?.kind === 'invincible';
  const label = `${p.name} plays ${info.name}`;
  if (target && blocked) {
    say(`${label} on ${target.name}, but Invincible blocks it.`);
    out({ type: 'card', by: p.id, to: target.id, card: kind, at: target.space, effect: 'blocked', text: `${p.name} played ${info.name} on ${target.name}, blocked` });
    return OK;
  }
  let effect: 'ok' | 'lost' = 'ok';
  let via: string[] | undefined; // reverse: the spaces the victim slides back through
  const spaceAt = (target ?? p).space;
  const changes = kind === 'shield' || kind === 'invincible' ? p : target ?? null;
  if (changes) held.looks[changes.id] = lookOf(changes);
  switch (kind) {
    case 'turbo': t.turbo += 10; say(`${label}: +10 steps!`); break;
    case 'shield': p.shield = { kind: 'shield' }; say(`${label}: safe from cars and buses until their next turn.`); break;
    case 'invincible': p.shield = { kind: 'invincible' }; say(`${label}: untouchable until their next turn.`); break;
    case 'rain': target!.rain = true; say(`${label} on ${target!.name}: their next roll is halved.`); break;
    case 'skip': target!.skip += 1; say(`${label} on ${target!.name}: they skip a chance.`); break;
    case 'reverse': {
      const v = target!;
      via = [];
      retrace(v, 10, via);
      say(`${label} on ${v.name}: they retrace their steps.`);
      settleTransport(room, v);
      break;
    }
    case 'marsh': {
      const v = target!;
      const sector = sectorOf(v.space) ?? 0;
      v.pending = { kind: 'marsh', sector } as Pending;
      say(`${label} on ${v.name}: their farmland turns to marsh.`);
      break;
    }
    case 'flood': {
      const v = target!;
      v.pending = { kind: 'flood', sector: 0 } as Pending;
      say(`${label} on ${v.name}: the road to the Core floods.`);
      break;
    }
  }
  out({ type: 'card', by: p.id, to: target?.id, card: kind, at: spaceAt, effect, path: via, text: `${p.name} played ${info.name}${target ? ` on ${target.name}` : ''}` });
  void rng;
  if (kind === 'turbo') waitIfTooBig(room, p);
  return OK;
}

// ---------------------------------------------------------------- actions

export function act(room: Room, playerId: string, action: Action, now: number, rng: Rng): ActResult {
  const p = byId(room, playerId);
  if (!p) return fail('You are not in this room.');
  let res: ActResult;
  switch (action.type) {
    case 'setMode':
      if (room.phase !== 'lobby') return fail('The game has started.');
      if (playerId !== room.hostId) return fail('Only the host can change this.');
      if (action.mode !== 'first' && action.mode !== 'top3') return fail('Unknown mode.');
      room.mode = action.mode;
      res = OK;
      break;
    case 'start':
      if (room.phase !== 'lobby') return fail('The game has started.');
      if (playerId !== room.hostId) return fail('Only the host can start the game.');
      res = startGame(room, rng, now);
      break;
    case 'addBot': {
      if (room.phase !== 'lobby') return fail('Bots can only join before the game starts.');
      if (playerId !== room.hostId) return fail('Only the host can add a bot.');
      if (room.players.length >= MAX_PLAYERS) return fail('This room is full (12 players).');
      const taken = new Set(room.players.map((x) => x.name.toLowerCase()));
      const name = BOT_NAMES.map((n) => `Bot ${n}`).find((n) => !taken.has(n.toLowerCase())) ?? `Bot ${room.players.length + 1}`;
      const bot = makePlayer(randomId(rng), randomId(rng, 20), name, room.players.length, now);
      bot.bot = true;
      room.players.push(bot);
      res = OK;
      break;
    }
    case 'removeBot': {
      if (room.phase !== 'lobby') return fail('Bots can only be removed before the game starts.');
      if (playerId !== room.hostId) return fail('Only the host can remove a bot.');
      const target = byId(room, String(action.id));
      if (!target?.bot) return fail('That player is not a bot.');
      room.players = room.players.filter((x) => x.id !== target.id);
      room.players.forEach((x, i) => { x.color = i; });
      res = OK;
      break;
    }
    case 'rematch':
      if (room.phase !== 'finished') return fail('The game is not over.');
      if (playerId !== room.hostId) return fail('Only the host can start a rematch.');
      room.players = room.players.filter((x) => !x.out);
      room.phase = 'lobby'; room.turn = null; room.finished = []; room.log = []; room.logN = 0; room.events = []; room.eventN = 0; room.blockers = []; room.spent = {};
      res = OK;
      break;
    case 'leave':
      res = leave(room, p, now);
      break;
    default:
      res = turnAction(room, p, action, rng, now);
  }
  if (res.ok) bump(room, now);
  return res;
}

function leave(room: Room, p: Player, now: number): ActResult {
  if (room.phase === 'lobby') {
    room.players = room.players.filter((x) => x.id !== p.id);
    room.players.forEach((x, i) => { x.color = i; });
    room.players = room.players.filter((x) => x.bot).length === room.players.length ? [] : room.players; // a room with only bots left is empty
    if (room.hostId === p.id) { const next = room.players.find((x) => !x.bot); if (next) room.hostId = next.id; }
    return OK;
  }
  p.out = true;
  log(room, `${p.name} left the game.`);
  if (room.hostId === p.id) { const next = room.players.find((x) => !x.out && !x.bot); if (next) room.hostId = next.id; }
  if (room.phase === 'playing') {
    // once the last person has gone (left, or gone quiet) the game is over: the bots never play on for nobody
    const anyoneHere = room.players.some((x) => !x.bot && !x.out && now - x.lastSeen < AWAY_MS);
    if (!anyoneHere) { log(room, 'Everyone has left, so the game is over.'); endGame(room); }
    else if (room.players.filter(active).length < 2 && room.finished.length === 0) endGame(room);
    else if (room.turn?.playerId === p.id) endTurn(room);
  }
  return OK;
}

function turnAction(room: Room, p: Player, action: Action, rng: Rng, now: number): ActResult {
  if (room.phase !== 'playing' || !room.turn) return fail('The game is not running.');
  const t: Turn = room.turn;
  if (t.playerId !== p.id) return fail('It is not your turn.');
  if (action.type !== 'move' && action.type !== 'trace') { t.traced = null; t.tracedOptions = []; t.tracedInfo = null; } // a card changes the roll: draw again
  switch (action.type) {
    case 'swap': {
      if (t.stage !== 'start') return fail('You can change transport only before you roll.');
      if (t.swapped) return fail('You already changed transport this turn.');
      if (p.pending) return fail('Deal with the marsh or flood first.');
      if (!(['H', 'C', 'B'] as const).includes(action.transport)) return fail('Unknown transport.');
      if (action.transport === p.transport) return fail('You already travel that way.');
      if (action.transport !== 'H' && !vehicleSpace(p.space, p.spoke, unlocked(p), readySpokes(room))) return fail('Cars and buses can only be on the outer ring or an open Path to Core.');
      p.transport = action.transport;
      t.swapped = true;
      log(room, `${p.name} switches to ${action.transport === 'H' ? 'walking' : action.transport === 'C' ? 'a car' : 'a bus'}.`);
      return OK;
    }
    case 'resolve': {
      if (t.stage !== 'start' || !p.pending) return fail('Nothing to decide.');
      const pend = p.pending;
      // marshland and a flooded road stop everybody: the turn is skipped (normally before it even starts)
      p.pending = null;
      log(room, `${p.name} waits out the ${pend.kind === 'marsh' ? 'marsh' : 'flood'} and skips a chance.`);
      endTurn(room);
      return OK;
    }
    case 'roll': {
      if (t.stage !== 'start') return fail('You have already rolled.');
      if (p.pending) return fail('Deal with the marsh or flood first.');
      settleTransport(room, p); // never roll for a vehicle that is standing where only walkers can go
      const d = () => 1 + Math.floor(rng() * 6);
      const dice = p.transport === 'H' ? [d()] : [d(), d()];
      const halved = p.rain;
      const adj = (b: number) => (halved ? Math.ceil(b / 2) : b);
      // a bus takes one of its two dice: the higher by default, and the player can switch to the lower one
      let pick: 'high' | 'low' = 'high';
      const choice = p.transport === 'B' && dice[0] !== dice[1];
      // if the higher die would be more than the Core needs and the lower one is not, the lower one is the one worth taking
      if (choice && overshootNeed(room, p, adj(Math.max(...dice))) != null && overshootNeed(room, p, adj(Math.min(...dice))) == null) pick = 'low';
      const base = p.transport === 'C' ? dice[0] + dice[1] : pick === 'low' ? Math.min(...dice) : Math.max(...dice);
      const steps = adj(base);
      if (halved) p.rain = false;
      t.roll = { dice, base, steps, halved, ...(p.transport === 'B' ? { pick } : {}) };
      t.stage = 'rolled';
      emit(room, { type: 'roll', by: p.id, dice, steps, text: `${p.name} rolled ${base}${steps !== base ? `, halved to ${steps} by Rain Pain` : ''}` });
      log(room, `${p.name} rolls ${dice.join(' + ')}${p.transport === 'B' ? ` and takes ${base}${pick === 'low' ? ' (the lower die, so as not to overshoot the Core)' : ''}` : p.transport === 'C' ? ` = ${base}` : ''}${steps !== base ? `, halved to ${steps} by Rain Pain` : ''}.`);
      waitIfTooBig(room, p);
      return OK;
    }
    case 'pick': {
      if (t.stage !== 'rolled' || !t.roll) return fail('Roll first.');
      if (p.transport !== 'B' || t.roll.dice.length < 2 || t.roll.dice[0] === t.roll.dice[1]) return fail('There is no die to choose.');
      const base = action.which === 'low' ? Math.min(...t.roll.dice) : Math.max(...t.roll.dice);
      if (base === t.roll.base) return OK;
      const steps = t.roll.halved ? Math.ceil(base / 2) : base;
      // a die that would overshoot the Core cannot be picked when the other one does not (that would only throw the turn away)
      if (overshootNeed(room, p, steps + t.turbo) != null && overshootNeed(room, p, t.roll.steps + t.turbo) == null) return fail('That die is more than the Core needs.');
      t.roll = { ...t.roll, base, steps, pick: action.which };
      emit(room, { type: 'pick', by: p.id, steps, text: `${p.name} takes the ${action.which === 'low' ? 'lower' : 'higher'} die: ${base}` });
      log(room, `${p.name} takes the ${action.which === 'low' ? 'lower' : 'higher'} die (${base}).`);
      waitIfTooBig(room, p);
      return OK;
    }
    case 'card':
      return playCard(room, p, action.index, action.target, rng);
    case 'trace': {
      if (t.stage !== 'rolled' || !t.roll) return fail('Roll first, then draw your route.');
      const found = traceMove(room, p, t.roll.steps + t.turbo, action.points);
      if (typeof found === 'string') { t.traced = null; t.tracedOptions = []; return fail(found); }
      t.tracedOptions = found.options;
      t.traced = found.options.length === 1 ? found.options[0] : null;
      t.tracedInfo = { drawn: found.drawn, total: found.total };
      return OK;
    }
    case 'move': {
      if (t.stage !== 'rolled' || !t.roll) return fail('Roll first.');
      const steps = t.roll.steps + t.turbo;
      const key = (action.path ?? []).join('>');
      // passing: no move at all (a held card still lands), for any roll the player does not want to use
      if (!key) {
        flushHeld(room);
        if (!t.tooBig) emit(room, { type: 'pass', by: p.id, text: `${p.name} passes this roll` });
        log(room, `${p.name} stays where they are this turn.`);
        endTurn(room);
        return OK;
      }
      // a route drawn on the board was already checked against the rules when it was drawn
      const drawn = (t.tracedOptions ?? []).filter((x) => x.path.join('>') === key);
      const plans = drawn.length ? drawn : plansFor(room, p, steps);
      const plan = plans.find((x) => x.path.join('>') === key);
      if (!plan) return fail('That move is not possible.');
      flushHeld(room); // the card lands now, at the same moment the piece sets off
      if (plan.path.length === 0) {
        log(room, `${p.name} stays where they are this turn.`);
        endTurn(room);
        return OK;
      }
      const travelled = plan.stopShort === 'bus' ? plan.path.slice(0, -1) : plan.path; // the last item is the bus the car stops behind
      if (travelled.length) emit(room, { type: 'move', by: p.id, from: p.space, steps: travelled.filter((x) => x[0] !== 'P').length, transport: p.transport, path: travelled, turbo: t.turbo > 0, text: `${p.name} moved ${plan.steps}` });
      execute(room, p, plan, rng, now);
      if (room.phase === 'playing') endTurn(room);
      return OK;
    }
    default:
      return fail('Unknown action.');
  }
}

/** Skip players who have gone quiet so the table is never stuck. */
export function tick(room: Room, now: number, rng: Rng): boolean {
  const moved = tickBlockers(room, now, rng);
  if (moved) bump(room, now);
  return tickAway(room, now) || moved;
}

function tickAway(room: Room, now: number): boolean {
  if (room.phase !== 'playing' || !room.turn) return false;
  const p = byId(room, room.turn.playerId);
  if (!p || now - p.lastSeen < AWAY_MS) return false;
  if (p.bot) return false; // a bot is never away
  if (room.players.filter((x) => active(x) && !x.bot && now - x.lastSeen < AWAY_MS).length === 0) return false;
  log(room, `${p.name} is away: their turn is skipped.`);
  p.pending = null;
  endTurn(room);
  bump(room, now);
  return true;
}

// ---------------------------------------------------------------- views

interface DistTable { idx: Map<string, number>; O: number; d: Int16Array }
const distCache = new Map<string, DistTable>();
const nodeCache = new Map<number, { nodes: string[]; idx: Map<string, number> }>();

function nodesOf(S: number) {
  const hit = nodeCache.get(S);
  if (hit) return hit;
  const nodes: string[] = ['CORE'];
  for (let n = 0; n < ringLen(S); n++) nodes.push(`R${n}`);
  for (let i = 0; i < S; i++) {
    nodes.push(`A${i}`, `B${i}`, `C${i}`);
    for (let k = 0; k < 4; k++) nodes.push(`M${i}.${k}`);
    for (let k = 0; k < 3; k++) nodes.push(`I${i}.${k}`);
  }
  const out = { nodes, idx: new Map(nodes.map((id, i) => [id, i] as [string, number])) };
  nodeCache.set(S, out);
  return out;
}

/**
 * Steps to the Core from every state (space, outer-ring steps driven up to a semicircle, lap done), for one mover.
 * `ready` are the other spokes that are open roads into the Core. Built once per combination and cached.
 */
function distTable(S: number, t: Player['transport'], spoke: number, ready: ReadonlySet<number>): DistTable {
  const ck = `${S}|${t}|${spoke}|${[...ready].sort((a, b) => a - b).join(',')}`;
  const hit = distCache.get(ck);
  if (hit) return hit;
  const need = halfRing(S);
  const { nodes, idx } = nodesOf(S);
  const N = nodes.length, O = need + 1, states = N * O * 2;
  const id = (n: number, o: number, l: number) => (n * O + o) * 2 + l;
  // the edges of every space, for lap not done and lap done
  const edges: { to: number; ring: boolean }[][] = [];
  for (let n = 0; n < N; n++) for (const l of [false, true]) {
    edges[n * 2 + (l ? 1 : 0)] = neighbours(nodes[n], S, t, spoke, l, ready).map((e) => ({ to: idx.get(e.to)!, ring: isRing(nodes[n]) && isRing(e.to) }));
  }
  // the same graph, turned round: for each state, the states that lead into it
  const head = new Int32Array(states).fill(-1);
  const cap = states * 3 + 16;
  const nxt = new Int32Array(cap), src = new Int32Array(cap);
  let m = 0;
  for (let n = 0; n < N; n++) for (let o = 0; o < O; o++) for (let l = 0; l < 2; l++) {
    const from = id(n, o, l);
    for (const e of edges[n * 2 + l]) {
      const o2 = e.ring ? Math.min(need, o + 1) : o;
      const l2 = l || o2 >= need ? 1 : 0; // half the ring driven
      const to = id(e.to, o2, l2);
      if (m >= nxt.length) break;
      src[m] = from; nxt[m] = head[to]; head[to] = m++;
    }
  }
  const d = new Int16Array(states).fill(-1);
  let frontier: number[] = [];
  for (let o = 0; o < O; o++) for (let l = 0; l < 2; l++) { const k = id(0, o, l); d[k] = 0; frontier.push(k); }
  for (let step = 1; frontier.length; step++) {
    const next: number[] = [];
    for (const k of frontier) for (let e = head[k]; e >= 0; e = nxt[e]) { const f = src[e]; if (d[f] < 0) { d[f] = step; next.push(f); } }
    frontier = next;
  }
  const table = { idx, O, d };
  if (distCache.size > 300) distCache.clear();
  distCache.set(ck, table);
  return table;
}

function stepsToCore(room: Room, p: Player, space: string, outer: number, lap: boolean): number {
  return coreStepsAt(room, p, p.transport, space, outer, lap);
}

/** Steps from where this player stands to the Core if they travelled by `t` (the Core needs exactly this many). */
export function coreSteps(room: Room, p: Player, t: Transport): number {
  return coreStepsAt(room, p, t, p.space, p.outer, p.lap);
}

/** Steps to the Core from any space, for any transport and lap state (cars and buses cannot use footpaths, so those give 999). */
export function coreStepsAt(room: Room, p: Player, t: Transport, space: string, outer: number, lap: boolean): number {
  const tb = distTable(room.S, t, p.spoke, readySpokes(room));
  const n = tb.idx.get(space);
  if (n == null) return 999;
  const v = tb.d[(n * tb.O + Math.min(outer, halfRing(room.S))) * 2 + (lap ? 1 : 0)];
  return v < 0 ? 999 : v;
}

const KIND_ORDER = { core: 0, outer: 1, inner: 2, spoke: 3, footpath: 4 } as const;

/** Sort the choices best first and mark the few likeliest ones (one per kind of road) as `top`. */
/** Name the players a move would hit, so the route says so before it is chosen. */
function markHits(room: Room, p: Player, plans: Plan[]): Plan[] {
  if (p.transport === 'H') return plans;
  for (const pl of plans) {
    const items = pl.bump ? pl.path.slice(0, -1) : pl.path;
    const names: string[] = [];
    pl.dents = undefined;
    for (const item of items) {
      if (item[0] === 'P') continue;
      const c = clash(room, p, item);
      if (c.dent) { pl.dents = c.dent.name; continue; }
      for (const o of c.hit) if (!names.includes(o.name)) names.push(o.name);
    }
    pl.hits = names.length ? names : undefined;
  }
  return plans;
}

/**
 * Steps from a space to the Core when the key is still to be found: walk to the nearest unopened portal, open it (the cost of a visit),
 * then take the shortest way in. The outer-ring spaces driven on the way count towards the half ring the Core needs, so an early
 * shortcut is not unfairly judged as if no outer ring had been driven.
 */
function viaPortalCost(room: Room, p: Player, from: string, outer0: number, portals: number[]): number {
  const S = room.S, need = halfRing(S), t = p.transport, O = need + 1;
  const { nodes, idx } = nodesOf(S);
  const start = idx.get(from);
  if (start == null) return Infinity;
  const want = new Set<number>();
  for (const j of portals) { const n = idx.get(`R${6 * j + 3}`); if (n != null) want.add(n); }
  const seen = new Uint8Array(nodes.length * O);
  let frontier = [start * O + Math.min(outer0, need)];
  seen[frontier[0]] = 1;
  let best = Infinity;
  for (let steps = 0; frontier.length && steps < best; steps++) {
    const next: number[] = [];
    for (const st of frontier) {
      const n = Math.floor(st / O), o = st % O;
      if (want.has(n)) best = Math.min(best, steps + PORTAL_COST[t] + stepsToCore(room, p, nodes[n], o, o >= need));
      for (const e of neighbours(nodes[n], S, t, p.spoke, false)) {
        const o2 = isRing(nodes[n]) && isRing(e.to) ? Math.min(need, o + 1) : o;
        const k = idx.get(e.to)! * O + o2;
        if (!seen[k]) { seen[k] = 1; next.push(k); }
      }
    }
    frontier = next;
  }
  return best;
}

function rankPlans(room: Room, p: Player, plans: Plan[]): Plan[] {
  // walking down a spoke and straight back to where you started is no move at all: only offer it if nothing else is possible.
  // Stopping short on purpose (before a roadblock, or at the Core's door) is always a real choice.
  const moving = plans.filter((pl) => pl.dest !== p.space || pl.portals.length > 0 || pl.stopShort);
  if (moving.length > 0) plans = moving;
  const myPortals = openPortals(room, p);
  const unvisitedList = myPortals.filter((j) => !p.visited.includes(j));
  const unvisited = unvisitedList.length;
  for (const pl of plans) {
    const d = pl.bump ? pl.bounceTo! : pl.dest;
    pl.top = false;
    pl.kind = d === 'CORE' || d[0] === 'C' ? 'core' : d[0] === 'R' ? 'outer' : d[0] === 'I' ? 'inner' : d[0] === 'M' ? 'footpath' : 'spoke';
    let togo = stepsToCore(room, p, d, pl.outer ?? p.outer, pl.lap ?? p.lap);
    // while the key is hidden the way to the Core runs by a portal: a move that leaves you far from every unopened portal is not progress
    // (a move that opens a portal is judged by the portals it leaves: the nearest of those, not the Core, is what comes next)
    const left = unvisitedList.filter((j) => !pl.portals.includes(j));
    if (!p.hasKey && left.length > 0) {
      const best = viaPortalCost(room, p, d, pl.outer ?? p.outer, left);
      if (best < Infinity) togo = best;
    }
    // keys: each portal still unopened is expected extra work; a visit also pays a card. Never uses where the key really is.
    const keyWork = p.hasKey ? 0 : 1.2 * Math.max(0, unvisited - pl.portals.length);
    pl.rest = Math.round((togo + keyWork + (pl.blocked ? 0.5 : 0)) * 10) / 10;
  }
  // Priority: until the key is found, opening portals comes first (the most portals first); after that, getting to the Core.
  // Running into a roadblock always comes last within its tier.
  const tier = (pl: Plan) => (p.hasKey ? 0 : -10 * pl.portals.length - (pl.stopsAtPortal != null ? 1 : 0)) + (pl.bump ? 5 : 0);
  const order = (a: Plan, b: Plan) => (tier(a) - tier(b)) || (a.rest! - b.rest!) || (KIND_ORDER[a.kind!] - KIND_ORDER[b.kind!]);
  const sorted = plans.slice().sort(order);
  // once the key is in hand, other portals are not worth the steps: they stay in "more routes" only
  const cands = p.hasKey && sorted.some((pl) => pl.portals.length === 0) ? sorted.filter((pl) => pl.portals.length === 0) : sorted;
  // Exactly three routes are the likeliest ones, always: the way that opens a portal (until the key is found), then the outer ring when
  // it is there, then whatever leaves the fewest turns (one of each sort of road first). Running into a roadblock is never among them
  // unless it is the only thing a roll can do.
  const usable = cands.filter((pl) => !pl.bump);
  const pool = usable.length ? usable : cands;
  const fewest = (a: Plan, b: Plan) => (a.rest! - b.rest!) || (KIND_ORDER[a.kind!] - KIND_ORDER[b.kind!]);
  const picked: Plan[] = [];
  const take = (pl: Plan | undefined) => { if (pl && !picked.includes(pl) && picked.length < 3) { pl.top = true; picked.push(pl); } };
  // Key still hidden and a portal can be opened with this roll: that is the one route offered by default, the one that opens the most
  // portals (with Turbo 10, often several in one go). Every other road waits behind the routes button, or can be drawn.
  if (!p.hasKey) {
    const most = Math.max(0, ...pool.map((pl) => pl.portals.length));
    if (most > 0) {
      pool.filter((pl) => pl.portals.length === most).sort(fewest)[0].top = true;
      const lead = pool.find((pl) => pl.top)!;
      return [lead, ...sorted.filter((pl) => pl !== lead)];
    }
  }
  if (p.transport === 'H') {
    // A walker is shown only the moves that leave it closest to its goal (the nearest access key portal while the key is hidden, the Core
    // once it is in hand): every route that leaves the fewest steps to go, one route for each place it ends up, and at most three of those.
    // Every other road is still behind the routes button, and any line can still be drawn.
    const ringUse = (pl: Plan) => pl.path.filter((x) => x[0] === 'R').length;
    const best = Math.min(...pool.map((pl) => pl.rest!));
    const byDest = new Map<string, Plan>();
    for (const pl of pool.filter((x) => x.rest === best)) {
      const d = pl.bump ? pl.bounceTo! : pl.dest;
      const have = byDest.get(d);
      if (!have || ringUse(pl) < ringUse(have) || (ringUse(pl) === ringUse(have) && KIND_ORDER[pl.kind!] < KIND_ORDER[have.kind!])) byDest.set(d, pl);
    }
    for (const pl of [...byDest.values()].sort((x, y) => (KIND_ORDER[x.kind!] - KIND_ORDER[y.kind!]) || (ringUse(x) - ringUse(y)))) take(pl);
    if (picked.length === 0) take(pool.slice().sort(fewest)[0]);
    return [...picked, ...sorted.filter((pl) => !picked.includes(pl))];
  }
  if (!p.hasKey) {
    const most = Math.max(0, ...pool.map((pl) => pl.portals.length));
    if (most > 0) take(pool.filter((pl) => pl.portals.length === most).sort(fewest)[0]);
    else take(pool.filter((pl) => pl.stopsAtPortal != null).sort(fewest)[0]);
  } else {
    take(pool.filter((pl) => pl.dest === 'CORE').sort(fewest)[0]);
  }
  const outers = pool.filter((pl) => pl.kind === 'outer' && !picked.includes(pl));
  take((outers.some((pl) => pl.portals.length === 0) && picked.some((x) => x.portals.length > 0) ? outers.filter((pl) => pl.portals.length === 0) : outers).sort(fewest)[0]);
  for (const pl of pool.slice().sort(fewest)) if (!picked.some((x) => x.kind === pl.kind)) take(pl);
  for (const pl of pool.slice().sort(fewest)) take(pl);
  // the three come first, in that order; the rest stay behind "more routes"
  return [...picked, ...sorted.filter((pl) => !picked.includes(pl))];
}

export function viewFor(room: Room, playerId: string, now: number): View {
  const me = byId(room, playerId)!;
  const t = room.turn;
  const mine = !!t && t.playerId === playerId && room.phase === 'playing';
  const players: PublicPlayer[] = room.players.map((o) => ({
    id: o.id, name: o.name, color: o.color, spoke: o.spoke, transport: o.transport, space: o.space, hasKey: o.hasKey, lap: o.lap,
    half: o.half, cards: o.hand.length, skip: o.skip, repair: o.repair, dented: o.dmg > 0, shield: o.shield?.kind ?? null, rain: o.rain, pending: o.pending?.kind ?? null,
    finishedRank: o.finishedRank, out: !!o.out, away: !o.bot && now - o.lastSeen > AWAY_MS, bot: !!o.bot,
    ...(t?.held?.looks[o.id] ?? {}), // a card played this turn has not landed on the board yet
  }));
  let plans: Plan[] = [];
  if (mine && t!.stage === 'rolled' && t!.roll) plans = markHits(room, me, rankPlans(room, me, plansFor(room, me, t!.roll.steps + t!.turbo)));
  let dieChoice: View['dieChoice'] = null;
  if (mine && t!.stage === 'rolled' && t!.roll && me.transport === 'B' && t!.roll.dice.length === 2 && t!.roll.dice[0] !== t!.roll.dice[1]) {
    const hi = Math.max(...t!.roll.dice), lo = Math.min(...t!.roll.dice);
    const at = (b: number) => (t!.roll!.halved ? Math.ceil(b / 2) : b) + t!.turbo;
    dieChoice = { pick: t!.roll.pick ?? 'high', high: hi, low: lo, highOk: overshootNeed(room, me, at(hi)) == null, lowOk: overshootNeed(room, me, at(lo)) == null };
  }
  const cardWarn: Record<number, string> = {};
  if (mine && t!.stage === 'rolled' && !t!.cardPlayed) me.hand.forEach((k, i) => { if (k === 'turbo') { const w = turboWasted(room, me); if (w) cardWarn[i] = w; } });
  const targets: Record<number, string[]> = {};
  if (mine && t!.stage === 'rolled' && !t!.cardPlayed) me.hand.forEach((k, i) => { targets[i] = cardTargets(room, me, k); });
  // the turn as others may see it: a card still held back is not given away (and Turbo is not counted in until it lands)
  let turnView: View['turn'] = null;
  if (t) {
    const { held, traced: _tr, tracedOptions: _to, tracedInfo: _ti, ...rest } = t;
    turnView = { ...rest, turbo: held?.card === 'turbo' && !mine ? 0 : t.turbo, pendingCard: mine && held ? { card: held.card, to: held.to } : undefined };
  }
  const canSwap: Transport[] = [];
  if (mine && t!.stage === 'start' && !t!.swapped && !me.pending) {
    for (const x of ['H', 'C', 'B'] as const) {
      if (x === me.transport) continue;
      if (x === 'H' || vehicleSpace(me.space, me.spoke, unlocked(me), readySpokes(room))) canSwap.push(x);
    }
  }
  return {
    code: room.code, version: room.version, now, phase: room.phase, mode: room.mode, hostId: room.hostId, youId: playerId, S: room.S,
    players,
    you: {
      hand: me.hand, spoke: me.spoke, portals: room.phase === 'lobby' ? [] : portalsFor(me.spoke, room.S), visited: me.visited,
      keyFound: me.hasKey, unlocked: unlocked(me), outerNeeded: halfRing(room.S), outer: me.outer,
    },
    cardWarn, turn: turnView, trace: mine && t?.stage === 'rolled' ? (t.traced ? markHits(room, me, [{ ...t.traced }])[0] : null) : null, traceOptions: mine && t?.stage === 'rolled' ? markHits(room, me, (t.tracedOptions ?? []).map((x) => ({ ...x }))) : [], traceInfo: mine && t?.stage === 'rolled' ? t.tracedInfo ?? null : null, plans, targets, dieChoice, canSwap, deckCount: room.deck.length, finished: room.finished, log: room.log.slice(-25), blockers: (room.blockers ?? []).map((b) => ({ id: b.id, space: b.space, gen: b.gen, leaving: b.leaving != null })),
    spent: Object.entries(room.spent ?? {}).map(([portal, by]) => ({ portal: Number(portal), by })),
    // what a player opened is private: others learn only that a card was drawn, and which portal if (and only if) a key was found there
    events: (room.events ?? []).slice(-25).map((e) => (e.type === 'portal' && e.by !== playerId ? { ...e, card: undefined, portal: e.found ? e.portal : undefined } : e)),
  };
}

export { angleOf, portalRingSpace, ringLen };
