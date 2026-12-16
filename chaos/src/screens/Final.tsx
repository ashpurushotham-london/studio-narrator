import confetti from 'canvas-confetti';
import { motion } from 'framer-motion';
import { useEffect } from 'react';
import { CONCEPTS } from '../shared/content';
import type { Action, View } from '../shared/types';
import { markPlayed } from '../net';
import { Avatar, Btn, Card, Screen } from '../ui';

export function Final({ view, act, onLeave }: { view: View; act: (a: Action) => Promise<string | null>; onLeave: () => void }) {
  const isHost = view.youId === view.hostId;
  const ranked = [...view.players].sort((a, b) => b.score - a.score);
  const top = ranked[0]?.score ?? 0;
  const winners = ranked.filter((p) => p.score === top);
  const concept = CONCEPTS.find((c) => c.id === view.conceptId);
  const byId = Object.fromEntries(view.players.map((p) => [p.id, p]));

  useEffect(() => {
    if (view.conceptId) markPlayed(view.conceptId);
    const colors = ['#FF5C5C', '#FFC93C', '#19B3A6', '#2B2350'];
    confetti({ particleCount: 140, spread: 90, origin: { y: 0.3 }, colors });
    const t = setTimeout(() => confetti({ particleCount: 90, spread: 120, origin: { y: 0.4 }, colors }), 700);
    return () => clearTimeout(t);
  }, [view.conceptId]);

  return (
    <Screen>
      <div className="text-center">
        <p className="font-display text-lg font-semibold">
          {concept?.emoji} {concept?.name} complete!
        </p>
        <motion.h2
          initial={{ scale: 0.5, rotate: -6, opacity: 0 }}
          animate={{ scale: 1, rotate: 0, opacity: 1 }}
          transition={{ type: 'spring', stiffness: 260, damping: 14 }}
          className="font-display text-5xl font-bold leading-tight"
          data-testid="winner"
        >
          {winners.length > 1 ? "It's a tie!" : `${winners[0]?.name} wins!`}
        </motion.h2>
        <div className="mt-3 flex justify-center gap-2">
          {winners.map((w) => (
            <div key={w.id} className="text-center">
              <Avatar i={w.avatar} size={72} />
              <p className="font-display text-lg font-bold">{w.name}</p>
            </div>
          ))}
        </div>
        <p className="mt-2 font-bold">Everyone's a winner in Chaos Club. 🎉</p>
      </div>

      <Card>
        <h3 className="font-display text-2xl font-bold">Final scores</h3>
        <ol className="mt-2 space-y-2">
          {ranked.map((p, i) => (
            <motion.li
              key={p.id}
              initial={{ opacity: 0, x: -20 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: 0.15 + i * 0.08 }}
              className="flex items-center gap-3"
            >
              <span className="w-6 text-center font-display text-xl font-bold">{i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : i + 1}</span>
              <Avatar i={p.avatar} size={36} />
              <span className="flex-1 truncate font-bold">{p.name}</span>
              <span className="font-display text-2xl font-bold">{p.score}</span>
            </motion.li>
          ))}
        </ol>
      </Card>

      {view.awards && view.awards.length > 0 && (
        <Card tone="sun">
          <h3 className="font-display text-2xl font-bold">Awards</h3>
          <ul className="mt-2 space-y-2">
            {view.awards.map((a) => (
              <li key={a.id} className="sticker-sm rounded-2xl bg-white p-3">
                <p className="font-display text-lg font-bold">🏅 {a.title}</p>
                <p className="font-bold">{a.playerIds.map((id) => byId[id]?.name).join(' & ')}</p>
                <p className="text-sm font-semibold opacity-70">{a.blurb}</p>
              </li>
            ))}
          </ul>
        </Card>
      )}

      {view.awardResult && (
        <Card>
          <h3 className="font-display text-2xl font-bold">🏆 Awards night</h3>
          <ul className="mt-2 space-y-2">
            {view.awardResult.categories.map((c) => (
              <li key={c.id} className="sticker-sm rounded-2xl bg-cream p-3">
                <p className="font-display text-base font-semibold opacity-80">{c.label}</p>
                <p className="font-display text-xl font-bold" data-testid={`award-winner-${c.id}`}>
                  {c.winners.length ? c.winners.map((id) => byId[id]?.name).join(' & ') + '  (+2)' : 'No votes'}
                </p>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <Card tone="teal" className="text-center">
        <p className="font-display text-xl font-bold">📋 Group plans made: {view.groupPlans}</p>
      </Card>

      <div className="space-y-3">
        {isHost ? (
          <Btn big onClick={() => act({ type: 'again' })} data-testid="again">
            Back to the lobby
          </Btn>
        ) : (
          <p className="sticker rounded-2xl bg-white p-3 text-center font-display text-lg font-semibold">The host can start another game.</p>
        )}
        <Btn tone="white" className="w-full" onClick={onLeave}>
          Leave
        </Btn>
      </div>
    </Screen>
  );
}
