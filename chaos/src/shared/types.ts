export type Phase =
  | 'lobby'
  | 'intro'
  | 'discuss1'
  | 'discuss2'
  | 'guess'
  | 'vote'
  | 'reveal'
  | 'final';

export type RoundKind = 'secret' | 'scenario' | 'hybrid';
export type Pace = 'quick' | 'standard' | 'chatty';

export interface Settings {
  pace: Pace;
  rounds: 2 | 3;
  easy?: boolean; // easy mode: show ready-made ideas for every prompt
}

export interface Stats {
  guessesRight: number; // correct guesses this player made
  caught: number; // times others guessed this player's secret correctly
  votes: number; // category votes received
  stuck: number; // rounds they said they stuck to their secret
}

export interface PlayerState {
  id: string;
  name: string;
  avatar: number;
  token: string;
  joinedAt: number;
  lastSeen: number;
  score: number;
  stats: Stats;
}

export interface Assignment {
  id: string;
  title: string;
  how: string;
  example: string;
}

export interface RoundResult {
  reveal: { playerId: string; title: string; how: string; guessedBy: string[] }[];
  tallies: Record<string, Record<string, number>>; // category -> playerId -> votes
  winners: Record<string, string[]>; // category -> winning player ids
  gained: Record<string, number>; // playerId -> points this round
  plan: boolean;
}

export interface Round {
  kind: RoundKind;
  promptId: string;
  prompt: string;
  twist: string;
  example: string;
  twistNote: string;
  assignments: Record<string, Assignment>;
  ready: Record<string, boolean>;
  guesses: Record<string, Record<string, string>>;
  selfChecks: Record<string, boolean>;
  guessDone: Record<string, boolean>;
  votes: Record<string, Record<string, string>>;
  voteDone: Record<string, boolean>;
  plan: boolean;
  result: RoundResult | null;
}

export interface Room {
  code: string;
  version: number;
  createdAt: number;
  updatedAt: number;
  hostId: string;
  phase: Phase;
  conceptId: string | null;
  settings: Settings;
  players: PlayerState[];
  roundIndex: number;
  kinds: RoundKind[];
  rounds: Round[];
  used: string[];
  groupPlans: number;
  phaseStartedAt: number;
  phaseEndsAt: number | null;
}

export type Action =
  | { type: 'setConcept'; conceptId: string }
  | { type: 'setSettings'; pace?: Pace; rounds?: 2 | 3; easy?: boolean }
  | { type: 'kick'; targetId: string }
  | { type: 'leave' }
  | { type: 'start' }
  | { type: 'ready' }
  | { type: 'guesses'; guesses: Record<string, string>; selfCheck: boolean }
  | { type: 'votes'; votes: Record<string, string> }
  | { type: 'plan'; value: boolean }
  | { type: 'reroll' }
  | { type: 'next' }
  | { type: 'again' };

// ---------- what a client is allowed to see ----------

export interface ViewPlayer {
  id: string;
  name: string;
  avatar: number;
  score: number;
  connected: boolean;
  isHost: boolean;
  done: boolean; // ready / submitted for the current phase
}

export interface Award {
  id: string;
  title: string;
  blurb: string;
  playerIds: string[];
  value: number;
}

export interface ViewRound {
  kind: RoundKind;
  prompt: string;
  twist: string | null; // null until it has been revealed
  twistNote: string | null;
  ideas: { emoji: string; text: string }[] | null; // easy mode only
  example: string; // a sample answer for the prompt
  mine: { title: string; how: string; example: string };
  options: { id: string; title: string; how: string }[]; // guessable secrets (not your own)
  categories: { id: string; label: string }[];
  myGuesses: Record<string, string>;
  mySelfCheck: boolean | null;
  myVotes: Record<string, string>;
  plan: boolean;
  result: RoundResult | null;
}

export interface View {
  code: string;
  version: number;
  now: number;
  youId: string;
  hostId: string;
  phase: Phase;
  conceptId: string | null;
  settings: Settings;
  players: ViewPlayer[];
  roundIndex: number;
  totalRounds: number;
  kinds: RoundKind[];
  round: ViewRound | null;
  phaseStartedAt: number;
  phaseEndsAt: number | null;
  groupPlans: number;
  awards: Award[] | null;
}

export const MIN_PLAYERS = 2;
export const MAX_PLAYERS = 10;
export const AVATARS = ['🦊', '🐙', '🦄', '🐸', '🐼', '🦉', '🐯', '🐳', '🦖', '🐝'];
