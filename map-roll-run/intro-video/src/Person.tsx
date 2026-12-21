import React from "react";

export type Pose = "stand" | "walk" | "run" | "shake" | "map";

type Limb = { a: number; b: number };
const rad = (d: number) => (d * Math.PI) / 180;
const pt = (ox: number, oy: number, l1: number, l2: number, a1: number, a2: number) => {
  const x1 = ox + l1 * Math.sin(rad(a1));
  const y1 = oy + l1 * Math.cos(rad(a1));
  return { x1, y1, x2: x1 + l2 * Math.sin(rad(a2)), y2: y1 + l2 * Math.cos(rad(a2)) };
};

const shade = (hex: string, k: number) => {
  const n = parseInt(hex.slice(1), 16);
  const f = (v: number) => Math.max(0, Math.min(255, Math.round(v * k)));
  return `#${[(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => f(v).toString(16).padStart(2, "0")).join("")}`;
};

function angles(pose: Pose, t: number, shake: number) {
  const s = Math.sin, c = Math.cos;
  let legL: Limb = { a: 0, b: 0 }, legR: Limb = { a: 0, b: 0 }, armL: Limb = { a: 0, b: 0 }, armR: Limb = { a: 0, b: 0 };
  let lean = 0, bob = 0;
  if (pose === "stand") {
    bob = s(t * 2.2) * 1.2;
    armL = { a: 5 + s(t * 1.7) * 3, b: 8 };
    armR = { a: -3 + s(t * 1.9) * 3, b: 10 };
    legL = { a: 3, b: 0 };
    legR = { a: -3, b: 0 };
  } else if (pose === "run" || pose === "walk") {
    const run = pose === "run";
    const ph = 2 * Math.PI * (run ? 2.7 : 1.5) * t;
    const amp = run ? 48 : 26;
    const leg = (p: number): Limb => ({ a: amp * s(p), b: (run ? 14 : 6) + (run ? 62 : 28) * Math.max(0, c(p)) });
    const arm = (p: number): Limb => ({ a: -(run ? 55 : 22) * s(p), b: run ? 88 : 20 });
    legR = leg(ph);
    legL = leg(ph + Math.PI);
    armR = arm(ph);
    armL = arm(ph + Math.PI);
    lean = run ? 9 : 2;
    bob = -Math.abs(s(ph)) * (run ? 6 : 2);
  } else if (pose === "shake") {
    const pump = s(t * 9) * 7 * shake;
    armR = { a: 80 + pump, b: 6 };
    armL = { a: 6, b: 10 };
    legL = { a: 4, b: 0 };
    legR = { a: -4, b: 0 };
    lean = 4;
    bob = s(t * 2.2) * 1.2;
  } else if (pose === "map") {
    // both hands hold a map out in front, the legs keep running
    const ph = 2 * Math.PI * 2.7 * t;
    const leg = (p: number): Limb => ({ a: 48 * s(p), b: 14 + 62 * Math.max(0, c(p)) });
    legR = leg(ph);
    legL = leg(ph + Math.PI);
    armR = { a: 52, b: 42 };
    armL = { a: 46, b: 44 };
    lean = 9;
    bob = -Math.abs(s(ph)) * 6;
  }
  return { legL, legR, armL, armR, lean, bob };
}

export const Person: React.FC<{
  x: number; // feet, centre
  y: number; // feet
  h?: number;
  facing?: 1 | -1;
  pose: Pose;
  t: number; // seconds of this person's own clock
  shake?: number; // handshake strength 0..1
  shirt: string;
  shorts?: string;
  skin?: string;
  hair?: string;
  pony?: boolean;
  opacity?: number;
  smile?: boolean;
}> = ({ x, y, h = 280, facing = 1, pose, t, shake = 1, shirt, shorts = "#2d3a4f", skin = "#ffdc5d", hair = "#4a3022", pony = false, opacity = 1, smile = true }) => {
  const w = (h * 120) / 220;
  const { legL, legR, armL, armR, lean, bob } = angles(pose, t, shake);
  const hip = { x: 60, y: 114 };
  const sh = { x: 60, y: 68 };
  const leg = (l: Limb, far: boolean) => {
    const p = pt(hip.x, hip.y, 46, 46, l.a, l.a - l.b);
    const k = far ? 0.78 : 1;
    return (
      <g>
        <path d={`M${hip.x} ${hip.y} L${p.x1} ${p.y1}`} stroke={shade(shorts, k)} strokeWidth={21} strokeLinecap="round" fill="none" />
        <path d={`M${p.x1} ${p.y1} L${p.x2} ${p.y2}`} stroke={shade(skin, k)} strokeWidth={14} strokeLinecap="round" fill="none" />
        <ellipse cx={p.x2 + 4} cy={p.y2 + 2} rx={14} ry={8} fill={shade("#f8fafc", k)} transform={`rotate(${-(l.a - l.b) + 90 - 90} ${p.x2} ${p.y2})`} />
      </g>
    );
  };
  const arm = (l: Limb, far: boolean) => {
    const p = pt(sh.x, sh.y, 32, 30, l.a, l.a + l.b);
    const k = far ? 0.78 : 1;
    return (
      <g>
        <path d={`M${sh.x} ${sh.y} L${p.x1} ${p.y1}`} stroke={shade(shirt, k)} strokeWidth={15} strokeLinecap="round" fill="none" />
        <path d={`M${p.x1} ${p.y1} L${p.x2} ${p.y2}`} stroke={shade(skin, k)} strokeWidth={11} strokeLinecap="round" fill="none" />
        <circle cx={p.x2} cy={p.y2} r={7} fill={shade(skin, k)} />
      </g>
    );
  };
  const handR = pt(sh.x, sh.y, 32, 30, armR.a, armR.a + armR.b);
  return (
    <svg
      viewBox="0 0 120 220"
      width={w}
      height={h}
      style={{ position: "absolute", left: x - w / 2, top: y - h, overflow: "visible", opacity, scale: `${facing} 1` }}
    >
      <ellipse cx={60} cy={212} rx={34} ry={6} fill="#000" opacity={0.18} />
      <g transform={`translate(0 ${bob})`}>
        <g transform={`rotate(${lean} ${hip.x} ${hip.y})`}>
          {arm(armL, true)}
          {leg(legL, true)}
          <path d={`M${sh.x} ${sh.y} L${hip.x} ${hip.y - 4}`} stroke={shirt} strokeWidth={42} strokeLinecap="round" fill="none" />
          <rect x={38} y={102} width={44} height={24} rx={10} fill={shorts} />
          {leg(legR, false)}
          {/* head */}
          {pony && <circle cx={41} cy={40} r={10} fill={hair} />}
          <circle cx={63} cy={34} r={22} fill={skin} />
          <path d="M41 34 a23 23 0 0 1 46 -6 q-12 -11 -27 -3 q-12 1 -19 9z" fill={hair} />
          <circle cx={75} cy={34} r={3} fill="#1d1d1d" />
          {smile && <path d="M69 46 q6 6 12 0" stroke="#a3452f" strokeWidth={2.6} fill="none" strokeLinecap="round" />}
          {arm(armR, false)}
          {pose === "map" && (
            <g transform={`translate(${handR.x2} ${handR.y2}) rotate(-8)`}>
              <rect x={-4} y={-26} width={44} height={36} rx={4} fill="#fff7dc" stroke="#c9a96b" strokeWidth={2.4} />
              <path d="M18 -26 V10 M-4 -8 H40" stroke="#e3cfa0" strokeWidth={1.6} />
              <path d="M2 4 q8 -16 18 -8 t16 -12" stroke="#e5484d" strokeWidth={3} fill="none" strokeLinecap="round" strokeDasharray="1 5" />
              <circle cx={36} cy={-18} r={3.6} fill="#e5484d" />
            </g>
          )}
        </g>
      </g>
    </svg>
  );
};
