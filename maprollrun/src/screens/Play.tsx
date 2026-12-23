import { useEffect, useRef, useState } from 'react';
import { Board } from '../Board';
import { CardFly } from '../CardFly';
import { color, T_NAME } from '../palette';
import { TransportIcon } from '../TransportIcon';
import { UnoCard } from '../UnoCard';
import { Die } from '../HomeArt';
import { CARDS, type CardKind } from '../shared/cards';
import { PORTAL_COST, coords, isStartSpace, portalCoords } from '../shared/board';
import { bestPrefix, type Pt } from '../shared/trace';
import { buzz, feedbackOn, setFeedback, sfx } from '../feedback';
import type { useGameEvents } from '../useGameEvents';
import type { Plan, Action, View, PublicPlayer } from '../shared/types';

// pip positions on a 3x3 grid, numbered 0..8 left to right, top to bottom
/** A fork in the road: the icon for the list of routes. */
// magnifier: with a plus it zooms back to the move, without one it shows the whole board (a small map frame inside)
const ZoomIcon = ({ plus = false }: { plus?: boolean }) => (
  <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <circle cx="10.5" cy="10.5" r="6.5" />
    <path d="M15.5 15.5 21 21" />
    {plus ? <path d="M10.5 7.8v5.4M7.8 10.5h5.4" /> : <path d="M7.8 10.5h5.4" />}
  </svg>
);
const RoutesIcon = () => (
  <svg viewBox="0 0 32 32" width="26" height="26" aria-hidden fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
    <path d="M16 28V17" /><path d="M16 17C16 11 9 11 9 5" /><path d="M16 17C16 11 23 11 23 5" /><path d="M5.5 8.5L9 5l3.5 3.5" /><path d="M19.5 8.5L23 5l3.5 3.5" />
  </svg>
);

const ROAD: Record<string, string> = { outer: 'the outer ring', inner: 'the inner ring', footpath: 'the footpath ring', spoke: 'a Path to Core', core: 'the Core road' };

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
  else if (p.stopShort === 'bus') text = `💢 Hit ${p.dents ? `${p.dents}'s` : 'the'} bus. It takes two hits, so you stay right behind it`;
  else if (p.dest === 'CORE') text = 'Straight into the Core!';
  else if (p.kind === 'core') text = 'Down the road to the Core';
  else if (p.kind === 'outer') text = n ? `Cut through Path to Core ${n} and rejoin the outer ring` : 'Drive on along the outer ring';
  else if (p.kind === 'spoke') text = `Walk onto Path to Core ${n ?? ''}`.trim();
  else text = n ? `Take Path to Core ${n}, then the ${p.kind} ring` : `Go on along ${ROAD[p.kind ?? 'outer']}`;
  const ns = nearSpoke(p.dest, S);
  if (p.stopsAtPortal != null) return `🔑 Stop beside portal ${p.stopsAtPortal + 1} and open it next turn`;
  const portals = p.portals.map((j) => j + 1).join(', ');
  if (p.portals.length) {
    const endsAtPortal = p.path[p.path.length - 1]?.[0] === 'P';
    if (endsAtPortal) return `🔑 Open portal ${portals} and stay beside it`;
    return `🔑 Open portal${p.portals.length > 1 ? 's' : ''} ${portals}, then ${text.charAt(0).toLowerCase()}${text.slice(1)}${!p.bump && !p.stopShort && ns != null ? ` · ending near Path to Core ${ns + 1}` : ''}`;
  }
  if (p.bump || p.stopShort) return text;
  const bits = [text];
  if (ns != null && p.dest !== 'CORE') bits.push(`ending near Path to Core ${ns + 1}`);
  if (p.blocked) bits.push('stops short');
  return bits.join(' · ');
}

/** Why a card has nobody to play it on right now, in words. */
function noTargetReason(view: View, kind: CardKind): string {
  const others = view.players.filter((o) => o.id !== view.youId && o.finishedRank == null);
  if (others.length === 0) return 'There is nobody else to play this on.';
  const safe = others.filter((o) => isStartSpace(o.space));
  const names = (xs: typeof others) => xs.map((o) => o.name).join(' and ');
  const safeNote = safe.length ? ` ${names(safe)} ${safe.length === 1 ? 'is' : 'are'} on a home space, which is safe: nobody can be attacked there.` : '';
  if (kind === 'marsh') return `Marsh Attack only works on a player in the farmland, between the outer ring and the inner ring.${safeNote}`;
  if (kind === 'flood') return `Flood Attack only works on a player on the last road between the inner ring and the Core.${safeNote}`;
  if (safe.length === others.length) return `${names(safe)} ${safe.length === 1 ? 'is' : 'are'} on a home space, which is safe: nobody can be attacked there. Try again once they move on.`;
  return 'No one can be targeted with this right now.' + safeNote;
}

export function Play({ view, act, onLeave, fx }: { view: View; act: (a: Action) => Promise<string | null>; onLeave: () => void; fx: ReturnType<typeof useGameEvents> }) {
  const me = view.players.find((p) => p.id === view.youId)!;
  const turn = view.turn;
  const mine = !!turn && turn.playerId === view.youId;
  const current = view.players.find((p) => p.id === turn?.playerId);
  const [sel, setSel] = useState<number | null>(null);
  const [card, setCard] = useState<number | null>(null);
  const [zoomAt, setZoomAt] = useState<{ x: number; y: number } | null>(null); // a spot zoomed in on by double-tapping the board
  const [wideMan, setWideMan] = useState(false); // the player asked to see the whole board while a route is selected
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [all, setAll] = useState(false);
  const [picked, setPicked] = useState<'H' | 'C' | 'B' | null>(null);
  const [leaving, setLeaving] = useState(false);
  const [snd, setSnd] = useState(feedbackOn());
  const [shaking, setShaking] = useState(false);
  // drawing a route on the board with a finger or the mouse
  const [drawMode, setDrawMode] = useState(false);
  const [verdict, setVerdict] = useState<'ok' | 'bad' | null>(null);
  const [dismissed, setDismissed] = useState<string | null>(null);
  const [live, setLive] = useState<string[]>([]); // the road the finger is following right now
  const [optSel, setOptSel] = useState<number | null>(null);
  const [optsGone, setOptsGone] = useState<string | null>(null);
  const [routesOpen, setRoutesOpen] = useState(false); // the route list is folded away until you ask for it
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
  useEffect(() => { setRoutesOpen(false); }, [view.turn?.playerId, stage]);
  useEffect(() => { setWideMan(false); }, [sel, view.turn?.playerId, stage]); // picking another route zooms to it again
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

  /** Tapping a play button on the board moves there at once: every route is already drawn. */
  const go = (i: number) => { if (!busy) void run({ type: 'move', path: view.plans[i].path }); };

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
  // The transport you used last turn is already chosen: roll straight away, or tap another one first.
  const tKey = `${view.turn?.playerId}|${stage}`;
  useEffect(() => { setPicked(mine && stage === 'start' ? me.transport : null); }, [tKey, mine]); // eslint-disable-line react-hooks/exhaustive-deps
  const seat = view.players.findIndex((p) => p.id === view.youId);
  useEffect(() => { if (!leaving) return; const t = setTimeout(() => setLeaving(false), 3000); return () => clearTimeout(t); }, [leaving]);
  const hidden = view.plans.length - shown.length;
  const chances = (n: number) => `${n} chance${n === 1 ? '' : 's'}`;
  const effects: { key: string; icon: string; title: string; short: string; text: string; tone: 'bad' | 'good' }[] = [];
  if (me.pending) effects.push({ key: 'pending', icon: me.pending === 'marsh' ? '🌾' : '🌊', title: me.pending === 'marsh' ? 'Marsh' : 'Flood', short: me.pending === 'marsh' ? 'Marsh' : 'Flood', text: me.pending === 'marsh' ? 'The land is marshy: you cannot move, so your next turn is skipped.' : 'The road to the Core is flooded: you cannot move, so your next turn is skipped.', tone: 'bad' });
  if (me.repair) effects.push({ key: 'repair', icon: '🔧', title: 'In repair', short: 'Repair', text: 'You were hit: you are off the road for repairs, miss your next chance, and are back at the start of the turn after that.', tone: 'bad' });
  else if (me.skip > 0) effects.push({ key: 'skip', icon: '⏭️', title: 'Skip', short: me.skip > 1 ? `Skip ×${me.skip}` : 'Skip', text: `You miss your next ${chances(me.skip)}.`, tone: 'bad' });
  if (me.dented) effects.push({ key: 'dent', icon: '💢', title: 'Bus dented', short: 'Dented', text: 'A car hit your bus once. One more car hit sends it to repair.', tone: 'bad' });
  if (me.rain) effects.push({ key: 'rain', icon: '🌧️', title: 'Rain Pain', short: 'Rain ½', text: 'Your next roll is halved, rounded up.', tone: 'bad' });
  if (me.shield) effects.push({ key: 'shield', icon: me.shield === 'shield' ? '🛡️' : '✨', title: me.shield === 'shield' ? 'Shield' : 'Invincible', short: me.shield === 'shield' ? 'Shield' : 'Invincible', text: me.shield === 'shield' ? 'No car or bus can hit you until your next turn.' : 'No hit and no power card can touch you until your next turn.', tone: 'good' });
  // holding the key but not yet 24 outer-ring spaces driven: the Path to Core is still closed, so say how far away it is
  const ringToGo = view.you.keyFound && !view.you.unlocked ? Math.max(0, view.you.outerNeeded - view.you.outer) : 0;
  if (ringToGo > 0) effects.push({ key: 'spoke', icon: '🔑', title: 'Path to Core still closed', short: `Path to Core opens in ${ringToGo} ring ${ringToGo === 1 ? 'space' : 'spaces'}`, text: `You have your access key, but your Path to Core only opens once you have driven ${ringToGo} more outer-ring ${ringToGo === 1 ? 'space' : 'spaces'}.`, tone: 'good' });
  // who plays next, up to and including me: the player on the move first, then the others in turn order
  const order: PublicPlayer[] = [];
  if (!mine && turn) {
    const n = view.players.length;
    const at = view.players.findIndex((x) => x.id === turn.playerId);
    for (let k = 0; k < n && at >= 0; k++) {
      const x = view.players[(at + k) % n];
      if (x.out || x.finishedRank != null) continue;
      order.push(x);
      if (x.id === me.id) break;
    }
  }
  // while a card sheet is open the whole board is shown, so you can see where everyone stands before choosing a target
  const wide = wideMan || card !== null;
  const canZoom = mine && stage === 'rolled' && !drawMode && !turn?.tooBig && sel != null;
  const roll = turn?.roll;
  const steps = roll ? roll.steps + (turn?.turbo ?? 0) : 0;

  return (
    <main className={`screen play ${mine && turn?.tooBig ? 'tb' : ''} ${mine && turn?.tooBig && turn.pendingCard ? 'cs' : ''} ${mine && effects.length > 0 ? 'fxrow-on' : ''}`}>
      <div className={`stage ${shaking ? 'shake' : ''}`}>

      <section className={`cardbar ${view.you.hand.length > 5 ? 'scroll' : ''}`} data-testid="hand" aria-label="Your power cards">
        {view.you.hand.map((k, i) => {
          const playable = mine && stage === 'rolled' && !turn!.cardPlayed && (view.targets[i] ?? []).length > 0 && !view.cardWarn?.[i];
          const locked = !(mine && stage === 'rolled' && !turn!.cardPlayed); // a card can only be played after you roll
          return (
            <button key={i} className={`ucardbtn ${playable ? 'ready' : ''} ${locked ? 'locked' : ''} ${card === i ? 'open' : ''} ${newFrom != null && i >= newFrom ? 'new' : ''}`} onClick={() => setCard(card === i ? null : i)} aria-label={CARDS[k].name}>
              <UnoCard kind={k} />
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
        wide={wide}
        cardFx={fx.cardFx}
        visible={turn?.tooBig ? [] : drawMode ? (choosing ? view.traceOptions.map((_, i) => i) : [0]) : shown.map((x) => x.i)}
        sel={drawMode ? (choosing ? optSel : view.trace ? 0 : null) : sel}
        onPick={drawMode ? (choosing ? pickOption : undefined) : pick}
        onGo={drawMode || turn?.tooBig ? undefined : go}
        drawing={drawMode && mine && stage === 'rolled' && !going && !choosing}
        ghost={drawMode && !going && !choosing ? live : []}
        onLive={onLive}
        zoomAt={zoomAt}
        onZoomAt={setZoomAt}
        verdict={verdict}
        onStroke={onStroke}
        turnId={turn?.playerId ?? null}
        bursts={fx.bursts}
      />
      <button className={`boardleave ${leaving ? 'sure' : ''}`} aria-label="Leave game" data-testid="leave" onClick={() => { if (leaving) void act({ type: 'leave' }).then(onLeave); else setLeaving(true); }}>{leaving ? 'Leave?' : '←'}</button>
      {(canZoom || zoomAt) && (
        <button className="snd boardzoom" aria-label={zoomAt ? 'Show the whole board' : wideMan ? 'Zoom to the move' : 'Show the whole board'} aria-pressed={wideMan} data-testid="zoom-toggle" onClick={() => { if (zoomAt) setZoomAt(null); else setWideMan((w) => !w); }}>{wideMan && !zoomAt ? <ZoomIcon plus /> : <ZoomIcon />}</button>
      )}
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
        {/* on your own turn there is no room for the full list: what is applied on you shrinks to one row of badges */}
        {mine && effects.length > 0 && (
          <div className="fxrow" data-testid="onyou-row" aria-label="What is applied on you">
            {effects.map((e) => <span key={e.key} className={`fxchip ${e.tone}`} title={e.text}><span aria-hidden>{e.icon}</span>{e.short}</span>)}
          </div>
        )}
        {mine && stage === 'start' && (
          <>
            <div className="turnrow">
              <div className="tpick" role="group" aria-label="How do you travel this turn?">
                {(['H', 'C', 'B'] as const).map((t) => (
                  <button key={t} className={`tbtn ${picked === t ? 'on' : ''}`} disabled={busy || !selectable.includes(t)} aria-pressed={picked === t} aria-label={T_NAME[t]} onClick={() => setPicked(t)} data-testid={`swap-${t}`}>
                    <TransportIcon t={t} seat={seat} tint={color(me.color)} size={38} />
                    <b>{T_NAME[t]}</b>
                    <small>{t === 'H' ? '1 die' : t === 'C' ? '2 dice' : 'best of 2'}</small>
                  </button>
                ))}
              </div>
              <button className="btn go big" disabled={busy || !picked} onClick={rollNow} data-testid="roll"><span className="rolldice" aria-hidden>🎲</span>Roll</button>
            </div>
            {me.transport === 'H' && me.space[0] !== 'R' && <p className="tiny">Step back onto the outer ring to drive again.</p>}
          </>
        )}

        {mine && stage === 'rolled' && roll && (
          <>
            {turn!.tooBig && turn!.pendingCard ? (
              /* a roll too big for the Core with a card ready: the card takes the dice's place */
              <div className="cardslot" data-testid="card-slot">
                <UnoCard kind={turn!.pendingCard.card} />
                {turn!.pendingCard.to && <span className="tgt" style={{ ['--pc' as string]: color(view.players.find((x) => x.id === turn!.pendingCard!.to)?.color ?? 0) } as React.CSSProperties}>{view.players.find((x) => x.id === turn!.pendingCard!.to)?.name ?? ''}</span>}
              </div>
            ) : (
            <div className="rolledrow">
              {/* the dice sit in the middle: the route list (folded away) on their left, drawing on their right */}
              {!turn!.tooBig ? (
                <button className={`iconbtn routesbtn ${routesOpen && !drawMode ? 'on' : ''}`} aria-label="Show the routes" aria-expanded={routesOpen && !drawMode} data-testid="routes-toggle" onClick={() => { if (drawMode) stopDrawing(); setRoutesOpen((o) => (drawMode ? true : !o)); }}>
                  <RoutesIcon />
                </button>
              ) : <span />}
              <div className={`dice${view.dieChoice ? ' pick' : ''}`} data-testid="dice">
                {view.dieChoice ? roll.dice.map((d, i) => {
                  const dc = view.dieChoice!, which = d === dc.high ? 'high' : 'low', on = dc.pick === which, ok = which === 'high' ? dc.highOk : dc.lowOk;
                  return (
                    <button key={i} className={`pickdie${on ? ' on' : ''}`} role="radio" aria-checked={on} disabled={busy || !ok || !!turn!.tooBig}
                      onClick={() => { if (!on) void run({ type: 'pick', which }); }} data-testid={`die-${which}`} aria-label={`${which === 'high' ? 'Higher' : 'Lower'} die, ${d}`}>
                      <Die n={d} plain />
                      <small>{on ? '✓ Using' : which === 'high' ? 'Higher' : 'Lower'}</small>
                    </button>
                  );
                }) : roll.dice.map((d, i) => <Die key={i} n={d} plain />)}
                <span className="sum">= {roll.base}{roll.steps !== roll.base ? ` → ${roll.steps}` : ''}{turn!.turbo ? ` +${turn!.turbo}` : ''}</span>
              </div>
              {!turn!.tooBig ? (
                <button className={`iconbtn drawbtn ${drawMode ? 'on' : ''}`} aria-label={drawMode ? 'Stop drawing' : 'Draw your route'} aria-pressed={drawMode} data-testid="draw-toggle" onClick={drawMode ? stopDrawing : () => { setRoutesOpen(false); startDrawing(); }}>
                  ✏️
                </button>
              ) : <span />}
            </div>
            )}
            {turn!.pendingCard && !turn!.tooBig && (
              <div className="chipready" data-testid="card-ready">
                <UnoCard kind={turn!.pendingCard.card} />
                <span><b>{CARDS[turn!.pendingCard.card].name}</b> ready{turn!.pendingCard.to ? ` for ${view.players.find((x) => x.id === turn!.pendingCard!.to)?.name ?? 'them'}` : ''}: it lands when you {turn!.tooBig ? 'apply it' : 'move'}</span>
              </div>
            )}
            {turn!.tooBig && (
              <div className="toobig" data-testid="toobig">
                {!turn!.pendingCard && <p>Rolled <b>{turn!.tooBig.steps}</b>: the Core needs exactly <b>{turn!.tooBig.need}</b>. You stay put.</p>}
                <div className="acts">
                  <button className="btn go big" disabled={busy || !turn!.pendingCard} onClick={() => run({ type: 'move', path: [] })} data-testid="apply-card">{turn!.pendingCard ? `Apply ${CARDS[turn!.pendingCard.card].name} here` : 'Apply card'}</button>
                  {!turn!.pendingCard && <button className="btn ghost" disabled={busy} onClick={() => run({ type: 'move', path: [] })} data-testid="pass">Pass</button>}
                </div>
              </div>
            )}
            <div className="plans" hidden={drawMode || !routesOpen || !!turn!.tooBig}>
              {shown.map(({ p, i }) => (
                <button key={i} className={`plan ${sel === i ? 'on' : ''}`} onClick={() => pick(i)}>
                  <span>{planLabel(p, view.S)}</span>
                </button>
              ))}
              {hidden > 0 && <button className="btn ghost" onClick={() => setAll(true)}>Show {hidden} more route{hidden === 1 ? '' : 's'}</button>}
              {all && view.plans.length > shown.filter((x) => x.p.top).length && <button className="btn ghost" onClick={() => { setAll(false); setSel(null); }}>Show fewer</button>}
            </div>
            {!turn!.tooBig && (
              <div className="acts">
                {!drawMode && sel != null && (
                  <button className="btn go big" disabled={busy} onClick={() => run({ type: 'move', path: view.plans[sel].path })} data-testid="move">Move here</button>
                )}
                <button className="btn ghost passbtn" disabled={busy} onClick={() => run({ type: 'move', path: [] })} data-testid="pass-roll">{turn!.pendingCard ? 'Pass, just play the card' : 'Pass'}</button>
              </div>
            )}
          </>
        )}

        {!mine && (
          <>
            {/* the latest thing the others did, one line that replaces itself, never piled over the board */}
            {fx.toasts.length > 0 ? (
              <h2 key={fx.toasts[0].id} className={`ticker ${fx.toasts[0].tone}`} data-testid="ticker" aria-live="polite"><span aria-hidden>{fx.toasts[0].icon}</span> {fx.toasts[0].text}</h2>
            ) : (
              <h2>{current ? `${current.name} is ${current.transport === 'H' ? 'walking' : 'driving'}…` : 'Waiting…'}</h2>
            )}
            {current && roll && stage === 'rolled' && (
              <div className="theirroll" data-testid="their-roll">
                <span>{current.name} rolled</span>
                <div className="dice">{roll.dice.map((d, i) => <Die key={i} n={d} plain className={current.transport === 'B' && roll.dice[0] !== roll.dice[1] && d !== roll.base ? 'unused' : ''} />)}</div>
                <b>= {roll.steps + (turn?.turbo ?? 0)}</b>
                {roll.steps !== roll.base && <small>halved by Rain Pain</small>}
                {(turn?.turbo ?? 0) > 0 && <small>+{turn!.turbo} Turbo</small>}
              </div>
            )}
          </>
        )}
        {msg && <p role="alert" className="error">{msg}</p>}
      </section>

      {/* what the others have done to you, always in view; and, while you wait, what just happened */}
 {!mine && effects.length > 0 && (
        <section className="onyou" data-testid="onyou" aria-label="What is applied on you">
          <h3>On you</h3>
          <ul>
            {effects.map((e) => (
              <li key={e.key} className={e.tone}><span className="ei" aria-hidden>{e.icon}</span><span><b>{e.title}</b><small>{e.text}</small></span></li>
            ))}
          </ul>
        </section>
      )}
      {!mine && order.length > 0 && (
        <section className="order" data-testid="turn-order" aria-label="Turn order">
          <h3>Turn order</h3>
          <ol>
            {order.map((x, i) => {
              const lost = x.skip > 0 || x.repair || !!x.pending;
              return (
                <li key={x.id} className={`${i === 0 ? 'now' : ''} ${x.id === me.id ? 'me' : ''} ${lost ? 'lost' : ''}`} style={{ ['--pc' as string]: color(x.color) } as React.CSSProperties}>
                  <i className="od" aria-hidden />
                  <span className="on">{x.id === me.id ? 'You' : x.name}</span>
                  <small>{i === 0 ? 'playing now' : x.id === me.id ? (i === 1 ? 'you are next' : `in ${i} turns`) : `then ${i}`}{lost ? ' · misses it' : ''}</small>
                </li>
              );
            })}
          </ol>
        </section>
      )}

      {card != null && view.you.hand[card] && (() => {
        const k = view.you.hand[card];
        const t = view.targets[card] ?? [];
        const playable = mine && stage === 'rolled' && !turn!.cardPlayed && t.length > 0 && !view.cardWarn?.[card];
        // before the roll (or off turn) the card cannot be played: say so loudly, and keep what the card does quiet
        const lockedWhy = !mine ? '⏳ Wait for your turn. You can play a card after you roll.' : stage !== 'rolled' ? '🎲 Roll the dice to play this card' : turn!.cardPlayed ? 'You already played a card this turn.' : view.cardWarn?.[card!] ?? null;
        const why = lockedWhy ?? noTargetReason(view, k);
        return (
          <div className="sheet-wrap" onClick={() => setCard(null)}>
            <div className={`sheet ${lockedWhy ? 'locked' : ''}`} role="dialog" aria-label={CARDS[k].name} onClick={(e) => e.stopPropagation()}>
              {lockedWhy && <p className="sheetwarn" role="status" data-testid="card-locked">{lockedWhy}</p>}
              <div className="sheethead">
                <UnoCard kind={k} />
                <div className="words"><h2>{CARDS[k].name}</h2><p className="crule">{CARDS[k].rule}</p></div>
                <button className="x" onClick={() => setCard(null)} aria-label="Close">✕</button>
              </div>
              {playable ? (
                t[0] === 'self' ? (
                  <button className="btn go big" disabled={busy} onClick={async () => { if (await run({ type: 'card', index: card })) setCard(null); }}>Play it</button>
                ) : (
                  <div className="targets">
                    {t.map((id) => {
                      const p = view.players.find((x) => x.id === id)!;
                      return (
                        <button key={id} className="btn tgt" disabled={busy} style={{ borderColor: color(p.color) }} onClick={async () => { if (await run({ type: 'card', index: card, target: id })) setCard(null); }}>
                          <TransportIcon t={p.transport} seat={view.players.indexOf(p)} tint={color(p.color)} size={28} className="tgtico" /> {p.name}
                        </button>
                      );
                    })}
                  </div>
                )
              ) : lockedWhy ? null : <p className="hint">{why}</p>}
            </div>
          </div>
        );
      })()}
      <CardFly flights={fx.flights} youId={view.youId} />
    </main>
  );
}
