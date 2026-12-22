import { useState } from 'react';
import { createRoom, joinRoom, saveSession, type Session } from '../net';
import { Die, Logo, Scene } from '../HomeArt';
import { UnoCard } from '../UnoCard';
import { TransportIcon } from '../TransportIcon';

export function Home({ initialCode, onEnter }: { initialCode: string; onEnter: (s: Session) => void }) {
  const [name, setName] = useState(() => localStorage.getItem('maprollrun.name') ?? '');
  const [code, setCode] = useState(initialCode);
  const [mode, setMode] = useState<'join' | 'host'>('join');
  const [hostCode, setHostCode] = useState(() => localStorage.getItem('maprollrun.hostcode') ?? '');
  const [focused, setFocused] = useState(false);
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
    <main className="dd">
      <div className="dd-sun" aria-hidden />
      <header className="dd-head">
        <h1 className="dd-h1"><Logo /></h1>
        <p className="dd-tag">Roll to race. Play to win.<br />Drift to the Core castle.</p>
        <p className="dd-pill">2–12 players · one phone each</p>
      </header>

      <div className="dd-stage" aria-hidden>
        <Scene />
        <Die n={5} className="d1" />
        <Die n={6} className="d2" />
        <div className="dd-cards">
          <span className="k1"><UnoCard kind="flood" /></span>
          <span className="k2"><UnoCard kind="rain" /></span>
          <span className="k3"><UnoCard kind="turbo" /></span>
        </div>
      </div>

      <section className="dd-panel">
        <label className="dd-field">
          <span className="dd-lbl">Your name</span>
          <input value={name} onChange={(e) => setName(e.target.value.slice(0, 14))} placeholder="e.g. Alex" maxLength={14} autoComplete="off" data-testid="name" />
        </label>
        {mode === 'join' ? (
          <>
            <div className="dd-field">
              <span className="dd-lbl">Room code</span>
              <div className="otp">
                {[0, 1, 2, 3].map((i) => (
                  <span key={i} className={`otp-box${code[i] ? ' on' : ''}${focused && i === Math.min(code.length, 3) ? ' cur' : ''}`}>{code[i] ?? ''}</span>
                ))}
                <input
                  className="otp-in" value={code} aria-label="4-digit room code" data-testid="code"
                  onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 4))}
                  onFocus={() => setFocused(true)} onBlur={() => setFocused(false)}
                  inputMode="numeric" pattern="[0-9]*" autoComplete="one-time-code" placeholder="1234"
                  onKeyDown={(e) => { if (e.key === 'Enter') void go('join'); }}
                />
              </div>
            </div>
            <button className="dd-go" disabled={busy} onClick={() => go('join')} data-testid="join"><span aria-hidden>🏁</span> Join the race</button>
            <button className="dd-link" onClick={() => { setMode('host'); setError(''); }} data-testid="to-host">🔑 I have a host code</button>
          </>
        ) : (
          <>
            <label className="dd-field">
              <span className="dd-lbl">Host code</span>
              <input type="password" value={hostCode} onChange={(e) => setHostCode(e.target.value)} autoComplete="off" placeholder="Secret host code" data-testid="host-code" />
            </label>
            <p className="dd-note">Only people with a host code can start a game. Friends join with the room code you share.</p>
            <button className="dd-go" disabled={busy} onClick={() => go('create')} data-testid="create"><span aria-hidden>🚦</span> Create my room</button>
            <button className="dd-link" onClick={() => { setMode('join'); setError(''); }}>← Back to joining</button>
          </>
        )}
        {error && <p role="alert" className="dd-error">{error}</p>}
        <p className="dd-ride" aria-hidden>
          <TransportIcon t="H" seat={0} tint="#ff7a45" size={30} />
          <TransportIcon t="C" seat={0} tint="#35d3ff" size={36} />
          <TransportIcon t="B" seat={0} tint="#ffcf4d" size={40} />
          <small>Walker · Car · Bus</small>
        </p>
      </section>
    </main>
  );
}
