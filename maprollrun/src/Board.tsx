import { useMemo } from 'react';
import { RADII, coords, portalCoords, portalRingSpace, polar, ringLen, spokeAngle } from './shared/board';
import type { Plan, PublicPlayer } from './shared/types';
import { T_ICON, color } from './palette';

interface Props {
  S: number;
  players: PublicPlayer[];
  youId: string;
  portals: number[]; // portals that open for you
  visited: number[];
  keyFound: boolean;
  plans?: Plan[];
  sel?: number | null;
  visible?: number[]; // indices of plans to draw
  onPick?: (planIndex: number) => void;
  turnId?: string | null;
  focusSpace?: string | null;
}

const pos = (id: string, S: number) => {
  if (id[0] === 'P') return portalCoords(Number(id.slice(1)), S);
  return coords(id, S);
};

export function Board({ S, players, youId, portals, visited, keyFound, plans = [], visible, sel = null, onPick, turnId, focusSpace }: Props) {
  const N = ringLen(S);
  const ringSpaces = useMemo(() => Array.from({ length: N }, (_, n) => ({ n, ...coords(`R${n}`, S) })), [N, S]);
  const fields = useMemo(() => {
    // farmland strips: alternate pale and deep bands on the annulus, one per spoke sector
    return Array.from({ length: S }, (_, i) => i);
  }, [S]);
  const you = players.find((p) => p.id === youId);
  const ownSpoke = you?.spoke ?? 0;

  // group players by space so tokens fan out when sharing
  const bySpace = new Map<string, PublicPlayer[]>();
  for (const p of players) {
    const a = bySpace.get(p.space) ?? [];
    a.push(p);
    bySpace.set(p.space, a);
  }

  const destGroups = new Map<string, number[]>();
  plans.forEach((p, i) => { if (!visible || visible.includes(i)) destGroups.set(p.dest, [...(destGroups.get(p.dest) ?? []), i]); });
  const selected = sel != null ? plans[sel] : null;
  const pathPts = selected ? selected.path : [];

  const sector = (i: number, r0: number, r1: number, fill: string, op = 1) => {
    const a0 = (i - 0.5) * (360 / S), a1 = (i + 0.5) * (360 / S);
    const p = (r: number, a: number) => polar(r, a);
    const [o0, o1, i1, i0] = [p(r1, a0), p(r1, a1), p(r0, a1), p(r0, a0)];
    const d = `M${o0.x},${o0.y} A${r1},${r1} 0 0 1 ${o1.x},${o1.y} L${i1.x},${i1.y} A${r0},${r0} 0 0 0 ${i0.x},${i0.y} Z`;
    return <path key={`${i}-${r0}`} d={d} fill={fill} opacity={op} />;
  };

  return (
    <svg viewBox="0 0 1000 1000" className="board" role="img" aria-label="Game board">
      <defs>
        <radialGradient id="grass" cx="50%" cy="50%" r="60%">
          <stop offset="0%" stopColor="#7cc36b" />
          <stop offset="100%" stopColor="#4f9a4a" />
        </radialGradient>
        <radialGradient id="lake" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#6ec6ff" />
          <stop offset="100%" stopColor="#2f8fd6" />
        </radialGradient>
        <filter id="shadow" x="-20%" y="-20%" width="140%" height="140%"><feDropShadow dx="0" dy="2" stdDeviation="3" floodOpacity="0.35" /></filter>
      </defs>
      <circle cx="500" cy="500" r="490" fill="url(#grass)" />
      {/* farmland between the outer ring and the lake */}
      {fields.map((i) => sector(i, RADII.inner, RADII.outer - 8, i % 2 ? '#c9a45f' : '#b5c860', 0.92))}
      {/* farm furrows */}
      {Array.from({ length: S * 2 }, (_, i) => {
        const a = polar(RADII.inner + 6, (i * 360) / (S * 2) + 360 / (S * 4));
        const b = polar(RADII.outer - 14, (i * 360) / (S * 2) + 360 / (S * 4));
        return <line key={i} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#8e7439" strokeOpacity="0.22" strokeWidth="2" />;
      })}
      {/* lake and Core */}
      <circle cx="500" cy="500" r={RADII.inner - 8} fill="url(#lake)" />
      <circle cx="500" cy="500" r={RADII.core} fill="#f7e7b4" stroke="#8a6d1d" strokeWidth="5" filter="url(#shadow)" />
      <text x="500" y="518" textAnchor="middle" fontSize="54">🏰</text>
      <text x="500" y="560" textAnchor="middle" fontSize="16" fontWeight="800" fill="#6b5310">CORE</text>

      {/* outer road */}
      <circle cx="500" cy="500" r={RADII.outer} fill="none" stroke="#3b3f45" strokeWidth="34" />
      <circle cx="500" cy="500" r={RADII.outer} fill="none" stroke="#f1f1f1" strokeOpacity="0.55" strokeWidth="2" strokeDasharray="10 12" />
      {/* footpath ring and inner ring */}
      <circle cx="500" cy="500" r={RADII.foot} fill="none" stroke="#e9d9a6" strokeWidth="9" strokeDasharray="2 7" strokeLinecap="round" />
      <circle cx="500" cy="500" r={RADII.inner} fill="none" stroke="#d6c58f" strokeWidth="12" strokeDasharray="2 7" strokeLinecap="round" />

      {/* spokes */}
      {Array.from({ length: S }, (_, i) => {
        const a = polar(RADII.outer, spokeAngle(i, S)), b = polar(RADII.core, spokeAngle(i, S));
        const mine = i === ownSpoke;
        return (
          <g key={i}>
            <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={mine ? '#fff3b0' : '#e9d9a6'} strokeWidth={mine ? 12 : 8} strokeLinecap="round" strokeDasharray={mine ? undefined : '1 8'} />
          </g>
        );
      })}

      {/* portals */}
      {Array.from({ length: S }, (_, j) => {
        const c = portalCoords(j, S), r = coords(portalRingSpace(j), S);
        const open = portals.includes(j);
        const seen = visited.includes(j);
        return (
          <g key={j} opacity={open ? 1 : 0.45}>
            <line x1={r.x} y1={r.y} x2={c.x} y2={c.y} stroke="#8a6d1d" strokeWidth="5" />
            <circle cx={c.x} cy={c.y} r="19" fill={seen ? '#d9d9d9' : open ? '#ffd23f' : '#f3e7b0'} stroke="#6b5310" strokeWidth="3" filter="url(#shadow)" />
            <text x={c.x} y={c.y + 7} textAnchor="middle" fontSize="20">{seen ? (keyFound ? '✔' : '✖') : '🗝️'}</text>
          </g>
        );
      })}

      {/* ring spaces */}
      {ringSpaces.map((s) => {
        const start = s.n % 6 === 0;
        const owner = start ? players.find((p) => p.spoke === s.n / 6) : null;
        return start ? (
          <g key={s.n}>
            <circle cx={s.x} cy={s.y} r="21" fill={owner ? color(owner.color) : '#fff'} stroke="#fff" strokeWidth="4" />
            <text x={s.x} y={s.y + 6} textAnchor="middle" fontSize="16" fontWeight="900" fill="#fff">🏁</text>
          </g>
        ) : (
          <circle key={s.n} cx={s.x} cy={s.y} r="5.5" fill="#fff" fillOpacity="0.7" />
        );
      })}

      {/* spoke dots */}
      {Array.from({ length: S }, (_, i) =>
        [`A${i}`, `B${i}`, `C${i}`].map((id) => {
          const c = coords(id, S);
          return <circle key={id} cx={c.x} cy={c.y} r="5" fill="#fff" fillOpacity=".85" />;
        }),
      )}
      {Array.from({ length: S }, (_, i) =>
        [1, 2, 3].map((k) => { const c = coords(`I${i}.${k - 1}`, S); return <circle key={`i${i}${k}`} cx={c.x} cy={c.y} r="4" fill="#fff" fillOpacity=".7" />; }),
      )}
      {Array.from({ length: S }, (_, i) =>
        [0, 1, 2, 3].map((k) => { const c = coords(`M${i}.${k}`, S); return <circle key={`m${i}${k}`} cx={c.x} cy={c.y} r="4" fill="#fff" fillOpacity=".7" />; }),
      )}

      {/* selected route */}
      {selected && (
        <polyline
          points={pathPts.map((id) => { const c = pos(id, S); return `${c.x},${c.y}`; }).join(' ')}
          fill="none" stroke="#ff3d81" strokeWidth="8" strokeLinecap="round" strokeLinejoin="round" strokeOpacity="0.85" strokeDasharray="1 14"
        />
      )}

      {/* destinations */}
      {[...destGroups.entries()].map(([dest, idxs]) => {
        const c = pos(dest, S);
        const isSel = sel != null && idxs.includes(sel);
        return (
          <g key={dest} onClick={() => onPick?.(isSel && idxs.length > 1 ? idxs[(idxs.indexOf(sel!) + 1) % idxs.length] : idxs[0])} style={{ cursor: 'pointer' }} data-testid={`dest-${dest}`}>
            <circle cx={c.x} cy={c.y} r="26" fill={isSel ? '#ff3d81' : '#ffffff'} fillOpacity={isSel ? 0.95 : 0.85} stroke="#ff3d81" strokeWidth="5" className={isSel ? '' : 'pulse'} />
            <text x={c.x} y={c.y + 6} textAnchor="middle" fontSize="18" fontWeight="900" fill={isSel ? '#fff' : '#ff3d81'}>{idxs.length > 1 ? idxs.length + '×' : '▶'}</text>
          </g>
        );
      })}

      {/* tokens */}
      {[...bySpace.entries()].map(([space, list]) => {
        const c = coords(space, S);
        return list.map((p, k) => {
          const ang = (k / list.length) * Math.PI * 2 - Math.PI / 2;
          const off = list.length > 1 ? 18 : 0;
          const x = c.x + Math.cos(ang) * off, y = c.y + Math.sin(ang) * off;
          const turn = p.id === turnId;
          return (
            <g key={p.id} transform={`translate(${x} ${y})`} opacity={p.repair ? 0.55 : 1}>
              {turn && <circle r="30" fill="none" stroke="#fff" strokeWidth="4" className="pulse" />}
              {p.shield && <circle r="26" fill="none" stroke={p.shield === 'invincible' ? '#ffd23f' : '#7fd1ff'} strokeWidth="4" strokeDasharray="6 4" />}
              <circle r="21" fill={color(p.color)} stroke={p.id === youId ? '#fff' : '#1b1b1b'} strokeWidth={p.id === youId ? 5 : 3} filter="url(#shadow)" />
              <text y="8" textAnchor="middle" fontSize="23">{T_ICON[p.transport]}</text>
              {p.hasKey && <text x="15" y="-12" fontSize="17">🗝️</text>}
            </g>
          );
        });
      })}
      {focusSpace && (() => { const c = coords(focusSpace, S); return <circle cx={c.x} cy={c.y} r="30" fill="none" stroke="#fff" strokeWidth="3" />; })()}
    </svg>
  );
}
