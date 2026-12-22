import React, { useEffect, useLayoutEffect, useMemo, useState } from "react";
import { useThree } from "@react-three/fiber";
import * as THREE from "three";
import { AbsoluteFill, cancelRender, continueRender, delayRender, Easing, interpolate, Sequence, staticFile, useCurrentFrame } from "remotion";
import { Audio } from "@remotion/media";
import { ThreeCanvas } from "@remotion/three";
import { Caption } from "../Caption";
import { Pop } from "../Fx";
import { H, rng, travel, W } from "../theme";
import { boardSvg } from "./boardSvg";
import { BOARD_H, BOARD_W, CENTER, HOMES, K, LAP_M, LOOKS, SIZE, SLOT, SPOKES, WORLD_H, WORLD_W, along, bx2x, by2z, ringPose, warp, portalCoords, OCT } from "./geo";
import { Bus, Car, Castle, Cloud, House, Sky, Stand, Tree, Walker } from "./models";

export const DRONE_FRAMES = 540;
const RISE_END = 240;
const GO = 345;
const LAKE = "#dff3ff";
const FOV = 78;

/** the board drawn flat, loaded once as the ground texture */
function useBoardTexture(): THREE.Texture | null {
  const [tex, setTex] = useState<THREE.Texture | null>(null);
  const [handle] = useState(() => delayRender("board texture"));
  useEffect(() => {
    const img = new Image();
    img.onload = () => {
      const c = document.createElement("canvas");
      c.width = BOARD_W * 2;
      c.height = BOARD_H * 2;
      c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
      const t = new THREE.CanvasTexture(c);
      t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = 16;
      setTex(t);
      continueRender(handle);
    };
    img.onerror = () => cancelRender(new Error("the board texture did not load"));
    img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(boardSvg());
  }, [handle]);
  return tex;
}

/** puts the drone camera where the timeline says, on every frame */
const Rig: React.FC<{ eye: THREE.Vector3; q: THREE.Quaternion; fov: number }> = ({ eye, q, fov }) => {
  const camera = useThree((st) => st.camera) as THREE.PerspectiveCamera;
  const invalidate = useThree((st) => st.invalidate);
  useLayoutEffect(() => {
    camera.position.copy(eye);
    camera.quaternion.copy(q);
    camera.fov = fov;
    camera.near = 0.5;
    camera.far = 3000;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    invalidate();
  });
  return null;
};

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const smooth = (v: number) => { const t = clamp01(v); return t * t * (3 - 2 * t); };

/** the drone: it climbs from 50 ft to 100 ft at the near end of the track, then stops climbing and flies forward over it */
function camPose(T: number) {
  const rise = smooth(T / RISE_END);
  const u = clamp01((T - RISE_END) / (DRONE_FRAMES - RISE_END));
  const y = lerp(15, 40, rise) - u * 2;
  const z = lerp(80, 84, rise) - 30 * Math.pow(u, 1.4);
  const x = 2.2 * Math.sin(T / 75);
  const pitch = (lerp(12, 32, rise) + u * 7) * (Math.PI / 180);
  const ahead = y / Math.tan(pitch);
  const eye = new THREE.Vector3(x, y, z);
  const target = new THREE.Vector3(x * 0.3, 0, z - ahead);
  const m = new THREE.Matrix4().lookAt(eye, target, new THREE.Vector3(0, 1, 0));
  const q = new THREE.Quaternion().setFromRotationMatrix(m);
  return { eye, q };
}

/** the two stands in the bottom corners of the lawn, along the cut corners of the track, as the game draws them */
function standSpots() {
  const { a, b, dx, dy } = OCT, tw = a - dx;
  const corner = (p: { x: number; y: number }, q: { x: number; y: number }) => {
    const mx = (p.x + q.x) / 2, my = (p.y + q.y) / 2, vx = q.x - p.x, vy = q.y - p.y, len = Math.hypot(vx, vy);
    let nx = -vy / len, ny = vx / len, ang = Math.atan2(vy, vx);
    if (nx * (mx - CENTER.x) + ny * (my - CENTER.y) < 0) { nx = -nx; ny = -ny; ang += Math.PI; }
    const d = 175;
    return { x: bx2x(mx + nx * d), z: by2z(my + ny * d), heading: -ang };
  };
  return [
    corner({ x: CENTER.x - tw, y: CENTER.y + b }, { x: CENTER.x - a, y: CENTER.y + b - dy }),
    corner({ x: CENTER.x + a, y: CENTER.y + b - dy }, { x: CENTER.x + tw, y: CENTER.y + b }),
  ];
}

function useScenery() {
  return useMemo(() => {
    const stands = standSpots();
    const houses = HOMES.map((h) => {
      const p = along(h.f, SLOT.house.s, SLOT.house.d);
      return { ...h, x: p.x, z: p.z, heading: Math.atan2(p.nz, -p.nx) };
    });
    const portals = Array.from({ length: SPOKES }, (_, j) => { const c = portalCoords(j, SPOKES); return { x: bx2x(c.x), z: by2z(c.y) }; });
    const r = rng(2026);
    const trees: { x: number; z: number; r: number; tone: number }[] = [];
    for (let tries = 0; tries < 2400 && trees.length < 64; tries++) {
      const p = ringPose(r(), 70 + r() * 330);
      const rad = 0.75 + r() * 0.55;
      if (Math.abs(p.x) > 66 || Math.abs(p.z) > 60) continue;
      if (houses.some((h) => Math.hypot(p.x - h.x, p.z - h.z) < 12)) continue;
      if (HOMES.some((h) => { const q = ringPose(h.f); return Math.hypot(p.x - q.x, p.z - q.z) < 24; })) continue;
      if (stands.some((s) => Math.hypot(p.x - s.x, p.z - s.z) < 13)) continue;
      if (portals.some((q) => Math.hypot(p.x - q.x, p.z - q.z) < 6)) continue;
      if (trees.some((o) => Math.hypot(p.x - o.x, p.z - o.z) < 4.5)) continue;
      trees.push({ x: p.x, z: p.z, r: rad, tone: Math.floor(r() * 3) });
    }
    const farm: { x: number; z: number; r: number; tone: number }[] = [];
    for (let i = 0; i < SPOKES; i++) {
      for (const [k0, k1] of [[0.78, 0.86], [0.53, 0.64]] as const) {
        const q = warp(k0 + r() * (k1 - k0), (i + 0.25 + r() * 0.5) / SPOKES);
        farm.push({ x: bx2x(q.x), z: by2z(q.y), r: 0.5 + r() * 0.25, tone: Math.floor(r() * 3) });
      }
    }
    const clouds = [[-70, 70, -150, 7], [60, 85, -190, 9], [-20, 65, -240, 8], [110, 75, -60, 7], [-120, 80, -20, 8]] as const;
    return { stands, houses, trees, farm, clouds };
  }, []);
}

/** a fading dotted trail in the player's colour behind a piece that is under way */
const Trail: React.FC<{ pts: { x: number; z: number }[]; color: string }> = ({ pts, color }) => (
  <>
    {pts.map((p, i) => (
      <mesh key={i} position={[p.x, 0.14, p.z]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[1.05 - i * 0.055, 14]} />
        <meshBasicMaterial color={color} transparent opacity={0.75 * (1 - i / pts.length)} depthWrite={false} />
      </mesh>
    ))}
  </>
);

const Burst3: React.FC<{ x: number; z: number; age: number }> = ({ x, z, age }) => {
  if (age < 0 || age > 16) return null;
  const k = age / 16;
  return (
    <mesh position={[x, 1.6, z]} scale={0.6 + k * 2.4}>
      <sphereGeometry args={[1, 14, 10]} />
      <meshBasicMaterial color="#fff2a8" transparent opacity={0.8 * (1 - k)} fog={false} />
    </mesh>
  );
};

export const DroneShot: React.FC = () => {
  const T = useCurrentFrame();
  const t = T / 30;
  const tex = useBoardTexture();
  const { stands, houses, trees, farm, clouds } = useScenery();
  const cam = camPose(T);
  const bursts: { x: number; z: number; age: number }[] = [];
  const trails: { id: number; color: string; pts: { x: number; z: number }[] }[] = [];

  const agents = HOMES.map((h, i) => {
    const look = LOOKS[i];
    type SD = { s: number; d: number };
    /** a piece moving along a path of (metres along the road, board units out): where it is, and the way it is heading */
    const at = (path: (T: number) => SD) => {
      const a = path(T), n = path(T + 1), pr = path(T - 1);
      const p = along(h.f, a.s, a.d), p2 = along(h.f, n.s, n.d), p1 = along(h.f, pr.s, pr.d);
      const dx = p2.x - p1.x, dz = p2.z - p1.z;
      return { x: p.x, z: p.z, heading: Math.hypot(dx, dz) > 0.02 ? Math.atan2(-dz, dx) : p.heading };
    };
    const waving = T > 25 + i * 9 && T < 150 + i * 9;
    const walker = (path: (T: number) => SD, pose: "stand" | "wave" | "run") => {
      const q = at(path);
      return <Walker pos={[q.x, 0, q.z]} heading={q.heading} pose={pose} t={t + i * 0.37} shirt={h.color} {...look} scale={SIZE.person} />;
    };
    const drive = (kind: "car" | "bus", delay: number, vmax: number, acc: number, merge: number): ((T: number) => SD) => (TT) => {
      const k = Math.max(0, (TT - GO - delay) / 30);
      const mine = h.mode === kind;
      const slot = SLOT[kind];
      return { s: slot.s + (mine ? travel(k, vmax, acc) : 0), d: mine ? lerp(slot.d, -8, smooth(k / merge)) : slot.d };
    };
    const carPath = drive("car", 0, 12, 10, 1.5), busPath = drive("bus", 8, 8.5, 6, 2);
    const carQ = at(carPath);
    const busQ = at(busPath);
    const trailOf = (path: (T: number) => SD) => Array.from({ length: 12 }, (_, k) => { const q = along(h.f, path(T - 3 * (k + 1)).s, path(T - 3 * (k + 1)).d); return { x: q.x, z: q.z }; });
    if (T > GO + 4) {
      const mover = h.mode === "car" ? carPath : h.mode === "bus" ? busPath : (TT: number): SD => { const k = Math.max(0, (TT - GO) / 30); return { s: SLOT.person.s + travel(k, 4.9, 14), d: lerp(SLOT.person.d, 14, smooth(k / 1.3)) }; };
      trails.push({ id: h.id, color: h.color, pts: trailOf(mover) });
    }

    let person: React.ReactNode = null;
    if (h.mode === "run") {
      const run = (TT: number): SD => { const k = Math.max(0, (TT - GO) / 30); return { s: SLOT.person.s + travel(k, 4.9, 14), d: lerp(SLOT.person.d, 14, smooth(k / 1.3)) }; };
      person = walker(T < GO ? () => SLOT.person : run, T < GO ? (waving ? "wave" : "stand") : "run");
    } else {
      // the rider jogs across the grass to the door of their vehicle, steps in (a pop), and the vehicle pulls away
      const door: SD = h.mode === "car" ? { s: SLOT.car.s, d: SLOT.car.d - 24 } : { s: SLOT.bus.s + 3.5 * SIZE.bus, d: SLOT.bus.d - 26 };
      const dist = Math.hypot(SLOT.person.s - door.s, (SLOT.person.d - door.d) * K);
      const dur = Math.ceil((dist / 7.2) * 30);
      const arrive = GO - 18, start = arrive - dur;
      const jog = (TT: number): SD => { const u = clamp01((TT - start) / dur); return { s: lerp(SLOT.person.s, door.s, u), d: lerp(SLOT.person.d, door.d, u) }; };
      if (T < start) person = walker(() => SLOT.person, waving ? "wave" : "stand");
      else if (T < arrive) person = walker(jog, "run");
      else { const q = along(h.f, door.s, door.d); bursts.push({ x: q.x, z: q.z, age: T - arrive }); }
    }
    return (
      <React.Fragment key={h.id}>
        {person}
        <Car color={h.color} pos={[carQ.x, 0, carQ.z]} heading={carQ.heading} scale={SIZE.car} />
        <Bus color={h.color} pos={[busQ.x, 0, busQ.z]} heading={busQ.heading} scale={SIZE.bus} />
      </React.Fragment>
    );
  });

  const captionY = 120;
  return (
    <AbsoluteFill style={{ background: LAKE }}>
      <ThreeCanvas width={W} height={H} flat shadows camera={{ fov: FOV, near: 0.5, far: 3000, position: [0, 15, 90] }}>
        <Rig eye={cam.eye} q={cam.q} fov={FOV - 6 * clamp01((T - RISE_END) / (DRONE_FRAMES - RISE_END))} />
        <Sky />
        <fog attach="fog" args={[LAKE, 170, 720]} />
        <ambientLight intensity={1.25} />
        <directionalLight position={[-48, 85, 42]} intensity={1.7} castShadow shadow-mapSize={[4096, 4096]} shadow-camera-left={-66} shadow-camera-right={66} shadow-camera-top={78} shadow-camera-bottom={-78} shadow-camera-near={10} shadow-camera-far={240} shadow-bias={-0.0004} />
        {clouds.map(([x, y, z, s], i) => <Cloud key={i} pos={[x + t * 0.6, y, z]} s={s} />)}
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.06, 0]}><circleGeometry args={[1000, 48]} /><meshBasicMaterial color="#86cc70" /></mesh>
        {tex && <mesh rotation={[-Math.PI / 2, 0, 0]}><planeGeometry args={[WORLD_W, WORLD_H]} /><meshBasicMaterial map={tex} /></mesh>}
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.03, 0]} receiveShadow><planeGeometry args={[150, 170]} /><shadowMaterial opacity={0.3} /></mesh>
        {stands.map((s, i) => <Stand key={i} pos={[s.x, 0, s.z]} heading={s.heading} t={t + i} />)}
        {houses.map((h) => <House key={h.id} color={h.color} pos={[h.x, 0, h.z]} heading={h.heading} t={t + h.id} />)}
        {trees.map((tr, i) => <Tree key={i} pos={[tr.x, 0, tr.z]} r={tr.r * 1.6} tone={tr.tone} />)}
        {farm.map((tr, i) => <Tree key={`f${i}`} pos={[tr.x, 0, tr.z]} r={tr.r * 1.2} tone={tr.tone} />)}
        <group scale={1.35}><Castle pos={[0, 0.05, 0]} t={t} /></group>
        {agents}
        {trails.map((tr) => <Trail key={tr.id} pts={tr.pts} color={tr.color} />)}
        {bursts.map((b, i) => <Burst3 key={i} {...b} />)}
      </ThreeCanvas>

      <Caption tag="A RACE TO THE CORE" title="Dice & Drift" logo={640} sub="Six homes. One castle." from={14} to={220} y={captionY} />
      <Caption tag="PICK YOUR RIDE" title="Walk, drive or ride" sub="Every home has all three" from={252} to={GO - 8} y={captionY} />
      <Caption title="Run, drive, race!" sub="Clockwise round the track" from={GO + 34} to={DRONE_FRAMES - 8} y={captionY} />
      <Pop text="GO!" t={(T - GO) / 30} y={420} />

      <Sequence from={0} durationInFrames={80}><Audio src={staticFile("sfx/whoosh.wav")} volume={0.3} /></Sequence>
      <Sequence from={GO - 2} durationInFrames={90}><Audio src={staticFile("sfx/whoosh.wav")} volume={0.5} /></Sequence>
      <Sequence from={GO} durationInFrames={60}><Audio src={staticFile("sfx/car-start.mp3")} volume={0.8} /></Sequence>
      <Sequence from={GO + 14} durationInFrames={60}><Audio src={staticFile("sfx/bus-horn.mp3")} volume={0.5} /></Sequence>
      <Sequence from={GO} durationInFrames={DRONE_FRAMES - GO}><Audio src={staticFile("sfx/engine.mp3")} volume={0.35} loop /></Sequence>
      <Sequence from={GO} durationInFrames={DRONE_FRAMES - GO}><Audio src={staticFile("sfx/man-running.mp3")} volume={0.8} loop /></Sequence>
      {[GO - 18].map((b, i) => <Sequence key={i} from={b} durationInFrames={20}><Audio src={staticFile("sfx/pop.wav")} volume={0.6} /></Sequence>)}
    </AbsoluteFill>
  );
};

export { Easing, interpolate, K, LAP_M };
