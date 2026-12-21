import React, { useMemo } from "react";
import * as THREE from "three";

/**
 * Low-poly toy models. Every model faces +X and stands on y = 0, so one heading angle points a walker, a car and a bus the same way.
 * Local -Z is the left-hand side of travel (the outside of the clockwise track, where the houses are), +Z the right.
 */
type V3 = [number, number, number];
const GLASS = "#27344e";
const DARK = "#1b1e26";

const B: React.FC<{ s: V3; p: V3; c: string; e?: string; ei?: number; r?: number; m?: number; cast?: boolean }> = ({ s, p, c, e, ei = 1, r = 0.75, m = 0, cast = true }) => (
  <mesh position={p} castShadow={cast}>
    <boxGeometry args={s} />
    <meshStandardMaterial color={c} roughness={r} metalness={m} emissive={e ?? "#000000"} emissiveIntensity={e ? ei : 0} />
  </mesh>
);
const Wheel: React.FC<{ p: V3; r: number; w: number }> = ({ p, r, w }) => (
  <mesh position={p} rotation={[Math.PI / 2, 0, 0]} castShadow>
    <cylinderGeometry args={[r, r, w, 16]} />
    <meshStandardMaterial color={DARK} roughness={0.9} />
  </mesh>
);

export const Car: React.FC<{ color: string; pos: V3; heading: number; scale?: number }> = ({ color, pos, heading, scale = 1 }) => (
  <group position={pos} rotation={[0, heading, 0]} scale={scale}>
    <B s={[4.8, 0.85, 2.2]} p={[0, 0.78, 0]} c={color} r={0.45} m={0.25} />
    <B s={[2.4, 0.75, 1.95]} p={[-0.3, 1.55, 0]} c={GLASS} r={0.15} m={0.4} />
    <B s={[2.1, 0.14, 1.95]} p={[-0.3, 1.99, 0]} c={color} r={0.45} m={0.25} />
    <B s={[1.1, 0.04, 0.5]} p={[1.45, 1.21, 0]} c="#ffffff" />
    <B s={[0.12, 0.3, 2.0]} p={[2.42, 0.55, 0]} c={DARK} />
    <B s={[0.08, 0.26, 0.5]} p={[2.42, 0.95, 0.7]} c="#fff6c2" e="#fff0a0" ei={1.2} />
    <B s={[0.08, 0.26, 0.5]} p={[2.42, 0.95, -0.7]} c="#fff6c2" e="#fff0a0" ei={1.2} />
    <B s={[0.08, 0.26, 0.5]} p={[-2.42, 0.95, 0.7]} c="#ff3b3b" e="#ff2020" ei={0.8} />
    <B s={[0.08, 0.26, 0.5]} p={[-2.42, 0.95, -0.7]} c="#ff3b3b" e="#ff2020" ei={0.8} />
    <B s={[0.55, 0.1, 2.1]} p={[-2.15, 1.6, 0]} c={color} r={0.5} />
    <B s={[0.1, 0.4, 0.1]} p={[-2.15, 1.35, 0.8]} c={DARK} />
    <B s={[0.1, 0.4, 0.1]} p={[-2.15, 1.35, -0.8]} c={DARK} />
    {[1.5, -1.5].flatMap((x) => [1.1, -1.1].map((z) => <Wheel key={`${x}${z}`} p={[x, 0.46, z]} r={0.46} w={0.42} />))}
  </group>
);

export const Bus: React.FC<{ color: string; pos: V3; heading: number; scale?: number }> = ({ color, pos, heading, scale = 1 }) => (
  <group position={pos} rotation={[0, heading, 0]} scale={scale}>
    <B s={[10, 2.2, 2.7]} p={[0, 1.7, 0]} c={color} r={0.5} m={0.15} />
    <B s={[10.04, 0.5, 2.74]} p={[0, 0.95, 0]} c="#f4f4f4" r={0.6} />
    <B s={[8.8, 0.95, 2.76]} p={[-0.3, 2.15, 0]} c={GLASS} r={0.15} m={0.4} />
    <B s={[9.9, 0.18, 2.5]} p={[0, 2.9, 0]} c="#f1f1f1" r={0.6} />
    <B s={[0.08, 1.25, 2.3]} p={[5.02, 2.0, 0]} c={GLASS} r={0.15} m={0.4} />
    <B s={[0.1, 0.34, 1.4]} p={[5.03, 2.78, 0]} c="#ffb320" e="#ffb320" ei={1} />
    <B s={[0.1, 0.3, 0.55]} p={[5.03, 1.0, 0.9]} c="#fff6c2" e="#fff0a0" ei={1.2} />
    <B s={[0.1, 0.3, 0.55]} p={[5.03, 1.0, -0.9]} c="#fff6c2" e="#fff0a0" ei={1.2} />
    <B s={[0.1, 0.3, 0.55]} p={[-5.03, 1.0, 0.9]} c="#ff3b3b" e="#ff2020" ei={0.8} />
    <B s={[0.1, 0.3, 0.55]} p={[-5.03, 1.0, -0.9]} c="#ff3b3b" e="#ff2020" ei={0.8} />
    {/* the door is on the right-hand side, next to the front, on the kerb side */}
    <B s={[1.3, 1.9, 0.06]} p={[3.5, 1.55, 1.37]} c="#16324a" r={0.3} />
    {[3.4, -3.4].flatMap((x) => [1.25, -1.25].map((z) => <Wheel key={`${x}${z}`} p={[x, 0.62, z]} r={0.62} w={0.5} />))}
  </group>
);

export type Pose = "stand" | "wave" | "run";
/** a runner about 2.5 m tall (toy scale) */
export const Walker: React.FC<{ pos: V3; heading: number; pose: Pose; t: number; shirt: string; shorts: string; skin: string; hair: string; scale?: number }> = ({ pos, heading, pose, t, shirt, shorts, skin, hair, scale = 1 }) => {
  const run = pose === "run";
  const ph = t * (run ? 11.5 : 0);
  const sw = run ? Math.sin(ph) * 0.95 : 0;
  const bob = run ? Math.abs(Math.sin(ph)) * 0.12 : Math.sin(t * 2.2) * 0.02;
  const waveA = pose === "wave" ? -(Math.PI - 0.5) + Math.sin(t * 7) * 0.35 : 0;
  return (
    <group position={pos} rotation={[0, heading, 0]} scale={scale}>
      <group position={[0, bob, 0]} rotation={[0, 0, run ? -0.2 : 0]}>
        {[1, -1].map((side) => (
          <group key={side} position={[0, 1.05, side * 0.18]} rotation={[0, 0, side * sw]}>
            <B s={[0.27, 0.95, 0.27]} p={[0, -0.5, 0]} c={skin} />
            <B s={[0.31, 0.45, 0.31]} p={[0, -0.18, 0]} c={shorts} />
            <B s={[0.42, 0.14, 0.3]} p={[0.07, -0.98, 0]} c="#f1f1f1" />
          </group>
        ))}
        <B s={[0.46, 0.9, 0.8]} p={[0, 1.5, 0]} c={shirt} r={0.8} />
        <B s={[0.5, 0.14, 0.5]} p={[0, 1.02, 0]} c={shorts} />
        <mesh position={[0, 2.26, 0]} castShadow>
          <sphereGeometry args={[0.32, 18, 14]} />
          <meshStandardMaterial color={skin} roughness={0.8} />
        </mesh>
        <mesh position={[-0.04, 2.34, 0]} castShadow>
          <sphereGeometry args={[0.345, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.55]} />
          <meshStandardMaterial color={hair} roughness={0.9} />
        </mesh>
        {/* arms: the one on +Z is the right arm; it waves in the "wave" pose */}
        <group position={[0, 1.88, 0.5]} rotation={pose === "wave" ? [waveA, 0, 0] : [0, 0, -sw]}>
          <B s={[0.2, 0.8, 0.2]} p={[0, -0.4, 0]} c={skin} />
          <B s={[0.24, 0.3, 0.24]} p={[0, -0.12, 0]} c={shirt} />
        </group>
        <group position={[0, 1.88, -0.5]} rotation={[0, 0, sw]}>
          <B s={[0.2, 0.8, 0.2]} p={[0, -0.4, 0]} c={skin} />
          <B s={[0.24, 0.3, 0.24]} p={[0, -0.12, 0]} c={shirt} />
        </group>
      </group>
    </group>
  );
};

const ROOF_GEO = (() => {
  const sh = new THREE.Shape();
  sh.moveTo(-3.4, 0); sh.lineTo(3.4, 0); sh.lineTo(0, 2.8); sh.closePath();
  const g = new THREE.ExtrudeGeometry(sh, { depth: 7.6, bevelEnabled: false });
  g.translate(0, 0, -3.8);
  return g;
})();
/** a home: cream walls, a roof in the player's colour, the door facing +X (turn it to face the road) */
export const House: React.FC<{ color: string; pos: V3; heading: number; t: number }> = ({ color, pos, heading, t }) => (
  <group position={pos} rotation={[0, heading, 0]}>
    <B s={[5.4, 3.6, 6.6]} p={[0, 1.8, 0]} c="#fff1d6" r={0.9} />
    <mesh geometry={ROOF_GEO} position={[0, 3.6, 0]} castShadow>
      <meshStandardMaterial color={color} roughness={0.6} side={THREE.DoubleSide} />
    </mesh>
    <B s={[0.12, 2.1, 1.2]} p={[2.7, 1.05, 0]} c="#7a4a24" />
    <B s={[1.4, 0.2, 2.4]} p={[3.2, 0.1, 0]} c="#c9ccd2" />
    {[2.1, -2.1].map((z) => <B key={z} s={[0.1, 1.0, 1.0]} p={[2.7, 2.3, z]} c="#bfe6ff" e="#bfe6ff" ei={0.35} />)}
    {[2.1, -2.1].map((z) => <B key={`s${z}`} s={[1.0, 1.0, 0.1]} p={[0, 2.3, z * 1.5]} c="#bfe6ff" e="#bfe6ff" ei={0.35} />)}
    <B s={[0.9, 2.0, 0.9]} p={[-1.1, 5.4, 1.9]} c="#b5533c" />
    {/* a flag in the player's colour */}
    <mesh position={[-2.2, 6.2, 0]}><cylinderGeometry args={[0.06, 0.06, 3.6, 8]} /><meshStandardMaterial color="#e8e8e8" /></mesh>
    <group position={[-2.2, 7.4, 0.04]} rotation={[0, Math.sin(t * 5) * 0.25, 0]}>
      <B s={[0.05, 0.9, 1.5]} p={[0, 0, 0.75]} c={color} cast={false} />
    </group>
    {[2.3, -2.3].map((z) => (
      <mesh key={z} position={[3.1, 0.55, z * 1.2]} castShadow><sphereGeometry args={[0.6, 12, 10]} /><meshStandardMaterial color="#3f9d4a" roughness={0.9} /></mesh>
    ))}
  </group>
);

export const Tree: React.FC<{ pos: V3; r: number; tone: number }> = ({ pos, r, tone }) => {
  const dark = ["#2c7a3a", "#2f8541", "#27703a"][tone % 3], mid = ["#3f9d4a", "#46a84f", "#3a9246"][tone % 3];
  return (
    <group position={pos} scale={r}>
      <mesh position={[0, 0.8, 0]} castShadow><cylinderGeometry args={[0.16, 0.22, 1.6, 7]} /><meshStandardMaterial color="#7a5230" roughness={1} /></mesh>
      {tone % 2 === 0 ? (
        <>
          <mesh position={[0, 2.5, 0]} castShadow><coneGeometry args={[1.3, 2.6, 9]} /><meshStandardMaterial color={dark} roughness={0.9} flatShading /></mesh>
          <mesh position={[0, 3.7, 0]} castShadow><coneGeometry args={[0.95, 2.1, 9]} /><meshStandardMaterial color={mid} roughness={0.9} flatShading /></mesh>
        </>
      ) : (
        <>
          <mesh position={[0, 2.5, 0]} castShadow><icosahedronGeometry args={[1.45, 1]} /><meshStandardMaterial color={dark} roughness={0.9} flatShading /></mesh>
          <mesh position={[-0.3, 3.0, 0.2]} castShadow><icosahedronGeometry args={[1.0, 1]} /><meshStandardMaterial color={mid} roughness={0.9} flatShading /></mesh>
        </>
      )}
    </group>
  );
};

const SHIRTS = ["#e63946", "#ffd23f", "#ffffff", "#7bd389", "#ff8c42", "#b86bff"];
/** a small grandstand with spectators: width along x, the seats rise towards +Z (away from the track) */
export const Stand: React.FC<{ pos: V3; heading: number; t: number }> = ({ pos, heading, t }) => {
  const fans = useMemo(() => {
    const out: { x: number; y: number; z: number; c: string }[] = [];
    for (let r = 0; r < 4; r++) for (let k = 0; k < 15; k++) out.push({ x: -5.2 + k * 0.74 + (r % 2) * 0.3, y: 0.95 + r * 0.62, z: 1.0 + r * 1.1, c: SHIRTS[(k * 5 + r * 3) % SHIRTS.length] });
    return out;
  }, []);
  return (
    <group position={pos} rotation={[0, heading, 0]}>
      {[0, 1, 2, 3].map((r) => <B key={r} s={[11.4, 0.55 + r * 0.62, 1.1]} p={[0, (0.55 + r * 0.62) / 2, 1.0 + r * 1.1]} c={r % 2 ? "#2d63c8" : "#3b78dc"} r={0.8} />)}
      {fans.map((f, i) => {
        const cheer = Math.sin(t * 6 + i * 1.3) * 0.18;
        return (
          <group key={i} position={[f.x, f.y + Math.max(0, cheer), f.z]}>
            <B s={[0.38, 0.5, 0.34]} p={[0, 0.25, 0]} c={f.c} r={0.9} cast={false} />
            <mesh position={[0, 0.66, 0]}><sphereGeometry args={[0.2, 10, 8]} /><meshStandardMaterial color={["#f1c9a0", "#d9a066", "#a8714a", "#6e4a2f"][i % 4]} /></mesh>
          </group>
        );
      })}
      <B s={[11.6, 0.2, 5.6]} p={[0, 5.2, 3.2]} c="#f4f6fa" r={0.6} />
      <B s={[11.6, 0.25, 0.3]} p={[0, 5.05, 0.45]} c="#2d63c8" />
      {[-5.5, 5.5].flatMap((x) => [0.2, 5.6].map((z) => <mesh key={`${x}${z}`} position={[x, 2.6, z]} castShadow><cylinderGeometry args={[0.12, 0.12, 5.2, 8]} /><meshStandardMaterial color="#cfd5df" /></mesh>))}
      <B s={[11.6, 0.35, 0.12]} p={[0, 0.5, -0.1]} c="#ffffff" />
    </group>
  );
};

const STONE = "#ece4d0", ROOF = "#c1121f";
const Tower: React.FC<{ p: V3; h: number; r: number; t: number; flag?: boolean }> = ({ p, h, r, t, flag }) => (
  <group position={p}>
    <mesh position={[0, h / 2, 0]} castShadow><cylinderGeometry args={[r, r * 1.08, h, 14]} /><meshStandardMaterial color={STONE} roughness={0.9} /></mesh>
    <mesh position={[0, h + r * 0.9, 0]} castShadow><coneGeometry args={[r * 1.3, r * 2.2, 14]} /><meshStandardMaterial color={ROOF} roughness={0.5} /></mesh>
    {flag && (
      <group position={[0, h + r * 2.0, 0]}>
        <mesh position={[0, 0.9, 0]}><cylinderGeometry args={[0.05, 0.05, 1.8, 6]} /><meshStandardMaterial color="#eee" /></mesh>
        <group position={[0, 1.55, 0]} rotation={[0, Math.sin(t * 6) * 0.3, 0]}><B s={[0.7, 0.45, 0.04]} p={[0.37, 0, 0]} c="#ffd23f" cast={false} /></group>
      </group>
    )}
  </group>
);
/** the Core: a castle on its island, with a golden glow */
export const Castle: React.FC<{ pos: V3; t: number }> = ({ pos, t }) => (
  <group position={pos}>
    {[[-4.2, -6], [4.2, -6], [-4.2, 6], [4.2, 6]].map(([x, z], i) => <Tower key={i} p={[x, 0, z]} h={5.2} r={1.25} t={t + i} flag={i % 2 === 0} />)}
    <B s={[8.4, 3.2, 0.9]} p={[0, 1.6, -6]} c={STONE} r={0.9} />
    <B s={[8.4, 3.2, 0.9]} p={[0, 1.6, 6]} c={STONE} r={0.9} />
    <B s={[0.9, 3.2, 12]} p={[-4.2, 1.6, 0]} c={STONE} r={0.9} />
    <B s={[0.9, 3.2, 12]} p={[4.2, 1.6, 0]} c={STONE} r={0.9} />
    {Array.from({ length: 8 }, (_, i) => <B key={i} s={[0.6, 0.55, 0.9]} p={[-3.7 + i * 1.06, 3.45, 6]} c={STONE} r={0.9} />)}
    {Array.from({ length: 8 }, (_, i) => <B key={`b${i}`} s={[0.6, 0.55, 0.9]} p={[-3.7 + i * 1.06, 3.45, -6]} c={STONE} r={0.9} />)}
    <B s={[1.8, 2.3, 0.2]} p={[0, 1.15, 6.4]} c="#5a3a1c" r={0.8} />
    <B s={[4.6, 5.6, 5.6]} p={[0, 2.8, 0]} c="#f3ecda" r={0.9} />
    <Tower p={[0, 5.6, 0]} h={2.6} r={1.6} t={t} flag />
    <mesh position={[0, 9.7, 0]}><sphereGeometry args={[0.35, 12, 10]} /><meshStandardMaterial color="#ffd23f" emissive="#ffb300" emissiveIntensity={1} /></mesh>
    <pointLight position={[0, 6, 0]} color="#ffd36b" intensity={260} distance={40} decay={2} />
  </group>
);

export const Cloud: React.FC<{ pos: V3; s: number }> = ({ pos, s }) => (
  <group position={pos} scale={s}>
    {[[0, 0, 0, 1.2], [1.3, -0.1, 0.2, 0.95], [-1.3, -0.1, -0.2, 0.9], [0.4, 0.5, 0, 0.8]].map(([x, y, z, r], i) => (
      <mesh key={i} position={[x, y, z]} scale={[1.3, 0.75, 1]}><sphereGeometry args={[r, 14, 10]} /><meshBasicMaterial color="#ffffff" fog={false} /></mesh>
    ))}
  </group>
);

/** a sky that runs from pale at the horizon to blue overhead */
export const Sky: React.FC = () => {
  const geo = useMemo(() => {
    const g = new THREE.SphereGeometry(1500, 24, 18);
    const pos = g.attributes.position, col = new Float32Array(pos.count * 3);
    const lo = new THREE.Color("#dff3ff"), hi = new THREE.Color("#3f9bf0"), c = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
      const t = Math.min(1, Math.max(0, pos.getY(i) / 1500));
      c.copy(lo).lerp(hi, Math.pow(t, 0.55));
      col.set([c.r, c.g, c.b], i * 3);
    }
    g.setAttribute("color", new THREE.BufferAttribute(col, 3));
    return g;
  }, []);
  return (
    <mesh geometry={geo}>
      <meshBasicMaterial vertexColors side={THREE.BackSide} fog={false} />
    </mesh>
  );
};
