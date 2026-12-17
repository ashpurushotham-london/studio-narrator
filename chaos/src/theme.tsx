import type { ReactNode } from 'react';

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

/** Colours, faint scenery and the page background for the chosen world. */
export function ThemeRoot({ conceptId, children }: { conceptId: string | null; children: ReactNode }) {
  const t = conceptId ? THEMES[conceptId] : undefined;
  return (
    <div className="relative min-h-dvh overflow-x-hidden">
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
