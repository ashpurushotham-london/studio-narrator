import { memo, useMemo } from 'react';
import badgeSvg from './assets/icons/home-icon.svg?raw';
import houseSvg from './assets/icons/home.svg?raw';

const parse = (raw: string) => {
  const m = /<svg[^>]*viewBox="([^"]+)"[^>]*>([\s\S]*)<\/svg>/i.exec(raw)!;
  return { box: m[1], inner: m[2].replace(/<!--[\s\S]*?-->/g, '') };
};
const BADGE = parse(badgeSvg);
const HOUSE = parse(houseSvg);

/**
 * A home marker painted in a player's colour. Your own home is the round badge with a white house (home-icon.svg);
 * everyone else's is the plain house (home.svg), edged in white so it reads on any ground.
 */
export const HomeIcon = memo(function HomeIcon({ mine, tint, size, x, y }: { mine: boolean; tint: string; size: number; x?: number; y?: number }) {
  const html = useMemo(() => {
    if (mine) return BADGE.inner.replace(/fill="#3876F2"/gi, `fill="${tint}" stroke="#ffffff" stroke-width="34"`);
    return HOUSE.inner
      .replace(/<rect[^>]*\/>/i, '') // the white backing square
      .replace(/fill="#323232"/gi, `fill="${tint}" stroke="#ffffff" stroke-width="2.6" stroke-linejoin="round" paint-order="stroke"`);
  }, [mine, tint]);
  const box = mine ? BADGE.box : HOUSE.box;
  return <svg viewBox={box} width={size} height={size} x={x} y={y} aria-hidden dangerouslySetInnerHTML={{ __html: html }} />;
});
