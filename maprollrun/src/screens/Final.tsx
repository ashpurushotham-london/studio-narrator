import { color, T_NAME } from '../palette';
import { ChromeText, Logo } from '../HomeArt';
import { TransportIcon } from '../TransportIcon';
import type { Action, PublicPlayer, View } from '../shared/types';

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

/** A player's piece in their colour, on a disc ringed with the same colour, as on the board. */
function Avatar({ p, size }: { p: PublicPlayer; size: number }) {
  const c = color(p.color);
  return (
    <span className="vavatar" style={{ width: size, height: size, ['--c' as string]: c } as React.CSSProperties}>
      <TransportIcon t={p.transport} seat={p.spoke} tint="#fff3e0" size={size * 0.72} />
    </span>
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
  const headline = iWon ? 'YOU WON!' : myRank > 0 ? `${ORDINAL[myRank] ?? `${myRank + 1}th`} PLACE` : 'RACE OVER';

  return (
    <main className="victory vdd" data-testid="victory">
      <div className="vrays" aria-hidden />
      <div className="vflag" aria-hidden />
      <Confetti />
      <h2 className="vbrand"><Logo /></h2>
      <section className="vhero">
        <ChromeText text={headline} gold={iWon} className="vhead" />
        {winner ? (
          <div className="vwin" style={{ ['--c' as string]: color(winner.color) } as React.CSSProperties}>
            <span className="vtrophy" aria-hidden>{iWon ? '👑' : '🏆'}</span>
            <Avatar p={winner} size={92} />
            <p className="vwinlbl">Winner</p>
            <h1 className="vname">{winner.name}</h1>
            <p className="vsub">{T_NAME[winner.transport]} · first home with the access key{iWon ? ' · that is you!' : ''}</p>
          </div>
        ) : <h1 className="vname">Game over</h1>}
      </section>

      {ranked.length >= 2 && (
        <section className="vpodium" aria-label="Podium">
          {stage.map((idx, col) => idx < 0 ? <div key={col} className="vcol empty" /> : (
            <div key={ranked[idx].id} className={`vcol r${idx}`}>
              <Avatar p={ranked[idx]} size={idx === 0 ? 64 : 52} />
              <span className="vwho">{ranked[idx].name}{ranked[idx].id === view.youId && <em> (you)</em>}</span>
              <div className="vblock"><i>{idx + 1}</i><span>{MEDAL[idx]}</span></div>
            </div>
          ))}
        </section>
      )}

      {rest.length > 0 && (
        <section className="vrest">
          <p className="dd-lbl">Still racing when it ended</p>
          <div className="vchips">{rest.map((p) => <span key={p.id} className="vchip"><Avatar p={p} size={26} />{p.name}{p.id === view.youId && ' (you)'}</span>)}</div>
        </section>
      )}

      <div className="vactions">
        {host ? <button className="dd-go" onClick={() => act({ type: 'rematch' })}><span aria-hidden>🔁</span> Play again</button> : <p className="dd-note vwait">The host can start a rematch.</p>}
        <button className="dd-link" onClick={() => act({ type: 'leave' }).then(onLeave)}>Leave room</button>
      </div>
    </main>
  );
}
