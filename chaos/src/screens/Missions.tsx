import { AnimatePresence, motion } from 'framer-motion';
import { useEffect, useState } from 'react';
import type { Action, View } from '../shared/types';
import { Avatar, Btn, Card } from '../ui';

type Act = (a: Action) => Promise<string | null>;

const seen = new Set<string>(); // missions whose pop-up has already been shown on this device

/** The performer's private mission: a pop-up when it arrives, then a small card to re-read it. */
export function MissionPanel({ view, act }: { view: View; act: Act }) {
  const m = view.round?.mission;
  const [open, setOpen] = useState(false); // pop-up showing
  const [shown, setShown] = useState(false); // text revealed
  const [peek, setPeek] = useState(false);
  const arrived = !!m;

  useEffect(() => {
    if (arrived && m?.status === 'new' && !seen.has(m.text)) {
      seen.add(m.text);
      setOpen(true);
      navigator.vibrate?.([80, 60, 80]);
    }
    // only when the mission first arrives
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [arrived]);

  if (!m) return null;
  const answer = async (status: 'done' | 'skipped') => {
    await act({ type: 'mission', status });
    setOpen(false);
    setShown(false);
    setPeek(false);
  };

  return (
    <>
      <AnimatePresence>
        {open && m.status === 'new' && (
          <motion.div className="fixed inset-0 z-30 flex items-center justify-center bg-ink/60 p-4" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <motion.div
              initial={{ scale: 0.7, rotate: -4 }}
              animate={{ scale: 1, rotate: 0 }}
              transition={{ type: 'spring', stiffness: 300, damping: 15 }}
              className="sticker w-full max-w-sm rounded-3xl bg-sun p-5 text-center"
              data-testid="mission-popup"
            >
              <p className="text-5xl">🕵️</p>
              <h3 className="font-display text-3xl font-bold">Secret mission!</h3>
              {!shown ? (
                <>
                  <p className="mt-2 font-bold">Check nobody is looking, then reveal it.</p>
                  <Btn big className="mt-4 w-full" onClick={() => setShown(true)} data-testid="mission-reveal">
                    Show my mission
                  </Btn>
                  <button className="mt-3 font-bold underline" onClick={() => setOpen(false)}>
                    Later
                  </button>
                </>
              ) : (
                <>
                  <p className="font-display mt-3 rounded-2xl bg-white p-3 text-2xl font-bold leading-snug" data-testid="mission-text">{m.text}</p>
                  <p className="mt-2 text-sm font-bold">Do it without anyone noticing. If another player spots you, they score instead.</p>
                  <div className="mt-4 space-y-2">
                    <Btn tone="teal" className="w-full" onClick={() => answer('done')} data-testid="mission-done">
                      ✅ I did it
                    </Btn>
                    <Btn tone="white" className="w-full" onClick={() => setOpen(false)}>
                      Not yet, I'm on it
                    </Btn>
                    <button className="font-bold underline" onClick={() => answer('skipped')} data-testid="mission-skip">
                      Skip, I can't do this one
                    </button>
                  </div>
                </>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <Card tone="sun">
        <div className="flex items-center justify-between gap-2">
          <p className="font-display text-xl font-bold">🕵️ Your secret mission</p>
          {m.status === 'done' && <span className="font-display font-bold">✅ Done</span>}
          {m.status === 'skipped' && <span className="font-display font-bold opacity-70">Skipped</span>}
        </div>
        {m.status === 'new' ? (
          <>
            {peek ? (
              <>
                <p className="mt-1 font-bold">{m.text}</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  <Btn tone="teal" className="!px-3 !py-1.5 !text-base" onClick={() => answer('done')}>
                    ✅ I did it
                  </Btn>
                  <Btn tone="white" className="!px-3 !py-1.5 !text-base" onClick={() => answer('skipped')}>
                    Skip it
                  </Btn>
                  <Btn tone="white" className="!px-3 !py-1.5 !text-base" onClick={() => setPeek(false)}>
                    Hide
                  </Btn>
                </div>
              </>
            ) : (
              <button className="mt-1 font-display font-semibold underline" onClick={() => setPeek(true)} data-testid="mission-peek">
                Tap to read it again
              </button>
            )}
          </>
        ) : (
          <p className="mt-1 font-bold">{m.status === 'done' ? 'Now act completely natural. 😇' : 'No problem, enjoy the chat!'}</p>
        )}
      </Card>
    </>
  );
}

/** One accusation per round: "I think this player did a secret mission". */
export function AccuseCard({ view, act }: { view: View; act: Act }) {
  const r = view.round!;
  const [picking, setPicking] = useState(false);
  const [err, setErr] = useState('');
  const others = view.players.filter((p) => p.id !== view.youId);
  if (!r.canAccuse && !r.myAccusation) return null;
  const accused = view.players.find((p) => p.id === r.myAccusation);
  return (
    <>
      {accused ? (
        <Card tone="coral">
          <p className="font-display text-lg font-bold">🚨 You suspect {accused.name} of a secret mission.</p>
          <p className="text-sm font-bold">If you're right you score at the end of the round.</p>
        </Card>
      ) : (
        <button
          onClick={() => setPicking(true)}
          data-testid="accuse"
          className="sticker-sm w-full rounded-2xl bg-coral-soft px-4 py-3 text-left active:scale-[0.99]"
        >
          <span className="font-display block text-lg font-bold">🚨 Spotted something sneaky?</span>
          <span className="block text-sm font-bold">Someone may have a secret mission. Tap to accuse a player (one go per round).</span>
        </button>
      )}
      <AnimatePresence>
        {picking && (
          <motion.div className="fixed inset-0 z-20 flex items-end justify-center bg-ink/50" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setPicking(false)}>
            <motion.div
              initial={{ y: 400 }}
              animate={{ y: 0 }}
              exit={{ y: 400 }}
              transition={{ type: 'spring', stiffness: 320, damping: 30 }}
              className="sticker max-h-[80dvh] w-full max-w-md overflow-y-auto rounded-t-3xl bg-cream p-4"
              onClick={(e) => e.stopPropagation()}
            >
              <h3 className="font-display text-2xl font-bold">Who is up to something?</h3>
              <p className="mb-3 font-bold">You only get one accusation each round, so be sure!</p>
              <div className="grid grid-cols-3 gap-2">
                {others.map((p) => (
                  <button
                    key={p.id}
                    data-testid={`accuse-${p.name}`}
                    onClick={async () => {
                      const e = await act({ type: 'accuse', suspectId: p.id });
                      setErr(e ?? '');
                      if (!e) setPicking(false);
                    }}
                    className="sticker-sm flex flex-col items-center gap-1 rounded-2xl bg-white p-2 active:scale-95"
                  >
                    <Avatar i={p.avatar} size={44} />
                    <span className="w-full truncate text-center text-sm font-bold">{p.name}</span>
                  </button>
                ))}
              </div>
              {err && <p className="mt-2 font-bold text-coral">{err}</p>}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
