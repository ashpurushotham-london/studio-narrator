import { BACK_SCALE, LANE_BACK, LANE_FRONT } from "./theme";

export const PERSON_H = 270;
export const CAR_W = 440;
export const BUS_W = 540;

/** icon colours: the car icon is red and the bus icon teal, so a hue turn gives each its own colour */
export const CAR_HUE = { red: 0, yellow: 48, blue: 215, green: 120, purple: 285 };
export const BUS_HUE = { teal: 0, purple: 100, green: -55, orange: 190 };

export type Look = { shirt: string; shorts: string; skin: string; hair: string; pony?: boolean };
export const LOOKS: Record<string, Look> = {
  R1: { shirt: "#f97316", shorts: "#9a3412", skin: "#ffdc5d", hair: "#4a3022" },
  R2: { shirt: "#e11d48", shorts: "#4c0519", skin: "#e8b48a", hair: "#2b1d16", pony: true },
  D1: { shirt: "#ef4444", shorts: "#2d3a4f", skin: "#ffdc5d", hair: "#2b1d16" },
  D2: { shirt: "#3b82f6", shorts: "#1e293b", skin: "#c68a5c", hair: "#1a1a1a" },
  D3: { shirt: "#22c55e", shorts: "#14532d", skin: "#ffdc5d", hair: "#a0652d", pony: true },
  D4: { shirt: "#f59e0b", shorts: "#78350f", skin: "#e8b48a", hair: "#3b2a20" },
};

/** the line-up: persons stand on the front lane, vehicles wait on the back lane */
export const LINEUP = {
  D1: { x: 880 }, R1: { x: 1120 },
  R2: { x: 1480 }, D2: { x: 1720 },
  D3: { x: 2080 }, D4: { x: 2320 },
};
export const PARKED = {
  purpleBus: { kind: "bus" as const, x: 330, hue: BUS_HUE.purple },
  yellowCar: { kind: "car" as const, x: 700, hue: CAR_HUE.yellow },
  redCar: { kind: "car" as const, x: 1040, hue: CAR_HUE.red },
  blueCar: { kind: "car" as const, x: 1620, hue: CAR_HUE.blue },
  greenBus: { kind: "bus" as const, x: 2110, hue: BUS_HUE.green },
  orangeBus: { kind: "bus" as const, x: 2560, hue: BUS_HUE.orange },
};
/** who boards which vehicle */
export const RIDES = { D1: "redCar", D2: "blueCar", D3: "greenBus", D4: "orangeBus" } as const;
export const backW = (kind: "car" | "bus") => (kind === "car" ? CAR_W : BUS_W) * BACK_SCALE;
export { LANE_BACK, LANE_FRONT, BACK_SCALE };
