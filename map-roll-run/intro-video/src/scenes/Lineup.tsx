import React from "react";
import { interpolate, useCurrentFrame, Easing } from "remotion";
import { AbsoluteFill } from "remotion";
import { Stage, wx } from "../Stage";
import { Person } from "../Person";
import { Vehicle } from "../Vehicle";
import { Caption } from "../Caption";
import { BACK_SCALE, LANE_BACK, LANE_FRONT } from "../theme";
import { BUS_W, CAR_W, LINEUP, LOOKS, PARKED, PERSON_H } from "../world";

export const LINEUP_CAM = (f: number) => interpolate(f, [0, 300], [780, 2020], { easing: Easing.inOut(Easing.quad), extrapolateRight: "clamp" });
export const ZOOM = 1;

export const Lineup: React.FC = () => {
  const f = useCurrentFrame();
  const t = f / 30;
  const cam = LINEUP_CAM(f);
  const pairs: [keyof typeof LINEUP, keyof typeof LINEUP][] = [["D1", "R1"], ["R2", "D2"], ["D3", "D4"]];
  // each pair meets, shakes hands for a few seconds, and lets go
  const shakeAt = (i: number) => 70 + i * 28;
  const shakeAmt = (i: number) => interpolate(f, [shakeAt(i), shakeAt(i) + 12, shakeAt(i) + 120, shakeAt(i) + 140], [0, 1, 1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  return (
    <AbsoluteFill>
    <Stage camX={cam} zoom={ZOOM}>
      {Object.entries(PARKED).map(([k, v]) => (
        <Vehicle key={k} kind={v.kind} x={wx(v.x, cam)} y={LANE_BACK} w={(v.kind === "car" ? CAR_W : BUS_W) * BACK_SCALE} hue={v.hue} />
      ))}
      {pairs.map(([a, b], i) => {
        const s = shakeAmt(i);
        return (
          <React.Fragment key={a}>
            {[
              { id: a, face: 1 as const },
              { id: b, face: -1 as const },
            ].map(({ id, face }) => (
              <Person
                key={id}
                x={wx(LINEUP[id].x, cam)}
                y={LANE_FRONT}
                h={PERSON_H}
                facing={face}
                pose={s > 0.05 ? "shake" : "stand"}
                shake={s}
                t={t + (id.charCodeAt(1) % 3) * 0.4}
                {...LOOKS[id]}
              />
            ))}
          </React.Fragment>
        );
      })}
    </Stage>
    <Caption title="Map, Roll & Run" tag="A RACE TO THE CORE" sub="Meet your rivals" from={10} to={285} y={130} />
    </AbsoluteFill>
  );
};
