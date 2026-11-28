import { useEffect, useMemo, type CSSProperties } from 'react';

const FLAKE_COUNT = 70;
const DURATION_MS = 2800;
const GLYPHS = ['❄', '❅', '❆'];

export function SnowBurst({ onDone }: { onDone: () => void }) {
  const flakes = useMemo(
    () =>
      Array.from({ length: FLAKE_COUNT }, (_, i) => {
        const angle = Math.random() * Math.PI * 2;
        const distance = 25 + Math.random() * 45;
        return {
          id: i,
          glyph: GLYPHS[i % GLYPHS.length],
          style: {
            '--dx': `${Math.cos(angle) * distance}vmin`,
            '--dy': `${Math.sin(angle) * distance}vmin`,
            '--spin': `${(Math.random() - 0.5) * 720}deg`,
            fontSize: `${1 + Math.random() * 2}rem`,
            animationDelay: `${Math.random() * 250}ms`,
          } as CSSProperties,
        };
      }),
    [],
  );

  useEffect(() => {
    const timer = setTimeout(onDone, DURATION_MS);
    return () => clearTimeout(timer);
  }, [onDone]);

  return (
    <div className="snow-burst" aria-hidden="true">
      {flakes.map((flake) => (
        <span key={flake.id} className="snow-burst-flake" style={flake.style}>
          {flake.glyph}
        </span>
      ))}
      <div className="snow-burst-text">Gelöst!</div>
    </div>
  );
}
