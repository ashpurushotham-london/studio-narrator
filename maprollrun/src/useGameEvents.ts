import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { buzz, cardSfx, sfx } from './feedback';
import { CARDS, type CardKind } from './shared/cards';
import type { Transport } from './shared/board';
import type { GameEvent, View } from './shared/types';
import { moveSeconds } from './timing';

export interface Toast { id: number; icon: string; text: string; tone: 'bad' | 'good' | 'info' }
export interface Alert { id: number; icon: string; title: string; sub: string; tone: 'bad' | 'good' | 'key' }
export interface Burst { id: number; space: string; icon: string }
/** A piece driving, sliding back or rewinding along these spaces. */
export interface MoveAnim { id: number; pid: string; from?: string; spaces: string[]; kind: 'drive' | 'rewind' | 'slide'; ms: number; transport: Transport; turbo?: boolean; delay?: number }
/** A card played on the board: a short effect on the piece it hit (or on the player who played it). */
export interface CardFx { id: number; card: CardKind; by: string; to?: string; path?: string[]; delay: number; /** how long the effect plays (ms) */ dur: number }
/** A card flying from the hand to its target. */
export interface Flight { id: number; card: CardKind; by: string; to?: string }
const FLIGHT_MS = 650;
const RAIN_MS = 4200; // Rain Pain plays for over three seconds
/** Turbo, Shield and Invincible play for as long as the player's piece is moving. */
const SELF_CARDS: CardKind[] = ['turbo', 'shield', 'invincible'];

/**
 * The animations for a batch of fresh events, worked out purely from the events so they arrive in the very same render as the new
 * positions (an effect would let the pieces jump to their new spaces for a frame first). A card and the move that follows it share
 * one moment: the card lands as the piece sets off.
 */
function buildFx(fresh: GameEvent[]) {
  const anims: MoveAnim[] = [], cardFx: CardFx[] = [], flights: Flight[] = [];
  fresh.forEach((e, i) => {
    if (e.type === 'bump' && e.path?.length) anims.push({ id: e.n * 10 + 1, pid: e.by, spaces: e.path, kind: 'slide', ms: 700, transport: 'C' });
    else if (e.type === 'move' && e.transport && e.path?.length) {
      anims.push({ id: e.n * 10 + 3, pid: e.by, from: e.from, spaces: e.path, kind: 'drive', ms: moveSeconds(e.steps ?? 4) * 1000, transport: e.transport, turbo: e.turbo });
    } else if (e.type === 'card' && e.card) {
      const mv = fresh.slice(i + 1).find((x) => x.type === 'move' && x.by === e.by);
      const moveMs = mv ? moveSeconds(mv.steps ?? 4) * 1000 : 0;
      const dur = SELF_CARDS.includes(e.card) ? Math.max(1800, moveMs + 400) : e.card === 'rain' ? RAIN_MS : 2600;
      cardFx.push({ id: e.n * 10, card: e.card, by: e.by, to: e.to, path: e.path, delay: 0, dur });
      flights.push({ id: e.n * 10, card: e.card, by: e.by, to: e.to });
      if (e.card === 'reverse' && e.to && e.path?.length && e.effect !== 'blocked') {
        anims.push({ id: e.n * 10 + 2, pid: e.to, from: e.at, spaces: e.path, kind: 'rewind', ms: 1000, transport: 'C' });
      }
    }
  });
  return { anims, cardFx, flights };
}

const YOU_EFFECT: Record<string, string> = {
  reverse: 'You slid back along the way you came.',
  rain: 'Your next roll is halved.',
  skip: 'You skip your next chance.',
  marsh: 'Your sector is marsh. On your turn, skip a chance or take the footpath.',
  flood: 'The road to the Core is flooded. Skip a chance, or stay out of the Core this turn.',
};

const MIN_ALERT_MS = 450; // a tap cannot dismiss an alert before this, so a stray tap does not skip it
const MAX_ALERT_MS = 1250; // alerts clear themselves quickly so the board stays in view
const KEY_MIN_MS = 2000;
const KEY_ALERT_MS = 6500; // finding the access key is the big moment, so it stays longer

let uid = 0;

/** Turns new game events into toasts, a big alert when something happens to you, board bursts, sound and vibration. */
export function useGameEvents(view: View | null) {
  const last = useRef<number | null>(null);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [queue, setQueue] = useState<Alert[]>([]);
  const [canDismiss, setCanDismiss] = useState(false);
  const [bursts, setBursts] = useState<Burst[]>([]);
  const base = useRef<number | null>(null); // the last event that was already on screen when this page started watching
  const [gone, setGone] = useState<Set<number>>(() => new Set());
  const scheduled = useRef(new Set<number>());
  const kept = useRef({ anims: new Map<number, MoveAnim>(), cardFx: new Map<number, CardFx>(), flights: new Map<number, Flight>() });
  const [shake, setShake] = useState(0);

  const toast = useCallback((t: Omit<Toast, 'id'>, ms = 3600) => {
    const id = ++uid;
    setToasts([{ id, ...t }]); // one line at a time: the newest replaces the one before it
    setTimeout(() => setToasts((a) => a.filter((x) => x.id !== id)), ms);
  }, []);
  const burst = useCallback((space: string | undefined, icon: string) => {
    if (!space) return;
    const id = ++uid;
    setBursts((a) => [...a, { id, space, icon }]);
    setTimeout(() => setBursts((a) => a.filter((x) => x.id !== id)), 1300);
  }, []);
  /** Big alerts queue up so none is lost, and each one stays on screen for about a second and a quarter. */
  const notify = useCallback((a: Omit<Alert, 'id' | 'tone'> & { tone?: Alert['tone'] }) => {
    setQueue((q) => [...q.slice(-3), { id: ++uid, tone: 'bad', ...a }]);
    if (!a.tone || a.tone === 'bad') setShake((n) => n + 1);
  }, []);

  const head = queue[0];
  useEffect(() => {
    if (!head) return;
    setCanDismiss(false);
    const unlock = setTimeout(() => setCanDismiss(true), head.tone === 'key' ? KEY_MIN_MS : MIN_ALERT_MS);
    const gone = setTimeout(() => setQueue((q) => (q[0]?.id === head.id ? q.slice(1) : q)), head.tone === 'key' ? KEY_ALERT_MS : MAX_ALERT_MS);
    return () => { clearTimeout(unlock); clearTimeout(gone); };
  }, [head?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const events = view?.events;
  const derived = useMemo(() => {
    if (!events) return { anims: [] as MoveAnim[], cardFx: [] as CardFx[], flights: [] as Flight[] };
    const maxN = events.length ? events[events.length - 1].n : 0;
    if (base.current == null || maxN < base.current) base.current = maxN;
    // keep every animation until it is over, even after its event has scrolled out of the short list the server sends
    const fx = buildFx(events.filter((e) => e.n > base.current!));
    for (const a of fx.anims) kept.current.anims.set(a.id, a);
    for (const f of fx.cardFx) kept.current.cardFx.set(f.id, f);
    for (const f of fx.flights) kept.current.flights.set(f.id, f);
    return { anims: [...kept.current.anims.values()], cardFx: [...kept.current.cardFx.values()], flights: [...kept.current.flights.values()] };
  }, [events]);
  // animations are removed once they are over
  useEffect(() => {
    const items: [number, number][] = [
      ...derived.anims.map((a): [number, number] => [a.id, a.ms + 600]),
      ...derived.cardFx.map((f): [number, number] => [f.id, f.dur + 600]),
      ...derived.flights.map((f): [number, number] => [f.id + 5, FLIGHT_MS + 300]),
    ];
    for (const [id, life] of items) {
      if (scheduled.current.has(id)) continue;
      scheduled.current.add(id);
      window.setTimeout(() => {
        setGone((g) => new Set(g).add(id));
        kept.current.anims.delete(id); kept.current.cardFx.delete(id); kept.current.flights.delete(id - 5);
      }, life);
    }
  }, [derived]);
  const anims = useMemo(() => derived.anims.filter((a) => !gone.has(a.id)), [derived, gone]);
  const cardFx = useMemo(() => derived.cardFx.filter((f) => !gone.has(f.id)), [derived, gone]);
  const flights = useMemo(() => derived.flights.filter((f) => !gone.has(f.id + 5)), [derived, gone]);

  useEffect(() => {
    if (!view || !events) return;
    const maxN = events.length ? events[events.length - 1].n : 0;
    if (last.current == null || maxN < last.current) { last.current = maxN; return; }
    const fresh = events.filter((e) => e.n > last.current!);
    last.current = Math.max(last.current, maxN);
    const name = (id?: string) => view.players.find((p) => p.id === id)?.name ?? 'Someone';
    const me = view.youId;
    for (const e of fresh) {
      if (e.type === 'hit') {
        const attacker = name(e.by), victim = name(e.to);
        const ride = e.transport === 'B' ? 'bus' : 'car'; // the toast says what did the hitting, so nobody has to guess
        burst(e.at, '💥');
        if (e.to === me) {
          notify({ icon: '💥', title: `${attacker}'s ${ride} hit you!`, sub: 'You are shifted off the road for repairs and lose your next chance.' });
          sfx('crash', 1); buzz([0, 160, 60, 160, 60, 380]);
        } else if (e.by === me) {
          toast({ icon: '💥', text: `Your ${ride} hit ${victim}! They lose a chance.`, tone: 'good' });
          sfx('crash', 0.7); buzz([70]);
        } else {
          toast({ icon: '💥', text: `${attacker}'s ${ride} hit ${victim}`, tone: 'info' });
          sfx('crash', 0.35); buzz([30]);
        }
      } else if (e.type === 'dent') {
        const attacker = name(e.by), owner = name(e.to);
        burst(e.at, '💢');
        if (e.to === me) {
          notify({ icon: '💢', title: `${attacker} hit your bus!`, sub: 'Your bus holds, but one more car hit sends it to repair.' });
          sfx('crash', 0.8); buzz([0, 120, 60, 200]);
        } else if (e.by === me) {
          toast({ icon: '💢', text: `You hit ${owner}'s bus. One more hit sends it to repair.`, tone: 'good' });
          sfx('crash', 0.6); buzz([60]);
        } else {
          toast({ icon: '💢', text: `${attacker} hit ${owner}'s bus`, tone: 'info' });
          sfx('crash', 0.3); buzz([30]);
        }
      } else if (e.type === 'bump') {
        burst(e.at, '💥');
        if (e.by === me) {
          notify({ icon: '🚧', title: 'Roadblock!', sub: 'You ran into a roadblock and slid back 3 spaces. The rest of your roll is lost, and the roadblock drives off.' });
          sfx('crash', 1); buzz([0, 140, 60, 140, 200]);
        } else {
          toast({ icon: '🚧', text: `${name(e.by)} ran into a roadblock and slid back`, tone: 'info' });
          sfx('crash', 0.4); buzz([30]);
        }
      } else if (e.type === 'card' && e.card) {
        const info = CARDS[e.card];
        const by = name(e.by), to = e.to ? name(e.to) : '';
        const lost = e.effect === 'lost';
        burst(e.at, info.icon);
        if (e.effect === 'blocked') {
          if (e.to === me) { toast({ icon: '✨', text: `Invincible blocked ${by}'s ${info.name}!`, tone: 'good' }); sfx('blocked'); buzz([40, 40, 40]); }
          else if (e.by === me) { toast({ icon: '✨', text: `${to}'s Invincible blocked your ${info.name}`, tone: 'bad' }); sfx('blocked'); buzz([80]); }
          else { toast({ icon: '✨', text: `${to}'s Invincible blocked ${by}'s ${info.name}`, tone: 'info' }); sfx('tick'); }
        } else if (e.to === me && e.by !== me) {
          notify({ icon: info.icon, title: `${by} played ${info.name} on you!`, sub: lost ? 'It had no effect.' : YOU_EFFECT[e.card] ?? info.rule });
          sfx(cardSfx(e.card), 1); buzz([0, 120, 60, 120, 60, 280]);
        } else if (e.by === me) {
          toast({ icon: info.icon, text: `You played ${info.name}${to ? ` on ${to}` : ''}${lost ? ', but it had no effect' : ''}`, tone: lost ? 'bad' : 'good' });
          sfx(cardSfx(e.card), 0.7); buzz([45]);
        } else {
          toast({ icon: info.icon, text: `${by} played ${info.name}${to ? ` on ${to}` : ''}${lost ? ', but it failed' : ''}`, tone: 'info' });
          sfx(cardSfx(e.card), 0.35); buzz([25]);
        }
      } else if (e.type === 'portal') {
        const n = (e.portal ?? 0) + 1;
        if (e.by === me) {
          const info = e.card ? CARDS[e.card] : null;
          if (e.found) {
            notify({
              tone: 'key', icon: '🔑', title: 'You found your ACCESS KEY!',
              sub: `${e.need ? `Drive ${e.need} more outer-ring space${e.need === 1 ? '' : 's'} and your Path to Core opens` : 'Your Path to Core is now a wide road'}: head for the Core. Portal ${n} also gave you a power card${info ? `: ${info.icon} ${info.name}` : ''}.`,
            });
            sfx('keyfound', 1); buzz([60, 50, 60, 50, 60, 50, 220]);
            window.setTimeout(() => sfx('cardgain', 0.7), 1300);
          } else {
            notify({
              tone: 'good', icon: info?.icon ?? '🎴', title: 'You drew a power card',
              sub: info ? `Portal ${n} has no key, but it gave you ${info.name}. ${info.rule}` : `Portal ${n} has no key, but it gave you a card.`,
            });
            sfx('cardgain', 1); buzz([40, 40, 40]);
          }
        } else if (e.found) {
          toast({ icon: '🔑', text: `${name(e.by)} found their access key!`, tone: 'bad' }, 4800);
          sfx('chime', 0.6); buzz([40, 40, 90]);
        } else {
          toast({ icon: '🎴', text: `${name(e.by)} took a power card from a portal`, tone: 'info' });
          sfx('cardgain', 0.3);
        }
      } else if (e.type === 'roll') {
        if (e.by !== me) {
          sfx('dice', 0.3);
          // what was rolled is shown with the dice in the panel under the board, so there is no toast for it
        }
      } else if (e.type === 'pick') {
        if (e.by !== me) toast({ icon: '🎲', text: e.text, tone: 'info' }, 2200);
      } else if (e.type === 'toobig') {
        // you are told in the first person; everyone else reads the name
        const line = e.by === me && e.need != null ? `You rolled ${e.steps} but need exactly ${e.need} to reach the Core. You stay where you are.` : `${e.text}. They stay where they are.`;
        toast({ icon: '🚪', text: line, tone: 'info' }, 4200);
      } else if (e.type === 'pass') {
        if (e.by !== me) toast({ icon: '⏭️', text: e.text, tone: 'info' }, 2600);
      } else if (e.type === 'stuck') {
        const marsh = e.card === 'marsh';
        if (e.by === me) {
          notify({
            icon: marsh ? '🌾' : '🌊', title: marsh ? 'Marshland! You skip this turn' : 'Flooded road! You skip this turn',
            sub: marsh ? 'You cannot move while the land is marshy, so this turn is skipped.' : 'You cannot move while the road to the Core is flooded, so this turn is skipped.',
          });
          sfx(marsh ? 'card-marsh' : 'card-flood', 1); buzz([0, 120, 60, 120]);
        } else {
          toast({ icon: marsh ? '🌾' : '🌊', text: `${name(e.by)} cannot move: ${marsh ? 'the land is marshy' : 'the road is flooded'}. Turn skipped.`, tone: 'info' });
          sfx('tick', 0.3);
        }
      } else if (e.type === 'move' && e.transport) {
        sfx(`move-${e.transport}`, e.by === me ? 0.9 : 0.3, e.steps ?? 4);
      } else if (e.type === 'finish') {
        toast({ icon: '🏆', text: e.text, tone: e.by === me ? 'good' : 'info' });
        sfx('fanfare'); buzz([60, 40, 60, 40, 140]);
      }
    }
  }, [events, view, toast, burst, notify]);

  const dismiss = useCallback(() => { if (canDismiss) setQueue((q) => q.slice(1)); }, [canDismiss]);
  return { toasts, alert: head ?? null, more: Math.max(0, queue.length - 1), bursts, shake, dismiss, anims, cardFx, flights };
}
