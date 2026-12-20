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
    <div className={`t-board ${fullHeight ? 't-board-full' : ''}`}>
      {Array.from({ length: 90 }, (_, i) => i + 1).map((n) => {
        const isDrawn = drawnSet.has(n);
        const isLast = n === last;
        return (
          <button
            key={n}
            type="button"
            disabled={!interactive}
            onClick={() => interactive && onToggleNumber?.(n)}
            className={`t-display t-board-cell flex items-center justify-center font-bold transition-all ${
              isDrawn ? 't-board-cell-drawn' : ''
            } ${isLast ? 't-board-cell-last' : ''} ${
              fullHeight
                ? 'text-xl sm:text-2xl lg:text-3xl xl:text-4xl'
                : 'aspect-square text-sm sm:text-base'
            } ${interactive ? 'cursor-pointer active:scale-95' : 'cursor-default'}`}
          >
            {n}
          </button>
        );
      })}
    </div>
  );
};
