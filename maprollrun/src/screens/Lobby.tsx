import QRCode from 'qrcode';
import { useEffect, useState } from 'react';
import { joinUrl } from '../net';
import { color, T_ICON } from '../palette';
import { CARDS, CARD_KINDS, DECK_SIZE } from '../shared/cards';
import type { Action, View } from '../shared/types';

export function Lobby({ view, act, onLeave }: { view: View; act: (a: Action) => Promise<string | null>; onLeave: () => void }) {
  const host = view.youId === view.hostId;
  const [qr, setQr] = useState('');
  const [msg, setMsg] = useState('');
  const [rules, setRules] = useState(false);
  const url = joinUrl(view.code);
  const n = view.players.length;
  const run = async (a: Action) => setMsg((await act(a)) ?? '');

  useEffect(() => { QRCode.toDataURL(url, { margin: 1, width: 320, color: { dark: '#14212b', light: '#ffffff' } }).then(setQr); }, [url]);

  const share = async () => {
    try {
      if (navigator.share) await navigator.share({ title: 'Map, Roll & Run', text: `Join my game! Code ${view.code}`, url });
      else { await navigator.clipboard.writeText(url); setMsg('Link copied!'); }
    } catch { /* cancelled */ }
  };

  return (
    <main className="screen">
      <section className="card center">
        <p className="lbl">Join with code</p>
        <p className="bigcode" data-testid="room-code">{view.code}</p>
        {qr && <img src={qr} alt={`QR code to join room ${view.code}`} className="qr" />}
        <p className="hint">Scan the QR or type the code at this page.</p>
        <button className="btn ghost" onClick={share}>Share invite link</button>
      </section>

      <section className="card">
        <div className="row between"><h2>Players</h2><span className={`chip ${n >= 2 ? 'ok' : 'warn'}`}>{n}/12</span></div>
        <ul className="plist">
          {view.players.map((p) => (
            <li key={p.id}>
              <span className="dot" style={{ background: color(p.color) }}>{p.bot ? '🤖' : T_ICON.H}</span>
              <span className="name">{p.name}{p.id === view.youId && <em> (you)</em>}{p.bot && <em> (bot)</em>}</span>
              {p.id === view.hostId && <span title="Host">👑</span>}
              {host && p.bot && <button className="btn ghost small" aria-label={`Remove ${p.name}`} data-testid={`remove-${p.name}`} onClick={() => run({ type: 'removeBot', id: p.id })}>✕</button>}
            </li>
          ))}
        </ul>
        {host && n < 12 && (
          <button className="btn ghost" data-testid="add-bot" onClick={() => run({ type: 'addBot' })}>🤖 Add a bot</button>
        )}
        {host && <p className="hint center">A bot plays by itself, so you can test alone or fill a table. It works next to real players too.</p>}
        {n < 2 && <p className="hint center">Waiting for at least one more player… or add a bot.</p>}
        {n >= 9 && <p className="hint center">9 or more players use the bigger wheel: 12 spokes and 72 ring spaces.</p>}
      </section>

      <section className="card">
        <h2>How does the game end?</h2>
        <div className="seg">
          <button className={view.mode === 'first' ? 'on' : ''} disabled={!host} onClick={() => run({ type: 'setMode', mode: 'first' })}>First to the Core</button>
          <button className={view.mode === 'top3' ? 'on' : ''} disabled={!host || n < 4} onClick={() => run({ type: 'setMode', mode: 'top3' })}>Top 3</button>
        </div>
        <p className="hint">Top 3 needs 4 or more players. Your table can pick either.</p>
      </section>

      <section className="card">
        <button className="btn ghost" onClick={() => setRules(!rules)}>{rules ? 'Hide' : 'Show'} the quick rules and cards</button>
        {rules && (
          <div className="rules">
            <ol>
              <li>Roll for your transport: walker 1 die, car 2 dice added, bus 2 dice take the higher. Swap transport free at the start of your turn.</li>
              <li>Drive at least half of the outer ring and come back to your own start. Walkers can cut across by the spokes, the footpath ring and the inner ring.</li>
              <li>After half the ring, access key portals open for you. One of them hides your key. A visit costs 2 (walker), 3 (car) or 4 (bus) steps and gives you a power card.</li>
              <li>With your lap and key done, your own spoke leads into the Core. First in wins.</li>
              <li>Cars and buses hit what is in front: 2 hits dislodge a car, 3 a bus. Hit pieces repair for one chance. Start spaces are safe.</li>
              <li>Each turn: roll, then optionally play one power card, then move.</li>
            </ol>
            <h3>{DECK_SIZE}-card deck</h3>
            <ul className="cardrules">
              {CARD_KINDS.map((k) => <li key={k}><b>{CARDS[k].icon} {CARDS[k].name}</b> ×{CARDS[k].count} · {CARDS[k].rule}</li>)}
            </ul>
          </div>
        )}
      </section>

      {host ? (
        <button className="btn go big" disabled={n < 2} onClick={() => run({ type: 'start' })} data-testid="start">Start the race</button>
      ) : (
        <p className="hint center">Waiting for the host to start…</p>
      )}
      {msg && <p role="alert" className="error">{msg}</p>}
      <button className="btn ghost" onClick={() => run({ type: 'leave' }).then(onLeave)}>Leave room</button>
    </main>
  );
}
