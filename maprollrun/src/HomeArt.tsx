import { useId } from 'react';

/** The "DICE & DRIFT" logo: chrome lettering with a neon edge and a dark outline, slanted like the poster. */
export function Logo() {
  const id = useId().replace(/:/g, '');
  const chrome = `chrome${id}`, glow = `glow${id}`, track = `track${id}`;
  // each word is drawn three times: a dark outline underneath, a neon edge, and the chrome face on top
  const word = (t: string, x: number, y: number, size: number, len: number, fill: string, key: string) => (
    <g key={key}>
      <text x={x} y={y} fontSize={size} textLength={len} lengthAdjust="spacingAndGlyphs" fill="#0a1430" stroke="#0a1430" strokeWidth="15" strokeLinejoin="round" transform={`translate(0 5)`}>{t}</text>
      <text x={x} y={y} fontSize={size} textLength={len} lengthAdjust="spacingAndGlyphs" fill="none" stroke="#35d3ff" strokeWidth="8" strokeLinejoin="round" filter={`url(#${glow})`}>{t}</text>
      <text x={x} y={y} fontSize={size} textLength={len} lengthAdjust="spacingAndGlyphs" fill={fill} stroke="#0a1430" strokeWidth="2.5" strokeLinejoin="round">{t}</text>
    </g>
  );
  return (
    <svg className="dd-logo" viewBox="0 0 420 212" role="img" aria-label="Dice and Drift">
      <defs>
        <linearGradient id={chrome} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset=".42" stopColor="#d9e4f2" />
          <stop offset=".5" stopColor="#7e92ac" />
          <stop offset=".56" stopColor="#e8f0fa" />
          <stop offset="1" stopColor="#9fb1c9" />
        </linearGradient>
        <linearGradient id={`orange${id}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fff3b0" />
          <stop offset=".5" stopColor="#ffb703" />
          <stop offset="1" stopColor="#ff6a13" />
        </linearGradient>
        <filter id={glow} x="-20%" y="-30%" width="140%" height="160%"><feGaussianBlur stdDeviation="3.2" /></filter>
        <pattern id={track} width="7" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(20)"><rect width="3.2" height="5" fill="#0b1226" /></pattern>
      </defs>
      {/* tyre marks swirling behind the words */}
      <g opacity=".55" fill="none">
        <path d="M6 150 C 40 20, 250 -18, 410 62" stroke={`url(#${track})`} strokeWidth="14" strokeLinecap="round" />
        <path d="M0 176 C 30 54, 270 4, 416 98" stroke={`url(#${track})`} strokeWidth="9" strokeLinecap="round" />
      </g>
      <g fontFamily="'Arial Black','Avenir Next Heavy','Helvetica Neue',Impact,sans-serif" fontWeight="900" fontStyle="italic" transform="skewX(-9) translate(18 0)">
        {word('DICE', 6, 98, 104, 268, `url(#${chrome})`, 'a')}
        {word('&', 290, 94, 82, 78, `url(#orange${id})`, 'b')}
        {word('DRIFT', 14, 196, 104, 376, `url(#${chrome})`, 'c')}
      </g>
      {/* sparks */}
      <g fill="#ffb703">
        <circle cx="402" cy="168" r="2.4" /><circle cx="388" cy="182" r="1.8" /><circle cx="14" cy="38" r="2" /><circle cx="30" cy="22" r="1.5" />
      </g>
    </svg>
  );
}

/** A die with a few pips, tumbling on the page. */
export function Die({ n, className = '', plain = false }: { n: number; className?: string; plain?: boolean }) {
  const id = useId().replace(/:/g, '');
  const P: Record<number, [number, number][]> = {
    1: [[32, 32]], 2: [[20, 20], [44, 44]], 3: [[20, 20], [32, 32], [44, 44]], 4: [[20, 20], [44, 20], [20, 44], [44, 44]],
    5: [[20, 20], [44, 20], [32, 32], [20, 44], [44, 44]], 6: [[20, 18], [44, 18], [20, 32], [44, 32], [20, 46], [44, 46]],
  };
  return (
    <svg className={`${plain ? 'die-svg' : 'dd-die'} ${className}`} viewBox="0 0 64 64" role="img" aria-label={`die showing ${n}`}>
      <defs>
        <linearGradient id={`d${id}`} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#ffffff" /><stop offset="1" stopColor="#cfd6e4" /></linearGradient>
      </defs>
      <rect x="3" y="3" width="58" height="58" rx="14" fill={`url(#d${id})`} stroke="#8d99b4" strokeWidth="2" />
      <rect x="3" y="3" width="58" height="29" rx="14" fill="#fff" opacity=".45" />
      {(P[n] ?? []).map(([x, y], i) => <circle key={i} cx={x} cy={y} r="5.4" fill={n % 2 ? '#e23b3b' : '#2b7bff'} stroke="#0a1430" strokeOpacity=".25" strokeWidth="1" />)}
    </svg>
  );
}

/** The wheel seen from above the horizon: oval track, fields, a lake with the Core castle, and a few glowing portals. */
export function Scene() {
  const id = useId().replace(/:/g, '');
  const C = { x: 200, y: 142, rx: 186, ry: 66 };
  const car = (deg: number, color: string, i: number) => {
    const a = (deg * Math.PI) / 180;
    const x = C.x + C.rx * Math.cos(a), y = C.y + C.ry * Math.sin(a);
    const rot = (Math.atan2(C.ry * Math.cos(a), -C.rx * Math.sin(a)) * 180) / Math.PI;
    return (
      <g key={i} transform={`translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${rot.toFixed(1)})`}>
        <rect x="-6" y="-3.2" width="12" height="6.4" rx="2.4" fill={color} stroke="#0a1430" strokeWidth=".8" />
        <rect x="-1.5" y="-2.2" width="4.5" height="4.4" rx="1" fill="#cfe7ff" opacity=".9" />
      </g>
    );
  };
  const portal = (x: number, y: number, c: string, k: number) => (
    <g key={k} transform={`translate(${x} ${y})`} className="dd-portal" style={{ ['--pc' as string]: c } as React.CSSProperties}>
      <path d="M-7 0 V-13 a7 7 0 0 1 14 0 V0" fill="none" stroke={c} strokeWidth="4" opacity=".4" filter={`url(#blur${id})`} />
      <path d="M-7 0 V-13 a7 7 0 0 1 14 0 V0" fill="none" stroke={c} strokeWidth="2" />
      <circle cx="0" cy="-8" r="1.8" fill={c} />
    </g>
  );
  return (
    <svg className="dd-scene" viewBox="0 0 400 226" aria-hidden preserveAspectRatio="xMidYMid slice">
      <defs>
        <linearGradient id={`hill${id}`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#5d9a58" /><stop offset="1" stopColor="#3f7a41" /></linearGradient>
        <linearGradient id={`hill2${id}`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#7bb25f" /><stop offset="1" stopColor="#4f8d46" /></linearGradient>
        <linearGradient id={`grass${id}`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#9bd06a" /><stop offset="1" stopColor="#5d9f45" /></linearGradient>
        <linearGradient id={`lake${id}`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#7fd6ff" /><stop offset="1" stopColor="#1f86c4" /></linearGradient>
        <linearGradient id={`ray${id}`} x1="0" y1="1" x2="0" y2="0"><stop offset="0" stopColor="#fff3b0" stopOpacity=".7" /><stop offset="1" stopColor="#fff3b0" stopOpacity="0" /></linearGradient>
        <filter id={`blur${id}`} x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur stdDeviation="2.5" /></filter>
        <clipPath id={`in${id}`}><ellipse cx={C.x} cy={C.y} rx={C.rx - 22} ry={C.ry - 14} /></clipPath>
        <pattern id={`rows${id}`} width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(-18)"><rect width="6" height="2.6" fill="#000" opacity=".12" /></pattern>
      </defs>
      {/* far hills and the meadow the track lies in */}
      <path d="M0 74 C 40 50, 90 62, 140 54 S 250 40, 300 56 S 370 58, 400 46 V120 H0Z" fill={`url(#hill${id})`} />
      <path d="M0 92 C 60 66, 120 84, 190 70 S 330 66, 400 80 V130 H0Z" fill={`url(#hill2${id})`} />
      <rect x="0" y="96" width="400" height="140" fill={`url(#grass${id})`} />
      {/* the road: asphalt, white edge lines, and red-and-white kerbs on the outside */}
      <ellipse cx={C.x} cy={C.y + 6} rx={C.rx + 6} ry={C.ry + 6} fill="#000" opacity=".18" />
      <ellipse cx={C.x} cy={C.y} rx={C.rx + 5} ry={C.ry + 5} fill="none" stroke="#fff" strokeWidth="3.4" />
      <ellipse cx={C.x} cy={C.y} rx={C.rx + 5} ry={C.ry + 5} fill="none" stroke="#e5383b" strokeWidth="3.4" strokeDasharray="9 9" />
      <ellipse cx={C.x} cy={C.y} rx={C.rx} ry={C.ry} fill="none" stroke="#3a4150" strokeWidth="19" />
      <ellipse cx={C.x} cy={C.y} rx={C.rx} ry={C.ry} fill="none" stroke="#e9edf3" strokeWidth="1.1" strokeDasharray="6 7" opacity=".8" />
      {/* the farmland patchwork inside the road */}
      <g clipPath={`url(#in${id})`}>
        <ellipse cx={C.x} cy={C.y} rx={C.rx} ry={C.ry} fill="#9cc65b" />
        <polygon points="14,80 120,96 90,150 6,140" fill="#e8c64e" />
        <polygon points="120,96 210,86 200,128 90,150" fill="#79b843" />
        <polygon points="210,86 320,92 330,140 200,128" fill="#f2d84a" />
        <polygon points="320,92 392,84 396,146 330,140" fill="#c28c52" />
        <polygon points="6,140 90,150 130,196 30,196" fill="#8cc152" />
        <polygon points="90,150 200,128 260,196 130,196" fill="#e1bd45" />
        <polygon points="200,128 330,140 370,196 260,196" fill="#6fb046" />
        <rect x="0" y="60" width="400" height="150" fill={`url(#rows${id})`} />
      </g>
      {/* lake and the castle on its island */}
      <ellipse cx={C.x} cy={C.y - 2} rx="88" ry="30" fill="#e4f7ff" opacity=".8" />
      <ellipse cx={C.x} cy={C.y - 1} rx="84" ry="27" fill={`url(#lake${id})`} />
      <path d={`M${C.x - 60} ${C.y + 4} q 14 -6 28 0 M${C.x + 30} ${C.y + 10} q 14 -6 28 0`} stroke="#fff" strokeOpacity=".55" strokeWidth="1.3" fill="none" />
      <ellipse cx={C.x} cy={C.y + 3} rx="46" ry="12" fill="#7fb857" />
      <ellipse cx={C.x} cy={C.y + 5} rx="46" ry="12" fill="none" stroke="#d9c58a" strokeWidth="2" opacity=".7" />
      <path d={`M${C.x + 40} ${C.y + 6} L ${C.x + 82} ${C.y + 24} L ${C.x + 78} ${C.y + 30} L ${C.x + 36} ${C.y + 12}Z`} fill="#c9b79a" stroke="#8d7b5d" strokeWidth="1" />
      <g transform={`translate(${C.x} ${C.y - 2})`}>
        {[-26, 0, 26].map((dx, k) => <polygon key={k} points={`${dx - 8},-6 ${dx + 8},-6 ${dx + 2},-70 ${dx - 2},-70`} fill={`url(#ray${id})`} className="dd-ray" />)}
        <rect x="-30" y="-24" width="60" height="26" fill="#c9bfae" stroke="#7d7466" strokeWidth="1.2" />
        <rect x="-30" y="-26" width="60" height="4" fill="#ded5c5" />
        {[-24, -16, -8, 0, 8, 16, 24].map((x) => <rect key={x} x={x - 1.8} y="-29" width="3.6" height="4" fill="#ded5c5" stroke="#7d7466" strokeWidth=".6" />)}
        <rect x="-10" y="-46" width="20" height="24" fill="#d6ccba" stroke="#7d7466" strokeWidth="1.2" />
        <polygon points="-12,-46 12,-46 0,-66" fill="#b5443f" stroke="#6e2420" strokeWidth="1" />
        <rect x="-36" y="-38" width="14" height="40" fill="#d6ccba" stroke="#7d7466" strokeWidth="1.2" />
        <polygon points="-38,-38 -20,-38 -29,-56" fill="#b5443f" stroke="#6e2420" strokeWidth="1" />
        <rect x="22" y="-38" width="14" height="40" fill="#d6ccba" stroke="#7d7466" strokeWidth="1.2" />
        <polygon points="20,-38 38,-38 29,-56" fill="#b5443f" stroke="#6e2420" strokeWidth="1" />
        <path d="M-6 2 V-9 a6 6 0 0 1 12 0 V2Z" fill="#5a3d24" />
        {[[-5, -36], [3, -36], [-31, -26], [-26, -26], [25, -26], [30, -26], [-3, -15], [3, -15]].map(([x, y], k) => <rect key={k} x={x} y={y} width="2.6" height="4" fill="#ffcf4d" className="dd-win" />)}
        <line x1="0" y1="-66" x2="0" y2="-76" stroke="#6e2420" strokeWidth="1.2" />
        <polygon points="0,-76 11,-72.5 0,-69" fill="#ffb703" />
      </g>
      {/* glowing access-key portals on the lawn outside the road */}
      {portal(30, 112, '#35d3ff', 0)}
      {portal(370, 112, '#c77dff', 1)}
      {portal(88, 188, '#ffcf4d', 2)}
      {portal(318, 192, '#ffcf4d', 3)}
      {/* racers on the track */}
      {[[200, '#ff4d6d'], [248, '#2f7bff'], [20, '#ffb703'], [318, '#2fc77a'], [120, '#c77dff']].map(([d, c], i) => car(d as number, c as string, i))}
    </svg>
  );
}

/** One line of the same chrome-and-neon lettering as the logo, for headlines on other pages. */
export function ChromeText({ text, gold = false, className = '' }: { text: string; gold?: boolean; className?: string }) {
  const id = useId().replace(/:/g, '');
  const size = 60, w = Math.round(text.length * size * 0.66) + 36, h = 92;
  const fill = `url(#f${id})`;
  const common = { x: 18, y: 66, fontSize: size, textLength: w - 36, lengthAdjust: 'spacingAndGlyphs' as const, strokeLinejoin: 'round' as const };
  return (
    <svg className={`dd-chrome ${className}`} viewBox={`0 0 ${w} ${h}`} role="img" aria-label={text}>
      <defs>
        <linearGradient id={`f${id}`} x1="0" y1="0" x2="0" y2="1">
          {gold
            ? [['0', '#fffbe0'], ['.42', '#ffd95a'], ['.5', '#b87a00'], ['.56', '#ffe58a'], ['1', '#ff9d1c']].map(([o, c]) => <stop key={o} offset={o} stopColor={c} />)
            : [['0', '#ffffff'], ['.42', '#d9e4f2'], ['.5', '#7e92ac'], ['.56', '#e8f0fa'], ['1', '#9fb1c9']].map(([o, c]) => <stop key={o} offset={o} stopColor={c} />)}
        </linearGradient>
        <filter id={`g${id}`} x="-20%" y="-40%" width="140%" height="180%"><feGaussianBlur stdDeviation="3" /></filter>
      </defs>
      <g fontFamily="'Arial Black','Avenir Next Heavy','Helvetica Neue',Impact,sans-serif" fontWeight="900" fontStyle="italic" transform={`skewX(-9) translate(${h * 0.16} 0)`}>
        <text {...common} fill="#0a1430" stroke="#0a1430" strokeWidth="14" transform="translate(0 4)">{text}</text>
        <text {...common} fill="none" stroke={gold ? '#ffb703' : '#35d3ff'} strokeWidth="7" filter={`url(#g${id})`}>{text}</text>
        <text {...common} fill={fill} stroke="#0a1430" strokeWidth="2.4">{text}</text>
      </g>
    </svg>
  );
}
