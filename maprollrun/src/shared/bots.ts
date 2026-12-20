// A bot is an ordinary player that the game plays for. It takes one step of its turn whenever the room has been quiet
// for a moment, so the humans can watch each roll and move. It uses the same actions as a phone does.
import { ringLen, type Transport } from './board';
import { act, coreSteps, coreStepsAt, isSafe, viewFor, type Rng } from './engine';
import type { Plan, Player, Room } from './types';

/** How long the room must be quiet before a bot does its next step. */
export const BOT_PAUSE_MS = 1200;

const ringIndex = (id: string) => (/^R(\d+)$/.test(id) ? Number(id.slice(1)) : -1);

/** Is a roadblock sitting on the outer ring a little way ahead of this player? */
function roadblockAhead(room: Room, p: Player, within: number): boolean {
  const here = ringIndex(p.space);
  if (here < 0) return false;
  const N = ringLen(room.S);
  return (room.blockers ?? []).some((b) => {
    const at = ringIndex(b.space);
    if (at < 0 || b.leaving != null) return false;
    const d = (at - here + N) % N;
    return d > 0 && d <= within;
  });
}

/** Cars are fastest; a walker steps round a roadblock, and a walker is the one that fits the last steps into the Core. */
function wantedTransport(room: Room, p: Player, can: Transport[]): Transport {
  const pick = (t: Transport) => (can.includes(t) ? t : null);
  // with the lap and the key done the Core needs the exact roll: use whatever hits it most often
  if (p.lap && p.hasKey) {
    const chance = (t: Transport, n: number) => (t === 'H' ? (n >= 1 && n <= 6 ? 6 : 0) : t === 'C' ? (n >= 2 && n <= 12 ? 6 - Math.abs(n - 7) : 0) : n >= 1 && n <= 6 ? 2 * n - 1 : 0) / (t === 'H' ? 6 : 36);
    const ranked = can.map((t) => ({ t, c: chance(t, coreSteps(room, p, t)) })).sort((a, b) => b.c - a.c);
    if (ranked[0] && ranked[0].c > 0) return ranked[0].t;
  }
  if (p.shield) return pick('C') ?? p.transport; // Shield 2 and Invincible both drive through roadblocks
  // A car is twice as fast as a walker, so drive up to a roadblock and only walk when it is too close to get past by driving
  // (a vehicle can only stop in front of it). Once past it the very next turn goes back to a car.
  if (roadblockAhead(room, p, ROADBLOCK_TOO_CLOSE)) return pick('H') ?? p.transport;
  return pick('C') ?? p.transport;
}

const ROADBLOCK_TOO_CLOSE = 3;
/** Average spaces per turn: a walker rolls one die, a car adds two. Used to compare a quick drive with a slow shortcut. */
const SPEED = { H: 3.5, C: 7, B: 4.5 } as const;

/** Is an opponent car or bus a short way behind this space on the ring, ready to hit whoever stops here? */
function threatened(room: Room, p: Player, space: string): boolean {
  const at = ringIndex(space);
  if (at < 0 || p.shield) return false;
  if (room.players.some((o) => o.spoke * 6 === at)) return false; // a start space is safe from hits
  const N = ringLen(room.S);
  return room.players.some((o) => {
    if (o.id === p.id || o.out || o.repair || o.transport === 'H') return false;
    const from = ringIndex(o.space);
    if (from < 0) return false;
    const gap = (at - from + N) % N;
    return gap >= 1 && gap <= 7;
  });
}

/**
 * The move that leaves the bot closest to the Core in *turns*, not spaces. Ending on the outer ring means the next turn is a car
 * (about 7 spaces a turn), while a footpath or inner-ring shortcut means walking (about 3.5), so a shortcut has to save more than
 * half the distance to be worth it. Portals come first while the key is hidden, and the Core when it can be entered.
 */
export function chooseMove(room: Room, p: Player, plans: Plan[]): Plan | undefined {
  const real = plans.filter((x) => !x.bump);
  const list = real.length ? real : plans;
  const turnsLeft = (pl: Plan) => {
    if (pl.dest === 'CORE') return 0;
    const outer = pl.outer ?? p.outer, lap = pl.lap ?? p.lap;
    const onRing = ringIndex(pl.dest) >= 0;
    // after a move that ends on the ring the bot can drive; anywhere else it walks
    const next = onRing && p.transport !== 'H' ? p.transport : onRing ? 'C' : 'H';
    const steps = coreStepsAt(room, p, next, pl.dest, outer, lap);
    // whatever else this move still owes (hidden key, a waiting roadblock): the ranking's own estimate minus its distance part
    const base = coreStepsAt(room, p, p.transport, pl.dest, outer, lap);
    const extra = pl.rest != null && base < 900 ? Math.max(0, pl.rest - base) : 0;
    const risk = onRing && threatened(room, p, pl.dest) ? 0.6 : 0; // a hit costs about a chance
    return (Math.min(steps, 900) + extra) / SPEED[next] + risk;
  };
  const best = (xs: Plan[]) => xs.slice().sort((a, b) => turnsLeft(a) - turnsLeft(b) || (a.rest ?? 0) - (b.rest ?? 0))[0];
  const core = list.find((x) => x.dest === 'CORE');
  if (core) return core;
  if (!p.hasKey) {
    const most = Math.max(0, ...list.map((x) => x.portals.length));
    if (most > 0) return best(list.filter((x) => x.portals.length === most));
  }
  return best(list);
}

/** Take one step of the current bot's turn. Returns true if the room changed. */
export function botStep(room: Room, now: number, rng: Rng): boolean {
  if (room.phase !== 'playing' || !room.turn) return false;
  const p = room.players.find((x) => x.id === room.turn!.playerId);
  if (!p?.bot || p.out || p.finishedRank != null) return false;
  if (now - room.updatedAt < BOT_PAUSE_MS) return false;
  // with no human around the bots would play on for nobody
  if (!room.players.some((x) => !x.bot && !x.out && now - x.lastSeen < 60_000)) return false;
  return botTurnStep(room, p, now, rng);
}

/** One step of a turn for any player, bot or not: roll, maybe a card, then the likeliest move. Tests use it to stand in for a person. */
export function botTurnStep(room: Room, p: Player, now: number, rng: Rng): boolean {
  const t = room.turn!;
  const go = (action: Parameters<typeof act>[2]) => act(room, p.id, action, now, rng).ok;

  if (t.stage === 'start') {
    if (p.pending) return go({ type: 'resolve', choice: p.transport === 'H' ? 'go' : 'skip' });
    const view = viewFor(room, p.id, now);
    const want = wantedTransport(room, p, [p.transport, ...view.canSwap]);
    if (want !== p.transport && !t.swapped) return go({ type: 'swap', transport: want });
    return go({ type: 'roll' });
  }

  // rolled: maybe a card, then move
  const view = viewFor(room, p.id, now);
  if (!t.cardPlayed && p.hand.length > 0 && rng() < 0.5) {
    const order = p.hand.map((_, i) => i).sort(() => rng() - 0.5);
    for (const i of order) {
      const kind = p.hand[i];
      let targets = view.targets[i] ?? [];
      if (kind === 'swap') {
        // a swap is worth a card only when a portal is not within reach this turn, and only with someone a good way ahead on the ring
        if (!p.hasKey && view.plans.some((pl) => pl.portals.length > 0)) continue;
        const here = ringIndex(p.space), N = ringLen(room.S);
        if (here < 0 || isSafe(room, p.space)) continue;
        targets = targets.filter((id) => {
          const o = room.players.find((x) => x.id === id);
          const at = o ? ringIndex(o.space) : -1;
          const ahead = at < 0 ? -1 : (at - here + N) % N;
          return !!o && !isSafe(room, o.space) && ahead >= 6 && ahead <= N / 2;
        });
      }
      const self = kind === 'turbo' || kind === 'shield' || kind === 'invincible';
      // Turbo that would carry a piece past the exact roll into the Core only wastes the turn
      if (kind === 'turbo' && p.hasKey && p.lap && t.roll && t.roll.steps + t.turbo + 10 > coreSteps(room, p, p.transport)) continue;
      if (self ? kind === 'turbo' || rng() < 0.4 : targets.length > 0) {
        const target = self ? undefined : targets[Math.floor(rng() * targets.length)];
        if (go({ type: 'card', index: i, target })) return true; // the card is one step; the move comes next
      }
    }
  }
  const plan = chooseMove(room, p, view.plans);
  if (!plan) return false;
  return go({ type: 'move', path: plan.path });
}
