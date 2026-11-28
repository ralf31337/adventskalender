import { useMemo, type CSSProperties } from 'react';

const FLAKE_COUNT = 40;

export function Snow() {
  const flakes = useMemo(
    () =>
      Array.from({ length: FLAKE_COUNT }, (_, i) => ({
        id: i,
        style: {
          left: `${Math.random() * 100}%`,
          fontSize: `${0.5 + Math.random() * 1.1}rem`,
          opacity: 0.35 + Math.random() * 0.5,
          animationDuration: `${8 + Math.random() * 12}s, ${3 + Math.random() * 4}s`,
          animationDelay: `${-Math.random() * 20}s, ${-Math.random() * 4}s`,
        } as CSSProperties,
      })),
    [],
  );

  return (
    <div className="snow" aria-hidden="true">
      {flakes.map((flake) => (
        <span key={flake.id} className="snow-flake" style={flake.style}>
          ❄
        </span>
      ))}
    </div>
  );
}
