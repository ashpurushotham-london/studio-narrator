import { useLayoutEffect, useRef } from 'react';
import { CARDS } from './shared/cards';
import type { Flight } from './useGameEvents';

const centre = (el: Element | null) => {
  if (!el) return null;
  const r = el.getBoundingClientRect();
  return r.width || r.height ? { x: r.left + r.width / 2, y: r.top + r.height / 2, top: r.top } : null;
};

function Flying({ f, youId }: { f: Flight; youId: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || typeof el.animate !== 'function') return;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) { el.style.display = 'none'; return; }
    const board = document.querySelector('svg.board');
    const to = centre(document.querySelector(`[data-pid="${f.to ?? f.by}"]`)) ?? centre(board);
    // your own cards leave your hand; everyone else's arrive from the top of the board
    const bar = centre(document.querySelector('[data-testid=hand]'));
    const top = board ? board.getBoundingClientRect() : null;
    const from = f.by === youId ? bar : top ? { x: top.left + top.width / 2, y: top.top + 16, top: top.top } : null;
    if (!from || !to) { el.style.display = 'none'; return; }
    const w = el.offsetWidth, h = el.offsetHeight;
    const at = (p: { x: number; y: number }, scale: number, rot: number, o = 1) => ({ transform: `translate(${p.x - w / 2}px, ${p.y - h / 2}px) scale(${scale}) rotate(${rot}deg)`, opacity: o });
    const mid = { x: (from.x + to.x) / 2, y: Math.min(from.y, to.y) - 70 };
    const anim = el.animate([at(from, 1, -8), at(mid, 1.35, 6), at(to, 0.55, 18, 0.15)], { duration: 700, easing: 'cubic-bezier(.4,.1,.3,1)', fill: 'both' });
    return () => anim.cancel();
  }, [f, youId]);
  const info = CARDS[f.card];
  return (
    <div ref={ref} className="flycard" style={{ transform: 'translate(-200px, -200px)' }} aria-hidden>
      <span className="ico">{info.icon}</span><span className="cn">{info.short}</span>
    </div>
  );
}

/** Cards fly from the hand (or from the top of the board, for other players) to the piece they land on. */
export function CardFly({ flights, youId }: { flights: Flight[]; youId: string }) {
  return <>{flights.map((f) => <Flying key={f.id} f={f} youId={youId} />)}</>;
}
