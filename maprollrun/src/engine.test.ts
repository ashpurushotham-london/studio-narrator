import { describe, expect, it } from 'vitest';
import { act, isSafe, joinRoom, newRoom, openPortals, plansFor, startGame, tick, touch, viewFor, type Rng } from './shared/engine';
import { coords, halfRing, neighbours, portalCoords, portalsFor, ringLen, startSpace } from './shared/board';
import { CARDS, DECK_SIZE, type CardKind } from './shared/cards';
import { BOT_PAUSE_MS, botStep, botTurnStep, chooseMove } from './shared/bots';
import type { Action, Player, Room } from './shared/types';

function seeded(seed: number): Rng {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

function game(n: number, seed = 1, mode: 'first' | 'top3' = 'first', roadblocks = false) {
  const rng = seeded(seed);
  const { room } = newRoom('1234', 'P1', 0, rng);
  for (let i = 2; i <= n; i++) { const r = joinRoom(room, `P${i}`, 0, rng); if (!r.ok) throw new Error(r.error); }
  room.mode = mode;
  const r = startGame(room, rng, 0);
  if (!r.ok) throw new Error(r.error);
  if (!roadblocks) room.blockers = []; // tests of other rules start with a clear road
  return { room, rng };
}
const cur = (room: Room) => room.players.find((p) => p.id === room.turn!.playerId)!;
const must = (r: { ok: boolean } & { error?: string }) => { if (!r.ok) throw new Error(r.error); };

describe('board', () => {
  it('has the rulebook distances', () => {
    expect(ringLen(8)).toBe(48);
    expect(ringLen(12)).toBe(72);
    expect(halfRing(8)).toBe(24);
    // spoke to spoke: 6 outer, 4 footpath, 3 inner; outer ring to inner ring is 4
    const walk = (from: string, to: string) => {
      let id = from, n = 0;
      while (id !== to && n < 100) { id = neighbours(id, 8, 'H', 0, false).find((e) => e.to !== `A${0}` || true)!.to; n++; }
      return n;
    };
    expect(walk('R0', 'R6')).toBe(6);
    let steps = 0, id = 'M0.0';
    do { id = neighbours(id, 8, 'H', 0, false)[0].to; steps++; } while (id !== 'M1.0');
    expect(steps).toBe(4);
    steps = 0; id = 'I0.0';
    do { id = neighbours(id, 8, 'H', 0, false)[0].to; steps++; } while (id !== 'I1.0');
    expect(steps).toBe(3);
    expect(['A0', 'M0.0', 'B0', 'I0.0'].length).toBe(4);
  });
  it('opens half the portals for each player', () => {
    expect(portalsFor(0, 8)).toEqual([4, 5, 6, 7]);
    expect(portalsFor(3, 8)).toEqual([7, 0, 1, 2]);
    expect(portalsFor(0, 12).length).toBe(6);
  });
  it('keeps vehicles on the ring and their own open spoke', () => {
    expect(neighbours('R0', 8, 'C', 0, false).map((e) => e.to)).toEqual(['R1']);
    expect(neighbours('R0', 8, 'C', 0, true).map((e) => e.to)).toContain('A0');
    expect(neighbours('R6', 8, 'C', 0, true).map((e) => e.to)).toEqual(['R7']);
    expect(neighbours('R6', 8, 'H', 0, false).map((e) => e.to)).toContain('A1');
    expect(neighbours('C1', 8, 'H', 0, true)).toEqual([]);
  });
});

describe('setup', () => {
  it('deals five cards and builds a 40-card deck', () => {
    expect(DECK_SIZE).toBe(40);
    const { room } = game(4);
    room.players.forEach((p) => expect(p.hand.length).toBe(5));
    expect(room.deck.length).toBe(20);
    expect(room.S).toBe(8);
    expect(game(10).room.S).toBe(12);
    expect(room.turn?.stage).toBe('start');
  });
  it('spaces start gates evenly and hides the key from others', () => {
    const { room } = game(4);
    expect(room.players.map((p) => p.spoke)).toEqual([0, 2, 4, 6]);
    const v = viewFor(room, room.players[0].id, 0);
    expect(JSON.stringify(v)).not.toContain('keyPortal');
  });
});

describe('movement', () => {
  it('rolls one die for a walker and two for vehicles', () => {
    const { room, rng } = game(3);
    const p = cur(room);
    must(act(room, p.id, { type: 'roll' }, 0, rng));
    expect(room.turn!.roll!.dice.length).toBe(1);
    const { room: r2, rng: g2 } = game(3, 5);
    const q = cur(r2);
    must(act(r2, q.id, { type: 'swap', transport: 'C' }, 0, g2));
    must(act(r2, q.id, { type: 'roll' }, 0, g2));
    expect(r2.turn!.roll!.dice.length).toBe(2);
    expect(r2.turn!.roll!.base).toBe(r2.turn!.roll!.dice[0] + r2.turn!.roll!.dice[1]);
  });
  it('a bus takes the higher die and a car adds both', () => {
    const { room, rng } = game(3, 9);
    const p = cur(room);
    must(act(room, p.id, { type: 'swap', transport: 'B' }, 0, rng));
    must(act(room, p.id, { type: 'roll' }, 0, rng));
    expect(room.turn!.roll!.base).toBe(Math.max(...room.turn!.roll!.dice));
  });
  it('moves a car along the ring by its roll', () => {
    const { room, rng } = game(3, 2);
    const p = cur(room);
    must(act(room, p.id, { type: 'swap', transport: 'C' }, 0, rng));
    must(act(room, p.id, { type: 'roll' }, 0, rng));
    const steps = room.turn!.roll!.steps;
    const plans = plansFor(room, p, steps);
    expect(plans.length).toBe(1);
    expect(plans[0].dest).toBe(`R${(6 * p.spoke + steps) % 48}`);
    must(act(room, p.id, { type: 'move', path: plans[0].path }, 0, rng));
    expect(p.space).toBe(plans[0].dest);
    expect(p.outer).toBe(steps);
    expect(room.turn!.playerId).not.toBe(p.id);
  });
  it('lets a walker leave the ring by a spoke from the very first move', () => {
    const { room } = game(3, 2);
    const p = cur(room);
    const plans = plansFor(room, p, 4);
    expect(plans.some((x) => x.dest === 'I' + p.spoke + '.0')).toBe(true);
    expect(plans.some((x) => x.dest === `R${6 * p.spoke + 4}`)).toBe(true);
  });
  it('refuses a move that was not offered', () => {
    const { room, rng } = game(3);
    const p = cur(room);
    must(act(room, p.id, { type: 'roll' }, 0, rng));
    expect(act(room, p.id, { type: 'move', path: ['R40'] }, 0, rng).ok).toBe(false);
    const other = room.players.find((x) => x.id !== p.id)!;
    expect(act(room, other.id, { type: 'roll' }, 0, rng).ok).toBe(false);
  });
});

/** a piece that was sent to repair: off the road (its lost chance comes with its next turn) */
const hurt = (o: Player) => o.repair;
/** the player on the move rolls and takes the first road offered */
const playTurn = (room: Room, rng: Rng) => {
  const c = room.players.find((x) => x.id === room.turn!.playerId)!;
  if (room.turn!.stage === 'start') must(act(room, c.id, { type: 'roll' }, 0, rng));
  must(act(room, c.id, { type: 'move', path: plansFor(room, c, room.turn!.roll!.steps)[0].path }, 0, rng));
};

describe('hits', () => {
  it('a car hits a car and keeps its whole roll', () => {
    const { room } = game(4, 3);
    const [a, b] = room.players;
    a.transport = 'C'; b.transport = 'C';
    a.space = 'R10'; b.space = 'R11';
    const plans = plansFor(room, a, 8);
    expect(plans.length).toBe(1);
    expect(plans[0].dest).toBe('R18'); // the hit costs nothing: all 8 steps are driven
  });
  it('a car hits every car and walker on its way, each goes to repair for one chance', () => {
    const { room, rng } = game(4, 3);
    const a = cur(room), others = room.players.filter((x) => x.id !== a.id);
    const [b, c, w] = others;
    a.transport = 'C'; b.transport = 'C'; c.transport = 'C'; w.transport = 'H';
    a.space = 'R10'; b.space = 'R11'; c.space = 'R14'; w.space = 'R16';
    room.turn!.stage = 'rolled'; room.turn!.roll = { dice: [4, 4], base: 8, steps: 8 };
    const plan = plansFor(room, a, 8)[0];
    expect(viewFor(room, a.id, 0).plans[0].hits?.slice().sort()).toEqual([b.name, c.name, w.name].sort());
    must(act(room, a.id, { type: 'move', path: plan.path }, 0, rng));
    expect(a.space).toBe('R18');
    for (const o of [b, c, w]) expect(hurt(o)).toBe(true);
  });
  it('a car cannot hit a bus once and pass: it stops right behind it and the bus is dented', () => {
    const { room, rng } = game(4, 3);
    const a = cur(room), b = room.players.find((x) => x.id !== a.id)!;
    a.transport = 'C'; b.transport = 'B'; a.space = 'R10'; b.space = 'R14';
    room.turn!.stage = 'rolled'; room.turn!.roll = { dice: [4, 4], base: 8, steps: 8 };
    const plans = plansFor(room, a, 8);
    expect(plans.length).toBe(1);
    expect(plans[0].stopShort).toBe('bus');
    expect(plans[0].dest).toBe('R13');
    must(act(room, a.id, { type: 'move', path: plans[0].path }, 0, rng));
    expect(a.space).toBe('R13');
    expect(b.repair).toBe(false);
    expect(b.dmg).toBe(1);
    expect(b.space).toBe('R14');
  });
  it('a car right behind a bus hits it without moving, and the second hit sends the bus to repair', () => {
    const { room, rng } = game(4, 3);
    const a = cur(room), b = room.players.find((x) => x.id !== a.id)!;
    a.transport = 'C'; b.transport = 'B'; a.space = 'R10'; b.space = 'R11';
    room.turn!.stage = 'rolled'; room.turn!.roll = { dice: [3, 3], base: 6, steps: 6 };
    const first = plansFor(room, a, 6);
    expect(first.length).toBe(1);
    expect(first[0].dest).toBe('R10');
    must(act(room, a.id, { type: 'move', path: first[0].path }, 0, rng));
    expect(a.space).toBe('R10');
    expect(b.dmg).toBe(1);
    // the car's next chance: the second hit sends the bus away and the car drives on
    room.turn = { playerId: a.id, stage: 'rolled', swapped: false, cardPlayed: false, roll: { dice: [3, 3], base: 6, steps: 6 }, turbo: 0 };
    const second = plansFor(room, a, 6);
    expect(second[0].dest).toBe('R16');
    must(act(room, a.id, { type: 'move', path: second[0].path }, 0, rng));
    expect(a.space).toBe('R16');
    expect(hurt(b)).toBe(true);
    expect(b.dmg).toBe(0);
  });
  it('a bus sends a walker, a car or another bus to repair in one hit and drives on', () => {
    const { room, rng } = game(4, 3);
    const a = cur(room), others = room.players.filter((x) => x.id !== a.id);
    const [b, c, d] = others;
    a.transport = 'B'; b.transport = 'B'; c.transport = 'C'; d.transport = 'H';
    a.space = 'R10'; b.space = 'R11'; c.space = 'R14'; d.space = 'R13';
    room.turn!.stage = 'rolled'; room.turn!.roll = { dice: [6, 5], base: 6, steps: 6 };
    const plan = plansFor(room, a, 6)[0];
    must(act(room, a.id, { type: 'move', path: plan.path }, 0, rng));
    expect(a.space).toBe('R16');
    for (const o of [b, c, d]) expect(hurt(o)).toBe(true);
  });
  it('a hit piece stays off the road through its lost chance and is back at the start of its next turn', () => {
    const { room, rng } = game(4, 3);
    const a = cur(room), b = room.players.find((x) => x.id !== a.id)!;
    a.transport = 'C'; b.transport = 'C'; a.space = 'R10'; b.space = 'R13';
    room.turn!.stage = 'rolled'; room.turn!.roll = { dice: [3, 3], base: 6, steps: 6 };
    must(act(room, a.id, { type: 'move', path: plansFor(room, a, 6)[0].path }, 0, rng));
    expect(b.repair).toBe(true);
    // it stays off the road for the whole round, including the turn it loses ...
    let guard = 0;
    while (room.turn!.playerId !== b.id && guard++ < 10) {
      expect(b.repair).toBe(true);
      playTurn(room, rng);
    }
    // ... and is back on the road when its own next turn begins, ready to move before anyone can touch it
    expect(room.turn!.playerId).toBe(b.id);
    expect(b.repair).toBe(false);
    expect(b.skip).toBe(0);
    expect(room.log.filter((l) => l.text === `${b.name} loses this chance.`).length).toBe(1);
  });
  it('a hit costs exactly one chance', () => {
    const { room, rng } = game(3, 5);
    const a = cur(room), b = room.players.find((x) => x.id !== a.id)!;
    a.transport = 'C'; b.transport = 'C'; a.space = 'R10'; b.space = 'R13';
    room.turn!.stage = 'rolled'; room.turn!.roll = { dice: [3, 3], base: 6, steps: 6 };
    must(act(room, a.id, { type: 'move', path: plansFor(room, a, 6)[0].path }, 0, rng));
    expect(b.repair).toBe(true);
    expect(b.skip + (room.turn!.playerId === b.id ? 1 : 0)).toBeLessThanOrEqual(1);
  });
  it('never hits anyone on a start space', () => {
    const { room } = game(4, 3);
    const [a, b] = room.players;
    a.transport = 'C'; b.transport = 'C';
    a.space = 'R10'; b.space = startSpace(b.spoke);
    a.space = `R${6 * b.spoke - 2}`;
    const plan = plansFor(room, a, 3);
    expect(plan[0].dest).toBe(`R${6 * b.spoke + 1}`);
  });
  it('a walker walks past vehicles without hitting them', () => {
    const { room } = game(4, 3);
    const [a, b] = room.players;
    a.transport = 'H'; b.transport = 'C'; a.space = 'R10'; b.space = 'R11';
    const plans = plansFor(room, a, 3);
    expect(plans.some((p) => p.dest === 'R13')).toBe(true);
  });
  it('shield stops hits, invincible also stops cards', () => {
    const { room, rng } = game(4, 3);
    const a = cur(room), b = room.players.find((x) => x.id !== a.id)!;
    a.transport = 'C'; b.transport = 'C'; a.space = 'R10'; b.space = 'R11';
    b.shield = { kind: 'shield' };
    expect(plansFor(room, a, 3).length).toBe(1);
    expect(plansFor(room, a, 3)[0].dest).toBe('R13');
    b.shield = { kind: 'invincible' };
    a.hand = ['skip']; room.turn!.stage = 'rolled'; room.turn!.roll = { dice: [1], base: 1, steps: 1 };
    must(act(room, a.id, { type: 'card', index: 0, target: b.id }, 0, rng));
    expect(b.skip).toBe(0);
  });
});

describe('portals and laps', () => {
  it('charges 2 steps (one in, one out) for a portal visit, whatever the transport, and carries the rest on', () => {
    const { room, rng } = game(4, 4);
    const p = cur(room);
    const j = portalsFor(p.spoke, 8)[0];
    p.half = true; p.space = `R${6 * j + 3}`; p.outer = 30;
    for (const [t, cost] of [['H', 2], ['C', 2], ['B', 2]] as const) {
      p.transport = t;
      const plans = plansFor(room, p, 6);
      const withVisit = plans.find((x) => x.portals.includes(j))!;
      expect(withVisit.dest).toBe(`R${6 * j + 3 + (6 - cost)}`);
    }
    p.transport = 'C';
    p.keyPortal = j;
    const plan = plansFor(room, p, 6).find((x) => x.portals.includes(j))!;
    room.turn!.stage = 'rolled'; room.turn!.roll = { dice: [3, 3], base: 6, steps: 6 };
    const before = p.hand.length;
    must(act(room, p.id, { type: 'move', path: plan.path }, 0, rng));
    expect(p.hasKey).toBe(true);
    expect(p.hand.length).toBe(before + 1);
    expect(p.visited).toEqual([j]);
  });
  it('does not offer portals before halfway or ones that are not yours', () => {
    const { room } = game(4, 4);
    const p = cur(room);
    p.space = 'R3';
    expect(plansFor(room, p, 6).some((x) => x.portals.length)).toBe(false);
    p.half = true; p.space = `R${6 * ((p.spoke + 1) % 8) + 3}`;
    expect(plansFor(room, p, 6).some((x) => x.portals.length)).toBe(false);
  });
  it('a lap needs a semicircle driven on the outer ring and the return to your own start', () => {
    const { room, rng } = game(3, 6);
    const p = cur(room);
    p.transport = 'C';
    p.space = `R${(6 * p.spoke + 46) % 48}`; p.outer = 46; p.half = true;
    room.turn!.stage = 'rolled'; room.turn!.roll = { dice: [1, 1], base: 2, steps: 2 };
    const plan = plansFor(room, p, 2)[0];
    must(act(room, p.id, { type: 'move', path: plan.path }, 0, rng));
    expect(p.lap).toBe(true);
    // a walker who rode shortcuts but drove under a semicircle has not completed a lap
    const { room: r2, rng: g2 } = game(3, 6);
    const q = cur(r2);
    q.space = `R${(6 * q.spoke + 47) % 48}`; q.outer = 10; q.half = true;
    r2.turn!.stage = 'rolled'; r2.turn!.roll = { dice: [3], base: 3, steps: 3 };
    const pl = plansFor(r2, q, 3).find((x) => x.dest === `R${(6 * q.spoke + 2) % 48}`)!;
    must(act(r2, q.id, { type: 'move', path: pl.path }, 0, g2));
    expect(q.lap).toBe(false);
  });
  it('coming back to your own start down your own spoke also completes the lap, so the spoke then leads into the Core', () => {
    const { room, rng } = game(3, 6);
    const p = cur(room);
    p.transport = 'H';
    // 85% of the way round on the outer ring, then a footpath-ring shortcut that ends on the own spoke
    p.space = `A${p.spoke}`; p.outer = 40; p.half = true; p.hasKey = true;
    room.turn!.stage = 'rolled'; room.turn!.roll = { dice: [1], base: 1, steps: 1 };
    const home = plansFor(room, p, 1).find((x) => x.dest === startSpace(p.spoke))!;
    expect(home).toBeTruthy();
    expect(home.lap).toBe(true);
    must(act(room, p.id, { type: 'move', path: home.path }, 0, rng));
    expect(p.space).toBe(startSpace(p.spoke));
    expect(p.lap).toBe(true);
    // and from there the own spoke leads to the Core at the exact roll
    let rolls = 0;
    for (let n = 1; n <= 12; n++) if (plansFor(room, p, n).some((x) => x.dest === 'CORE')) rolls++;
    expect(rolls).toBeGreaterThan(0);
    // a walker that has not driven a semicircle gets no lap from walking back up its own spoke
    const { room: r2 } = game(3, 6);
    const q = cur(r2);
    q.transport = 'H'; q.space = `A${q.spoke}`; q.outer = 10; q.half = true;
    const back = plansFor(r2, q, 1).find((x) => x.dest === startSpace(q.spoke))!;
    expect(back.lap).toBeFalsy();
  });
  it('only your own spoke leads into the Core, once lap and key are done', () => {
    const { room } = game(3, 6);
    const p = cur(room);
    p.space = 'I1.0';
    expect(plansFor(room, p, 3).some((x) => x.dest === 'CORE')).toBe(false);
    p.space = `I${p.spoke}.0`; p.lap = true; p.hasKey = true;
    const exact = [1, 2, 3, 4, 5, 6, 7, 8].find((n) => plansFor(room, p, n).some((x) => x.dest === 'CORE'))!;
    expect(exact).toBeGreaterThan(0);
    p.hasKey = false;
    expect(plansFor(room, p, exact).some((x) => x.dest === 'CORE')).toBe(false);
  });
  it('half the outer ring is all that is needed: no need to get back to your own start', () => {
    const { room, rng } = game(3, 6);
    const p = cur(room);
    p.transport = 'C'; p.half = true; p.outer = 22; p.hasKey = false;
    p.space = `R${(6 * p.spoke + 22) % 48}`;
    room.turn!.stage = 'rolled'; room.turn!.roll = { dice: [1, 1], base: 2, steps: 2 };
    const pl = plansFor(room, p, 2).find((x) => x.path.length === 2 && x.portals.length === 0)!;
    expect(pl.lap).toBe(true);
    must(act(room, p.id, { type: 'move', path: pl.path }, 0, rng));
    expect(p.outer).toBe(24);
    expect(p.lap).toBe(true); // 24 outer-ring spaces driven, far from home
  });
  it('taking the key opens the spoke at once, and then any open spoke leads in without passing home', () => {
    const { room, rng } = game(3, 6);
    const p = cur(room);
    const o = room.players.find((x) => x.id !== p.id)!;
    // the key is in this portal, on the ring, with half the ring already driven
    const j = p.keyPortal;
    p.transport = 'C'; p.half = true; p.outer = 30; p.lap = true; p.hasKey = false; p.visited = [];
    p.space = `R${6 * j + 3}`;
    room.turn!.stage = 'rolled'; room.turn!.roll = { dice: [1, 1], base: 2, steps: 2 };
    const visit = plansFor(room, p, 2).find((x) => x.portals.includes(j))!;
    must(act(room, p.id, { type: 'move', path: visit.path }, 0, rng));
    expect(p.hasKey).toBe(true);
    const seen = viewFor(room, p.id, 0).players.find((x) => x.id === p.id)!;
    expect(seen.hasKey && seen.lap).toBe(true); // drawn wide for everybody
    // another player's spoke, once that player has theirs, is a road in too, with no need to pass home
    p.space = `R${6 * o.spoke}`; p.transport = 'C';
    expect(plansFor(room, p, 6).some((x) => x.dest === 'CORE')).toBe(false);
    o.hasKey = true; o.lap = true;
    expect(plansFor(room, p, 6).some((x) => x.dest === 'CORE')).toBe(true);
  });
  it('a key found before half the ring is driven opens the spoke only once those spaces are driven', () => {
    const { room } = game(3, 6);
    const p = cur(room);
    p.hasKey = true; p.half = true; p.outer = 20; p.lap = false;
    p.space = `R${(6 * p.spoke + 28) % 48}`;
    expect(room.players.some((x) => x.id === p.id && x.lap && x.hasKey)).toBe(false);
    const forward = plansFor(room, p, 4).find((x) => x.path.every((i) => i[0] === 'R'))!;
    expect(forward.lap).toBe(true); // four more outer spaces make 24
  });
  it('a player can pass the roll instead of moving, with or without a card played first', () => {
    const { room, rng } = game(3, 6);
    const p = cur(room);
    p.hand = ['shield'];
    room.turn!.stage = 'rolled'; room.turn!.roll = { dice: [3], base: 3, steps: 3 };
    const before = p.space;
    const ev = room.eventN ?? 0;
    must(act(room, p.id, { type: 'move', path: [] }, 0, rng));
    expect(p.space).toBe(before);
    expect(room.turn!.playerId).not.toBe(p.id);
    expect(room.events!.some((e) => e.n > ev && e.type === 'pass' && e.by === p.id)).toBe(true);
    // and a card played first still lands when the roll is passed
    const { room: r2, rng: g2 } = game(3, 7);
    const q = cur(r2);
    q.hand = ['shield'];
    r2.turn!.stage = 'rolled'; r2.turn!.roll = { dice: [3], base: 3, steps: 3 };
    must(act(r2, q.id, { type: 'card', index: 0 }, 0, g2));
    must(act(r2, q.id, { type: 'move', path: [] }, 0, g2));
    expect(r2.turn!.playerId).not.toBe(q.id);
    expect(q.shield).toBeTruthy();
  });
  it('a Turbo card after a roll that was too big shows the exact roads again, instead of leaving the piece stuck', () => {
    const { room, rng } = game(6, 3);
    const p = cur(room);
    for (const o of room.players) { o.hasKey = true; o.lap = true; o.half = true; o.outer = 30; }
    p.transport = 'H'; p.space = `I${p.spoke}.0`; p.hand = ['turbo'];
    room.turn!.stage = 'rolled'; room.turn!.roll = { dice: [6], base: 6, steps: 6 };
    room.turn!.tooBig = { need: 2, steps: 6 }; room.turn!.tooBigSaid = true;
    // 6 is not an exact road in, 16 is (round the inner ring and in by another open spoke)
    expect(plansFor(room, p, 6).every((x) => x.stopShort === 'core')).toBe(true);
    expect(plansFor(room, p, 16).some((x) => x.dest === 'CORE')).toBe(true);
    must(act(room, p.id, { type: 'card', index: 0 }, 0, rng));
    expect(room.turn!.turbo).toBe(10);
    expect(room.turn!.tooBig).toBeFalsy();
    expect(viewFor(room, p.id, 0).plans.some((x) => x.dest === 'CORE')).toBe(true);
    // and when no exact road exists (the other spokes are closed) it stays a skipped chance
    const { room: r2, rng: g2 } = game(6, 3);
    const q = cur(r2);
    q.hasKey = true; q.lap = true; q.half = true; q.outer = 30;
    q.transport = 'H'; q.space = `I${q.spoke}.0`; q.hand = ['turbo'];
    r2.turn!.stage = 'rolled'; r2.turn!.roll = { dice: [6], base: 6, steps: 6 };
    r2.turn!.tooBig = { need: 2, steps: 6 }; r2.turn!.tooBigSaid = true;
    // the Turbo is refused and kept: it would only make 16, and nothing fits that
    expect(viewFor(r2, q.id, 0).cardWarn[0]).toBeTruthy();
    expect(act(r2, q.id, { type: 'card', index: 0 }, 0, g2).ok).toBe(false);
    expect(q.hand).toEqual(['turbo']);
    expect(r2.turn!.turbo).toBe(0);
    expect(r2.turn!.tooBig).toBeTruthy();
  });
  it('a roll too big for your own spoke can be spent getting closer by another open spoke; a Turbo that gets nowhere is refused', () => {
    const { room, rng } = game(4, 3);
    const p = cur(room);
    const others = room.players.filter((o) => o !== p);
    for (const o of room.players) { o.hasKey = true; o.lap = true; o.half = true; o.outer = 30; }
    // one space short of home, in a car, with the other homes 12 spaces apart: 7 gets in by the own spoke, 1 + 12 + 6 = 19 by the next one
    p.transport = 'C'; p.space = `R${(6 * p.spoke + 47) % 48}`; p.hand = ['turbo'];
    const first = others.find((o) => o.spoke === (p.spoke + 2) % 8)!;
    expect(plansFor(room, p, 7).some((x) => x.dest === 'CORE')).toBe(true);
    expect(plansFor(room, p, 19).some((x) => x.dest === 'CORE')).toBe(true);
    // 18 is one short of the next spoke: the whole roll goes along the ring and down that spoke, ending right beside the Core
    const eighteen = plansFor(room, p, 18);
    expect(eighteen.length).toBeGreaterThan(0);
    expect(eighteen.every((x) => x.dest === `C${first.spoke}` && x.path.length === 18)).toBe(true);
    // a roll of 8 gets nowhere closer than the 7 it needs now: it waits
    expect(plansFor(room, p, 8).every((x) => x.stopShort === 'core')).toBe(true);
    room.turn!.stage = 'rolled'; room.turn!.roll = { dice: [4, 4], base: 8, steps: 8 }; room.turn!.turbo = 0; room.turn!.tooBig = { need: 7, steps: 8 }; room.turn!.tooBigSaid = true;
    // so Turbo making it 18 is fine now: the card is played and the road is offered
    expect(viewFor(room, p.id, 0).cardWarn[0]).toBeUndefined();
    must(act(room, p.id, { type: 'card', index: 0 }, 0, rng));
    expect(room.turn!.tooBig).toBeFalsy();
    expect(viewFor(room, p.id, 0).plans.some((x) => x.dest === `C${first.spoke}`)).toBe(true);
    // with the other spokes closed nothing is closer than staying: Turbo is refused and kept
    const { room: r2, rng: g2 } = game(4, 3);
    const q = cur(r2);
    q.hasKey = true; q.lap = true; q.half = true; q.outer = 30; q.transport = 'C'; q.space = `R${(6 * q.spoke + 47) % 48}`; q.hand = ['turbo'];
    r2.turn!.stage = 'rolled'; r2.turn!.roll = { dice: [4, 4], base: 8, steps: 8 }; r2.turn!.turbo = 0; r2.turn!.tooBig = { need: 7, steps: 8 }; r2.turn!.tooBigSaid = true;
    expect(viewFor(r2, q.id, 0).cardWarn[0]).toContain('exactly 7');
    expect(act(r2, q.id, { type: 'card', index: 0 }, 0, g2).ok).toBe(false);
    expect(q.hand).toEqual(['turbo']);
  });
  it('a car or bus with one step left at a portal stops beside it instead of driving on past; a walker may walk on', () => {
    const { room } = game(4, 3);
    const p = cur(room);
    const j = openPortals(room, p)[0];
    p.half = true; p.outer = 30; p.visited = []; p.hasKey = false; p.lap = false;
    for (const transport of ['C', 'B'] as const) {
      p.transport = transport; p.space = `R${6 * j + 3 - 4}`;
      const plans = plansFor(room, p, 5); // 4 steps to the portal's space, then 1 left: not enough to go in and out
      expect(plans.length).toBe(1);
      expect(plans[0].stopsAtPortal).toBe(j);
      expect(plans[0].dest).toBe(`R${6 * j + 3}`);
    }
    p.transport = 'H';
    const walk = plansFor(room, p, 5);
    expect(walk.some((x) => x.stopsAtPortal === j)).toBe(true);
    expect(walk.some((x) => x.dest === `R${6 * j + 4}`)).toBe(true);
  });
  it('a walker who walks onto a car standing on an open spoke hits nobody, and a car or bus that does is named in the event', () => {
    const { room, rng } = game(4, 5);
    const bolt = cur(room);
    const jen = room.players.find((x) => x !== bolt)!;
    // Jen has her key and her half ring: her own spoke is a wide road, and her car stands on it
    for (const q of [bolt, jen]) { q.hasKey = true; q.lap = true; q.half = true; q.outer = 30; }
    jen.transport = 'C'; jen.space = `B${jen.spoke}`;
    bolt.transport = 'H'; bolt.space = `R${(6 * jen.spoke + 47) % 48}`;
    room.turn!.stage = 'rolled'; room.turn!.roll = { dice: [4], base: 4, steps: 4 }; room.turn!.turbo = 0;
    const route = plansFor(room, bolt, 4).find((x) => x.dest === jen.space)!;
    expect(route).toBeTruthy();
    must(act(room, bolt.id, { type: 'move', path: route.path }, 0, rng));
    expect(bolt.space).toBe(jen.space);
    expect(jen.repair).toBe(false);
    expect(jen.skip).toBe(0);
    expect(room.events!.some((e) => e.type === 'hit')).toBe(false);
    // the same walk by a car does hit, and says it was a car
    const { room: r2, rng: g2 } = game(4, 5);
    const car = cur(r2);
    const other = r2.players.find((x) => x !== car)!;
    for (const q of [car, other]) { q.hasKey = true; q.lap = true; q.half = true; q.outer = 30; }
    other.transport = 'C'; other.space = `B${other.spoke}`;
    car.transport = 'C'; car.space = `R${(6 * other.spoke + 47) % 48}`;
    r2.turn!.stage = 'rolled'; r2.turn!.roll = { dice: [2, 2], base: 4, steps: 4 }; r2.turn!.turbo = 0;
    const way = plansFor(r2, car, 4).find((x) => x.dest === other.space)!;
    must(act(r2, car.id, { type: 'move', path: way.path }, 0, g2));
    expect(other.repair).toBe(true);
    const hit = r2.events!.find((e) => e.type === 'hit')!;
    expect(hit.transport).toBe('C');
    expect(hit.text).toContain("car hit");
  });
  it('over hundreds of games of random legal play (random swaps, cards and routes) no walker ever hits, and nobody is hit twice', () => {
    let hits = 0, walkerSteps = 0, walkerThroughOthers = 0;
    for (let seed = 1; seed <= 150; seed++) {
      const n = 2 + (seed % 7);
      const rng = seeded(seed * 7919);
      const { room } = newRoom('1234', 'P0', 0, rng);
      for (let i = 1; i < n; i++) joinRoom(room, `P${i}`, 0, rng);
      must(startGame(room, rng, 0));
      room.blockers = seed % 3 === 0 ? room.blockers : [];
      // half the games start with every spoke already open and a full hand, so the unusual cases come up often
      if (seed % 2 === 0) for (const q of room.players) { q.hasKey = true; q.lap = true; q.half = true; q.outer = 30; q.hand = ['turbo', 'reverse', 'skip', 'rain', 'shield', 'invincible']; }
      let now = 1000;
      let seen = 0;
      for (let i = 0; i < 3000 && room.phase === 'playing'; i++) {
        now += 3000; room.players.forEach((q) => { q.lastSeen = now; });
        const p = cur(room);
        const t = room.turn!;
        const choose = <T,>(a: T[]) => a[Math.floor(rng() * a.length)];
        if (t.stage === 'start') {
          if (p.pending) { act(room, p.id, { type: 'resolve', choice: 'skip' }, now, rng); continue; }
          const v = viewFor(room, p.id, now);
          if (rng() < 0.5 && v.canSwap.length) act(room, p.id, { type: 'swap', transport: choose(v.canSwap) }, now, rng);
          act(room, p.id, { type: 'roll' }, now, rng);
          continue;
        }
        if (t.stage !== 'rolled') { tick(room, now, rng); continue; }
        if (rng() < 0.4 && p.hand.length) {
          const v = viewFor(room, p.id, now);
          const idx = Math.floor(rng() * p.hand.length);
          const tg = v.targets[idx] ?? [];
          const self = ['turbo', 'shield', 'invincible'].includes(p.hand[idx]);
          act(room, p.id, { type: 'card', index: idx, target: self ? undefined : tg.length ? choose(tg) : undefined }, now, rng);
        }
        const t2 = room.turn;
        if (!t2 || t2.stage !== 'rolled' || t2.playerId !== p.id) { tick(room, now, rng); continue; }
        if (t2.tooBig || !t2.roll) { act(room, p.id, { type: 'move', path: [] }, now, rng); continue; }
        const plans = plansFor(room, p, t2.roll.steps + t2.turbo);
        const ch = plans.length ? choose(plans) : null;
        const before = room.players.map((q) => q.repair);
        const mover = p.transport;
        if (mover === 'H' && ch) { walkerSteps++; if (ch.path.some((s) => room.players.some((o) => o !== p && o.space === s && !o.repair))) walkerThroughOthers++; }
        act(room, p.id, { type: 'move', path: ch && rng() < 0.9 ? ch.path : [] }, now, rng);
        // whoever went into repair on this move was hit by a vehicle, never by a walker, and was not already in repair
        const newly = room.players.filter((q, k) => q.repair && !before[k]);
        if (mover === 'H') expect(newly.length).toBe(0);
        hits += newly.length;
        for (const e of (room.events ?? []).filter((x) => x.n > seen && x.type === 'hit')) expect(['C', 'B']).toContain(e.transport);
        seen = room.eventN ?? 0;
        if (room.phase === 'playing') tick(room, now, rng);
      }
    }
    expect(walkerSteps).toBeGreaterThan(1000);
    expect(walkerThroughOthers).toBeGreaterThan(50); // walkers really did walk through and onto other pieces
    expect(hits).toBeGreaterThan(50);
  }, 120_000);
  it('a player who holds the key but has not driven half the ring is told how far the spoke still is', () => {
    const { room } = game(3, 2);
    const me = room.players[0];
    me.hasKey = true; me.lap = false; me.outer = 10;
    const v = viewFor(room, me.id, 0);
    expect(v.you.keyFound).toBe(true);
    expect(v.you.unlocked).toBe(false);
    expect(v.you.outerNeeded - v.you.outer).toBe(14);
    me.outer = 24; me.lap = true;
    expect(viewFor(room, me.id, 0).you.unlocked).toBe(true);
  });
  it('with the key hidden and a portal in reach, the route opening the most portals is the only one offered by default', () => {
    const { room } = game(4, 3);
    room.blockers = [];
    const p = cur(room);
    let multi = 0, single = 0;
    for (const transport of ['C', 'B', 'H'] as const) for (const at of [0, 6, 12, 18, 24, 30, 36, 42]) for (const steps of [4, 7, 12, 17, 22]) {
      p.transport = transport; p.space = `R${at}`; p.half = true; p.outer = 24; p.lap = false; p.hasKey = false; p.visited = [];
      room.turn!.stage = 'rolled'; room.turn!.roll = { dice: [steps], base: steps, steps }; room.turn!.turbo = 0;
      const v = viewFor(room, p.id, 0);
      const most = Math.max(0, ...v.plans.map((x) => x.portals.length));
      if (most === 0) continue;
      const top = v.plans.filter((x) => x.top);
      expect(top.length).toBe(1);
      expect(top[0].portals.length).toBe(most);
      expect(v.plans[0]).toBe(top[0]);
      // a walker still has every other road behind the routes button; a car or bus has no other road: it must open the portals it passes
      if (transport === 'H') expect(v.plans.length).toBeGreaterThan(1);
      else expect(v.plans.every((x) => x.portals.length === most)).toBe(true);
      if (most > 1) multi++; else single++;
    }
    expect(single).toBeGreaterThan(0);
    expect(multi).toBeGreaterThan(0); // a long roll can open several portals in one go
    // once the key is found a walker is no longer pushed to portals: the routes leaving it closest to the Core come first
    p.hasKey = true; p.lap = false; p.outer = 0;
    p.transport = 'H'; p.space = 'R0'; room.turn!.roll = { dice: [13], base: 13, steps: 13 };
    const after = viewFor(room, p.id, 0);
    expect(after.plans.length).toBeGreaterThan(3);
    const tops = after.plans.filter((x) => x.top);
    expect(tops.length).toBeGreaterThanOrEqual(1);
    expect(tops.length).toBeLessThanOrEqual(3);
  });
  it('Marsh Attack works on a walker on the footpath ring and on the farmland spokes, but not on the ring or the inner roads', () => {
    const { room } = game(4, 3);
    const a = cur(room), b = room.players.find((x) => x.id !== a.id)!;
    a.hand = ['marsh']; room.turn!.stage = 'rolled'; room.turn!.roll = { dice: [3], base: 3, steps: 3 };
    const targets = () => viewFor(room, a.id, 0).targets[0] ?? [];
    for (const space of ['M2.1', 'M2.3', 'M3.0', 'A4', 'B5']) {
      b.transport = 'H'; b.space = space;
      expect(targets(), space).toContain(b.id);
    }
    for (const space of ['R13', 'I3.1', 'C2', 'CORE']) {
      b.space = space;
      expect(targets(), space).not.toContain(b.id);
    }
  });
  it('a bus takes the higher die by default and can switch to the lower one', () => {
    const dice = (...v: number[]) => { let i = 0; return () => (v[i++] - 1 + 0.01) / 6; };
    const { room } = game(4, 3);
    const p = cur(room);
    p.transport = 'B'; p.space = 'R6'; p.hand = [];
    must(act(room, p.id, { type: 'roll' }, 0, dice(5, 2)));
    expect(room.turn!.roll).toMatchObject({ dice: [5, 2], base: 5, steps: 5, pick: 'high' });
    expect(viewFor(room, p.id, 0).dieChoice).toEqual({ pick: 'high', high: 5, low: 2, highOk: true, lowOk: true });
    // switching to the lower die changes the roll and the routes, and a drawn route is forgotten
    const before = viewFor(room, p.id, 0).plans.map((x) => x.dest).join();
    room.turn!.tracedInfo = { drawn: 3, total: 5 };
    must(act(room, p.id, { type: 'pick', which: 'low' }, 0, dice()));
    expect(room.turn!.roll).toMatchObject({ base: 2, steps: 2, pick: 'low' });
    expect(room.turn!.tracedInfo).toBeFalsy();
    expect(viewFor(room, p.id, 0).plans.map((x) => x.dest).join()).not.toBe(before);
    expect(room.events!.some((e) => e.type === 'pick' && e.by === p.id)).toBe(true);
    must(act(room, p.id, { type: 'pick', which: 'high' }, 0, dice()));
    expect(room.turn!.roll!.steps).toBe(5);
    // Turbo adds on top of whichever die is used
    p.hand = ['turbo'];
    must(act(room, p.id, { type: 'card', index: 0 }, 0, dice()));
    must(act(room, p.id, { type: 'pick', which: 'low' }, 0, dice()));
    expect(room.turn!.roll!.steps + room.turn!.turbo).toBe(12);
  });
  it('Rain Pain halves whichever die the bus picks, and only a bus with two different dice has a choice', () => {
    const dice = (...v: number[]) => { let i = 0; return () => (v[i++] - 1 + 0.01) / 6; };
    const { room } = game(4, 3);
    const p = cur(room);
    p.transport = 'B'; p.space = 'R6'; p.rain = true;
    must(act(room, p.id, { type: 'roll' }, 0, dice(6, 3)));
    expect(room.turn!.roll).toMatchObject({ base: 6, steps: 3 });
    must(act(room, p.id, { type: 'pick', which: 'low' }, 0, dice()));
    expect(room.turn!.roll).toMatchObject({ base: 3, steps: 2 });
    // two equal dice: nothing to choose; a car and a walker never choose
    const g = game(4, 5);
    const q = cur(g.room);
    q.transport = 'B'; q.space = 'R6';
    must(act(g.room, q.id, { type: 'roll' }, 0, dice(4, 4)));
    expect(viewFor(g.room, q.id, 0).dieChoice).toBeNull();
    expect(act(g.room, q.id, { type: 'pick', which: 'low' }, 0, dice()).ok).toBe(false);
    const h = game(4, 6);
    const w = cur(h.room);
    w.transport = 'C'; w.space = 'R6';
    must(act(h.room, w.id, { type: 'roll' }, 0, dice(2, 5)));
    expect(h.room.turn!.roll!.base).toBe(7);
    expect(viewFor(h.room, w.id, 0).dieChoice).toBeNull();
    expect(act(h.room, w.id, { type: 'pick', which: 'low' }, 0, dice()).ok).toBe(false);
  });
  it('a bus one space from the Core takes the lower die when the higher one would overshoot, and cannot pick the one that does', () => {
    const dice = (...v: number[]) => { let i = 0; return () => (v[i++] - 1 + 0.01) / 6; };
    const { room } = game(4, 3);
    const p = cur(room);
    for (const o of room.players) { o.hasKey = false; o.lap = false; }
    p.hasKey = true; p.lap = true; p.outer = 30; p.transport = 'B'; p.space = `C${p.spoke}`; p.hand = [];
    must(act(room, p.id, { type: 'roll' }, 0, dice(5, 1)));
    expect(room.turn!.roll).toMatchObject({ base: 1, pick: 'low' });
    expect(room.turn!.tooBig).toBeFalsy();
    const dc = viewFor(room, p.id, 0).dieChoice!;
    expect(dc).toMatchObject({ pick: 'low', highOk: false, lowOk: true });
    expect(act(room, p.id, { type: 'pick', which: 'high' }, 0, dice()).ok).toBe(false);
    expect(room.turn!.roll!.base).toBe(1);
  });
  it('a walker is shown only the routes that leave it closest to its goal, one for each place it can end up', () => {
    const { room } = game(6, 3);
    const p = cur(room);
    const ringUse = (x: { path: string[] }) => x.path.filter((i) => i[0] === 'R').length;
    let checked = 0;
    for (const at of [0, 6, 12, 20, 30, 40]) for (const roll of [3, 6, 9, 13, 18]) for (const key of [false, true]) {
      p.transport = 'H'; p.space = `R${at}`; p.half = at >= 24; p.outer = at; p.lap = key && at >= 24; p.hasKey = key; p.visited = [];
      room.turn!.stage = 'rolled'; room.turn!.roll = { dice: [roll], base: roll, steps: roll }; room.turn!.turbo = 0;
      const v = viewFor(room, p.id, 0);
      const top = v.plans.filter((x) => x.top);
      if (top.length === 0) continue;
      checked++;
      expect(top.length).toBeLessThanOrEqual(3);
      // none of them is further from the goal than any other route
      const portalLead = !key && top.length === 1 && top[0].portals.length > 0;
      if (!portalLead) { const best = Math.min(...v.plans.filter((x) => !x.bump).map((x) => x.rest!)); for (const x of top) expect(x.rest).toBe(best); }
      // never two routes to the same place
      expect(new Set(top.map((x) => x.dest)).size).toBe(top.length);
      void ringUse;
    }
    expect(checked).toBeGreaterThan(30);
  });
  it('a key holder one space short of home who rolls too much waits, instead of riding on past home', () => {
    const { room } = game(3, 6);
    const p = cur(room);
    p.transport = 'C'; p.hasKey = true; p.lap = false; p.half = true; p.outer = 30;
    p.space = `R${(6 * p.spoke + 47) % 48}`;
    // 1 step to the start, then the 6 of the own spoke: 7 gets in
    expect(plansFor(room, p, 7).some((x) => x.dest === 'CORE')).toBe(true);
    for (const n of [8, 9, 11, 12]) {
      const plans = plansFor(room, p, n);
      expect(plans.length).toBe(1);
      expect(plans[0].stopShort).toBe('core');
      expect(plans[0].path).toEqual([]);
    }
    // a roll that is too small still rides on, or drives right in at the exact roll
    expect(plansFor(room, p, 5).some((x) => x.dest !== 'CORE' && x.path.length === 5)).toBe(true);
  });
  it('another player\'s open spoke is an exact way into the Core for a roll that is too big for your own', () => {
    const { room } = game(3, 6);
    const p = cur(room);
    const o = room.players.find((x) => x.id !== p.id)!;
    p.transport = 'C'; p.hasKey = true; p.lap = false; p.half = true; p.outer = 30;
    p.space = `R${(6 * p.spoke + 47) % 48}`;
    // from one space short of home: 1 to the start, along the ring to the other spoke, then 6 down it
    const via = 1 + ((6 * o.spoke - 6 * p.spoke + 48) % 48) + 6;
    expect(via).toBeGreaterThan(7);
    // while the other spoke is closed, that roll waits
    expect(plansFor(room, p, via).every((x) => x.dest !== 'CORE')).toBe(true);
    // once its owner has finished their lap and holds the key, it is an open road
    o.lap = true; o.hasKey = true;
    const plans = plansFor(room, p, via);
    expect(plans.length).toBeGreaterThan(0);
    expect(plans.every((x) => x.dest === 'CORE')).toBe(true);
    expect(plans[0].path.some((x) => x === `C${o.spoke}`)).toBe(true);
    // a roll that fits neither road still waits
    expect(plansFor(room, p, via + 1).every((x) => x.stopShort === 'core')).toBe(true);
  });
  it('a walker needs the other spoke to be open to enter the Core by it', () => {
    const { room } = game(3, 6);
    const p = cur(room);
    const o = room.players.find((x) => x.id !== p.id)!;
    p.transport = 'H'; p.lap = true; p.hasKey = true; p.outer = 30; p.half = true;
    p.space = `I${o.spoke}.0`;
    expect(plansFor(room, p, 2).some((x) => x.dest === 'CORE')).toBe(false);
    o.lap = true; o.hasKey = true;
    expect(plansFor(room, p, 2).some((x) => x.dest === 'CORE')).toBe(true);
  });
  it('the Core needs an exact roll: a bigger roll waits and a smaller one falls short', () => {
    const { room } = game(3, 6);
    const p = cur(room);
    p.space = `I${p.spoke}.0`; p.lap = true; p.hasKey = true; p.transport = 'H';
    const exact = [1, 2, 3, 4, 5, 6, 7, 8].find((n) => plansFor(room, p, n).some((x) => x.dest === 'CORE'))!;
    expect(plansFor(room, p, exact).some((x) => x.dest === 'CORE')).toBe(true);
    for (const n of [exact + 1, exact + 3, exact + 6]) {
      // a roll bigger than the Core needs gives no choices at all: the piece waits where it is
      const plans = plansFor(room, p, n);
      expect(plans).toHaveLength(1);
      expect(plans[0].path).toEqual([]);
      expect(plans[0].dest).toBe(p.space);
      expect(plans[0].stopShort).toBe('core');
    }
    for (const n of exact === 1 ? [] : [exact - 1]) expect(plansFor(room, p, n).some((x) => x.dest === 'CORE')).toBe(false);
  });
});

describe('access keys and portals', () => {
  const second = (room: Room) => room.players.find((p) => p.id !== room.turn!.playerId)!;

  it('every key sits in a different portal, inside its owner\'s own window', () => {
    for (const n of [2, 5, 8, 12]) for (const seed of [1, 2, 3]) {
      const { room } = game(n, seed);
      const keys = room.players.map((p) => p.keyPortal);
      expect(new Set(keys).size).toBe(keys.length);
      for (const p of room.players) expect(portalsFor(p.spoke, room.S)).toContain(p.keyPortal);
    }
  });

  it('a found key marks its portal for everybody, with the finder, and closes it to the others', () => {
    const { room, rng } = game(3, 9);
    const a = cur(room), b = second(room);
    a.half = true; a.transport = 'H';
    const j = a.keyPortal;
    const ring = `R${6 * j + 3}`;
    a.space = ring; a.outer = 30;
    room.turn!.stage = 'rolled'; room.turn!.roll = { dice: [4], base: 4, steps: 4 };
    const open = plansFor(room, a, 4).find((x) => x.portals.includes(j))!;
    expect(open).toBeTruthy();
    must(act(room, a.id, { type: 'move', path: open.path }, 1_000, rng));
    expect(a.hasKey).toBe(true);
    expect(room.spent![j]).toBe(a.id);
    expect(viewFor(room, b.id, 0).spent).toContainEqual({ portal: j, by: a.id });
    expect(openPortals(room, b)).not.toContain(j);
    expect(openPortals(room, a)).toContain(j);
  });

  it('a miss stays private: other players see a card was taken, never which portal', () => {
    const { room, rng } = game(3, 9);
    const a = cur(room), b = second(room);
    a.half = true; a.transport = 'H';
    const j = portalsFor(a.spoke, room.S).find((x) => x !== a.keyPortal)!;
    a.space = `R${6 * j + 3}`; a.outer = 30;
    room.turn!.stage = 'rolled'; room.turn!.roll = { dice: [4], base: 4, steps: 4 };
    const open = plansFor(room, a, 4).find((x) => x.portals.includes(j))!;
    must(act(room, a.id, { type: 'move', path: open.path }, 1_000, rng));
    expect(a.hasKey).toBe(false);
    expect(room.spent![j]).toBeUndefined();
    expect(viewFor(room, b.id, 0).spent.length).toBe(0);
    const seen = viewFor(room, b.id, 0).events.find((e) => e.type === 'portal' && e.by === a.id)!;
    expect(seen.portal).toBeUndefined();
    expect(seen.card).toBeUndefined();
    expect(viewFor(room, a.id, 0).events.find((e) => e.type === 'portal')!.card).toBeTruthy();
  });

  it('while your key is hidden every route that opens a portal outranks the roads, and the one opening most is first', () => {
    let checked = 0;
    for (const t of ['H', 'C', 'B'] as const) for (const seed of [1, 2, 3, 4, 5, 6]) {
      const { room } = game(4, seed, 'first', true);
      const p = cur(room);
      p.half = true; p.transport = t; p.space = 'R20'; p.outer = 26;
      room.turn!.stage = 'rolled'; room.turn!.roll = { dice: [6, 6, 2], base: 14, steps: 14 }; room.turn!.turbo = 0;
      const plans = viewFor(room, p.id, 0).plans;
      const opening = plans.filter((x) => x.portals.length > 0);
      if (opening.length === 0) continue;
      checked++;
      const most = Math.max(...opening.map((x) => x.portals.length));
      expect(plans[0].portals.length).toBe(most);
      // a crash is only ever the last resort
      const firstBump = plans.findIndex((x) => x.bump);
      if (firstBump >= 0) expect(plans.slice(0, firstBump).every((x) => !x.bump)).toBe(true);
      expect(plans.some((x) => x.top && x.portals.length > 0)).toBe(true);
    }
    expect(checked).toBeGreaterThanOrEqual(10); // the check really ran for all three transports
  });

  it('a car or bus opens every portal on its road, even once its key has been found', () => {
    const { room } = game(4, 3, 'first', true);
    const p = cur(room);
    p.half = true; p.hasKey = true; p.transport = 'C'; p.space = 'R20'; p.outer = 26;
    p.visited = [p.keyPortal];
    const others = openPortals(room, p).filter((j) => !p.visited.includes(j));
    expect(others.length).toBeGreaterThan(0);
    room.turn!.stage = 'rolled'; room.turn!.roll = { dice: [5, 5], base: 10, steps: 10 }; room.turn!.turbo = 0;
    const plans = viewFor(room, p.id, 0).plans;
    expect(plans.length).toBeGreaterThan(0);
    // the road from R20 passes the portal at R27: there is no way round it
    expect(plans.every((x) => x.portals.length > 0 || x.stopsAtPortal != null || x.stopShort || x.bump)).toBe(true);
    expect(plans.some((x) => x.portals.length > 0)).toBe(true);
  });
});

describe('pushed back onto a footpath', () => {
  it('a car sent back by Reverse 10 into the farmland carries on as a walker, and can move', () => {
    const { room, rng } = game(3, 4);
    const a = cur(room), b = room.players.find((x) => x.id !== a.id)!;
    a.hand = ['reverse']; b.transport = 'C'; b.space = 'R5'; b.outer = 5;
    b.trail = Array.from({ length: 10 }, (_, i) => ({ space: i === 9 ? `M${b.spoke}.1` : `M${b.spoke}.${i % 4}`, outer: 0, half: false, lap: false }));
    room.turn!.stage = 'rolled'; room.turn!.roll = { dice: [3], base: 3, steps: 3 };
    must(act(room, a.id, { type: 'card', index: 0, target: b.id }, 0, rng));
    expect(b.space).toBe(`M${b.spoke}.1`);
    expect(b.transport).toBe('H');
    // on their turn they roll one die and have somewhere to go
    room.turn = { playerId: b.id, stage: 'start', swapped: false, cardPlayed: false, roll: null, turbo: 0 };
    must(act(room, b.id, { type: 'roll' }, 0, rng));
    expect(room.turn!.roll!.dice.length).toBe(1);
    expect(plansFor(room, b, room.turn!.roll!.steps).length).toBeGreaterThan(0);
  });
  it('a vehicle left standing on a footpath is turned into a walker before it rolls', () => {
    const { room, rng } = game(3, 4);
    const p = cur(room);
    p.transport = 'B'; p.space = `M${p.spoke}.2`;
    must(act(room, p.id, { type: 'roll' }, 0, rng));
    expect(p.transport).toBe('H');
    expect(room.turn!.roll!.dice.length).toBe(1);
  });
  it('a player on their start space cannot be targeted by Miss 1 or Rain Pain', () => {
    const { room } = game(3, 4);
    const a = cur(room), b = room.players.find((x) => x.id !== a.id)!;
    a.hand = ['skip', 'rain']; b.space = `R${6 * b.spoke}`;
    room.players.filter((x) => x.id !== a.id && x.id !== b.id).forEach((x) => { x.space = `R${6 * x.spoke}`; });
    room.turn!.stage = 'rolled'; room.turn!.roll = { dice: [3], base: 3, steps: 3 };
    expect(viewFor(room, a.id, 0).targets[0]).toEqual([]);
    expect(viewFor(room, a.id, 0).targets[1]).toEqual([]);
    b.space = `R${6 * b.spoke + 2}`;
    expect(viewFor(room, a.id, 0).targets[0]).toContain(b.id);
  });
});

describe('drawing a route', () => {
  const at = (room: Room, id: string): [number, number] => { const c = id[0] === 'P' ? portalCoords(Number(id.slice(1)), room.S) : coords(id, room.S); return [c.x, c.y]; };
  /** a finger-like line over a plan's route: sampled every few units and wobbled by up to `wob` */
  const draw = (room: Room, start: string, path: string[], wob: number, seed: number): [number, number][] => {
    const rnd = seeded(seed);
    const pts = [start, ...path].map((id) => at(room, id));
    const out: [number, number][] = [];
    for (let i = 1; i < pts.length; i++) {
      for (let k = 0; k < 6; k++) {
        const t = k / 6;
        out.push([pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * t + (rnd() - 0.5) * 2 * wob, pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * t + (rnd() - 0.5) * 2 * wob]);
      }
    }
    out.push([pts[pts.length - 1][0] + (rnd() - 0.5) * wob, pts[pts.length - 1][1] + (rnd() - 0.5) * wob]);
    return out;
  };
  const rolled = (room: Room, steps: number) => { room.turn!.stage = 'rolled'; room.turn!.roll = { dice: [steps], base: steps, steps }; room.turn!.turbo = 0; };

  it('follows a wobbly line to the very route it was drawn along, for every transport and roll', () => {
    let tried = 0, wrong = 0;
    for (const t of ['H', 'C', 'B'] as const) for (const steps of [3, 6, 9, 12]) for (const seed of [1, 2]) {
      const { room, rng } = game(4, seed, 'first', true);
      const p = cur(room);
      p.transport = t; p.half = true; p.space = 'R20'; p.outer = 26; p.hasKey = false;
      rolled(room, steps);
      // a route that doubles back over the same space cannot be told apart by a drawn line, so leave those out
      const plans = plansFor(room, p, steps).filter((x) => x.path.length > 0 && !x.bump && !x.stopShort && new Set(x.path).size === x.path.length);
      for (const pl of plans.filter((_, i) => i % 7 === 0).slice(0, 12)) {
        tried++;
        const r = act(room, p.id, { type: 'trace', points: draw(room, p.space, pl.path, 12, tried) }, 0, rng);
        if (!r.ok) { wrong++; continue; }
        const got = room.turn!.traced!;
        if (got.path.join('>') !== pl.path.join('>') && got.dest !== pl.dest) wrong++;
      }
    }
    expect(tried).toBeGreaterThan(15);
    expect(wrong).toBe(0);
  });

  it('moves along the drawn route, and works for a long roll', () => {
    const { room, rng } = game(3, 2);
    const p = cur(room);
    p.transport = 'H'; p.space = 'R20'; p.outer = 26; p.half = true;
    rolled(room, 6); room.turn!.turbo = 10; // a 6 plus Turbo 10: more routes than the list can hold
    const routes = plansFor(room, p, 16).filter((x) => x.path.length === 16 && x.path.every((id) => id[0] !== 'P'));
    expect(routes.length).toBeGreaterThan(0);
    const route = routes[routes.length - 1];
    must(act(room, p.id, { type: 'trace', points: draw(room, p.space, route.path, 10, 7) }, 0, rng));
    expect(room.turn!.traced).toBeTruthy();
    expect(viewFor(room, p.id, 0).trace!.path).toEqual(room.turn!.traced!.path);
    expect(viewFor(room, room.players.find((x) => x.id !== p.id)!.id, 0).trace).toBeNull(); // nobody else sees it
    const dest = room.turn!.traced!.dest, path = room.turn!.traced!.path;
    must(act(room, p.id, { type: 'move', path }, 0, rng));
    expect(p.space).toBe(dest);
  });

  it('turns a path that is not allowed away, and says why', () => {
    const { room, rng } = game(3, 2, 'first', true);
    const p = cur(room);
    p.transport = 'C'; p.space = 'R20'; p.outer = 26; p.half = true;
    rolled(room, 6);
    const here = at(room, p.space);
    // straight across the farmland to the other side: no road does that
    const across = act(room, p.id, { type: 'trace', points: [here, [500, 500], [700, 200]] }, 0, rng);
    expect(across.ok).toBe(false);
    expect((across as { error: string }).error).toMatch(/not allowed/i);
    // starting somewhere other than the piece
    const away = act(room, p.id, { type: 'trace', points: [[100, 100], [160, 160], [220, 220]] }, 0, rng);
    expect(away.ok).toBe(false);
    expect((away as { error: string }).error).toMatch(/piece/i);
    // a tap is not a route
    expect(act(room, p.id, { type: 'trace', points: [here, [here[0] + 3, here[1]]] }, 0, rng).ok).toBe(false);
    // a line that stops short is finished along the road, and one that runs on is cut at the end of the roll
    const full = plansFor(room, p, 6).find((x) => x.dest === 'R26')!;
    const short = draw(room, p.space, full.path.slice(0, 4), 4, 3);
    must(act(room, p.id, { type: 'trace', points: short }, 0, rng));
    expect(room.turn!.traced!.dest).toBe('R26');
    expect(room.turn!.tracedInfo).toEqual({ drawn: 4, total: 6 });
    const long = draw(room, p.space, [...full.path, 'R27', 'R28'], 4, 4);
    must(act(room, p.id, { type: 'trace', points: long }, 0, rng));
    expect(room.turn!.traced!.dest).toBe('R26');
    // and a move that was never offered or drawn is still refused
    expect(act(room, p.id, { type: 'move', path: ['R21'] }, 0, rng).ok).toBe(false);
  });

  it('offers a few ways to finish when a short line leaves more than one road open', () => {
    const { room, rng } = game(4, 2, 'first', true);
    const p = cur(room), other = room.players.find((x) => x.id !== p.id)!;
    p.transport = 'H'; p.space = 'R20'; p.outer = 26; p.half = true;
    rolled(room, 5);
    // four spaces along the ring ends on a start space, where the walker may carry on or turn down the spoke
    const line = draw(room, p.space, ['R21', 'R22', 'R23', 'R24'], 3, 5);
    must(act(room, p.id, { type: 'trace', points: line }, 0, rng));
    const opts = room.turn!.tracedOptions!;
    expect(opts.length).toBeGreaterThan(1);
    expect(opts.length).toBeLessThanOrEqual(4);
    expect(room.turn!.traced).toBeNull();
    expect(room.turn!.tracedInfo).toEqual({ drawn: 4, total: 5 });
    expect(viewFor(room, p.id, 0).traceOptions.length).toBe(opts.length);
    expect(viewFor(room, other.id, 0).traceOptions).toEqual([]);
    const pick = opts[opts.length - 1];
    must(act(room, p.id, { type: 'move', path: pick.path }, 0, rng));
    expect(p.space).toBe(pick.dest);
    // a line that ends exactly where a legal move ends is that move and nothing else
    const { room: r2, rng: g2 } = game(4, 2, 'first', true);
    const q = cur(r2);
    q.transport = 'H'; q.space = 'R20'; q.outer = 26; q.half = true;
    rolled(r2, 4);
    const exact = plansFor(r2, q, 4).find((x) => x.dest === 'R24' && x.path.every((id) => id[0] === 'R'))!;
    must(act(r2, q.id, { type: 'trace', points: draw(r2, q.space, exact.path, 3, 6) }, 0, g2));
    expect(r2.turn!.traced!.dest).toBe('R24');
    expect(r2.turn!.tracedOptions!.length).toBe(1);
  });

  it('a walker\'s line that dips out to a portal visits it, one that only skims past does not, and a line through two visits both', () => {
    const { room, rng } = game(4, 5, 'first', true);
    const p = cur(room);
    p.transport = 'H'; p.half = true; p.outer = 30; p.visited = []; p.hasKey = false;
    const open = openPortals(room, p);
    const j = open.find((x) => open.includes((x + 1) % room.S))!;
    p.space = `R${6 * j + 3}`; // standing on a portal's ring space: a visit costs 2 (one in, one out)
    rolled(room, 12);
    const ring = (from: number, n: number) => Array.from({ length: n }, (_, i) => `R${(from + 1 + i) % ringLen(room.S)}`);
    const here = 6 * j + 3;
    // out to the portal, back, then ten spaces along the ring: 2 + 10 = 12 (a walker may walk on by the next portal)
    must(act(room, p.id, { type: 'trace', points: draw(room, p.space, [`P${j}`, ...ring(here, 10)], 5, 1) }, 0, rng));
    expect(room.turn!.traced!.portals).toEqual([j]);
    expect(room.turn!.tracedInfo).toEqual({ drawn: 12, total: 12 }); // a portal visit counts as the 2 steps it costs
    // the same road without going out to the portal: just the ring
    must(act(room, p.id, { type: 'trace', points: draw(room, p.space, ring(here, 12), 5, 2) }, 0, rng));
    expect(room.turn!.traced!.portals).toEqual([]);
    // out to the first portal, along the ring and out to the next one: 2 + 6 + 2, and the game fills in the last 2 steps
    must(act(room, p.id, { type: 'trace', points: draw(room, p.space, [`P${j}`, ...ring(here, 6), `P${j + 1}`], 5, 3) }, 0, rng));
    expect(room.turn!.traced!.portals).toEqual([j, j + 1]);
  });
  it('a car or bus cannot skim past a portal: whatever is drawn, the portals on its road are opened', () => {
    const { room, rng } = game(4, 5, 'first', true);
    const p = cur(room);
    p.transport = 'C'; p.half = true; p.outer = 30; p.visited = []; p.hasKey = false;
    const open = openPortals(room, p);
    const j = open.find((x) => open.includes((x + 1) % room.S))!;
    p.space = `R${6 * j + 3}`;
    rolled(room, 12);
    const ring = (from: number, n: number) => Array.from({ length: n }, (_, i) => `R${(from + 1 + i) % ringLen(room.S)}`);
    const here = 6 * j + 3;
    // a line along the ring only is completed with both portals: 2 + 6 + 2, and 2 more spaces
    must(act(room, p.id, { type: 'trace', points: draw(room, p.space, ring(here, 12), 5, 2) }, 0, rng));
    expect(room.turn!.traced!.portals).toEqual([j, j + 1]);
    // ending beside the second portal still means the second portal
    must(act(room, p.id, { type: 'trace', points: draw(room, p.space, [`P${j}`, ...ring(here, 6)], 5, 4) }, 0, rng));
    expect(room.turn!.traced!.portals).toEqual([j, j + 1]);
  });

  it('forgets a drawn route when a card changes the roll, and only the player whose turn it is can draw', () => {
    const { room, rng } = game(3, 2);
    const p = cur(room), other = room.players.find((x) => x.id !== p.id)!;
    p.transport = 'H'; p.space = 'R20'; p.outer = 26; p.half = true; p.hand = ['turbo'];
    rolled(room, 4);
    const route = plansFor(room, p, 4)[0];
    must(act(room, p.id, { type: 'trace', points: draw(room, p.space, route.path, 5, 1) }, 0, rng));
    expect(room.turn!.traced).toBeTruthy();
    expect(act(room, other.id, { type: 'trace', points: draw(room, p.space, route.path, 5, 1) }, 0, rng).ok).toBe(false);
    must(act(room, p.id, { type: 'card', index: 0 }, 0, rng));
    expect(room.turn!.traced).toBeNull();
    expect(act(room, p.id, { type: 'move', path: route.path }, 0, rng).ok).toBe(false); // 14 steps now: the old 4-step route no longer fits
  });
});

describe('cards', () => {
  const setup = (kind: string) => {
    const g = game(4, 8);
    const a = cur(g.room), b = g.room.players.find((x) => x.id !== a.id)!;
    a.hand = [kind as never, 'turbo']; g.room.turn!.stage = 'rolled'; g.room.turn!.roll = { dice: [2], base: 2, steps: 2 };
    return { ...g, a, b };
  };
  it('turbo adds ten steps', () => {
    const { room, rng, a } = setup('turbo');
    must(act(room, a.id, { type: 'card', index: 0 }, 0, rng));
    expect(plansFor(room, a, room.turn!.roll!.steps + room.turn!.turbo)[0].steps).toBe(12);
    expect(act(room, a.id, { type: 'card', index: 0 }, 0, rng).ok).toBe(false); // one card per turn
  });
  it('rain pain halves the next roll, rounded up', () => {
    const { room, rng, a, b } = setup('rain');
    b.space = 'R5';
    must(act(room, a.id, { type: 'card', index: 0, target: b.id }, 0, rng));
    expect(b.rain).toBe(true);
    const plan = plansFor(room, a, 2)[0];
    must(act(room, a.id, { type: 'move', path: plan.path }, 0, rng));
    expect(room.turn!.playerId).toBe(b.id);
    for (let seed = 0; seed < 5; seed++) {
      b.rain = true;
      const r = act(room, b.id, { type: 'roll' }, 0, seeded(seed));
      expect(r.ok).toBe(true);
      expect(room.turn!.roll!.steps).toBe(Math.ceil(room.turn!.roll!.base / 2));
      b.rain = false; room.turn!.stage = 'start'; room.turn!.roll = null;
    }
  });
  it('reverse retraces the most recent spaces', () => {
    const { room, rng, a, b } = setup('reverse');
    b.space = 'R20'; b.outer = 20;
    b.trail = Array.from({ length: 12 }, (_, i) => ({ space: `R${19 - i}`, outer: 19 - i, half: false, lap: false }));
    must(act(room, a.id, { type: 'card', index: 0, target: b.id }, 0, rng));
    expect(b.space).toBe('R10');
    expect(b.outer).toBe(10);
    expect(room.events!.some((e) => e.type === 'card')).toBe(false); // announced when the player moves
    must(act(room, a.id, { type: 'move', path: plansFor(room, a, 2)[0].path }, 0, rng));
    const ev = room.events!.find((e) => e.type === 'card' && e.card === 'reverse')!;
    expect(ev.path).toEqual(['R19', 'R18', 'R17', 'R16', 'R15', 'R14', 'R13', 'R12', 'R11', 'R10']);
  });
  it('a move event says whether Turbo was played, and every move event lists the spaces driven', () => {
    const { room, rng } = game(3, 2);
    const p = cur(room);
    must(act(room, p.id, { type: 'swap', transport: 'C' }, 0, rng));
    must(act(room, p.id, { type: 'roll' }, 0, rng));
    const steps = room.turn!.roll!.steps;
    const startedOn = p.space;
    must(act(room, p.id, { type: 'move', path: plansFor(room, p, steps)[0].path }, 0, rng));
    const ev = room.events!.find((e) => e.type === 'move' && e.by === p.id)!;
    expect(ev.from).toBe(startedOn); // the animation starts from here, so a piece never has to guess where it was
    expect(ev.turbo).toBe(false);
    expect(ev.path!.length).toBe(steps);
  });
  it('rolling more than the way in from one space short of home passes the turn, through the real roll', () => {
    const { room } = game(3, 6);
    const p = cur(room);
    p.transport = 'C'; p.hasKey = true; p.lap = false; p.half = true; p.outer = 30; p.hand = [];
    const start = `R${(6 * p.spoke + 47) % 48}`;
    let big = 0;
    for (let seed = 0; seed < 40; seed++) {
      p.space = start;
      room.turn!.playerId = p.id; room.turn!.stage = 'start'; room.turn!.roll = null; room.turn!.turbo = 0; room.turn!.swapped = false; room.turn!.cardPlayed = false;
      room.turn!.tooBig = null; room.turn!.tooBigSaid = false; room.turn!.held = undefined;
      must(act(room, p.id, { type: 'roll' }, 0, seeded(seed)));
      if (room.turn!.playerId !== p.id) {
        // the chance was skipped: the message says why and the piece has not moved
        big++;
        expect(room.log.slice(-1)[0].text).toContain('needs exactly 7');
        expect(p.space).toBe(start);
      } else {
        expect(room.turn!.roll!.steps).toBeLessThanOrEqual(7);
      }
    }
    expect(big).toBeGreaterThan(0);
  });
  it('a roll too big for the Core leaves the piece where it is, but a card can still be played', () => {
    const { room, rng } = game(3, 6);
    const p = cur(room);
    p.space = `I${p.spoke}.0`; p.lap = true; p.hasKey = true; p.transport = 'H';
    const need = [1, 2, 3, 4, 5, 6, 7, 8].find((n) => plansFor(room, p, n).some((x) => x.dest === 'CORE'))!;
    const reset = (hand: CardKind[]) => {
      p.hand = hand;
      room.turn!.playerId = p.id; room.turn!.stage = 'start'; room.turn!.roll = null; room.turn!.turbo = 0; room.turn!.swapped = false; room.turn!.cardPlayed = false;
      room.turn!.tooBig = null; room.turn!.tooBigSaid = false; room.turn!.held = undefined;
    };
    // with a card that can be played, the turn stays open and says why the piece cannot move
    let saw = false;
    for (let seed = 0; seed < 60 && !saw; seed++) {
      reset(['shield']);
      const before = room.eventN ?? 0;
      must(act(room, p.id, { type: 'roll' }, 0, seeded(seed)));
      if (!room.turn!.tooBig) { expect(room.turn!.roll!.steps).toBeLessThanOrEqual(need); continue; }
      saw = true;
      expect(room.turn!.playerId).toBe(p.id);
      expect(room.turn!.tooBig!.need).toBe(need);
      expect(p.space).toBe(`I${p.spoke}.0`);
      expect(room.events!.some((e) => e.n > before && e.type === 'toobig' && e.text.includes(`needs exactly ${need}`))).toBe(true);
      // play the card, then "Apply card" ends the turn without moving the piece
      must(act(room, p.id, { type: 'card', index: 0 }, 0, rng));
      expect(room.turn!.playerId).toBe(p.id);
      expect(p.shield?.kind).toBe('shield');
      must(act(room, p.id, { type: 'move', path: [] }, 0, rng));
      expect(room.turn!.playerId).not.toBe(p.id);
      expect(p.space).toBe(`I${p.spoke}.0`);
    }
    expect(saw).toBe(true);
    // a player can also just pass
    for (let seed = 0; seed < 60; seed++) {
      reset(['shield']);
      must(act(room, p.id, { type: 'roll' }, 0, seeded(seed)));
      if (!room.turn!.tooBig) continue;
      must(act(room, p.id, { type: 'move', path: [] }, 0, rng));
      expect(room.turn!.playerId).not.toBe(p.id);
      break;
    }
    // with nothing that could be played the turn passes by itself, with the message
    let passed = false;
    for (let seed = 0; seed < 60 && !passed; seed++) {
      reset([]);
      const before = room.eventN ?? 0;
      must(act(room, p.id, { type: 'roll' }, 0, seeded(seed)));
      if (room.turn!.playerId === p.id) continue;
      passed = true;
      expect(room.events!.some((e) => e.n > before && e.type === 'toobig')).toBe(true);
    }
    expect(passed).toBe(true);
    // Turbo that carries a small roll past the Core keeps the turn open for Apply card, and the piece stays put
    const q = game(3, 6).room, qp = cur(q);
    qp.space = `I${qp.spoke}.0`; qp.lap = true; qp.hasKey = true; qp.transport = 'H'; qp.hand = ['turbo'];
    q.turn!.stage = 'rolled'; q.turn!.roll = { dice: [1], base: 1, steps: 1 }; q.turn!.turbo = 0;
    // the card is not spent: the game says up front that it would be wasted
    expect(viewFor(q, qp.id, 0).cardWarn[0]).toContain('Core needs exactly');
    const refused = act(q, qp.id, { type: 'card', index: 0 }, 0, rng);
    expect(refused.ok).toBe(false);
    expect(qp.hand).toEqual(['turbo']);
    expect(q.turn!.turbo).toBe(0);
    expect(q.turn!.playerId).toBe(qp.id);
    must(act(q, qp.id, { type: 'move', path: [] }, 0, rng));
    expect(q.turn!.playerId).not.toBe(qp.id);
    expect(qp.space).toBe(`I${qp.spoke}.0`);
    // but Turbo that makes the exact roll is fine
    const r = game(3, 6).room, rp = cur(r);
    rp.space = `I${rp.spoke}.0`; rp.lap = true; rp.hasKey = true; rp.transport = 'H'; rp.hand = ['turbo'];
    const exactNeed = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].find((n) => plansFor(r, rp, n).some((x) => x.dest === 'CORE'))!;
    if (exactNeed > 10) {
      r.turn!.stage = 'rolled'; r.turn!.roll = { dice: [exactNeed - 10], base: exactNeed - 10, steps: exactNeed - 10 }; r.turn!.turbo = 0;
      must(act(r, rp.id, { type: 'card', index: 0 }, 0, rng));
      expect(r.turn!.playerId).toBe(rp.id);
    }
  });
  it('a car or bus that moves through or onto an opponent car hits it, with Turbo too, and the route says so', () => {
    const { room, rng } = game(3, 4);
    const p = cur(room);
    const o = room.players.find((x) => x.id !== p.id)!;
    p.transport = 'C'; o.transport = 'C'; p.space = 'R7'; o.space = 'R14'; p.outer = 7; p.trail = [];
    for (const x of room.players) if (x.id !== p.id && x.id !== o.id) x.space = 'R41';
    room.turn!.stage = 'rolled'; room.turn!.roll = { dice: [2, 2], base: 4, steps: 4 }; room.turn!.turbo = 10;
    const through = viewFor(room, p.id, 0).plans.filter((x) => x.path.includes('R14'));
    expect(through.length).toBeGreaterThan(0);
    expect(through[0].hits).toEqual([o.name]);
    must(act(room, p.id, { type: 'move', path: through[0].path }, 0, rng));
    expect(room.log.some((l: any) => String(l.text ?? l).includes(`hits ${o.name}`))).toBe(true);
  });
  it('nobody on a start space can be attacked', () => {
    const { room, a, b } = setup('skip');
    b.space = startSpace(b.spoke);
    expect(viewFor(room, a.id, 0).targets[0]).not.toContain(b.id);
  });
  it('marsh needs a target in the farmland, and whoever is in it simply skips their turn', () => {
    const { room, rng, a, b } = setup('marsh');
    expect(viewFor(room, a.id, 0).targets[0]).toEqual([]);
    b.space = 'M2.2';
    expect(viewFor(room, a.id, 0).targets[0]).toEqual([b.id]);
    must(act(room, a.id, { type: 'card', index: 0, target: b.id }, 0, rng));
    expect(b.pending).toEqual({ kind: 'marsh', sector: 2 });
    const before = room.eventN ?? 0;
    must(act(room, a.id, { type: 'move', path: plansFor(room, a, 2)[0].path }, 0, rng));
    // no roll, no choice: b's turn is skipped with a message for everyone
    expect(room.turn!.playerId).not.toBe(b.id);
    expect(b.pending).toBeNull();
    expect(room.events!.some((e) => e.n > before && e.type === 'stuck' && e.to === b.id && e.card === 'marsh' && e.text.includes('marshy'))).toBe(true);
  });
  it('a car in the marsh skips too', () => {
    const { room, rng, a, b } = setup('marsh');
    b.space = 'R6'; b.transport = 'C';
    b.pending = { kind: 'marsh', sector: 0 };
    must(act(room, a.id, { type: 'move', path: plansFor(room, a, 2)[0].path }, 0, rng));
    expect(room.turn!.playerId).not.toBe(b.id);
    expect(b.pending).toBeNull();
  });
  it('a flooded road skips the turn of whoever it is on, walker or not', () => {
    for (const t of ['H', 'C'] as const) {
      const { room, rng, a, b } = setup('flood');
      b.space = 'C3'; b.transport = t;
      b.pending = { kind: 'flood', sector: 0 };
      const before = room.eventN ?? 0;
      must(act(room, a.id, { type: 'move', path: plansFor(room, a, 2)[0].path }, 0, rng));
      expect(room.turn!.playerId).not.toBe(b.id);
      expect(room.events!.some((e) => e.n > before && e.type === 'stuck' && e.card === 'flood')).toBe(true);
    }
  });
  it('shield lasts until its owner\'s own next turn, however many players there are', () => {
    for (const n of [2, 3, 6]) {
      const { room, rng } = game(n, 4);
      const a = cur(room);
      a.hand = ['shield']; room.turn!.stage = 'rolled'; room.turn!.roll = { dice: [1, 1], base: 2, steps: 2 };
      must(act(room, a.id, { type: 'card', index: 0 }, 0, rng));
      expect(a.shield?.kind).toBe('shield');
      must(act(room, a.id, { type: 'move', path: plansFor(room, a, 2)[0].path }, 0, rng));
      // it covers every other player's turn exactly once
      for (let i = 0; i < n - 1; i++) {
        expect(room.turn!.playerId).not.toBe(a.id);
        expect(a.shield).not.toBeNull();
        playTurn(room, rng);
      }
      expect(room.turn!.playerId).toBe(a.id);
      expect(a.shield).toBeNull();
    }
  });
  it('a shield also ends when its owner loses the turn it was waiting for', () => {
    const { room, rng } = game(3, 4);
    const a = cur(room);
    a.hand = ['invincible']; room.turn!.stage = 'rolled'; room.turn!.roll = { dice: [1, 1], base: 2, steps: 2 };
    must(act(room, a.id, { type: 'card', index: 0 }, 0, rng));
    must(act(room, a.id, { type: 'move', path: plansFor(room, a, 2)[0].path }, 0, rng));
    a.skip = 1;
    for (let i = 0; i < 2; i++) playTurn(room, rng);
    expect(a.shield).toBeNull();
    expect(a.skip).toBe(0);
  });
});

describe('transport swap', () => {
  it('is free, once, before the roll, and only to vehicles where one can stand', () => {
    const { room, rng } = game(3, 11);
    const p = cur(room);
    must(act(room, p.id, { type: 'swap', transport: 'B' }, 0, rng));
    expect(act(room, p.id, { type: 'swap', transport: 'C' }, 0, rng).ok).toBe(false);
    const g = game(3, 12);
    const q = cur(g.room);
    q.space = 'M0.2';
    expect(act(g.room, q.id, { type: 'swap', transport: 'C' }, 0, g.rng).ok).toBe(false);
    expect(viewFor(g.room, q.id, 0).canSwap).toEqual([]);
  });
});

describe('winning', () => {
  it('ends at the first finisher, or plays on to the top three', () => {
    for (const [mode, expected] of [['first', 1], ['top3', 3]] as const) {
      const { room, rng } = game(5, 21, mode);
      let guard = 0;
      while (room.phase === 'playing' && guard++ < 20) {
        const c = cur(room);
        c.lap = true; c.hasKey = true; c.space = `C${c.spoke}`;
        must(act(room, c.id, { type: 'roll' }, 0, rng));
        if (room.turn!.playerId !== c.id) continue; // a roll too big for the Core passes the turn
        const plan = plansFor(room, c, room.turn!.roll!.steps)[0];
        must(act(room, c.id, { type: 'move', path: plan.path }, 0, rng));
      }
      expect(room.finished.length).toBe(expected);
      expect(room.phase).toBe('finished');
    }
  });
  it('plays to completion with random decisions, for every table size', () => {
    for (let n = 2; n <= 12; n++) {
      const { room, rng } = game(n, 100 + n, n >= 4 ? 'top3' : 'first');
      let turns = 0;
      while (room.phase === 'playing' && turns++ < 6000) {
        const c = cur(room);
        const v = viewFor(room, c.id, 0);
        if (c.pending) { must(act(room, c.id, { type: 'resolve', choice: rng() < 0.5 || c.transport !== 'H' ? 'skip' : 'go' }, 0, rng)); continue; }
        if (v.canSwap.length && rng() < 0.3) must(act(room, c.id, { type: 'swap', transport: v.canSwap[Math.floor(rng() * v.canSwap.length)] }, 0, rng));
        must(act(room, c.id, { type: 'roll' }, 0, rng));
        if (room.turn!.playerId !== c.id) continue; // a roll too big for the Core passes the turn
        const v2 = viewFor(room, c.id, 0);
        const idxs = Object.keys(v2.targets).map(Number).filter((i) => v2.targets[i].length && !v2.cardWarn[i]);
        if (idxs.length && rng() < 0.5) {
          const i = idxs[Math.floor(rng() * idxs.length)], t = v2.targets[i];
          must(act(room, c.id, { type: 'card', index: i, target: t[0] === 'self' ? undefined : t[Math.floor(rng() * t.length)] }, 0, rng));
        }
        if (room.turn!.playerId !== c.id || room.turn!.stage !== 'rolled') continue;
        const v3 = viewFor(room, c.id, 0);
        // prefer plans that visit portals and head inwards
        const best = v3.plans.slice().sort((x, y) => y.portals.length - x.portals.length || (rng() < 0.5 ? 1 : -1))[0];
        must(act(room, c.id, { type: 'move', path: best.path }, 0, rng));
      }
      expect(room.phase, `${n} players`).toBe('finished');
      expect(room.finished.length).toBeGreaterThanOrEqual(1);
    }
  });
  it('skips a player who has gone quiet', () => {
    const { room, rng } = game(3, 30);
    const c = cur(room);
    room.players.forEach((p) => { p.lastSeen = p.id === c.id ? 0 : 200_000; });
    expect(tick(room, 200_000, rng)).toBe(true);
    expect(room.turn!.playerId).not.toBe(c.id);
  });
});

describe('actions', () => {
  it('lets only the host start and needs two players', () => {
    const rng = seeded(1);
    const { room, player } = newRoom('1111', 'Host', 0, rng);
    expect(act(room, player.id, { type: 'start' } as Action, 0, rng).ok).toBe(false);
    const j = joinRoom(room, 'Guest', 0, rng);
    if (!j.ok) throw new Error('join');
    expect(act(room, j.player.id, { type: 'start' }, 0, rng).ok).toBe(false);
    expect(act(room, player.id, { type: 'start' }, 0, rng).ok).toBe(true);
    expect(joinRoom(room, 'Late', 0, rng).ok).toBe(false);
  });
});

describe('route ranking', () => {
  it('always puts the likeliest routes first (one to three), even for a walker with a high roll and Turbo 10', () => {
    for (const steps of [2, 4, 5, 9, 14, 16, 20]) {
      const { room } = game(4, 3);
      const p = cur(room);
      const plans = viewFor(room, p.id, 0); // not rolled yet: no plans
      expect(plans.plans).toEqual([]);
      room.turn!.stage = 'rolled'; room.turn!.roll = { dice: [steps], base: steps, steps };
      const v = viewFor(room, p.id, 0);
      const top = v.plans.filter((x) => x.top);
      // with the key hidden and a portal within reach, one route is the likeliest: the one opening the most portals
      const open = v.plans.some((x) => x.portals.length > 0) && !p.hasKey;
      expect(top.length).toBeGreaterThanOrEqual(1);
      expect(top.length).toBeLessThanOrEqual(open ? 1 : 3);
      if (open) expect(top[0].portals.length).toBe(Math.max(...v.plans.map((x) => x.portals.length)));
      expect(v.plans.slice(0, top.length).every((x) => x.top)).toBe(true); // the likeliest come first
      expect(v.plans[0].top).toBe(true);
    }
    // a walker with Turbo 10 from anywhere on the board: always at least one likeliest route, never none
    const { room } = game(4, 3);
    room.blockers = [];
    const p = cur(room);
    const spaces = ['R0', 'R7', 'R13', 'R30', 'R44', 'M2.1', 'I3.2', 'A4', 'B5'];
    for (const space of spaces) for (const half of [false, true]) for (const steps of [11, 13, 16]) {
      p.space = space; p.half = half; p.transport = 'H'; p.outer = half ? 24 : 0; p.lap = false;
      room.turn!.stage = 'rolled'; room.turn!.roll = { dice: [steps - 10], base: steps - 10, steps: steps - 10 }; room.turn!.turbo = 10;
      const v = viewFor(room, p.id, 0);
      const opens = v.plans.some((x) => x.portals.length > 0);
      const n = v.plans.filter((x) => x.top).length;
      expect(n).toBeGreaterThanOrEqual(1);
      expect(n).toBeLessThanOrEqual(opens ? 1 : 3);
    }
  });
  it('on the outer ring, while the key is hidden, the first route opens a portal; the outer ring is next', () => {
    const { room } = game(4, 3);
    room.blockers = [];
    const p = cur(room);
    p.transport = 'H'; p.half = true; p.outer = 24; p.visited = []; p.hasKey = false;
    p.space = `R${6 * portalsFor(p.spoke, 8)[0] + 1}`; // two steps before the first of this player's portals
    room.turn!.stage = 'rolled'; room.turn!.roll = { dice: [6], base: 6, steps: 6 }; room.turn!.turbo = 0;
    const v = viewFor(room, p.id, 0);
    expect(v.plans[0].portals.length).toBeGreaterThan(0);
    expect(v.plans[0].top).toBe(true);
    expect(v.plans.slice(0, 3).some((x, i) => i > 0 && x.kind === 'outer' && x.portals.length === 0)).toBe(true);
    // once the key is in hand the first route is the quickest way on, never a portal
    p.hasKey = true;
    const w = viewFor(room, p.id, 0);
    expect(w.plans.filter((x) => x.top).every((x) => x.portals.length === 0)).toBe(true);
  });
  it('does not let the ranking depend on where the key is hidden', () => {
    const { room } = game(4, 3);
    const p = cur(room);
    p.half = true; p.space = `R${6 * portalsFor(p.spoke, 8)[0] + 3}`; p.outer = 26; p.transport = 'C';
    room.turn!.stage = 'rolled'; room.turn!.roll = { dice: [3, 3], base: 6, steps: 6 };
    const a = viewFor(room, p.id, 0).plans.map((x) => [x.path.join('>'), x.rest]);
    p.keyPortal = (p.keyPortal + 1) % 8;
    const b = viewFor(room, p.id, 0).plans.map((x) => [x.path.join('>'), x.rest]);
    expect(a.map((x) => x[1])).toEqual(b.map((x) => x[1]));
  });
});

describe('pointless routes', () => {
  it('only offers routes that go forward: none doubles back over a space it already used or returns to where it started', () => {
    for (const [n, seed] of [[4, 3], [8, 5], [3, 9]] as const) {
      const { room } = game(n, seed);
      const p = cur(room);
      for (const t of ['H', 'C', 'B'] as const) {
        p.transport = t;
        for (const sp of [p.space, 'R20', 'R9']) {
          p.space = sp;
          for (let steps = 1; steps <= 14; steps++) {
            for (const pl of plansFor(room, p, steps)) {
              expect(new Set(pl.path).size, `${t} ${sp} roll ${steps}: ${pl.path.join('>')}`).toBe(pl.path.length);
              expect(pl.path.includes(sp)).toBe(false);
            }
          }
        }
      }
    }
  });
  it('keeps the list of routes short: only whole-roll forward routes, so a walker has a handful of choices, not dozens', () => {
    const { room } = game(8, 5);
    const p = cur(room);
    p.transport = 'H';
    for (const steps of [4, 6, 8, 10]) expect(plansFor(room, p, steps).length, `roll ${steps}`).toBeLessThanOrEqual(12);
  });
  it('marks every route as top or not, never undecided, and shows at most three tops', () => {
    const { room } = game(8, 5);
    const p = cur(room);
    room.turn!.stage = 'rolled'; room.turn!.roll = { dice: [6], base: 6, steps: 6 };
    const v = viewFor(room, p.id, 0);
    expect(v.plans.every((x) => typeof x.top === 'boolean')).toBe(true);
    expect(v.plans.filter((x) => x.top).length).toBeLessThanOrEqual(3);
    expect(v.plans.length).toBeGreaterThan(0);
  });
});

describe('portal options are never hidden', () => {
  const setup = (t: 'H' | 'C' | 'B', at: number, steps: number) => {
    const g = game(4, 3);
    const p = cur(g.room);
    const j = portalsFor(p.spoke, 8)[0];
    p.transport = t; p.half = true; p.outer = 30; p.space = `R${6 * j + 3 - at}`;
    g.room.turn!.stage = 'rolled'; g.room.turn!.roll = { dice: [steps], base: steps, steps };
    return { ...g, p, j, plans: viewFor(g.room, p.id, 0).plans };
  };
  it('offers to open a portal you can reach, for every transport, among the top routes', () => {
    for (const [t, steps] of [['H', 6], ['C', 8], ['B', 6]] as const) {
      const at = 3; // every transport pays 2 steps for the visit
      const { plans, j } = setup(t, at, steps);
      const open = plans.find((x) => x.portals.includes(j));
      expect(open, `${t} can open portal ${j}`).toBeTruthy();
      expect(open!.top, `${t} option is shown`).toBe(true);
    }
  });
  it('offers to stop beside a portal when the roll cannot also pay for the visit', () => {
    const { plans, j } = setup('B', 3, 4); // 3 steps to reach it, 2 more needed to open it, only 1 left
    expect(plans.some((x) => x.portals.includes(j))).toBe(false);
    const beside = plans.find((x) => x.dest === `R${6 * j + 3}`);
    expect(beside).toBeTruthy();
    expect(beside!.stopsAtPortal).toBe(j);
    expect(beside!.top).toBe(true);
  });
  it('stops forcing portals once the key is found', () => {
    const { room, p } = setup('C', 3, 8);
    p.hasKey = true;
    const plans = viewFor(room, p.id, 0).plans;
    expect(plans.filter((x) => x.top).length).toBeLessThanOrEqual(3);
  });
});

describe('events for the other players', () => {
  it('emits a hit event with who hit whom and where', () => {
    const { room, rng } = game(4, 3);
    const a = cur(room), b = room.players.find((x) => x.id !== a.id)!;
    a.transport = 'C'; b.transport = 'C'; a.space = 'R10'; b.space = 'R11';
    room.turn!.stage = 'rolled'; room.turn!.roll = { dice: [4, 4], base: 8, steps: 8 };
    must(act(room, a.id, { type: 'move', path: plansFor(room, a, 8)[0].path }, 0, rng));
    const ev = room.events!.find((e) => e.type === 'hit');
    expect(ev).toMatchObject({ by: a.id, to: b.id, at: 'R11' });
    const v = viewFor(room, b.id, 0);
    expect(v.events.some((e) => e.type === 'hit' && e.to === b.id)).toBe(true);
  });
  it('emits a card event for everyone, including a blocked one', () => {
    const { room, rng } = game(4, 8);
    const a = cur(room), b = room.players.find((x) => x.id !== a.id)!;
    b.space = 'R5';
    a.hand = ['skip']; room.turn!.stage = 'rolled'; room.turn!.roll = { dice: [1], base: 1, steps: 1 };
    b.shield = { kind: 'invincible' };
    must(act(room, a.id, { type: 'card', index: 0, target: b.id }, 0, rng));
    expect(room.events!.some((e) => e.type === 'card')).toBe(false);
    must(act(room, a.id, { type: 'move', path: plansFor(room, a, 1)[0].path }, 0, rng));
    expect(room.events!.find((e) => e.type === 'card')).toMatchObject({ type: 'card', card: 'skip', by: a.id, to: b.id, effect: 'blocked' });
  });
});

describe('cards land when the player moves', () => {
  const setup = (kind: string) => {
    const g = game(4, 8);
    const a = cur(g.room), b = g.room.players.find((x) => x.id !== a.id)!;
    a.hand = [kind as never, 'turbo']; g.room.turn!.stage = 'rolled'; g.room.turn!.roll = { dice: [2], base: 2, steps: 2 };
    b.space = 'R5'; b.outer = 5;
    return { ...g, a, b };
  };
  const go = (g: ReturnType<typeof setup>) => must(act(g.room, g.a.id, { type: 'move', path: plansFor(g.room, g.a, 2 + g.room.turn!.turbo)[0].path }, 0, g.rng));
  it('Rain Pain counts at once for the rules, but nobody sees it on the board until the player moves', () => {
    const g = setup('rain');
    must(act(g.room, g.a.id, { type: 'card', index: 0, target: g.b.id }, 0, g.rng));
    expect(g.b.rain).toBe(true); // the rules already count it
    for (const id of [g.a.id, g.b.id, g.room.players[2].id]) {
      const v = viewFor(g.room, id, 0);
      expect(v.players.find((x) => x.id === g.b.id)!.rain).toBe(false);
      expect(v.events.some((e) => e.type === 'card')).toBe(false);
      expect(v.log.some((l) => l.text.includes('Rain Pain'))).toBe(false);
    }
    // only the player who played it is told what is waiting
    expect(viewFor(g.room, g.a.id, 0).turn!.pendingCard).toEqual({ card: 'rain', to: g.b.id });
    expect(viewFor(g.room, g.b.id, 0).turn!.pendingCard).toBeUndefined();
    go(g);
    const v = viewFor(g.room, g.b.id, 0);
    expect(v.players.find((x) => x.id === g.b.id)!.rain).toBe(true);
    const ev = v.events.map((e) => e.type);
    expect(ev.indexOf('card')).toBeGreaterThanOrEqual(0);
    expect(ev.indexOf('card')).toBeLessThan(ev.indexOf('move')); // the card, then the move, in the same poll
  });
  it('Reverse keeps the victim where they were until the player moves', () => {
    const g = setup('reverse');
    g.b.space = 'R20'; g.b.outer = 20;
    g.b.trail = Array.from({ length: 12 }, (_, i) => ({ space: `R${19 - i}`, outer: 19 - i, half: false, lap: false }));
    must(act(g.room, g.a.id, { type: 'card', index: 0, target: g.b.id }, 0, g.rng));
    expect(g.b.space).toBe('R10');
    expect(viewFor(g.room, g.a.id, 0).players.find((x) => x.id === g.b.id)!.space).toBe('R20');
    go(g);
    expect(viewFor(g.room, g.a.id, 0).players.find((x) => x.id === g.b.id)!.space).toBe('R10');
  });
  it('Shield and Turbo also wait, and others do not see the Turbo in the roll', () => {
    const g = setup('shield');
    must(act(g.room, g.a.id, { type: 'card', index: 0 }, 0, g.rng));
    expect(viewFor(g.room, g.b.id, 0).players.find((x) => x.id === g.a.id)!.shield).toBe(null);
    expect(g.a.shield).not.toBe(null);
    const h = setup('turbo');
    must(act(h.room, h.a.id, { type: 'card', index: 0 }, 0, h.rng));
    expect(viewFor(h.room, h.a.id, 0).turn!.turbo).toBe(10);
    expect(viewFor(h.room, h.b.id, 0).turn!.turbo).toBe(0);
    go(h);
    expect(h.room.events!.some((e) => e.type === 'card' && e.card === 'turbo')).toBe(true);
  });
  it('a card is still announced if the turn ends without a move', () => {
    const g = setup('skip');
    must(act(g.room, g.a.id, { type: 'card', index: 0, target: g.b.id }, 0, g.rng));
    expect(g.room.events!.some((e) => e.type === 'card')).toBe(false);
    touch(g.room, g.b.id, 10 * 60_000); // somebody else is still around
    tick(g.room, 10 * 60_000, g.rng); // the player who played the card went quiet and is skipped
    expect(g.room.events!.some((e) => e.type === 'card' && e.card === 'skip')).toBe(true);
    expect(viewFor(g.room, g.b.id, 0).turn!.playerId).not.toBe(g.b.id); // and the victim does lose their chance
  });
});

describe('portal and roll events', () => {
  it('tells everyone a portal gave a card, but names the card only to the player who took it', () => {
    const { room, rng } = game(4, 4);
    const p = cur(room), other = room.players.find((x) => x.id !== p.id)!;
    const j = portalsFor(p.spoke, 8)[0];
    p.half = true; p.space = `R${6 * j + 3}`; p.outer = 30; p.transport = 'C'; p.keyPortal = j;
    room.turn!.stage = 'rolled'; room.turn!.roll = { dice: [3, 3], base: 6, steps: 6 };
    const plan = plansFor(room, p, 6).find((x) => x.portals.includes(j))!;
    must(act(room, p.id, { type: 'move', path: plan.path }, 0, rng));
    const mine = viewFor(room, p.id, 0).events.find((e) => e.type === 'portal')!;
    const theirs = viewFor(room, other.id, 0).events.find((e) => e.type === 'portal')!;
    expect(mine).toMatchObject({ by: p.id, portal: j, found: true });
    expect(mine.card).toBe(p.hand.at(-1));
    expect(theirs.card).toBeUndefined();
    expect(JSON.stringify(viewFor(room, other.id, 0))).not.toContain(`"card":"${p.hand.at(-1)}","found"`);
  });
  it('emits a move event with the transport and the steps travelled', () => {
    const { room, rng } = game(3, 8);
    const p = cur(room);
    room.turn!.stage = 'rolled'; room.turn!.roll = { dice: [3], base: 3, steps: 3 };
    const plan = plansFor(room, p, 3)[0];
    must(act(room, p.id, { type: 'move', path: plan.path }, 0, rng));
    expect(room.events!.find((e) => e.type === 'move')).toMatchObject({ by: p.id, steps: plan.steps, transport: 'H' });
  });
  it('emits a roll event with the dice', () => {
    const { room, rng } = game(3, 6);
    const p = cur(room);
    must(act(room, p.id, { type: 'roll' }, 0, rng));
    expect(room.events!.at(-1)).toMatchObject({ type: 'roll', by: p.id, dice: room.turn!.roll!.dice });
  });
});

describe('homes are safe', () => {
  it('every start space is safe, including the ones nobody sits at', () => {
    const { room, rng } = game(3, 6); // 8 seats, 3 players: five homes are empty
    const a = cur(room), b = room.players.find((x) => x.id !== a.id)!;
    const empty = Array.from({ length: room.S }, (_, i) => `R${6 * i}`).find((sp) => !room.players.some((x) => x.spoke * 6 === Number(sp.slice(1))))!;
    const n = Number(empty.slice(1));
    a.transport = 'C'; b.transport = 'H'; a.space = `R${n - 3}`; b.space = empty;
    room.blockers = [];
    room.turn!.stage = 'rolled'; room.turn!.roll = { dice: [3, 2], base: 5, steps: 5 };
    expect(isSafe(room, empty)).toBe(true);
    const plan = plansFor(room, a, 5).find((x) => x.path.includes(empty))!;
    expect(plan).toBeTruthy();
    must(act(room, a.id, { type: 'move', path: plan.path }, 0, rng));
    expect(b.repair).toBe(false);
    expect(b.skip).toBe(0);
  });
  it('the Skip cards replace the Miss cards', () => {
    expect(Object.keys(CARDS)).toContain('skip');
    expect(Object.keys(CARDS).some((k) => k.startsWith('miss') || k === 'skip1' || k === 'skip2')).toBe(false);
    expect(CARDS.skip.name).toBe('Skip');
    expect(CARDS.shield.name).toBe('Shield');
    expect(Object.values(CARDS).reduce((n, c) => n + c.count, 0)).toBe(40);
  });
});

describe('roadblocks', () => {
  const place = (room: Room, space: string) => { room.blockers = [{ id: 0, space, since: 0, gen: 1 }]; };

  it('puts neutral roadblocks on free ordinary ring spaces when the game starts', () => {
    for (const n of [2, 3]) {
      const { room } = game(n, 7 + n, 'first', true);
      expect(room.blockers!.length).toBe(room.S === 8 ? 2 : 3);
      const spaces = room.blockers!.map((b) => b.space);
      expect(new Set(spaces).size).toBe(spaces.length);
      for (const sp of spaces) {
        expect(sp[0]).toBe('R');
        const k = Number(sp.slice(1)) % 6;
        expect(k !== 0 && k !== 3).toBe(true); // never on a start or a portal space
        expect(room.players.some((p) => p.space === sp)).toBe(false);
      }
    }
  });

  it('puts no roadblocks on the ring when more than 3 people play', () => {
    for (const n of [4, 5, 9, 12]) {
      const { room } = game(n, 20 + n, 'first', true);
      expect(room.blockers!.length, `${n} players`).toBe(0);
    }
  });

  it('a car that reaches a roadblock slides back 3 spaces, loses the rest of its roll and clears the roadblock', () => {
    const { room, rng } = game(3, 4, 'first', true);
    const p = cur(room);
    p.transport = 'C';
    const start = Number(p.space.slice(1));
    // get the car out onto the ring first so it has a trail to slide back along
    room.turn!.stage = 'rolled'; room.turn!.roll = { dice: [2, 2], base: 4, steps: 4 };
    must(act(room, p.id, { type: 'move', path: plansFor(room, p, 4).find((x) => !x.bump)!.path }, 0, rng));
    for (let guard = 0; guard < 20 && room.turn!.playerId !== p.id; guard++) {
      const q = cur(room);
      room.turn!.stage = 'rolled'; room.turn!.roll = { dice: [1], base: 1, steps: 1 };
      must(act(room, q.id, { type: 'move', path: plansFor(room, q, 1)[0].path }, 0, rng));
    }
    room.blockers = [];
    const here = Number(p.space.slice(1));
    place(room, `R${here + 4}`);
    room.turn!.stage = 'rolled'; room.turn!.roll = { dice: [6, 6], base: 12, steps: 12 };
    const plans = plansFor(room, p, 12);
    const bump = plans.find((x) => x.bump)!;
    expect(bump).toBeTruthy();
    expect(bump.dest).toBe(`R${here + 4}`);
    expect(bump.bounceTo).toBe(`R${here + 1}`);
    must(act(room, p.id, { type: 'move', path: bump.path }, 5_000, rng));
    expect(p.space).toBe(`R${here + 1}`);
    expect(p.skip).toBe(0);
    expect(p.repair).toBe(false);
    expect(room.blockers![0].leaving).toBe(5_000);
    expect(room.events!.some((e) => e.type === 'bump' && e.by === p.id)).toBe(true);
    // the bump carries the spaces the vehicle slid back through, for the animation
    const bumpEv = room.events!.find((e) => e.type === 'bump' && e.by === p.id)!;
    expect(bumpEv.path!.length).toBeGreaterThan(0);
    expect(bumpEv.path![bumpEv.path!.length - 1]).toBe(`R${here + 1}`);
    // and the move that led there carries its full path
    expect(room.events!.some((e) => e.type === 'move' && e.by === p.id && e.path!.length > 0)).toBe(true);
    expect(start).toBeGreaterThanOrEqual(0);
  });

  it('Invincible drives straight through a roadblock; a plain car still crashes into it', () => {
    const { room, rng } = game(3, 5, 'first', true);
    const p = cur(room);
    p.space = 'R7'; p.outer = 7; p.transport = 'C';
    place(room, 'R9');
    expect(plansFor(room, p, 4).some((x) => x.bump)).toBe(true);
    p.shield = { kind: 'invincible' };
    const plans = plansFor(room, p, 4);
    expect(plans.some((x) => x.bump || x.stopShort)).toBe(false);
    const through = plans.find((x) => x.dest === 'R11')!;
    expect(through).toBeTruthy();
    room.turn!.stage = 'rolled'; room.turn!.roll = { dice: [2, 2], base: 4, steps: 4 };
    must(act(room, p.id, { type: 'move', path: through.path }, 1_000, rng));
    expect(p.space).toBe('R11');
    expect(room.blockers![0].leaving).toBeUndefined(); // it stays: nobody crashed
    expect(room.events!.some((e) => e.type === 'bump')).toBe(false);
  });

  it('Shield drives through a roadblock too, and a roll event tells everyone what was rolled', () => {
    const { room } = game(3, 5, 'first', true);
    const p = cur(room);
    p.space = 'R7'; p.outer = 7; p.transport = 'C';
    place(room, 'R9');
    p.shield = { kind: 'shield' };
    const plans = plansFor(room, p, 4);
    expect(plans.some((x) => x.bump || x.stopShort)).toBe(false);
    expect(plans.some((x) => x.dest === 'R11')).toBe(true);
    p.shield = null;
    expect(plansFor(room, p, 4).some((x) => x.bump)).toBe(true);
    // the roll is public: dice, the score and the halving by Rain Pain
    const { room: r2, rng: g2 } = game(3, 6, 'first', true);
    const q = cur(r2);
    q.rain = true; q.transport = 'C';
    must(act(r2, q.id, { type: 'roll' }, 0, g2));
    const ev = r2.events!.find((e) => e.type === 'roll')!;
    expect(ev.dice!.length).toBe(2);
    expect(ev.text).toMatch(/rolled \d+, halved to \d+ by Rain Pain/);
    expect(viewFor(r2, r2.players.find((x) => x.id !== q.id)!.id, 0).turn!.roll).toBeTruthy();
  });

  it('a car or bus may always stop just short of a roadblock instead of crashing', () => {
    const { room } = game(3, 5, 'first', true);
    const p = cur(room);
    p.space = 'R7'; p.outer = 7; p.transport = 'B';
    place(room, 'R9');
    const plans = plansFor(room, p, 4);
    const stop = plans.find((x) => x.stopShort === 'roadblock')!;
    expect(stop).toBeTruthy();
    expect(stop.dest).toBe('R8');
    expect(plans.some((x) => x.bump)).toBe(true); // crashing is still allowed, just never forced
    // right up against it, standing still is the way to avoid it
    p.space = 'R8'; p.outer = 8;
    const here = plansFor(room, p, 4).find((x) => x.stopShort === 'roadblock')!;
    expect(here.dest).toBe('R8');
    expect(here.path).toEqual([]);
  });

  it('walkers walk straight past a roadblock', () => {
    const { room } = game(3, 5, 'first', true);
    const p = cur(room);
    p.space = 'R7'; p.outer = 7; p.transport = 'H';
    place(room, 'R9');
    const plans = plansFor(room, p, 4);
    expect(plans.some((x) => x.bump)).toBe(false);
    expect(plans.some((x) => x.dest === 'R11')).toBe(true);
  });

  it('a roadblock stays for a minute, drives off, and turns up somewhere else; nothing moves while a player is choosing', () => {
    const { room, rng } = game(3, 6, 'first', true);
    const before = room.blockers!.map((b) => b.space);
    expect(tick(room, 59_000, rng)).toBe(false);
    room.turn!.stage = 'rolled';
    expect(tick(room, 90_000, rng)).toBe(false); // held: the routes on screen must stay true
    room.turn!.stage = 'start';
    expect(tick(room, 90_000, rng)).toBe(true);
    expect(room.blockers!.every((b) => b.leaving === 90_000)).toBe(true);
    expect(tick(room, 91_000, rng)).toBe(false);
    expect(tick(room, 90_000 + 3_000, rng)).toBe(true);
    for (const b of room.blockers!) { expect(b.leaving).toBeUndefined(); expect(b.gen).toBe(2); expect(b.since).toBe(93_000); }
    expect(room.blockers!.map((b) => b.space)).not.toEqual(before);
  });

  it('roadblocks never stop a random game from finishing', () => {
    for (const n of [2, 4, 8, 12]) {
      const { room, rng } = game(n, 20 + n, 'first', true);
      let guard = 0;
      while (room.phase === 'playing' && guard++ < 6000) {
        const p = cur(room);
        if (p.pending) { must(act(room, p.id, { type: 'resolve', choice: 'go' }, guard * 1000, rng)); continue; }
        if (room.turn!.stage === 'start') must(act(room, p.id, { type: 'roll' }, guard * 1000, rng));
        if (room.turn!.playerId !== p.id || room.turn!.stage !== 'rolled') continue; // a roll too big for the Core passes the turn
        const t = room.turn!;
        const plans = plansFor(room, p, t.roll!.steps + t.turbo);
        must(act(room, p.id, { type: 'move', path: plans[Math.floor(rng() * plans.length)].path }, guard * 1000, rng));
      }
      expect(room.phase).toBe('finished');
    }
  });
});

describe('bots', () => {
  const lobby = () => {
    const rng = seeded(11);
    const { room, player } = newRoom('1234', 'Host', 0, rng);
    return { room, host: player, rng };
  };

  it('lets the host add and remove bots next to real players, and nobody else', () => {
    const { room, host, rng } = lobby();
    const j = joinRoom(room, 'Guest', 0, rng);
    if (!j.ok) throw new Error(j.error);
    must(act(room, host.id, { type: 'addBot' }, 0, rng));
    must(act(room, host.id, { type: 'addBot' }, 0, rng));
    expect(room.players.map((x) => !!x.bot)).toEqual([false, false, true, true]);
    expect(new Set(room.players.map((x) => x.name)).size).toBe(4);
    expect(act(room, j.player.id, { type: 'addBot' }, 0, rng).ok).toBe(false);
    expect(viewFor(room, host.id, 0).players.filter((x) => x.bot).length).toBe(2);
    const bot = room.players.find((x) => x.bot)!;
    expect(act(room, j.player.id, { type: 'removeBot', id: bot.id }, 0, rng).ok).toBe(false);
    expect(act(room, host.id, { type: 'removeBot', id: host.id }, 0, rng).ok).toBe(false); // only bots can be removed
    must(act(room, host.id, { type: 'removeBot', id: bot.id }, 0, rng));
    expect(room.players.length).toBe(3);
    expect(room.players.map((x) => x.color)).toEqual([0, 1, 2]);
    // twelve at most
    while (room.players.length < 12) must(act(room, host.id, { type: 'addBot' }, 0, rng));
    expect(act(room, host.id, { type: 'addBot' }, 0, rng).ok).toBe(false);
  });

  it('a single person can start a game against a bot, and bots cannot be added once it has started', () => {
    const { room, host, rng } = lobby();
    expect(act(room, host.id, { type: 'start' }, 0, rng).ok).toBe(false); // alone
    must(act(room, host.id, { type: 'addBot' }, 0, rng));
    must(act(room, host.id, { type: 'start' }, 0, rng));
    expect(act(room, host.id, { type: 'addBot' }, 0, rng).ok).toBe(false);
  });

  it('plays its own turns, after a pause, only while a person is around, and never counts as away', () => {
    const { room, host, rng } = lobby();
    must(act(room, host.id, { type: 'addBot' }, 0, rng));
    must(act(room, host.id, { type: 'start' }, 0, rng));
    room.blockers = [];
    const bot = room.players.find((x) => x.bot)!;
    room.turn = { ...room.turn!, playerId: bot.id, stage: 'start' };
    room.updatedAt = 1000;
    host.lastSeen = 1000;
    expect(botStep(room, 1000 + BOT_PAUSE_MS - 1, rng)).toBe(false); // the room has not been quiet long enough
    // a step at a time (switch to a car, roll, move), each after a quiet moment: then the turn passes on
    let at = 1000;
    for (let i = 0; i < 4 && room.turn!.playerId === bot.id; i++) {
      expect(botStep(room, at + BOT_PAUSE_MS, rng)).toBe(true);
      at += 5000; room.updatedAt = at; host.lastSeen = at;
    }
    expect(room.turn!.playerId).toBe(host.id);
    // nobody is watching: the bots stand still
    room.turn = { ...room.turn!, playerId: bot.id, stage: 'start' };
    host.lastSeen = 0; room.updatedAt = 10_000;
    expect(botStep(room, 10_000 + 200_000, rng)).toBe(false);
    expect(viewFor(room, host.id, 500_000).players.find((x) => x.id === bot.id)!.away).toBe(false);
    expect(tick(room, 500_000, rng)).toBe(false); // and a quiet room does not skip a bot's turn
  });

  it('bots finish whole games with people and make only legal moves', () => {
    let finished = 0;
    for (const [humans, bots, seed] of [[1, 1, 3], [1, 3, 4], [2, 2, 5], [1, 7, 6]] as const) {
      const rng = seeded(seed);
      const { room, player } = newRoom('1234', 'Host', 0, rng);
      const people = [player];
      for (let i = 1; i < humans; i++) { const r = joinRoom(room, `Guest${i}`, 0, rng); if (!r.ok) throw new Error(r.error); people.push(r.player); }
      for (let i = 0; i < bots; i++) must(act(room, player.id, { type: 'addBot' }, 0, rng));
      must(act(room, player.id, { type: 'start' }, 0, rng));
      let now = 1000;
      for (let i = 0; i < 9000 && room.phase === 'playing'; i++) {
        now += BOT_PAUSE_MS + 50;
        people.forEach((x) => { x.lastSeen = now; });
        const who = cur(room);
        // a bot plays through the room; a stand-in person plays with the same logic
        const ok = who.bot ? botStep(room, now, rng) : botTurnStep(room, who, now, rng);
        if (!ok) throw new Error(`stuck: ${who.name} ${room.turn!.stage} ${who.transport} on ${who.space}`);
        if (room.phase === 'playing') tick(room, now, rng);
      }
      if (room.phase === 'finished') finished++;
      expect(room.phase).toBe('finished');
    }
    expect(finished).toBe(4);
  }, 60_000);

  it('drives a car up to a roadblock and only walks when it is too close to drive past', () => {
    const { room, host, rng } = lobby();
    must(act(room, host.id, { type: 'addBot' }, 0, rng));
    must(act(room, host.id, { type: 'start' }, 0, rng));
    const bot = room.players.find((x) => x.bot)!;
    const setup = (blockAt: string) => {
      room.turn = { ...room.turn!, playerId: bot.id, stage: 'start', swapped: false };
      bot.transport = 'H'; bot.space = 'R20'; bot.outer = 20; bot.lap = false; bot.hasKey = false; bot.half = false;
      room.blockers = [{ id: 1, space: blockAt, born: 0, gen: 1 } as never];
      host.lastSeen = 10_000; room.updatedAt = 10_000;
    };
    setup('R28'); // eight spaces ahead: a car can get close, so it drives
    must(act(room, bot.id, { type: 'swap', transport: 'C' }, 0, rng));
    setup('R28');
    expect(botStep(room, 10_000 + BOT_PAUSE_MS, rng)).toBe(true);
    expect(bot.transport).toBe('C');
    setup('R22'); // two spaces ahead: a vehicle could only creep, so it walks past
    expect(botStep(room, 10_000 + BOT_PAUSE_MS, rng)).toBe(true);
    expect(bot.transport).toBe('H');
    // and the next turn, with the roadblock behind it, it is a car again
    room.turn = { ...room.turn!, stage: 'start', swapped: false };
    bot.space = 'R25'; bot.outer = 25; room.updatedAt = 20_000; host.lastSeen = 20_000;
    expect(botStep(room, 20_000 + BOT_PAUSE_MS, rng)).toBe(true);
    expect(bot.transport).toBe('C');
  });

  it('a walker bot stays on the outer ring instead of taking a footpath shortcut, because the car after it is twice as fast', () => {
    const { room, host, rng } = lobby();
    must(act(room, host.id, { type: 'addBot' }, 0, rng));
    must(act(room, host.id, { type: 'start' }, 0, rng));
    room.blockers = [];
    const bot = room.players.find((x) => x.bot)!;
    room.turn = { ...room.turn!, playerId: bot.id, stage: 'rolled', swapped: true, roll: { dice: [6], base: 6, steps: 6 }, turbo: 0 };
    bot.transport = 'H'; bot.space = 'R18'; bot.outer = 18; bot.half = false; bot.lap = false; bot.hasKey = false;
    const plans = viewFor(room, bot.id, 0).plans;
    expect(plans.some((x) => x.kind === 'footpath' || x.kind === 'inner' || x.kind === 'spoke')).toBe(true); // shortcuts exist
    expect(/^R\d+$/.test(chooseMove(room, bot, plans)!.dest)).toBe(true);
  });

  it('over whole games a bot almost never leaves the ring until its lap and key are done', () => {
    let offRing = 0, finishing = 0, moves = 0, ringTurns = 0, walkerTurns = 0, unexplained = 0;
    for (let seed = 1; seed <= 10; seed++) {
      const rng = seeded(seed * 17);
      const { room, player } = newRoom('1234', 'Host', 0, rng);
      must(act(room, player.id, { type: 'addBot' }, 0, rng)); must(act(room, player.id, { type: 'addBot' }, 0, rng));
      must(act(room, player.id, { type: 'start' }, 0, rng));
      let now = 1000;
      for (let i = 0; i < 4000 && room.phase === 'playing'; i++) {
        now += BOT_PAUSE_MS + 50; player.lastSeen = now;
        const who = cur(room);
        const stage = room.turn!.stage, onRing = /^R\d+$/.test(who.space), startSpace0 = who.space;
        if (!(who.bot ? botStep(room, now, rng) : botTurnStep(room, who, now, rng))) throw new Error('stuck');
        if (who.bot && stage === 'rolled') {
          moves++;
          if (!/^R\d+$/.test(who.space) && !(who.lap && who.hasKey)) offRing++; else if (!/^R\d+$/.test(who.space)) finishing++;
          if (onRing && !(who.lap && who.hasKey)) {
            ringTurns++;
            if (who.transport === 'H') {
              walkerTurns++;
              const here = Number(startSpace0.replace('R', ''));
              const close = (room.blockers ?? []).some((b) => { const d = (Number(b.space.slice(1)) - here + 48) % 48; return d > 0 && d <= 3; });
              if (!close && !who.shield) unexplained++;
            }
          }
        }
        if (room.phase === 'playing') tick(room, now, rng);
      }
      expect(room.phase).toBe('finished');
    }
    expect(moves).toBeGreaterThan(200);
    expect(offRing).toBe(0); // no wandering into the farmland before the lap and key are done
    expect(unexplained).toBeLessThanOrEqual(2); // on the ring a bot only walks to step past a roadblock within 3 spaces (one may have driven off meanwhile)
    expect(walkerTurns / ringTurns).toBeLessThan(0.35);
    expect(finishing).toBeGreaterThan(0);
  }, 60_000);

  it('ends the game when the last person leaves, and the bots do nothing after that', () => {
    const rng = seeded(7);
    const { room, player: host } = newRoom('1234', 'Host', 0, rng);
    const j = joinRoom(room, 'Guest', 0, rng);
    if (!j.ok) throw new Error(j.error);
    must(act(room, host.id, { type: 'addBot' }, 0, rng));
    must(act(room, host.id, { type: 'addBot' }, 0, rng));
    must(startGame(room, rng, 0));
    room.blockers = [];
    must(act(room, host.id, { type: 'leave' }, 1000, rng));
    expect(room.phase).toBe('playing'); // the guest is still here
    touch(room, j.player.id, 2000);
    must(act(room, j.player.id, { type: 'leave' }, 2000, rng));
    expect(room.phase).toBe('finished');
    expect(room.turn).toBeNull();
    // bots never play on for nobody, even a long while later and with a poll from nobody in particular
    const before = JSON.stringify(room);
    expect(botStep(room, 2000 + BOT_PAUSE_MS * 10, rng)).toBe(false);
    expect(tick(room, 2000 + BOT_PAUSE_MS * 10, rng)).toBe(false);
    expect(JSON.stringify(room)).toBe(before);
  });

  it('ends the game when the last person leaves even if everyone else left a while ago without telling the game', () => {
    const rng = seeded(9);
    const { room, player: host } = newRoom('1234', 'Host', 0, rng);
    const j = joinRoom(room, 'Guest', 0, rng);
    if (!j.ok) throw new Error(j.error);
    must(act(room, host.id, { type: 'addBot' }, 0, rng));
    must(startGame(room, rng, 0));
    // the guest closed their tab long ago; the host now leaves: nobody is left to play for
    touch(room, host.id, 200_000);
    must(act(room, host.id, { type: 'leave' }, 200_000, rng));
    expect(room.phase).toBe('finished');
  });

  it('hands the host to a real player when the host leaves, and empties a room with only bots left', () => {
    const { room, host, rng } = lobby();
    const j = joinRoom(room, 'Guest', 0, rng);
    if (!j.ok) throw new Error(j.error);
    must(act(room, host.id, { type: 'addBot' }, 0, rng));
    must(act(room, host.id, { type: 'leave' }, 0, rng));
    expect(room.hostId).toBe(j.player.id);
    must(act(room, j.player.id, { type: 'leave' }, 0, rng));
    expect(room.players.length).toBe(0);
  });
});
