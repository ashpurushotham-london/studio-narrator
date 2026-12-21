import { BOARD_H, BOARD_W, CENTER, SCALES, RING_LENGTH, bandPath, outsidePath, portalCoords, ringHeading, ringPath, warp } from "./board";
import { HOMES, ROAD, SPOKES } from "./geo";

/**
 * The game's own board, drawn flat: lawn, farmland patchwork, lake, Core island, the tall rounded-octagon race track with its
 * kerbs, the footpath ring, the inner ring, the spokes, the portals and each player's coloured home pad with its chequered line.
 * It becomes the ground texture of the 3D drone shot, so the track is the real one.
 */
const FARM_OUTER = 0.93;
const FIELDS = [
  { c: "#e0b04a", row: "#a57a1c" },
  { c: "#82c14b", row: "#4b8a26" },
  { c: "#edd25f", row: "#b8962a" },
  { c: "#69ad45", row: "#3c7a25" },
  { c: "#d18d4b", row: "#8e5622" },
  { c: "#a8d25c", row: "#6e9a2c" },
];
const polyline = (pts: { x: number; y: number }[]) => pts.map((p, i) => `${i ? "L" : "M"}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join("");

function fields(): string {
  let out = "";
  const bands: [number, number][] = [[SCALES.foot + 0.018, FARM_OUTER], [SCALES.inner + 0.02, SCALES.foot - 0.018]];
  for (let i = 0; i < SPOKES; i++) {
    bands.forEach(([k0, k1], b) => {
      const f = FIELDS[(i * 2 + b * 3 + (i % 3)) % FIELDS.length];
      const f0 = (i + 0.035) / SPOKES, f1 = (i + 0.965) / SPOKES;
      const d = bandPath(f0, f1, k0, k1, 18);
      let rows = "";
      if ((i + b) % 2 === 0) {
        for (let k = k0 + 0.03; k < k1 - 0.01; k += 0.034) rows += polyline(Array.from({ length: 13 }, (_, t) => warp(k, f0 + 0.03 / SPOKES + ((f1 - f0 - 0.06 / SPOKES) * t) / 12)));
      } else {
        for (let t = 1; t < 9; t++) { const ff = f0 + ((f1 - f0) * t) / 9; rows += polyline([warp(k0 + 0.012, ff), warp(k1 - 0.012, ff)]); }
      }
      out += `<path d="${d}" fill="${f.c}" stroke="#3e7a2b" stroke-width="3" stroke-linejoin="round"/><path d="${rows}" fill="none" stroke="${f.row}" stroke-opacity=".4" stroke-width="3.2" stroke-linecap="round"/>`;
    });
  }
  return out;
}

function chequer(f: number): string {
  const p = warp(1, f), deg = ringHeading(f), n = Math.floor((ROAD - 4) / 11);
  let cells = "";
  for (let c = 0; c < 2; c++) for (let r = -n; r < n; r++) cells += `<rect x="${c * 11 - 11}" y="${r * 11}" width="11" height="11" fill="${(c + r + n) % 2 ? "#fff" : "#111"}"/>`;
  return `<g transform="translate(${p.x.toFixed(1)} ${p.y.toFixed(1)}) rotate(${deg.toFixed(1)})">${cells}</g>`;
}

export function boardSvg(): string {
  const inner = SCALES.inner, core = SCALES.core;
  const outer = ringPath(1);
  let stripes = "";
  for (let i = 0; i < Math.ceil(BOARD_H / 90); i += 2) stripes += `<rect x="0" y="${i * 90}" width="${BOARD_W}" height="90" fill="#fff" opacity=".07"/>`;
  let waves = "";
  for (let k = 0; k < 12; k++) { const q = warp(0.3 + (k % 3) * 0.045, (k + 0.3) / 12); waves += `<path d="M${q.x - 11},${q.y} q5.5,-5.5 11,0 t11,0" fill="none" stroke="#fff" stroke-opacity=".5" stroke-width="2.8" stroke-linecap="round"/>`; }

  let spokes = "";
  for (let i = 0; i < SPOKES; i++) {
    const a = warp(1, i / SPOKES), b = warp(core, i / SPOKES);
    spokes += `<line x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}" stroke="#b79a52" stroke-width="14" stroke-linecap="round" opacity=".55"/><line x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}" stroke="#f6e9bb" stroke-width="10" stroke-linecap="round"/>`;
  }
  let portals = "";
  for (let j = 0; j < SPOKES; j++) {
    const c = portalCoords(j, SPOKES), r = warp(1, (j + 0.5) / SPOKES);
    portals += `<line x1="${r.x}" y1="${r.y}" x2="${c.x}" y2="${c.y}" stroke="#8a6d1d" stroke-width="8" stroke-linecap="round"/><circle cx="${c.x}" cy="${c.y}" r="32" fill="#ffd23f" stroke="#6b5310" stroke-width="5" filter="url(#shadow)"/><circle cx="${c.x - 6}" cy="${c.y}" r="8" fill="none" stroke="#6b5310" stroke-width="4.5"/><path d="M${c.x + 2},${c.y} h16 M${c.x + 11},${c.y} v8 M${c.x + 17},${c.y} v6" stroke="#6b5310" stroke-width="4.5" stroke-linecap="round" fill="none"/>`;
  }
  let homes = "";
  for (let i = 0; i < SPOKES; i++) {
    const f = i / SPOKES, p = warp(1, f), h = HOMES.find((x) => x.spoke === i);
    homes += chequer(f - 92 / RING_LENGTH);
    if (h) homes += `<circle cx="${p.x}" cy="${p.y}" r="86" fill="${h.color}" opacity=".3"/><circle cx="${p.x}" cy="${p.y}" r="64" fill="${h.color}" stroke="#fff" stroke-width="7" filter="url(#shadow)"/>`;
    else homes += `<circle cx="${p.x}" cy="${p.y}" r="52" fill="#fff" stroke="#b8c0cc" stroke-width="5" filter="url(#shadow)"/>`;
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${BOARD_W * 2}" height="${BOARD_H * 2}" viewBox="0 0 ${BOARD_W} ${BOARD_H}">
<defs>
<radialGradient id="lawn" cx="50%" cy="48%" r="75%"><stop offset="0" stop-color="#a6e58c"/><stop offset=".6" stop-color="#98dc7f"/><stop offset="1" stop-color="#86cc70"/></radialGradient>
<radialGradient id="lake" cx="45%" cy="40%" r="65%"><stop offset="0%" stop-color="#9be0ff"/><stop offset="55%" stop-color="#47a8e6"/><stop offset="100%" stop-color="#2a7fc4"/></radialGradient>
<radialGradient id="coreGlow" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="#fff6c9"/><stop offset="1" stop-color="#f2cf6b"/></radialGradient>
<filter id="shadow" x="-30%" y="-30%" width="160%" height="160%"><feDropShadow dx="0" dy="2.5" stdDeviation="3" flood-opacity="0.4"/></filter>
</defs>
<rect width="${BOARD_W}" height="${BOARD_H}" fill="url(#lawn)"/>${stripes}
${fields()}
<path d="${ringPath(inner - 0.012)}" fill="#e8d28a"/>
<path d="${ringPath(inner - 0.035)}" fill="url(#lake)"/>${waves}
<path d="${ringPath(core + 0.05)}" fill="url(#coreGlow)" opacity=".5"/>
<path d="${ringPath(core)}" fill="url(#coreGlow)" stroke="#a37d1c" stroke-width="5.5" stroke-linejoin="round" filter="url(#shadow)"/>
<path d="${outer}" fill="none" stroke="#1d2026" stroke-width="${ROAD * 2 + 4}" stroke-linejoin="round"/>
<path d="${outsidePath(ROAD - 2)}" fill="none" stroke="#d62828" stroke-width="8" stroke-dasharray="20 20"/>
<path d="${outsidePath(ROAD - 2)}" fill="none" stroke="#fff" stroke-width="8" stroke-dasharray="20 20" stroke-dashoffset="20"/>
<path d="${outsidePath(-(ROAD - 2))}" fill="none" stroke="#d62828" stroke-width="8" stroke-dasharray="20 20"/>
<path d="${outsidePath(-(ROAD - 2))}" fill="none" stroke="#fff" stroke-width="8" stroke-dasharray="20 20" stroke-dashoffset="20"/>
<path d="${outer}" fill="none" stroke="#464c56" stroke-width="${(ROAD - 5) * 2}" stroke-linejoin="round"/>
<path d="${outsidePath(ROAD - 11)}" fill="none" stroke="#fff" stroke-opacity=".55" stroke-width="2.4"/>
<path d="${outsidePath(-(ROAD - 11))}" fill="none" stroke="#fff" stroke-opacity=".55" stroke-width="2.4"/>
<path d="${outer}" fill="none" stroke="#fff" stroke-opacity=".55" stroke-width="3" stroke-dasharray="14 16"/>
<path d="${ringPath(SCALES.foot)}" fill="none" stroke="#f6e9bb" stroke-width="14" stroke-opacity=".95" stroke-linejoin="round"/>
<path d="${ringPath(SCALES.foot)}" fill="none" stroke="#b79a52" stroke-width="2.2" stroke-dasharray="3 9" stroke-linecap="round"/>
<path d="${ringPath(inner)}" fill="none" stroke="#d4d8de" stroke-width="16" stroke-linejoin="round"/>
<path d="${ringPath(inner)}" fill="none" stroke="#8a929d" stroke-width="2.2" stroke-dasharray="3 9" stroke-linecap="round"/>
${spokes}${portals}${homes}
</svg>`;
}

export { CENTER };
