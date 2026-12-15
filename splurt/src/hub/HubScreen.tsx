import { motion } from 'framer-motion';
import { Logo } from '../components/Logo';
import { ActTitle } from '../actitout/ActCard';

interface HubProps {
  onPick: (game: 'splurt' | 'act') => void;
}

const tile =
  'group relative flex w-full cursor-pointer flex-col items-center justify-center gap-4 overflow-hidden rounded-[2rem] border-[5px] border-white p-6 text-center shadow-[0_8px_0_rgba(255,255,255,0.25)] sm:gap-6 sm:p-8';

export function HubScreen({ onPick }: HubProps) {
  return (
    <motion.main
      className="pt-safe pb-safe flex h-dvh flex-col items-center overflow-y-auto bg-ink px-5"
      style={{ backgroundImage: 'radial-gradient(circle, rgba(255,255,255,0.09) 0 2px, transparent 3px)', backgroundSize: '30px 30px' }}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
    >
      <div className="my-auto flex w-full max-w-4xl flex-col items-center gap-6 py-6">
        <div className="text-center">
          <motion.h1
            initial={{ y: -20, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            className="font-display text-5xl font-bold tracking-tight text-white sm:text-6xl"
          >
            Game night
          </motion.h1>
          <p className="mt-1 font-hand text-2xl text-white/80">Pick a game to play</p>
        </div>

        <div className="grid w-full gap-5 sm:grid-cols-2">
          <motion.button
            aria-label="Play SPLURT, the word game"
            initial={{ opacity: 0, y: 30, rotate: -2 }}
            animate={{ opacity: 1, y: 0, rotate: 0 }}
            transition={{ delay: 0.1, type: 'spring', stiffness: 260, damping: 20 }}
            whileHover={{ scale: 1.03, rotate: -0.8 }}
            whileTap={{ scale: 0.96 }}
            onClick={() => onPick('splurt')}
            className={`${tile} bg-splurt text-white`}
          >
            <Logo size="clamp(2.6rem, 11vw, 4.6rem)" />
            <span className="min-w-0">
              <span className="block font-display text-2xl font-bold">The word game</span>
              <span className="block font-hand text-xl leading-snug opacity-90">A pink card and a black card. Find one word that fits both!</span>
              <span className="mt-2 inline-block rounded-full bg-black/25 px-3 py-0.5 font-display text-sm font-semibold">Solo · 250 cards</span>
            </span>
          </motion.button>

          <motion.button
            aria-label="Play Act It Out, the charades game"
            initial={{ opacity: 0, y: 30, rotate: 2 }}
            animate={{ opacity: 1, y: 0, rotate: 0 }}
            transition={{ delay: 0.2, type: 'spring', stiffness: 260, damping: 20 }}
            whileHover={{ scale: 1.03, rotate: 0.8 }}
            whileTap={{ scale: 0.96 }}
            onClick={() => onPick('act')}
            className={`${tile} bg-act-yellow text-ink`}
          >
            <span className="shrink-0 rounded-2xl border-4 border-ink bg-act-yellow px-3 py-2">
              <ActTitle size="clamp(1.7rem, 7vw, 2.8rem)" />
            </span>
            <span className="min-w-0">
              <span className="block font-display text-2xl font-bold">The charades game</span>
              <span className="block font-hand text-xl leading-snug">No words, just action! Teams act out cards for 2 or 5 points.</span>
              <span className="mt-2 inline-block rounded-full bg-ink px-3 py-0.5 font-display text-sm font-semibold text-act-yellow">2-4 teams · 56 cards</span>
            </span>
          </motion.button>
        </div>
      </div>
    </motion.main>
  );
}
