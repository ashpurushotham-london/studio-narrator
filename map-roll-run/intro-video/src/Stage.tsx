import React from "react";
import { AbsoluteFill } from "remotion";
import { Backdrop } from "./Backdrop";
import { W } from "./theme";

/**
 * The side-on world. Children are placed with `wx(x)`: a world x turned into a screen x for this camera.
 * `zoom` < 1 pulls the camera back (it scales everything about the ground line).
 */
/** the whole world sits this far down the frame, which leaves the sky for the headline */
export const DY = 150;

export const Stage: React.FC<{ camX: number; zoom?: number; focusY?: number; children: React.ReactNode }> = ({ camX, zoom = 1, focusY = 1450, children }) => (
  <AbsoluteFill style={{ overflow: "hidden", background: "#c9ecff" }}>
    <AbsoluteFill style={{ scale: String(zoom), transformOrigin: `${W / 2}px ${focusY}px`, translate: `0 ${DY}px` }}>
      <Backdrop camX={camX} />
      {children}
    </AbsoluteFill>
  </AbsoluteFill>
);

export const wx = (x: number, camX: number) => x - camX + W / 2;
