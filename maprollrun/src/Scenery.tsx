import { memo, useMemo } from 'react';
import { BOARD_H, BOARD_W, CENTER, OCT, SCALES, bandPath, outside, outsidePath, portalCoords, ringPath, warp } from './shared/board';

/** A small deterministic random sequence, so the scenery is the same on every phone. */
export function seeded(seed: number) {
  let a = seed >>> 0;
  return () => { a = (Math.imul(a, 1664525) + 1013904223) >>> 0; return a / 4294967296; };
}

export function Tree({ x, y, r, tone }: { x: number; y: number; r: number; tone: number }) {
  const dark = ['#2c7a3a', '#2f8541', '#27703a'][tone % 3], mid = ['#3f9d4a', '#46a84f', '#3a9246'][tone % 3], light = ['#6cc66a', '#79d070', '#62bb62'][tone % 3];
  return (
    <g transform={`translate(${x} ${y})`}>
      <ellipse cx={r * 0.25} cy={r * 0.95} rx={r * 1.05} ry={r * 0.36} fill="#000" opacity=".22" />
      <rect x={-r * 0.14} y={r * 0.25} width={r * 0.28} height={r * 0.75} rx={r * 0.06} fill="#7a5230" />
      <circle cx="0" cy="0" r={r} fill={dark} />
      <circle cx={-r * 0.12} cy={-r * 0.14} r={r * 0.82} fill={mid} />
      <circle cx={-r * 0.3} cy={-r * 0.34} r={r * 0.38} fill={light} opacity=".85" />
    </g>
  );
}

export function Bush({ x, y, r }: { x: number; y: number; r: number }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <ellipse cx="0" cy={r * 0.55} rx={r * 1.1} ry={r * 0.3} fill="#000" opacity=".18" />
      <ellipse cx={-r * 0.45} cy="0" rx={r * 0.7} ry={r * 0.6} fill="#3b8e3f" />
      <ellipse cx={r * 0.45} cy="0" rx={r * 0.7} ry={r * 0.6} fill="#3b8e3f" />
      <ellipse cx="0" cy={-r * 0.2} rx={r * 0.8} ry={r * 0.7} fill="#4fae4d" />
      <circle cx={-r * 0.2} cy={-r * 0.35} r={r * 0.22} fill="#8fe08a" opacity=".8" />
      <circle cx={r * 0.32} cy={-r * 0.05} r={r * 0.1} fill="#ff8fa3" />
      <circle cx={-r * 0.5} cy={r * 0.05} r={r * 0.09} fill="#ffe27a" />
    </g>
  );
}

/** Where the farmland ends against the road, shared with the pieces so a marsh fits the drawing. */
export const FARM = { outer: 0.93, inner: SCALES.inner };
/** Half the width of the race track. */
export const ROAD = 33;

// ---- the two grandstands, in the bottom corners of the lawn, lying along the cut corners of the track ----
const STAND = (() => {
  const { a, b, dx, dy } = OCT, tw = a - dx;
  const corner = (p: { x: number; y: number }, q: { x: number; y: number }) => {
    const mx = (p.x + q.x) / 2, my = (p.y + q.y) / 2, vx = q.x - p.x, vy = q.y - p.y, len = Math.hypot(vx, vy);
    let nx = -vy / len, ny = vx / len, ang = (Math.atan2(vy, vx) * 180) / Math.PI;
    if (nx * (mx - CENTER.x) + ny * (my - CENTER.y) < 0) { nx = -nx; ny = -ny; ang += 180; } // local +y points away from the track
    const d = 128;
    return { x: mx + nx * d, y: my + ny * d, ang };
  };
  return [
    corner({ x: CENTER.x - tw, y: CENTER.y + b }, { x: CENTER.x - a, y: CENTER.y + b - dy }), // bottom left
    corner({ x: CENTER.x + a, y: CENTER.y + b - dy }, { x: CENTER.x + tw, y: CENTER.y + b }), // bottom right
  ];
})();

const SHIRTS = ['#e63946', '#ffd23f', '#ffffff', '#7bd389', '#ff8c42', '#b86bff'];
const SKINS = ['#f1c9a0', '#d9a066', '#a8714a', '#6e4a2f'];
const ROW_Y = [-27, -10, 7, 24];

const Grandstand = memo(function Grandstand({ x, y, ang }: { x: number; y: number; ang: number }) {
  const W = 150, gap = 9;
  return (
    <g transform={`translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${ang.toFixed(1)})`}>
      <rect x={-W / 2 + 7} y="-34" width={W} height="84" rx="10" fill="#000" opacity=".25" />
      <rect x={-W / 2} y="-42" width={W} height="84" rx="10" fill="#d3d8e0" stroke="#8b93a1" strokeWidth="2.5" />
      {ROW_Y.map((ry, r) => (
        <g key={ry}>
          <rect x={-W / 2 + 6} y={ry - 8} width={W - 12} height="16" rx="4" fill={r % 2 ? '#2d63c8' : '#3b78dc'} />
          {SHIRTS.map((c, k) => (
            <line key={c} x1={-W / 2 + 14 + k * gap + (r % 2) * 4} x2={W / 2 - 8} y1={ry} y2={ry} stroke={c} strokeWidth="8" strokeLinecap="round"
              strokeDasharray={`0.01 ${(gap * SHIRTS.length - 0.01).toFixed(1)}`} />
          ))}
          {SKINS.map((c, k) => (
            <line key={c} x1={-W / 2 + 14 + k * gap * 1.5 + (r % 2) * 2} x2={W / 2 - 8} y1={ry} y2={ry} stroke={c} strokeWidth="4.4" strokeLinecap="round"
              strokeDasharray={`0.01 ${(gap * 1.5 * SKINS.length - 0.01).toFixed(1)}`} />
          ))}
        </g>
      ))}
      {/* roof over the back of the stand */}
      <rect x={-W / 2 - 4} y="22" width={W + 8} height="28" rx="8" fill="#000" opacity=".2" transform="translate(0 4)" />
      <rect x={-W / 2 - 4} y="22" width={W + 8} height="28" rx="8" fill="#f4f6fa" stroke="#9aa3b2" strokeWidth="2" />
      <rect x={-W / 2 + 6} y="30" width={W - 12} height="5" rx="2.5" fill="#2d63c8" />
      {/* front rail */}
      <line x1={-W / 2 + 4} x2={W / 2 - 4} y1="-39" y2="-39" stroke="#fff" strokeWidth="3" strokeLinecap="round" />
      <line x1={-W / 2 + 4} x2={W / 2 - 4} y1="-39" y2="-39" stroke="#e63946" strokeWidth="3" strokeDasharray="12 12" />
    </g>
  );
});

// farmland: a patchwork of fields, each with its own crop
const FIELDS = [
  { c: '#e0b04a', row: '#a57a1c' }, // wheat
  { c: '#82c14b', row: '#4b8a26' }, // young crop
  { c: '#edd25f', row: '#b8962a' }, // rapeseed
  { c: '#69ad45', row: '#3c7a25' }, // greens
  { c: '#d18d4b', row: '#8e5622' }, // ploughed
  { c: '#a8d25c', row: '#6e9a2c' }, // meadow
];

const polyline = (pts: { x: number; y: number }[]) => pts.map((p, i) => `${i ? 'L' : 'M'}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join('');

const Fields = memo(function Fields({ S }: { S: number }) {
  const patches = useMemo(() => {
    const out: { key: string; d: string; rows: string; stroke: string; fill: string }[] = [];
    const bands: [number, number][] = [[SCALES.foot + 0.018, FARM.outer], [SCALES.inner + 0.02, SCALES.foot - 0.018]];
    for (let i = 0; i < S; i++) {
      bands.forEach(([k0, k1], b) => {
        const f = FIELDS[(i * 2 + b * 3 + (i % 3)) % FIELDS.length];
        const f0 = (i + 0.035) / S, f1 = (i + 0.965) / S;
        const d = bandPath(f0, f1, k0, k1, 18);
        let rows = '';
        if ((i + b) % 2 === 0) { // rows that follow the road
          for (let k = k0 + 0.03; k < k1 - 0.01; k += 0.034) rows += polyline(Array.from({ length: 13 }, (_, t) => warp(k, f0 + 0.03 / S + ((f1 - f0 - 0.06 / S) * t) / 12)));
        } else { // rows that run from road to road
          for (let t = 1; t < 9; t++) { const ff = f0 + ((f1 - f0) * t) / 9; rows += polyline([warp(k0 + 0.012, ff), warp(k1 - 0.012, ff)]); }
        }
        out.push({ key: `${i}-${b}`, d, rows, stroke: f.row, fill: f.c });
      });
    }
    return out;
  }, [S]);
  return (
    <g>
      {patches.map((p) => (
        <g key={p.key}>
          <path d={p.d} fill={p.fill} stroke="#3e7a2b" strokeWidth="3" strokeLinejoin="round" />
          <path d={p.rows} fill="none" stroke={p.stroke} strokeOpacity=".4" strokeWidth="3.2" strokeLinecap="round" />
        </g>
      ))}
    </g>
  );
});

/** Everything on the board that never changes: lawn, stands, farmland, lake, Core and the road. It is drawn once. */
export const Still = memo(function Still({ S }: { S: number }) {
  const rnd = useMemo(() => seeded(S * 4099 + 5), [S]);
  const bushes = useMemo(() => {
    const out: { x: number; y: number; r: number }[] = [];
    for (let i = 0; i < S; i++) {
      for (const [k0, k1] of [[0.78, 0.86], [0.53, 0.64]] as const) {
        const n = 1 + Math.floor(rnd() * 2);
        for (let t = 0; t < n; t++) {
          const q = warp(k0 + rnd() * (k1 - k0), (i + 0.2 + rnd() * 0.6) / S);
          out.push({ x: q.x, y: q.y, r: 5 + rnd() * 3 });
        }
      }
    }
    return out;
  }, [S, rnd]);
  const waves = useMemo(() => Array.from({ length: 12 }, (_, k) => warp(0.3 + (k % 3) * 0.045, (k + 0.3) / 12)), []);
  const outer = useMemo(() => ringPath(1), []);
  const kerbA = useMemo(() => outsidePath(ROAD - 2), []);
  const kerbB = useMemo(() => outsidePath(-(ROAD - 2)), []);
  const lineA = useMemo(() => outsidePath(ROAD - 9), []);
  const lineB = useMemo(() => outsidePath(-(ROAD - 9)), []);
  const stripes = useMemo(() => Array.from({ length: Math.ceil(BOARD_H / 90) }, (_, i) => i).filter((i) => i % 2 === 0), []);
  return (
    <g>
      {/* lawn with mowing stripes */}
      <rect x="0" y="0" width={BOARD_W} height={BOARD_H} fill="url(#lawn)" />
      {stripes.map((i) => <rect key={i} x="0" y={i * 90} width={BOARD_W} height="90" fill="#fff" opacity=".055" />)}
      {STAND.map((s, i) => <Grandstand key={i} {...s} />)}

      <Fields S={S} />
      {bushes.map((b, i) => <Bush key={i} {...b} />)}

      {/* lake and Core: the Core is a rounded capsule island */}
      <path d={ringPath(SCALES.inner - 0.012)} fill="#e8d28a" />
      <path d={ringPath(SCALES.inner - 0.035)} fill="url(#lake)" />
      {waves.map((q, k) => <path key={k} d={`M${q.x - 11},${q.y} q5.5,-5.5 11,0 t11,0`} fill="none" stroke="#fff" strokeOpacity=".5" strokeWidth="2.8" strokeLinecap="round" />)}
      <path d={ringPath(SCALES.core + 0.05)} fill="url(#coreGlow)" opacity=".5" />
      <path d={ringPath(SCALES.core)} fill="url(#coreGlow)" stroke="#a37d1c" strokeWidth="5.5" strokeLinejoin="round" filter="url(#shadow)" />
      <text x={CENTER.x} y={CENTER.y + 16} textAnchor="middle" fontSize="62">🏰</text>
      <text x={CENTER.x} y={CENTER.y + 58} textAnchor="middle" fontSize="16" fontWeight="900" fill="#6b5310" stroke="#fff6c9" strokeWidth="3.4" paintOrder="stroke" letterSpacing="2">CORE</text>

      {/* the race track: a dark edge, red and white kerbs, asphalt, edge lines and a dashed centre line, all with rounded corners */}
      <path d={outer} fill="none" stroke="#1d2026" strokeWidth={ROAD * 2 + 4} strokeLinejoin="round" />
      <path d={kerbA} fill="none" stroke="#d62828" strokeWidth="7" strokeDasharray="18 18" />
      <path d={kerbA} fill="none" stroke="#fff" strokeWidth="7" strokeDasharray="18 18" strokeDashoffset="18" />
      <path d={kerbB} fill="none" stroke="#d62828" strokeWidth="7" strokeDasharray="18 18" />
      <path d={kerbB} fill="none" stroke="#fff" strokeWidth="7" strokeDasharray="18 18" strokeDashoffset="18" />
      <path d={outer} fill="none" stroke="#464c56" strokeWidth={(ROAD - 5) * 2} strokeLinejoin="round" />
      <path d={lineA} fill="none" stroke="#fff" strokeOpacity=".55" strokeWidth="2.2" />
      <path d={lineB} fill="none" stroke="#fff" strokeOpacity=".55" strokeWidth="2.2" />
      <path d={outer} fill="none" stroke="#fff" strokeOpacity=".55" strokeWidth="3" strokeDasharray="14 16" />

      {/* footpath ring and inner ring */}
      <path d={ringPath(SCALES.foot)} fill="none" stroke="#f6e9bb" strokeWidth="14" strokeOpacity=".95" strokeLinejoin="round" />
      <path d={ringPath(SCALES.foot)} fill="none" stroke="#b79a52" strokeWidth="2.2" strokeDasharray="3 9" strokeLinecap="round" />
      <path d={ringPath(SCALES.inner)} fill="none" stroke="#f6e9bb" strokeWidth="16" strokeOpacity=".97" strokeLinejoin="round" />
      <path d={ringPath(SCALES.inner)} fill="none" stroke="#b79a52" strokeWidth="2.2" strokeDasharray="3 9" strokeLinecap="round" />
    </g>
  );
});

/** Trees on the lawn, kept clear of the stands, the portals and the homes, and within the board. */
export const Trees = memo(function Trees({ S, keepClear }: { S: number; keepClear: { x: number; y: number; r: number }[] }) {
  const trees = useMemo(() => {
    const rnd = seeded(S * 7919 + 13);
    const clear = [...keepClear, ...STAND.map((s) => ({ x: s.x, y: s.y, r: 112 })), ...Array.from({ length: S }, (_, j) => ({ ...portalCoords(j, S), r: 56 }))];
    const out: { x: number; y: number; r: number; tone: number }[] = [];
    for (let tries = 0; tries < 900 && out.length < 70; tries++) {
      const q = outside(46 + rnd() * 210, rnd());
      const r = 9 + rnd() * 6;
      if (q.x < r + 6 || q.x > BOARD_W - r - 6 || q.y < r + 6 || q.y > BOARD_H - r - 6) continue;
      if (clear.some((c) => Math.hypot(q.x - c.x, q.y - c.y) < c.r + r)) continue;
      if (out.some((o) => Math.hypot(q.x - o.x, q.y - o.y) < o.r + r + 5)) continue;
      out.push({ x: q.x, y: q.y, r, tone: Math.floor(rnd() * 3) });
    }
    // a few small trees in the farmland, away from the roads
    for (let i = 0; i < S; i++) {
      for (const [k0, k1] of [[0.78, 0.86], [0.53, 0.64]] as const) {
        const q = warp(k0 + rnd() * (k1 - k0), (i + 0.25 + rnd() * 0.5) / S);
        out.push({ x: q.x, y: q.y, r: 6.5 + rnd() * 2.5, tone: Math.floor(rnd() * 3) });
      }
    }
    return out.sort((a, b) => a.y - b.y);
  }, [S, keepClear]);
  return <g>{trees.map((t, i) => <Tree key={i} {...t} />)}</g>;
});

/** Shared defs for the ground. */
export function SceneryDefs() {
  return (
    <>
      <radialGradient id="lawn" cx="50%" cy="48%" r="75%"><stop offset="0" stopColor="#74c45a" /><stop offset=".6" stopColor="#62b34e" /><stop offset="1" stopColor="#4a9a45" /></radialGradient>
      <pattern id="chequer" width="10" height="10" patternUnits="userSpaceOnUse"><rect width="10" height="10" fill="#fff" /><rect width="5" height="5" fill="#111" /><rect x="5" y="5" width="5" height="5" fill="#111" /></pattern>
    </>
  );
}
