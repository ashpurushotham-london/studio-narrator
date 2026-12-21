import React from "react";
import { AbsoluteFill, interpolate, Series, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { Audio } from "@remotion/media";
import { Lineup } from "./scenes/Lineup";
import { Go } from "./scenes/Go";
import { Maps } from "./scenes/Maps";
import { Rain } from "./scenes/Rain";
import { Crash } from "./scenes/Crash";
import { Finish } from "./scenes/Finish";

export const SCENES = [
  { name: "Line-up", frames: 300, Comp: Lineup },
  { name: "Go", frames: 300, Comp: Go },
  { name: "Maps", frames: 300, Comp: Maps },
  { name: "Rain Pain", frames: 230, Comp: Rain },
  { name: "Crash", frames: 220, Comp: Crash },
  { name: "Finish", frames: 450, Comp: Finish },
] as const;
export const TOTAL = SCENES.reduce((a, s) => a + s.frames, 0);

/** a short dip to black between two scenes, so each cut has a beat */
const Dip: React.FC<{ first?: boolean; last?: boolean; children: React.ReactNode }> = ({ first, last, children }) => {
  const f = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();
  const inn = first ? 0 : interpolate(f, [0, 7], [1, 0], { extrapolateRight: "clamp" });
  const out = last ? 0 : interpolate(f, [durationInFrames - 7, durationInFrames], [0, 1], { extrapolateLeft: "clamp" });
  return (
    <AbsoluteFill>
      {children}
      <AbsoluteFill style={{ background: "#0b2233", opacity: Math.max(inn, out) }} />
    </AbsoluteFill>
  );
};

export const MapRollRunIntro: React.FC = () => (
  <AbsoluteFill style={{ background: "#0b2233" }}>
    <Series>
      {SCENES.map(({ name, frames, Comp }, i) => (
        <Series.Sequence key={name} name={name} durationInFrames={frames}>
          <Dip first={i === 0} last={i === SCENES.length - 1}>
            <Comp />
          </Dip>
        </Series.Sequence>
      ))}
    </Series>
    <Audio src={staticFile("sfx/music.mp3")} volume={0.3} />
  </AbsoluteFill>
);
