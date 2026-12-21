import React from "react";
import { AbsoluteFill, Easing, interpolate, Sequence, staticFile, useCurrentFrame } from "remotion";
import { Audio } from "@remotion/media";
import { Stage } from "../Stage";
import { Person } from "../Person";
import { Vehicle } from "../Vehicle";
import { Caption } from "../Caption";
import { Burst } from "../Fx";
import { BUS_HUE, CAR_HUE, LOOKS } from "../world";
import { C, FONT, LANE_FRONT } from "../theme";

export const EXPLAIN_FRAMES = 150; // five seconds
const cl = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;
const pop = (f: number, at: number) => Easing.bezier(0.16, 1, 0.3, 1)(interpolate(f, [at, at + 14], [0, 1], cl));
/** a quick lunge: 0 → 1 → 0 over `len` frames from `at` */
const lunge = (f: number, at: number, len = 16) => Math.sin(interpolate(f, [at, at + len], [0, Math.PI], cl));

/** "Pick any ride" — the three transports side by side, and who can damage whom */
export const Explain: React.FC = () => {
  const f = useCurrentFrame();
  const BUS = { x: 205, w: 330 }, CAR = { x: 575, w: 262 }, MAN = { x: 880, h: 215 };
  const busHit = lunge(f, 78), carHit = lunge(f, 108);
  // the car is shoved by the bus, the walker by the car
  const carShove = interpolate(f, [86, 96, 130], [0, 36, 0], { ...cl, easing: Easing.out(Easing.cubic) });
  const manShove = interpolate(f, [116, 126, 146], [0, 54, 0], { ...cl, easing: Easing.out(Easing.cubic) });
  const label = (text: string, x: number, at: number, color: string) => (
    <div style={{ position: "absolute", left: x - 130, width: 260, top: LANE_FRONT - 440, textAlign: "center", fontFamily: FONT, fontWeight: 700, fontSize: 54, color: "#fff", opacity: pop(f, at), scale: String(0.6 + 0.4 * pop(f, at)) }}>
      <span style={{ background: color, padding: "6px 26px", borderRadius: 999, border: "5px solid #fff", boxShadow: "0 6px 0 rgba(0,0,0,.25)" }}>{text}</span>
    </div>
  );
  const arrow = (x: number, at: number) => (
    <div style={{ position: "absolute", left: x - 50, width: 100, top: LANE_FRONT - 300, textAlign: "center", fontFamily: FONT, fontWeight: 700, fontSize: 130, color: C.gold, WebkitTextStroke: "7px #17303f", paintOrder: "stroke fill", opacity: pop(f, at), scale: String(0.4 + 0.6 * pop(f, at)) }}>&gt;</div>
  );
  return (
    <AbsoluteFill>
      <Stage camX={540} zoom={1}>
        <Vehicle kind="bus" x={BUS.x + busHit * 26} y={LANE_FRONT} w={BUS.w} hue={BUS_HUE.green} driver={{ ...LOOKS.D3, smile: 0.7 }} opacity={pop(f, 4)} />
        <Vehicle kind="car" x={CAR.x + carShove + carHit * 22} y={LANE_FRONT} w={CAR.w} hue={CAR_HUE.red} driver={{ ...LOOKS.D1, smile: f > 86 && f < 112 ? -0.7 : 0.7 }} opacity={pop(f, 10)} tilt={interpolate(f, [86, 94, 112], [0, -4, 0], cl)} />
        <div style={{ opacity: pop(f, 16) }}>
          <Person x={MAN.x + manShove} y={LANE_FRONT} h={MAN.h} facing={1} pose="stand" t={f / 30} {...LOOKS.R1} />
        </div>
        <Burst x={BUS.x + 300} y={LANE_FRONT - 90} t={(f - 86) / 30} color="#ffd34d" size={130} n={12} life={0.6} />
        <Burst x={CAR.x + 255} y={LANE_FRONT - 90} t={(f - 116) / 30} color="#ffd34d" size={110} n={10} life={0.6} />
      </Stage>
      {label("Bus", BUS.x, 22, "#22c55e")}
      {label("Car", CAR.x, 28, "#ef4444")}
      {label("Walker", MAN.x, 34, "#f97316")}
      {arrow(392, 46)}
      {arrow(735, 56)}
      <div style={{ position: "absolute", left: 40, right: 40, top: LANE_FRONT + 120, textAlign: "center", fontFamily: FONT, opacity: pop(f, 64), translate: `0 ${(1 - pop(f, 64)) * 30}px` }}>
        <span style={{ display: "inline-block", background: "#fff", color: C.ink, fontWeight: 700, fontSize: 60, padding: "12px 44px", borderRadius: 999, boxShadow: "0 8px 0 rgba(0,0,0,.25)" }}>Damage goes in that order</span>
      </div>
      <Caption tag="CHOOSE YOUR RIDE" title="Pick any ride" sub="Like real life: bus > car > walker" from={4} to={EXPLAIN_FRAMES - 6} y={130} />
      <Sequence from={4} durationInFrames={40}><Audio src={staticFile("sfx/pop.wav")} volume={0.5} /></Sequence>
      <Sequence from={46} durationInFrames={30}><Audio src={staticFile("sfx/ding.wav")} volume={0.4} /></Sequence>
      <Sequence from={84} durationInFrames={60}><Audio src={staticFile("sfx/crash.mp3")} volume={0.5} /></Sequence>
      <Sequence from={114} durationInFrames={40}><Audio src={staticFile("sfx/zap.wav")} volume={0.5} /></Sequence>
    </AbsoluteFill>
  );
};
