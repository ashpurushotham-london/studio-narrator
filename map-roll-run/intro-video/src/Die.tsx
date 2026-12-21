import React from "react";

const PIPS: Record<number, [number, number][]> = {
  1: [[0, 0]],
  2: [[-1, -1], [1, 1]],
  3: [[-1, -1], [0, 0], [1, 1]],
  4: [[-1, -1], [1, -1], [-1, 1], [1, 1]],
  5: [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]],
  6: [[-1, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [1, 1]],
};

export const Die: React.FC<{ n: number; size?: number; rotate?: number; glow?: number }> = ({ n, size = 150, rotate = 0, glow = 0 }) => (
  <svg width={size} height={size} viewBox="-50 -50 100 100" style={{ overflow: "visible", rotate: `${rotate}deg`, filter: glow ? `drop-shadow(0 0 ${22 * glow}px #ffd34d)` : "drop-shadow(0 8px 6px rgba(0,0,0,.3))" }}>
    <rect x={-44} y={-44} width={88} height={88} rx={20} fill="#fff" stroke="#17303f" strokeWidth={5} />
    {PIPS[n].map(([x, y], i) => <circle key={i} cx={x * 22} cy={y * 22} r={9} fill={n === 1 ? "#e5484d" : "#17303f"} />)}
  </svg>
);
