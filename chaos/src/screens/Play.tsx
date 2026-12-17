import { AnimatePresence, motion } from 'framer-motion';
import { useEffect, useState } from 'react';
import { CONCEPTS } from '../shared/content';
import type { Action, RoundKind, View } from '../shared/types';
import { Avatar, Btn, Card, Dock, Pop, Screen, Sheet, Timer } from '../ui';
import { themeOf, WorldScene } from '../theme';
import { isMuted, setMuted, unlockAudio } from '../sound';
import { AccuseSheet, MissionPopup, MissionSheet } from './Missions';
import { Verdict } from './Verdict';

export const KIND_INFO: Record<RoundKind, { name: string; emoji: string; blurb: string; steps: string[] }> = {
  secret: {
    name: 'Secret Personality',
    emoji: '🎭',
    blurb: 'Chat about the topic while secretly playing your personality. Can the others spot it?',
    steps: [
      'Together: chat about the topic until the group agrees on an answer. Any silly answer counts.',
      'Secretly: while you chat, play your personality in how you talk. Do not say what it is! Forgot it? Tap 🤫 My secret at the bottom.',
      'Afterwards: guess which personality each friend was playing. Then everyone shows their secret, and you judge whether the others really played theirs.',
    ],
  },
  scenario: {
    name: 'What On Earth?!',
    emoji: '🌍',
    blurb: 'Solve a silly challenge together. Everyone has a role to play up.',
    steps: [
      'Together: come up with a silly idea or plan for the challenge.',
      'Your role is not secret. Use it to shape how you chip in, and play it up! Forgot it? Tap 🤫 My role at the bottom.',
      'Afterwards: the group scores a point if you made a plan together. Votes for the best ideas happen once, at the end of the game.',
    ],
  },
  hybrid: {
    name: 'Secret Situation',
    emoji: '🕵️',
    blurb: 'Solve the situation as a team while secretly pushing your own agenda.',
    steps: [
      'Together: work out how to deal with the situation as a team.',
      'Secretly: keep nudging the group towards your own agenda. Do not say what it is! Forgot it? Tap 🤫 My secret at the bottom.',
      'Afterwards: guess each friend\'s agenda. Then everyone shows their agenda, and you judge whether the others really pushed theirs.',
    ],
  },
};

function HowTo({ kind }: { kind: RoundKind }) {
  const info = KIND_INFO[kind];
  return (
    <div>
      <p className="font-display text-lg font-bold">{info.emoji} {info.name}</p>
      <p className="font-bold opacity-80">{info.blurb}</p>
      <ol className="mt-2 list-decimal space-y-1 pl-5 font-bold">
        {info.steps.map((t) => (
          <li key={t}>{t}</li>
        ))}
      </ol>
      <p className="mt-2 rounded-xl bg-sun-soft px-3 py-2 font-bold">
        🕵️ Secret missions: while you chat, one or two players may get a private task, like handing someone a book without anyone noticing. If you get one, a pop-up tells you and 🕵️ My mission (bottom left) lets you re-read it. Think someone else has one? Tap 🚨 Spot a sneak (top right).
      </p>
    </div>
  );
}

export function WorldCard({ conceptId, defaultOpen, scene }: { conceptId: string | null; defaultOpen: boolean; scene?: boolean }) {
  const c = CONCEPTS.find((x) => x.id === conceptId);
  if (!c) return null;
  return (
    <details open={defaultOpen} className="sticker-sm rounded-2xl bg-[var(--world-soft,var(--color-teal-soft))] p-3" data-testid="world">
      <summary className="cursor-pointer font-display text-lg font-bold">
        {c.emoji} {c.world.title}
      </summary>
      {scene && <WorldScene conceptId={conceptId} />}
      <p className="mt-2 font-bold">{c.world.blurb}</p>
      <ul className="mt-2 list-disc space-y-1 pl-5 font-bold">
        {c.world.hints.map((h) => (
          <li key={h}>{h}</li>
        ))}
      </ul>
    </details>
  );
}

type Act = (a: Action) => Promise<string | null>;

function Header({ view, now, onOpen }: { view: View; now: number; onOpen: (s: SheetId) => void }) {
  const r = view.round!;
  const theme = themeOf(view.conceptId);
  const connected = view.players.filter((p) => p.connected);
  const done = connected.filter((p) => p.done).length;
  const showDone = view.phase === 'intro' || view.phase === 'guess' || view.phase === 'verdict';
  const stageKey = view.phase === 'discuss2' && r.twist ? 'twist' : view.phase === 'discuss2' ? 'discuss1' : (view.phase as 'intro' | 'discuss1' | 'guess' | 'verdict');
  const canSpot = (r.canAccuse || r.myAccusation) && (view.phase === 'discuss1' || view.phase === 'discuss2' || view.phase === 'guess');
  return (
    <div className="space-y-2">
      <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2">
        <button onClick={() => onOpen('info')} data-testid="dock-info" className="sticker-sm justify-self-start rounded-full bg-white px-3 py-1 font-display text-sm font-semibold active:translate-y-0.5">
          ℹ️ How to play
        </button>
        <p className="text-center font-display text-xl font-bold leading-none" data-testid="round-label">
          Round {view.roundIndex + 1}
          <span className="block text-xs font-semibold opacity-60">of {view.totalRounds}</span>
        </p>
        {canSpot ? (
          <button onClick={() => onOpen('spot')} data-testid="accuse" className="sticker-sm justify-self-end rounded-full bg-coral px-3 py-1 font-display text-sm font-semibold text-white active:translate-y-0.5">
            🚨 {r.myAccusation ? 'You spotted…' : 'Spot a sneak'}
          </button>
        ) : (
          <span />
        )}
      </div>
      <Timer now={now} startsAt={view.phaseStartedAt} endsAt={view.phaseEndsAt} />
      {theme && view.phase === 'intro' ? (
        <div className="sticker-sm rounded-2xl bg-[var(--world-soft)] px-3 py-1.5" data-testid="world-banner">
          <div className="flex items-center justify-center gap-3 text-center">
            <span className="text-4xl" aria-hidden>{theme.emoji}</span>
            <p className="font-display leading-tight">
              <span className="block text-2xl font-bold">{theme.place},</span>
              <span className="block text-base font-semibold italic opacity-80">{theme.sub}</span>
            </p>
          </div>
          <p className="mt-1 border-t-2 border-dashed border-ink/20 pt-1 text-center text-xs font-bold uppercase tracking-wider opacity-80">
            {theme.stages[stageKey]}
            {showDone && <span data-testid="done-count"> · {done} of {connected.length} ready</span>}
          </p>
        </div>
      ) : theme ? (
        <div className="sticker-sm rounded-xl bg-[var(--world-soft)] px-3 py-1" data-testid="world-banner">
          <p className="text-center font-display text-sm font-bold leading-tight">
            <span aria-hidden>{theme.emoji}</span> {theme.place}, <span className="font-semibold italic opacity-80">{theme.sub}</span>
          </p>
          <p className="border-t border-dashed border-ink/20 text-center text-[0.65rem] font-bold uppercase tracking-wider opacity-80">
            {theme.stages[stageKey]}
            {showDone && <span data-testid="done-count"> · {done} of {connected.length} ready</span>}
          </p>
        </div>
      ) : (
        showDone && <p className="text-center text-sm font-bold" data-testid="done-count">{done} of {connected.length} ready</p>
      )}
    </div>
  );
}

function SecretBody({ view, label }: { view: View; label: string }) {
  const r = view.round!;
  return (
    <div className="sticker rounded-3xl bg-teal p-4 text-white">
      <p className="font-display text-sm font-semibold uppercase tracking-wider opacity-90">{label}</p>
      <p className="font-display text-3xl font-bold leading-tight" data-testid="secret-title">{r.mine.title}</p>
      <p className="mt-1 text-lg font-bold">{r.mine.how}</p>
      {r.mine.example && <p className="mt-2 rounded-xl bg-white/20 px-3 py-2 font-bold">Might sound like: {r.mine.example}</p>}
    </div>
  );
}

/** Intro screen: tap to peek at your secret. */
function SecretPeek({ view, label }: { view: View; label: string }) {
  const [open, setOpen] = useState(false);
  return (
    <AnimatePresence mode="wait" initial={false}>
      {open ? (
        <motion.div key="open" initial={{ rotateX: 90, opacity: 0 }} animate={{ rotateX: 0, opacity: 1 }} exit={{ rotateX: 90, opacity: 0 }}>
          <SecretBody view={view} label={label} />
          <button className="mx-auto mt-2 block rounded-full bg-white px-4 py-1 font-display font-semibold sticker-sm" onClick={() => setOpen(false)}>
            Hide it again
          </button>
        </motion.div>
      ) : (
        <motion.button
          key="closed"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={() => setOpen(true)}
          data-testid="peek"
          className="sticker w-full rounded-3xl bg-teal p-4 text-left text-white active:scale-[0.99]"
        >
          <span className="font-display block text-2xl font-bold">🤫 Tap to peek</span>
          <span className="block font-bold">{label} — keep your screen to yourself!</span>
        </motion.button>
      )}
    </AnimatePresence>
  );
}

function PromptCard({ view }: { view: View }) {
  const r = view.round!;
  const [hint, setHint] = useState(false);
  return (
    <div className="space-y-3">
      <Card tone="sun">
        <p className="font-display text-sm font-semibold uppercase tracking-wider">{r.kind === 'secret' ? 'The topic' : 'The challenge'}</p>
        <p className="font-display text-3xl font-bold leading-tight" data-testid="prompt">{r.prompt}</p>
        {r.example && !r.ideas && (
          <div className="mt-2">
            {hint ? (
              <p className="rounded-xl bg-white px-3 py-2 font-bold" data-testid="example">💡 {r.example}</p>
            ) : (
              <button className="font-display font-semibold underline" onClick={() => setHint(true)} data-testid="need-idea">
                💡 Need an idea?
              </button>
            )}
          </div>
        )}
      </Card>
      {r.ideas && (
        <Card tone="teal">
          <p className="font-display text-sm font-semibold uppercase tracking-wider">💡 Easy mode: ideas to pick from (or mix!)</p>
          <ul className="mt-2 grid grid-cols-2 gap-2" data-testid="ideas">
            {r.ideas.map((i) => (
              <li key={i.text} className="sticker-sm flex flex-col items-center gap-1 rounded-2xl bg-white p-2 text-center">
                <span className="text-4xl" aria-hidden>{i.emoji}</span>
                <span className="font-display text-base font-semibold leading-tight">{i.text}</span>
              </li>
            ))}
          </ul>
        </Card>
      )}
      {r.twist && (
        <Pop>
          <Card tone="coral" className="shake-in">
            <p className="font-display text-sm font-semibold uppercase tracking-wider text-coral">⚡ Plot twist!</p>
            <p className="font-display text-2xl font-bold leading-tight" data-testid="twist">{r.twist}</p>
            {r.twistNote && <p className="mt-1 font-bold">What that means: {r.twistNote}</p>}
          </Card>
        </Pop>
      )}
    </div>
  );
}

function InfoSheet({ view, open, onClose }: { view: View; open: boolean; onClose: () => void }) {
  return (
    <Sheet open={open} onClose={onClose} title="ℹ️ How to play">
      <div className="space-y-4">
        <WorldCard conceptId={view.conceptId} defaultOpen />
        <HowTo kind={view.round!.kind} />
      </div>
    </Sheet>
  );
}

/** Bottom bar: host controls on top (always visible), then mission (left) and your secret (centre). */
function PlayDock({ view, act, skipLabel, secretLabel, onOpen }: { view: View; act: Act; skipLabel: string; secretLabel: string; onOpen: (s: SheetId) => void }) {
  const r = view.round!;
  const isHost = view.youId === view.hostId;
  const talking = view.phase === 'discuss1' || view.phase === 'discuss2';
  const hasMission = !!r.mission && r.mission.status === 'new';
  const canSwap = view.phase === 'intro' || view.phase === 'discuss1';
  const canPlan = r.kind !== 'secret' && (view.phase === 'discuss2' || view.phase === 'guess' || view.phase === 'verdict');
  const canEasy = view.phase !== 'guess' && view.phase !== 'verdict';
  const slot = 'sticker-sm flex min-h-[3.25rem] flex-col items-center justify-center rounded-2xl bg-white px-1 py-1 text-center font-display text-sm font-semibold leading-tight active:translate-y-0.5';
  const chip = 'sticker-sm flex-1 rounded-xl px-2 py-1.5 text-center font-display text-sm font-semibold leading-tight active:translate-y-0.5';
  if (!isHost && !talking) return null;
  return (
    <Dock>
      {isHost && (
        <>
          <Btn tone="coral" className="w-full" onClick={() => act({ type: 'next' })} data-testid="skip">
            👑 {skipLabel} ➜
          </Btn>
          {(canSwap || canEasy || canPlan) && (
            <div className="flex gap-2">
              {canSwap && (
                <button className={`${chip} bg-white`} onClick={() => act({ type: 'reroll' })} data-testid="swap">
                  🔄 Swap prompt
                </button>
              )}
              {canEasy && (
                <button className={`${chip} ${view.settings.easy ? 'bg-sun' : 'bg-white'}`} onClick={() => act({ type: 'setSettings', easy: !view.settings.easy })} data-testid="easy-toggle">
                  💡 Easy mode: {view.settings.easy ? 'on' : 'off'}
                </button>
              )}
              {canPlan && (
                <button className={`${chip} ${r.plan ? 'bg-teal text-white' : 'bg-white'}`} onClick={() => act({ type: 'plan', value: !r.plan })} data-testid="plan">
                  {r.plan ? '✅ Plan made' : '📋 We made a plan'}
                </button>
              )}
            </div>
          )}
        </>
      )}
      {talking && (
        <div className="grid grid-cols-3 gap-2">
          {hasMission ? (
            <button className={slot} onClick={() => onOpen('mission')} data-testid="dock-mission">
              <span className="text-xl">🕵️</span>My mission
            </button>
          ) : (
            <span />
          )}
          <button className={`${slot} !bg-teal text-white`} onClick={() => onOpen('secret')} data-testid="dock-secret">
            <span className="text-xl">🤫</span>
            {secretLabel === 'Role' ? 'My role' : 'My secret'}
          </button>
          <span />
        </div>
      )}
    </Dock>
  );
}

type SheetId = 'secret' | 'mission' | 'spot' | 'info' | null;

export function Play({ view, act, now, onLeave }: { view: View; act: Act; now: number; onLeave: () => void }) {
  const r = view.round!;
  const me = view.players.find((p) => p.id === view.youId)!;
  const [sheet, setSheet] = useState<SheetId>(null);
  const [muted, setMutedState] = useState(isMuted());
  const isHost = view.youId === view.hostId;
  const secretLabel = r.kind === 'scenario' ? 'Role' : 'Secret';
  const roleLabel = r.kind === 'scenario' ? 'Your role (feel free to share it!)' : 'Your secret';
  const talking = view.phase === 'discuss1' || view.phase === 'discuss2';
  const dock = isHost || talking;
  const skipLabel = {
    intro: 'Start discussing',
    discuss1: 'Reveal the twist',
    discuss2: r.kind === 'scenario' ? 'Finish the round' : 'Start guessing',
    guess: 'Show the secrets',
    verdict: 'Show results',
  }[view.phase as 'intro' | 'discuss1' | 'discuss2' | 'guess' | 'verdict'];

  // A face-down phone should still tell you when the twist lands.
  const twist = r.twist;
  useEffect(() => {
    if (twist && navigator.userActivation?.hasBeenActive) navigator.vibrate?.([120, 80, 120]);
  }, [twist]);

  return (
    <Screen dock={dock ? (isHost ? 'tall' : true) : false}>
      <Header view={view} now={now} onOpen={setSheet} />
      <AnimatePresence mode="wait">
        <motion.div
          key={view.phase}
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -16 }}
          transition={{ duration: 0.18 }}
          className="flex flex-col gap-4"
        >
          {view.phase === 'intro' && (
            <>
              {view.roundIndex === 0 && (
                <>
                  <WorldCard conceptId={view.conceptId} defaultOpen scene />
                  <Card className="!p-3">
                    <HowTo kind={r.kind} />
                  </Card>
                </>
              )}
              <PromptCard view={view} />
              <SecretPeek view={view} label={roleLabel} />
              <Btn big tone="coral" className={me.done ? '' : 'nudge'} disabled={me.done} onClick={() => act({ type: 'ready' })} data-testid="ready">
                {me.done ? 'Waiting for others…' : "Got it – I'm ready!"}
              </Btn>
            </>
          )}

          {(view.phase === 'discuss1' || view.phase === 'discuss2') && <PromptCard view={view} />}
          {view.phase === 'guess' && <Guess view={view} act={act} />}
          {view.phase === 'verdict' && <Verdict view={view} act={act} />}
        </motion.div>
      </AnimatePresence>

      <div className="mx-auto mt-2 flex items-center gap-4 text-sm font-bold opacity-70">
        <button
          className="underline"
          onClick={() => {
            setMuted(!muted);
            setMutedState(!muted);
            if (muted) unlockAudio();
          }}
          data-testid="sound-toggle"
        >
          {muted ? '🔇 Sound off' : '🔊 Sound on'}
        </button>
        <button className="underline" onClick={onLeave}>
          Leave this device's game
        </button>
      </div>

      {dock && <PlayDock view={view} act={act} skipLabel={skipLabel} secretLabel={secretLabel} onOpen={setSheet} />}

      <MissionPopup view={view} act={act} />
      <Sheet open={sheet === 'secret'} onClose={() => setSheet(null)} title={`🤫 ${roleLabel}`}>
        <SecretBody view={view} label={roleLabel} />
      </Sheet>
      <MissionSheet view={view} act={act} open={sheet === 'mission'} onClose={() => setSheet(null)} />
      <AccuseSheet view={view} act={act} open={sheet === 'spot'} onClose={() => setSheet(null)} />
      <InfoSheet view={view} open={sheet === 'info'} onClose={() => setSheet(null)} />
    </Screen>
  );
}

function Guess({ view, act }: { view: View; act: Act }) {
  const r = view.round!;
  const others = view.players.filter((p) => p.id !== view.youId);
  const [guesses, setGuesses] = useState<Record<string, string>>(r.myGuesses);
  const [picking, setPicking] = useState<string | null>(null);
  const [err, setErr] = useState('');
  const me = view.players.find((p) => p.id === view.youId)!;
  const titleOf = (id?: string) => r.options.find((o) => o.id === id)?.title;
  const chosen = Object.keys(guesses).length;

  return (
    <>
      <Card tone="sun">
        <p className="font-display text-2xl font-bold">🔍 Who is secretly who?</p>
        <p className="font-bold">Match each player to their secret. +1 for every right guess!</p>
      </Card>
      {others.length === 0 && <p className="sticker-sm rounded-2xl bg-white p-3 font-bold">Solo preview: there is nobody to guess. With friends, you would match each of them to a secret here.</p>}
      <ul className="space-y-2">
        {others.map((p) => (
          <li key={p.id}>
            <button
              onClick={() => setPicking(p.id)}
              data-testid={`guess-${p.name}`}
              className="sticker-sm flex w-full items-center gap-3 rounded-2xl bg-white p-3 text-left active:scale-[0.99]"
            >
              <Avatar i={p.avatar} size={42} />
              <span className="min-w-0 flex-1">
                <span className="block truncate font-display text-xl font-bold">{p.name}</span>
                <span className={`block truncate font-bold ${guesses[p.id] ? '' : 'opacity-50'}`}>{titleOf(guesses[p.id]) ?? 'Tap to guess…'}</span>
              </span>
              <span className="text-xl">{guesses[p.id] ? '✏️' : '👉'}</span>
            </button>
          </li>
        ))}
      </ul>
      <p className="text-center text-sm font-bold opacity-70">Next, everyone shows their secret and the others judge whether each of you really played it.</p>
      {err && <p role="alert" className="font-bold text-coral">{err}</p>}
      <Btn
        big
        tone={me.done ? 'teal' : 'coral'}
        onClick={async () => setErr((await act({ type: 'guesses', guesses })) ?? '')}
        data-testid="submit-guesses"
      >
        {me.done ? '✔ Locked in (tap to update)' : `Lock in guesses (${chosen}/${others.length})`}
      </Btn>

      <AnimatePresence>
        {picking && (
          <motion.div
            className="fixed inset-0 z-20 flex items-end justify-center bg-ink/50"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setPicking(null)}
          >
            <motion.div
              initial={{ y: 400 }}
              animate={{ y: 0 }}
              exit={{ y: 400 }}
              transition={{ type: 'spring', stiffness: 320, damping: 30 }}
              className="sticker max-h-[80dvh] w-full max-w-md overflow-y-auto rounded-t-3xl bg-cream p-4"
              onClick={(e) => e.stopPropagation()}
            >
              <h3 className="mb-3 font-display text-2xl font-bold">
                Who is {view.players.find((p) => p.id === picking)?.name}?
              </h3>
              <div className="space-y-2">
                {r.options.map((o) => {
                  const usedBy = others.find((p) => p.id !== picking && guesses[p.id] === o.id);
                  return (
                    <button
                      key={o.id}
                      onClick={() => {
                        setGuesses({ ...guesses, [picking]: o.id });
                        setPicking(null);
                      }}
                      data-testid={`opt-${o.title}`}
                      className={`sticker-sm flex w-full items-center justify-between rounded-2xl px-4 py-3 text-left font-display text-xl font-semibold ${guesses[picking] === o.id ? 'bg-sun' : 'bg-white'}`}
                    >
                      <span>
                        {o.title}
                        <span className="block text-sm font-bold opacity-70">{o.how}</span>
                      </span>
                      {usedBy && <span className="ml-2 shrink-0 text-sm font-bold opacity-60">picked for {usedBy.name}</span>}
                    </button>
                  );
                })}
                {guesses[picking] && (
                  <button
                    className="w-full py-2 font-bold underline"
                    onClick={() => {
                      const next = { ...guesses };
                      delete next[picking];
                      setGuesses(next);
                      setPicking(null);
                    }}
                  >
                    Clear my guess
                  </button>
                )}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
