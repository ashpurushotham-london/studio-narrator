import React from "react";
import { useCurrentFrame } from "remotion";
import { C, rng } from "./theme";

const X0 = -800; // the backdrop is drawn wider than the frame so a zoom-out never shows its edge
const X1 = 1880;
const TILE = 1080;

const mod = (a: number, n: number) => ((a % n) + n) % n;

/** repeat a drawing every `tile` px, scrolled by camX * parallax */
const Layer: React.FC<{ camX: number; p: number; tile?: number; children: (k: number) => React.ReactNode }> = ({ camX, p, tile = TILE, children }) => {
  const off = -mod(camX * p, tile);
  const n = Math.ceil((X1 - X0) / tile) + 2;
  const first = Math.floor(X0 / tile) - 1;
  return (
    <>
      {Array.from({ length: n }, (_, i) => (
        <g key={i} transform={`translate(${off + (first + i) * tile} 0)`}>{children(first + i)}</g>
      ))}
    </>
  );
};

const PALETTE = ["#ff6b6b", "#ffd34d", "#4dabf7", "#69db7c", "#da77f2", "#ffa94d", "#f783ac", "#ffffff"];

const Stand: React.FC<{ frame: number }> = ({ frame }) => {
  const r = rng(11);
  const rows = [770, 830, 890, 950];
  const heads: React.ReactNode[] = [];
  rows.forEach((y, ri) => {
    for (let i = 0; i < 26; i++) {
      const x = 20 + i * 41 + (ri % 2) * 20 + r() * 8;
      const col = PALETTE[Math.floor(r() * PALETTE.length)];
      const wave = r() < 0.28;
      const ph = r() * 6;
      heads.push(
        <g key={`${ri}-${i}`}>
          <rect x={x - 11} y={y + 10} width={22} height={30} rx={9} fill={col} />
          <circle cx={x} cy={y} r={11} fill={r() < 0.5 ? "#ffdc5d" : "#e8b48a"} />
          <path d={`M${x - 11} ${y - 2} a11 11 0 0 1 22 0 z`} fill={["#3b2a20", "#222", "#8a5a2b", "#d6a756"][Math.floor(r() * 4)]} />
          {wave && (
            <line x1={x + 8} y1={y + 16} x2={x + 14 + Math.sin(frame / 4 + ph) * 8} y2={y - 14 - Math.abs(Math.sin(frame / 4 + ph)) * 8} stroke="#ffdc5d" strokeWidth={6} strokeLinecap="round" />
          )}
        </g>,
      );
    }
  });
  return (
    <g>
      <rect x={0} y={700} width={TILE} height={330} fill="#42566b" />
      {rows.map((y, i) => (
        <rect key={i} x={0} y={y + 30} width={TILE} height={30} fill={["#e5484d", "#3b82f6", "#f5a524", "#22c55e"][i]} opacity={0.9} />
      ))}
      {heads}
      {/* roof */}
      <rect x={0} y={668} width={TILE} height={44} fill="#f1f5f9" />
      {Array.from({ length: 14 }, (_, i) => (
        <rect key={i} x={i * 80} y={668} width={40} height={44} fill={i % 2 ? "#e5484d" : "#ffffff"} />
      ))}
      <rect x={0} y={708} width={TILE} height={8} fill="#1d2f40" />
      {[60, 540, 1020].map((x) => <rect key={x} x={x - 7} y={716} width={14} height={310} fill="#2c3e50" />)}
    </g>
  );
};

export const Backdrop: React.FC<{ camX: number }> = ({ camX }) => {
  const frame = useCurrentFrame();
  const r = rng(5);
  const clouds = Array.from({ length: 5 }, () => ({ x: r() * 1500, y: 240 + r() * 380, s: 0.7 + r() * 0.9 }));
  const trees = Array.from({ length: 7 }, () => ({ x: r() * 1500, s: 0.8 + r() * 0.7 }));
  const bushes = Array.from({ length: 9 }, () => ({ x: r() * 1500, s: 0.7 + r() * 1 }));
  return (
    <svg width={X1 - X0} height={4700} viewBox={`${X0} -1400 ${X1 - X0} 4700`} style={{ position: "absolute", left: X0, top: -1400 }}>
      <defs>
        <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={C.skyTop} />
          <stop offset="1" stopColor={C.skyLow} />
        </linearGradient>
        <radialGradient id="sun" cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor="#fff7c2" stopOpacity="1" />
          <stop offset="0.35" stopColor="#ffe98a" stopOpacity="0.55" />
          <stop offset="1" stopColor="#ffe98a" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="road" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#566678" />
          <stop offset="1" stopColor="#36424f" />
        </linearGradient>
        <linearGradient id="grass" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#64c977" />
          <stop offset="1" stopColor="#3f9c57" />
        </linearGradient>
      </defs>
      <rect x={X0} y={-1400} width={X1 - X0} height={2500} fill="url(#sky)" />
      <circle cx={820 - camX * 0.02} cy={500} r={300} fill="url(#sun)" />
      <Layer camX={camX} p={0.07} tile={1500}>
        {() => clouds.map((c, i) => (
          <g key={i} transform={`translate(${c.x + frame * 0.25} ${c.y}) scale(${c.s})`} fill="#fff" opacity={0.92}>
            <ellipse cx={0} cy={0} rx={110} ry={34} />
            <ellipse cx={-50} cy={-22} rx={60} ry={34} />
            <ellipse cx={30} cy={-34} rx={70} ry={40} />
          </g>
        ))}
      </Layer>
      <Layer camX={camX} p={0.14}>
        {() => <path d="M0 940 Q140 840 300 900 T620 880 T900 910 T1080 880 V1100 H0 Z" fill="#8fd69a" />}
      </Layer>
      <Layer camX={camX} p={0.28} tile={1500}>
        {() => (
          <g>
            <path d="M0 990 Q200 910 420 960 T820 950 T1200 940 T1500 960 V1100 H0 Z" fill="#6fc884" />
            {trees.map((t, i) => (
              <g key={i} transform={`translate(${t.x} 965) scale(${t.s})`}>
                <rect x={-5} y={-40} width={10} height={44} fill="#7a5a3a" />
                <circle cx={0} cy={-62} r={34} fill="#3fa65b" />
                <circle cx={-16} cy={-48} r={22} fill="#48b868" />
              </g>
            ))}
          </g>
        )}
      </Layer>
      <Layer camX={camX} p={0.55}>{() => <Stand frame={frame} />}</Layer>
      {/* sponsor boards */}
      <Layer camX={camX} p={0.85}>
        {() => (
          <g>
            <rect x={0} y={1030} width={TILE} height={64} fill="#1d2f40" />
            {Array.from({ length: 6 }, (_, i) => (
              <g key={i}>
                <rect x={i * 180 + 6} y={1036} width={168} height={52} rx={8} fill={["#e5484d", "#3b82f6", "#f5a524", "#22c55e", "#a855f7", "#14b8a6"][i]} />
                <text x={i * 180 + 90} y={1074} textAnchor="middle" fontFamily="Fredoka, sans-serif" fontWeight={700} fontSize={32} fill="#fff">{["DICE", "DRIFT", "ROLL", "CORE", "KEY", "RACE"][i]}</text>
              </g>
            ))}
          </g>
        )}
      </Layer>
      <rect x={X0} y={1094} width={X1 - X0} height={30} fill="#7ad48b" />
      {/* the track */}
      <rect x={X0} y={1118} width={X1 - X0} height={390} fill="url(#road)" />
      <Layer camX={camX} p={1} tile={160}>
        {() => (
          <g>
            <rect x={0} y={1108} width={80} height={16} fill="#e5484d" />
            <rect x={80} y={1108} width={80} height={16} fill="#fff" />
            <rect x={0} y={1500} width={80} height={16} fill="#e5484d" />
            <rect x={80} y={1500} width={80} height={16} fill="#fff" />
            <rect x={20} y={1318} width={90} height={9} rx={4} fill="#fff" opacity={0.85} />
          </g>
        )}
      </Layer>
      <rect x={X0} y={1124} width={X1 - X0} height={5} fill="#fff" opacity={0.6} />
      <rect x={X0} y={1496} width={X1 - X0} height={5} fill="#fff" opacity={0.6} />
      {/* foreground */}
      <rect x={X0} y={1516} width={X1 - X0} height={2200} fill="url(#grass)" />
      <Layer camX={camX} p={1.25} tile={1500}>
        {() => bushes.map((b, i) => (
          <g key={i} transform={`translate(${b.x} ${1600 + (i % 3) * 40}) scale(${b.s})`}>
            <ellipse cx={0} cy={0} rx={62} ry={40} fill="#2f8f4a" />
            <ellipse cx={-28} cy={-12} rx={38} ry={28} fill="#3aa85a" />
            <ellipse cx={30} cy={-8} rx={34} ry={26} fill="#3aa85a" />
          </g>
        ))}
      </Layer>
    </svg>
  );
};
