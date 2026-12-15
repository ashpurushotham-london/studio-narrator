import { createRng, randomSeed, shuffle } from '../logic/rng';
import { CARDS, EASY_POINTS, HARD_POINTS, type ActCardData } from './cards';

export const LIMITS = {
  minTeams: 2,
  maxTeams: 4,
  minPlayers: 1,
  maxPlayers: 4,
  minRounds: 3,
  maxRounds: 20,
  defaultRounds: 5,
} as const;

export const TEAM_COLORS = ['#F000A0', '#1D3BCE', '#12A150', '#FF7A00'] as const;

export type Level = 'easy' | 'hard';
export type Phase = 'spin' | 'ready' | 'card' | 'finished';

export interface TeamSetup {
  name: string;
  players: string[];
}

export interface Team {
  name: string;
  color: string;
  players: string[];
  score: number;
  /** Players who have not yet had a turn in the current lap (shuffled draw bag). */
  bag: number[];
}

export interface TurnRecord {
  round: number;
  team: number;
  player: number;
  cardId: number;
  level: Level;
  points: number;
}

export interface ActGame {
  seed: string;
  teams: Team[];
  rounds: number;
  /** 0-based index of the current turn; round = floor(turn / teams) */
  turn: number;
  phase: Phase;
  /** Index (in the team) of the player acting this turn. */
  performer: number | null;
  /** Card currently shown (index into CARDS) */
  deck: number[];
  deckPos: number;
  choice: Level | null;
  history: TurnRecord[];
}

export const totalTurns = (g: Pick<ActGame, 'teams' | 'rounds'>) => g.teams.length * g.rounds;
export const currentRound = (g: ActGame) => Math.min(g.rounds, Math.floor(g.turn / g.teams.length) + 1);
export const currentTeamIndex = (g: ActGame) => g.turn % g.teams.length;
export const currentCard = (g: ActGame): ActCardData => CARDS[g.deck[g.deckPos]];
export const pointsFor = (level: Level) => (level === 'easy' ? EASY_POINTS : HARD_POINTS);

/** Tidy raw setup input: trim, default names, cap sizes. */
export function normaliseSetup(teams: TeamSetup[]): TeamSetup[] {
  return teams.slice(0, LIMITS.maxTeams).map((t, ti) => ({
    name: t.name.trim() || `Team ${ti + 1}`,
    players: t.players
      .slice(0, LIMITS.maxPlayers)
      .map((p, pi) => p.trim() || `Player ${pi + 1}`),
  }));
}

export function isSetupValid(teams: TeamSetup[], rounds: number): boolean {
  return (
    teams.length >= LIMITS.minTeams &&
    teams.length <= LIMITS.maxTeams &&
    teams.every((t) => t.players.length >= LIMITS.minPlayers && t.players.length <= LIMITS.maxPlayers) &&
    Number.isInteger(rounds) &&
    rounds >= LIMITS.minRounds &&
    rounds <= LIMITS.maxRounds
  );
}

/** Cards are dealt in shuffled passes so nothing repeats until the whole deck has been used. */
function extendDeck(deck: number[], seed: string): number[] {
  const rng = createRng(`${seed}:${deck.length}`);
  const next = shuffle(CARDS.map((_, i) => i), rng);
  if (deck.length && next[0] === deck[deck.length - 1]) [next[0], next[1]] = [next[1], next[0]];
  return [...deck, ...next];
}

export function createGame(setup: TeamSetup[], rounds: number, seed: string = randomSeed()): ActGame {
  const clean = normaliseSetup(setup);
  return {
    seed,
    teams: clean.map((t, i) => ({ name: t.name, color: TEAM_COLORS[i], players: t.players, score: 0, bag: [] })),
    rounds,
    turn: 0,
    phase: 'spin',
    performer: null,
    deck: extendDeck([], seed),
    deckPos: 0,
    choice: null,
    history: [],
  };
}

/** Pick the next performer for the current team, fairly: everyone goes once before anyone repeats. */
export function spin(g: ActGame): ActGame {
  if (g.phase !== 'spin') return g;
  const ti = currentTeamIndex(g);
  const team = g.teams[ti];
  let bag = team.bag;
  if (bag.length === 0) {
    const lastPlayer = g.history.filter((h) => h.team === ti).slice(-1)[0]?.player;
    bag = shuffle(team.players.map((_, i) => i), createRng(`${g.seed}:bag:${ti}:${g.turn}`));
    // never start a new lap with the player who just went (when there is a choice)
    if (bag.length > 1 && bag[0] === lastPlayer) [bag[0], bag[1]] = [bag[1], bag[0]];
  }
  const [performer, ...rest] = bag;
  return {
    ...g,
    phase: 'ready',
    performer,
    teams: g.teams.map((t, i) => (i === ti ? { ...t, bag: rest } : t)),
  };
}

export function reveal(g: ActGame): ActGame {
  return g.phase === 'ready' ? { ...g, phase: 'card', choice: null } : g;
}

export function choose(g: ActGame, level: Level): ActGame {
  return g.phase === 'card' ? { ...g, choice: level } : g;
}

/** Draw a different card (only before a prompt has been picked). */
export function swapCard(g: ActGame): ActGame {
  if (g.phase !== 'card' || g.choice) return g;
  let deck = g.deck;
  const deckPos = g.deckPos + 1;
  if (deckPos >= deck.length) deck = extendDeck(deck, g.seed);
  return { ...g, deck, deckPos };
}

/** The team guessed it (success) or did not. Awards the chosen prompt's points and moves on. */
export function judge(g: ActGame, success: boolean): ActGame {
  if (g.phase !== 'card' || !g.choice || g.performer === null) return g;
  const ti = currentTeamIndex(g);
  const points = success ? pointsFor(g.choice) : 0;
  const record: TurnRecord = {
    round: currentRound(g),
    team: ti,
    player: g.performer,
    cardId: currentCard(g).id,
    level: g.choice,
    points,
  };
  const turn = g.turn + 1;
  let deck = g.deck;
  const deckPos = g.deckPos + 1;
  if (deckPos >= deck.length) deck = extendDeck(deck, g.seed);
  return {
    ...g,
    teams: g.teams.map((t, i) => (i === ti ? { ...t, score: t.score + points } : t)),
    history: [...g.history, record],
    turn,
    deck,
    deckPos,
    choice: null,
    performer: null,
    phase: turn >= totalTurns(g) ? 'finished' : 'spin',
  };
}

/** Undo the last judgement (fixes a mis-tap). Restores the card and the choice. */
export function undo(g: ActGame): ActGame {
  const last = g.history[g.history.length - 1];
  if (!last || (g.phase !== 'spin' && g.phase !== 'finished')) return g;
  return {
    ...g,
    teams: g.teams.map((t, i) => (i === last.team ? { ...t, score: t.score - last.points } : t)),
    history: g.history.slice(0, -1),
    turn: g.turn - 1,
    deckPos: g.deckPos - 1,
    choice: last.level,
    performer: last.player,
    phase: 'card',
  };
}

export function winners(g: ActGame): Team[] {
  const top = Math.max(...g.teams.map((t) => t.score));
  return g.teams.filter((t) => t.score === top);
}

export interface PlayerStat {
  team: number;
  name: string;
  points: number;
  turns: number;
}

/** Per-player points, for the "star performer" line on the results screen. */
export function playerStats(g: ActGame): PlayerStat[] {
  const stats = new Map<string, PlayerStat>();
  for (const h of g.history) {
    const key = `${h.team}:${h.player}`;
    const s = stats.get(key) ?? { team: h.team, name: g.teams[h.team].players[h.player], points: 0, turns: 0 };
    s.points += h.points;
    s.turns += 1;
    stats.set(key, s);
  }
  return [...stats.values()].sort((a, b) => b.points - a.points);
}

// ---- session-only persistence (cleared when the tab closes or the game ends) ----

const KEY = 'actitout.session.v1';

export function saveGame(g: ActGame | null): void {
  try {
    if (g) window.sessionStorage.setItem(KEY, JSON.stringify(g));
    else window.sessionStorage.removeItem(KEY);
  } catch {
    /* ignore */
  }
}

export function loadGame(): ActGame | null {
  try {
    const raw = window.sessionStorage.getItem(KEY);
    if (!raw) return null;
    const g = JSON.parse(raw) as ActGame;
    const valid =
      Array.isArray(g.teams) && g.teams.length >= LIMITS.minTeams && Array.isArray(g.deck) &&
      g.deck.every((i) => CARDS[i]) && typeof g.turn === 'number';
    return valid ? g : null;
  } catch {
    return null;
  }
}
