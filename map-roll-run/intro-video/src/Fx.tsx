import React from "react";
import { interpolate } from "remotion";
import { rng } from "./theme";

const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;

/** a ring of sparks: `t` seconds since it went off */
export const Burst: React.FC<{ x: number; y: number; t: number; color?: string; size?: number; n?: number; life?: number }> = ({ x, y, t, color = "#ffd34d", size = 120, n = 10, life = 0.7 }) => {
  if (t < 0 || t > life) return null;
  const k = t / life;
  const r = rng(Math.round(x + y));
  return (
    <svg width={size * 3} height={size * 3} style={{ position: "absolute", left: x - size * 1.5, top: y - size * 1.5, overflow: "visible", opacity: 1 - k * k }}>
      <g transform={`translate(${size * 1.5} ${size * 1.5})`}>
        <circle r={size * (0.3 + k * 0.9)} fill="none" stroke={color} strokeWidth={14 * (1 - k)} />
        {Array.from({ length: n }, (_, i) => {
          const a = (i / n) * Math.PI * 2 + r() * 0.4;
          const d1 = size * (0.45 + k * 0.9), d2 = size * (0.7 + k * 1.2);
          return <line key={i} x1={Math.cos(a) * d1} y1={Math.sin(a) * d1} x2={Math.cos(a) * d2} y2={Math.sin(a) * d2} stroke={color} strokeWidth={10 * (1 - k) + 2} strokeLinecap="round" />;
        })}
      </g>
    </svg>
  );
};

/** white streaks behind something that moves fast */
export const SpeedLines: React.FC<{ x: number; y: number; amount: number; frame: number; len?: number; dir?: 1 | -1 }> = ({ x, y, amount, frame, len = 260, dir = 1 }) => {
  if (amount <= 0.02) return null;
  const r = rng(9);
  return (
    <svg width={len * 2} height={260} style={{ position: "absolute", left: dir === 1 ? x - len * 2 : x, top: y - 220, overflow: "visible", opacity: Math.min(1, amount) }}>
      {Array.from({ length: 7 }, (_, i) => {
        const yy = 20 + r() * 200;
        const l = len * (0.5 + r() * 0.5);
        const off = ((frame * (14 + r() * 14) + r() * 400) % (len * 2 + l)) - l;
        return <line key={i} x1={dir === 1 ? len * 2 - off - l : off} y1={yy} x2={dir === 1 ? len * 2 - off : off + l} y2={yy} stroke="#fff" strokeWidth={5} strokeLinecap="round" opacity={0.65} />;
      })}
    </svg>
  );
};

/** dust puffs kicked up behind a vehicle's wheels */
export const Dust: React.FC<{ x: number; y: number; frame: number; amount: number }> = ({ x, y, frame, amount }) => {
  if (amount <= 0.02) return null;
  return (
    <svg width={400} height={200} style={{ position: "absolute", left: x - 400, top: y - 120, overflow: "visible" }}>
      {Array.from({ length: 8 }, (_, i) => {
        const age = ((frame + i * 4) % 32) / 32;
        return <circle key={i} cx={400 - age * 260 + (i % 3) * 8} cy={110 - age * 50 - (i % 2) * 12} r={(14 + age * 34) * amount} fill="#efe6d4" opacity={(1 - age) * 0.55 * amount} />;
      })}
    </svg>
  );
};

/** "GO!" style pop-in text */
export const Pop: React.FC<{ text: string; t: number; y: number; color?: string; size?: number }> = ({ text, t, y, color = "#ffd34d", size = 230 }) => {
  if (t < 0) return null;
  const s = interpolate(t, [0, 0.14, 0.28], [0.3, 1.25, 1], clamp);
  const o = interpolate(t, [0, 0.05, 0.9, 1.1], [0, 1, 1, 0], clamp);
  return (
    <div style={{ position: "absolute", left: 0, right: 0, top: y, textAlign: "center", fontFamily: "Fredoka", fontWeight: 700, fontSize: size, color, scale: String(s), opacity: o, WebkitTextStroke: "10px #17303f", paintOrder: "stroke fill", textShadow: "0 12px 0 rgba(23,48,63,.45)", rotate: "-4deg" }}>{text}</div>
  );
};

/** a player's own map: a little board with their route drawn on it */
const ROUTES: Record<string, string> = {
  shortcut: "M125 174 V134 H188 V95 H146",
  ring: "M125 174 H176 Q234 174 234 118 V72 Q234 16 176 16 H125 V78",
  portal: "M125 174 H70 Q16 174 16 120 V80 Q16 40 56 40 L100 40 V80 H112",
};
export const MapBubble: React.FC<{ x: number; y: number; t: number; color: string; route: keyof typeof ROUTES; tilt?: number; scale?: number; tail?: number }> = ({ x, y, t, color, route, tilt = -4, scale = 1, tail = 60 }) => {
  if (t < 0) return null;
  const s = interpolate(t, [0, 0.12, 0.24], [0, 1.18, 1], clamp);
  const draw = interpolate(t, [0.35, 1.9], [0, 1], { ...clamp, extrapolateRight: "clamp" });
  const pulse = 1 + Math.sin(t * 8) * 0.07;
  const float = Math.sin(t * 3) * 6;
  return (
    <svg width={290} height={260} viewBox="-20 -20 290 260" style={{ position: "absolute", left: x - 145, top: y - 220 + float, overflow: "visible", scale: String(s * scale), rotate: `${tilt}deg`, transformOrigin: "50% 92%" }}>
      <path d={`M${125 - 18} 188 L125 ${188 + tail} L${125 + 18} 188 Z`} fill="#fff7dc" stroke="#c9a96b" strokeWidth={6} strokeLinejoin="round" />
      <rect x={-8} y={-8} width={266} height={198} rx={30} fill="#fff7dc" stroke="#c9a96b" strokeWidth={8} />
      <rect x={16} y={16} width={218} height={158} rx={54} fill="#7fd08f" stroke="#58708a" strokeWidth={10} />
      <rect x={62} y={56} width={126} height={78} rx={30} fill="#e9d7a1" stroke="#98a9b7" strokeWidth={5} />
      <g stroke="#e9d7a1" strokeWidth={4}>
        <path d="M125 16 V78 M125 134 V174 M16 95 H105 M146 95 H234" />
      </g>
      <g transform={`translate(125 95) scale(${pulse})`}>
        <rect x={-21} y={-17} width={42} height={34} rx={11} fill="#ffd34d" stroke="#b8860b" strokeWidth={3} />
        <path d="M-10 6 V-4 L-5 0 L0 -7 L5 0 L10 -4 V6 Z" fill="#b8860b" />
      </g>
      <circle cx={176} cy={16} r={11} fill="#fff" stroke="#b8860b" strokeWidth={4} />
      <circle cx={16} cy={118} r={11} fill="#fff" stroke="#b8860b" strokeWidth={4} />
      <path d={ROUTES[route]} pathLength={1} fill="none" stroke="#fff" strokeWidth={13} strokeLinecap="round" strokeLinejoin="round" strokeDasharray={`${draw} 1`} opacity={0.9} />
      <path d={ROUTES[route]} pathLength={1} fill="none" stroke={color} strokeWidth={8} strokeLinecap="round" strokeLinejoin="round" strokeDasharray={`${draw} 1`} />
      <circle cx={125} cy={174} r={10} fill={color} stroke="#fff" strokeWidth={4} />
    </svg>
  );
};

/** the Rain Pain card, as in the game: purple, a white oval with a rain cloud, the value at the top left */
export const RainCard: React.FC<{ w?: number; glow?: number }> = ({ w = 150, glow = 0 }) => {
  const h = w * 1.45;
  return (
    <svg width={w} height={h} viewBox="0 0 150 218" style={{ overflow: "visible", filter: glow ? `drop-shadow(0 0 ${14 * glow}px #e9d5ff)` : "drop-shadow(0 6px 6px rgba(0,0,0,.3))" }}>
      <rect x={3} y={3} width={144} height={212} rx={20} fill="#8b5cf6" stroke="#fff" strokeWidth={7} />
      <text x={17} y={46} fontFamily="Fredoka" fontWeight={700} fontSize={36} fill="#fff" stroke="#4c1d95" strokeWidth={3} paintOrder="stroke">1/2</text>
      <ellipse cx={75} cy={108} rx={50} ry={58} fill="#fff" />
      <g transform="translate(75 100)">
        <path d="M-30 12 a16 16 0 0 1 4 -31 a22 22 0 0 1 42 -6 a17 17 0 0 1 14 37 z" fill="#8b5cf6" />
        {[-18, 0, 18].map((x, i) => <path key={i} d={`M${x} 22 l-5 14`} stroke="#6d28d9" strokeWidth={5} strokeLinecap="round" />)}
      </g>
      <rect x={20} y={168} width={110} height={32} rx={16} fill="#4c1d95" />
      <text x={75} y={192} textAnchor="middle" fontFamily="Fredoka" fontWeight={700} fontSize={22} fill="#fff">Rain Pain</text>
    </svg>
  );
};

/** a rain cloud with rain falling out of it */
export const RainCloud: React.FC<{ x: number; y: number; t: number; w?: number; drop?: number }> = ({ x, y, t, w = 460, drop = 340 }) => {
  if (t < 0) return null;
  const grow = interpolate(t, [0, 0.7], [0, 1], { ...clamp, extrapolateRight: "clamp" });
  const r = rng(21);
  const flash = Math.max(0, Math.sin(t * 7)) ** 18;
  return (
    <svg width={w * 1.4} height={drop + 200} viewBox={`${-w * 0.7} -150 ${w * 1.4} ${drop + 200}`} style={{ position: "absolute", left: x - w * 0.7, top: y - 150, overflow: "visible", opacity: grow }}>
      {Array.from({ length: 34 }, (_, i) => {
        const dx = (r() - 0.5) * w * 0.8;
        const sp = 0.7 + r() * 0.5;
        const k = (t * sp + r()) % 1;
        return <line key={i} x1={dx - k * 26} y1={k * drop} x2={dx - k * 26 - 10} y2={k * drop + 38} stroke="#bfe3ff" strokeWidth={5} strokeLinecap="round" opacity={Math.min(1, grow * 1.2) * (k < 0.9 ? 0.85 : 0.2)} />;
      })}
      <g transform={`scale(${0.4 + grow * 0.6})`} fill="#6b7a99">
        <ellipse cx={0} cy={0} rx={w * 0.42} ry={56} />
        <ellipse cx={-w * 0.2} cy={-34} rx={w * 0.22} ry={52} />
        <ellipse cx={w * 0.12} cy={-56} rx={w * 0.26} ry={60} />
        <ellipse cx={w * 0.3} cy={-12} rx={w * 0.17} ry={42} />
        <ellipse cx={0} cy={12} rx={w * 0.4} ry={34} fill="#56648a" />
        {flash > 0.1 && <ellipse cx={0} cy={-10} rx={w * 0.45} ry={80} fill="#fff" opacity={flash * 0.5} />}
      </g>
    </svg>
  );
};

/** smoke rising from a damaged vehicle */
export const Smoke: React.FC<{ x: number; y: number; frame: number; amount?: number }> = ({ x, y, frame, amount = 1 }) => (
  <svg width={300} height={400} style={{ position: "absolute", left: x - 150, top: y - 400, overflow: "visible" }}>
    {Array.from({ length: 9 }, (_, i) => {
      const age = ((frame + i * 6) % 54) / 54;
      return <circle key={i} cx={150 + Math.sin(age * 6 + i) * 24 + age * 30} cy={400 - age * 330} r={(18 + age * 50) * amount} fill="#6f7782" opacity={(1 - age) * 0.7 * amount} />;
    })}
  </svg>
);

/** the small orange "in repair" tag with a drawn wrench */
export const RepairTag: React.FC<{ x: number; y: number; t: number }> = ({ x, y, t }) => {
  if (t < 0) return null;
  const s = interpolate(t, [0, 0.12, 0.24], [0, 1.2, 1], clamp);
  return (
    <div style={{ position: "absolute", left: x - 210, top: y - 40, width: 420, display: "flex", justifyContent: "center", scale: String(s) }}>
      <div style={{ display: "flex", alignItems: "center", gap: 14, background: "#f59e0b", border: "6px solid #fff", borderRadius: 999, padding: "10px 30px 10px 22px", fontFamily: "Fredoka", fontWeight: 700, fontSize: 46, color: "#17303f", boxShadow: "0 8px 0 rgba(0,0,0,.25)" }}>
        <svg width={44} height={44} viewBox="0 0 24 24" fill="none" stroke="#17303f" strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round">
          <path d="M14.7 6.3a4 4 0 0 0 5 5L11 20a2.1 2.1 0 0 1-3-3l8.7-8.7z" transform="rotate(0)" />
          <path d="M18 3l-3 3 3 3 3-3z" />
        </svg>
        Misses a turn
      </div>
    </div>
  );
};
