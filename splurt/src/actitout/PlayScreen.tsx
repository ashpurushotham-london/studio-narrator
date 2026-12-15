import { AnimatePresence, motion } from 'framer-motion';
import { ArrowLeft, Check, RefreshCw, Undo2, Volume2, VolumeX, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { playSfx } from '../audio/sfx';
import { Button } from '../components/Button';
import { Modal } from '../components/Modal';
import { ActCard } from './ActCard';
import { EASY_POINTS, HARD_POINTS } from './cards';
import {
  choose, currentCard, currentRound, currentTeamIndex, judge, pointsFor, reveal, spin, swapCard, totalTurns, undo,
  type ActGame, type Level,
} from './game';

interface PlayProps {
  game: ActGame;
  setGame: (g: ActGame) => void;
  onQuit: () => void;
  sound: boolean;
  onToggleSound: () => void;
}

/** Hop a highlight between players, slowing down, and land on `target`. */
function useRoller() {
  const timers = useRef<number[]>([]);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);
  return (n: number, target: number, onStep: (i: number) => void, onDone: () => void) => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
    const hops = n === 1 ? 1 : 9 + Math.floor(Math.random() * 4);
    const seq: number[] = [];
    for (let i = 0; i < hops - 1; i++) {
      let next = Math.floor(Math.random() * n);
      if (n > 1 && next === (seq[i - 1] ?? -1)) next = (next + 1) % n;
      seq.push(next);
    }
    // land on the chosen player, never right after the same one
    if (n > 1 && seq[seq.length - 1] === target) seq[seq.length - 1] = (target + 1) % n;
    seq.push(target);
    let t = 0;
    seq.forEach((idx, i) => {
      t += 90 + i * i * 6;
      timers.current.push(window.setTimeout(() => { onStep(idx); playSfx('tick'); }, t));
    });
    timers.current.push(window.setTimeout(onDone, t + 450));
  };
}

export function PlayScreen({ game, setGame, onQuit, sound, onToggleSound }: PlayProps) {
  const [quitOpen, setQuitOpen] = useState(false);
  const [rolling, setRolling] = useState(false);
  const [hl, setHl] = useState<number | null>(null);
  const [burst, setBurst] = useState<{ id: number; text: string; good: boolean } | null>(null);
  const roll = useRoller();

  const ti = currentTeamIndex(game);
  const team = game.teams[ti];
  const turns = totalTurns(game);
  const card = currentCard(game);

  useEffect(() => {
    if (!burst) return;
    const t = window.setTimeout(() => setBurst(null), 900);
    return () => window.clearTimeout(t);
  }, [burst]);

  const onSpin = () => {
    if (rolling) return;
    const next = spin(game);
    setRolling(true);
    playSfx('whoosh');
    roll(
      team.players.length,
      next.performer ?? 0,
      setHl,
      () => {
        setRolling(false);
        setHl(null);
        playSfx('correct');
        setGame(next);
      },
    );
  };

  const onJudge = (ok: boolean) => {
    if (!game.choice) return;
    const pts = pointsFor(game.choice);
    setBurst({ id: game.turn, text: ok ? `+${pts} for ${team.name}!` : 'No points', good: ok });
    playSfx(ok ? 'streak' : 'wrong');
    setGame(judge(game, ok));
  };

  const pick = (l: Level) => {
    playSfx('tap');
    setGame(choose(game, l));
  };

  return (
    <motion.main className="act-bg pt-safe pb-safe flex h-dvh flex-col px-3 sm:px-6" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
      {/* top bar */}
      <div className="mx-auto w-full max-w-2xl">
        <div className="flex items-center gap-3">
          <motion.button aria-label="Quit game" whileTap={{ scale: 0.88 }} onClick={() => setQuitOpen(true)} className="grid size-11 shrink-0 cursor-pointer place-items-center rounded-full border-[3px] border-white bg-white/15 text-white">
            <ArrowLeft size={24} strokeWidth={3} />
          </motion.button>
          <div className="min-w-0 flex-1 text-center font-display leading-none text-white" aria-live="polite">
            <span className="text-3xl font-bold">Round {currentRound(game)}</span>
            <span className="text-xl font-semibold text-white/75"> / {game.rounds}</span>
          </div>
          <button aria-label={sound ? 'Mute sounds' : 'Unmute sounds'} onClick={onToggleSound} className="grid size-11 shrink-0 cursor-pointer place-items-center rounded-full border-[3px] border-white bg-white/15 text-white">
            {sound ? <Volume2 size={22} strokeWidth={3} /> : <VolumeX size={22} strokeWidth={3} />}
          </button>
        </div>
        <div className="mt-2 h-3.5 overflow-hidden rounded-full border-[3px] border-white bg-black/30" role="progressbar" aria-label="Game progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round((game.turn / turns) * 100)}>
          <motion.div className="h-full rounded-full bg-act-yellow" initial={false} animate={{ width: `${(game.turn / turns) * 100}%` }} transition={{ type: 'spring', stiffness: 160, damping: 22 }} />
        </div>
        {/* scoreboard */}
        <div className="mt-2 flex flex-wrap justify-center gap-2" aria-label="Scoreboard">
          {game.teams.map((t, i) => (
            <motion.span
              key={i}
              animate={{ scale: i === ti ? 1.08 : 1, opacity: i === ti ? 1 : 0.75 }}
              className={`inline-flex items-center gap-2 rounded-full border-[3px] px-3 py-0.5 font-display text-lg font-bold ${i === ti ? 'border-ink bg-act-yellow text-ink' : 'border-white/60 bg-ink/60 text-white'}`}
            >
              <span className="size-3.5 rounded-full border-2 border-ink" style={{ background: t.color }} />
              <span className="max-w-[7rem] truncate">{t.name}</span>
              <motion.span key={t.score} initial={{ scale: 1.7 }} animate={{ scale: 1 }}>{t.score}</motion.span>
            </motion.span>
          ))}
        </div>
      </div>

      {/* stage */}
      <div className="relative mx-auto mt-3 flex min-h-0 w-full max-w-2xl flex-1 flex-col">
        <AnimatePresence mode="wait">
          {game.phase === 'spin' && (
            <motion.section key={`spin-${game.turn}`} className="flex min-h-0 flex-1 flex-col items-center justify-center gap-5 text-center text-white" initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -30 }} aria-label="Pick a performer">
              <div>
                <div className="font-display text-xl font-semibold text-white/80">Round {currentRound(game)} · up next</div>
                <h2 className="font-title text-5xl leading-none sm:text-6xl" style={{ textShadow: `0 0.06em 0 ${team.color}` }}>{team.name}</h2>
              </div>
              <ul className="flex max-w-md flex-wrap justify-center gap-2.5" aria-label={`${team.name} players`}>
                {team.players.map((p, i) => (
                  <motion.li
                    key={i}
                    animate={{ scale: hl === i ? 1.18 : 1, rotate: hl === i ? -3 : 0 }}
                    transition={{ type: 'spring', stiffness: 500, damping: 18 }}
                    className={`rounded-2xl border-4 px-4 py-2 font-display text-2xl font-bold ${hl === i ? 'border-ink bg-act-yellow text-ink shadow-[0_5px_0_#000]' : 'border-white bg-ink/50'}`}
                  >
                    {p}
                  </motion.li>
                ))}
              </ul>
              <Button variant="yellow" size="xl" disabled={rolling} onClick={onSpin}>
                {rolling ? 'Choosing…' : team.players.length > 1 ? '🎲 Pick a player' : '🎭 Go!'}
              </Button>
              <p className="max-w-xs font-display text-lg text-white/80">
                {team.players.length > 1 ? 'A random player acts. Everyone gets a go before anyone repeats.' : 'Only one player on this team: it\'s your turn.'}
              </p>
              {game.history.length > 0 && (
                <button className="inline-flex cursor-pointer items-center gap-2 rounded-full border-[3px] border-white/60 px-4 py-1 font-display text-base font-semibold text-white/90" onClick={() => { playSfx('tap'); setGame(undo(game)); }}>
                  <Undo2 size={18} strokeWidth={3} /> Undo last score
                </button>
              )}
            </motion.section>
          )}

          {game.phase === 'ready' && game.performer !== null && (
            <motion.section key={`ready-${game.turn}`} className="flex min-h-0 flex-1 flex-col items-center justify-center gap-5 text-center text-white" initial={{ opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 1.1 }} aria-label="Performer chosen">
              <div className="font-display text-xl font-semibold text-white/80">{team.name}, your actor is…</div>
              <motion.div
                initial={{ rotate: -8, scale: 0.4 }}
                animate={{ rotate: -3, scale: 1 }}
                transition={{ type: 'spring', stiffness: 300, damping: 12 }}
                className="max-w-full rounded-[2rem] border-[6px] border-ink bg-act-yellow px-8 py-4 font-title text-5xl text-ink shadow-[0_10px_0_#000] sm:text-6xl"
              >
                <span className="block truncate">{team.players[game.performer]}</span>
              </motion.div>
              <p className="max-w-xs font-display text-xl text-white/90">
                Take the phone and keep the card hidden from your team. No words, just action!
              </p>
              <Button variant="yellow" size="lg" onClick={() => { playSfx('whoosh'); setGame(reveal(game)); }}>
                Show my card
              </Button>
            </motion.section>
          )}

          {game.phase === 'card' && game.performer !== null && (
            <motion.section key={`card-${game.turn}-${game.deckPos}`} className="flex min-h-0 flex-1 flex-col items-center gap-2" initial={{ opacity: 0, rotateY: 90 }} animate={{ opacity: 1, rotateY: 0 }} exit={{ opacity: 0, y: -40 }} transition={{ type: 'spring', stiffness: 220, damping: 20 }} style={{ perspective: 1200 }} aria-label="Your card">
              <div className="flex min-h-0 w-full flex-1 items-center justify-center pb-1">
                <ActCard card={card} picked={game.choice} onPick={pick} className="h-full max-w-full" />
              </div>
              {!game.choice ? (
                <div className="flex w-full flex-col items-center gap-1 pb-1">
                  <p className="font-display text-lg font-semibold text-white">
                    {team.players[game.performer]}: tap the prompt you'll act out ({EASY_POINTS} or {HARD_POINTS} pts)
                  </p>
                  <button className="inline-flex cursor-pointer items-center gap-2 rounded-full border-[3px] border-white/60 px-4 py-0.5 font-display text-base font-semibold text-white/90" onClick={() => { playSfx('whoosh'); setGame(swapCard(game)); }}>
                    <RefreshCw size={16} strokeWidth={3} /> Swap card
                  </button>
                </div>
              ) : (
                <div className="w-full pb-1">
                  <p className="mb-1.5 text-center font-display text-lg font-semibold text-white">Act it out! Did {team.name} guess it?</p>
                  <div className="flex gap-3">
                    <Button variant="red" size="md" className="flex-1" icon={<X strokeWidth={4} />} onClick={() => onJudge(false)}>Missed</Button>
                    <Button variant="green" size="md" className="flex-[1.4]" icon={<Check strokeWidth={4} />} onClick={() => onJudge(true)}>
                      Got it! +{pointsFor(game.choice)}
                    </Button>
                  </div>
                </div>
              )}
            </motion.section>
          )}
        </AnimatePresence>

        <AnimatePresence>
          {burst && (
            <motion.div
              key={burst.id}
              className="pointer-events-none absolute inset-0 z-30 grid place-items-center"
              initial={{ scale: 0.2, rotate: -15, opacity: 0 }}
              animate={{ scale: 1, rotate: burst.good ? -4 : 4, opacity: 1 }}
              exit={{ scale: 1.4, opacity: 0, y: -40 }}
              transition={{ type: 'spring', stiffness: 520, damping: 16 }}
              aria-hidden
            >
              <div className={`rounded-full border-[5px] border-ink px-6 py-3 font-title text-3xl shadow-[0_8px_0_rgba(0,0,0,0.4)] sm:text-5xl ${burst.good ? 'bg-correct text-ink' : 'bg-white text-ink'}`}>{burst.text}</div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      <Modal open={quitOpen} title="Quit this game?" onClose={() => setQuitOpen(false)}>
        <p className="mb-5 font-hand text-2xl text-white/85">Teams, names and scores will be cleared.</p>
        <div className="flex flex-col gap-3">
          <Button variant="green" onClick={() => setQuitOpen(false)}>Keep playing</Button>
          <Button variant="red" onClick={() => { setQuitOpen(false); onQuit(); }}>Quit &amp; clear</Button>
        </div>
      </Modal>
    </motion.main>
  );
}
