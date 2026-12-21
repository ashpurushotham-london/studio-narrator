import { loadFont } from "@remotion/fonts";
import { staticFile } from "remotion";

// the font is kept in public/fonts so a render needs no network
export const FONT = "Fredoka";
void loadFont({ family: FONT, url: staticFile("fonts/Fredoka-500.woff2"), weight: "500" });
void loadFont({ family: FONT, url: staticFile("fonts/Fredoka-700.woff2"), weight: "700" });

export const W = 1080;
export const H = 1920;
export const FPS = 30;

/** y of the two lanes (feet / wheel line); the back lane is higher up and a little smaller */
export const LANE_FRONT = 1420;
export const LANE_BACK = 1262;
export const BACK_SCALE = 0.86;

export const C = {
  ink: "#17303f",
  white: "#ffffff",
  gold: "#ffd34d",
  red: "#e5484d",
  blue: "#3b82f6",
  green: "#22c55e",
  amber: "#f59e0b",
  purple: "#a855f7",
  skyTop: "#3aa9ff",
  skyLow: "#c9ecff",
};

/** a tiny seeded random so every render is identical */
export const rng = (seed: number) => {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

/** distance covered after t seconds when speeding up at `a` px/s² to at most `v` px/s */
export const travel = (t: number, v: number, a: number) => {
  if (t <= 0) return 0;
  const ta = v / a;
  return t <= ta ? 0.5 * a * t * t : 0.5 * a * ta * ta + v * (t - ta);
};
