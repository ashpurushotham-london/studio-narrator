import React from "react";
import { interpolate } from "remotion";

const BRICK = "#d8c69f";
const SHADE = "#bfa97c";

/** the castle at the Core: `back` is the golden room seen through the gate, `front` the walls around it */
const GATE_W = 200;
const GATE_H = 240;

export const CastleBack: React.FC<{ x: number; base: number; glow: number }> = ({ x, base, glow }) => (
  <svg width={GATE_W + 40} height={GATE_H + 40} viewBox={`${-GATE_W / 2 - 20} ${-GATE_H - 20} ${GATE_W + 40} ${GATE_H + 40}`} style={{ position: "absolute", left: x - GATE_W / 2 - 20, top: base - GATE_H - 20, overflow: "visible" }}>
    <defs>
      <radialGradient id="room" cx="0.5" cy="0.75" r="0.8">
        <stop offset="0" stopColor="#fff6c9" />
        <stop offset="0.5" stopColor="#ffc857" />
        <stop offset="1" stopColor="#b5651d" />
      </radialGradient>
    </defs>
    <path d={`M${-GATE_W / 2} 0 V${-GATE_H + GATE_W / 2} A${GATE_W / 2} ${GATE_W / 2} 0 0 1 ${GATE_W / 2} ${-GATE_H + GATE_W / 2} V0 Z`} fill="url(#room)" />
    {glow > 0 && <circle cx={0} cy={-GATE_H / 2} r={GATE_H * (0.5 + glow * 3)} fill="#fff6c9" opacity={Math.max(0, 0.85 - glow * 0.5)} />}
  </svg>
);

export const CastleFront: React.FC<{ x: number; base: number; frame: number }> = ({ x, base, frame }) => {
  const flag = (cx: number, top: number, col: string) => {
    const w = Math.sin(frame / 5) * 7;
    return (
      <g>
        <line x1={cx} y1={top} x2={cx} y2={top - 95} stroke="#5b4a2e" strokeWidth={5} />
        <path d={`M${cx} ${top - 95} q30 ${-8 + w} 60 ${w * 0.4} q-30 ${22 - w} -60 ${18}z`} fill={col} />
      </g>
    );
  };
  const tower = (cx: number, h: number, roof: string) => (
    <g>
      <rect x={cx - 80} y={-h} width={160} height={h} fill={BRICK} />
      <rect x={cx - 80} y={-h} width={160} height={h} fill="none" stroke={SHADE} strokeWidth={4} />
      {Array.from({ length: 4 }, (_, i) => <rect key={i} x={cx - 80 + i * 44 + 2} y={-h - 30} width={30} height={34} fill={BRICK} stroke={SHADE} strokeWidth={3} />)}
      <path d={`M${cx - 96} ${-h - 30} L${cx} ${-h - 190} L${cx + 96} ${-h - 30}Z`} fill={roof} />
      <path d={`M${cx - 22} ${-h + 90} v-42 a22 22 0 0 1 44 0 v42z`} fill="#3a4a63" />
      <path d={`M${cx - 22} ${-h + 220} v-42 a22 22 0 0 1 44 0 v42z`} fill="#3a4a63" />
      {flag(cx, -h - 190, "#e5484d")}
    </g>
  );
  return (
    <svg width={1100} height={1000} viewBox="-550 -900 1100 1000" style={{ position: "absolute", left: x - 550, top: base - 900, overflow: "visible" }}>
      {/* the keep behind the wall */}
      <rect x={-130} y={-640} width={260} height={340} fill="#e2d2ad" stroke={SHADE} strokeWidth={4} />
      {Array.from({ length: 5 }, (_, i) => <rect key={i} x={-130 + i * 54} y={-672} width={40} height={36} fill="#e2d2ad" stroke={SHADE} strokeWidth={3} />)}
      <path d="M-150 -672 L0 -820 L150 -672Z" fill="#f59e0b" />
      {flag(0, -820, "#ffd34d")}
      {tower(-330, 520, "#3b82f6")}
      {tower(330, 520, "#3b82f6")}
      {/* the wall, with the gate cut out of it */}
      <path
        fillRule="evenodd"
        d={`M-250 0 V-330 H250 V0 Z M${-GATE_W / 2} 0 V${-GATE_H + GATE_W / 2} A${GATE_W / 2} ${GATE_W / 2} 0 0 1 ${GATE_W / 2} ${-GATE_H + GATE_W / 2} V0 Z`}
        fill={BRICK}
        stroke={SHADE}
        strokeWidth={4}
      />
      {Array.from({ length: 6 }, (_, i) => <rect key={i} x={-250 + i * 84 + 4} y={-362} width={60} height={34} fill={BRICK} stroke={SHADE} strokeWidth={3} />)}
      {[-50, -100, -150, -200, -250, -300].map((y) => <line key={y} x1={-250} y1={y} x2={250} y2={y} stroke={SHADE} strokeWidth={2} opacity={0.5} />)}
      <path d={`M${-GATE_W / 2 - 14} 0 V${-GATE_H + GATE_W / 2} A${GATE_W / 2 + 14} ${GATE_W / 2 + 14} 0 0 1 ${GATE_W / 2 + 14} ${-GATE_H + GATE_W / 2} V0`} fill="none" stroke="#8a6d3b" strokeWidth={14} />
      <rect x={-92} y={-310} width={184} height={54} rx={14} fill="#3b2a20" stroke="#ffd34d" strokeWidth={5} />
      <text x={0} y={-270} textAnchor="middle" fontFamily="Fredoka" fontWeight={700} fontSize={40} fill="#ffd34d" letterSpacing={4}>CORE</text>
    </svg>
  );
};

/** paper confetti falling over the whole frame */
export const Confetti: React.FC<{ frame: number; from: number }> = ({ frame, from }) => {
  const t = (frame - from) / 30;
  if (t < 0) return null;
  const cols = ["#ffd34d", "#ff6b6b", "#4dabf7", "#69db7c", "#da77f2", "#ffa94d", "#ffffff"];
  const pieces = Array.from({ length: 110 }, (_, i) => {
    const a = (i * 9301 + 49297) % 233280;
    const r1 = a / 233280, r2 = ((a * 7) % 233280) / 233280, r3 = ((a * 13) % 233280) / 233280;
    const x0 = r1 * 1080;
    const delay = r2 * 0.7;
    const k = Math.max(0, t - delay);
    const y = -80 + k * (420 + r3 * 360) + 180 * Math.sin(Math.min(k, 0.6) * 5) * 0;
    const x = x0 + Math.sin(k * 3 + i) * 50;
    return <rect key={i} x={x} y={y} width={16} height={26} fill={cols[i % cols.length]} transform={`rotate(${k * (200 + r3 * 400)} ${x} ${y})`} opacity={interpolate(k, [0, 0.1, 4.2, 5], [0, 1, 1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" })} />;
  });
  return <svg width={1080} height={1920} style={{ position: "absolute", left: 0, top: 0 }}>{pieces}</svg>;
};

/** the lake the Core stands in, with a sandy island under the castle and a causeway over the water to the gate */
export const Lake: React.FC<{ x: number; frame: number; shoreY: number; baseY: number }> = ({ x, frame, shoreY, baseY }) => {
  const L = x - 700, R = x + 700, T = 1104;
  return (
    <svg width={1500} height={shoreY - T + 120} viewBox={`${L - 50} ${T - 20} 1500 ${shoreY - T + 120}`} style={{ position: "absolute", left: L - 50, top: T - 20, overflow: "visible" }}>
      <defs>
        <linearGradient id="water" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#2a9df4" />
          <stop offset="1" stopColor="#7fd6ff" />
        </linearGradient>
      </defs>
      {/* sandy shore and the water */}
      <rect x={L - 14} y={T - 14} width={R - L + 28} height={shoreY - T + 28} rx={78} fill="#f3dfa2" />
      <rect x={L} y={T} width={R - L} height={shoreY - T} rx={66} fill="url(#water)" />
      {/* ripples */}
      {Array.from({ length: 26 }, (_, i) => {
        const px = L + 60 + ((i * 197) % (R - L - 120));
        const py = T + 22 + ((i * 53) % (shoreY - T - 44));
        const w = 40 + (i % 4) * 14;
        const drift = Math.sin(frame / 14 + i) * 8;
        return <path key={i} d={`M${px + drift} ${py} q${w / 4} -8 ${w / 2} 0 t${w / 2} 0`} stroke="#fff" strokeWidth={4} fill="none" strokeLinecap="round" opacity={0.55} />;
      })}
      {/* the island */}
      <ellipse cx={x} cy={baseY + 6} rx={450} ry={42} fill="#f3dfa2" />
      <ellipse cx={x} cy={baseY - 2} rx={424} ry={30} fill="#9bdc8a" />
      {/* the causeway: a road over the water, narrower with distance */}
      <path d={`M${x - 74} ${shoreY + 10} L${x - 46} ${baseY} L${x + 46} ${baseY} L${x + 74} ${shoreY + 10} Z`} fill="#4b5a6b" stroke="#f3dfa2" strokeWidth={8} strokeLinejoin="round" />
      {[0.25, 0.5, 0.75].map((k) => (
        <rect key={k} x={x - 4 * (1 - k * 0.4)} y={baseY + (shoreY - baseY) * k} width={8 * (1 - k * 0.4)} height={16} fill="#fff" opacity={0.85} />
      ))}
    </svg>
  );
};
