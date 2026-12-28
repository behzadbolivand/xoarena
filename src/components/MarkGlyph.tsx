import React from 'react';
import type { Mark } from '../game/types';

/**
 * Strict flat 2D geometric board marks:
 * - X: #398BFF clean crossed lines
 * - O: #FF704F empty outlined circle (no fill, no 3D bevel, no avatars/mascots)
 */
export const MarkGlyph: React.FC<{
  mark: Mark;
  className?: string;
  animate?: boolean;
}> = ({ mark, className = 'w-full h-full', animate = false }) => {
  const animClass = animate ? 'animate-mark' : '';
  if (mark === 'X') {
    return (
      <svg
        viewBox="0 0 100 100"
        className={`${className} ${animClass}`}
        aria-label="X"
        role="img"
      >
        <line
          x1="22"
          y1="22"
          x2="78"
          y2="78"
          stroke="var(--mark-x)"
          strokeWidth="12"
          strokeLinecap="round"
        />
        <line
          x1="78"
          y1="22"
          x2="22"
          y2="78"
          stroke="var(--mark-x)"
          strokeWidth="12"
          strokeLinecap="round"
        />
      </svg>
    );
  }

  return (
    <svg
      viewBox="0 0 100 100"
      className={`${className} ${animClass}`}
      aria-label="O"
      role="img"
    >
      <circle
        cx="50"
        cy="50"
        r="30"
        fill="none"
        stroke="var(--mark-o)"
        strokeWidth="12"
      />
    </svg>
  );
};
