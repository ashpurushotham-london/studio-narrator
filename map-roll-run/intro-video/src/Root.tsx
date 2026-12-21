import React from "react";
import { Composition, Folder } from "remotion";
import { MapRollRunIntro, SCENES, TOTAL } from "./MapRollRunIntro";
import { FPS, H, W } from "./theme";

export const RemotionRoot: React.FC = () => (
  <>
    <Composition id="MapRollRunIntro" component={MapRollRunIntro} width={W} height={H} fps={FPS} durationInFrames={TOTAL} />
    <Folder name="Scenes">
      {SCENES.map(({ name, frames, Comp }) => (
        <Composition key={name} id={name.replace(/[^A-Za-z]/g, "")} component={Comp} width={W} height={H} fps={FPS} durationInFrames={frames} />
      ))}
    </Folder>
  </>
);
