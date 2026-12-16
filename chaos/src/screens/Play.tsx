import { AnimatePresence, motion } from 'framer-motion';
import { useState } from 'react';
import { CONCEPTS } from '../shared/content';
import type { Action, RoundKind, View } from '../shared/types';
import { Avatar, Btn, Card, Chip, Pop, Screen, Timer } from '../ui';
import { AccuseCard, MissionPanel } from './Missions';
import { Verdict } from './Verdict';

export const KIND_INFO: Record<RoundKind, { name: string; emoji: string; blurb: string; steps: string[] }> = {
  secret: {
    name: 'Secret Personality',
    emoji: '🎭',
    blurb: 'Chat about the topic while secretly playing your personality. Can the others spot it?',
    steps: [
      'Together: chat about the topic until the group agrees on an answer. Any silly answer counts.',
      'Secretly: while you chat, play your personality in how you talk. Do not say what it is!',
      'Afterwards: guess which personality each friend was playing and vote for the funniest moment. Then everyone shows their secret, and you judge whether the others really played theirs.',
    ],
  },
  scenario: {
    name: 'What On Earth?!',
    emoji: '🌍',
    blurb: 'Solve a silly challenge together. Everyone has a role to play up.',
    steps: [
      'Together: come up with a silly idea or plan for the challenge.',
      'Your role is not secret. Use it to shape how you chip in, and play it up!',
      'Afterwards: vote for the funniest, most creative and best ideas.',
    ],
  },
  hybrid: {
    name: 'Secret Situation',
    emoji: '🕵️',
    blurb: 'Solve the situation as a team while secretly pushing your own agenda.',
    steps: [
      'Together: work out how to deal with the situation as a team.',
      'Secretly: keep nudging the group towards your own agenda. Do not say what it is!',
      'Afterwards: guess each friend\'s agenda and vote. Then everyone shows their agenda, and you judge whether the others really pushed theirs.',
    ],
  },
};

function HowTo({ kind, defaultOpen }: { kind: RoundKind; defaultOpen: boolean }) {
  const info = KIND_INFO[kind];
  return (
    <details open={defaultOpen} className="sticker-sm rounded-2xl bg-white p-3">
      <summary className="cursor-pointer font-display text-lg font-bold">
        {info.emoji} How this round works
      </summary>
      <ol className="mt-2 list-decimal space-y-1 pl-5 font-bold">
        {info.steps.map((t) => (
          <li key={t}>{t}</li>
        ))}
      </ol>
      <p className="mt-2 rounded-xl bg-sun-soft px-3 py-2 font-bold">
        🕵️ Heads-up: during the chat, one or two players may get a secret mission, like handing someone something without anyone noticing. Spot one? Tap the 🚨 button!
      </p>
    </details>
  );
}

export function WorldCard({ conceptId, defaultOpen }: { conceptId: string | null; defaultOpen: boolean }) {
  const c = CONCEPTS.find((x) => x.id === conceptId);
  if (!c) return null;
  return (
    <details open={defaultOpen} className="sticker-sm rounded-2xl bg-teal-soft p-3" data-testid="world">
      <summary className="cursor-pointer font-display text-lg font-bold">
        {c.emoji} {c.world.title}
      </summary>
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

function Header({ view, now }: { view: View; now: number }) {
  const r = view.round!;
  const info = KIND_INFO[r.kind];
  const connected = view.players.filter((p) => p.connected);
  const done = connected.filter((p) => p.done).length;
  const showDone = view.phase === 'intro' || view.phase === 'guess' || view.phase === 'vote' || view.phase === 'verdict';
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <Chip tone="sun">
          Round {view.roundIndex + 1} of {view.totalRounds}
        </Chip>
        <Chip tone="white">
          {info.emoji} {info.name}
        </Chip>
      </div>
      <Timer now={now} startsAt={view.phaseStartedAt} endsAt={view.phaseEndsAt} />
      {showDone && (
        <p className="text-center text-sm font-bold" data-testid="done-count">
          {done} of {connected.length} ready
        </p>
      )}
    </div>
  );
}

function SecretPeek({ view, label }: { view: View; label: string }) {
  const [open, setOpen] = useState(false);
  const r = view.round!;
  return (
    <div>
      <AnimatePresence mode="wait" initial={false}>
        {open ? (
          <motion.div
            key="open"
            initial={{ rotateX: 90, opacity: 0 }}
            animate={{ rotateX: 0, opacity: 1 }}
            exit={{ rotateX: 90, opacity: 0 }}
            className="sticker rounded-3xl bg-teal p-4 text-white"
          >
            <p className="font-display text-sm font-semibold uppercase tracking-wider opacity-90">{label}</p>
            <p className="font-display text-3xl font-bold leading-tight" data-testid="secret-title">{r.mine.title}</p>
            <p className="mt-1 text-lg font-bold">{r.mine.how}</p>
            {r.mine.example && <p className="mt-2 rounded-xl bg-white/20 px-3 py-2 font-bold">Might sound like: {r.mine.example}</p>}
            <button className="mt-3 rounded-full bg-white/25 px-3 py-1 font-display font-semibold" onClick={() => setOpen(false)}>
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
    </div>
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
          <Card tone="coral">
            <p className="font-display text-sm font-semibold uppercase tracking-wider text-coral">⚡ Plot twist!</p>
            <p className="font-display text-2xl font-bold leading-tight" data-testid="twist">{r.twist}</p>
            {r.twistNote && <p className="mt-1 font-bold">What that means: {r.twistNote}</p>}
          </Card>
        </Pop>
      )}
    </div>
  );
}

function HostBar({ view, act, skipLabel }: { view: View; act: Act; skipLabel: string }) {
  if (view.youId !== view.hostId) return null;
  const r = view.round!;
  const canSwap = view.phase === 'intro' || view.phase === 'discuss1';
  const canPlan = r.kind !== 'secret' && (view.phase === 'discuss2' || view.phase === 'guess' || view.phase === 'vote');
  return (
    <div className="sticker-sm space-y-2 rounded-2xl bg-white p-3">
      <p className="font-display text-sm font-semibold uppercase tracking-wider opacity-70">👑 Host controls</p>
      <div className="flex flex-wrap gap-2">
        {canSwap && (
          <Btn tone="white" className="!px-3 !py-1.5 !text-base" onClick={() => act({ type: 'reroll' })}>
            🔄 Swap prompt
          </Btn>
        )}
        {view.phase !== 'guess' && view.phase !== 'vote' && (
          <Btn tone={view.settings.easy ? 'teal' : 'white'} className="!px-3 !py-1.5 !text-base" onClick={() => act({ type: 'setSettings', easy: !view.settings.easy })} data-testid="easy-toggle">
            {view.settings.easy ? '💡 Easy mode: on' : '💡 Easy mode: off'}
          </Btn>
        )}
        {canPlan && (
          <Btn tone={r.plan ? 'teal' : 'white'} className="!px-3 !py-1.5 !text-base" onClick={() => act({ type: 'plan', value: !r.plan })}>
            {r.plan ? '✅ We made a plan!' : '📋 We made a plan'}
          </Btn>
        )}
        <Btn tone="sun" className="!px-3 !py-1.5 !text-base" onClick={() => act({ type: 'next' })} data-testid="skip">
          {skipLabel}
        </Btn>
      </div>
    </div>
  );
}

export function Play({ view, act, now, onLeave }: { view: View; act: Act; now: number; onLeave: () => void }) {
  const r = view.round!;
  const me = view.players.find((p) => p.id === view.youId)!;
  return (
    <Screen>
      <Header view={view} now={now} />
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
              <WorldCard conceptId={view.conceptId} defaultOpen={view.roundIndex === 0} />
              <HowTo kind={r.kind} defaultOpen={view.roundIndex === 0} />
              <PromptCard view={view} />
              <SecretPeek view={view} label={r.kind === 'scenario' ? 'Your role (feel free to share it!)' : 'Your secret'} />
              <Btn big tone="coral" disabled={me.done} onClick={() => act({ type: 'ready' })} data-testid="ready">
                {me.done ? 'Waiting for others…' : "Got it – I'm ready!"}
              </Btn>
              <HostBar view={view} act={act} skipLabel="Start discussing ➜" />
            </>
          )}

          {(view.phase === 'discuss1' || view.phase === 'discuss2') && (
            <>
              <PromptCard view={view} />
              <Card tone="teal" className="text-center">
                <p className="font-display text-2xl font-bold">💬 Phones down, talk it out!</p>
                <p className="font-bold">
                  {view.phase === 'discuss1' ? 'A twist is coming soon…' : r.kind === 'scenario' ? 'Fold the twist into your idea.' : 'Work the twist in, and stay in character.'}
                </p>
              </Card>
              <MissionPanel view={view} act={act} />
              <AccuseCard view={view} act={act} />
              <SecretPeek view={view} label={r.kind === 'scenario' ? 'Your role' : 'Your secret'} />
              <HowTo kind={r.kind} defaultOpen={false} />
              <WorldCard conceptId={view.conceptId} defaultOpen={false} />
              <HostBar view={view} act={act} skipLabel={view.phase === 'discuss1' ? 'Reveal the twist ➜' : r.kind === 'scenario' ? 'Go to voting ➜' : 'Start guessing ➜'} />
            </>
          )}

          {(view.phase === 'guess' || view.phase === 'vote') && (
            <>
              <MissionPanel view={view} act={act} />
              <AccuseCard view={view} act={act} />
            </>
          )}
          {view.phase === 'guess' && <Guess view={view} act={act} />}
          {view.phase === 'vote' && <Vote view={view} act={act} />}
          {view.phase === 'verdict' && <Verdict view={view} act={act} />}
          {(view.phase === 'guess' || view.phase === 'vote' || view.phase === 'verdict') && (
            <HostBar
              view={view}
              act={act}
              skipLabel={view.phase === 'guess' ? 'Skip to voting ➜' : view.phase === 'vote' ? 'Show the secrets ➜' : 'Show results ➜'}
            />
          )}
        </motion.div>
      </AnimatePresence>
      <button className="mx-auto mt-2 text-sm font-bold underline opacity-60" onClick={onLeave}>
        Leave this device's game
      </button>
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
      <p className="text-center text-sm font-bold opacity-70">Later, the others will judge whether you played your secret. No ticking your own box!</p>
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

function Vote({ view, act }: { view: View; act: Act }) {
  const r = view.round!;
  const others = view.players.filter((p) => p.id !== view.youId);
  const [votes, setVotes] = useState<Record<string, string>>(r.myVotes);
  const [err, setErr] = useState('');
  const me = view.players.find((p) => p.id === view.youId)!;
  return (
    <>
      <Card tone="coral">
        <p className="font-display text-2xl font-bold">🗳️ Time to vote!</p>
        <p className="font-bold">Winners earn +1 point. You can't vote for yourself.</p>
      </Card>
      {r.categories.map((cat) => (
        <Card key={cat.id}>
          <h3 className="font-display text-xl font-bold">{cat.label}</h3>
          <div className="mt-2 grid grid-cols-3 gap-2">
            {others.map((p) => {
              const on = votes[cat.id] === p.id;
              return (
                <button
                  key={p.id}
                  aria-pressed={on}
                  data-testid={`vote-${cat.id}-${p.name}`}
                  onClick={() => setVotes({ ...votes, [cat.id]: p.id })}
                  className={`sticker-sm flex flex-col items-center gap-1 rounded-2xl p-2 transition active:scale-95 ${on ? 'bg-sun' : 'bg-cream'}`}
                >
                  <Avatar i={p.avatar} size={40} />
                  <span className="w-full truncate text-center text-sm font-bold">{p.name}</span>
                </button>
              );
            })}
          </div>
        </Card>
      ))}
      {err && <p role="alert" className="font-bold text-coral">{err}</p>}
      <Btn big tone={me.done ? 'teal' : 'coral'} onClick={async () => setErr((await act({ type: 'votes', votes })) ?? '')} data-testid="submit-votes">
        {me.done ? '✔ Votes in (tap to update)' : 'Lock in my votes'}
      </Btn>
    </>
  );
}
