import { describe, expect, it } from 'vitest';
import { CARDS, EASY_POINTS, HARD_POINTS } from './cards';
import {
  choose, createGame, currentCard, currentRound, currentTeamIndex, isSetupValid, judge, normaliseSetup,
  playerStats, reveal, spin, swapCard, totalTurns, undo, winners, type ActGame, type TeamSetup,
} from './game';

const setup: TeamSetup[] = [
  { name: 'Reds', players: ['Ann', 'Bob', 'Cy'] },
  { name: 'Blues', players: ['Di', 'Ed'] },
];
const turn = (g: ActGame, level: 'easy' | 'hard', ok: boolean) => judge(choose(reveal(spin(g)), level), ok);

describe('Act It Out cards', () => {
  it('has 50+ cards, each with a distinct easy and hard prompt (100+ prompts)', () => {
    expect(CARDS.length).toBeGreaterThanOrEqual(50);
    const all = CARDS.flatMap((c) => [c.easy, c.hard]);
    expect(all.length).toBeGreaterThanOrEqual(100);
    expect(new Set(all.map((s) => s.toLowerCase())).size).toBe(all.length);
    for (const c of CARDS) expect(c.hard.length).toBeGreaterThan(c.easy.length);
  });
  it('awards 2 points for easy and 5 for hard', () => {
    expect([EASY_POINTS, HARD_POINTS]).toEqual([2, 5]);
  });
});

describe('setup rules', () => {
  const t = (n: number, p = 1) => Array.from({ length: n }, (_, i) => ({ name: `T${i}`, players: Array(p).fill('x') }));
  it('allows 2-4 teams, 1-4 players, 3-20 rounds', () => {
    expect(isSetupValid(t(2), 3)).toBe(true);
    expect(isSetupValid(t(4, 4), 20)).toBe(true);
    expect(isSetupValid(t(1), 5)).toBe(false);
    expect(isSetupValid(t(5), 5)).toBe(false);
    expect(isSetupValid(t(2, 5), 5)).toBe(false);
    expect(isSetupValid(t(2, 0), 5)).toBe(false);
    expect(isSetupValid(t(2), 2)).toBe(false);
    expect(isSetupValid(t(2), 21)).toBe(false);
  });
  it('fills in blank names', () => {
    expect(normaliseSetup([{ name: ' ', players: ['', ' Zed '] }, { name: 'B', players: ['x'] }])).toEqual([
      { name: 'Team 1', players: ['Player 1', 'Zed'] }, { name: 'B', players: ['x'] },
    ]);
  });
});

describe('game flow', () => {
  it('plays rounds with one performer per team, then finishes', () => {
    let g = createGame(setup, 3, 'seed');
    expect(totalTurns(g)).toBe(6);
    for (let i = 0; i < 6; i++) {
      expect(currentRound(g)).toBe(Math.floor(i / 2) + 1);
      expect(currentTeamIndex(g)).toBe(i % 2);
      g = turn(g, 'easy', true);
    }
    expect(g.phase).toBe('finished');
    expect(g.teams.map((t) => t.score)).toEqual([6, 6]);
    expect(winners(g)).toHaveLength(2); // tie
  });
  it('picks every player once before anyone repeats', () => {
    for (const seed of ['a', 'b', 'c', 'd']) {
      let g = createGame(setup, 6, seed);
      for (let i = 0; i < 12; i++) g = turn(g, 'easy', false);
      const reds = g.history.filter((h) => h.team === 0).map((h) => h.player);
      expect(new Set(reds.slice(0, 3)).size).toBe(3);
      expect(new Set(reds.slice(3, 6)).size).toBe(3);
      expect(reds[2]).not.toBe(reds[3]);
      const blues = g.history.filter((h) => h.team === 1).map((h) => h.player);
      expect(new Set(blues.slice(0, 2)).size).toBe(2);
    }
  });
  it('scores only the chosen prompt, only when guessed', () => {
    let g = createGame(setup, 3, 's');
    g = turn(g, 'hard', true);
    g = turn(g, 'hard', false);
    g = turn(g, 'easy', true);
    expect(g.teams.map((t) => t.score)).toEqual([HARD_POINTS + EASY_POINTS, 0]);
  });
  it('requires a choice before judging, and ignores out-of-order actions', () => {
    let g = createGame(setup, 3, 's');
    expect(judge(g, true)).toBe(g);
    expect(reveal(g)).toBe(g);
    g = reveal(spin(g));
    expect(judge(g, true)).toBe(g);
    expect(spin(g)).toBe(g);
  });
  it('does not repeat cards, and swapping draws a new one', () => {
    let g = createGame(setup, 20, 'deck');
    const seen = new Set<number>();
    for (let i = 0; i < 39; i++) {
      seen.add(currentCard(g).id);
      g = turn(g, 'easy', true);
    }
    expect(seen.size).toBe(39);
    g = reveal(spin(g));
    const before = currentCard(g).id;
    g = swapCard(g);
    expect(currentCard(g).id).not.toBe(before);
    expect(swapCard(choose(g, 'easy'))).toEqual(choose(g, 'easy'));
  });
  it('runs a max-size game (4 teams x 20 rounds) past the end of the deck without repeats back-to-back', () => {
    const big: TeamSetup[] = Array.from({ length: 4 }, (_, i) => ({ name: `T${i}`, players: ['a', 'b', 'c', 'd'] }));
    let g = createGame(big, 20, 'max');
    const ids: number[] = [];
    for (let i = 0; i < 80; i++) { ids.push(currentCard(g).id); g = turn(g, i % 2 ? 'hard' : 'easy', i % 3 === 0); }
    expect(g.phase).toBe('finished');
    for (let i = 1; i < ids.length; i++) expect(ids[i]).not.toBe(ids[i - 1]);
  });
  it('undo restores the last judgement', () => {
    let g = createGame(setup, 3, 'u');
    g = turn(g, 'hard', true);
    const undone = undo(g);
    expect(undone).toMatchObject({ phase: 'card', choice: 'hard', turn: 0 });
    expect(undone.teams[0].score).toBe(0);
    expect(judge(undone, false).teams[0].score).toBe(0);
    expect(undo(createGame(setup, 3, 'u'))).toEqual(createGame(setup, 3, 'u'));
  });
  it('finds a clear winner and the star performer', () => {
    let g = createGame(setup, 3, 'w');
    for (let i = 0; i < 6; i++) g = turn(g, 'hard', i % 2 === 0); // reds always succeed
    expect(winners(g).map((t) => t.name)).toEqual(['Reds']);
    const stats = playerStats(g);
    expect(stats[0].points).toBe(HARD_POINTS);
    expect(stats.reduce((s, p) => s + p.points, 0)).toBe(15);
  });
});
