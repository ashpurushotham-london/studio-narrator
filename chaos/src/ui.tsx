import { AnimatePresence, motion } from 'framer-motion';
import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { AVATARS } from './shared/types';

type Tone = 'coral' | 'sun' | 'teal' | 'white';
const tones: Record<Tone, string> = {
  coral: 'bg-coral text-white',
  sun: 'bg-sun text-ink',
  teal: 'bg-teal text-white',
  white: 'bg-white text-ink',
};

export function Btn({
  tone = 'coral',
  big,
  className = '',
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { tone?: Tone; big?: boolean }) {
  return (
    <button
      {...rest}
      className={`btn rounded-2xl ${tones[tone]} ${big ? 'px-6 py-4 text-2xl' : 'px-4 py-2.5 text-lg'} ${className}`}
    />
  );
}

export function Card({ children, className = '', tone = 'white' }: { children: ReactNode; className?: string; tone?: 'white' | 'sun' | 'teal' | 'coral' }) {
  const bg = { white: 'bg-white', sun: 'bg-sun-soft', teal: 'bg-teal-soft', coral: 'bg-coral-soft' }[tone];
  return <div className={`sticker rounded-3xl p-4 ${bg} ${className}`}>{children}</div>;
}

const avatarBg = ['bg-sun-soft', 'bg-teal-soft', 'bg-coral-soft'];
export function Avatar({ i, size = 44, dim = false }: { i: number; size?: number; dim?: boolean }) {
  return (
    <span
      className={`sticker-sm jiggle inline-flex shrink-0 items-center justify-center rounded-full ${avatarBg[i % 3]} ${dim ? 'opacity-40 grayscale' : ''}`}
      style={{ width: size, height: size, fontSize: size * 0.58 }}
      aria-hidden
    >
      {AVATARS[i % AVATARS.length]}
    </span>
  );
}

export function Chip({ children, tone = 'sun' }: { children: ReactNode; tone?: 'sun' | 'teal' | 'coral' | 'white' }) {
  const bg = { sun: 'bg-sun', teal: 'bg-teal text-white', coral: 'bg-coral text-white', white: 'bg-white' }[tone];
  return <span className={`sticker-sm font-display inline-block rounded-full px-3 py-0.5 text-sm font-semibold ${bg}`}>{children}</span>;
}

/** Countdown bar for timed phases. */
export function Timer({ now, startsAt, endsAt }: { now: number; startsAt: number; endsAt: number | null }) {
  if (!endsAt) return null;
  const total = Math.max(1, endsAt - startsAt);
  const left = Math.max(0, endsAt - now);
  const secs = Math.ceil(left / 1000);
  const urgent = secs <= 10 && secs > 0;
  const m = Math.floor(secs / 60);
  const s = String(secs % 60).padStart(2, '0');
  return (
    <div className="flex items-center gap-3">
      <div className="sticker-sm h-4 flex-1 overflow-hidden rounded-full bg-white">
        <div
          className={`h-full rounded-full ${urgent ? 'bg-coral' : 'bg-[var(--world,var(--color-teal))]'}`}
          style={{ width: `${(left / total) * 100}%`, transition: 'width 0.3s linear' }}
        />
      </div>
      <span className={`font-display text-2xl font-bold tabular-nums ${urgent ? 'urgent text-coral' : ''}`}>
        {m}:{s}
      </span>
    </div>
  );
}

export function Pop({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <motion.div
      className={className}
      initial={{ scale: 0.85, opacity: 0, rotate: -2 }}
      animate={{ scale: 1, opacity: 1, rotate: 0 }}
      transition={{ type: 'spring', stiffness: 380, damping: 18 }}
    >
      {children}
    </motion.div>
  );
}

export function Screen({ children, dock }: { children: ReactNode; dock?: boolean | 'tall' }) {
  return <main className={`relative z-10 mx-auto flex min-h-dvh w-full max-w-md flex-col gap-4 px-4 pt-5 ${dock === 'tall' ? 'pb-64' : dock ? 'pb-44' : 'pb-8'}`}>{children}</main>;
}

/** Bottom sheet: tucks secondary content away until it is needed. */
export function Sheet({ open, onClose, title, children }: { open: boolean; onClose: () => void; title?: string; children: ReactNode }) {
  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-40 flex items-end justify-center bg-ink/50"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
        >
          <motion.div
            initial={{ y: 420 }}
            animate={{ y: 0 }}
            exit={{ y: 420 }}
            transition={{ type: 'spring', stiffness: 320, damping: 28 }}
            className="sticker max-h-[85dvh] w-full max-w-md overflow-y-auto rounded-t-3xl bg-cream p-4 pb-8"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex items-center justify-between">
              <h3 className="font-display text-2xl font-bold">{title}</h3>
              <button onClick={onClose} aria-label="Close" className="sticker-sm rounded-full bg-white px-3 py-1 font-display text-lg font-bold">
                ✕
              </button>
            </div>
            {children}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/** Slim bottom bar for the few things you may need while talking. */
export function Dock({ children }: { children: ReactNode }) {
  return (
    <div className="fixed inset-x-0 bottom-0 z-30 border-t-[3px] border-ink bg-[var(--world-soft,var(--color-sun-soft))]">
      <div className="mx-auto flex max-w-md flex-col gap-2 px-4 pb-4 pt-3">{children}</div>
    </div>
  );
}

export function DockBtn({ children, ...rest }: ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button {...rest} className="sticker-sm flex-1 rounded-2xl bg-white px-1 py-2 font-display text-base font-semibold active:translate-y-0.5">
      {children}
    </button>
  );
}
