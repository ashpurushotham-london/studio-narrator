import { memo, useMemo } from 'react';
import busSvg from './assets/icons/bus.svg?raw';
import carSvg from './assets/icons/car.svg?raw';
import manSvg from './assets/icons/walker-man.svg?raw';
import womanSvg from './assets/icons/walker-woman.svg?raw';

type T = 'H' | 'C' | 'B';

const mix = (hex: string, to: number, k: number) => {
  const n = parseInt(hex.slice(1), 16);
  const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => Math.round(v + (to - v) * k));
  return '#' + ch.map((v) => v.toString(16).padStart(2, '0')).join('');
};
const lighter = (hex: string, k = 0.3) => mix(hex, 255, k);
const darker = (hex: string, k = 0.28) => mix(hex, 0, k);

/** Which colours in each picture are the "body", and how they map onto a player's colour (main, light or dark shade). */
const BODY: Record<string, [string, 'main' | 'light' | 'lighter' | 'dark' | 'darker'][]> = {
  bus: [['#6ba4ab', 'main'], ['#3e717a', 'dark']],
  car: [['#D2555A', 'main'], ['#FF6464', 'light'], ['#FF8B8B', 'lighter']],
  man: [['#FA743E', 'main'], ['#DD551F', 'dark'], ['#C63900', 'darker']],
  woman: [['#DD2E44', 'main'], ['#BE1931', 'dark'], ['#A0041E', 'darker']],
};
const SRC: Record<string, string> = { bus: busSvg, car: carSvg, man: manSvg, woman: womanSvg };
const FACES_LEFT: Record<string, boolean> = { bus: true, car: false, man: false, woman: false };

const parsed = Object.fromEntries(Object.entries(SRC).map(([k, raw]) => {
  const m = /<svg[^>]*viewBox="([^"]+)"[^>]*>([\s\S]*)<\/svg>/i.exec(raw)!;
  return [k, { box: m[1], inner: m[2].replace(/<!--[\s\S]*?-->/g, '') }];
}));

export const iconKey = (t: T, seat: number) => (t === 'C' ? 'car' : t === 'B' ? 'bus' : seat % 2 ? 'woman' : 'man');
export const iconFacesLeft = (t: T, seat: number) => FACES_LEFT[iconKey(t, seat)];

/** The picture of a transport, with its body painted in the player's colour. Works inside the board (give x, y, size) and in the page. */
export const TransportIcon = memo(function TransportIcon({ t, seat, tint, size, x, y, className, style }: { t: T; seat: number; tint: string; size: number; x?: number; y?: number; className?: string; style?: React.CSSProperties }) {
  const k = iconKey(t, seat);
  const html = useMemo(() => {
    let inner = parsed[k].inner;
    for (const [from, role] of BODY[k]) {
      const to = role === 'main' ? tint : role === 'light' ? lighter(tint, 0.22) : role === 'lighter' ? lighter(tint, 0.42) : role === 'dark' ? darker(tint, 0.22) : darker(tint, 0.42);
      inner = inner.replace(new RegExp(from, 'gi'), to);
    }
    return inner;
  }, [k, tint]);
  return <svg viewBox={parsed[k].box} width={size} height={size} x={x} y={y} className={className} style={style} aria-hidden dangerouslySetInnerHTML={{ __html: html }} />;
});
