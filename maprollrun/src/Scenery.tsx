import { memo, useMemo } from 'react';
import { BOARD_H, BOARD_W, CENTER, SCALES, bandPath, outside, outsidePath, ringPath, warp } from './shared/board';

/** A small deterministic random sequence, so the scenery is the same on every phone. */
export function seeded(seed: number) {
  let a = seed >>> 0;
  return () => { a = (Math.imul(a, 1664525) + 1013904223) >>> 0; return a / 4294967296; };
}

export function Tree({ x, y, r, tone }: { x: number; y: number; r: number; tone: number }) {
  const dark = ['#2c7a3a', '#2f8541', '#27703a'][tone % 3], mid = ['#3f9d4a', '#46a84f', '#3a9246'][tone % 3], light = ['#6cc66a', '#79d070', '#62bb62'][tone % 3];
  return (
    <g transform={`translate(${x} ${y})`}>
      <ellipse cx="0" cy={r * 0.95} rx={r * 0.95} ry={r * 0.32} fill="#000" opacity=".2" />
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

/** Length of the curve that runs `d` units outside the road, so a row of people can be spaced to close up exactly. */
function outsideLength(d: number): number {
  let len = 0, prev = outside(d, 0);
  for (let i = 1; i <= 360; i++) { const q = outside(d, i / 360); len += Math.hypot(q.x - prev.x, q.y - prev.y); prev = q; }
  return len;
}

/** Where the farmland's marsh and footpath rings sit, shared with the pieces so a flood or marsh fits the drawing. */
export const FARM = { outer: 0.965, inner: SCALES.inner };

// the grandstand: tiers of seats from `STAND0` to `STAND1` units outside the road, with a fence in front and a wall behind
const STAND0 = 96, STAND1 = 186;
const ROWS = [106, 120, 134, 148, 162, 176];
const SHIRTS = ['#e63946', '#ffd23f', '#2a9df4', '#ffffff', '#7bd389', '#ff8c42', '#b86bff', '#14213d'];
const SKINS = ['#f1c9a0', '#d9a066', '#a8714a', '#6e4a2f'];
const off = (v: number) => (-v).toFixed(2);

const Crowd = memo(function Crowd() {
  const rows = useMemo(() => ROWS.map((d, r) => {
    const len = outsideLength(d);
    const n = SHIRTS.length * Math.max(1, Math.round(len / 11 / SHIRTS.length)); // about one person every 11 units, closing up exactly
    const gap = len / n;
    return { d, r, gap, path: outsidePath(d), n };
  }), []);
  return (
    <g>
      {rows.map(({ d, r, gap, path }) => (
        <g key={d}>
          {/* the seat tier */}
          <path d={path} fill="none" stroke={r % 2 ? '#8e96a3' : '#9ea6b2'} strokeWidth="14" />
          <path d={path} fill="none" stroke="#000" strokeOpacity=".16" strokeWidth="1.6" />
          {/* shoulders: every eighth person wears the same colour, so eight layers give a mixed crowd */}
          {SHIRTS.map((c, k) => (
            <path key={c} d={path} fill="none" stroke={c} strokeWidth="9" strokeLinecap="round"
              strokeDasharray={`0.01 ${(gap * SHIRTS.length - 0.01).toFixed(2)}`} strokeDashoffset={off(gap * (k + (r % 3) * 0.37))} />
          ))}
          {/* heads on top: four skin tones, a different mix on every row */}
          {SKINS.map((c, k) => (
            <path key={c} d={path} fill="none" stroke={c} strokeWidth="5" strokeLinecap="round"
              strokeDasharray={`0.01 ${(gap * SKINS.length - 0.01).toFixed(2)}`} strokeDashoffset={off(gap * (k + (r % 2) * 0.5))} />
          ))}
        </g>
      ))}
    </g>
  );
});

const Stands = memo(function Stands() {
  const front = useMemo(() => outsidePath(STAND0 - 2), []);
  const back = useMemo(() => outsidePath(STAND1 + 4), []);
  const lip = useMemo(() => outsidePath(STAND0 - 9), []);
  const fenceLen = useMemo(() => outsideLength(STAND0 - 2), []);
  const bannerGap = fenceLen / Math.round(fenceLen / 44);
  return (
    <g>
      {/* concrete base of the stand, wider than the seats */}
      <path d={outsidePath((STAND0 + STAND1) / 2)} fill="none" stroke="#5b6270" strokeWidth={STAND1 - STAND0 + 10} />
      <Crowd />
      {/* back wall with a roof edge, then the dark outside of the stadium */}
      <path d={back} fill="none" stroke="#2e333d" strokeWidth="10" />
      <path d={back} fill="none" stroke="#6c7482" strokeWidth="2.5" strokeOpacity=".9" />
      {/* advertising fence at the front of the stand */}
      <path d={lip} fill="none" stroke="#d8d8d8" strokeWidth="9" />
      <path d={lip} fill="none" stroke="#e63946" strokeWidth="9" strokeDasharray={`${(bannerGap / 2).toFixed(2)} ${(bannerGap / 2).toFixed(2)}`} />
      <path d={front} fill="none" stroke="#fff" strokeOpacity=".9" strokeWidth="2.2" />
    </g>
  );
});

/** Everything on the board that never changes: ground, stands, farmland, lake, Core and the roads. It is drawn once. */
export const Still = memo(function Still({ S }: { S: number }) {
  const rnd = useMemo(() => seeded(S * 4099 + 5), [S]);
  const sectors = useMemo(() => Array.from({ length: S }, (_, i) => bandPath(i / S, (i + 1) / S, FARM.inner - 0.02, FARM.outer, 16)), [S]);
  // crop rows run parallel to the road
  const rows = useMemo(() => {
    const out: string[] = [];
    for (const k of [0.8, 0.84, 0.88, 0.92, 0.5, 0.54, 0.58, 0.62]) {
      let d = '';
      for (let i = 0; i < S; i++) {
        for (let t = 0; t <= 12; t++) { const p = warp(k, i / S + 0.022 / S * 8 + (t / 12) * (1 - 0.044 * 8) / S); d += `${t ? 'L' : 'M'}${p.x.toFixed(1)},${p.y.toFixed(1)}`; }
      }
      out.push(d);
    }
    return out;
  }, [S]);
  const bushes = useMemo(() => {
    const out: { x: number; y: number; r: number }[] = [];
    for (let i = 0; i < S; i++) {
      for (const [k0, k1] of [[0.8, 0.9], [0.52, 0.64]] as const) {
        const n = 2 + Math.floor(rnd() * 2);
        for (let t = 0; t < n; t++) {
          const q = warp(k0 + rnd() * (k1 - k0), (i + 0.18 + rnd() * 0.64) / S);
          out.push({ x: q.x, y: q.y, r: 4.5 + rnd() * 3 });
        }
      }
    }
    return out;
  }, [S, rnd]);
  const waves = useMemo(() => Array.from({ length: 12 }, (_, k) => warp(0.3 + (k % 3) * 0.045, (k + 0.3) / 12)), []);
  const outer = useMemo(() => ringPath(1), []);
  const curbA = useMemo(() => outsidePath(22.5), []);
  const curbB = useMemo(() => outsidePath(-22.5), []);
  const edgeA = useMemo(() => outsidePath(17), []);
  const edgeB = useMemo(() => outsidePath(-17), []);
  const lawn = useMemo(() => outsidePath(60), []);
  return (
    <g>
      {/* dark ground, then a lighter lawn that fades to the stands */}
      <rect x="0" y="0" width={BOARD_W} height={BOARD_H} fill="#245c34" />
      <path d={lawn} fill="none" stroke="url(#lawnStripe)" strokeWidth="76" />
      <path d={lawn} fill="none" stroke="#6fc16a" strokeOpacity=".5" strokeWidth="76" />
      <path d={lawn} fill="none" stroke="#4aa653" strokeOpacity=".55" strokeWidth="76" strokeDasharray="22 22" />
      <Stands />

      {/* the inside of the track */}
      <path d={outer} fill="#4f9d4b" />
      {sectors.map((d, i) => <path key={i} d={d} fill={i % 2 ? 'url(#soilA)' : 'url(#soilB)'} />)}
      {rows.map((d, i) => <path key={i} d={d} fill="none" stroke="#6f5a22" strokeOpacity=".2" strokeWidth="2.4" strokeLinecap="round" />)}

      {/* lake and Core: the Core is a rounded capsule island */}
      <path d={ringPath(SCALES.inner - 0.01)} fill="#e8d28a" />
      <path d={ringPath(SCALES.inner - 0.03)} fill="url(#lake)" />
      {waves.map((q, k) => <path key={k} d={`M${q.x - 10},${q.y} q5,-5 10,0 t10,0`} fill="none" stroke="#fff" strokeOpacity=".5" strokeWidth="2.5" strokeLinecap="round" />)}
      <path d={ringPath(SCALES.core + 0.05)} fill="url(#coreGlow)" opacity=".5" />
      <path d={ringPath(SCALES.core)} fill="url(#coreGlow)" stroke="#a37d1c" strokeWidth="5" strokeLinejoin="round" filter="url(#shadow)" />
      <text x={CENTER.x} y={CENTER.y + 14} textAnchor="middle" fontSize="54">🏰</text>
      <text x={CENTER.x} y={CENTER.y + 52} textAnchor="middle" fontSize="14" fontWeight="900" fill="#6b5310" stroke="#fff6c9" strokeWidth="3" paintOrder="stroke" letterSpacing="2">CORE</text>

      {bushes.map((b, i) => <Bush key={i} {...b} />)}

      {/* the race track: kerbs, asphalt and a dashed centre line, all with rounded corners */}
      <path d={outer} fill="none" stroke="#1d2026" strokeWidth="50" strokeLinejoin="round" />
      <path d={curbA} fill="none" stroke="#d62828" strokeWidth="5" strokeDasharray="16 16" />
      <path d={curbA} fill="none" stroke="#fff" strokeWidth="5" strokeDasharray="16 16" strokeDashoffset="16" />
      <path d={curbB} fill="none" stroke="#d62828" strokeWidth="5" strokeDasharray="16 16" />
      <path d={curbB} fill="none" stroke="#fff" strokeWidth="5" strokeDasharray="16 16" strokeDashoffset="16" />
      <path d={outer} fill="none" stroke="#454b54" strokeWidth="40" strokeLinejoin="round" />
      <path d={edgeA} fill="none" stroke="#fff" strokeOpacity=".5" strokeWidth="2" />
      <path d={edgeB} fill="none" stroke="#fff" strokeOpacity=".5" strokeWidth="2" />
      <path d={outer} fill="none" stroke="#fff" strokeOpacity=".5" strokeWidth="2.5" strokeDasharray="12 14" />

      {/* footpath ring and inner ring */}
      <path d={ringPath(SCALES.foot)} fill="none" stroke="#f6e9bb" strokeWidth="11" strokeOpacity=".9" strokeLinejoin="round" />
      <path d={ringPath(SCALES.foot)} fill="none" stroke="#b79a52" strokeWidth="2" strokeDasharray="3 8" strokeLinecap="round" />
      <path d={ringPath(SCALES.inner)} fill="none" stroke="#f6e9bb" strokeWidth="13" strokeOpacity=".95" strokeLinejoin="round" />
      <path d={ringPath(SCALES.inner)} fill="none" stroke="#b79a52" strokeWidth="2" strokeDasharray="3 8" strokeLinecap="round" />
    </g>
  );
});

/** Trees on the lawn and in the farmland, drawn over the roads' edges. */
export const Trees = memo(function Trees({ S }: { S: number }) {
  const trees = useMemo(() => {
    const rnd = seeded(S * 7919 + 13);
    const out: { x: number; y: number; r: number; tone: number }[] = [];
    for (let k = 0; k < S * 5; k++) {
      const f = (k + 0.5) / (S * 5) + (rnd() - 0.5) * 0.004;
      if (Math.abs(((f * S) % 1) - 0.5) < 0.17) continue; // keep the portals clear
      const q = outside(44 + rnd() * 22, f);
      out.push({ x: q.x, y: q.y, r: 7 + rnd() * 4, tone: Math.floor(rnd() * 3) });
    }
    for (let i = 0; i < S; i++) {
      for (const [k0, k1] of [[0.8, 0.9], [0.52, 0.64]] as const) {
        const q = warp(k0 + rnd() * (k1 - k0), (i + 0.25 + rnd() * 0.5) / S);
        out.push({ x: q.x, y: q.y, r: 6 + rnd() * 2.5, tone: Math.floor(rnd() * 3) });
      }
    }
    return out.sort((a, b) => a.y - b.y);
  }, [S]);
  return <g>{trees.map((t, i) => <Tree key={i} {...t} />)}</g>;
});

/** Shared defs for the ground. */
export function SceneryDefs() {
  return (
    <>
      <linearGradient id="lawnStripe" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#5aaa57" /><stop offset="1" stopColor="#4a9a4e" /></linearGradient>
    </>
  );
}
