// Original ShiftMark artwork (hand-written SVG). Hero: "Mika", a chibi adventurer-worker. Companion: "Tock", a clock-belly fox creature.
import type { DayState } from './calc';

type Mood = DayState | 'idle';

export function LogoMark({ size = 40 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
      <defs>
        <radialGradient id="lm-g" cx="40%" cy="35%" r="70%"><stop offset="0" stopColor="#fff7e6" /><stop offset="1" stopColor="#ffd48a" /></radialGradient>
      </defs>
      <path d="M13 22 L9 4 L27 14 Z" fill="#8b6cf0" stroke="#3b2a6b" strokeWidth="2.5" strokeLinejoin="round" />
      <path d="M51 22 L55 4 L37 14 Z" fill="#8b6cf0" stroke="#3b2a6b" strokeWidth="2.5" strokeLinejoin="round" />
      <path d="M14 13 L12 8 L19 12Z M50 13 L52 8 L45 12Z" fill="#f27fa8" />
      <circle cx="32" cy="36" r="24" fill="url(#lm-g)" stroke="#3b2a6b" strokeWidth="3" />
      <circle cx="32" cy="36" r="18" fill="none" stroke="#8b6cf0" strokeWidth="2" strokeDasharray="2 7.4" strokeLinecap="round" />
      <path d="M32 36 L32 23" stroke="#3b2a6b" strokeWidth="3.4" strokeLinecap="round" />
      <path d="M32 36 L41 41" stroke="#f27fa8" strokeWidth="3.4" strokeLinecap="round" />
      <circle cx="32" cy="36" r="3" fill="#3b2a6b" />
      <path d="M46 52 l3 -1 l1 -3 l1 3 l3 1 l-3 1 l-1 3 l-1 -3 z" fill="#f5c04a" stroke="#3b2a6b" strokeWidth="1" />
    </svg>
  );
}

export function Logo({ size = 40, slogan = false }: { size?: number; slogan?: boolean }) {
  return (
    <div className="logo" style={{ gap: size * 0.22 }}>
      <LogoMark size={size} />
      <div>
        <div className="logo-word" style={{ fontSize: size * 0.62 }}>Shift<span>Mark</span></div>
        {slogan && <div className="logo-slogan">Your work. Your journey.</div>}
      </div>
    </div>
  );
}

export function Hero({ mood }: { mood: Mood }) {
  const happy = mood === 'done';
  const rest = mood === 'break';
  return (
    <svg className={'hero hero-' + mood} viewBox="0 0 120 170" aria-hidden="true">
      <ellipse cx="60" cy="164" rx="30" ry="5" fill="rgba(59,42,107,.18)" />
      <g className="hero-body">
        {/* legs */}
        <rect x="45" y="128" width="11" height="26" rx="5" fill="#4a3a7a" />
        <rect x="64" y="128" width="11" height="26" rx="5" fill="#4a3a7a" />
        <ellipse cx="50" cy="155" rx="9" ry="5" fill="#7a4b32" />
        <ellipse cx="70" cy="155" rx="9" ry="5" fill="#7a4b32" />
        {/* body */}
        <path d="M36 100 Q60 86 84 100 L88 134 Q60 142 32 134 Z" fill="#8b6cf0" stroke="#3b2a6b" strokeWidth="2.5" strokeLinejoin="round" />
        <path d="M58 96 L58 138" stroke="#6a4fd0" strokeWidth="2" />
        <circle cx="66" cy="112" r="3" fill="#f5c04a" />
        <path d="M40 104 L78 132" stroke="#7a4b32" strokeWidth="4" strokeLinecap="round" />
        <rect x="72" y="124" width="14" height="12" rx="3" fill="#a8693f" stroke="#3b2a6b" strokeWidth="2" />
        {/* scarf */}
        <path d="M42 96 Q60 106 78 96 L78 102 Q60 112 42 102Z" fill="#f5c04a" stroke="#3b2a6b" strokeWidth="2" strokeLinejoin="round" />
        <path d="M72 100 L80 116 L74 116 L70 104Z" fill="#f5c04a" stroke="#3b2a6b" strokeWidth="2" strokeLinejoin="round" />
        {/* arms */}
        <g className="arm-l">
          {happy ? (
            <path d="M38 104 L22 80" stroke="#8b6cf0" strokeWidth="10" strokeLinecap="round" />
          ) : (
            <path d="M38 104 L30 126" stroke="#8b6cf0" strokeWidth="10" strokeLinecap="round" />
          )}
          <circle cx={happy ? 21 : 29} cy={happy ? 78 : 128} r="6" fill="#ffd9c0" stroke="#3b2a6b" strokeWidth="2" />
        </g>
        <g className="arm-r">
          {mood === 'working' ? (
            <g>
              <path d="M82 104 L96 92" stroke="#8b6cf0" strokeWidth="10" strokeLinecap="round" />
              <rect x="96" y="66" width="5" height="30" rx="2" fill="#a8693f" stroke="#3b2a6b" strokeWidth="1.5" transform="rotate(20 98 90)" />
              <rect x="92" y="62" width="18" height="9" rx="2" fill="#9aa3b5" stroke="#3b2a6b" strokeWidth="1.5" transform="rotate(20 98 90)" />
              <circle cx="97" cy="91" r="6" fill="#ffd9c0" stroke="#3b2a6b" strokeWidth="2" />
            </g>
          ) : rest ? (
            <g>
              <path d="M82 104 L80 118" stroke="#8b6cf0" strokeWidth="10" strokeLinecap="round" />
              <rect x="74" y="112" width="15" height="14" rx="3" fill="#fff" stroke="#3b2a6b" strokeWidth="2" />
              <path d="M89 116 q5 0 5 4 q0 4 -5 4" fill="none" stroke="#3b2a6b" strokeWidth="2" />
              <g className="steam"><path d="M78 108 q-3 -5 0 -9 q3 -4 0 -8" fill="none" stroke="#c9bdf5" strokeWidth="2" strokeLinecap="round" /><path d="M85 108 q-3 -5 0 -9 q3 -4 0 -8" fill="none" stroke="#c9bdf5" strokeWidth="2" strokeLinecap="round" /></g>
            </g>
          ) : happy ? (
            <g><path d="M82 104 L98 80" stroke="#8b6cf0" strokeWidth="10" strokeLinecap="round" /><circle cx="99" cy="78" r="6" fill="#ffd9c0" stroke="#3b2a6b" strokeWidth="2" /></g>
          ) : (
            <g><path d="M82 104 L90 126" stroke="#8b6cf0" strokeWidth="10" strokeLinecap="round" /><circle cx="91" cy="128" r="6" fill="#ffd9c0" stroke="#3b2a6b" strokeWidth="2" /></g>
          )}
        </g>
        {/* head */}
        <g className="hero-head">
          <path d="M24 56 Q22 92 40 96 L80 96 Q98 92 96 56Z" fill="#5b3a2e" />
          <circle cx="60" cy="58" r="34" fill="#ffd9c0" stroke="#3b2a6b" strokeWidth="2.5" />
          <path d="M26 52 Q30 22 60 22 Q90 22 94 52 Q84 40 74 44 Q70 36 62 42 Q54 34 46 44 Q36 38 26 52Z" fill="#5b3a2e" stroke="#3b2a6b" strokeWidth="2.5" strokeLinejoin="round" />
          {/* explorer cap */}
          <path d="M28 40 Q30 14 60 14 Q90 14 92 40 Q60 30 28 40Z" fill="#3fb5a0" stroke="#3b2a6b" strokeWidth="2.5" strokeLinejoin="round" />
          <path d="M26 40 Q60 28 104 42 Q100 48 92 46 Q60 36 28 46Z" fill="#2c8f7d" stroke="#3b2a6b" strokeWidth="2.5" strokeLinejoin="round" />
          <circle cx="60" cy="27" r="6.5" fill="#f5c04a" stroke="#3b2a6b" strokeWidth="2" />
          <path d="M60 27 L60 23.5 M60 27 L62.5 28.5" stroke="#3b2a6b" strokeWidth="1.6" strokeLinecap="round" />
          {/* face */}
          {rest ? (
            <g stroke="#3b2a6b" strokeWidth="2.6" fill="none" strokeLinecap="round"><path d="M42 62 q5 -5 10 0" /><path d="M68 62 q5 -5 10 0" /></g>
          ) : happy ? (
            <g stroke="#3b2a6b" strokeWidth="2.8" fill="none" strokeLinecap="round"><path d="M42 64 q5 -7 10 0" /><path d="M68 64 q5 -7 10 0" /></g>
          ) : (
            <g className="eyes">
              <ellipse cx="47" cy="62" rx="5.5" ry="7" fill="#3b2a6b" />
              <ellipse cx="73" cy="62" rx="5.5" ry="7" fill="#3b2a6b" />
              <circle cx="49" cy="59" r="2.2" fill="#fff" /><circle cx="75" cy="59" r="2.2" fill="#fff" />
              <circle cx="45.5" cy="65" r="1" fill="#fff" /><circle cx="71.5" cy="65" r="1" fill="#fff" />
            </g>
          )}
          <ellipse cx="38" cy="74" rx="6" ry="3.5" fill="#f9a3b8" opacity=".75" />
          <ellipse cx="82" cy="74" rx="6" ry="3.5" fill="#f9a3b8" opacity=".75" />
          {happy ? <path d="M53 75 q7 8 14 0 Z" fill="#c9455f" stroke="#3b2a6b" strokeWidth="2" strokeLinejoin="round" />
            : mood === 'working' ? <path d="M55 76 q5 3 10 0" stroke="#3b2a6b" strokeWidth="2.4" fill="none" strokeLinecap="round" />
            : rest ? <ellipse cx="60" cy="77" rx="3" ry="2.4" fill="#c9455f" />
            : <path d="M55 75 q5 4 10 0" stroke="#3b2a6b" strokeWidth="2.4" fill="none" strokeLinecap="round" />}
        </g>
      </g>
    </svg>
  );
}

export function Tock({ mood, size = 80 }: { mood: Mood; size?: number }) {
  const sleep = mood === 'break';
  const happy = mood === 'done';
  return (
    <svg className={'tock tock-' + mood} width={size} height={size} viewBox="0 0 90 90" aria-hidden="true">
      <ellipse cx="45" cy="84" rx="22" ry="4" fill="rgba(59,42,107,.16)" />
      <g className="tock-body">
        <path className="tock-tail" d="M66 64 Q86 58 80 38 Q78 30 72 34" fill="none" stroke="#ff9f5a" strokeWidth="9" strokeLinecap="round" />
        <path d="M72 26 l2.4 5 5.4 .6 -4 3.6 1.2 5.3 -5 -2.8 -4.8 2.8 1.1 -5.3 -4 -3.6 5.4 -.6z" fill="#f5c04a" stroke="#3b2a6b" strokeWidth="1.5" strokeLinejoin="round" />
        <path d="M20 40 L16 12 L36 28Z" fill="#ff9f5a" stroke="#3b2a6b" strokeWidth="2.4" strokeLinejoin="round" />
        <path d="M70 40 L74 12 L54 28Z" fill="#ff9f5a" stroke="#3b2a6b" strokeWidth="2.4" strokeLinejoin="round" />
        <path d="M21 33 L19 19 L29 27Z M69 33 L71 19 L61 27Z" fill="#8b6cf0" />
        <ellipse cx="45" cy="54" rx="29" ry="26" fill="#ffb877" stroke="#3b2a6b" strokeWidth="2.6" />
        <circle cx="45" cy="62" r="13" fill="#fff4e2" stroke="#3b2a6b" strokeWidth="2" />
        <g className="tock-hands" style={{ transformOrigin: '45px 62px' }}>
          <path d="M45 62 L45 53" stroke="#3b2a6b" strokeWidth="2.4" strokeLinecap="round" />
          <path d="M45 62 L51 65" stroke="#f27fa8" strokeWidth="2.4" strokeLinecap="round" />
        </g>
        <circle cx="45" cy="62" r="1.8" fill="#3b2a6b" />
        {sleep ? (
          <g stroke="#3b2a6b" strokeWidth="2.4" fill="none" strokeLinecap="round"><path d="M30 44 q4 3 8 0" /><path d="M52 44 q4 3 8 0" /></g>
        ) : happy ? (
          <g stroke="#3b2a6b" strokeWidth="2.6" fill="none" strokeLinecap="round"><path d="M30 46 q4 -6 8 0" /><path d="M52 46 q4 -6 8 0" /></g>
        ) : (
          <g><ellipse cx="34" cy="44" rx="4.5" ry="5.5" fill="#3b2a6b" /><ellipse cx="56" cy="44" rx="4.5" ry="5.5" fill="#3b2a6b" /><circle cx="35.5" cy="42" r="1.7" fill="#fff" /><circle cx="57.5" cy="42" r="1.7" fill="#fff" /></g>
        )}
        <ellipse cx="27" cy="51" rx="4" ry="2.4" fill="#f27fa8" opacity=".7" />
        <ellipse cx="63" cy="51" rx="4" ry="2.4" fill="#f27fa8" opacity=".7" />
        <path d="M42 50 q3 2.5 6 0" stroke="#3b2a6b" strokeWidth="2" fill="none" strokeLinecap="round" />
      </g>
      {sleep && <g className="zzz" fill="#7c5cf0" fontFamily="Fredoka, sans-serif" fontWeight="600"><text x="70" y="20" fontSize="12">z</text><text x="78" y="10" fontSize="9">z</text></g>}
    </svg>
  );
}

export function Scene({ mood, night }: { mood: Mood; night: boolean }) {
  return (
    <div className={'scene' + (night ? ' night' : '')}>
      <svg className="scene-bg" viewBox="0 0 400 240" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
        <defs>
          <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
            {night ? (<><stop offset="0" stopColor="#2b2260" /><stop offset="1" stopColor="#6b55b8" /></>) : (<><stop offset="0" stopColor="#cdbdfb" /><stop offset=".7" stopColor="#f6d9ef" /><stop offset="1" stopColor="#fde9d9" /></>)}
          </linearGradient>
        </defs>
        <rect width="400" height="240" fill="url(#sky)" />
        {night ? (
          <g fill="#fff">{[[30, 30], [80, 18], [140, 40], [210, 14], [260, 36], [330, 22], [370, 50], [110, 70], [300, 70]].map(([x, y], i) => <circle key={i} className="twinkle" style={{ animationDelay: i * 0.4 + 's' }} cx={x} cy={y} r={i % 3 ? 1.2 : 1.8} />)}
            <circle cx="330" cy="46" r="16" fill="#fff4d6" /><circle cx="338" cy="40" r="14" fill="#2f2566" opacity=".9" /></g>
        ) : (
          <g><circle cx="320" cy="48" r="22" fill="#fff1c9" opacity=".9" /><circle cx="320" cy="48" r="32" fill="#fff1c9" opacity=".25" />
            <g className="cloud" fill="#fff" opacity=".85"><ellipse cx="80" cy="44" rx="26" ry="9" /><ellipse cx="96" cy="38" rx="16" ry="10" /><ellipse cx="68" cy="40" rx="12" ry="8" /></g>
            <g className="cloud c2" fill="#fff" opacity=".7"><ellipse cx="220" cy="28" rx="20" ry="7" /><ellipse cx="232" cy="23" rx="12" ry="8" /></g></g>
        )}
        {/* mountains */}
        <path d="M0 150 L50 92 L92 132 L140 78 L196 140 L250 86 L300 126 L350 70 L400 120 L400 240 L0 240Z" fill={night ? '#4a3c8f' : '#b7a3f0'} />
        <path d="M140 78 L152 92 L146 92 L140 86 L132 94Z M350 70 L362 84 L354 84 L350 79 L342 86Z" fill="#fff" opacity=".8" />
        {/* clock tower castle */}
        <g transform="translate(262 78)" fill={night ? '#3a2f78' : '#9c86e6'}>
          <rect x="0" y="22" width="44" height="40" /><rect x="14" y="0" width="16" height="30" /><path d="M10 0 L22 -16 L34 0Z" />
          <rect x="-8" y="30" width="10" height="32" /><path d="M-10 30 L-3 18 L4 30Z" /><rect x="42" y="30" width="10" height="32" /><path d="M40 30 L47 18 L54 30Z" />
          <circle cx="22" cy="12" r="5" fill={night ? '#f5c04a' : '#fff4d6'} /><path d="M22 12 L22 9 M22 12 L24 13" stroke="#3b2a6b" strokeWidth="1" />
          <rect x="18" y="44" width="8" height="18" rx="4" fill={night ? '#f5c04a' : '#7b66cf'} />
        </g>
        {/* hills */}
        <path d="M0 176 Q70 140 150 168 T300 160 T400 166 L400 240 L0 240Z" fill={night ? '#3d7a6e' : '#9fdcb4'} />
        <path d="M0 200 Q90 176 200 196 T400 188 L400 240 L0 240Z" fill={night ? '#2f6a5e' : '#7ccf9c'} />
        <path d="M150 240 Q190 210 230 200 Q260 196 270 190" stroke={night ? '#8d7a5e' : '#f3dcb0'} strokeWidth="16" fill="none" strokeLinecap="round" />
        {/* trees */}
        {[[30, 182, 1], [56, 190, .8], [362, 176, 1.1], [386, 186, .8]].map(([x, y, k], i) => (
          <g key={i} transform={`translate(${x} ${y}) scale(${k})`}><rect x="-3" y="0" width="6" height="14" fill="#8a5a3c" /><circle cx="0" cy="-6" r="13" fill={night ? '#2c6b5d' : '#5cb88a'} /><circle cx="-6" cy="-10" r="5" fill={night ? '#3e8a78' : '#82d2a6'} /></g>
        ))}
        {/* flowers */}
        {[[100, 214, '#f27fa8'], [120, 222, '#f5c04a'], [300, 214, '#fff'], [320, 222, '#f27fa8'], [88, 226, '#c9bdf5']].map(([x, y, c], i) => (
          <g key={i}><circle cx={x as number} cy={y as number} r="3" fill={c as string} /><circle cx={x as number} cy={y as number} r="1.2" fill="#f5c04a" /></g>
        ))}
        {/* sparkles */}
        <g className="sparkles" fill="#fff">{[[60, 120], [180, 110], [350, 140], [240, 150]].map(([x, y], i) => <path key={i} style={{ animationDelay: i * 0.7 + 's' }} d={`M${x} ${y - 5} L${x + 1.4} ${y - 1.4} L${x + 5} ${y} L${x + 1.4} ${y + 1.4} L${x} ${y + 5} L${x - 1.4} ${y + 1.4} L${x - 5} ${y} L${x - 1.4} ${y - 1.4}Z`} />)}</g>
      </svg>
      <div className="scene-chars">
        <Hero mood={mood} />
        <Tock mood={mood} size={74} />
      </div>
    </div>
  );
}

/* ---------- illustrated icons ---------- */
const st = { stroke: '#3b2a6b', strokeWidth: 2, strokeLinejoin: 'round' as const, strokeLinecap: 'round' as const };
export const Icon = {
  home: () => (<svg viewBox="0 0 32 32"><path d="M5 15 L16 5 L27 15 V27 H5Z" fill="#ffd48a" {...st} /><path d="M3 16 L16 4 L29 16" fill="none" {...st} stroke="#c9455f" strokeWidth="3" /><rect x="13" y="18" width="6" height="9" rx="3" fill="#8b6cf0" {...st} /></svg>),
  cal: () => (<svg viewBox="0 0 32 32"><rect x="4" y="7" width="24" height="21" rx="4" fill="#fff" {...st} /><path d="M4 11 Q4 7 8 7 H24 Q28 7 28 11 V14 H4Z" fill="#f27fa8" {...st} /><path d="M10 4 V9 M22 4 V9" {...st} /><circle cx="11" cy="20" r="2" fill="#8b6cf0" /><circle cx="16" cy="20" r="2" fill="#5cc6a7" /><circle cx="21" cy="20" r="2" fill="#f5c04a" /></svg>),
  sheet: () => (<svg viewBox="0 0 32 32"><path d="M9 4 H23 L23 7 Q23 13 16 16 Q23 19 23 25 V28 H9 V25 Q9 19 16 16 Q9 13 9 7Z" fill="#cdbdfb" {...st} /><path d="M12 25 Q16 21 20 25Z" fill="#f5c04a" /><path d="M7 4 H25 M7 28 H25" {...st} strokeWidth="3" /></svg>),
  inv: () => (<svg viewBox="0 0 32 32"><path d="M8 4 H22 L26 8 V28 H8Z" fill="#fff4e2" {...st} /><path d="M12 13 H22 M12 17 H22 M12 21 H18" {...st} /><circle cx="23" cy="24" r="6" fill="#f5c04a" {...st} /><path d="M23 21 V27 M21 23 H25" {...st} strokeWidth="1.6" /></svg>),
  me: () => (<svg viewBox="0 0 32 32"><circle cx="16" cy="13" r="7" fill="#ffd9c0" {...st} /><path d="M9 11 Q10 4 16 4 Q22 4 23 11 Q16 8 9 11Z" fill="#3fb5a0" {...st} /><path d="M5 28 Q7 20 16 20 Q25 20 27 28Z" fill="#8b6cf0" {...st} /></svg>),
  team: () => (<svg viewBox="0 0 32 32"><path d="M6 4 V28" {...st} strokeWidth="2.5" /><path d="M6 5 H26 L22 11 L26 17 H6Z" fill="#5cc6a7" {...st} /><circle cx="15" cy="11" r="3" fill="#fff" {...st} strokeWidth="1.5" /></svg>),
  backup: () => (<svg viewBox="0 0 32 32"><path d="M6 12 H26 V27 H6Z" fill="#a8693f" {...st} /><path d="M4 8 Q16 2 28 8 V12 H4Z" fill="#c98a55" {...st} /><rect x="13" y="15" width="6" height="7" rx="1.5" fill="#f5c04a" {...st} /></svg>),
  pin: () => (<svg viewBox="0 0 32 32"><path d="M16 29 Q6 18 6 12 A10 10 0 0 1 26 12 Q26 18 16 29Z" fill="#f27fa8" {...st} /><circle cx="16" cy="12" r="4" fill="#fff" {...st} /></svg>),
  coin: () => (<svg viewBox="0 0 32 32"><ellipse cx="16" cy="18" rx="11" ry="10" fill="#e0a83a" {...st} /><ellipse cx="16" cy="15" rx="11" ry="10" fill="#f5c04a" {...st} /><text x="16" y="20" textAnchor="middle" fontSize="12" fontWeight="700" fill="#3b2a6b" fontFamily="Fredoka,sans-serif">£</text></svg>),
  gem: () => (<svg viewBox="0 0 32 32"><path d="M8 6 H24 L29 13 L16 28 L3 13Z" fill="#9fd0ff" {...st} /><path d="M3 13 H29 M11 6 L16 28 L21 6" fill="none" {...st} strokeWidth="1.4" /></svg>),
  clock: () => (<svg viewBox="0 0 32 32"><circle cx="16" cy="17" r="11" fill="#fff4e2" {...st} /><path d="M16 17 V10 M16 17 L21 20" {...st} strokeWidth="2.4" /><path d="M12 4 H20" {...st} strokeWidth="3" /></svg>),
  building: () => (<svg viewBox="0 0 32 32"><path d="M6 28 V10 L16 4 L26 10 V28Z" fill="#cdbdfb" {...st} /><rect x="10" y="13" width="4" height="4" fill="#fff" {...st} strokeWidth="1.4" /><rect x="18" y="13" width="4" height="4" fill="#fff" {...st} strokeWidth="1.4" /><rect x="13" y="21" width="6" height="7" fill="#8b6cf0" {...st} strokeWidth="1.4" /></svg>),
};

/** Adventure-map style GPS radar. */
export function Radar({ dist, radius }: { dist: number | null; radius: number }) {
  const R = 56, scale = R / radius;
  const r = dist == null ? null : Math.min(dist * scale, 74);
  const inside = dist != null && dist <= radius;
  const ang = (-52 * Math.PI) / 180;
  const x = r == null ? 0 : 85 + r * Math.sin(-ang), y = r == null ? 0 : 85 - r * Math.cos(ang);
  return (
    <svg className="radar-map" viewBox="0 0 170 170" aria-hidden="true">
      <defs>
        <radialGradient id="parch" cx="50%" cy="45%" r="60%"><stop offset="0" stopColor="#fff8e8" /><stop offset="1" stopColor="#f1ddb5" /></radialGradient>
      </defs>
      <circle cx="85" cy="85" r="80" fill="url(#parch)" stroke="#3b2a6b" strokeWidth="2.5" />
      <path d="M20 60 Q50 50 60 70 T110 80 T160 70" stroke="#c9b48a" strokeWidth="1.5" fill="none" strokeDasharray="3 3" />
      <path d="M30 120 Q60 110 80 125 T150 120" stroke="#9fd0ff" strokeWidth="5" fill="none" opacity=".7" />
      <g fill="#9fdcb4" opacity=".9"><circle cx="40" cy="45" r="6" /><circle cx="48" cy="42" r="5" /><circle cx="130" cy="135" r="6" /><circle cx="138" cy="131" r="4" /></g>
      <circle cx="85" cy="85" r={R} fill="rgba(124,92,240,.12)" stroke="#7c5cf0" strokeWidth="2" strokeDasharray="5 4" className="radar-ring" />
      <circle className="radar-pulse" cx="85" cy="85" r={R} fill="none" stroke="#7c5cf0" strokeWidth="2" />
      <text x="85" y={85 - R - 5} textAnchor="middle" fontSize="10" fill="#7c5cf0" fontWeight="700" fontFamily="Nunito,sans-serif">{radius} m</text>
      <g transform="translate(85 85)"><path d="M0 -12 L8 4 L0 0 L-8 4Z" fill="#f27fa8" stroke="#3b2a6b" strokeWidth="1.5" transform="translate(0 -2)" /><circle r="3" fill="#3b2a6b" /></g>
      <g fontSize="9" fontWeight="700" fill="#8a7550" fontFamily="Fredoka,sans-serif" textAnchor="middle"><text x="85" y="16">N</text><text x="158" y="88">E</text><text x="85" y="161">S</text><text x="12" y="88">W</text></g>
      {r != null && (
        <g>
          <circle cx={x} cy={y} r="9" fill={inside ? '#5cc6a7' : '#ef6a7a'} stroke="#3b2a6b" strokeWidth="2" />
          <circle cx={x} cy={y - 2} r="3" fill="#ffd9c0" />
          {dist! * scale > 74 && <text x={x + 12} y={y - 8} fontSize="10" fill="#8a7550" fontFamily="Nunito">far</text>}
        </g>
      )}
    </svg>
  );
}
