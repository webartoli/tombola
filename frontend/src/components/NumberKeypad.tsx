import React, { useState } from 'react';
import { Check, Delete } from 'lucide-react';

interface Props {
  drawnNumbers: number[];
  onSubmitNumber: (n: number) => void;
}

export const NumberKeypad: React.FC<Props> = ({ drawnNumbers, onSubmitNumber }) => {
  const [buffer, setBuffer] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);

  const commitNumber = (raw: string) => {
    const n = parseInt(raw, 10);
    if (!n || n < 1 || n > 90) {
      setFeedback(`Numero non valido (${raw})`);
      setBuffer('');
      return;
    }
    if (drawnNumbers.includes(n)) {
      setFeedback(`Il ${n} è già uscito!`);
      setBuffer('');
      return;
    }
    onSubmitNumber(n);
    setFeedback(`Chiamato: ${n}`);
    setBuffer('');
  };

  const handleDigit = (d: string) => {
    setFeedback(null);
    if (buffer === '' && d === '0') {
      return; // nessun numero inizia con 0
    }
    const next = buffer + d;
    if (next.length === 2) {
      // Auto-salvataggio automatico alla seconda cifra!
      commitNumber(next);
    } else {
      setBuffer(next);
    }
  };

  const handleBackspace = () => {
    setBuffer((prev) => prev.slice(0, -1));
    setFeedback(null);
  };

  const handleOk = () => {
    if (buffer.length > 0) {
      commitNumber(buffer);
    }
  };

  const digits = ['1', '2', '3', '4', '5', '6', '7', '8', '9'];

  return (
    <div className="flex h-full flex-col justify-between gap-3">
      {/* Display numero in digitazione */}
      <div className="t-card flex flex-col items-center justify-center py-4">
        <span className="text-[11px] font-bold uppercase tracking-wider opacity-60">
          {buffer ? 'Premi la 2ª cifra o OK' : 'Digita numero (1–90)'}
        </span>
        <div className="t-display text-6xl font-bold leading-none mt-1" style={{ color: buffer ? 'var(--accent)' : 'var(--text-muted)' }}>
          {buffer || '--'}
        </div>
        <span className="mt-1.5 h-4 text-xs font-bold" style={{ color: feedback?.includes('già') || feedback?.includes('non valido') ? 'var(--accent)' : 'var(--highlight)' }}>
          {feedback || ''}
        </span>
      </div>

      {/* Griglia tasti grandi */}
      <div className="grid flex-1 grid-cols-3 gap-2.5">
        {digits.map((d) => (
          <button
            key={d}
            type="button"
            onClick={() => handleDigit(d)}
            className="t-card t-display flex items-center justify-center text-3xl font-bold active:scale-95 transition-transform"
          >
            {d}
          </button>
        ))}

        <button
          type="button"
          onClick={handleBackspace}
          className="t-btn-secondary flex items-center justify-center"
          aria-label="Cancella cifra"
        >
          <Delete size={26} />
        </button>

        <button
          type="button"
          onClick={() => handleDigit('0')}
          className="t-card t-display flex items-center justify-center text-3xl font-bold active:scale-95 transition-transform"
        >
          0
        </button>

        <button
          type="button"
          onClick={handleOk}
          disabled={!buffer}
          className="t-btn-primary flex items-center justify-center gap-1 text-lg disabled:opacity-40"
        >
          <Check size={24} /> OK
        </button>
      </div>
    </div>
  );
};
