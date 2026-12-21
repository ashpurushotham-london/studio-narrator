import React from "react";
import { AbsoluteFill, interpolate, Sequence, staticFile, useCurrentFrame, Easing } from "remotion";
import { Audio } from "@remotion/media";
import { Stage, wx } from "../Stage";
import { Person } from "../Person";
import { Vehicle } from "../Vehicle";
import { Caption } from "../Caption";
import { Burst, Dust, Pop, SpeedLines } from "../Fx";
import { BACK_SCALE, LANE_BACK, LANE_FRONT, travel } from "../theme";
import { BUS_W, CAR_W, LINEUP, LOOKS, PARKED, PERSON_H, RIDES } from "../world";

const GO = 175; // the frame the engines start
const cam = (f: number) =>
  f < 40 ? 1050 : f < 100 ? interpolate(f, [40, 100], [1050, 1700], { easing: Easing.inOut(Easing.quad) }) : interpolate(f, [100, 160], [1700, 2150], { easing: Easing.inOut(Easing.quad), extrapolateRight: "clamp" });

const BOARD: Record<string, number> = { D1: 34, D2: 88, D3: 128, D4: 150 }; // the frame each driver gets in
const SPEED = { person: [330, 260], car: [1150, 560], bus: [820, 400] } as const;

export const Go: React.FC = () => {
  const f = useCurrentFrame();
  const t = f / 30;
  const c = cam(f);
  const since = Math.max(0, (f - GO) / 30);
  const dx = (kind: "person" | "car" | "bus") => travel(since, SPEED[kind][0], SPEED[kind][1]);

  const ids = Object.keys(LINEUP) as (keyof typeof LINEUP)[];
  const parked = PARKED;
  return (
    <AbsoluteFill>
      <Stage camX={c} zoom={1}>
        {Object.entries(parked).map(([k, v]) => {
          const driver = (Object.keys(RIDES) as (keyof typeof RIDES)[]).find((d) => RIDES[d] === k);
          const aboard = driver ? f >= BOARD[driver] + 10 : false;
          const moving = !!driver && f >= GO;
          const x = v.x + (moving ? dx(v.kind) : 0);
          const speed = moving ? Math.min(1, since / 1.2) : 0;
          return (
            <React.Fragment key={k}>
              <Vehicle
                kind={v.kind}
                x={wx(x, c)}
                y={LANE_BACK + (moving ? interpolate(since, [0.5, 1.6], [0, 110], { extrapolateRight: "clamp", extrapolateLeft: "clamp", easing: Easing.inOut(Easing.quad) }) : 0)}
                w={(v.kind === "car" ? CAR_W : BUS_W) * (moving ? interpolate(since, [0.5, 1.6], [BACK_SCALE, 1], { extrapolateRight: "clamp", extrapolateLeft: "clamp" }) : BACK_SCALE)}
                hue={v.hue}
                driver={aboard ? { smile: interpolate(f, [BOARD[driver!] + 10, BOARD[driver!] + 24], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }), ...LOOKS[driver!] } : null}
                shake={moving ? 1.5 * speed : aboard ? 0.8 : 0}
                tilt={moving ? -Math.min(2, since * 2) : 0}
              />
              {moving && <Dust x={wx(x, c) - (v.kind === "car" ? CAR_W : BUS_W) * 0.45} y={LANE_BACK + 110} frame={f} amount={speed} />}
              {moving && <SpeedLines x={wx(x, c) - (v.kind === "car" ? CAR_W : BUS_W) * 0.5} y={LANE_BACK + 110} amount={speed * 0.9} frame={f} dir={1} />}
            </React.Fragment>
          );
        })}
        {ids.map((id) => {
          const x0 = LINEUP[id].x;
          const ride = RIDES[id as keyof typeof RIDES];
          const isDriver = !!ride;
          // drivers jog to the door and climb in; runners wait for the start
          if (isDriver) {
            const b = BOARD[id];
            const veh = parked[ride];
            const doorX = veh.x - (veh.kind === "car" ? 40 : 160);
            const k = interpolate(f, [b - 26, b], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.inOut(Easing.quad) });
            const x = x0 + (doorX - x0) * k;
            const y = LANE_FRONT + (LANE_BACK + 6 - LANE_FRONT) * k;
            const h = PERSON_H * (1 + (BACK_SCALE - 1) * k);
            if (f > b + 2) return <Burst key={id} x={wx(doorX, c)} y={LANE_BACK - 60} t={(f - b) / 30} color="#fff" size={70} n={8} life={0.5} />;
            return <Person key={id} x={wx(x, c)} y={y} h={h} facing={doorX >= x0 ? 1 : -1} pose={k > 0.02 && k < 1 ? "run" : "stand"} t={t} {...LOOKS[id]} />;
          }
          // runners: warm up, then take off
          const run = f >= GO;
          const x = x0 + (run ? dx("person") : 0);
          return (
            <React.Fragment key={id}>
              <Person x={wx(x, c)} y={LANE_FRONT} h={PERSON_H} facing={1} pose={run ? "run" : "stand"} t={run ? since : t} {...LOOKS[id]} />
              {run && <Dust x={wx(x, c) - 30} y={LANE_FRONT + 6} frame={f} amount={Math.min(1, since) * 0.6} />}
            </React.Fragment>
          );
        })}
      </Stage>
      <Caption title="Choose your ride" sub="Walk · drive a car · take the bus" from={4} to={GO - 6} tag="PICK A TRANSPORT" y={130} />
      <Caption title="Run, drive, race!" sub="Everyone goes at their own speed" tag="ON YOUR WAY" from={GO + 40} to={296} y={130} />
      <Pop text="GO!" t={(f - GO) / 30} y={420} />
      {/* sound */}
      {Object.values(BOARD).map((b, i) => (
        <Sequence key={i} from={b + 2} durationInFrames={20}><Audio src={staticFile("sfx/pop.wav")} volume={0.6} /></Sequence>
      ))}
      <Sequence from={GO - 2} durationInFrames={90}><Audio src={staticFile("sfx/whoosh.wav")} volume={0.5} /></Sequence>
      <Sequence from={GO} durationInFrames={60}><Audio src={staticFile("sfx/car-start.mp3")} volume={0.8} /></Sequence>
      <Sequence from={GO + 14} durationInFrames={60}><Audio src={staticFile("sfx/bus-horn.mp3")} volume={0.5} /></Sequence>
      <Sequence from={GO} durationInFrames={300 - GO}><Audio src={staticFile("sfx/engine.mp3")} volume={0.35} loop /></Sequence>
      <Sequence from={GO} durationInFrames={300 - GO}><Audio src={staticFile("sfx/run-steps.wav")} volume={0.45} /></Sequence>
    </AbsoluteFill>
  );
};
