import { useEffect, useRef, useState } from 'react';
import { Board } from '../Board';
import { CardFly } from '../CardFly';
import { color, T_DICE, T_ICON, T_NAME } from '../palette';
import { CARDS, type CardKind } from '../shared/cards';
import { PORTAL_COST, coords, portalCoords, startSpace } from '../shared/board';
import { bestPrefix, type Pt } from '../shared/trace';
import { buzz, feedbackOn, setFeedback, sfx } from '../feedback';
import type { useGameEvents } from '../useGameEvents';
import type { Plan, Action, View } from '../shared/types';

// pip positions on a 3x3 grid, numbered 0..8 left to right, top to bottom
const PIPS: Record<number, number[]> = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };
const Die = ({ n }: { n: number }) => (
  <span className="die" aria-label={`die showing ${n}`}>
    {Array.from({ length: 9 }, (_, i) => <i key={i} className={PIPS[n]?.includes(i) ? 'pip' : ''} />)}
  </span>
);

const ROAD: Record<string, string> = { outer: 'the outer ring', inner: 'the inner ring', footpath: 'the footpath ring', spoke: 'a spoke', core: 'the Core road' };

/** The spoke a space is closest to, for telling similar routes apart. */
function nearSpoke(id: string, S: number): number | null {
  const m = /^([RABCMI])(\d+)(?:\.(\d+))?$/.exec(id);
  if (!m) return null;
  const n = Number(m[2]), k = m[3] == null ? 0 : Number(m[3]);
  switch (m[1]) {
    case 'R': return Math.round(n / 6) % S;
    case 'M': return (n + (k >= 2 ? 1 : 0)) % S;
    case 'I': return (n + (k >= 2 ? 1 : 0)) % S;
    default: return n;
  }
}

function planLabel(p: Plan, S: number): string {
  const label = planLabelBase(p, S);
  return p.hits?.length ? `${label} · 💥 hits ${p.hits.join(' and ')}` : label;
}

function planLabelBase(p: Plan, S: number): string {
  const spokeIn = p.path.find((id) => id[0] === 'A' || id[0] === 'B');
  const n = spokeIn ? Number(spokeIn.slice(1)) + 1 : null;
  let text: string;
  if (p.bump) text = '🚧 Run into the roadblock: you slide back 3, lose the rest of the roll, and it drives off';
  else if (p.stopShort === 'roadblock') text = '✋ Stop just before the roadblock and keep your place';
  else if (p.stopShort === 'core') text = "🚪 Stop at the Core's door: the Core needs the exact roll";
  else if (p.dest === 'CORE') text = 'Straight into the Core!';
  else if (p.kind === 'core') text = 'Down the road to the Core';
  else if (p.kind === 'outer') text = n ? `Cut through spoke ${n} and rejoin the outer ring` : 'Drive on along the outer ring';
  else if (p.kind === 'spoke') text = `Walk onto spoke ${n ?? ''}`.trim();
  else text = n ? `Take spoke ${n}, then the ${p.kind} ring` : `Go on along ${ROAD[p.kind ?? 'outer']}`;
  const ns = nearSpoke(p.dest, S);
  if (p.stopsAtPortal != null) return `🔑 Stop beside portal ${p.stopsAtPortal + 1} and open it next turn`;
  const portals = p.portals.map((j) => j + 1).join(', ');
  if (p.portals.length) {
    const endsAtPortal = p.path[p.path.length - 1]?.[0] === 'P';
    if (endsAtPortal) return `🔑 Open portal ${portals} and stay beside it`;
    return `🔑 Open portal${p.portals.length > 1 ? 's' : ''} ${portals}, then ${text.charAt(0).toLowerCase()}${text.slice(1)}${!p.bump && !p.stopShort && ns != null ? ` · ending near spoke ${ns + 1}` : ''}`;
  }
  if (p.bump || p.stopShort) return text;
  const bits = [text];
  if (ns != null && p.dest !== 'CORE') bits.push(`ending near spoke ${ns + 1}`);
  if (p.blocked) bits.push('stops short');
  return bits.join(' · ');
}

/** Why a card has nobody to play it on right now, in words. */
function noTargetReason(view: View, kind: CardKind): string {
  const others = view.players.filter((o) => o.id !== view.youId && o.finishedRank == null);
  if (others.length === 0) return 'There is nobody else to play this on.';
  const safe = others.filter((o) => o.space === startSpace(o.spoke));
  const names = (xs: typeof others) => xs.map((o) => o.name).join(' and ');
  const safeNote = safe.length ? ` ${names(safe)} ${safe.length === 1 ? 'is' : 'are'} on their start space, which is safe: nobody can be attacked there.` : '';
  if (kind === 'marsh') return `Marsh Attack only works on a player in the farmland, between the outer ring and the inner ring.${safeNote}`;
  if (kind === 'flood') return `Flood Attack only works on a player on the last road between the inner ring and the Core.${safeNote}`;
  if (safe.length === others.length) return `${names(safe)} ${safe.length === 1 ? 'is' : 'are'} on their start space, which is safe: nobody can be attacked there. Try again once they move on.`;
  return 'No one can be targeted with this right now.' + safeNote;
}

export function Play({ view, act, onLeave, fx }: { view: View; act: (a: Action) => Promise<string | null>; onLeave: () => void; fx: ReturnType<typeof useGameEvents> }) {
  const me = view.players.find((p) => p.id === view.youId)!;
  const turn = view.turn;
  const mine = !!turn && turn.playerId === view.youId;
  const current = view.players.find((p) => p.id === turn?.playerId);
  const [sel, setSel] = useState<number | null>(null);
  const [card, setCard] = useState<number | null>(null);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [all, setAll] = useState(false);
  const [picked, setPicked] = useState<'H' | 'C' | 'B' | null>(null);
  const [snd, setSnd] = useState(feedbackOn());
  const [shaking, setShaking] = useState(false);
  // drawing a route on the board with a finger or the mouse
  const [drawMode, setDrawMode] = useState(false);
  const [verdict, setVerdict] = useState<'ok' | 'bad' | null>(null);
  const [dismissed, setDismissed] = useState<string | null>(null);
  const [live, setLive] = useState<string[]>([]); // the road the finger is following right now
  const [optSel, setOptSel] = useState<number | null>(null);
  const [optsGone, setOptsGone] = useState<string | null>(null);
  useEffect(() => {
    if (!fx.shake) return;
    setShaking(true);
    const t = setTimeout(() => setShaking(false), 750);
    return () => clearTimeout(t);
  }, [fx.shake]);

  const stage = turn?.stage;

  // The roll panel sits right under the board: always start from the top, and come back to it when the turn is yours.
  useEffect(() => { window.scrollTo(0, 0); }, []);
  useEffect(() => { if (mine) window.scrollTo({ top: 0, behavior: 'smooth' }); }, [mine, stage]);

  // Cards that just arrived (from a portal) glow for a few seconds.
  const handLen = view.you.hand.length;
  const prevLen = useRef(handLen);
  const [newFrom, setNewFrom] = useState<number | null>(null);
  useEffect(() => {
    if (handLen > prevLen.current) {
      setNewFrom(prevLen.current);
      const t = setTimeout(() => setNewFrom(null), 5000);
      prevLen.current = handLen;
      return () => clearTimeout(t);
    }
    prevLen.current = handLen;
  }, [handLen]);
  const plansKey = view.plans.map((p) => p.path.join('>')).join('|');
  useEffect(() => { setSel(view.plans.length === 1 ? 0 : null); setCard(null); setAll(false); }, [plansKey, view.turn?.playerId, stage, view.turn?.cardPlayed]);
  useEffect(() => { if (mine) setMsg(''); }, [mine]);
  const readyCard = view.turn?.pendingCard?.card;
  useEffect(() => { if (readyCard) { sfx('tick', 0.8); buzz([25]); } }, [readyCard]);
  useEffect(() => { setDrawMode(false); setVerdict(null); setDismissed(null); }, [view.turn?.playerId, stage, view.turn?.cardPlayed]);

  const run = async (a: Action) => {
    if (a.type === 'roll' || (a.type === 'resolve' && a.choice === 'go')) { sfx('dice', 1); buzz([25, 30, 25, 30, 60]); }
    setBusy(true);
    const e = await act(a);
    setBusy(false);
    setMsg(e ?? '');
    return !e;
  };
  const rollNow = async () => {
    if (!picked) return;
    if (picked !== me.transport && !(await run({ type: 'swap', transport: picked }))) return;
    await run({ type: 'roll' });
  };
  /** First tap previews a route (the board zooms to it), tapping the same route again moves there. */
  const pick = (i: number) => {
    if (busy) return;
    if (sel === i) void run({ type: 'move', path: view.plans[i].path });
    else setSel(i);
  };

  // The game already orders the routes: while your key is hidden the ones opening portals come first (most portals at the very top),
  // after the key the road to the Core comes first, and running into a roadblock always comes last.
  const shown = view.plans.map((p, i) => ({ p, i })).filter((x) => all || !!x.p.top);
  /** The length of each player's latest move, so their piece slides for as long as the move is long. */
  const traceKey = view.trace ? view.trace.path.join('>') : '';
  const going = drawMode && mine && stage === 'rolled' && !!traceKey && dismissed !== traceKey;
  // A drawn line that stops short can be finished in several ways: then the choices are shown as ▶ on the board.
  const optKey = view.traceOptions.map((o) => o.path.join('>')).join('|');
  const choosing = drawMode && mine && stage === 'rolled' && view.traceOptions.length > 1 && optsGone !== optKey;
  const startDrawing = () => { setDrawMode(true); setSel(null); setMsg(''); setVerdict(null); setDismissed(null); setLive([]); setOptSel(null); };
  const stopDrawing = () => { setDrawMode(false); setVerdict(null); setMsg(''); setLive([]); setOptSel(null); };
  useEffect(() => { setOptSel(null); }, [optKey]);
  const pickOption = (i: number) => {
    if (busy) return;
    if (optSel === i) void run({ type: 'move', path: view.traceOptions[i].path });
    else setOptSel(i);
  };
  /** While the finger is down: which stretch of road is the line following, and how many spaces is that? */
  const onLive = (points: [number, number][]) => {
    if (points.length < 2) { setLive([]); return; }
    const at = (id: string): Pt => { const c = id[0] === 'P' ? portalCoords(Number(id.slice(1)), view.S) : coords(id, view.S); return [c.x, c.y]; };
    const start = at(me.space);
    const hit = bestPrefix(points as Pt[], start, view.plans.map((pl) => pl.path).filter((x) => x.length > 0), at, me.space);
    setLive(hit ? hit.path : []);
  };
  const liveSpaces = live.reduce((n, x) => n + (x[0] === 'P' ? PORTAL_COST[me.transport] : 1), 0); // steps used: a portal visit costs more than a space
  const onStroke = async (points: [number, number][]) => {
    if (points.length === 0) { setVerdict(null); setMsg(''); setOptsGone(optKey); return; } // a new line starts
    if (busy) return;
    setDismissed(null); setLive([]);
    const ok = await run({ type: 'trace', points });
    if (ok) { setVerdict('ok'); setOptsGone(null); buzz([18]); return; }
    setVerdict('bad'); sfx('blocked', 0.6); buzz([40, 50, 40]);
    window.setTimeout(() => { setVerdict(null); setMsg(''); }, 2200);
  };
  // a drawn route that the game accepted is followed after a moment, unless the player cancels
  useEffect(() => {
    if (!going || !view.trace) return;
    const path = view.trace.path;
    const id = window.setTimeout(() => { void run({ type: 'move', path }); }, 1300);
    return () => window.clearTimeout(id);
  }, [going, traceKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const selectable = [me.transport, ...view.canSwap];
  // Nothing is pre-selected: every turn you choose how to travel. If only one way is possible it is chosen for you.
  const tKey = `${view.turn?.playerId}|${stage}`;
  const onlyOne = selectable.length === 1 ? selectable[0] : null;
  useEffect(() => { setPicked(mine && stage === 'start' ? onlyOne : null); }, [tKey, mine]); // eslint-disable-line react-hooks/exhaustive-deps
  const hidden = view.plans.length - shown.length;
  const pending = me.pending && me.transport === 'H' && mine && stage === 'start';
  const roll = turn?.roll;
  const steps = roll ? roll.steps + (turn?.turbo ?? 0) : 0;

  return (
    <main className="screen play">
      <div className={`stage ${shaking ? 'shake' : ''}`}>

      <section className={`cardbar ${view.you.hand.length > 5 ? 'scroll' : ''}`} data-testid="hand" aria-label="Your power cards">
        {view.you.hand.map((k, i) => {
          const playable = mine && stage === 'rolled' && !turn!.cardPlayed && (view.targets[i] ?? []).length > 0;
          return (
            <button key={i} className={`ctile ${playable ? 'ready' : ''} ${card === i ? 'open' : ''} ${newFrom != null && i >= newFrom ? 'new' : ''}`} onClick={() => setCard(card === i ? null : i)} aria-label={CARDS[k].name}>
              <span className="ico">{CARDS[k].icon}</span>
              <span className="cn">{CARDS[k].short}</span>
              {newFrom != null && i >= newFrom && <span className="newtag">NEW</span>}
            </button>
          );
        })}
        {view.you.hand.length === 0 && <p className="hint nocards">No cards yet. Visit a portal to get one.</p>}
      </section>

      <div className="boardwrap">
      <Board
        S={view.S}
        players={view.players}
        youId={view.youId}
        portals={me.half ? view.you.portals : []}
        visited={view.you.visited}
        keyFound={view.you.keyFound}
        plans={drawMode ? (choosing ? view.traceOptions : view.trace ? [view.trace] : []) : mine && stage === 'rolled' ? view.plans : []}
        blockers={view.blockers}
        spent={view.spent}
        anims={fx.anims}
        cardFx={fx.cardFx}
        visible={drawMode ? (choosing ? view.traceOptions.map((_, i) => i) : [0]) : shown.map((x) => x.i)}
        sel={drawMode ? (choosing ? optSel : view.trace ? 0 : null) : sel}
        onPick={drawMode ? (choosing ? pickOption : undefined) : pick}
        drawing={drawMode && mine && stage === 'rolled' && !going && !choosing}
        ghost={drawMode && !going && !choosing ? live : []}
        onLive={onLive}
        verdict={verdict}
        onStroke={onStroke}
        turnId={turn?.playerId ?? null}
        bursts={fx.bursts}
      />
      <button className="snd boardsnd" aria-label={snd ? 'Mute sound and vibration' : 'Turn on sound and vibration'} onClick={() => { setFeedback(!snd); setSnd(!snd); }}>{snd ? '🔊' : '🔇'}</button>
      </div>
      {drawMode && (
        <div className={`drawbar ${verdict === 'bad' ? 'bad' : going ? 'ok' : ''}`} role="status" data-testid="drawbar">
          {going ? (
            <>
              <span>
                ✅ {view.traceInfo && view.traceInfo.drawn < view.traceInfo.total
                  ? `You drew ${view.traceInfo.drawn} of ${view.traceInfo.total} steps. The game finishes the road for you.`
                  : 'Allowed. Going this way…'}
              </span>
              <button className="btn ghost small" onClick={() => { if (traceKey) setDismissed(traceKey); setVerdict(null); }}>Cancel</button>
            </>
          ) : choosing ? (
            <>
              <span>👉 {view.traceInfo ? `You drew ${view.traceInfo.drawn} of ${view.traceInfo.total} steps. ` : ''}Tap where you want to finish: tap once to preview, again to go.</span>
              <button className="btn ghost small" onClick={() => { setOptsGone(optKey); setOptSel(null); }}>Draw again</button>
            </>
          ) : verdict === 'bad' && msg ? (
            <span>⛔ {msg}</span>
          ) : live.length > 0 ? (
            <span>✏️ {Math.min(liveSpaces, steps)} of {steps} step{steps === 1 ? '' : 's'}{liveSpaces >= steps ? ': that is the full move, lift your finger' : ': keep going, or lift your finger to let the game finish the road'}</span>
          ) : (
            <span>✏️ Draw along the roads from your piece: {steps} step{steps === 1 ? '' : 's'}. A line that is a little short or long is fine.</span>
          )}
        </div>
      )}

      </div>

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
            <div className="tpick" role="group" aria-label="How do you travel this turn?">
              {(['H', 'C', 'B'] as const).map((t) => (
                <button key={t} className={`tbtn ${picked === t ? 'on' : ''}`} disabled={busy || !selectable.includes(t)} aria-pressed={picked === t} onClick={() => setPicked(t)} data-testid={`swap-${t}`}>
                  <span className="ti">{T_ICON[t]}</span>
                  <b>{T_NAME[t]}</b>
                  <small>{T_DICE[t]}</small>
                </button>
              ))}
            </div>
            {me.transport === 'H' && me.space[0] !== 'R' && (
              <p className="hint">Cars and buses only run on the outer ring. You are on a footpath or spoke, so you stay a walker until you step back onto the ring.</p>
            )}
            <button className="btn go big" disabled={busy || !picked} onClick={rollNow} data-testid="roll">
              {picked ? `🎲 Roll ${picked === 'H' ? '1 die' : '2 dice'}` : 'Choose how you travel'}
            </button>
          </>
        )}

        {mine && stage === 'rolled' && roll && (
          <>
            <div className="dice" data-testid="dice">
              {roll.dice.map((d, i) => <Die key={i} n={d} />)}
              <span className="sum">= {roll.base}{roll.steps !== roll.base ? ` → ${roll.steps}` : ''}{turn!.turbo ? ` +${turn!.turbo}` : ''}</span>
            </div>
            {!drawMode && (
              <p className="hint">
                {steps} step{steps === 1 ? '' : 's'} to move. {turn!.pendingCard ? '' : turn!.cardPlayed ? 'Card played this turn.' : 'You may play one card before you move.'} Tap a ▶ on the board to preview it, tap it again to move, or draw your own route.
              </p>
            )}
            {turn!.pendingCard && (
              <p className="hint ready" data-testid="card-ready">
                {CARDS[turn!.pendingCard.card].icon} <b>{CARDS[turn!.pendingCard.card].name}</b> is ready{turn!.pendingCard.to ? ` for ${view.players.find((x) => x.id === turn!.pendingCard!.to)?.name ?? 'them'}` : ''}. It takes effect the moment you move.
              </p>
            )}
            <button className={`btn drawbtn ${drawMode ? 'on' : ''}`} data-testid="draw-toggle" onClick={drawMode ? stopDrawing : startDrawing}>
              {drawMode ? '☰ Back to the route list' : '✏️ Draw your own route'}
            </button>
            <div className="plans" hidden={drawMode}>
              {shown.map(({ p, i }) => (
                <button key={i} className={`plan ${sel === i ? 'on' : ''}`} onClick={() => pick(i)}>
                  <span>{planLabel(p, view.S)}</span>
                </button>
              ))}
              {hidden > 0 && <button className="btn ghost" onClick={() => setAll(true)}>Show {hidden} more route{hidden === 1 ? '' : 's'}</button>}
              {all && view.plans.length > shown.filter((x) => x.p.top).length && <button className="btn ghost" onClick={() => { setAll(false); setSel(null); }}>Show fewer</button>}
            </div>
            {!drawMode && (
              <button className="btn go big" disabled={busy || sel == null} onClick={() => run({ type: 'move', path: view.plans[sel!].path })} data-testid="move">
                {sel == null ? 'Tap a ▶ on the board' : 'Move here'}
              </button>
            )}
          </>
        )}

        {!mine && (
          <>
            <h2>{current ? `${current.name} is ${current.transport === 'H' ? 'walking' : 'driving'}…` : 'Waiting…'}</h2>
            {current && roll && stage === 'rolled' && (
              <div className="theirroll" data-testid="their-roll">
                <span>{current.name} rolled</span>
                <div className="dice">{roll.dice.map((d, i) => <Die key={i} n={d} />)}</div>
                <b>= {roll.steps + (turn?.turbo ?? 0)}</b>
                {roll.steps !== roll.base && <small>halved by Rain Pain</small>}
                {(turn?.turbo ?? 0) > 0 && <small>+{turn!.turbo} Turbo</small>}
              </div>
            )}
            <p className="hint">Watch the board. Your cards come out when it is your turn.</p>
          </>
        )}
        {msg && <p role="alert" className="error">{msg}</p>}
        <section className="status">
        <span title="Transport">{T_ICON[me.transport]} {T_NAME[me.transport]}</span>
        <span className={view.you.keyFound ? 'yes' : ''}>🔑 {view.you.keyFound ? 'Key found' : me.half ? 'Portals open' : 'Portals closed'}</span>
        {me.shield && <span className="yes">{me.shield === 'shield' ? '🛡️ Shield' : '✨ Invincible'}</span>}
        {me.repair && <span className="warn">🔧 Repair</span>}
      </section>
      </section>

      <details className="card racers">
        <summary>Racers <small>({view.players.length})</small></summary>
        <ul className="plist">
          {view.players.map((p) => (
            <li key={p.id} className={p.id === turn?.playerId ? 'now' : ''}>
              <span className="dot" style={{ background: color(p.color) }}>{T_ICON[p.transport]}</span>
              <span className="name">{p.name}{p.id === view.youId && <em> (you)</em>}{p.away && <em> · away</em>}</span>
              <span className="tags">
                {p.finishedRank ? `#${p.finishedRank} ` : ''}{p.lap ? '🏁' : ''}{p.hasKey ? '🔑' : ''}{p.shield ? (p.shield === 'shield' ? '🛡️' : '✨') : ''}{p.repair ? '🔧' : ''}{p.rain ? '🌧️' : ''}{p.skip > 0 && !p.repair ? '🚦' : ''}{p.pending ? (p.pending === 'marsh' ? '🌾' : '🌊') : ''} 🃏{p.cards}
              </span>
            </li>
          ))}
        </ul>
      </details>

      <button className="btn ghost" onClick={() => act({ type: 'leave' }).then(onLeave)}>Leave game</button>

      {card != null && view.you.hand[card] && (() => {
        const k = view.you.hand[card];
        const t = view.targets[card] ?? [];
        const playable = mine && stage === 'rolled' && !turn!.cardPlayed && t.length > 0;
        const startSpaces = new Set(view.players.map((o) => startSpace(o.spoke)));
        const why = !mine ? 'You can play a card on your own turn, after you roll.' : stage !== 'rolled' ? 'Roll first, then decide whether to play a card.' : turn!.cardPlayed ? 'You already played a card this turn.' : noTargetReason(view, k);
        return (
          <div className="sheet-wrap" onClick={() => setCard(null)}>
            <div className="sheet" role="dialog" aria-label={CARDS[k].name} onClick={(e) => e.stopPropagation()}>
              <div className="row between"><h2>{CARDS[k].icon} {CARDS[k].name}</h2><button className="x" onClick={() => setCard(null)} aria-label="Close">✕</button></div>
              <p className="crule">{CARDS[k].rule}</p>
              {playable ? (
                t[0] === 'self' ? (
                  <button className="btn go big" disabled={busy} onClick={async () => { if (await run({ type: 'card', index: card })) setCard(null); }}>Play it</button>
                ) : (
                  <div className="targets">
                    {k === 'swap' && (
                      <p className="hint warn">
                        {me.space[0] !== 'R' || startSpaces.has(me.space)
                          ? `You are ${me.space[0] !== 'R' ? 'off the outer ring' : 'on a start space'}, so a swap would be lost whoever you pick.`
                          : 'A swap works only when both of you are on the outer ring and not on a start space. Anyone marked below would make the card lost.'}
                      </p>
                    )}
                    {t.map((id) => {
                      const p = view.players.find((x) => x.id === id)!;
                      const lost = k === 'swap' && (me.space[0] !== 'R' || p.space[0] !== 'R' || startSpaces.has(me.space) || startSpaces.has(p.space));
                      return (
                        <button key={id} className={`btn tgt ${lost ? 'lost' : ''}`} disabled={busy} style={{ borderColor: color(p.color) }} onClick={async () => { if (await run({ type: 'card', index: card, target: id })) setCard(null); }}>
                          {T_ICON[p.transport]} {p.name}{lost && <small className="lostnote"> · {p.space[0] !== 'R' ? 'off the outer ring' : 'start space'}: card would be lost</small>}
                        </button>
                      );
                    })}
                  </div>
                )
              ) : <p className="hint">{why}</p>}
            </div>
          </div>
        );
      })()}
      <CardFly flights={fx.flights} youId={view.youId} />
    </main>
  );
}
