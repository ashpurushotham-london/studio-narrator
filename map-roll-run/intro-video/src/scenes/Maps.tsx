import React from "react";
import { AbsoluteFill, interpolate, Sequence, staticFile, useCurrentFrame } from "remotion";
import { Audio } from "@remotion/media";
import { Stage, wx } from "../Stage";
import { Person } from "../Person";
import { Vehicle } from "../Vehicle";
import { Caption } from "../Caption";
import { Dust, MapBubble, SpeedLines } from "../Fx";
import { BACK_SCALE, LANE_BACK, LANE_FRONT } from "../theme";
import { BUS_HUE, BUS_W, CAR_HUE, CAR_W, LOOKS, PERSON_H } from "../world";

export const Maps: React.FC = () => {
  const f = useCurrentFrame();
  const t = f / 30;
  const cam = 600 + f * 17; // the camera runs along with the pack
  const zoom = interpolate(f, [0, 300], [1, 1.06]);
  const rel = (sx: number) => wx(cam + sx - 540, cam); // a screen x relative to the camera
  const bob = (k: number) => Math.sin(t * 2.3 + k) * 10;
  const racers = [
    { id: "R1", x: 170, color: "#f97316", route: "shortcut" as const, at: 40, tilt: -5 },
    { id: "D1", x: 560, color: "#ef4444", route: "ring" as const, at: 78, tilt: 3 },
    { id: "D3", x: 840, color: "#22c55e", route: "portal" as const, at: 116, tilt: -3 },
  ];
  return (
    <AbsoluteFill>
      <Stage camX={cam} zoom={zoom}>
        {/* the bus rides behind the car, a second car further back */}
        <Vehicle kind="car" x={rel(360 + bob(1))} y={LANE_BACK} w={CAR_W * BACK_SCALE} hue={CAR_HUE.blue} driver={{ ...LOOKS.D2, smile: 0.6 }} shake={1.5} />
        <Vehicle kind="bus" x={rel(840 + bob(2))} y={LANE_BACK + 10} w={BUS_W * BACK_SCALE * 1.04} hue={BUS_HUE.green} driver={{ ...LOOKS.D3, smile: 0.6 }} shake={1.2} />
        <Dust x={rel(360 - 150)} y={LANE_BACK + 6} frame={f} amount={0.9} />
        <Dust x={rel(840 - 230)} y={LANE_BACK + 16} frame={f} amount={0.9} />
        <Vehicle kind="car" x={rel(580 + bob(3))} y={LANE_FRONT} w={CAR_W} hue={CAR_HUE.red} driver={{ ...LOOKS.D1, smile: 0.7 }} shake={1.8} />
        <Dust x={rel(580 - 190)} y={LANE_FRONT} frame={f} amount={1} />
        <SpeedLines x={rel(580 - 220)} y={LANE_FRONT} amount={0.7} frame={f} />
        <Person x={rel(160 + bob(4) * 0.6)} y={LANE_FRONT} h={PERSON_H} facing={1} pose="map" t={t} {...LOOKS.R1} />
        <Dust x={rel(160 - 40)} y={LANE_FRONT + 6} frame={f} amount={0.5} />
        {racers.map((r, i) => (
          <MapBubble key={r.id} x={rel(r.x + (i === 1 ? 20 : 0))} y={i === 0 ? LANE_FRONT - PERSON_H - 20 : i === 1 ? LANE_FRONT - 200 : LANE_BACK - 300} t={(f - r.at) / 30} color={r.color} route={r.route} tilt={r.tilt} scale={i === 0 ? 0.85 : 1} />
        ))}
      </Stage>
      <Caption title="Read your map" sub="Every player plans their own route" tag="PLAN" from={6} to={290} y={130} />
      <Sequence from={0} durationInFrames={300}><Audio src={staticFile("sfx/engine.mp3")} volume={0.3} loop /></Sequence>
      <Sequence from={0} durationInFrames={300}><Audio src={staticFile("sfx/run-steps.wav")} volume={0.4} /></Sequence>
      {racers.map((r) => (
        <Sequence key={r.id} from={r.at} durationInFrames={30}><Audio src={staticFile("sfx/ding.wav")} volume={0.45} /></Sequence>
      ))}
    </AbsoluteFill>
  );
};
