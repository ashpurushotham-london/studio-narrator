import { AnimatePresence, motion } from 'framer-motion';
import { ArrowLeft, Plus, Users, X } from 'lucide-react';
import { useState } from 'react';
import { playSfx } from '../audio/sfx';
import { Button } from '../components/Button';
import { Stepper } from '../components/Toggle';
import { ActTitle } from './ActCard';
import { EASY_POINTS, HARD_POINTS } from './cards';
import { LIMITS, TEAM_COLORS, isSetupValid, type TeamSetup } from './game';

interface SetupProps {
  onStart: (teams: TeamSetup[], rounds: number) => void;
  onBack: () => void;
}

const blankTeam = (i: number): TeamSetup => ({ name: `Team ${i + 1}`, players: [`Player 1`, `Player 2`] });

export function SetupScreen({ onStart, onBack }: SetupProps) {
  const [teams, setTeams] = useState<TeamSetup[]>([blankTeam(0), blankTeam(1)]);
  const [rounds, setRounds] = useState<number>(LIMITS.defaultRounds);

  const setTeam = (i: number, patch: Partial<TeamSetup>) => setTeams((ts) => ts.map((t, j) => (j === i ? { ...t, ...patch } : t)));
  const setPlayer = (ti: number, pi: number, v: string) =>
    setTeam(ti, { players: teams[ti].players.map((p, j) => (j === pi ? v : p)) });
  const valid = isSetupValid(teams, rounds);
  const turns = teams.length * rounds;

  const input =
    'min-w-0 flex-1 rounded-xl border-[3px] border-ink bg-white px-3 py-2 font-display text-xl font-semibold text-ink placeholder:text-ink/40';
  const small =
    'grid size-10 shrink-0 cursor-pointer place-items-center rounded-full border-[3px] border-ink bg-white text-ink';

  return (
    <motion.main className="act-bg flex h-dvh flex-col overflow-hidden" initial={{ opacity: 0, x: 40 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -40 }}>
      <header className="pt-safe mx-auto flex w-full max-w-2xl items-center gap-3 px-4 pb-2">
        <motion.button aria-label="Back to games" whileTap={{ scale: 0.88 }} onClick={() => { playSfx('tap'); onBack(); }} className="grid size-12 shrink-0 cursor-pointer place-items-center rounded-full border-[3px] border-white bg-white/15 text-white">
          <ArrowLeft size={26} strokeWidth={3} />
        </motion.button>
        <div className="rounded-2xl border-4 border-ink bg-act-yellow px-4 py-1.5 shadow-[0_5px_0_rgba(0,0,0,0.4)]">
          <ActTitle size="1.55rem" />
        </div>
        <h1 className="sr-only">Act It Out: set up teams</h1>
        <p className="flex-1 text-right font-display text-lg font-semibold leading-tight text-white">Set up your teams</p>
      </header>

      <div className="pb-safe mx-auto w-full max-w-2xl flex-1 overflow-y-auto px-4 pt-2">
        <p className="mb-3 rounded-2xl bg-black/25 px-4 py-2 font-display text-lg text-white">
          Each round, one player from every team acts out a card, silently. Guessed the <b className="text-act-yellow">{EASY_POINTS}-point</b> or the
          harder <b className="text-act-yellow">{HARD_POINTS}-point</b> prompt? Your team scores!
        </p>

        <ul className="flex flex-col gap-4">
          <AnimatePresence initial={false}>
            {teams.map((team, ti) => (
              <motion.li
                key={ti}
                layout
                initial={{ opacity: 0, y: 24, scale: 0.95 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, scale: 0.85 }}
                className="rounded-3xl border-4 border-ink bg-act-yellow p-3 shadow-[0_6px_0_rgba(0,0,0,0.4)]"
              >
                <div className="flex items-center gap-2">
                  <span className="size-9 shrink-0 rounded-full border-[3px] border-ink" style={{ background: TEAM_COLORS[ti] }} aria-hidden />
                  <input aria-label={`Team ${ti + 1} name`} className={`${input} !text-2xl font-bold`} value={team.name} maxLength={14} placeholder={`Team ${ti + 1}`} onChange={(e) => setTeam(ti, { name: e.target.value })} />
                  {teams.length > LIMITS.minTeams && (
                    <button aria-label={`Remove team ${ti + 1}`} className={small} onClick={() => { playSfx('tap'); setTeams((ts) => ts.filter((_, j) => j !== ti)); }}>
                      <X strokeWidth={4} size={20} />
                    </button>
                  )}
                </div>

                <ul className="mt-3 flex flex-col gap-2">
                  {team.players.map((p, pi) => (
                    <li key={pi} className="flex items-center gap-2 pl-3">
                      <span className="grid size-7 shrink-0 place-items-center rounded-full bg-ink font-display text-sm font-bold text-white">{pi + 1}</span>
                      <input aria-label={`Team ${ti + 1} player ${pi + 1} name`} className={input} value={p} maxLength={14} placeholder={`Player ${pi + 1}`} onChange={(e) => setPlayer(ti, pi, e.target.value)} />
                      {team.players.length > LIMITS.minPlayers && (
                        <button aria-label={`Remove player ${pi + 1} from team ${ti + 1}`} className={small} onClick={() => { playSfx('tap'); setTeam(ti, { players: team.players.filter((_, j) => j !== pi) }); }}>
                          <X strokeWidth={4} size={18} />
                        </button>
                      )}
                    </li>
                  ))}
                </ul>
                {team.players.length < LIMITS.maxPlayers && (
                  <button className="mt-2 ml-3 inline-flex cursor-pointer items-center gap-1 rounded-full border-[3px] border-ink bg-white px-3 py-1 font-display text-base font-bold text-ink" onClick={() => { playSfx('tap'); setTeam(ti, { players: [...team.players, ''] }); }}>
                    <Plus size={18} strokeWidth={4} /> Add player <span className="font-normal opacity-60">({team.players.length}/{LIMITS.maxPlayers})</span>
                  </button>
                )}
              </motion.li>
            ))}
          </AnimatePresence>
        </ul>

        {teams.length < LIMITS.maxTeams && (
          <Button className="mt-4 w-full" variant="ghost" icon={<Users strokeWidth={3} />} onClick={() => setTeams((ts) => [...ts, blankTeam(ts.length)])}>
            Add team ({teams.length}/{LIMITS.maxTeams})
          </Button>
        )}

        <div className="mt-5 flex items-center justify-between gap-3 rounded-3xl border-4 border-ink bg-white p-4 text-ink">
          <div>
            <div className="font-display text-2xl font-bold">Rounds</div>
            <div className="font-display text-base leading-tight opacity-70">
              Every team plays once per round · {LIMITS.minRounds}–{LIMITS.maxRounds}
            </div>
          </div>
          <div className="text-ink [&_button]:!border-ink [&_button]:!bg-act-yellow [&_span]:!text-ink">
            <Stepper label="rounds" value={rounds} min={LIMITS.minRounds} max={LIMITS.maxRounds} onChange={setRounds} />
          </div>
        </div>

        <div className="py-5">
          <Button variant="yellow" size="lg" className="w-full" disabled={!valid} onClick={() => onStart(teams, rounds)}>
            Start game · {turns} turns
          </Button>
          <p className="mt-2 text-center font-display text-base text-white/80">
            Names are only remembered until the game ends.
          </p>
        </div>
      </div>
    </motion.main>
  );
}
