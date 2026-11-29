const hash = (n) => {
  const x = Math.sin(n * 127.1) * 43758.5453;
  return x - Math.floor(x);
};

function Windows({ x0, y0, cols, rows, gx = 28, gy = 44, seed, skip }) {
  const items = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const x = x0 + c * gx;
      const y = y0 + r * gy;
      if (skip && skip(x, y)) continue;
      const k = hash(seed + r * 13 + c * 7);
      const lit = k > 0.84;
      const broken = k < 0.1;
      items.push(
        <rect
          key={`${r}-${c}`}
          x={x}
          y={y}
          width="16"
          height="26"
          fill={lit ? '#E63946' : broken ? '#030304' : '#13161d'}
          stroke="#252932"
          strokeWidth="0.6"
          opacity={lit ? 0.9 : 1}
          className={lit && k > 0.93 ? 'flicker' : undefined}
          style={lit ? { filter: 'drop-shadow(0 0 6px #E63946)' } : undefined}
        />
      );
    }
  }
  return <g>{items}</g>;
}

// Abandoned futuristic university. Pure SVG, no external assets.
export default function HeroBackdrop() {
  return (
    <svg
      className="scene-svg h-full w-full"
      viewBox="0 0 1440 800"
      preserveAspectRatio="xMidYMax slice"
      aria-hidden="true"
    >
      <defs>
        <radialGradient id="sky" cx="720" cy="430" r="620" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#E63946" stopOpacity="0.5" />
          <stop offset="0.5" stopColor="#FF6B35" stopOpacity="0.1" />
          <stop offset="1" stopColor="#08090C" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="beam" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#FF6B35" stopOpacity="0.5" />
          <stop offset="1" stopColor="#E63946" stopOpacity="0" />
        </linearGradient>
        <linearGradient id="spill" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#E63946" stopOpacity="0.45" />
          <stop offset="1" stopColor="#E63946" stopOpacity="0" />
        </linearGradient>
        <linearGradient id="fog" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#8a8f9a" stopOpacity="0" />
          <stop offset="1" stopColor="#8a8f9a" stopOpacity="0.22" />
        </linearGradient>
      </defs>

      <rect width="1440" height="800" fill="url(#sky)" />

      {/* far ruined skyline */}
      <path
        d="M0 700V520h40l8-50h42l6 70h54l6-110 14-30 14 30 6 130h60l6-60h44l6 100h34V700z"
        fill="#0d0f14"
      />
      <path
        d="M1100 700V580h40l6-80h54l10-60 14-60 14 60 8 80h54l6-50h44l6 90h44l30-20V700z"
        fill="#0d0f14"
      />

      {/* wings */}
      <polygon points="330,700 330,490 380,490 390,480 620,480 620,700" fill="#0b0d11" stroke="#23262f" />
      <polygon
        points="820,700 820,470 960,470 975,455 1000,500 1040,490 1050,540 1110,540 1110,700"
        fill="#0b0d11"
        stroke="#23262f"
      />
      <Windows x0={350} y0={505} cols={9} rows={4} seed={3} />
      <Windows x0={840} y0={490} cols={9} rows={4} seed={11} skip={(x, y) => x > 975 && y < 545} />

      {/* central hall, pediment, tower */}
      <rect x="620" y="400" width="200" height="300" fill="#0c0e13" stroke="#23262f" />
      <polygon points="610,400 720,325 830,400" fill="#0c0e13" stroke="#2c303a" />
      <polygon points="690,330 690,210 700,200 745,200 755,232 750,250 750,330" fill="#0b0d11" stroke="#2c303a" />
      <line x1="720" y1="200" x2="720" y2="150" stroke="#3a3f4b" strokeWidth="2" />
      <circle className="tower-light" cx="720" cy="148" r="4" fill="#E63946" style={{ filter: 'drop-shadow(0 0 8px #E63946)' }} />
      <rect x="712" y="225" width="16" height="30" fill="#E63946" opacity="0.85" style={{ filter: 'drop-shadow(0 0 8px #E63946)' }} />
      {Array.from({ length: 7 }, (_, i) => (
        <rect key={i} x={636 + i * 28} y="420" width="12" height="280" fill="#12151b" stroke="#252932" />
      ))}
      <rect x="696" y="610" width="48" height="90" fill="#050608" />
      <polygon points="696,700 744,700 810,800 630,800" fill="url(#spill)" />

      {/* holo ring + sweeping searchlight */}
      <g className="ring" fill="none" stroke="#E63946" strokeOpacity="0.55">
        <circle cx="720" cy="235" r="74" strokeDasharray="3 9" />
        <circle cx="720" cy="235" r="96" strokeDasharray="30 18 4 18" strokeOpacity="0.3" />
      </g>
      <g className="beam">
        <polygon points="720,200 560,-260 880,-260" fill="url(#beam)" />
      </g>

      {/* ground + fog */}
      <rect y="700" width="1440" height="100" fill="#07080b" />
      <rect y="620" width="1440" height="180" fill="url(#fog)" />
    </svg>
  );
}
