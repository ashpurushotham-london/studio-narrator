export type Phase =
  | 'lobby'
  | 'intro'
  | 'discuss1'
  | 'discuss2'
  | 'guess'
  | 'verdict'
  | 'reveal'
  | 'awards'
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
  votes: number; // category votes received (all categories)
  funny: number; // votes received in the "funniest" categories
  stuck: number; // rounds the others agreed they played their secret
  missions: number; // secret missions pulled off unnoticed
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
  gained: Record<string, number>; // playerId -> points this round
  plan: boolean;
  verdicts: Record<string, { yes: number; total: number }>; // did they play their secret?
  missions: ResultMission[];
}

export interface AwardResult {
  categories: { id: string; label: string; winners: string[]; tally: Record<string, number> }[];
}

export type MissionOutcome = 'success' | 'caught' | 'denied' | 'skipped';

export interface ResultMission {
  performerId: string;
  targetId: string;
  text: string;
  outcome: MissionOutcome;
  caughtBy: string[];
}

export interface Mission {
  id: string;
  performerId: string;
  targetId: string;
  text: string; // shown to the performer
  question: string; // asked to the target afterwards
  popAt: number; // when the pop-up appears
  popped: boolean;
  status: 'new' | 'skipped';
  answer: boolean | null; // the target's reply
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
  missions: Mission[];
  accusations: Record<string, string>; // accuser -> suspect
  sirens: number; // how many times someone has raised the alarm this round (everyone hears it)
  verdicts: Record<string, Record<string, boolean>>; // judge -> player -> played their secret?
  verdictDone: Record<string, boolean>;
  guessDone: Record<string, boolean>;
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
  awardVotes: Record<string, Record<string, string>>; // voter -> category -> player
  awardDone: Record<string, boolean>;
  awardResult: AwardResult | null;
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
  | { type: 'guesses'; guesses: Record<string, string> }
  | { type: 'awardVotes'; votes: Record<string, string> }
  | { type: 'plan'; value: boolean }
  | { type: 'mission'; status: 'skipped' }
  | { type: 'accuse'; suspectId: string }
  | { type: 'verdict'; verdicts: Record<string, boolean>; answers: Record<string, boolean> }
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
  myGuesses: Record<string, string>;
  myVerdicts: Record<string, boolean>;
  secrets: { playerId: string; title: string; how: string }[] | null; // from the verdict step on
  mission: { text: string; status: 'new' | 'skipped' } | null; // yours, once it has popped up
  sirens: number; // rises each time anyone spots a sneak; clients play the siren when it changes
  canAccuse: boolean;
  myAccusation: string | null;
  questions: { missionId: string; question: string; answer: boolean | null }[]; // missions aimed at you
  needsVerdict: boolean; // do you have anything to answer in the verdict step?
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
  awardCategories: { id: string; label: string }[];
  myAwardVotes: Record<string, string>;
  awardResult: AwardResult | null;
}

export const MIN_PLAYERS = 1;
export const MAX_PLAYERS = 10;
export const AVATARS = ['🦊', '🐙', '🦄', '🐸', '🐼', '🦉', '🐯', '🐳', '🦖', '🐝'];
