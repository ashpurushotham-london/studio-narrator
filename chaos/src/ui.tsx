import { motion } from 'framer-motion';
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
      className={`sticker-sm inline-flex shrink-0 items-center justify-center rounded-full ${avatarBg[i % 3]} ${dim ? 'opacity-40 grayscale' : ''}`}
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
          className={`h-full rounded-full ${urgent ? 'bg-coral' : 'bg-teal'}`}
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

export function Screen({ children }: { children: ReactNode }) {
  return <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col gap-4 px-4 pb-8 pt-5">{children}</main>;
}
