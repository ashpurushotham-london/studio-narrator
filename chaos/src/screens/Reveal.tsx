import { motion } from 'framer-motion';
import type { Action, View } from '../shared/types';
import { Avatar, Btn, Card, Chip, Screen } from '../ui';
import { KIND_INFO } from './Play';

export function Reveal({ view, act }: { view: View; act: (a: Action) => Promise<string | null> }) {
  const r = view.round!;
  const res = r.result!;
  const isHost = view.youId === view.hostId;
  const byId = Object.fromEntries(view.players.map((p) => [p.id, p]));
  const last = view.roundIndex + 1 >= view.totalRounds;

  return (
    <Screen>
      <div className="text-center">
        <Chip tone="sun">
          Round {view.roundIndex + 1} of {view.totalRounds}
        </Chip>
        <h2 className="mt-2 font-display text-4xl font-bold">The big reveal!</h2>
        <p className="font-bold opacity-80">
          {KIND_INFO[r.kind].emoji} {r.prompt}
        </p>
      </div>

      <ul className="space-y-2">
        {res.reveal.map((x, i) => {
          const p = byId[x.playerId];
          return (
            <motion.li
              key={x.playerId}
              initial={{ opacity: 0, x: -24 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: i * 0.07 }}
              className="sticker-sm rounded-2xl bg-white p-3"
            >
              <div className="flex items-center gap-3">
                <Avatar i={p.avatar} size={42} />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-display text-xl font-bold leading-tight">{p.name}</p>
                  <p className="font-display text-lg font-semibold text-teal">{x.title}</p>
                </div>
              </div>
              <p className="mt-1 text-sm font-bold opacity-80">{x.how}</p>
              {r.kind !== 'scenario' && (
                <p className="mt-1 text-sm font-bold">
                  {x.guessedBy.length === 0 ? '🕶️ Nobody spotted it!' : `🔎 Spotted by ${x.guessedBy.map((id) => byId[id]?.name).join(', ')}`}
                  {res.verdicts[x.playerId]?.total > 0 && (
                    <span className="block">
                      {res.verdicts[x.playerId].yes * 2 > res.verdicts[x.playerId].total ? '👍' : '👎'} {res.verdicts[x.playerId].yes} of {res.verdicts[x.playerId].total} said they played it
                    </span>
                  )}
                </p>
              )}
            </motion.li>
          );
        })}
      </ul>

      {res.missions.length > 0 && (
        <Card tone="coral">
          <h3 className="font-display text-xl font-bold">🕵️ Secret missions</h3>
          <ul className="mt-2 space-y-2">
            {res.missions.map((m, i) => (
              <li key={i} className="font-bold" data-testid="mission-result">
                <span className="font-display text-lg font-semibold">{byId[m.performerId]?.name}</span>: "{m.text}"
                <span className="block text-sm">
                  {m.outcome === 'success' && '✅ Pulled off unnoticed!'}
                  {m.outcome === 'caught' && `🚨 Caught by ${m.caughtBy.map((id) => byId[id]?.name).join(' & ')}!`}
                  {m.outcome === 'denied' && `🤷 ${byId[m.targetId]?.name} said it did not happen`}
                  {m.outcome === 'skipped' && '⏭️ Not attempted'}
                </span>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <p className="text-center font-bold opacity-70">🤐 Points are a secret until the very end of the game!</p>

      {r.kind !== 'secret' && (
        <Card tone="sun">
          <p className="font-bold">{res.plan ? '📋 The group made a plan! Everyone celebrates.' : '📋 No plan this time. Chaos reigns!'}</p>
        </Card>
      )}

      {isHost ? (
        <Btn big onClick={() => act({ type: 'next' })} data-testid="next-round">
          {last ? 'See the final results ➜' : 'Next round ➜'}
        </Btn>
      ) : (
        <p className="sticker rounded-2xl bg-white p-3 text-center font-display text-xl font-semibold">Waiting for the host to continue…</p>
      )}
    </Screen>
  );
}
