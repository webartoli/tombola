import React from 'react';

interface Props {
  drawnNumbers: number[];
  interactive?: boolean;
  compact?: boolean;
  onToggleNumber?: (n: number) => void;
}

export const Board: React.FC<Props> = ({ drawnNumbers, interactive, compact, onToggleNumber }) => {
  const drawnSet = new Set(drawnNumbers);
  const last = drawnNumbers[drawnNumbers.length - 1];

  return (
    <div className="grid grid-cols-10 gap-1 sm:gap-1.5">
      {Array.from({ length: 90 }, (_, i) => i + 1).map((n) => {
        const isDrawn = drawnSet.has(n);
        const isLast = n === last;
        return (
          <button
            key={n}
            type="button"
            disabled={!interactive}
            onClick={() => interactive && onToggleNumber?.(n)}
            className={`t-display flex aspect-square items-center justify-center font-bold transition-all ${
              compact ? 'text-[11px] sm:text-xs' : 'text-sm sm:text-lg lg:text-2xl'
            } ${interactive ? 'cursor-pointer hover:scale-105' : 'cursor-default'}`}
            style={{
              borderRadius: 'var(--radius)',
              backgroundColor: isDrawn ? 'var(--accent)' : 'var(--surface-alt)',
              color: isDrawn ? 'var(--accent-text)' : 'var(--text)',
              border: isLast ? '2.5px solid var(--highlight)' : '1px solid var(--border)',
              opacity: isDrawn ? 1 : 0.72,
            }}
          >
            {n}
          </button>
        );
      })}
    </div>
  );
};
