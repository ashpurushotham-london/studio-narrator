import React, { useId } from "react";

/** The game's own DICE & DRIFT logo (chrome lettering, neon edge, orange "&"), copied from maprollrun/src/HomeArt.tsx so the video matches the game. */
export const DiceDriftLogo: React.FC<{ width?: number }> = ({ width = 600 }) => {
  const id = useId().replace(/:/g, '');
  const chrome = `chrome${id}`, glow = `glow${id}`, track = `track${id}`;
  // each word is drawn three times: a dark outline underneath, a neon edge, and the chrome face on top
  const word = (t: string, x: number, y: number, size: number, len: number, fill: string, key: string) => (
    <g key={key}>
      <text x={x} y={y} fontSize={size} textLength={len} lengthAdjust="spacingAndGlyphs" fill="#0a1430" stroke="#0a1430" strokeWidth="15" strokeLinejoin="round" transform={`translate(0 5)`}>{t}</text>
      <text x={x} y={y} fontSize={size} textLength={len} lengthAdjust="spacingAndGlyphs" fill="none" stroke="#35d3ff" strokeWidth="8" strokeLinejoin="round" filter={`url(#${glow})`}>{t}</text>
      <text x={x} y={y} fontSize={size} textLength={len} lengthAdjust="spacingAndGlyphs" fill={fill} stroke="#0a1430" strokeWidth="2.5" strokeLinejoin="round">{t}</text>
    </g>
  );
  return (
    <svg width={width} height={Math.round((width * 212) / 420)} viewBox="0 0 420 212" role="img" aria-label="Dice and Drift" style={{ overflow: "visible", filter: "drop-shadow(0 10px 18px rgba(0,0,30,.5))" }}>
      <defs>
        <linearGradient id={chrome} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset=".42" stopColor="#d9e4f2" />
          <stop offset=".5" stopColor="#7e92ac" />
          <stop offset=".56" stopColor="#e8f0fa" />
          <stop offset="1" stopColor="#9fb1c9" />
        </linearGradient>
        <linearGradient id={`orange${id}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fff3b0" />
          <stop offset=".5" stopColor="#ffb703" />
          <stop offset="1" stopColor="#ff6a13" />
        </linearGradient>
        <filter id={glow} x="-20%" y="-30%" width="140%" height="160%"><feGaussianBlur stdDeviation="3.2" /></filter>
        <pattern id={track} width="7" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(20)"><rect width="3.2" height="5" fill="#0b1226" /></pattern>
      </defs>
      {/* tyre marks swirling behind the words */}
      <g opacity=".55" fill="none">
        <path d="M6 150 C 40 20, 250 -18, 410 62" stroke={`url(#${track})`} strokeWidth="14" strokeLinecap="round" />
        <path d="M0 176 C 30 54, 270 4, 416 98" stroke={`url(#${track})`} strokeWidth="9" strokeLinecap="round" />
      </g>
      <g fontFamily="'Arial Black','Avenir Next Heavy','Helvetica Neue',Impact,sans-serif" fontWeight="900" fontStyle="italic" transform="skewX(-9) translate(18 0)">
        {word('DICE', 6, 98, 104, 268, `url(#${chrome})`, 'a')}
        {word('&', 290, 94, 82, 78, `url(#orange${id})`, 'b')}
        {word('DRIFT', 14, 196, 104, 376, `url(#${chrome})`, 'c')}
      </g>
      {/* sparks */}
      <g fill="#ffb703">
        <circle cx="402" cy="168" r="2.4" /><circle cx="388" cy="182" r="1.8" /><circle cx="14" cy="38" r="2" /><circle cx="30" cy="22" r="1.5" />
      </g>
    </svg>
  );
};
