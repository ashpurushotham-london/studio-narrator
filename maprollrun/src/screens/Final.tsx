import { color, T_ICON } from '../palette';
import type { Action, View } from '../shared/types';

export function Final({ view, act, onLeave }: { view: View; act: (a: Action) => Promise<string | null>; onLeave: () => void }) {
  const host = view.youId === view.hostId;
  const ranked = view.finished.map((id) => view.players.find((p) => p.id === id)!).filter(Boolean);
  const rest = view.players.filter((p) => !view.finished.includes(p.id));
  const medals = ['🥇', '🥈', '🥉'];
  return (
    <main className="screen">
      <h1 className="title">🏆 Race over!</h1>
      <section className="card">
        <ol className="podium">
          {ranked.map((p, i) => (
            <li key={p.id} className={i === 0 ? 'first' : ''}>
              <span className="medal">{medals[i] ?? i + 1}</span>
              <span className="dot" style={{ background: color(p.color) }}>{T_ICON[p.transport]}</span>
              <span className="name">{p.name}{p.id === view.youId && <em> (you)</em>}</span>
            </li>
          ))}
        </ol>
        {rest.length > 0 && <p className="hint center">Still racing: {rest.map((p) => p.name).join(', ')}</p>}
      </section>
      <section className="card"><h2>What happened</h2><ul className="log">{view.log.slice(-10).reverse().map((l) => <li key={l.n}>{l.text}</li>)}</ul></section>
      {host ? <button className="btn go big" onClick={() => act({ type: 'rematch' })}>Play again</button> : <p className="hint center">The host can start a rematch.</p>}
      <button className="btn ghost" onClick={() => act({ type: 'leave' }).then(onLeave)}>Leave room</button>
    </main>
  );
}
