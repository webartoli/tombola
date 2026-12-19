import React, { useState } from 'react';
import { Camera, Check, Loader2, X } from 'lucide-react';
import { createWorker } from 'tesseract.js';
import { createEmptyGrid, validateGrid } from '../lib/tombolaLogic';
import type { PlayerCard } from '../types';

interface Props {
  onSave: (card: PlayerCard) => void;
  onCancel: () => void;
}

export const CardEditor: React.FC<Props> = ({ onSave, onCancel }) => {
  const [label, setLabel] = useState('');
  const [grid, setGrid] = useState<(number | null)[][]>(createEmptyGrid());
  const [error, setError] = useState<string | null>(null);
  const [scanning, setScanning] = useState(false);

  const handleCellChange = (r: number, c: number, raw: string) => {
    const clean = raw.replace(/[^0-9]/g, '');
    const next = grid.map((row) => [...row]);
    if (!clean) {
      next[r][c] = null;
    } else {
      const val = parseInt(clean, 10);
      if (val >= 1 && val <= 90) {
        next[r][c] = val;
      }
    }
    setGrid(next);
    setError(null);
  };

  const handleOcr = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setScanning(true);
    setError(null);
    try {
      const worker = await createWorker('ita');
      const { data } = await worker.recognize(file);
      await worker.terminate();

      const matches = (data.text.match(/\b([1-9]|[1-8][0-9]|90)\b/g) || []).map((n) => parseInt(n, 10));
      const unique = Array.from(new Set(matches)).slice(0, 15);
      if (unique.length === 0) {
        setError('Nessun numero letto. Riprova con una foto più nitida o inseriscili a mano.');
      } else {
        const next = createEmptyGrid();
        unique.forEach((num, idx) => {
          const r = Math.floor(idx / 5);
          const c = num === 90 ? 8 : Math.floor(num / 10);
          if (r < 3 && next[r][c] === null) {
            next[r][c] = num;
          } else {
            // fallback prima cella libera sulla riga
            const free = next[r].findIndex((v) => v === null);
            if (free !== -1) next[r][free] = num;
          }
        });
        setGrid(next);
        setError(`Letti ${unique.length} numeri: controlla e correggi prima di salvare.`);
      }
    } catch {
      setError('Errore durante la scansione OCR. Puoi inserire i numeri manualmente.');
    } finally {
      setScanning(false);
    }
  };

  const handleSave = () => {
    const check = validateGrid(grid);
    if (!check.valid) {
      setError(check.message || 'Schedina non valida');
      return;
    }
    onSave({
      id: crypto.randomUUID(),
      label: label.trim() || 'Schedina',
      grid,
    });
  };

  return (
    <div className="t-card p-4 space-y-3">
      <div className="flex items-center justify-between">
        <h3 className="t-display text-lg font-bold">Nuova Schedina</h3>
        <button onClick={onCancel} className="p-1 opacity-70 hover:opacity-100">
          <X size={18} />
        </button>
      </div>

      <div className="flex flex-wrap gap-2">
        <input
          type="text"
          value={label}
          onChange={(e) => setLabel(e.target.value)}
          placeholder="Etichetta (es. Cartella #1)"
          className="flex-1 rounded border px-3 py-1.5 text-sm"
          style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface-alt)', color: 'var(--text)' }}
        />
        <label className="t-btn-secondary flex cursor-pointer items-center gap-1.5 px-3 py-1.5 text-sm">
          {scanning ? <Loader2 size={16} className="animate-spin" /> : <Camera size={16} />}
          {scanning ? 'Lettura...' : 'Scansiona Foto'}
          <input type="file" accept="image/*" capture="environment" className="hidden" onChange={handleOcr} />
        </label>
      </div>

      <div className="grid grid-cols-9 gap-1 overflow-x-auto py-1">
        {grid.map((row, r) =>
          row.map((val, c) => (
            <input
              key={`${r}-${c}`}
              type="text"
              inputMode="numeric"
              maxLength={2}
              value={val ?? ''}
              onChange={(e) => handleCellChange(r, c, e.target.value)}
              className="t-display h-10 w-full min-w-[30px] rounded border text-center text-sm font-bold focus:outline-none"
              style={{
                borderColor: 'var(--border)',
                backgroundColor: val ? 'var(--surface)' : 'var(--surface-alt)',
                color: 'var(--text)',
              }}
            />
          ))
        )}
      </div>

      {error && <p className="text-xs font-semibold" style={{ color: 'var(--accent)' }}>{error}</p>}

      <div className="flex justify-end gap-2">
        <button onClick={onCancel} className="t-btn-secondary px-4 py-2 text-sm">
          Annulla
        </button>
        <button onClick={handleSave} className="t-btn-primary flex items-center gap-1.5 px-4 py-2 text-sm">
          <Check size={16} /> Salva Schedina
        </button>
      </div>
    </div>
  );
};
