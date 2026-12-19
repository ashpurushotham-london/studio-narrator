import { useCallback, useEffect, useRef, useState } from 'react';
import { buzz, sfx } from './feedback';
import { CARDS } from './shared/cards';
import type { View } from './shared/types';

export interface Toast { id: number; icon: string; text: string; tone: 'bad' | 'good' | 'info' }
export interface Alert { id: number; icon: string; title: string; sub: string }
export interface Burst { id: number; space: string; icon: string }

const YOU_EFFECT: Record<string, string> = {
  reverse: 'You slid back along the way you came.',
  rain: 'Your next roll is halved.',
  miss1: 'You skip your next chance.',
  miss2: 'You skip your next two chances.',
  marsh: 'Your sector is marsh. On your turn, skip a chance or take the footpath.',
  flood: 'The road to the Core is flooded. Skip a chance, or stay out of the Core this turn.',
  swap: 'You and the player swapped places on the ring.',
};

let uid = 0;

/** Turns new game events into toasts, a big alert when something happens to you, board bursts, sound and vibration. */
export function useGameEvents(view: View | null) {
  const last = useRef<number | null>(null);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [alert, setAlert] = useState<Alert | null>(null);
  const [bursts, setBursts] = useState<Burst[]>([]);
  const [shake, setShake] = useState(0);

  const toast = useCallback((t: Omit<Toast, 'id'>) => {
    const id = ++uid;
    setToasts((a) => [...a.slice(-2), { id, ...t }]);
    setTimeout(() => setToasts((a) => a.filter((x) => x.id !== id)), 3600);
  }, []);
  const burst = useCallback((space: string | undefined, icon: string) => {
    if (!space) return;
    const id = ++uid;
    setBursts((a) => [...a, { id, space, icon }]);
    setTimeout(() => setBursts((a) => a.filter((x) => x.id !== id)), 1300);
  }, []);
  const hurt = useCallback((a: Omit<Alert, 'id'>) => {
    const id = ++uid;
    setAlert({ id, ...a });
    setShake((n) => n + 1);
    setTimeout(() => setAlert((cur) => (cur && cur.id === id ? null : cur)), 3400);
  }, []);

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
          hurt({ icon: '💥', title: `${attacker} hit you!`, sub: 'You are shifted off the road for repairs and lose your next chance.' });
          sfx('crash'); buzz([0, 160, 60, 160, 60, 380]);
        } else if (e.by === me) {
          toast({ icon: '💥', text: `You hit ${victim}! They lose a chance.`, tone: 'good' });
          sfx('thud'); buzz([70]);
        } else {
          toast({ icon: '💥', text: `${attacker} hit ${victim}`, tone: 'info' });
          sfx('thud'); buzz([30]);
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
          hurt({ icon: info.icon, title: `${by} played ${info.name} on you!`, sub: lost ? 'It had no effect.' : YOU_EFFECT[e.card] ?? info.rule });
          sfx('alarm'); buzz([0, 120, 60, 120, 60, 280]);
        } else if (e.by === me) {
          toast({ icon: info.icon, text: `You played ${info.name}${to ? ` on ${to}` : ''}${lost ? ', but it had no effect' : ''}`, tone: lost ? 'bad' : 'good' });
          sfx('whoosh'); buzz([45]);
        } else {
          toast({ icon: info.icon, text: `${by} played ${info.name}${to ? ` on ${to}` : ''}${lost ? ', but it failed' : ''}`, tone: 'info' });
          sfx('whoosh'); buzz([25]);
        }
      } else if (e.type === 'key') {
        if (e.by === me) { toast({ icon: '🗝️', text: 'You found your access key!', tone: 'good' }); sfx('chime'); buzz([40, 40, 90]); }
        else { toast({ icon: '🗝️', text: `${name(e.by)} found their access key`, tone: 'info' }); sfx('tick'); }
      } else if (e.type === 'finish') {
        toast({ icon: '🏆', text: e.text, tone: e.by === me ? 'good' : 'info' });
        sfx('fanfare'); buzz([60, 40, 60, 40, 140]);
      }
    }
  }, [events, view, toast, burst, hurt]);

  const dismiss = useCallback(() => setAlert(null), []);
  return { toasts, alert, bursts, shake, dismiss };
}
