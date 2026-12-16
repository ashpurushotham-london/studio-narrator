import { AnimatePresence, motion } from 'framer-motion';
import { useState } from 'react';
import type { Action, View } from '../shared/types';
import { Avatar, Btn, Chip, Screen, Timer } from '../ui';

type Act = (a: Action) => Promise<string | null>;

/** Awards night: one vote for the whole game, a category at a time. */
export function Awards({ view, act, now }: { view: View; act: Act; now: number }) {
  const cats = view.awardCategories;
  const others = view.players.filter((p) => p.id !== view.youId);
  const me = view.players.find((p) => p.id === view.youId)!;
  const [votes, setVotes] = useState<Record<string, string>>(view.myAwardVotes);
  const [step, setStep] = useState(0);
  const [err, setErr] = useState('');
  const cat = cats[step];
  const last = step === cats.length - 1;
  const done = view.players.filter((p) => p.connected && p.done).length;
  const total = view.players.filter((p) => p.connected).length;

  return (
    <Screen>
      <div className="space-y-2 text-center">
        <p className="text-5xl">🏆</p>
        <h2 className="font-display text-4xl font-bold leading-tight">Awards night!</h2>
        <p className="font-bold">Think back over the whole game. Each award is voted on once. Winners get +2 points.</p>
      </div>
      <Timer now={now} startsAt={view.phaseStartedAt} endsAt={view.phaseEndsAt} />
      <p className="text-center text-sm font-bold" data-testid="done-count">
        {done} of {total} finished
      </p>

      <div className="flex justify-center gap-2" aria-hidden>
        {cats.map((c, i) => (
          <span key={c.id} className={`h-3 w-10 rounded-full border-2 border-ink ${i === step ? 'bg-sun' : votes[c.id] ? 'bg-teal' : 'bg-white'}`} />
        ))}
      </div>

      <AnimatePresence mode="wait">
        <motion.div
          key={cat.id}
          initial={{ opacity: 0, x: 40 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: -40 }}
          transition={{ duration: 0.18 }}
          className="sticker rounded-3xl bg-sun-soft p-4"
        >
          <Chip tone="sun">
            Award {step + 1} of {cats.length}
          </Chip>
          <h3 className="font-display mt-2 text-3xl font-bold leading-tight" data-testid="award-title">{cat.label}</h3>
          {others.length === 0 ? (
            <p className="mt-3 font-bold">Nobody to vote for yet.</p>
          ) : (
            <ul className="mt-4 space-y-2">
              {others.map((p) => {
                const on = votes[cat.id] === p.id;
                return (
                  <li key={p.id}>
                    <button
                      aria-pressed={on}
                      data-testid={`award-${cat.id}-${p.name}`}
                      onClick={() => setVotes({ ...votes, [cat.id]: p.id })}
                      className={`sticker-sm flex w-full items-center gap-3 rounded-2xl px-3 py-2 text-left transition active:scale-[0.98] ${on ? 'bg-sun' : 'bg-white'}`}
                    >
                      <Avatar i={p.avatar} size={40} />
                      <span className="flex-1 truncate font-display text-xl font-bold">{p.name}</span>
                      <span className="text-2xl">{on ? '🏆' : ''}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </motion.div>
      </AnimatePresence>

      {err && <p role="alert" className="font-bold text-coral">{err}</p>}
      <div className="grid grid-cols-2 gap-3">
        <Btn tone="white" disabled={step === 0} onClick={() => setStep(step - 1)}>
          ← Back
        </Btn>
        {!last ? (
          <Btn tone="coral" onClick={() => setStep(step + 1)} data-testid="award-next">
            Next →
          </Btn>
        ) : (
          <Btn tone={me.done ? 'teal' : 'coral'} onClick={async () => setErr((await act({ type: 'awardVotes', votes })) ?? '')} data-testid="submit-awards">
            {me.done ? '✔ Locked in' : 'Lock in votes'}
          </Btn>
        )}
      </div>
      {view.youId === view.hostId && (
        <Btn tone="sun" className="!text-base" onClick={() => act({ type: 'next' })} data-testid="skip-awards">
          Skip to the results ➜
        </Btn>
      )}
    </Screen>
  );
}
