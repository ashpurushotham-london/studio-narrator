import { AnimatePresence, motion } from 'framer-motion';
import { useEffect, useRef, useState } from 'react';
import type { View } from './shared/types';
import { playSiren } from './sound';

/** When anyone spots a sneak, every phone gets expanding alarm rings, a flashing 🚨 and a siren. */
export function Siren({ view }: { view: View }) {
  const key = view.round ? `${view.roundIndex}` : '';
  const count = view.round?.sirens ?? 0;
  const seen = useRef<{ key: string; count: number } | null>(null);
  const [shown, setShown] = useState(0);

  useEffect(() => {
    if (!view.round) return;
    const prev = seen.current;
    seen.current = { key, count };
    // first look at this round (or a reconnect): just catch up, no alarm
    if (!prev || prev.key !== key || count <= prev.count) return;
    setShown((n) => n + 1);
    playSiren();
    if (navigator.userActivation?.hasBeenActive) navigator.vibrate?.([200, 100, 200, 100, 200]);
    const t = setTimeout(() => setShown(0), 2600);
    return () => clearTimeout(t);
  }, [key, count, view.round]);

  return (
    <AnimatePresence>
      {shown > 0 && (
        <motion.div
          key={shown}
          className="pointer-events-none fixed inset-0 z-[60] flex items-center justify-center overflow-hidden"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.25 }}
          role="alert"
          data-testid="siren"
        >
          <div className="siren-flash absolute inset-0" />
          {[0, 1, 2, 3].map((i) => (
            <span key={i} className="siren-ring" style={{ animationDelay: `${i * 0.45}s` }} />
          ))}
          <div className="relative text-center">
            <div><p className="siren-icon text-8xl">🚨</p></div>
            <div className="mt-3"><p className="siren-text sticker rounded-2xl bg-coral px-5 py-2 font-display text-3xl font-bold text-white">Sneak spotted!</p></div>
            <p className="mt-2 rounded-xl bg-white/90 px-3 py-1 font-display text-lg font-semibold">Someone is up to something…</p>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
