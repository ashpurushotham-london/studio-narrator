import React from "react";
import { Img, staticFile } from "remotion";

/** where the content sits inside each icon file (measured), so the wheels can stand on the ground line */
const SPEC = {
  car: { src: "img/car.svg", vb: 512, bx: 0, by: 158.9, bw: 512, bh: 194.2, win: { x: 0.56, y: 0.3, r: 0.062 } },
  bus: { src: "img/bus.svg", vb: 128, bx: 1.6, by: 40.6, bw: 124.2, bh: 83.4, win: { x: 0.84, y: 0.3, r: 0.05 } },
};

export const vehicleHeight = (kind: "car" | "bus", w: number) => (w * SPEC[kind].bh) / SPEC[kind].bw;

export const Vehicle: React.FC<{
  kind: "car" | "bus";
  x: number; // centre
  y: number; // wheels on the ground
  w?: number;
  hue?: number; // turns the icon's colour
  tilt?: number;
  rise?: number; // lifts the vehicle off the ground, in px (a jump, a bounce)
  driver?: { skin?: string; hair?: string; smile?: number } | null;
  dim?: number; // 0..1 greys it out (in repair)
  opacity?: number;
  shake?: number; // px of rattling
  arm?: { ext: number; card?: React.ReactNode } | null; // an arm out of the window, holding a card
  scaleBy?: number;
}> = ({ kind, x, y, w = kind === "car" ? 480 : 580, hue = 0, tilt = 0, rise = 0, driver = null, dim = 0, opacity = 1, shake = 0, arm = null, scaleBy = 1 }) => {
  const sp = SPEC[kind];
  const ww = w * scaleBy;
  const h = (ww * sp.bh) / sp.bw;
  const k = ww / sp.bw;
  const wx = sp.win.x * ww;
  const wy = sp.win.y * h;
  return (
    <div style={{ position: "absolute", left: x - ww / 2 + (shake ? Math.sin(x * 0.9 + y) * shake : 0), top: y - h - rise, width: ww, height: h, rotate: `${tilt}deg`, opacity, transformOrigin: "50% 100%" }}>
      <div style={{ position: "absolute", left: ww * 0.04, right: ww * 0.04, bottom: -10 + rise * 0.0, height: 22, borderRadius: "50%", background: "#000", opacity: 0.25, filter: "blur(6px)" }} />
      <div style={{ position: "absolute", inset: 0, overflow: "hidden", transform: kind === "bus" ? "scaleX(-1)" : undefined, filter: `hue-rotate(${hue}deg) saturate(${(kind === "bus" && hue !== 0 ? 1.9 : 1) * (1 - dim * 0.85)}) brightness(${1 - dim * 0.15})` }}>
        <Img src={staticFile(sp.src)} style={{ position: "absolute", width: sp.vb * k, height: sp.vb * k, left: -sp.bx * k, top: -sp.by * k, maxWidth: "none" }} />
      </div>
      {kind === "bus" && hue !== 0 && (
        // keep the windows sky-blue whatever the bus is painted
        <div style={{ position: "absolute", left: "6%", top: "17%", width: "91%", height: "52%", overflow: "hidden", transform: "scaleX(-1)", filter: `saturate(${1 - dim * 0.85})`, clipPath: "inset(0 0 0 0)" }}>
          <Img src={staticFile(sp.src)} style={{ position: "absolute", width: sp.vb * k, height: sp.vb * k, left: -sp.bx * k - ww * 0.06, top: -sp.by * k - h * 0.17, maxWidth: "none" }} />
        </div>
      )}
      {driver && (
        <svg width={ww} height={h} style={{ position: "absolute", left: 0, top: 0, overflow: "visible", opacity: 1 - dim * 0.7 }}>
          <g transform={`translate(${wx} ${wy})`}>
            <circle r={sp.win.r * ww} fill={driver.skin ?? "#ffdc5d"} />
            <path d={`M${-sp.win.r * ww} -1 a${sp.win.r * ww} ${sp.win.r * ww} 0 0 1 ${sp.win.r * ww * 2} 0 q${-sp.win.r * ww * 0.5} ${-sp.win.r * ww * 0.5} ${-sp.win.r * ww * 2} 0z`} fill={driver.hair ?? "#4a3022"} />
            <circle cx={sp.win.r * ww * 0.42} cy={sp.win.r * ww * 0.05} r={sp.win.r * ww * 0.13} fill="#1d1d1d" />
            <path
              d={`M${sp.win.r * ww * 0.12} ${sp.win.r * ww * 0.45} q${sp.win.r * ww * 0.3} ${sp.win.r * ww * (0.18 + 0.42 * (driver.smile ?? 0))} ${sp.win.r * ww * 0.6} 0`}
              stroke="#a3452f"
              strokeWidth={Math.max(2, ww * 0.006)}
              fill="none"
              strokeLinecap="round"
            />
          </g>
          {arm && arm.ext > 0 && (
            <g transform={`translate(${wx + sp.win.r * ww * 0.6} ${wy + sp.win.r * ww * 0.5})`}>
              <path d={`M0 0 L${ww * 0.16 * arm.ext} ${-h * 0.18 * arm.ext}`} stroke="#ffdc5d" strokeWidth={ww * 0.028} strokeLinecap="round" />
              <circle cx={ww * 0.16 * arm.ext} cy={-h * 0.18 * arm.ext} r={ww * 0.022} fill="#ffdc5d" />
              <g transform={`translate(${ww * 0.16 * arm.ext} ${-h * 0.18 * arm.ext})`}>{arm.card}</g>
            </g>
          )}
        </svg>
      )}
    </div>
  );
};

/** where the driver's hand ends up when the arm is out of the window (screen coordinates) */
export const carHand = (x: number, y: number, w: number, ext: number) => {
  const sp = SPEC.car;
  const h = (w * sp.bh) / sp.bw;
  return { x: x - w / 2 + sp.win.x * w + sp.win.r * w * 0.6 + w * 0.16 * ext, y: y - h + sp.win.y * h + sp.win.r * w * 0.5 - h * 0.18 * ext };
};
