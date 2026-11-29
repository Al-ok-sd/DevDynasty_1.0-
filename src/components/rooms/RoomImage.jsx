// Stylised room illustrations (pure SVG, no external images), themed to the CampusSpace palette.
const grid = (R, C, fn) => Array.from({ length: R * C }, (_, i) => fn(Math.floor(i / C), i % C));
const lit = (n, mod) => n % mod === 0;

function Scene({ type }) {
  switch (type) {
    case 'lab':
      return (
        <g>
          {grid(3, 5, (r, c) => {
            const x = 90 + c * 130;
            const y = 175 + r * 80;
            const on = lit(r * 5 + c, 3);
            return (
              <g key={`${r}-${c}`}>
                <rect x={x} y={y} width="100" height="12" rx="2" fill="#20242d" />
                <rect x={x + 32} y={y - 34} width="36" height="28" rx="2" fill="#0d0f14" stroke="#2b303b" />
                <rect x={x + 36} y={y - 30} width="28" height="20" fill={on ? '#E63946' : '#FF6B35'} opacity={on ? 0.9 : 0.3} />
              </g>
            );
          })}
        </g>
      );
    case 'classroom':
      return (
        <g>
          <rect x="230" y="55" width="340" height="95" rx="4" fill="#1c2027" stroke="#E63946" strokeOpacity=".5" />
          <line x1="260" y1="85" x2="420" y2="85" stroke="#9297A1" strokeOpacity=".4" />
          <line x1="260" y1="105" x2="360" y2="105" stroke="#9297A1" strokeOpacity=".3" />
          {grid(3, 4, (r, c) => (
            <rect key={`${r}-${c}`} x={125 + c * 150} y={215 + r * 62} width="110" height="22" rx="4" fill={lit(r * 4 + c, 5) ? '#3a1a1f' : '#1d2028'} stroke="#2b303b" />
          ))}
        </g>
      );
    case 'conference':
      return (
        <g>
          <rect x="260" y="45" width="280" height="105" rx="4" fill="url(#ri-screen)" stroke="#E63946" strokeOpacity=".6" />
          <ellipse cx="400" cy="300" rx="230" ry="62" fill="#1c2027" stroke="#E63946" strokeOpacity=".4" />
          {Array.from({ length: 8 }, (_, i) => (
            <g key={i}>
              <circle cx={185 + i * 62} cy="232" r="14" fill="#161920" stroke="#2b303b" />
              <circle cx={185 + i * 62} cy="368" r="14" fill="#161920" stroke="#2b303b" />
            </g>
          ))}
        </g>
      );
    case 'meeting':
      return (
        <g>
          <rect x="290" y="60" width="220" height="100" rx="4" fill="url(#ri-screen)" stroke="#E63946" strokeOpacity=".6" />
          <ellipse cx="400" cy="300" rx="130" ry="44" fill="#1c2027" stroke="#E63946" strokeOpacity=".4" />
          {[[290, 245], [400, 235], [510, 245], [320, 360], [480, 360]].map(([x, y]) => (
            <circle key={`${x}-${y}`} cx={x} cy={y} r="16" fill="#161920" stroke="#2b303b" />
          ))}
        </g>
      );
    case 'auditorium':
      return (
        <g>
          <polygon points="300,60 500,60 640,200 160,200" fill="#E63946" opacity=".08" />
          <rect x="200" y="70" width="400" height="34" rx="4" fill="#1c2027" stroke="#E63946" strokeOpacity=".5" />
          {Array.from({ length: 6 }, (_, r) =>
            Array.from({ length: 9 + r * 2 }, (_, c, arr) => {
              const n = 9 + r * 2;
              const x = 400 - (n * 32) / 2 + c * 32;
              return <rect key={`${r}-${c}`} x={x} y={190 + r * 40} width="24" height="16" rx="4" fill={lit(r + c, 9) ? '#E63946' : '#1a1d25'} fillOpacity={lit(r + c, 9) ? 0.5 : 1} stroke="#2b303b" />;
            })
          )}
        </g>
      );
    case 'study':
      return (
        <g>
          {[160, 480].map((x) => (
            <g key={x}>
              <rect x={x} y="170" width="170" height="100" rx="6" fill="#161920" stroke="#2b303b" />
              <rect x={x + 10} y="278" width="150" height="16" rx="3" fill="#20242d" />
              <rect x={x + 55} y="210" width="40" height="28" rx="2" fill="#0d0f14" stroke="#2b303b" />
              <rect x={x + 59} y="214" width="32" height="20" fill="#E63946" opacity=".45" />
              <circle cx={x + 138} cy="232" r="22" fill="#FF6B35" opacity=".2" />
              <circle cx={x + 138} cy="232" r="6" fill="#FF6B35" />
            </g>
          ))}
        </g>
      );
    default: // seminar
      return (
        <g>
          <rect x="240" y="55" width="320" height="140" rx="6" fill="url(#ri-screen)" stroke="#E63946" strokeOpacity=".6" />
          {grid(4, 9, (r, c) => (
            <rect key={`${r}-${c}`} x={134 + c * 58} y={250 + r * 40} width="34" height="22" rx="5" fill={lit(r * 9 + c, 7) ? '#E63946' : '#1a1d25'} fillOpacity={lit(r * 9 + c, 7) ? 0.5 : 1} stroke="#2b303b" />
          ))}
        </g>
      );
  }
}

export default function RoomImage({ type, className = '' }) {
  return (
    <svg viewBox="0 0 800 450" preserveAspectRatio="xMidYMid slice" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="ri-bg" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#1a1d25" />
          <stop offset="1" stopColor="#0d0f14" />
        </linearGradient>
        <radialGradient id="ri-glow" cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor="#E63946" stopOpacity=".5" />
          <stop offset="1" stopColor="#E63946" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="ri-screen" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#E63946" stopOpacity=".55" />
          <stop offset="1" stopColor="#FF6B35" stopOpacity=".2" />
        </linearGradient>
        <radialGradient id="ri-vig" cx="0.5" cy="0.5" r="0.75">
          <stop offset="0.55" stopColor="#000" stopOpacity="0" />
          <stop offset="1" stopColor="#000" stopOpacity=".65" />
        </radialGradient>
      </defs>
      <rect width="800" height="450" fill="url(#ri-bg)" />
      <ellipse cx="400" cy="30" rx="380" ry="120" fill="url(#ri-glow)" />
      <rect x="150" y="14" width="500" height="6" rx="3" fill="#E63946" opacity=".85" />
      <path d="M0 330H800V450H0Z" fill="#0b0d11" />
      {[346, 368, 396, 430].map((y) => (
        <line key={y} x1="0" x2="800" y1={y} y2={y} stroke="#E63946" strokeOpacity=".12" />
      ))}
      <Scene type={type} />
      <rect width="800" height="450" fill="url(#ri-vig)" />
    </svg>
  );
}
