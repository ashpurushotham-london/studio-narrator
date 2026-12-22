export type CardKind = 'turbo' | 'reverse' | 'shield' | 'invincible' | 'rain' | 'skip' | 'marsh' | 'flood';

export interface CardInfo {
  kind: CardKind;
  name: string;
  /** Short label for the small card tiles. */
  short: string;
  icon: string;
  /** Who it is played on. */
  target: 'self' | 'other';
  rule: string;
  /** How many are in the (placeholder) deck. */
  count: number;
}

export const CARDS: Record<CardKind, CardInfo> = {
  turbo: { kind: 'turbo', short: 'Turbo 10', name: 'Turbo 10', icon: '⚡', target: 'self', count: 10, rule: 'Add 10 steps to the roll you just made.' },
  reverse: { kind: 'reverse', short: 'Reverse 10', name: 'Reverse 10', icon: '↩️', target: 'other', count: 6, rule: 'An opponent retraces the 10 spaces they most recently travelled.' },
  shield: { kind: 'shield', short: 'Shield', name: 'Shield', icon: '🛡️', target: 'self', count: 5, rule: 'Until your own next turn, no car or bus can hit you, and you drive straight through roadblocks.' },
  invincible: { kind: 'invincible', short: 'Invincible', name: 'Invincible', icon: '✨', target: 'self', count: 4, rule: 'Until your own next turn, you are safe from hits and power cards, and you drive straight through roadblocks.' },
  rain: { kind: 'rain', short: 'Rain Pain', name: 'Rain Pain', icon: '🌧️', target: 'other', count: 6, rule: 'An opponent moves half their next roll, rounded up.' },
  skip: { kind: 'skip', short: 'Skip', name: 'Skip', icon: '⏭️', target: 'other', count: 5, rule: 'An opponent skips their next chance.' },
  marsh: { kind: 'marsh', short: 'Marsh', name: 'Marsh Attack', icon: '🌾', target: 'other', count: 2, rule: 'On a player in the farmland: their sector turns to marsh. They skip a chance or, if walking, take the footpath.' },
  flood: { kind: 'flood', short: 'Flood', name: 'Flood Attack', icon: '🌊', target: 'other', count: 2, rule: 'On a player between the inner ring and the Core: that road floods. They skip a chance or, if walking, stay out of the Core this turn.' },
};

export const CARD_KINDS = Object.keys(CARDS) as CardKind[];
export const DECK_SIZE = CARD_KINDS.reduce((n, k) => n + CARDS[k].count, 0);
