export type CardKind = 'turbo' | 'reverse' | 'shield' | 'invincible' | 'rain' | 'swap' | 'miss1' | 'miss2' | 'marsh' | 'flood';

export interface CardInfo {
  kind: CardKind;
  name: string;
  /** Short label for the small card tiles. */
  short: string;
  icon: string;
  /** Who it is played on. */
  target: 'self' | 'other';
  rule: string;
  /** How many are in the (placeholder) 40-card deck. */
  count: number;
}

export const CARDS: Record<CardKind, CardInfo> = {
  turbo: { kind: 'turbo', short: 'Turbo 10', name: 'Turbo 10', icon: '⚡', target: 'self', count: 9, rule: 'Add 10 steps to the roll you just made.' },
  reverse: { kind: 'reverse', short: 'Reverse 10', name: 'Reverse 10', icon: '↩️', target: 'other', count: 4, rule: 'An opponent retraces the 10 spaces they most recently travelled.' },
  shield: { kind: 'shield', short: 'Shield 2', name: 'Shield 2', icon: '🛡️', target: 'self', count: 4, rule: 'For the next 2 chances of other players, no car or bus can hit you, and you drive straight through roadblocks.' },
  invincible: { kind: 'invincible', short: 'Invincible', name: 'Invincible', icon: '✨', target: 'self', count: 2, rule: 'For the next 2 chances of other players, you are safe from hits and power cards, and you drive straight through roadblocks.' },
  rain: { kind: 'rain', short: 'Rain Pain', name: 'Rain Pain', icon: '🌧️', target: 'other', count: 4, rule: 'An opponent moves half their next roll, rounded up.' },
  swap: { kind: 'swap', short: 'Swap', name: 'Position Swap', icon: '🔄', target: 'other', count: 3, rule: 'Swap places with an opponent. Both of you must be on the outer ring (and not on a start space), or the card is lost. The player who jumps ahead is credited with those spaces on the outer ring; the player sent back loses them.' },
  miss1: { kind: 'miss1', short: 'Miss 1', name: 'Traffic Miss 1', icon: '🚦', target: 'other', count: 3, rule: 'An opponent skips their next chance.' },
  miss2: { kind: 'miss2', short: 'Miss 2', name: 'Traffic Miss 2', icon: '🚧', target: 'other', count: 2, rule: 'An opponent skips their next two chances.' },
  marsh: { kind: 'marsh', short: 'Marsh', name: 'Marsh Attack', icon: '🌾', target: 'other', count: 5, rule: 'On a player in the farmland: their sector turns to marsh. They skip a chance or, if walking, take the footpath.' },
  flood: { kind: 'flood', short: 'Flood', name: 'Flood Attack', icon: '🌊', target: 'other', count: 4, rule: 'On a player between the inner ring and the Core: that road floods. They skip a chance or, if walking, stay out of the Core this turn.' },
};

export const CARD_KINDS = Object.keys(CARDS) as CardKind[];
export const DECK_SIZE = CARD_KINDS.reduce((n, k) => n + CARDS[k].count, 0);
