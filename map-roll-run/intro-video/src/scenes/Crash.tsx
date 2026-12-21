import React from "react";
import { AbsoluteFill, interpolate, Sequence, staticFile, useCurrentFrame, Easing } from "remotion";
import { Audio } from "@remotion/media";
import { Stage, wx } from "../Stage";
import { Vehicle } from "../Vehicle";
import { Caption } from "../Caption";
import { Burst, Dust, RepairTag, Smoke, SpeedLines } from "../Fx";
import { LANE_FRONT } from "../theme";
import { BUS_HUE, BUS_W, CAR_HUE, CAR_W, LOOKS } from "../world";

const HIT = 92; // the frame the bus meets the car
const V1 = 600; // cruising speed, px/s
const cl = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;
const ease = Easing.out(Easing.cubic);
/** ∫ of a speed that moves from `v0` to `v1` with time constant `tau` */
const ramp = (t: number, v0: number, v1: number, tau: number) => v1 * t + (v0 - v1) * tau * (1 - Math.exp(-t / tau));

export const Crash: React.FC = () => {
  const f = useCurrentFrame();
  const th = Math.max(0, (f - HIT) / 30);
  const c0 = 1000;
  const camBase = c0 + (V1 * Math.min(f, HIT)) / 30;
  const cam = camBase + ramp(th, V1, 160, 0.5);
  const sx = (x: number) => wx(x, cam);
  // the bus drives at a fixed place in the frame, then races off after the hit
  const busW = camBase - 540 + 310 + (f > HIT ? ramp(th, V1, 940, 0.6) : 0);
  // the car ahead slows a little, then gets knocked off the road
  const carPre = camBase - 540 + interpolate(f, [10, HIT], [920, 786], { ...cl, easing: Easing.in(Easing.quad) });
  const carHit = camBase - 540 + 786 + 330 * (1 - Math.exp(-th * 5)) + th * 25;
  const carW = f > HIT ? carHit : carPre;
  const dropY = f > HIT ? 200 * ease(Math.min(1, th / 0.9)) : 0;
  const carScale = 1 + (f > HIT ? 0.12 * ease(Math.min(1, th / 0.9)) : 0);
  const tilt = f > HIT ? 26 * Math.exp(-th * 4) * Math.cos(th * 9) - 4 * (1 - Math.exp(-th * 3)) : 0;
  const dim = f > HIT ? Math.min(0.9, th * 1.4) : 0;
  const shakeCam = f > HIT && f < HIT + 12 ? (12 - (f - HIT)) * 2.4 : 0;
  const carY = LANE_FRONT + dropY;
  const flash = f >= HIT && f < HIT + 4 ? 0.85 : 0;
  return (
    <AbsoluteFill style={{ translate: `${Math.sin(f * 3.1) * shakeCam}px ${Math.cos(f * 2.3) * shakeCam}px` }}>
      <Stage camX={cam}>
        <Vehicle kind="car" x={sx(carW)} y={carY} w={CAR_W} scaleBy={carScale} hue={CAR_HUE.yellow} driver={{ ...LOOKS.D2, smile: f > HIT ? -0.8 : 0.5 }} tilt={tilt} dim={dim} shake={f > HIT ? 0 : 1.6} />
        {f > HIT && f < HIT + 90 && <Smoke x={sx(carW) + 60} y={carY - 110} frame={f} amount={Math.min(1, th * 2)} />}
        {f <= HIT && <Dust x={sx(carW) - 190} y={carY} frame={f} amount={1} />}
        <Vehicle kind="bus" x={sx(busW)} y={LANE_FRONT + 4} w={BUS_W} hue={BUS_HUE.orange} driver={{ ...LOOKS.D4, smile: f > HIT ? 1 : 0.4 }} shake={1.6} tilt={f > HIT && f < HIT + 14 ? -2.5 : 0} />
        <Dust x={sx(busW) - 240} y={LANE_FRONT + 4} frame={f} amount={1} />
        <SpeedLines x={sx(busW) - 260} y={LANE_FRONT + 4} amount={f > HIT ? 1 : 0.5} frame={f} />
        <Burst x={sx(carW) - 200} y={LANE_FRONT - 90} t={(f - HIT) / 30} color="#ffd34d" size={150} n={12} life={0.7} />
        <Burst x={sx(carW) - 200} y={LANE_FRONT - 90} t={(f - HIT - 3) / 30} color="#ffffff" size={90} n={8} life={0.5} />
        {f > HIT + 24 && <RepairTag x={sx(carW)} y={carY - 260} t={(f - HIT - 24) / 30} />}
      </Stage>
      <AbsoluteFill style={{ background: "#fff", opacity: flash, pointerEvents: "none" }} />
      <Caption title="Crash into a rival" sub="Knocked off the road, they miss a turn" tag="HIT" from={6} to={192} y={130} />
      <Sequence from={0} durationInFrames={200}><Audio src={staticFile("sfx/rumble.mp3")} volume={0.45} loop /></Sequence>
      <Sequence from={HIT - 2} durationInFrames={110}><Audio src={staticFile("sfx/crash.mp3")} volume={0.85} /></Sequence>
      <Sequence from={HIT + 6} durationInFrames={60}><Audio src={staticFile("sfx/bus-horn.mp3")} volume={0.45} /></Sequence>
      <Sequence from={HIT + 20} durationInFrames={60}><Audio src={staticFile("sfx/whoosh.wav")} volume={0.55} /></Sequence>
    </AbsoluteFill>
  );
};
