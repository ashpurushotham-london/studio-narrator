import { motion } from 'framer-motion';
import { useState } from 'react';
import type { Action, View } from '../shared/types';
import { Avatar, Btn, Card } from '../ui';

type Act = (a: Action) => Promise<string | null>;

/** After the votes: everyone shows their secret role, then judges the others. */
export function Verdict({ view, act }: { view: View; act: Act }) {
  const r = view.round!;
  const me = view.players.find((p) => p.id === view.youId)!;
  const others = view.players.filter((p) => p.id !== view.youId);
  const [verdicts, setVerdicts] = useState<Record<string, boolean>>(r.myVerdicts);
  const [answers, setAnswers] = useState<Record<string, boolean>>(
    Object.fromEntries(r.questions.filter((q) => q.answer !== null).map((q) => [q.missionId, q.answer as boolean])),
  );
  const [err, setErr] = useState('');
  const judging = r.kind !== 'scenario';
  const secretOf = (id: string) => r.secrets?.find((s) => s.playerId === id);
  const nothingToDo = !judging && r.questions.length === 0;

  return (
    <>
      <motion.div
        initial={{ scale: 0.8, rotate: -2, opacity: 0 }}
        animate={{ scale: 1, rotate: 0, opacity: 1 }}
        transition={{ type: 'spring', stiffness: 280, damping: 16 }}
        className="sticker rounded-3xl bg-teal p-5 text-center text-white"
        data-testid="my-secret-big"
      >
        <p className="font-display text-lg font-semibold uppercase tracking-wider opacity-90">
          {judging ? 'My secret was…' : 'My role was…'}
        </p>
        <p className="font-display text-5xl font-bold leading-tight" data-testid="my-secret-title">{r.mine.title}</p>
        <p className="mt-2 text-xl font-bold">{r.mine.how}</p>
        <p className="mt-3 rounded-full bg-white/25 px-3 py-1 font-display font-semibold">📱 Show your phone to the others!</p>
      </motion.div>

      {judging && (
        <Card>
          <h3 className="font-display text-2xl font-bold">Did they play their secret?</h3>
          <p className="font-bold">Now you know everyone's secret. Be honest: did they really play it during the chat?</p>
          <ul className="mt-3 space-y-3">
            {others.map((p) => {
              const s = secretOf(p.id);
              const v = verdicts[p.id];
              return (
                <li key={p.id} className="sticker-sm rounded-2xl bg-cream p-3">
                  <div className="flex items-center gap-3">
                    <Avatar i={p.avatar} size={40} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-display text-lg font-bold leading-tight">{p.name}</p>
                      <p className="font-display text-lg font-semibold text-teal">{s?.title}</p>
                    </div>
                  </div>
                  <p className="mt-1 text-sm font-bold opacity-80">{s?.how}</p>
                  <div className="mt-2 grid grid-cols-2 gap-2">
                    <button
                      aria-pressed={v === true}
                      data-testid={`verdict-yes-${p.name}`}
                      onClick={() => setVerdicts({ ...verdicts, [p.id]: true })}
                      className={`sticker-sm rounded-xl py-2 font-display text-lg font-semibold ${v === true ? 'bg-teal text-white' : 'bg-white'}`}
                    >
                      👍 Played it
                    </button>
                    <button
                      aria-pressed={v === false}
                      data-testid={`verdict-no-${p.name}`}
                      onClick={() => setVerdicts({ ...verdicts, [p.id]: false })}
                      className={`sticker-sm rounded-xl py-2 font-display text-lg font-semibold ${v === false ? 'bg-coral text-white' : 'bg-white'}`}
                    >
                      👎 Not really
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        </Card>
      )}

      {r.questions.map((q) => (
        <Card key={q.missionId} tone="sun">
          <p className="font-display text-sm font-semibold uppercase tracking-wider">🕵️ Secret mission check</p>
          <p className="font-display text-2xl font-bold leading-tight" data-testid="mission-question">{q.question}</p>
          <p className="text-sm font-bold">Answer honestly. Did it really happen?</p>
          <div className="mt-2 grid grid-cols-2 gap-2">
            <button
              aria-pressed={answers[q.missionId] === true}
              data-testid="answer-yes"
              onClick={() => setAnswers({ ...answers, [q.missionId]: true })}
              className={`sticker-sm rounded-xl py-2 font-display text-lg font-semibold ${answers[q.missionId] === true ? 'bg-teal text-white' : 'bg-white'}`}
            >
              Yes!
            </button>
            <button
              aria-pressed={answers[q.missionId] === false}
              data-testid="answer-no"
              onClick={() => setAnswers({ ...answers, [q.missionId]: false })}
              className={`sticker-sm rounded-xl py-2 font-display text-lg font-semibold ${answers[q.missionId] === false ? 'bg-coral text-white' : 'bg-white'}`}
            >
              No
            </button>
          </div>
        </Card>
      ))}

      {err && <p role="alert" className="font-bold text-coral">{err}</p>}
      {nothingToDo ? (
        <p className="sticker rounded-2xl bg-white p-3 text-center font-display text-xl font-semibold">Hang tight while the others finish up…</p>
      ) : (
        <Btn big tone={me.done ? 'teal' : 'coral'} onClick={async () => setErr((await act({ type: 'verdict', verdicts, answers })) ?? '')} data-testid="submit-verdict">
          {me.done ? '✔ Locked in (tap to update)' : 'Lock in my answers'}
        </Btn>
      )}
    </>
  );
}
