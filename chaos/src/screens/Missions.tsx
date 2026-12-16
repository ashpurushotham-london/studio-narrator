import { AnimatePresence, motion } from 'framer-motion';
import { useEffect, useState } from 'react';
import type { Action, View } from '../shared/types';
import { Avatar, Btn, Sheet } from '../ui';

type Act = (a: Action) => Promise<string | null>;

const seen = new Set<string>(); // missions whose pop-up has already been shown on this device

/** The performer's private pop-up, shown once when the mission arrives. */
export function MissionPopup({ view, act }: { view: View; act: Act }) {
  const m = view.round?.mission;
  const [open, setOpen] = useState(false);
  const [shown, setShown] = useState(false);
  const arrived = !!m;

  useEffect(() => {
    if (arrived && m?.status === 'new' && !seen.has(m.text)) {
      seen.add(m.text);
      setOpen(true);
      if (navigator.userActivation?.hasBeenActive) navigator.vibrate?.([80, 60, 80]);
    }
    // only when the mission first arrives
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [arrived]);

  if (!m) return null;
  const skip = async () => {
    await act({ type: 'mission', status: 'skipped' });
    setOpen(false);
    setShown(false);
  };

  return (
    <AnimatePresence>
      {open && m.status === 'new' && (
        <motion.div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/60 p-5" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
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
                <Btn big className="mt-5 w-full" onClick={() => setShown(true)} data-testid="mission-reveal">
                  Show my mission
                </Btn>
                <button className="mt-3 font-bold underline" onClick={() => setOpen(false)}>
                  Later
                </button>
              </>
            ) : (
              <>
                <p className="mt-3 rounded-2xl bg-white p-3 font-display text-2xl font-bold leading-snug" data-testid="mission-text">{m.text}</p>
                <p className="mt-2 text-sm font-bold">
                  Do it without anyone noticing. You can re-read it any time with 🕵️ My mission (bottom left). At the end of the round the target is asked whether it happened. You score if nobody caught you; if another player spots you first, they score instead.
                </p>
                <div className="mt-5 space-y-2">
                  <Btn tone="teal" className="w-full" onClick={() => setOpen(false)} data-testid="mission-accept">
                    On it! 🤫
                  </Btn>
                  <button className="font-bold underline" onClick={skip} data-testid="mission-skip">
                    Skip, I can't do this one
                  </button>
                </div>
              </>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/** Re-read or skip your mission, tucked away in a sheet. */
export function MissionSheet({ view, act, open, onClose }: { view: View; act: Act; open: boolean; onClose: () => void }) {
  const m = view.round?.mission;
  if (!m) return null;
  return (
    <Sheet open={open} onClose={onClose} title="🕵️ Your secret mission">
      {m.status === 'new' ? (
        <>
          <p className="rounded-2xl bg-white p-3 font-display text-xl font-bold leading-snug" data-testid="mission-sheet-text">{m.text}</p>
          <Btn
            tone="white"
            className="mt-4 w-full"
            onClick={async () => {
              await act({ type: 'mission', status: 'skipped' });
              onClose();
            }}
          >
            Skip this mission
          </Btn>
        </>
      ) : (
        <p className="font-bold">Skipped. Nothing to do, enjoy the chat.</p>
      )}
    </Sheet>
  );
}

/** One accusation per round: "I think this player did a secret mission". */
export function AccuseSheet({ view, act, open, onClose }: { view: View; act: Act; open: boolean; onClose: () => void }) {
  const r = view.round!;
  const [err, setErr] = useState('');
  const others = view.players.filter((p) => p.id !== view.youId);
  const accused = view.players.find((p) => p.id === r.myAccusation);
  return (
    <Sheet open={open} onClose={onClose} title="🚨 Spotted something?">
      {accused ? (
        <p className="font-medium">
          You suspect <b>{accused.name}</b> of a secret mission. If you are right, you score at the end of the round.
        </p>
      ) : (
        <>
          <p className="mb-3 font-medium opacity-80">Someone may have a secret mission, such as quietly handing another player something. Pick who you suspect. You get one go per round, so be sure.</p>
          <div className="grid grid-cols-3 gap-2">
            {others.map((p) => (
              <button
                key={p.id}
                data-testid={`accuse-${p.name}`}
                onClick={async () => {
                  const e = await act({ type: 'accuse', suspectId: p.id });
                  setErr(e ?? '');
                  if (!e) onClose();
                }}
                className="sticker-sm flex flex-col items-center gap-1 rounded-2xl bg-white p-2 active:scale-95"
              >
                <Avatar i={p.avatar} size={44} />
                <span className="w-full truncate text-center text-sm font-semibold">{p.name}</span>
              </button>
            ))}
          </div>
          {err && <p className="mt-2 font-semibold text-coral">{err}</p>}
        </>
      )}
    </Sheet>
  );
}
