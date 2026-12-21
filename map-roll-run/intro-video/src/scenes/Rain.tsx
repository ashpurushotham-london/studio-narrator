import React from "react";
import { AbsoluteFill, interpolate, Sequence, staticFile, useCurrentFrame, Easing } from "remotion";
import { Audio } from "@remotion/media";
import { Stage, wx } from "../Stage";
import { Vehicle, carHand } from "../Vehicle";
import { Caption } from "../Caption";
import { Burst, Dust, RainCard, RainCloud, SpeedLines } from "../Fx";
import { FONT, LANE_FRONT } from "../theme";
import { CAR_HUE, CAR_W, LOOKS } from "../world";

const THROW = 76; // the card leaves the hand
const HIT = 100; // and lands
const ease = Easing.out(Easing.cubic);
const cl = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;

export const Rain: React.FC = () => {
  const f = useCurrentFrame();
  const cam = 400 + f * 19;
  const rel = (sx: number) => wx(cam + sx - 540, cam);
  const th = Math.max(0, (f - HIT) / 30);
  // the victim slows down in the rain; the thrower goes past
  const p2x = 800 - (f > HIT ? 580 * ease(Math.min(1, th / 4.4)) : 0);
  const p1x = 330 + (f > HIT ? 560 * ease(Math.min(1, th / 3.2)) : 0);
  const ext = interpolate(f, [34, 52, THROW + 6, THROW + 24], [0, 1, 1, 0], cl);
  const holding = f < THROW;
  const p1y = LANE_FRONT, p2y = LANE_FRONT;
  const hand = carHand(rel(p1x), p1y, CAR_W, ext);
  // the card's flight: an arc from the hand to the roof of the other car
  const k = interpolate(f, [THROW, HIT], [0, 1], cl);
  const target = { x: rel(p2x) + 10, y: p2y - 120 };
  const cardX = hand.x + (target.x - hand.x) * k;
  const cardY = hand.y + (target.y - hand.y) * k - Math.sin(k * Math.PI) * 220;
  const flying = f >= THROW && f < HIT;
  const wobble = f > HIT ? Math.max(0, 1 - th / 3) * 3 : 0;
  return (
    <AbsoluteFill>
      <Stage camX={cam}>
        <Vehicle kind="car" x={rel(p2x)} y={p2y} w={CAR_W} hue={CAR_HUE.blue} driver={{ ...LOOKS.D2, smile: f > HIT ? -0.6 : 0.5 }} shake={1.6 + wobble} />
        <Dust x={rel(p2x) - 190} y={p2y} frame={f} amount={f > HIT ? Math.max(0.15, 1 - th / 2) : 1} />
        <Vehicle
          kind="car"
          x={rel(p1x)}
          y={p1y}
          w={CAR_W}
          hue={CAR_HUE.red}
          driver={{ ...LOOKS.D1, smile: f > HIT + 30 ? 1 : 0.6 }}
          shake={1.8}
          arm={ext > 0 ? { ext, card: holding ? <g transform="translate(-52 -138) rotate(-10 52 138)"><foreignObject width={100} height={150} overflow="visible"><div style={{ width: 100, height: 150 }}><RainCard w={100} glow={Math.min(1, ext)} /></div></foreignObject></g> : null } : null}
        />
        <Dust x={rel(p1x) - 190} y={p1y} frame={f} amount={1} />
        <SpeedLines x={rel(p1x) - 220} y={p1y} amount={f > HIT + 20 ? Math.min(1, (f - HIT - 20) / 25) : 0.3} frame={f} />
        {f > HIT + 2 && <RainCloud x={rel(p2x) + 20} y={p2y - 330} t={(f - HIT - 2) / 30} />}
        {f > HIT + 2 && f < HIT + 70 && <Burst x={rel(p2x) + 20} y={p2y - 110} t={(f - HIT) / 30} color="#c4a8ff" size={130} life={0.9} />}
      </Stage>
      {flying && (
        <div style={{ position: "absolute", left: cardX - 60, top: cardY - 87 + 150, rotate: `${k * 900 - 20}deg` }}>
          <RainCard w={120} glow={1} />
        </div>
      )}
      {f > HIT + 12 && (
        <div style={{ position: "absolute", left: 0, right: 0, top: 640, textAlign: "center", fontFamily: FONT, fontWeight: 700, fontSize: 70, color: "#fff", opacity: interpolate(f, [HIT + 12, HIT + 24, HIT + 120, HIT + 134], [0, 1, 1, 0], cl) }}>
          <span style={{ background: "#7c3aed", padding: "10px 32px", borderRadius: 999, border: "6px solid #fff", boxShadow: "0 8px 0 rgba(0,0,0,.25)" }}>Roll halved!</span>
        </div>
      )}
      <Caption title="Play power cards" sub="Rain Pain slows a rival down" tag="CARDS" from={6} to={225} y={130} />
      <Sequence from={0} durationInFrames={230}><Audio src={staticFile("sfx/engine.mp3")} volume={0.3} loop /></Sequence>
      <Sequence from={THROW - 4} durationInFrames={24}><Audio src={staticFile("sfx/swish.wav")} volume={0.7} /></Sequence>
      <Sequence from={HIT - 1} durationInFrames={40}><Audio src={staticFile("sfx/zap.wav")} volume={0.7} /></Sequence>
      <Sequence from={HIT} durationInFrames={110}><Audio src={staticFile("sfx/rain.mp3")} volume={0.55} /></Sequence>
      <Sequence from={32} durationInFrames={30}><Audio src={staticFile("sfx/pat.wav")} volume={0.5} /></Sequence>
      <Sequence from={HIT + 30} durationInFrames={60}><Audio src={staticFile("sfx/whoosh.wav")} volume={0.5} /></Sequence>
    </AbsoluteFill>
  );
};
