import React from 'react';

interface Props {
  drawnNumbers: number[];
  interactive?: boolean;
  fullHeight?: boolean;
  onToggleNumber?: (n: number) => void;
}

export const Board: React.FC<Props> = ({ drawnNumbers, interactive, fullHeight, onToggleNumber }) => {
  const drawnSet = new Set(drawnNumbers);
  const last = drawnNumbers[drawnNumbers.length - 1];

  return (
    <div
      className={`grid grid-cols-10 gap-1 sm:gap-1.5 ${
        fullHeight ? 'h-full w-full grid-rows-9' : ''
      }`}
    >
      {Array.from({ length: 90 }, (_, i) => i + 1).map((n) => {
        const isDrawn = drawnSet.has(n);
        const isLast = n === last;
        return (
          <button
            key={n}
            type="button"
            disabled={!interactive}
            onClick={() => interactive && onToggleNumber?.(n)}
            className={`t-display flex items-center justify-center font-bold transition-all ${
              fullHeight
                ? 'h-full w-full text-xl sm:text-2xl lg:text-3xl xl:text-4xl'
                : 'aspect-square text-sm sm:text-base'
            } ${interactive ? 'cursor-pointer active:scale-95' : 'cursor-default'}`}
            style={{
              borderRadius: 'var(--radius)',
              backgroundColor: isDrawn ? 'var(--accent)' : 'var(--surface-alt)',
              color: isDrawn ? 'var(--accent-text)' : 'var(--text)',
              border: isLast ? '3px solid var(--highlight)' : '1px solid var(--border)',
              opacity: isDrawn ? 1 : 0.65,
            }}
          >
            {n}
          </button>
        );
      })}
    </div>
  );
};
