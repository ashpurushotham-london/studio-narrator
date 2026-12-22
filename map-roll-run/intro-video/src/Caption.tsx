import React from "react";
import { interpolate, useCurrentFrame, Easing } from "remotion";
import { C, FONT } from "./theme";
import { DiceDriftLogo } from "./DiceDriftLogo";

/** the headline at the top of the frame: slides in, holds, then leaves */
export const Caption: React.FC<{ title: string; sub?: string; from?: number; to: number; tag?: string; y?: number; logo?: number }> = ({ title, sub, from = 6, to, tag, y = 150, logo }) => {
  const f = useCurrentFrame();
  const inn = interpolate(f, [from, from + 14], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.bezier(0.16, 1, 0.3, 1) });
  const out = interpolate(f, [to - 10, to], [1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const o = Math.min(inn, out);
  if (o <= 0) return null;
  return (
    <div style={{ position: "absolute", left: 70, right: 70, top: y, textAlign: "center", fontFamily: FONT, opacity: o, translate: `0 ${(1 - inn) * 40}px` }}>
      {tag && (
        <div style={{ display: "inline-block", padding: "10px 30px", borderRadius: 999, background: C.gold, color: C.ink, fontWeight: 700, fontSize: 42, letterSpacing: 2, marginBottom: 22, boxShadow: "0 6px 0 rgba(0,0,0,.18)" }}>{tag}</div>
      )}
      {logo ? <DiceDriftLogo width={logo} /> : <div style={{ fontWeight: 700, fontSize: 112, lineHeight: 1.02, color: "#fff", textShadow: "0 7px 0 rgba(23,48,63,.35), 0 0 30px rgba(23,48,63,.35)", WebkitTextStroke: "3px rgba(23,48,63,.55)", paintOrder: "stroke fill" }}>{title}</div>}
      {sub && (
        <div style={{ marginTop: 24, display: "inline-block", maxWidth: "100%", padding: "12px 38px 14px", borderRadius: 999, background: "rgba(11,34,51,.84)", border: "3px solid rgba(255,255,255,.35)", boxShadow: "0 8px 0 rgba(0,0,0,.22)", fontWeight: 600, fontSize: 50, lineHeight: 1.15, color: "#fff" }}>{sub}</div>
      )}
    </div>
  );
};
