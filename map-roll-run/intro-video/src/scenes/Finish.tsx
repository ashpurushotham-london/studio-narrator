import React from "react";
import { AbsoluteFill, Img, interpolate, Sequence, staticFile, useCurrentFrame, Easing } from "remotion";
import { Audio } from "@remotion/media";
import { Stage, wx } from "../Stage";
import { Vehicle, carHand } from "../Vehicle";
import { Caption } from "../Caption";
import { Burst, Dust, Pop, SpeedLines } from "../Fx";
import { CastleBack, CastleFront, Confetti, Lake } from "../Castle";
import { Die } from "../Die";
import { C, FONT, LANE_FRONT } from "../theme";
import { CAR_HUE, CAR_W, LOOKS } from "../world";

const cl = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;
const smooth = (a: number, b: number, f: number) => {
  const k = Math.min(1, Math.max(0, (f - a) / (b - a)));
  return k * k * (3 - 2 * k);
};
/** the car's speed in px/s: cruising, then flat out for the Core, then easing off at the gate */
const speed = (f: number) => 600 + 420 * smooth(140, 190, f) - 440 * smooth(235, 300, f);
const posAt = (f: number) => {
  let x = 300;
  for (let i = 0; i < f; i++) x += speed(i) / 30;
  return x;
};
const GATE_FRAME = 300;
const CASTLE_X = posAt(GATE_FRAME);
const CASTLE_BASE = 1212; // the castle stands on an island in a lake on the far side of the track
const SHORE_Y = 1378; // where the water meets the road

const THROW = 38;
const LAND = 98;

export const Finish: React.FC = () => {
  const f = useCurrentFrame();
  const arrive = GATE_FRAME - 6; // the car is at the gate
  const ENTER = 262; // the car is lined up with the causeway
  const xc = f < 235 ? posAt(f) : interpolate(f, [235, ENTER], [posAt(235), CASTLE_X], { ...cl });
  const cam = f < 235 ? xc + 210 : interpolate(f, [235, ENTER + 6], [posAt(235) + 210, CASTLE_X - 6], { ...cl, easing: Easing.inOut(Easing.quad) });
  const zoom = interpolate(f, [270, 330], [1, 1.5], { ...cl, easing: Easing.inOut(Easing.quad) });
  // the last stretch: the car turns into the screen and drives up to the gate
  const turn = interpolate(f, [ENTER, arrive], [0, 1], { ...cl, easing: Easing.inOut(Easing.quad) });
  const inside = interpolate(f, [arrive, GATE_FRAME + 8], [0, 1], cl); // rolling through the gate
  const carY = LANE_FRONT + (CASTLE_BASE - 6 - LANE_FRONT) * turn - inside * 14;
  const carScale = 1 - 0.58 * turn - 0.16 * inside;
  const carOpacity = interpolate(f, [GATE_FRAME + 2, GATE_FRAME + 12], [1, 0], cl);
  const carScreenX = wx(xc, cam);
  const ext = interpolate(f, [14, 34, THROW + 4, THROW + 18], [0, 1, 1, 0], cl);
  const dieInHand = f < THROW;
  const hand = carHand(carScreenX, LANE_FRONT, CAR_W, ext);
  const hover = { x: carScreenX + 130, y: LANE_FRONT - 560 };
  const k = interpolate(f, [THROW, LAND - 36], [0, 1], { ...cl, easing: Easing.out(Easing.quad) });
  const dx = hand.x + (hover.x - hand.x) * k;
  const dy = hand.y + (hover.y - hand.y) * k - Math.sin(k * Math.PI) * 130;
  const tumbling = f >= THROW && f < LAND;
  const face = tumbling ? (Math.floor(f / 3) % 5) + 1 : 6;
  const settle = f >= LAND ? interpolate(f, [LAND, LAND + 10, LAND + 22], [1.45, 0.92, 1], cl) : 1;
  const dieSpin = tumbling ? (f - THROW) * 22 : 0;
  const dieOut = interpolate(f, [150, 172], [1, 0], cl);
  const glowT = f >= GATE_FRAME ? (f - GATE_FRAME) / 30 : 0;
  const flash = f >= GATE_FRAME + 6 && f < GATE_FRAME + 10 ? 0.8 : 0;
  const cardIn = (d: number) => interpolate(f, [335 + d, 335 + d + 14], [0, 1], { ...cl, easing: Easing.bezier(0.16, 1, 0.3, 1) });
  const over = interpolate(f, [330, 352], [0, 0.72], cl);
  const CAR = (
        <Vehicle
          kind="car"
          x={carScreenX}
          y={carY}
          w={CAR_W}
          scaleBy={carScale}
          hue={CAR_HUE.red}
          opacity={carOpacity}
          shake={f < GATE_FRAME ? 1.8 : 0}
          driver={{ ...LOOKS.D1, smile: f >= LAND - 4 ? 1 : 0.5 }}
          arm={ext > 0 ? { ext, card: dieInHand ? <g transform="translate(-20 -44)"><foreignObject width={60} height={60} overflow="visible"><div style={{ width: 60, height: 60 }}><Die n={6} size={52} /></div></foreignObject></g> : null } : null}
        />
  );
  return (
    <AbsoluteFill>
      <Stage camX={cam} zoom={zoom} focusY={CASTLE_BASE}>
        <Lake x={wx(CASTLE_X, cam)} frame={f} shoreY={SHORE_Y} baseY={CASTLE_BASE} />
        <CastleBack x={wx(CASTLE_X, cam)} base={CASTLE_BASE} glow={glowT} />
        {f >= arrive && CAR}
        <CastleFront x={wx(CASTLE_X, cam)} base={CASTLE_BASE} frame={f} />
        {f < arrive && CAR}
        {f < 250 && <Dust x={carScreenX - 190} y={LANE_FRONT} frame={f} amount={1} />}
        {f < 270 && <SpeedLines x={carScreenX - 220} y={LANE_FRONT} amount={f > 140 ? Math.min(1, (f - 140) / 30) : 0.3} frame={f} />}
        {f >= LAND && f < LAND + 22 && <Burst x={hover.x} y={hover.y} t={(f - LAND) / 30} color="#ffd34d" size={110} life={0.7} />}
        {f >= GATE_FRAME + 4 && <Burst x={wx(CASTLE_X, cam)} y={CASTLE_BASE - 120} t={(f - GATE_FRAME - 4) / 30} color="#fff3a8" size={200} n={14} life={1} />}
        {(f >= THROW && f < 172) && (
          <div style={{ position: "absolute", left: (f < LAND ? dx : hover.x) - 75, top: (f < LAND ? dy : hover.y + Math.sin((f - LAND) / 4) * 4) - 75, scale: String(settle * dieOut), opacity: dieOut }}>
            <Die n={face} size={150} rotate={dieSpin} glow={f >= LAND ? 1 : 0} />
          </div>
        )}
      </Stage>
      <AbsoluteFill style={{ background: "#fff", opacity: flash }} />
      <Confetti frame={f} from={GATE_FRAME + 2} />
      <Caption title="Roll the dice" sub="Luck decides how far you go" tag="ROLL" from={6} to={140} y={130} />
      <Caption title="Reach the Core" sub="Find your key, then race to the gate" tag="WIN" from={190} to={GATE_FRAME + 14} y={130} />
      <Pop text="6!" t={(f - LAND) / 30} y={430} size={260} />
      {/* title card */}
      <AbsoluteFill style={{ background: "#0b2233", opacity: over }} />
      {f >= 335 && (
        <AbsoluteFill style={{ fontFamily: FONT, alignItems: "center", textAlign: "center" }}>
          <div style={{ position: "absolute", top: 300, left: 0, right: 0, opacity: cardIn(0), scale: String(0.8 + 0.2 * cardIn(0)) }}>
            <div style={{ fontWeight: 700, fontSize: 190, lineHeight: 0.95, color: "#fff", WebkitTextStroke: "8px #17303f", paintOrder: "stroke fill", textShadow: "0 12px 0 rgba(0,0,0,.35)" }}>Map, Roll</div>
            <div style={{ fontWeight: 700, fontSize: 190, lineHeight: 0.95, color: C.gold, WebkitTextStroke: "8px #17303f", paintOrder: "stroke fill", textShadow: "0 12px 0 rgba(0,0,0,.35)" }}>&amp; Run</div>
            <div style={{ marginTop: 26, display: "inline-block", background: "#fff", color: C.ink, fontWeight: 700, fontSize: 60, padding: "8px 40px", borderRadius: 999, opacity: cardIn(8) }}>Transport Edition</div>
          </div>
          <div style={{ position: "absolute", top: 1010, left: 0, right: 0, display: "flex", justifyContent: "center", gap: 36 }}>
            {[
              { src: "img/walker-man.svg", ring: "#f97316", label: "Walk", flip: true },
              { src: "img/car.svg", ring: "#ef4444", label: "Drive", flip: false },
              { src: "img/bus.svg", ring: "#22c55e", label: "Ride", flip: false },
            ].map((t, i) => (
              <div key={t.label} style={{ opacity: cardIn(14 + i * 6), translate: `0 ${(1 - cardIn(14 + i * 6)) * 60}px` }}>
                <div style={{ width: 250, height: 250, borderRadius: "50%", background: "#fff", border: `14px solid ${t.ring}`, display: "grid", placeItems: "center", boxShadow: "0 10px 0 rgba(0,0,0,.3)" }}>
                  <Img src={staticFile(t.src)} style={{ width: t.label === "Walk" ? 150 : 190, height: 150, objectFit: "contain", scale: t.flip ? "-1 1" : "1 1" }} />
                </div>
                <div style={{ marginTop: 14, fontWeight: 700, fontSize: 52, color: "#fff", textShadow: "0 4px 0 rgba(0,0,0,.4)" }}>{t.label}</div>
              </div>
            ))}
          </div>
          <div style={{ position: "absolute", top: 1480, left: 0, right: 0, opacity: cardIn(34), translate: `0 ${(1 - cardIn(34)) * 40}px` }}>
            <div style={{ display: "inline-block", background: C.gold, color: C.ink, fontWeight: 700, fontSize: 64, padding: "16px 48px", borderRadius: 999, boxShadow: "0 10px 0 rgba(0,0,0,.3)" }}>Race to the Core</div>
            <div style={{ marginTop: 34, color: "#fff", fontWeight: 500, fontSize: 48, textShadow: "0 3px 0 rgba(0,0,0,.4)" }}>Play on your phone with a room code</div>
            <div style={{ marginTop: 14, color: "#bfe3ff", fontWeight: 500, fontSize: 42 }}>studio-narrator.netlify.app/maprollrun</div>
          </div>
        </AbsoluteFill>
      )}
      <Sequence from={0} durationInFrames={GATE_FRAME + 10}><Audio src={staticFile("sfx/engine.mp3")} volume={0.32} loop /></Sequence>
      <Sequence from={THROW - 6} durationInFrames={20}><Audio src={staticFile("sfx/swish.wav")} volume={0.6} /></Sequence>
      <Sequence from={THROW + 6} durationInFrames={70}><Audio src={staticFile("sfx/dice-roll.mp3")} volume={0.9} /></Sequence>
      <Sequence from={LAND} durationInFrames={40}><Audio src={staticFile("sfx/ding.wav")} volume={0.6} /></Sequence>
      <Sequence from={185} durationInFrames={60}><Audio src={staticFile("sfx/whoosh.wav")} volume={0.55} /></Sequence>
      <Sequence from={GATE_FRAME - 2} durationInFrames={90}><Audio src={staticFile("sfx/fanfare.wav")} volume={0.8} /></Sequence>
    </AbsoluteFill>
  );
};
