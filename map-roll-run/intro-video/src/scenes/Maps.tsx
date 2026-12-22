import React from "react";
import { AbsoluteFill, Easing, interpolate, Sequence, staticFile, useCurrentFrame } from "remotion";
import { Audio } from "@remotion/media";
import { Stage } from "../Stage";
import { Person } from "../Person";
import { Vehicle } from "../Vehicle";
import { Caption } from "../Caption";
import { Dust, MapBubble, SpeedLines } from "../Fx";
import { LANE_FRONT } from "../theme";
import { BUS_HUE, BUS_W, CAR_HUE, CAR_W, LOOKS, PERSON_H } from "../world";

const cl = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;
const BEAT = 80; // one rider at a time: runner, then car, then bus
const OUT = 14; // frames a rider takes to slip in or out
export const MAPS_FRAMES = BEAT * 3;

/** one rider per beat on a single lane, each reading their own map, so nothing crowds the frame */
export const Maps: React.FC = () => {
  const f = useCurrentFrame();
  const t = f / 30;
  const cam = 600 + f * 15;
  const beat = Math.min(2, Math.floor(f / BEAT));
  const lf = f - beat * BEAT; // frame within the beat
  const slideIn = Easing.out(Easing.cubic)(interpolate(lf, [0, OUT], [0, 1], cl));
  const slideOut = Easing.in(Easing.cubic)(interpolate(lf, [BEAT - OUT, BEAT], [0, 1], cl));
  const last = beat === 2;
  // in from the left, out to the right (the last rider stays until the scene ends)
  const x = interpolate(slideIn, [0, 1], [-330, 470]) + (last ? 0 : slideOut * 1100) + Math.sin(t * 2.3 + beat) * 8;
  const bt = (lf - 12) / 30;
  const mapY = [LANE_FRONT - PERSON_H - 24, LANE_FRONT - 214, LANE_FRONT - 392][beat];
  return (
    <AbsoluteFill>
      <Stage camX={cam} zoom={1.04}>
        {beat === 0 && (
          <>
            <Person x={x} y={LANE_FRONT} h={PERSON_H} facing={1} pose="map" t={t} {...LOOKS.R1} />
            <Dust x={x - 50} y={LANE_FRONT + 6} frame={f} amount={0.6} />
            <MapBubble x={x} y={mapY} t={bt} color="#f97316" route="shortcut" tilt={-5} scale={0.9} />
          </>
        )}
        {beat === 1 && (
          <>
            <Vehicle kind="car" x={x} y={LANE_FRONT} w={CAR_W} hue={CAR_HUE.red} driver={{ ...LOOKS.D1, smile: 0.7 }} shake={1.8} />
            <Dust x={x - 190} y={LANE_FRONT} frame={f} amount={1} />
            <SpeedLines x={x - 230} y={LANE_FRONT} amount={0.7} frame={f} />
            <MapBubble x={x + 20} y={mapY} t={bt} color="#ef4444" route="ring" tilt={3} />
          </>
        )}
        {beat === 2 && (
          <>
            <Vehicle kind="bus" x={x} y={LANE_FRONT} w={BUS_W} hue={BUS_HUE.green} driver={{ ...LOOKS.D3, smile: 0.7 }} shake={1.4} />
            <Dust x={x - 250} y={LANE_FRONT + 4} frame={f} amount={1} />
            <MapBubble x={x + 40} y={mapY} t={bt} color="#22c55e" route="portal" tilt={-3} />
          </>
        )}
      </Stage>
      <Caption title="Read your map" sub="Every player plans their own route" tag="PLAN" from={6} to={MAPS_FRAMES - 8} y={130} />
      <Sequence from={0} durationInFrames={BEAT}><Audio src={staticFile("sfx/man-running.mp3")} volume={0.8} loop /></Sequence>
      <Sequence from={BEAT} durationInFrames={MAPS_FRAMES - BEAT}><Audio src={staticFile("sfx/engine.mp3")} volume={0.3} loop /></Sequence>
      {[0, 1, 2].map((b) => (
        <React.Fragment key={b}>
          <Sequence from={b * BEAT + 12} durationInFrames={30}><Audio src={staticFile("sfx/ding.wav")} volume={0.45} /></Sequence>
          {b > 0 && <Sequence from={b * BEAT - 2} durationInFrames={40}><Audio src={staticFile("sfx/whoosh.wav")} volume={0.35} /></Sequence>}
        </React.Fragment>
      ))}
    </AbsoluteFill>
  );
};
