import { useCallback, useEffect, useRef, useState } from 'react';
import { buzz, cardSfx, sfx } from './feedback';
import { CARDS, type CardKind } from './shared/cards';
import type { Transport } from './shared/board';
import type { View } from './shared/types';
import { moveSeconds } from './timing';

export interface Toast { id: number; icon: string; text: string; tone: 'bad' | 'good' | 'info' }
export interface Alert { id: number; icon: string; title: string; sub: string; tone: 'bad' | 'good' | 'key' }
export interface Burst { id: number; space: string; icon: string }
/** A piece driving, sliding back or rewinding along these spaces. */
export interface MoveAnim { id: number; pid: string; spaces: string[]; kind: 'drive' | 'rewind' | 'slide'; ms: number; transport: Transport; turbo?: boolean; delay?: number }
/** A card played on the board: a short effect on the piece it hit (or on the player who played it). */
export interface CardFx { id: number; card: CardKind; by: string; to?: string; path?: string[]; delay: number }
/** A card flying from the hand to its target. */
export interface Flight { id: number; card: CardKind; by: string; to?: string }
const FLIGHT_MS = 700;

const YOU_EFFECT: Record<string, string> = {
  reverse: 'You slid back along the way you came.',
  rain: 'Your next roll is halved.',
  miss1: 'You skip your next chance.',
  miss2: 'You skip your next two chances.',
  marsh: 'Your sector is marsh. On your turn, skip a chance or take the footpath.',
  flood: 'The road to the Core is flooded. Skip a chance, or stay out of the Core this turn.',
  swap: 'You and the player swapped places on the ring.',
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
  const [anims, setAnims] = useState<MoveAnim[]>([]);
  const [cardFx, setCardFx] = useState<CardFx[]>([]);
  const [flights, setFlights] = useState<Flight[]>([]);
  const [shake, setShake] = useState(0);

  const toast = useCallback((t: Omit<Toast, 'id'>, ms = 3600) => {
    const id = ++uid;
    setToasts((a) => [...a.slice(-2), { id, ...t }]);
    setTimeout(() => setToasts((a) => a.filter((x) => x.id !== id)), ms);
  }, []);
  const burst = useCallback((space: string | undefined, icon: string) => {
    if (!space) return;
    const id = ++uid;
    setBursts((a) => [...a, { id, space, icon }]);
    setTimeout(() => setBursts((a) => a.filter((x) => x.id !== id)), 1300);
  }, []);
  const addAnim = useCallback((a: Omit<MoveAnim, 'id'>) => {
    if (a.spaces.length === 0) return;
    const id = ++uid;
    setAnims((q) => [...q, { id, ...a }]);
    setTimeout(() => setAnims((q) => q.filter((x) => x.id !== id)), 12000);
  }, []);
  const addCardFx = useCallback((c: Omit<CardFx, 'id' | 'delay'>) => {
    const id = ++uid;
    setFlights((q) => [...q, { id, card: c.card, by: c.by, to: c.to }]);
    setCardFx((q) => [...q, { id, delay: FLIGHT_MS, ...c }]);
    setTimeout(() => setFlights((q) => q.filter((x) => x.id !== id)), FLIGHT_MS + 200);
    setTimeout(() => setCardFx((q) => q.filter((x) => x.id !== id)), 9000);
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
        burst(e.at, '💥');
        if (e.to === me) {
          notify({ icon: '💥', title: `${attacker} hit you!`, sub: 'You are shifted off the road for repairs and lose your next chance.' });
          sfx('crash', 1); buzz([0, 160, 60, 160, 60, 380]);
        } else if (e.by === me) {
          toast({ icon: '💥', text: `You hit ${victim}! They lose a chance.`, tone: 'good' });
          sfx('crash', 0.7); buzz([70]);
        } else {
          toast({ icon: '💥', text: `${attacker} hit ${victim}`, tone: 'info' });
          sfx('crash', 0.35); buzz([30]);
        }
      } else if (e.type === 'bump') {
        burst(e.at, '💥');
        if (e.path?.length) addAnim({ pid: e.by, spaces: e.path, kind: 'slide', ms: 700, transport: 'C' });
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
        addCardFx({ card: e.card, by: e.by, to: e.to, path: e.path });
        if (e.card === 'reverse' && e.to && e.path?.length && e.effect !== 'blocked') addAnim({ pid: e.to, spaces: e.path, kind: 'rewind', ms: 1000, transport: 'C', delay: FLIGHT_MS });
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
              sub: `Now finish your lap and head for the Core. Portal ${n} also gave you a power card${info ? `: ${info.icon} ${info.name}` : ''}.`,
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
          // everybody sees what was rolled, with the dice
          const faces = (e.dice ?? []).map((d) => '⚀⚁⚂⚃⚄⚅'[d - 1] ?? String(d)).join(' ');
          toast({ icon: '🎲', text: `${faces}  ${e.text}`, tone: 'info' }, 4600);
        }
      } else if (e.type === 'toobig') {
        toast({ icon: '🚪', text: `${e.text}. ${e.by === me ? 'You stay where you are.' : 'They stay where they are.'}`, tone: 'info' }, 4200);
      } else if (e.type === 'move' && e.transport) {
        sfx(`move-${e.transport}`, e.by === me ? 0.9 : 0.3, e.steps ?? 4);
        if (e.path?.length) addAnim({ pid: e.by, spaces: e.path, kind: 'drive', ms: moveSeconds(e.steps ?? 4) * 1000, transport: e.transport, turbo: e.turbo });
      } else if (e.type === 'finish') {
        toast({ icon: '🏆', text: e.text, tone: e.by === me ? 'good' : 'info' });
        sfx('fanfare'); buzz([60, 40, 60, 40, 140]);
      }
    }
  }, [events, view, toast, burst, notify, addAnim, addCardFx]);

  const dismiss = useCallback(() => { if (canDismiss) setQueue((q) => q.slice(1)); }, [canDismiss]);
  return { toasts, alert: head ?? null, more: Math.max(0, queue.length - 1), bursts, shake, dismiss, anims, cardFx, flights };
}
