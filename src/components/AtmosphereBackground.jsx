import { useMemo } from 'react';

// Fixed cinematic backdrop: grid, drifting smoke, rising dust, scanline, vignette.
export default function AtmosphereBackground() {
  const dust = useMemo(
    () =>
      Array.from({ length: 26 }, (_, i) => ({
        id: i,
        left: Math.random() * 100,
        size: 1 + Math.random() * 2.2,
        duration: 16 + Math.random() * 22,
        delay: -Math.random() * 30,
        drift: (Math.random() - 0.5) * 160,
      })),
    []
  );

  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 -z-10 overflow-hidden bg-void">
      <div className="bg-grid absolute inset-0" />

      <div
        className="smoke animate-smoke-drift left-[-10%] top-[-12%] h-[45vh] w-[60vw]"
        style={{ background: 'rgba(230,57,70,0.16)' }}
      />
      <div
        className="smoke animate-smoke-drift right-[-12%] top-[35%] h-[50vh] w-[55vw]"
        style={{ background: 'rgba(255,107,53,0.09)', animationDelay: '-9s', animationDuration: '34s' }}
      />
      <div
        className="smoke animate-smoke-drift bottom-[-18%] left-[15%] h-[40vh] w-[70vw]"
        style={{ background: 'rgba(146,151,161,0.10)', animationDelay: '-16s' }}
      />

      {dust.map((d) => (
        <span
          key={d.id}
          className="dust"
          style={{
            left: `${d.left}%`,
            width: d.size,
            height: d.size,
            animationDuration: `${d.duration}s`,
            animationDelay: `${d.delay}s`,
            '--drift': `${d.drift}px`,
          }}
        />
      ))}

      <div className="absolute inset-x-0 top-0 h-40 animate-scan bg-gradient-to-b from-transparent via-crimson/[0.05] to-transparent" />
      <div className="vignette absolute inset-0" />
    </div>
  );
}
