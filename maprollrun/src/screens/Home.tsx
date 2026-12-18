import { useState } from 'react';
import { createRoom, joinRoom, saveSession, type Session } from '../net';

export function Home({ initialCode, onEnter }: { initialCode: string; onEnter: (s: Session) => void }) {
  const [name, setName] = useState(() => localStorage.getItem('maprollrun.name') ?? '');
  const [code, setCode] = useState(initialCode);
  const [mode, setMode] = useState<'menu' | 'join' | 'host'>(initialCode ? 'join' : 'menu');
  const [hostCode, setHostCode] = useState(() => localStorage.getItem('maprollrun.hostcode') ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const go = async (kind: 'create' | 'join') => {
    setError('');
    if (!name.trim()) return setError('Type your name first.');
    if (kind === 'join' && !/^\d{4}$/.test(code)) return setError('The room code is 4 digits.');
    if (kind === 'create' && !hostCode.trim()) return setError('Type your host code to start a game.');
    setBusy(true);
    localStorage.setItem('maprollrun.name', name.trim());
    const r = kind === 'create' ? await createRoom(name, hostCode) : await joinRoom(code, name);
    setBusy(false);
    if (!r.ok || r.unchanged || !r.playerId || !r.token) return setError(r.ok ? 'Try again.' : r.error);
    if (kind === 'create') localStorage.setItem('maprollrun.hostcode', hostCode.trim());
    const s = { code: r.view.code, playerId: r.playerId, token: r.token };
    saveSession(s);
    history.replaceState(null, '', import.meta.env.BASE_URL);
    onEnter(s);
  };

  return (
    <main className="screen home">
      <div className="logo" aria-label="Map, Roll and Run">
        <span>MAP</span><span>ROLL</span><span>&amp; RUN</span>
        <p className="sub">Race around the wheel. Find your access key. Reach the Core.</p>
        <p className="icons" aria-hidden>🚶 🚗 🚌</p>
      </div>
      <div className="card">
        <label>
          <span className="lbl">Your name</span>
          <input value={name} onChange={(e) => setName(e.target.value.slice(0, 14))} placeholder="e.g. Alex" maxLength={14} autoComplete="off" data-testid="name" />
        </label>
        {mode === 'join' && (
          <>
            <label>
              <span className="lbl">4-digit room code</span>
              <input className="code" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 4))} inputMode="numeric" pattern="[0-9]*" placeholder="1234" autoComplete="off" data-testid="code" />
            </label>
            <button className="btn go" disabled={busy} onClick={() => go('join')} data-testid="join">Join the game</button>
            <button className="btn ghost" onClick={() => { setMode('menu'); setError(''); }}>Back</button>
          </>
        )}
        {mode === 'host' && (
          <>
            <label>
              <span className="lbl">Host code</span>
              <input className="code" type="password" value={hostCode} onChange={(e) => setHostCode(e.target.value)} autoComplete="off" placeholder="Secret host code" data-testid="host-code" />
            </label>
            <p className="hint">Only people with a host code can start a game. Friends join with the room code you share.</p>
            <button className="btn go" disabled={busy} onClick={() => go('create')} data-testid="create">Create my room</button>
            <button className="btn ghost" onClick={() => { setMode('menu'); setError(''); }}>Back</button>
          </>
        )}
        {mode === 'menu' && (
          <>
            <button className="btn go" onClick={() => { setMode('join'); setError(''); }} data-testid="to-join">Join with a room code</button>
            <button className="btn ghost" onClick={() => { setMode('host'); setError(''); }} data-testid="to-host">🔑 I have a host code</button>
          </>
        )}
        {error && <p role="alert" className="error">{error}</p>}
      </div>
      <p className="hint center">2 to 12 players. One phone each.</p>
    </main>
  );
}
