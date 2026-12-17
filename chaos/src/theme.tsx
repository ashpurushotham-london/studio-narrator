import type { CSSProperties, ReactNode } from 'react';

export interface Theme {
  id: string;
  place: string;
  sub: string; // what the world is, shown under the place name
  tint: 'teal' | 'sun' | 'coral';
  emoji: string;
  scatter: string[];
  stages: Record<'intro' | 'discuss1' | 'twist' | 'guess' | 'verdict', string>;
}

/** Each game world gets its own colours, scenery and wording. */
export const THEMES: Record<string, Theme> = {
  town: {
    id: 'town',
    place: 'Wobbleford',
    sub: 'the weird town',
    tint: 'teal',
    emoji: '🏘️',
    scatter: ['🧜‍♀️', '🕰️', '🐸', '🍄', '🌙', '🧀', '🦆', '🎪', '🍪', '👻', '🦔', '🫧'],
    stages: {
      intro: 'Gathering at the town hall',
      discuss1: 'Town meeting in session',
      twist: 'Wobbleford is in uproar!',
      guess: 'Spot the oddballs',
      verdict: 'Town hall verdict',
    },
  },
  office: {
    id: 'office',
    place: 'Bumble & Pip Ltd',
    sub: 'the chaotic office',
    tint: 'sun',
    emoji: '🏢',
    scatter: ['📎', '☕', '🖨️', '📊', '🗂️', '🪴', '📌', '💼', '🖇️', '📆', '🗑️', '✏️'],
    stages: {
      intro: 'Waiting for the meeting to start',
      discuss1: 'Meeting in progress',
      twist: 'Urgent memo from management!',
      guess: 'Performance review',
      verdict: 'Feedback session',
    },
  },
  holiday: {
    id: 'holiday',
    place: 'Holiday Havoc',
    sub: 'the holiday gone wrong',
    tint: 'coral',
    emoji: '🏖️',
    scatter: ['🌴', '🍹', '🕶️', '🧳', '🐚', '☀️', '🏄', '🍦', '🦀', '⛵', '🍉', '🛟'],
    stages: {
      intro: 'Boarding now',
      discuss1: 'Poolside planning',
      twist: 'Travel disruption!',
      guess: 'Who is who on holiday?',
      verdict: 'Holiday verdict',
    },
  },
};

// Kept below the header (round, timer, status line) so nothing sits behind text there.
const SPOTS: [number, number, number, number][] = [
  [5, 36, 34, -12], [86, 40, 30, 14], [10, 50, 28, 10], [88, 56, 36, -8], [4, 64, 32, -14], [90, 70, 28, 12],
  [8, 80, 36, 8], [84, 84, 32, -10], [44, 76, 30, 12], [50, 90, 26, -6], [26, 90, 28, -12], [70, 92, 30, 10],
];

/** One brand colour per world: teal = Wobbleford, yellow = the office, coral = the holiday. */
export function worldVars(conceptId: string | null): CSSProperties | undefined {
  const t = themeOf(conceptId);
  if (!t) return undefined;
  return { '--world': `var(--color-${t.tint})`, '--world-soft': `var(--color-${t.tint}-soft)`, '--world-ink': t.tint === 'sun' ? 'var(--color-ink)' : '#fff' } as CSSProperties;
}

/** Colours, faint scenery and the page background for the chosen world. */
export function ThemeRoot({ conceptId, children }: { conceptId: string | null; children: ReactNode }) {
  const t = conceptId ? THEMES[conceptId] : undefined;
  return (
    <div className="relative min-h-dvh overflow-x-hidden" style={{ ...worldVars(conceptId), ...(t ? { backgroundColor: 'color-mix(in srgb, var(--world-soft) 40%, var(--color-cream))' } : {}) }}>
      {t && (
        <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden" aria-hidden>
          {t.scatter.map((e, i) => {
            const [l, tp, size, rot] = SPOTS[i % SPOTS.length];
            return (
              <span key={i} className="drift absolute opacity-[0.26]" style={{ left: `${l}%`, top: `${tp}%`, fontSize: size, rotate: `${rot}deg`, animationDelay: `${i * -0.9}s` }}>
                {e}
              </span>
            );
          })}
        </div>
      )}
      {children}
    </div>
  );
}

export function themeOf(conceptId: string | null): Theme | undefined {
  return conceptId ? THEMES[conceptId] : undefined;
}

/** A little animated strip for each world, shown with its description. */
export function WorldScene({ conceptId }: { conceptId: string | null }) {
  const items: Record<string, { e: string; cls: string; left?: string; delay?: string }[]> = {
    town: [
      { e: '🕰️', cls: 'a-swing', left: '6%' },
      { e: '👻', cls: 'a-float', left: '28%' },
      { e: '🐸', cls: 'a-hop', left: '50%' },
      { e: '🧜‍♀️', cls: 'a-swim', delay: '0s' },
      { e: '🍄', cls: 'a-float', left: '88%', delay: '-1.2s' },
    ],
    office: [
      { e: '☕', cls: 'a-pulse', left: '8%' },
      { e: '♨️', cls: 'a-steam', left: '9%' },
      { e: '📎', cls: 'a-fall', left: '36%' },
      { e: '📊', cls: 'a-pulse', left: '60%', delay: '-0.8s' },
      { e: '📌', cls: 'a-fall', left: '78%', delay: '-1.5s' },
      { e: '🪴', cls: 'a-sway', left: '90%' },
    ],
    holiday: [
      { e: '☀️', cls: 'a-spin', left: '6%' },
      { e: '🌴', cls: 'a-sway', left: '30%' },
      { e: '⛵', cls: 'a-sail' },
      { e: '🏄', cls: 'a-bob', left: '68%' },
      { e: '🌊', cls: 'a-bob', left: '82%', delay: '-1s' },
    ],
  };
  const list = conceptId ? items[conceptId] : undefined;
  if (!list) return null;
  return (
    <div className="relative my-2 h-14 overflow-hidden rounded-xl bg-white/60" aria-hidden data-testid="world-scene">
      {list.map((it, i) => (
        <span key={i} className={`absolute bottom-1 text-3xl ${it.cls}`} style={{ left: it.left, animationDelay: it.delay }}>
          {it.e}
        </span>
      ))}
    </div>
  );
}
