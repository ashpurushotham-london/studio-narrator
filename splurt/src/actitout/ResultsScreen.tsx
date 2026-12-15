import confetti from 'canvas-confetti';
import { motion } from 'framer-motion';
import { Crown, Star } from 'lucide-react';
import { useEffect } from 'react';
import { playSfx } from '../audio/sfx';
import { Button } from '../components/Button';
import { playerStats, winners, type ActGame } from './game';

export function ResultsScreen({ game, onNewGame, onHome }: { game: ActGame; onNewGame: () => void; onHome: () => void }) {
  const top = winners(game);
  const tie = top.length > 1;
  const ranked = [...game.teams].map((t, i) => ({ ...t, i })).sort((a, b) => b.score - a.score);
  const max = Math.max(1, ...game.teams.map((t) => t.score));
  const star = playerStats(game)[0];

  useEffect(() => {
    playSfx('win');
    const t = window.setTimeout(
      () => confetti({ particleCount: 150, spread: 100, origin: { y: 0.35 }, colors: ['#ffe600', '#f000a0', '#ffffff', '#12a150', '#ff7a00'] }),
      250,
    );
    return () => window.clearTimeout(t);
  }, []);

  return (
    <motion.main className="act-bg pt-safe pb-safe flex h-dvh flex-col items-center overflow-y-auto px-5" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
      <div className="my-auto flex w-full max-w-lg flex-col items-center gap-5 py-6 text-center text-white">
        <motion.div initial={{ scale: 0, rotate: -30 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: 'spring', stiffness: 260, damping: 14 }}>
          <Crown size={84} strokeWidth={2.5} className="fill-act-yellow text-ink" />
        </motion.div>

        <div>
          <p className="font-display text-xl font-semibold text-white/80">Final result · {game.rounds} rounds</p>
          <h1 className="font-title text-4xl leading-tight sm:text-5xl" style={{ textShadow: '0 4px 0 rgba(0,0,0,0.45)' }}>
            {tie ? `It's a tie!` : `${top[0].name} wins!`}
          </h1>
          {tie && <p className="mt-1 font-display text-2xl font-bold text-act-yellow">{top.map((t) => t.name).join(' & ')}</p>}
        </div>

        <ol className="flex w-full flex-col gap-3" aria-label="Final scores">
          {ranked.map((t, rank) => {
            const isWinner = top.some((w) => w.name === t.name && w.score === t.score);
            return (
              <motion.li
                key={t.i}
                initial={{ opacity: 0, x: -40 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: 0.12 * rank }}
                className={`relative overflow-hidden rounded-2xl border-4 border-ink bg-act-yellow px-4 py-2 text-ink ${isWinner ? 'shadow-[0_6px_0_#000]' : 'opacity-90'}`}
              >
                <motion.div
                  className="absolute inset-y-0 left-0 bg-black/10"
                  initial={{ width: 0 }}
                  animate={{ width: `${(t.score / max) * 100}%` }}
                  transition={{ delay: 0.3 + 0.12 * rank, duration: 0.7 }}
                />
                <div className="relative flex items-center gap-3">
                  <span className="font-title text-2xl">{rank + 1}</span>
                  <span className="size-6 shrink-0 rounded-full border-[3px] border-ink" style={{ background: t.color }} />
                  <span className="flex-1 truncate text-left font-display text-2xl font-bold">{t.name}</span>
                  {isWinner && <Crown size={22} className="fill-splurt text-ink" aria-label="Winner" />}
                  <span className="font-title text-3xl">{t.score}</span>
                </div>
              </motion.li>
            );
          })}
        </ol>

        {star && star.points > 0 && (
          <p className="flex items-center gap-2 rounded-full bg-black/30 px-4 py-1.5 font-display text-xl font-semibold">
            <Star className="fill-act-yellow text-act-yellow" size={22} /> Star performer: <b className="text-act-yellow">{star.name}</b> ({star.points} pts)
          </p>
        )}

        <div className="mt-1 flex w-full flex-col gap-3">
          <Button variant="yellow" size="lg" onClick={onNewGame}>Play again</Button>
          <Button variant="dark" size="lg" onClick={onHome}>All games</Button>
        </div>
        <p className="font-display text-base text-white/70">Teams and scores are cleared when you leave this screen.</p>
      </div>
    </motion.main>
  );
}
