import type { CardKind } from './cards';
import type { Transport } from './board';

export type Phase = 'lobby' | 'playing' | 'finished';
export type Mode = 'first' | 'top3';
export type Stage = 'start' | 'rolled';

export interface Snapshot { space: string; outer: number; half: boolean; lap: boolean }

/** A neutral roadblock vehicle parked on the outer ring. Cars and buses that run into it slide back; walkers just walk past. */
export interface Blocker { id: number; space: string; since: number; gen: number; leaving?: number }
export interface BlockerView { id: number; space: string; gen: number; leaving: boolean }

export interface Pending { kind: 'marsh' | 'flood'; sector: number }

export interface Player {
  id: string;
  token: string;
  name: string;
  color: number;
  spoke: number; // the spoke this player starts on and owns
  transport: Transport;
  space: string;
  trail: Snapshot[]; // most recent first
  outer: number; // outer-ring steps driven this lap
  half: boolean; // portals are open
  lap: boolean;
  keyPortal: number; // where this player's access key is hidden (secret)
  hasKey: boolean;
  visited: number[];
  hand: CardKind[];
  skip: number;
  repair: boolean;
  dmg: number; // a bus that has taken one car hit: the next one sends it to repair
  rain: boolean;
  shield: { kind: 'shield' | 'invincible' } | null; // lasts until the owner's own next turn
  pending: Pending | null;
  footpathOnly: number | null; // this turn the walker avoids the sector marsh
  noCore: boolean; // this turn the Core is flooded
  finishedRank: number | null;
  out: boolean; // left the game
  lastSeen: number;
  /** played by the game itself: no phone, takes its turn when the room is polled */
  bot?: boolean;
}

export interface Turn {
  playerId: string;
  stage: Stage;
  swapped: boolean;
  cardPlayed: boolean;
  roll: { dice: number[]; base: number; steps: number; halved?: boolean; pick?: 'high' | 'low' } | null; // a bus rolls two dice and takes one of them (pick)
  turbo: number;
  /** the whole roll is more than the Core needs: the piece stays put, but a card can still be played */
  tooBig?: { need: number; steps: number } | null;
  tooBigSaid?: boolean;
  /** the route a drawn line was matched to (checked against the rules), waiting for the move */
  traced?: Plan | null;
  /** every way a drawn line could be finished (one means the game went ahead with it) */
  tracedOptions?: Plan[];
  tracedInfo?: { drawn: number; total: number } | null;
  /** a card played this turn whose effect lands on the board only when the player moves (its rules effect already counts) */
  held?: Held;
}

/** How a player looks to everyone else until a held card lands. */
export type Look = Pick<PublicPlayer, 'transport' | 'space' | 'lap' | 'half' | 'skip' | 'repair' | 'shield' | 'rain' | 'pending'>;
export interface Held {
  card: CardKind;
  to?: string;
  /** the card's event and log lines, sent when the player moves (or the turn ends) */
  event: Omit<GameEvent, 'n'> | null;
  logs: string[];
  /** the players it changed, as they looked before the card */
  looks: Record<string, Look>;
}

export interface GameEvent {
  n: number;
  type: 'hit' | 'dent' | 'bump' | 'card' | 'portal' | 'roll' | 'pick' | 'move' | 'finish' | 'toobig' | 'stuck' | 'pass';
  by: string; // player id who did it
  to?: string; // player id it happened to
  card?: CardKind;
  at?: string; // space where it happened
  effect?: 'ok' | 'blocked' | 'lost';
  dice?: number[]; // roll
  need?: number; // toobig: the exact roll the Core needs
  steps?: number; // move: spaces travelled
  transport?: Transport; // move: how they travelled
  portal?: number; // portal opened
  found?: boolean; // the access key was in that portal
  path?: string[]; // move: the spaces driven, portal visits as P<j>; bump and reverse: the spaces slid back through, in order
  turbo?: boolean; // move: the roll carried a Turbo 10
  from?: string; // move: the space the piece started on
  text: string;
}

export interface Room {
  code: string;
  version: number;
  createdAt: number;
  updatedAt: number;
  phase: Phase;
  mode: Mode;
  hostId: string;
  S: number;
  players: Player[];
  deck: CardKind[];
  discard: CardKind[];
  turn: Turn | null;
  finished: string[];
  log: { n: number; text: string }[];
  logN: number;
  events?: GameEvent[];
  eventN?: number;
  blockers?: Blocker[];
  spent?: Record<number, string>; // portal index -> id of the player whose access key was found there
}

export interface Plan {
  path: string[]; // space ids, with P<j> entries for portal visits
  dest: string;
  portals: number[];
  blocked?: boolean; // the move ends early because the remaining steps could not pay for a hit
  steps: number;
  outer?: number; // outer-ring steps driven after this move
  lap?: boolean; // lap done after this move
  rest?: number; // rough steps still needed to reach the Core after this move (lower is better)
  kind?: 'core' | 'outer' | 'inner' | 'spoke' | 'footpath'; // what sort of road the move ends on
  top?: boolean; // one of the few likeliest choices, shown first
  stopsAtPortal?: number; // ends beside this portal because the roll cannot pay for opening it; open it next turn
  stopShort?: 'roadblock' | 'core' | 'bus'; // the move ends early on purpose: just before a roadblock, or at the Core's door when the roll is too big to go in
  bump?: boolean; // the move runs into a roadblock: the rest of the roll is lost and the mover slides back
  bounceTo?: string; // where the mover ends up after sliding back
  dents?: string; // the bus this move hits once and stops behind (the plan's last path item is that bus's space)
  hits?: string[]; // names of the players this move hits on the way (a car or bus passing or landing on them)
}

export type Action =
  | { type: 'setMode'; mode: Mode }
  | { type: 'start' }
  | { type: 'swap'; transport: Transport }
  | { type: 'resolve'; choice: 'skip' | 'go' }
  | { type: 'roll' }
  | { type: 'pick'; which: 'high' | 'low' }
  | { type: 'card'; index: number; target?: string }
  | { type: 'move'; path: string[] }
  | { type: 'trace'; points: [number, number][] }
  | { type: 'addBot' }
  | { type: 'removeBot'; id: string }
  | { type: 'rematch' }
  | { type: 'leave' };

export interface PublicPlayer {
  id: string;
  name: string;
  color: number;
  spoke: number;
  transport: Transport;
  space: string;
  hasKey: boolean;
  lap: boolean;
  half: boolean;
  cards: number;
  skip: number;
  repair: boolean;
  dented: boolean; // a bus with one car hit on it
  shield: 'shield' | 'invincible' | null;
  rain: boolean;
  pending: 'marsh' | 'flood' | null;
  finishedRank: number | null;
  out: boolean;
  away: boolean;
  bot: boolean;
}

export interface View {
  code: string;
  version: number;
  now: number;
  phase: Phase;
  mode: Mode;
  hostId: string;
  youId: string;
  S: number;
  players: PublicPlayer[];
  you: {
    hand: CardKind[];
    spoke: number;
    portals: number[]; // portals that open for you, in lap order
    visited: number[];
    keyFound: boolean;
    unlocked: boolean;
    outerNeeded: number;
    outer: number;
  };
  turn: (Omit<Turn, 'held'> & { pendingCard?: { card: CardKind; to?: string } }) | null;
  plans: Plan[];
  /** the legal route the player's drawn line was matched to, if any */
  trace: Plan | null;
  /** more than one way to finish a short line: the player picks */
  traceOptions: Plan[];
  /** how many of the rolled steps the line covered */
  traceInfo: { drawn: number; total: number } | null;
  targets: Record<number, string[]>; // card index -> players it can be played on
  cardWarn: Record<number, string>; // card index -> why playing it now would only waste it
  /** a bus's two different dice: which one is used, and whether each could be played (not more than the Core needs) */
  dieChoice: { pick: 'high' | 'low'; high: number; low: number; highOk: boolean; lowOk: boolean } | null;
  canSwap: Transport[];
  deckCount: number;
  finished: string[];
  log: { n: number; text: string }[];
  events: GameEvent[];
  blockers: BlockerView[];
  spent: { portal: number; by: string }[]; // portals whose key has been taken, with the finder
}
