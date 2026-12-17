import { motion } from 'framer-motion';
import QRCode from 'qrcode';
import { useEffect, useState } from 'react';
import { PACES } from '../shared/engine';
import { CONCEPTS } from '../shared/content';
import { MAX_PLAYERS, MIN_PLAYERS, type Action, type View } from '../shared/types';
import { joinUrl, playedConcepts } from '../net';
import { Avatar, Btn, Card, Chip, Screen } from '../ui';
import { WorldCard } from './Play';
import { worldVars } from '../theme';

export function Lobby({ view, act, onLeave }: { view: View; act: (a: Action) => Promise<string | null>; onLeave: () => void }) {
  const isHost = view.youId === view.hostId;
  const [qr, setQr] = useState('');
  const [msg, setMsg] = useState('');
  const url = joinUrl(view.code);
  const played = playedConcepts();
  const host = view.players.find((p) => p.isHost);

  useEffect(() => {
    QRCode.toDataURL(url, { margin: 1, width: 360, color: { dark: '#2B2350', light: '#FFFFFF' } }).then(setQr);
  }, [url]);

  const run = async (a: Action) => setMsg((await act(a)) ?? '');
  const need = MIN_PLAYERS - view.players.length;
  const canStart = isHost && need <= 0 && !!view.conceptId;

  const share = async () => {
    try {
      if (navigator.share) await navigator.share({ title: 'Chaos Club', text: `Join my Chaos Club game! Code ${view.code}`, url });
      else {
        await navigator.clipboard.writeText(url);
        setMsg('Link copied!');
      }
    } catch {
      /* cancelled */
    }
  };

  return (
    <Screen>
      <Card tone="sun" className="text-center">
        <p className="font-display text-lg font-semibold">Join with code</p>
        <motion.p
          initial={{ scale: 0.6 }}
          animate={{ scale: 1 }}
          transition={{ type: 'spring', stiffness: 300, damping: 12 }}
          data-testid="room-code"
          className="font-display text-7xl font-bold leading-none tracking-[0.15em]"
        >
          {view.code}
        </motion.p>
        {qr && <img src={qr} alt={`QR code to join room ${view.code}`} className="sticker-sm mx-auto mt-3 w-44 rounded-2xl bg-white p-1" />}
        <p className="mt-2 text-sm font-bold">Scan the QR or type the code at this page.</p>
        <Btn tone="white" className="mt-3" onClick={share}>
          Share invite link
        </Btn>
      </Card>

      <Card>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="font-display text-2xl font-bold">Players</h2>
          <Chip tone={need <= 0 ? 'teal' : 'coral'}>
            {view.players.length}/{MAX_PLAYERS}
          </Chip>
        </div>
        <ul className="grid grid-cols-2 gap-2">
          {view.players.map((p) => (
            <motion.li
              layout
              key={p.id}
              initial={{ scale: 0.6, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              className="sticker-sm lift flex items-center gap-2 rounded-2xl bg-cream p-2"
            >
              <Avatar i={p.avatar} size={38} dim={!p.connected} />
              <span className="min-w-0 flex-1 truncate font-bold">
                {p.name}
                {p.id === view.youId && <span className="opacity-60"> (you)</span>}
              </span>
              {p.isHost && <span title="Host">👑</span>}
              {isHost && !p.isHost && (
                <button aria-label={`Remove ${p.name}`} className="px-1 text-lg font-bold opacity-60" onClick={() => run({ type: 'kick', targetId: p.id })}>
                  ✕
                </button>
              )}
            </motion.li>
          ))}
        </ul>
        {need > 0 && <p className="mt-3 text-center font-bold">Waiting for {need} more player{need === 1 ? '' : 's'}…</p>}
        {view.players.length === 1 && (
          <p className="mt-3 rounded-xl bg-sun-soft px-3 py-2 text-center text-sm font-bold">
            Solo preview: you can start alone to look around. Guessing, judging, missions and awards need friends.
          </p>
        )}
      </Card>

      <Card className="!bg-[var(--world-soft,var(--color-teal-soft))]">
        <h2 className="font-display text-2xl font-bold">Tonight's concept</h2>
        <p className="mb-3 text-sm font-bold">{isHost ? 'Pick one. Each session plays a single concept.' : `${host?.name ?? 'The host'} is choosing…`}</p>
        <div className="space-y-2">
          {CONCEPTS.map((c) => {
            const on = view.conceptId === c.id;
            return (
              <div key={c.id} className="space-y-2" style={on ? worldVars(c.id) : undefined}>
              <button
                disabled={!isHost}
                onClick={() => run({ type: 'setConcept', conceptId: c.id })}
                data-testid={`concept-${c.id}`}
                aria-pressed={on}
                className={`sticker-sm flex w-full items-center gap-3 rounded-2xl p-3 text-left transition ${on ? 'bg-[var(--world)] text-[var(--world-ink)]' : 'bg-white'} ${isHost ? 'active:scale-[0.98]' : ''}`}
              >
                <span className="text-4xl">{c.emoji}</span>
                <span className="flex-1">
                  <span className="font-display block text-xl font-bold leading-tight">{c.name}</span>
                  <span className="block text-sm font-bold opacity-80">{c.tagline}</span>
                </span>
                {played.includes(c.id) && <Chip tone="white">Played</Chip>}
              </button>
              {on && (
                <div className="pop">
                  <WorldCard conceptId={c.id} defaultOpen scene />
                </div>
              )}
              </div>
            );
          })}
        </div>
      </Card>

      {isHost && (
        <Card>
          <h2 className="font-display text-xl font-bold">Game settings</h2>
          <p className="mt-2 text-sm font-bold">Pace</p>
          <div className="mt-1 grid grid-cols-3 gap-2">
            {(Object.keys(PACES) as (keyof typeof PACES)[]).map((k) => (
              <button
                key={k}
                onClick={() => run({ type: 'setSettings', pace: k })}
                aria-pressed={view.settings.pace === k}
                className={`sticker-sm rounded-xl px-2 py-2 font-display font-semibold ${view.settings.pace === k ? 'bg-sun' : 'bg-white'}`}
              >
                {PACES[k].label}
                <span className="block text-xs font-bold opacity-70">{PACES[k].blurb}</span>
              </button>
            ))}
          </div>
          <button
            onClick={() => run({ type: 'setSettings', easy: !view.settings.easy })}
            aria-pressed={!!view.settings.easy}
            data-testid="easy-lobby"
            className={`sticker-sm mt-3 flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left ${view.settings.easy ? 'bg-sun' : 'bg-white'}`}
          >
            <span className="text-2xl">💡</span>
            <span className="flex-1">
              <span className="font-display block font-semibold">Easy mode: {view.settings.easy ? 'on' : 'off'}</span>
              <span className="block text-xs font-bold opacity-70">Shows ready-made ideas for each topic. Great for first-timers. You can switch it during the game.</span>
            </span>
          </button>
          <p className="mt-3 text-sm font-bold">Rounds</p>
          <div className="mt-1 grid grid-cols-2 gap-2">
            {([3, 2] as const).map((n) => (
              <button
                key={n}
                onClick={() => run({ type: 'setSettings', rounds: n })}
                aria-pressed={view.settings.rounds === n}
                className={`sticker-sm rounded-xl px-2 py-2 font-display font-semibold ${view.settings.rounds === n ? 'bg-sun' : 'bg-white'}`}
              >
                {n} rounds
                <span className="block text-xs font-bold opacity-70">{n === 3 ? 'Secret + Situation + Mix' : 'Secret + Mix'}</span>
              </button>
            ))}
          </div>
        </Card>
      )}

      {msg && <p role="alert" className="rounded-xl bg-coral-soft px-3 py-2 text-center font-bold text-coral">{msg}</p>}

      <div className="space-y-3">
        {isHost ? (
          <Btn big className="w-full" disabled={!canStart} onClick={() => run({ type: 'start' })} data-testid="start">
            {need > 0 ? `Need ${need} more player${need === 1 ? '' : 's'}` : !view.conceptId ? 'Pick a concept to start' : "Let's go!"}
          </Btn>
        ) : (
          <p className="sticker rounded-2xl bg-white p-3 text-center font-display text-xl font-semibold">Waiting for {host?.name ?? 'the host'} to start…</p>
        )}
        <Btn
          tone="white"
          className="w-full"
          onClick={async () => {
            await act({ type: 'leave' });
            onLeave();
          }}
        >
          Leave room
        </Btn>
      </div>
    </Screen>
  );
}
