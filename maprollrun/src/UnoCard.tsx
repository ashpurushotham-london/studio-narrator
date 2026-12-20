import { CARDS, type CardKind } from './shared/cards';

/** How each power card looks: a portrait card in its own colour, like an Uno card. */
const LOOK: Record<CardKind, { bg: string; edge: string; label: string; value: string }> = {
  turbo: { bg: '#f7b500', edge: '#b37d00', label: 'Turbo', value: '10' },
  reverse: { bg: '#1fa9a0', edge: '#0f6f69', label: 'Reverse', value: '10' },
  shield: { bg: '#2f6fe4', edge: '#1b4399', label: 'Shield', value: '2' },
  invincible: { bg: '#d9433b', edge: '#8f2521', label: 'Invincible', value: '2' },
  rain: { bg: '#8a4fd6', edge: '#55299a', label: 'Rain Pain', value: '½' },
  miss1: { bg: '#f28a1c', edge: '#a85a08', label: 'Miss', value: '1' },
  miss2: { bg: '#e8661d', edge: '#9c3e08', label: 'Miss', value: '2' },
  marsh: { bg: '#5a9a3b', edge: '#386622', label: 'Marsh', value: '!' },
  flood: { bg: '#1c9bd1', edge: '#0f6590', label: 'Flood', value: '!' },
};

export function UnoCard({ kind, className = '' }: { kind: CardKind; className?: string }) {
  const l = LOOK[kind], icon = CARDS[kind].icon;
  // long names get a smaller type so every name fits on one line across the card
  const size = Math.min(17.5, 86 / (l.label.length * 0.62));
  return (
    <span className={`uno ${className}`} style={{ ['--c' as string]: l.bg, ['--e' as string]: l.edge } as React.CSSProperties} aria-hidden>
      <i className="u-val">{l.value}</i>
      <span className="u-oval"><b>{icon}</b></span>
      <span className="u-name" style={{ fontSize: `${size.toFixed(1)}cqw` }}>{l.label}</span>
    </span>
  );
}
