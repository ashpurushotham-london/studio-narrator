import { motion } from 'framer-motion';
import { Check } from 'lucide-react';
import { EASY_POINTS, HARD_POINTS, type ActCardData } from './cards';
import type { Level } from './game';

function Spark() {
  return (
    <svg viewBox="0 0 24 28" aria-hidden className="inline-block align-top" style={{ width: '0.55em', height: '0.62em', marginLeft: '0.08em' }}>
      <path d="M15 1 L5 15 H11 L8 27 L21 10 H14 Z" fill="#F000A0" />
    </svg>
  );
}

/** "ACT IT OUT!" wordmark in the style of the printed cards. */
export function ActTitle({ size }: { size: string }) {
  return (
    <div className="font-title leading-[0.88] tracking-tight text-ink" style={{ fontSize: size }} aria-label="Act It Out!" role="img">
      <div aria-hidden>
        ACT
        <Spark />
      </div>
      <div aria-hidden>IT OUT!</div>
    </div>
  );
}

interface RowProps {
  level: Level;
  points: number;
  text: string;
  picked: Level | null;
  onPick?: (l: Level) => void;
}

function Row({ level, points, text, picked, onPick }: RowProps) {
  const selected = picked === level;
  const dimmed = picked !== null && !selected;
  const interactive = !!onPick && picked === null;
  const inner = (
    <>
      <span
        className="relative grid shrink-0 place-items-center rounded-[1.8cqw] border-[0.7cqw] border-ink bg-act-blue text-white"
        style={{ width: '19cqw', alignSelf: 'stretch' }}
      >
        <span className="text-center font-title leading-none">
          <span className="block" style={{ fontSize: '11cqw' }}>{points}</span>
          <span className="block font-display font-bold" style={{ fontSize: '3.6cqw' }}>PTS</span>
        </span>
      </span>
      <span
        className="relative flex flex-1 items-center rounded-[1.8cqw] border-[0.7cqw] border-ink bg-white text-left font-display font-bold leading-[1.1] text-ink"
        style={{ fontSize: '6.2cqw', padding: '1.6cqw 4cqw 1.6cqw 3cqw', alignSelf: 'stretch' }}
      >
        <span className="sr-only">{level === 'easy' ? 'Easy: ' : 'Harder: '}</span>
        {text}
        <span className="absolute right-[-1.6cqw] top-1/2 h-[5cqw] w-[2.6cqw] -translate-y-1/2 rounded-[0.8cqw] bg-splurt" aria-hidden />
        {selected && (
          <motion.span
            initial={{ scale: 0 }}
            animate={{ scale: 1 }}
            className="absolute -left-[2cqw] -top-[2cqw] grid size-[7cqw] place-items-center rounded-full border-[0.6cqw] border-ink bg-correct text-ink"
            aria-hidden
          >
            <Check strokeWidth={4} className="size-[4.4cqw]" />
          </motion.span>
        )}
      </span>
    </>
  );

  const cls = `flex items-stretch gap-[2cqw] transition-opacity ${dimmed ? 'opacity-35' : ''}`;
  return onPick ? (
    <motion.button
      type="button"
      disabled={!interactive}
      aria-pressed={selected}
      aria-label={`${points} points: ${text}`}
      onClick={() => onPick(level)}
      whileTap={interactive ? { scale: 0.96 } : undefined}
      animate={{ scale: selected ? 1.04 : 1 }}
      className={`${cls} w-full min-h-0 flex-1 ${interactive ? 'cursor-pointer' : ''}`}
    >
      {inner}
    </motion.button>
  ) : (
    <div className={`${cls} min-h-0 flex-1`}>{inner}</div>
  );
}

interface ActCardProps {
  card: ActCardData;
  /** Which prompt the performer has chosen (null = still choosing). */
  picked?: Level | null;
  /** Provide to make the two prompt rows tappable. */
  onPick?: (level: Level) => void;
  className?: string;
}

/** The printed-style Act It Out card: two prompts, 2 points (easy) and 5 points (harder). */
export function ActCard({ card, picked = null, onPick, className = '' }: ActCardProps) {
  return (
    <article
      aria-label={`Act It Out card ${card.id}`}
      className={`act-card flex flex-col overflow-hidden rounded-[2rem] border-[5px] border-ink bg-act-yellow shadow-[0_10px_0_rgba(0,0,0,0.35)] ${className}`}
      style={{ aspectRatio: '0.64' }}
    >
      <div style={{ padding: '6cqw 7cqw 0' }}>
        <ActTitle size="17cqw" />
        <div className="bg-act-blue" style={{ height: '1.6cqw', width: '62%', marginTop: '2.4cqw' }} />
      </div>
      <div className="flex min-h-0 flex-1 flex-col justify-evenly gap-[3cqw]" style={{ padding: '4cqw 8cqw 4cqw 6cqw' }}>
        <Row level="easy" points={EASY_POINTS} text={card.easy} picked={picked} onPick={onPick} />
        <Row level="hard" points={HARD_POINTS} text={card.hard} picked={picked} onPick={onPick} />
      </div>
      <div className="bg-ink text-center text-white" style={{ padding: '2.2cqw 0 2.6cqw' }}>
        <div className="font-display font-bold tracking-wide" style={{ fontSize: '3.6cqw' }}>NO WORDS. JUST ACTION!</div>
        <div className="font-title text-act-yellow" style={{ fontSize: '3.2cqw' }}>{String(card.id).padStart(2, '0')}</div>
      </div>
    </article>
  );
}
