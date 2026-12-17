import confetti from 'canvas-confetti';
import { motion } from 'framer-motion';
import { useState } from 'react';
import { createRoom, joinRoom, saveSession, type Session } from '../net';
import { Btn, Card, Screen } from '../ui';

export function Home({ initialCode, onEnter }: { initialCode: string; onEnter: (s: Session) => void }) {
  const [name, setName] = useState(() => localStorage.getItem('chaos.name') ?? '');
  const [code, setCode] = useState(initialCode);
  const [joining, setJoining] = useState(!!initialCode);
  const [hosting, setHosting] = useState(false);
  const [hostCode, setHostCode] = useState(() => localStorage.getItem('chaos.hostcode') ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const go = async (mode: 'create' | 'join') => {
    setError('');
    if (!name.trim()) return setError('Type your name first.');
    if (mode === 'join' && !/^\d{4}$/.test(code)) return setError('The room code is 4 digits.');
    setBusy(true);
    localStorage.setItem('chaos.name', name.trim());
    if (mode === 'create' && !hostCode.trim()) {
      setBusy(false);
      return setError('Type your host code to start a game.');
    }
    const r = mode === 'create' ? await createRoom(name, hostCode) : await joinRoom(code, name);
    setBusy(false);
    if (!r.ok || r.unchanged || !r.playerId || !r.token) return setError(r.ok ? 'Try again.' : r.error);
    if (mode === 'create') localStorage.setItem('chaos.hostcode', hostCode.trim());
    const s = { code: r.view.code, playerId: r.playerId, token: r.token };
    saveSession(s);
    history.replaceState(null, '', import.meta.env.BASE_URL);
    onEnter(s);
  };

  const first = name.trim().split(/\s+/)[0];
  const party = () => confetti({ particleCount: 70, spread: 80, origin: { y: 0.3 }, colors: ['#ff5c5c', '#ffc93c', '#19b3a6', '#2b2350'] });
  const wavy = (text: string, offset: number) =>
    [...text].map((ch, i) => (
      <span key={i} className="bob" style={{ animationDelay: `${(i + offset) * 0.12}s` }}>
        {ch}
      </span>
    ));

  return (
    <Screen>
      <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden" aria-hidden>
        {['🎉', '🕵️', '🎭', '🎈', '🤫', '🎪', '⭐', '🎲'].map((e, i) => (
          <span key={i} className="rise text-3xl" style={{ left: `${6 + i * 12}%`, animationDuration: `${9 + (i % 4) * 2}s`, animationDelay: `${i * 1.3}s` }}>
            {e}
          </span>
        ))}
      </div>
      <div className="relative z-10 mt-6 text-center">
        <p key={first || 'hi'} className="pop mb-2 font-display text-xl font-bold" data-testid="greeting">
          <span className="wave">👋</span> {first ? `Hi, ${first}!` : 'Hello, friend!'}
        </p>
        <motion.div
          initial={{ rotate: -8, scale: 0.7, opacity: 0 }}
          animate={{ rotate: -3, scale: 1, opacity: 1 }}
          transition={{ type: 'spring', stiffness: 260, damping: 14 }}
          className="inline-block cursor-pointer select-none"
          onClick={party}
          whileTap={{ scale: 0.92, rotate: 2 }}
        >
          <h1 className="font-display text-6xl font-bold leading-none tracking-tight">
            <span className="text-coral">{wavy('CHAOS', 0)}</span>
            <br />
            <span className="sticker -rotate-2 mt-1 inline-block rounded-2xl bg-sun px-4 py-1">{wavy('CLUB', 5)}</span>
          </h1>
        </motion.div>
        <p className="mt-5 text-lg font-bold">Secret personalities. Silly situations. 2 to 10 friends, one phone each.</p>
      </div>

      <Card className="relative z-10 mt-2 space-y-3">
        <label className="block">
          <span className="font-display text-lg font-semibold">Your name</span>
          <input
            value={name}
            onChange={(e) => setName(e.target.value.slice(0, 14))}
            placeholder="e.g. Alex"
            maxLength={14}
            autoComplete="off"
            className="sticker-sm mt-1 w-full rounded-xl bg-cream px-3 py-3 text-xl font-bold outline-none focus:bg-white"
          />
        </label>

        {joining ? (
          <div className="space-y-3 pt-1">
            <label className="block">
              <span className="font-display text-lg font-semibold">4-digit room code</span>
              <input
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 4))}
                inputMode="numeric"
                pattern="[0-9]*"
                placeholder="1234"
                autoComplete="off"
                className="sticker-sm mt-1 w-full rounded-xl bg-cream px-3 py-3 text-center font-display text-4xl font-bold tracking-[0.4em] outline-none focus:bg-white"
              />
            </label>
            <Btn tone="teal" big className="w-full" disabled={busy} onClick={() => go('join')}>
              Join the game
            </Btn>
            <Btn tone="white" className="w-full" onClick={() => { setJoining(false); setError(''); }}>
              Back
            </Btn>
          </div>
        ) : hosting ? (
          <div className="space-y-3 pt-1">
            <label className="block">
              <span className="font-display text-lg font-semibold">Host code</span>
              <input
                value={hostCode}
                onChange={(e) => setHostCode(e.target.value)}
                type="password"
                autoComplete="off"
                placeholder="Secret host code"
                data-testid="host-code"
                className="sticker-sm mt-1 w-full rounded-xl bg-cream px-3 py-3 text-center font-display text-3xl font-bold tracking-[0.3em] outline-none focus:bg-white"
              />
            </label>
            <p className="text-sm font-bold opacity-70">Only people with a host code can start a game. Friends join with the room code you share.</p>
            <Btn big className="btn-shine w-full" disabled={busy} onClick={() => go('create')} data-testid="create-room">
              Create my room
            </Btn>
            <Btn tone="white" className="w-full" onClick={() => { setHosting(false); setError(''); }}>
              Back
            </Btn>
          </div>
        ) : (
          <div className="space-y-3 pt-1">
            <Btn tone="teal" big className="btn-shine w-full" onClick={() => { setJoining(true); setError(''); }}>
              Join with a room code
            </Btn>
            <Btn tone="white" className="w-full" onClick={() => { setHosting(true); setError(''); }} data-testid="host-start">
              🔑 I have a host code
            </Btn>
          </div>
        )}
        {error && <p role="alert" className="rounded-xl bg-coral-soft px-3 py-2 font-bold text-coral">{error}</p>}
      </Card>

      <p className="text-center text-sm font-bold opacity-70">
        One game per session. Everyone just needs a phone and a browser.
      </p>
    </Screen>
  );
}
