// A bot is an ordinary player that the game plays for. It takes one step of its turn whenever the room has been quiet
// for a moment, so the humans can watch each roll and move. It uses the same actions as a phone does.
import { ringLen, type Transport } from './board';
import { act, coreSteps, viewFor, type Rng } from './engine';
import type { Player, Room } from './types';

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
  if (roadblockAhead(room, p, 14)) return pick('H') ?? p.transport;
  return pick('C') ?? p.transport;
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
      const targets = view.targets[i] ?? [];
      const self = kind === 'turbo' || kind === 'shield' || kind === 'invincible';
      if (self ? kind === 'turbo' || rng() < 0.4 : targets.length > 0) {
        const target = self ? undefined : targets[Math.floor(rng() * targets.length)];
        if (go({ type: 'card', index: i, target })) return true; // the card is one step; the move comes next
      }
    }
  }
  // the game has already put the likeliest route first: portals while the key is hidden, then the Core
  const plan = view.plans.find((x) => x.top && !x.bump) ?? view.plans.find((x) => !x.bump) ?? view.plans[0];
  if (!plan) return false;
  return go({ type: 'move', path: plan.path });
}
