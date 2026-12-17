import { describe, expect, it } from 'vitest';
import { DEFAULT_HOST_CODE, handle, type ApiRequest } from './shared/api';
import { MemoryStore } from './shared/memoryStore';
import { CONCEPTS, AGENDAS, ROLES } from './shared/content';
import { act, joinRoom, newRoom, tick, viewFor } from './shared/engine';
import type { Room } from './shared/types';

function seeded(seed = 7) {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

function lobby(n: number, rng = seeded()) {
  const now = 1_000_000;
  const { room, player } = newRoom('1234', 'Host', now, rng);
  const ids = [player.id];
  for (let i = 1; i < n; i++) {
    const r = joinRoom(room, `P${i}`, now, rng);
    if (!r.ok) throw new Error(r.error);
    ids.push(r.player.id);
  }
  return { room, ids, now, rng };
}

describe('content', () => {
  it('has at least three concepts with enough cards for 10 players', () => {
    expect(CONCEPTS.length).toBeGreaterThanOrEqual(3);
    for (const c of CONCEPTS) {
      expect(c.secretCards.length).toBeGreaterThanOrEqual(10);
      expect(new Set(c.secretCards.map((x) => x.id)).size).toBe(c.secretCards.length);
      expect(c.secretTopics.length).toBeGreaterThanOrEqual(2);
      expect(c.scenarios.length).toBeGreaterThanOrEqual(2);
      expect(c.hybrids.length).toBeGreaterThanOrEqual(2);
    }
    // every prompt and card explains itself
    for (const c of CONCEPTS) {
      expect(c.world.blurb.length).toBeGreaterThan(40);
      for (const p of [...c.secretTopics, ...c.scenarios, ...c.hybrids]) {
        expect(p.example, p.id).toBeTruthy();
        expect(p.twistNote, p.id).toBeTruthy();
      }
      for (const p of [...c.secretTopics, ...c.scenarios, ...c.hybrids]) expect(p.ideas?.length ?? 0, p.id).toBeGreaterThanOrEqual(6);
      for (const card of c.secretCards) expect(card.example, card.id).toBeTruthy();
    }
    for (const card of [...ROLES, ...AGENDAS]) expect(card.example, card.id).toBeTruthy();
    expect(ROLES.length).toBeGreaterThanOrEqual(10);
    expect(AGENDAS.length).toBeGreaterThanOrEqual(10);
  });
});

describe('lobby', () => {
  it('rejects duplicate names, long names and a full room', () => {
    const { room, now, rng } = lobby(1);
    expect(joinRoom(room, 'host', now, rng).ok).toBe(false);
    expect(joinRoom(room, 'x'.repeat(15), now, rng).ok).toBe(false);
    expect(joinRoom(room, '   ', now, rng).ok).toBe(false);
    for (let i = 0; i < 9; i++) expect(joinRoom(room, `Q${i}`, now, rng).ok).toBe(true);
    expect(room.players).toHaveLength(10);
    expect(new Set(room.players.map((p) => p.avatar)).size).toBe(10);
    expect(joinRoom(room, 'Late', now, rng).ok).toBe(false);
  });

  it('needs a concept to start, and works with one player', () => {
    const { room, ids, now, rng } = lobby(1);
    expect(act(room, ids[0], { type: 'start' }, now, rng).ok).toBe(false); // no concept yet
    expect(act(room, ids[0], { type: 'setConcept', conceptId: 'holiday' }, now, rng).ok).toBe(true);
    const second = joinRoom(room, 'Second', now, rng);
    if (!second.ok) throw new Error(second.error);
    expect(act(room, second.player.id, { type: 'start' }, now, rng).ok).toBe(false); // not host
    expect(act(room, ids[0], { type: 'start' }, now, rng).ok).toBe(true);
    expect(room.phase).toBe('intro');
    const solo = lobby(1);
    act(solo.room, solo.ids[0], { type: 'setConcept', conceptId: 'town' }, solo.now, solo.rng);
    expect(act(solo.room, solo.ids[0], { type: 'start' }, solo.now, solo.rng).ok).toBe(true); // a lone player can look around
  });
});

describe('a full session', () => {
  it('plays 3 rounds, scores correctly and never leaks secrets early', () => {
    const { room, ids, now: t0, rng } = lobby(5);
    const host = ids[0];
    let now = t0;
    let spotterId = '';
    act(room, host, { type: 'setConcept', conceptId: 'office' }, now, rng);
    act(room, host, { type: 'start' }, now, rng);

    for (let round = 0; round < 3; round++) {
      const r = room.rounds[round];
      // privacy: no view before the verdict step exposes another player's assignment
      for (const id of ids) {
        const v = viewFor(room, id, now);
        const json = JSON.stringify(v);
        for (const other of ids.filter((x) => x !== id)) {
          const secret = r.assignments[other];
          if (secret.id !== r.assignments[id].id) expect(json).not.toContain(secret.how);
        }
        expect(v.round!.twist).toBeNull(); // twist hidden until discuss2
        expect(v.round!.secrets).toBeNull();
      }
      for (const id of ids) act(room, id, { type: 'ready' }, now, rng);
      expect(room.phase).toBe('discuss1');
      now += 200_000;
      tick(room, now, rng);
      expect(room.phase).toBe('discuss2');
      expect(viewFor(room, host, now).round!.twist).toBeTruthy();
      // secret missions: 2 for five players, visible only to their performers
      const missions = room.rounds[round].missions;
      expect(missions).toHaveLength(2);
      expect(new Set(missions.flatMap((m) => [m.performerId, m.targetId])).size).toBe(4);
      for (const id of ids) {
        const mv = viewFor(room, id, now).round!;
        expect(!!mv.mission).toBe(missions.some((m) => m.performerId === id));
        if (mv.mission) expect(JSON.stringify(mv)).not.toContain(missions.find((m) => m.performerId !== id)!.text);
      }
      const m0 = missions[0];
      act(room, missions[1].performerId, { type: 'mission', status: 'skipped' }, now, rng);
      expect(act(room, m0.targetId, { type: 'mission', status: 'skipped' }, now, rng).ok).toBe(false); // not their mission
      if (round === 0) {
        const spotter = ids.find((id) => id !== m0.performerId && id !== m0.targetId)!;
        expect(act(room, spotter, { type: 'accuse', suspectId: m0.performerId }, now, rng).ok).toBe(true);
        // everyone hears the siren, and it does not say who was accused
        expect(viewFor(room, ids[0], now).round!.sirens).toBeGreaterThan(0);
        expect(act(room, spotter, { type: 'accuse', suspectId: ids[0] }, now, rng).ok).toBe(false); // one per round
        spotterId = spotter;
      }
      now += 200_000;
      room.players.forEach((p) => (p.lastSeen = now));
      tick(room, now, rng);
      if (r.kind !== 'scenario') {
        expect(room.phase).toBe('guess');
        const opts = viewFor(room, ids[1], now).round!.options;
        expect(opts.length).toBe(ids.length - 1);
        expect(opts.some((o) => o.id === r.assignments[ids[1]].id)).toBe(false); // own secret not offered
        // p1 guesses everyone right, p2 guesses all wrong, others skip
        const right: Record<string, string> = {};
        const wrong: Record<string, string> = {};
        for (const o of ids) {
          if (o !== ids[1]) right[o] = r.assignments[o].id;
          if (o !== ids[2]) wrong[o] = r.assignments[ids[0]].id === r.assignments[o].id ? r.assignments[ids[3]].id : r.assignments[ids[0]].id;
        }
        act(room, ids[1], { type: 'guesses', guesses: right }, now, rng);
        act(room, ids[2], { type: 'guesses', guesses: wrong }, now, rng);
        now += 200_000;
        room.players.forEach((p) => (p.lastSeen = now));
        tick(room, now, rng);
      }
      // everyone shows their secret and gives a verdict (scenario rounds only because a mission was not skipped)
      expect(room.phase).toBe('verdict');
      expect(viewFor(room, ids[2], now).round!.secrets).toHaveLength(5);
      for (const id of ids) {
        const verdicts: Record<string, boolean> = {};
        for (const other of ids) if (other !== id) verdicts[other] = other === ids[0];
        const answers: Record<string, boolean> = {};
        for (const q of viewFor(room, id, now).round!.questions) answers[q.missionId] = true;
        act(room, id, { type: 'verdict', verdicts, answers }, now, rng);
      }
      expect(room.phase).toBe('reveal');
      const res = room.rounds[round].result!;
      expect(res.missions[0].outcome).toBe(round === 0 ? 'caught' : 'success');
      expect(res.missions[0].caughtBy).toEqual(round === 0 ? [spotterId] : []);
      expect(res.missions[1].outcome).toBe('skipped');
      if (r.kind !== 'scenario') {
        expect(res.verdicts[ids[0]]).toEqual({ yes: 4, total: 4 });
        expect(res.reveal.find((x) => x.playerId === ids[0])!.guessedBy).toContain(ids[1]);
      }
      expect(viewFor(room, ids[2], now).round!.result).not.toBeNull();
      // points stay hidden until the final screen
      const rv = viewFor(room, ids[2], now);
      expect(rv.players.every((p) => p.score === 0)).toBe(true);
      expect(rv.round!.result!.gained).toEqual({});
      act(room, host, { type: 'next' }, now, rng);
    }
    // one awards vote for the whole game
    expect(room.phase).toBe('awards');
    for (const id of [ids[1], ids[2], ids[3]]) act(room, id, { type: 'awardVotes', votes: { funny: ids[4], creative: ids[0] } }, now, rng);
    act(room, ids[4], { type: 'awardVotes', votes: { funny: ids[4] } }, now, rng); // voting for yourself is ignored
    expect(room.phase).toBe('awards');
    act(room, ids[0], { type: 'awardVotes', votes: {} }, now, rng);
    expect(room.phase).toBe('final');
    const scoresBefore = room.players.map((p) => p.score);
    expect(scoresBefore.length).toBe(5);
    const v = viewFor(room, host, now);
    expect(v.players.some((p) => p.score > 0)).toBe(true); // ...and shown at the end
    const funny = v.awardResult!.categories.find((c) => c.id === 'funny')!;
    expect(funny.winners).toEqual([ids[4]]);
    expect(v.awardResult!.categories.find((c) => c.id === 'creative')!.winners).toEqual([ids[0]]);
    expect(v.awardResult!.categories.find((c) => c.id === 'twist')!.winners).toEqual([]);
    const p1 = room.players.find((p) => p.id === ids[1])!;
    expect(p1.stats.guessesRight).toBe(4 * 2); // 4 other players x 2 guessing rounds
    expect(p1.stats.stuck).toBe(0);
    expect(room.players.find((p) => p.id === ids[0])!.stats.stuck).toBe(2); // all four judges said yes, twice
    expect(room.players.find((p) => p.id === ids[4])!.stats.votes).toBe(3);
    expect(room.players.reduce((n, p) => n + p.stats.missions, 0)).toBe(2); // rounds 2 and 3; round 1 was caught
    expect(v.awards!.find((a) => a.id === 'sleuth')!.playerIds).toEqual([ids[1]]);
    // play again resets
    act(room, host, { type: 'again' }, now, rng);
    expect(room.phase).toBe('lobby');
    expect(room.players.every((p) => p.score === 0)).toBe(true);
    expect(room.awardResult).toBeNull();
  });

  it('does not wait for disconnected players and hands over the host', () => {
    const { room, ids, now: t0, rng } = lobby(4);
    act(room, ids[0], { type: 'setConcept', conceptId: 'town' }, t0, rng);
    act(room, ids[0], { type: 'start' }, t0, rng);
    const now = t0 + 30_000;
    // only players 1 and 2 are still around
    room.players.forEach((p) => (p.lastSeen = ids.indexOf(p.id) === 1 || ids.indexOf(p.id) === 2 ? now : t0));
    act(room, ids[1], { type: 'ready' }, now, rng);
    expect(room.phase).toBe('intro');
    act(room, ids[2], { type: 'ready' }, now, rng);
    expect(room.phase).toBe('discuss1');
    tick(room, now, rng);
    expect(room.hostId).toBe(ids[1]);
  });

  it('lets a dropped player reclaim their seat by name', () => {
    const { room, ids, now: t0, rng } = lobby(4);
    act(room, ids[0], { type: 'setConcept', conceptId: 'town' }, t0, rng);
    act(room, ids[0], { type: 'start' }, t0, rng);
    const now = t0 + 30_000;
    const oldToken = room.players[1].token;
    room.players[2].lastSeen = now; // P2 is still connected
    expect(joinRoom(room, 'P2', now, rng).ok).toBe(false);
    const back = joinRoom(room, 'p1', now, rng); // P1 dropped: same name takes the seat back
    expect(back.ok).toBe(true);
    if (back.ok) {
      expect(back.player.id).toBe(ids[1]);
      expect(back.player.token).not.toBe(oldToken);
    }
    expect(joinRoom(room, 'Stranger', now, rng).ok).toBe(false);
  });
});

describe('easy mode', () => {
  it('is host-only, works mid-game and shows ideas to everyone', () => {
    const { room, ids, now, rng } = lobby(3);
    act(room, ids[0], { type: 'setConcept', conceptId: 'town' }, now, rng);
    expect(act(room, ids[1], { type: 'setSettings', easy: true }, now, rng).ok).toBe(false);
    act(room, ids[0], { type: 'start' }, now, rng);
    expect(viewFor(room, ids[1], now).round!.ideas).toBeNull();
    expect(act(room, ids[0], { type: 'setSettings', easy: true }, now, rng).ok).toBe(true);
    for (const id of ids) expect(viewFor(room, id, now).round!.ideas!.length).toBeGreaterThanOrEqual(6);
    expect(act(room, ids[0], { type: 'setSettings', pace: 'quick' }, now, rng).ok).toBe(false); // pace is lobby-only
    act(room, ids[0], { type: 'setSettings', easy: false }, now, rng);
    expect(viewFor(room, ids[2], now).round!.ideas).toBeNull();
  });
});

describe('missions and verdicts', () => {
  const setup = (n: number) => {
    const g = lobby(n);
    act(g.room, g.ids[0], { type: 'setConcept', conceptId: 'holiday' }, g.now, g.rng);
    act(g.room, g.ids[0], { type: 'start' }, g.now, g.rng);
    for (const id of g.ids) act(g.room, id, { type: 'ready' }, g.now, g.rng);
    let now = g.now + 400_000;
    g.room.players.forEach((p) => (p.lastSeen = now));
    tick(g.room, now, g.rng); // missions pop, discuss1 -> discuss2
    return { ...g, now: now };
  };

  it('gives no mission to a solo player, who can still walk through every step', () => {
    const { room, ids, now, rng } = setup(1);
    expect(room.rounds[0].missions).toHaveLength(0);
    for (let i = 0; i < 4 && room.phase !== 'verdict'; i++) act(room, ids[0], { type: 'next' }, now, rng);
    expect(room.phase).toBe('verdict');
    act(room, ids[0], { type: 'verdict', verdicts: {}, answers: {} }, now, rng);
    expect(room.phase).toBe('reveal');
    for (let i = 0; i < 12 && room.phase !== 'final'; i++) {
      act(room, ids[0], { type: 'next' }, now, rng);
      if (room.phase === 'intro') act(room, ids[0], { type: 'ready' }, now, rng);
      for (let k = 0; k < 4 && ['discuss1', 'discuss2', 'guess'].includes(room.phase); k++) act(room, ids[0], { type: 'next' }, now, rng);
      if (room.phase === 'verdict') act(room, ids[0], { type: 'verdict', verdicts: {}, answers: {} }, now, rng);
    }
    expect(room.phase).toBe('final'); // no awards vote when there is nobody to vote for
  });

  it('gives 1 mission to small groups and keeps the performer and target apart', () => {
    for (const n of [3, 4]) {
      const { room } = setup(n);
      const ms = room.rounds[0].missions;
      expect(ms).toHaveLength(1);
      expect(ms[0].performerId).not.toBe(ms[0].targetId);
      expect(ms[0].text).not.toContain('{');
      expect(ms[0].question).not.toContain('{');
    }
  });

  it('scores a mission only when the target confirms it, and not for the target or performer accusing', () => {
    const { room, ids, now, rng } = setup(4);
    const m = room.rounds[0].missions[0];
    const other = ids.filter((id) => id !== m.performerId && id !== m.targetId);
    act(room, m.targetId, { type: 'accuse', suspectId: m.performerId }, now, rng); // target cannot catch their own mission
    act(room, other[0], { type: 'accuse', suspectId: other[1] }, now, rng); // wrong guess: no effect
    // jump to the verdict step
    for (let i = 0; i < 4 && room.phase !== 'verdict'; i++) act(room, ids[0], { type: 'next' }, now, rng);
    expect(room.phase).toBe('verdict');
    const q = viewFor(room, m.targetId, now).round!.questions;
    expect(q).toHaveLength(1);
    expect(q[0].question).toContain(room.players.find((p) => p.id === m.performerId)!.name);
    expect(viewFor(room, other[0], now).round!.questions).toHaveLength(0);
    act(room, m.targetId, { type: 'verdict', verdicts: {}, answers: { [m.id]: false } }, now, rng);
    for (const id of ids) act(room, id, { type: 'verdict', verdicts: {}, answers: {} }, now, rng);
    expect(room.phase).toBe('reveal');
    expect(room.rounds[0].result!.missions[0].outcome).toBe('denied');
    // a target who confirms it makes the mission count
    expect(room.players.find((p) => p.id === m.performerId)!.score).toBe(0);
  });

  it('awards a verdict point only for a strict majority of yes votes', () => {
    const { room, ids, now, rng } = setup(4);
    for (let i = 0; i < 4 && room.phase !== 'verdict'; i++) act(room, ids[0], { type: 'next' }, now, rng);
    // 3 judges per player: ids[1] gets 2 yes (majority), ids[2] gets 1 yes (not)
    const yes = (judge: number, target: number, v: boolean) => ({ judge, target, v });
    const table = [yes(0, 1, true), yes(2, 1, true), yes(3, 1, false), yes(0, 2, true), yes(1, 2, false), yes(3, 2, false)];
    for (let j = 0; j < 4; j++) {
      const verdicts: Record<string, boolean> = {};
      for (const t of table.filter((x) => x.judge === j)) verdicts[ids[t.target]] = t.v;
      act(room, ids[j], { type: 'verdict', verdicts, answers: {} }, now, rng);
    }
    expect(room.phase).toBe('reveal');
    const res = room.rounds[0].result!;
    expect(res.verdicts[ids[1]]).toEqual({ yes: 2, total: 3 });
    expect(res.verdicts[ids[2]]).toEqual({ yes: 1, total: 3 });
    expect(room.players[1].stats.stuck).toBe(1);
    expect(room.players[2].stats.stuck).toBe(0);
  });
});

describe('two players', () => {
  it('can play a whole game', () => {
    const { room, ids, now: t0, rng } = lobby(2);
    let now = t0;
    act(room, ids[0], { type: 'setConcept', conceptId: 'holiday' }, now, rng);
    expect(act(room, ids[0], { type: 'start' }, now, rng).ok).toBe(true);
    for (let round = 0; round < 3; round++) {
      const r = room.rounds[round];
      for (const id of ids) act(room, id, { type: 'ready' }, now, rng);
      now += 200_000; // the mission pops up during the chat
      room.players.forEach((p) => (p.lastSeen = now));
      tick(room, now, rng);
      expect(room.phase).toBe('discuss2');
      act(room, ids[0], { type: 'next' }, now, rng);
      if (r.kind !== 'scenario') {
        expect(viewFor(room, ids[0], now).round!.options).toHaveLength(1);
        act(room, ids[0], { type: 'guesses', guesses: { [ids[1]]: r.assignments[ids[1]].id } }, now, rng);
        act(room, ids[1], { type: 'guesses', guesses: {} }, now, rng);
      }
      if (room.phase === 'guess') act(room, ids[0], { type: 'next' }, now, rng);
      expect(room.phase).toBe('verdict'); // the single other player is the judge (and answers the mission question)
      act(room, ids[0], { type: 'verdict', verdicts: { [ids[1]]: true }, answers: {} }, now, rng);
      act(room, ids[1], { type: 'verdict', verdicts: { [ids[0]]: false }, answers: {} }, now, rng);
      expect(room.phase).toBe('reveal');
      act(room, ids[0], { type: 'next' }, now, rng);
      now += 1000;
    }
    expect(room.phase).toBe('awards');
    act(room, ids[0], { type: 'awardVotes', votes: { funny: ids[1] } }, now, rng);
    act(room, ids[1], { type: 'awardVotes', votes: { funny: ids[0] } }, now, rng);
    expect(room.phase).toBe('final');
    expect(viewFor(room, ids[1], now).awards).not.toBeNull();
  });
});

describe('api', () => {
  const run = async (store: MemoryStore, body: ApiRequest, now = 5_000_000, rng = seeded(3)) => handle(store, body, now, rng);

  it('creates, joins, rejects bad tokens and keeps views private', async () => {
    const store = new MemoryStore();
    const rng = seeded(11);
    const created = await run(store, { op: 'create', name: 'Alex', hostCode: DEFAULT_HOST_CODE }, 5_000_000, rng);
    expect(created.status).toBe(200);
    const c = (created as any).json;
    expect(c.view.code).toMatch(/^\d{4}$/);

    const joined = await run(store, { op: 'join', code: c.view.code, name: 'Sam' }, 5_000_000, rng);
    expect(joined.status).toBe(200);
    const j = (joined as any).json;

    expect((await run(store, { op: 'join', code: c.view.code, name: 'sam' })).status).toBe(409);
    expect((await run(store, { op: 'join', code: '0000', name: 'Zed' })).status).toBe(404);
    expect((await run(store, { op: 'join', code: 'abcd', name: 'Zed' })).status).toBe(400);

    const bad = await run(store, { op: 'state', code: c.view.code, playerId: j.playerId, token: 'nope' });
    expect(bad.status).toBe(403);

    const st = await run(store, { op: 'state', code: c.view.code, playerId: j.playerId, token: j.token });
    expect((st as any).json.view.players).toHaveLength(2);
    const same = await run(store, { op: 'state', code: c.view.code, playerId: j.playerId, token: j.token, since: (st as any).json.view.version });
    expect((same as any).json.unchanged).toBe(true);

    // a non-host cannot pick the concept
    const denied = await run(store, { op: 'act', code: c.view.code, playerId: j.playerId, token: j.token, action: { type: 'setConcept', conceptId: 'holiday' } });
    expect(denied.status).toBe(400);
  });

  it('only lets people with the host code create a room, while joining stays open', async () => {
    const store = new MemoryStore();
    expect((await run(store, { op: 'create', name: 'Alex' })).status).toBe(403);
    expect((await run(store, { op: 'create', name: 'Alex', hostCode: 'chaos@2026' })).status).toBe(403);
    expect((await run(store, { op: 'create', name: 'Alex', hostCode: '' })).status).toBe(403);
    const ok = await run(store, { op: 'create', name: 'Alex', hostCode: ` ${DEFAULT_HOST_CODE} ` });
    expect(ok.status).toBe(200);
    const code = (ok as any).json.view.code;
    // no host code needed to join
    expect((await run(store, { op: 'join', code, name: 'Sam' })).status).toBe(200);
    // the code can be changed on the server
    expect((await handle(store, { op: 'create', name: 'Zed', hostCode: DEFAULT_HOST_CODE }, 5_000_000, seeded(4), 'secret')).status).toBe(403);
    expect((await handle(store, { op: 'create', name: 'Zed', hostCode: 'secret' }, 5_000_000, seeded(4), 'secret')).status).toBe(200);
  });

  it('survives many simultaneous joins without losing anyone', async () => {
    const store = new MemoryStore();
    const created = (await handle(store, { op: 'create', name: 'Host', hostCode: DEFAULT_HOST_CODE }, 1_000, seeded(5))) as any;
    const code = created.json.view.code;
    const results = await Promise.all(
      Array.from({ length: 9 }, (_, i) => handle(store, { op: 'join', code, name: `Guest${i}` }, 1_000, seeded(100 + i))),
    );
    expect(results.every((r) => r.status === 200)).toBe(true);
    const room = (await store.get(`room-${code}`))!.room as Room;
    expect(room.players).toHaveLength(10);
    expect(new Set(room.players.map((p) => p.id)).size).toBe(10);
  });
});
