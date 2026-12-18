import { useEffect, useState } from 'react';
import { Board } from '../Board';
import { color, T_DICE, T_ICON, T_NAME } from '../palette';
import { CARDS } from '../shared/cards';
import type { Plan, Action, View } from '../shared/types';

// pip positions on a 3x3 grid, numbered 0..8 left to right, top to bottom
const PIPS: Record<number, number[]> = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };
const Die = ({ n }: { n: number }) => (
  <span className="die" aria-label={`die showing ${n}`}>
    {Array.from({ length: 9 }, (_, i) => <i key={i} className={PIPS[n]?.includes(i) ? 'pip' : ''} />)}
  </span>
);

function where(id: string): string {
  if (id === 'CORE') return 'the Core';
  switch (id[0]) {
    case 'R': return 'the outer ring';
    case 'A': case 'B': return 'a spoke';
    case 'C': return 'the road to the Core';
    case 'M': return 'the footpath ring';
    case 'I': return 'the inner ring';
    case 'P': return 'a portal';
    default: return id;
  }
}

function planLabel(p: Plan): string {
  const bits = [`${p.steps} step${p.steps === 1 ? '' : 's'} to ${where(p.dest)}`];
  if (p.portals.length) bits.push(`visits portal${p.portals.length > 1 ? 's' : ''} ${p.portals.map((j) => j + 1).join(', ')}`);
  if (p.blocked) bits.push('stops short');
  return bits.join(' · ');
}

export function Play({ view, act, onLeave }: { view: View; act: (a: Action) => Promise<string | null>; onLeave: () => void }) {
  const me = view.players.find((p) => p.id === view.youId)!;
  const turn = view.turn;
  const mine = !!turn && turn.playerId === view.youId;
  const current = view.players.find((p) => p.id === turn?.playerId);
  const [sel, setSel] = useState<number | null>(null);
  const [card, setCard] = useState<number | null>(null);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [info, setInfo] = useState<number | null>(null);

  const stage = turn?.stage;
  const plansKey = view.plans.map((p) => p.path.join('>')).join('|');
  useEffect(() => { setSel(view.plans.length === 1 ? 0 : null); setCard(null); }, [plansKey, view.turn?.playerId, stage, view.turn?.cardPlayed]);
  useEffect(() => { if (mine) setMsg(''); }, [mine]);

  const run = async (a: Action) => {
    setBusy(true);
    const e = await act(a);
    setBusy(false);
    setMsg(e ?? '');
    return !e;
  };

  const pending = me.pending && me.transport === 'H' && mine && stage === 'start';
  const roll = turn?.roll;
  const steps = roll ? roll.steps + (turn?.turbo ?? 0) : 0;

  return (
    <main className="screen play">
      <header className="topbar">
        <span className="chip">Room {view.code}</span>
        <span className={`chip ${mine ? 'ok' : ''}`} data-testid="turn-chip">
          {mine ? 'Your turn!' : current ? `${current.name}'s turn` : '…'}
        </span>
        <span className="chip">🃏 {view.deckCount}</span>
      </header>

      <Board
        S={view.S}
        players={view.players}
        youId={view.youId}
        portals={me.half ? view.you.portals : []}
        visited={view.you.visited}
        keyFound={view.you.keyFound}
        plans={mine && stage === 'rolled' ? view.plans : []}
        sel={sel}
        onPick={setSel}
        turnId={turn?.playerId ?? null}
      />

      <section className="status">
        <span title="Transport">{T_ICON[me.transport]} {T_NAME[me.transport]}</span>
        <span className={me.lap ? 'yes' : ''}>🏁 Lap {me.lap ? 'done' : `${Math.min(view.you.outer, view.you.outerNeeded)}/${view.you.outerNeeded}`}</span>
        <span className={view.you.keyFound ? 'yes' : ''}>🗝️ {view.you.keyFound ? 'Key found' : me.half ? 'Portals open' : 'Portals closed'}</span>
        {me.shield && <span className="yes">{me.shield === 'shield' ? '🛡️ Shield' : '✨ Invincible'}</span>}
        {me.repair && <span className="warn">🔧 Repair</span>}
      </section>

      <section className="card panel" data-testid="panel">
        {mine && pending && (
          <>
            <h2>{me.pending === 'marsh' ? '🌾 Marsh!' : '🌊 Flood!'}</h2>
            <p>{me.pending === 'marsh' ? 'Your sector is marshland. Skip a chance, or roll and use the footpath.' : 'The road to the Core is flooded. Skip a chance, or roll and stay out of the Core this turn.'}</p>
            <div className="row">
              <button className="btn" disabled={busy} onClick={() => run({ type: 'resolve', choice: 'skip' })}>Skip a chance</button>
              <button className="btn go" disabled={busy} onClick={() => run({ type: 'resolve', choice: 'go' })}>Roll and go on</button>
            </div>
          </>
        )}

        {mine && !pending && stage === 'start' && (
          <>
            <h2>Start of your turn</h2>
            {view.canSwap.length > 0 && (
              <div>
                <p className="lbl">Swap transport (free, once)</p>
                <div className="row">
                  {view.canSwap.map((t) => (
                    <button key={t} className="btn" disabled={busy} onClick={() => run({ type: 'swap', transport: t })} data-testid={`swap-${t}`}>{T_ICON[t]} {T_NAME[t]}</button>
                  ))}
                </div>
              </div>
            )}
            <p className="hint">{T_NAME[me.transport]}: {T_DICE[me.transport]}</p>
            <button className="btn go big" disabled={busy} onClick={() => run({ type: 'roll' })} data-testid="roll">
              🎲 Roll {me.transport === 'H' ? '1 die' : '2 dice'}
            </button>
          </>
        )}

        {mine && stage === 'rolled' && roll && (
          <>
            <div className="dice" data-testid="dice">
              {roll.dice.map((d, i) => <Die key={i} n={d} />)}
              <span className="sum">= {roll.base}{roll.steps !== roll.base ? ` → ${roll.steps}` : ''}{turn!.turbo ? ` +${turn!.turbo}` : ''}</span>
            </div>
            <p className="hint">{steps} step{steps === 1 ? '' : 's'} to move. {turn!.cardPlayed ? 'Card played this turn.' : 'You may play one card before you move.'}</p>
            <div className="plans">
              {view.plans.map((p, i) => (
                <button key={i} className={`plan ${sel === i ? 'on' : ''}`} onClick={() => setSel(i)}>{planLabel(p)}</button>
              ))}
            </div>
            <button className="btn go big" disabled={busy || sel == null} onClick={() => run({ type: 'move', path: view.plans[sel!].path })} data-testid="move">
              {sel == null ? 'Tap a ▶ on the board' : 'Move here'}
            </button>
          </>
        )}

        {!mine && (
          <>
            <h2>{current ? `${current.name} is ${current.transport === 'H' ? 'walking' : 'driving'}…` : 'Waiting…'}</h2>
            <p className="hint">Watch the board. Your cards come out when it is your turn.</p>
          </>
        )}
        {msg && <p role="alert" className="error">{msg}</p>}
      </section>

      <section className="card">
        <div className="row between"><h2>Your cards</h2><span className="chip">{view.you.hand.length}</span></div>
        <div className="hand" data-testid="hand">
          {view.you.hand.map((k, i) => {
            const t = view.targets[i] ?? [];
            const playable = mine && stage === 'rolled' && !turn!.cardPlayed && t.length > 0;
            return (
              <div key={i} className={`pcard ${playable ? 'ready' : ''} ${card === i ? 'open' : ''}`}>
                <button className="face" onClick={() => (playable ? (t[0] === 'self' ? setCard(card === i ? null : i) : setCard(card === i ? null : i)) : setInfo(info === i ? null : i))} aria-label={CARDS[k].name}>
                  <span className="ico">{CARDS[k].icon}</span>
                  <span className="cn">{CARDS[k].name}</span>
                </button>
                {(info === i || card === i) && <p className="crule">{CARDS[k].rule}</p>}
                {card === i && playable && (
                  <div className="targets">
                    {t[0] === 'self' ? (
                      <button className="btn go" disabled={busy} onClick={() => run({ type: 'card', index: i })}>Play it</button>
                    ) : (
                      t.map((id) => {
                        const p = view.players.find((x) => x.id === id)!;
                        return (
                          <button key={id} className="btn tgt" disabled={busy} style={{ borderColor: color(p.color) }} onClick={() => run({ type: 'card', index: i, target: id })}>
                            {T_ICON[p.transport]} {p.name}
                          </button>
                        );
                      })
                    )}
                    {t.length === 0 && <span className="hint">No target right now.</span>}
                  </div>
                )}
              </div>
            );
          })}
          {view.you.hand.length === 0 && <p className="hint">No cards. Visit a portal to get one.</p>}
        </div>
      </section>

      <section className="card">
        <h2>Racers</h2>
        <ul className="plist">
          {view.players.map((p) => (
            <li key={p.id} className={p.id === turn?.playerId ? 'now' : ''}>
              <span className="dot" style={{ background: color(p.color) }}>{T_ICON[p.transport]}</span>
              <span className="name">{p.name}{p.id === view.youId && <em> (you)</em>}{p.away && <em> · away</em>}</span>
              <span className="tags">
                {p.finishedRank ? `#${p.finishedRank} ` : ''}{p.lap ? '🏁' : ''}{p.hasKey ? '🗝️' : ''}{p.shield ? (p.shield === 'shield' ? '🛡️' : '✨') : ''}{p.repair ? '🔧' : ''}{p.pending ? (p.pending === 'marsh' ? '🌾' : '🌊') : ''} 🃏{p.cards}
              </span>
            </li>
          ))}
        </ul>
      </section>

      <section className="card">
        <h2>Log</h2>
        <ul className="log" data-testid="log">{view.log.slice(-8).reverse().map((l) => <li key={l.n}>{l.text}</li>)}</ul>
      </section>
      <button className="btn ghost" onClick={() => act({ type: 'leave' }).then(onLeave)}>Leave game</button>
    </main>
  );
}
