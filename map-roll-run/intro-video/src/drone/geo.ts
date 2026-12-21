import { BOARD_H, BOARD_W, CENTER, OCT, RING_LENGTH, ringAt, warp, SCALES, portalCoords } from "./board";

/** board units (the game's 1000 x 1360 drawing) to metres of the toy world */
export const K = 0.075;
export const SPOKES = 8;
export const bx2x = (bx: number) => (bx - CENTER.x) * K;
export const by2z = (by: number) => (by - CENTER.y) * K;
export const WORLD_W = BOARD_W * K;
export const WORLD_H = BOARD_H * K;
/** metres of road per whole lap */
export const LAP_M = RING_LENGTH * K;
/** half the width of the track in the video, in board units (a bit wider than the game so cars and buses fit) */
export const ROAD = 42;

/** a point on the ring road `f` of the way round, pushed `d` board units to the outside (negative: inside), and the way a clockwise traveller faces there */
export function ringPose(f: number, d = 0) {
  const p = ringAt(f);
  const a = ringAt(f - 0.0012), b = ringAt(f + 0.0012);
  const tx = b.x - a.x, ty = b.y - a.y, l = Math.hypot(tx, ty) || 1;
  return {
    x: bx2x(p.x + p.nx * d),
    z: by2z(p.y + p.ny * d),
    /** rotation about Y for a model that faces +X */
    heading: Math.atan2(-ty, tx),
    tx: tx / l, tz: ty / l, // unit tangent (travel direction) in world x / z
    nx: p.nx, nz: p.ny, // unit outward normal in world x / z
  };
}
/** the same, `s` metres further along the road from `f` */
export const along = (f: number, s: number, d = 0) => ringPose(f + s / LAP_M, d);

const COLORS = ["#e63946", "#2a9d8f", "#f4a261", "#4361ee", "#9b5de5", "#ffd166"];
export type Mode = "run" | "car" | "bus";
export interface Home { id: number; spoke: number; f: number; color: string; mode: Mode; name: string }
/** six players on the eight-seat board: some homes near the camera, some far away */
/** the race: 2 walkers, 3 cars and 1 bus set off, because each player uses only one transport at a time */
export const HOMES: Home[] = [
  { id: 0, spoke: 0, mode: "car", name: "Ada" },
  { id: 1, spoke: 1, mode: "car", name: "Ben" },
  { id: 2, spoke: 2, mode: "run", name: "Cleo" },
  { id: 3, spoke: 4, mode: "run", name: "Dev" },
  { id: 4, spoke: 6, mode: "bus", name: "Eli" },
  { id: 5, spoke: 7, mode: "car", name: "Fay" },
].map((h) => ({ ...h, f: h.spoke / SPOKES, color: COLORS[h.id] })) as Home[];

export const LOOKS = [
  { skin: "#ffdc5d", hair: "#2b1d16", shorts: "#2d3a4f" },
  { skin: "#c68a5c", hair: "#1a1a1a", shorts: "#1e293b" },
  { skin: "#e8b48a", hair: "#4a3022", shorts: "#4c0519" },
  { skin: "#ffdc5d", hair: "#a0652d", shorts: "#14532d" },
  { skin: "#e8b48a", hair: "#3b2a20", shorts: "#78350f" },
  { skin: "#c68a5c", hair: "#2b1d16", shorts: "#312e81" },
];

/** where each thing stands, in metres along the road from the home pad (forward is clockwise) and board units out from the road centre */
/** toy proportions: bigger than life so they read from a drone */
export const SIZE = { person: 2.0, car: 1.35, bus: 1.15 };
/**
 * Where each home's pieces wait: `s` metres along the road from the home pad (forward is clockwise), `d` board units out from the road centre.
 * The walker stands on the pad; the car and the bus are parked on the grass beside the road, in front of the house, all facing the way of the race.
 */
export const SLOT = {
  person: { s: 1.0, d: 22 },
  car: { s: 1.0, d: 100 },
  bus: { s: -20.5, d: 100 },
  house: { s: -8, d: 140 },
};

export { BOARD_H, BOARD_W, CENTER, OCT, warp, SCALES, portalCoords };
