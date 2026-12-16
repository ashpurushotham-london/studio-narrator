import type { CSSProperties, ReactNode } from 'react';

export interface Theme {
  id: string;
  place: string;
  emoji: string;
  vars: Record<string, string>;
  scatter: string[];
  stages: Record<'intro' | 'discuss1' | 'twist' | 'guess' | 'verdict', string>;
}

/** Each game world gets its own colours, scenery and wording. */
export const THEMES: Record<string, Theme> = {
  town: {
    id: 'town',
    place: 'Wobbleford',
    emoji: '🏘️',
    vars: {
      '--color-cream': '#f5eeff',
      '--color-ink': '#2a1a4d',
      '--color-coral': '#ff4f9a',
      '--color-sun': '#c6ee3f',
      '--color-teal': '#7c4dff',
      '--color-coral-soft': '#ffdcec',
      '--color-sun-soft': '#f0fbc4',
      '--color-teal-soft': '#e3d8ff',
    },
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
    emoji: '🏢',
    vars: {
      '--color-cream': '#eaf3ff',
      '--color-ink': '#12294d',
      '--color-coral': '#ff6a3d',
      '--color-sun': '#ffe14d',
      '--color-teal': '#2f80ed',
      '--color-coral-soft': '#ffe0d4',
      '--color-sun-soft': '#fff5b0',
      '--color-teal-soft': '#d6e7ff',
    },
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
    emoji: '🏖️',
    vars: {
      '--color-cream': '#fff0d2',
      '--color-ink': '#0f3a4a',
      '--color-coral': '#ff6048',
      '--color-sun': '#ffc52e',
      '--color-teal': '#009fb0',
      '--color-coral-soft': '#ffdad0',
      '--color-sun-soft': '#ffecae',
      '--color-teal-soft': '#c8eff2',
    },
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

const SPOTS: [number, number, number, number][] = [
  [6, 10, 34, -12], [82, 8, 30, 14], [14, 30, 28, 10], [88, 33, 36, -8], [4, 52, 32, -14], [90, 58, 28, 12],
  [10, 74, 36, 8], [84, 80, 32, -10], [44, 88, 30, 12], [52, 6, 26, -6], [28, 92, 28, -12], [70, 94, 30, 10],
];

/** Colours, faint scenery and the page background for the chosen world. */
export function ThemeRoot({ conceptId, children }: { conceptId: string | null; children: ReactNode }) {
  const t = conceptId ? THEMES[conceptId] : undefined;
  return (
    <div className="relative min-h-dvh overflow-x-hidden bg-cream text-ink" style={t?.vars as CSSProperties}>
      {t && (
        <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden" aria-hidden>
          {t.scatter.map((e, i) => {
            const [l, tp, size, rot] = SPOTS[i % SPOTS.length];
            return (
              <span key={i} className="absolute opacity-[0.26]" style={{ left: `${l}%`, top: `${tp}%`, fontSize: size, transform: `rotate(${rot}deg)` }}>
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

const S = { stroke: 'var(--color-ink)', strokeWidth: 2.5, strokeLinejoin: 'round' as const, strokeLinecap: 'round' as const };

/** A little scene that sits along the top of the play screen. */
export function Scene({ conceptId }: { conceptId: string | null }) {
  const art = conceptId === 'town' ? <Town /> : conceptId === 'office' ? <Office /> : conceptId === 'holiday' ? <Holiday /> : null;
  if (!art) return null;
  return (
    <svg viewBox="0 0 390 56" className="-mx-1 block h-14 w-[calc(100%+0.5rem)]" preserveAspectRatio="xMidYMax slice" aria-hidden>
      {art}
    </svg>
  );
}

function Town() {
  return (
    <g {...S}>
      <circle cx="338" cy="16" r="9" fill="var(--color-sun)" />
      <circle cx="342" cy="13" r="8" fill="var(--color-cream)" stroke="none" />
      <path d="M0 52 Q40 40 90 50 T200 50 T300 48 T390 50 V56 H0Z" fill="var(--color-teal)" />
      <path d="M16 50 V30 L28 20 L42 31 V50Z" fill="var(--color-coral)" transform="rotate(-4 28 50)" />
      <rect x="25" y="38" width="8" height="12" fill="var(--color-sun)" transform="rotate(-4 28 50)" />
      <path d="M58 50 V14 L68 4 L78 14 V50Z" fill="var(--color-sun)" transform="rotate(5 68 50)" />
      <circle cx="68" cy="22" r="5.5" fill="#fff" transform="rotate(5 68 50)" />
      <text x="68" y="25" fontSize="7" fontWeight="800" textAnchor="middle" fill="var(--color-ink)" stroke="none" transform="rotate(5 68 50)">13</text>
      <path d="M96 50 V34 Q96 24 108 24 Q120 24 120 34 V50Z" fill="var(--color-teal-soft)" />
      <path d="M150 50 V26 L163 14 L176 26 V50Z" fill="var(--color-coral)" transform="rotate(-6 163 50)" />
      <rect x="160" y="34" width="7" height="16" fill="var(--color-ink)" transform="rotate(-6 163 50)" />
      <path d="M196 50 V30 H224 V50Z" fill="var(--color-sun)" />
      <path d="M192 30 L210 16 L228 30Z" fill="var(--color-teal)" transform="rotate(3 210 30)" />
      <rect x="232" y="22" width="14" height="28" rx="3" fill="var(--color-coral-soft)" transform="rotate(7 239 50)" />
      <path d="M262 50 V32 L276 22 L290 32 V50Z" fill="var(--color-teal-soft)" transform="rotate(-3 276 50)" />
    </g>
  );
}

function Office() {
  const windows = (x: number, y: number, cols: number, rows: number) =>
    Array.from({ length: cols * rows }, (_, i) => (
      <rect key={`${x}${y}${i}`} x={x + (i % cols) * 8} y={y + Math.floor(i / cols) * 9} width="4.5" height="5" fill="var(--color-sun)" stroke="none" />
    ));
  return (
    <g {...S}>
      <rect x="14" y="26" width="42" height="26" fill="var(--color-teal-soft)" />
      {windows(20, 31, 4, 2)}
      <rect x="66" y="8" width="38" height="44" fill="var(--color-teal)" />
      {windows(72, 14, 4, 4)}
      <line x1="85" y1="8" x2="85" y2="1" />
      <rect x="114" y="20" width="44" height="32" fill="var(--color-coral)" />
      {windows(121, 26, 4, 2)}
      <rect x="168" y="12" width="36" height="40" fill="var(--color-teal-soft)" />
      {windows(174, 18, 3, 3)}
      <rect x="214" y="24" width="44" height="28" fill="var(--color-teal)" />
      {windows(221, 29, 4, 2)}
      <rect x="268" y="4" width="34" height="48" fill="var(--color-coral-soft)" />
      {windows(274, 10, 3, 4)}
      <rect x="312" y="30" width="26" height="22" fill="var(--color-sun-soft)" />
      <path d="M356 52 V42 H372 V52Z" fill="var(--color-coral)" />
      <path d="M364 42 Q352 36 354 28 Q362 32 364 42 Q366 30 376 28 Q376 36 364 42Z" fill="var(--color-teal)" />
      <line x1="0" y1="52" x2="390" y2="52" />
    </g>
  );
}

function Holiday() {
  return (
    <g {...S}>
      <circle cx="40" cy="22" r="13" fill="var(--color-sun)" />
      {[0, 45, 90, 135, 180, 225, 270, 315].map((a) => (
        <line key={a} x1="40" y1="22" x2="40" y2="3" transform={`rotate(${a} 40 22)`} strokeWidth="0" />
      ))}
      <path d="M120 52 Q126 30 134 16" fill="none" strokeWidth="4" />
      <path d="M134 16 Q116 8 106 18 Q122 12 134 16Z M134 16 Q150 6 162 16 Q146 12 134 16Z M134 16 Q130 2 142 0 Q138 8 134 16Z" fill="var(--color-teal)" />
      <path d="M200 40 L232 40 L224 50 L208 50Z" fill="var(--color-coral)" />
      <path d="M216 38 V14 L232 36Z" fill="#fff" />
      <path d="M300 52 Q306 28 312 12" fill="none" strokeWidth="4" />
      <path d="M312 12 Q296 4 288 14 Q300 8 312 12Z M312 12 Q328 2 340 12 Q326 8 312 12Z M312 12 Q308 -2 320 -2 Q316 6 312 12Z" fill="var(--color-teal)" />
      <path d="M0 50 Q20 42 40 50 T80 50 T120 50 T160 50 T200 50 T240 50 T280 50 T320 50 T360 50 T400 50 V56 H0Z" fill="var(--color-teal)" />
    </g>
  );
}

export function themeOf(conceptId: string | null): Theme | undefined {
  return conceptId ? THEMES[conceptId] : undefined;
}
