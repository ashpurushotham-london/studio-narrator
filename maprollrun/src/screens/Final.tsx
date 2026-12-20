import { color, T_ICON, T_NAME } from '../palette';
import type { Action, View } from '../shared/types';

const COLORS = ['#ffd666', '#ff6b5e', '#35c28a', '#6ec6ff', '#ff8fd0', '#b69cff', '#ffffff'];
const ORDINAL = ['1st', '2nd', '3rd'];
const MEDAL = ['🥇', '🥈', '🥉'];

/** Pieces of confetti: fixed values (no randomness) so the page never jumps when it re-renders. */
const PIECES = Array.from({ length: 90 }, (_, i) => ({
  left: (i * 53) % 100,
  delay: ((i * 7) % 30) / 10,
  dur: 3.6 + ((i * 13) % 20) / 10,
  size: 7 + ((i * 5) % 9),
  dx: ((i * 29) % 160) - 80,
  rot: 360 + ((i * 41) % 720),
  round: i % 4 === 0,
  color: COLORS[i % COLORS.length],
}));

function Confetti() {
  return (
    <div className="vconf" aria-hidden>
      {PIECES.map((c, i) => (
        <i key={i} style={{
          left: `${c.left}%`, width: c.size, height: c.round ? c.size : c.size * 1.7, background: c.color, borderRadius: c.round ? '50%' : 2,
          animationDelay: `${c.delay}s`, animationDuration: `${c.dur}s`, ['--dx' as string]: `${c.dx}px`, ['--rot' as string]: `${c.rot}deg`,
        }} />
      ))}
    </div>
  );
}

export function Final({ view, act, onLeave }: { view: View; act: (a: Action) => Promise<string | null>; onLeave: () => void }) {
  const host = view.youId === view.hostId;
  const ranked = view.finished.map((id) => view.players.find((p) => p.id === id)!).filter(Boolean);
  const rest = view.players.filter((p) => !view.finished.includes(p.id));
  const winner = ranked[0];
  const myRank = ranked.findIndex((p) => p.id === view.youId);
  const iWon = myRank === 0;
  // second place on the left, first in the middle, third on the right
  const stage = ranked.length >= 2 ? [ranked[1], ranked[0], ranked[2]].map((p) => (p ? ranked.indexOf(p) : -1)) : [];

  return (
    <main className="screen victory" data-testid="victory">
      <Confetti />
      <section className="vhero">
        <div className="vcrown">{iWon ? '👑' : '🏆'}</div>
        <p className="vkicker">{iWon ? 'You won the race!' : myRank > 0 ? `You came ${ORDINAL[myRank] ?? `#${myRank + 1}`}!` : 'The race is over'}</p>
        {winner ? (
          <>
            <h1 className="vname" style={{ ['--c' as string]: color(winner.color) }}>{winner.name}</h1>
            <p className="vsub">
              <span className="vdot" style={{ background: color(winner.color) }}>{T_ICON[winner.transport]}</span>
              {iWon ? 'First home with the access key. Brilliant.' : `${T_NAME[winner.transport]} • first home with the access key`}
            </p>
          </>
        ) : <h1 className="vname">Game over</h1>}
      </section>

      {ranked.length >= 2 && (
        <section className="vpodium" aria-label="Podium">
          {stage.map((idx, col) => idx < 0 ? <div key={col} className="vcol empty" /> : (
            <div key={ranked[idx].id} className={`vcol r${idx}`}>
              <span className="vdot big" style={{ background: color(ranked[idx].color) }}>{T_ICON[ranked[idx].transport]}</span>
              <span className="vwho">{ranked[idx].name}{ranked[idx].id === view.youId && <em> (you)</em>}</span>
              <div className="vblock"><span>{MEDAL[idx]}</span><b>{ORDINAL[idx]}</b></div>
            </div>
          ))}
        </section>
      )}

      {rest.length > 0 && (
        <section className="card center vrest">
          <p className="lbl">Still racing when it ended</p>
          <div className="vchips">{rest.map((p) => <span key={p.id} className="chip"><i className="vdot sm" style={{ background: color(p.color) }}>{T_ICON[p.transport]}</i>{p.name}{p.id === view.youId && ' (you)'}</span>)}</div>
        </section>
      )}

      {host ? <button className="btn go big" onClick={() => act({ type: 'rematch' })}>🔁 Play again</button> : <p className="hint center">The host can start a rematch.</p>}
      <button className="btn ghost" onClick={() => act({ type: 'leave' }).then(onLeave)}>Leave room</button>
    </main>
  );
}
