import React, { useRef, useState } from 'react';
import { Camera, Check, Loader2, RotateCcw, X } from 'lucide-react';
import { createWorker, PSM } from 'tesseract.js';
import { generateId } from '../lib/config';
import { createEmptyGrid, validateGrid } from '../lib/tombolaLogic';
import type { PlayerCard } from '../types';

interface Props {
  defaultLabel?: string;
  onSave: (card: PlayerCard) => void;
  onCancel: () => void;
}

const COL_LABELS = ['1-9', '10', '20', '30', '40', '50', '60', '70', '80+'];

function getColRange(col: number): [number, number] {
  if (col === 0) return [1, 9];
  if (col === 8) return [80, 90];
  return [col * 10, col * 10 + 9];
}

function isInColRange(val: number, col: number): boolean {
  const [min, max] = getColRange(col);
  return val >= min && val <= max;
}

function loadImageFromFile(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Impossibile leggere immagine'));
    };
    img.src = url;
  });
}

function binarizeCellCanvas(
  srcCanvas: HTMLCanvasElement,
  sx: number,
  sy: number,
  sw: number,
  sh: number
): { dataUrl: string; inkRatio: number } {
  const scale = 2;
  const tw = Math.max(1, Math.round(sw * scale));
  const th = Math.max(1, Math.round(sh * scale));
  const out = document.createElement('canvas');
  out.width = tw;
  out.height = th;
  const ctx = out.getContext('2d');
  if (!ctx) return { dataUrl: '', inkRatio: 0 };

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, tw, th);
  ctx.drawImage(srcCanvas, sx, sy, sw, sh, 0, 0, tw, th);

  const imgData = ctx.getImageData(0, 0, tw, th);
  const d = imgData.data;
  const grays = new Uint8Array(tw * th);
  let sum = 0;

  for (let i = 0; i < grays.length; i++) {
    const g = Math.round(0.299 * d[i * 4] + 0.587 * d[i * 4 + 1] + 0.114 * d[i * 4 + 2]);
    grays[i] = g;
    sum += g;
  }

  const mean = sum / grays.length;
  const threshold = Math.max(60, Math.min(200, mean * 0.78));
  let darkPixels = 0;

  for (let i = 0; i < grays.length; i++) {
    const isDark = grays[i] < threshold;
    if (isDark) darkPixels++;
    const v = isDark ? 0 : 255;
    const p = i * 4;
    d[p] = v;
    d[p + 1] = v;
    d[p + 2] = v;
    d[p + 3] = 255;
  }

  ctx.putImageData(imgData, 0, 0);
  return {
    dataUrl: out.toDataURL('image/png'),
    inkRatio: darkPixels / grays.length,
  };
}

export const CardEditor: React.FC<Props> = ({ defaultLabel = 'Cartella', onSave, onCancel }) => {
  const [label, setLabel] = useState(defaultLabel);
  const [grid, setGrid] = useState<(number | null)[][]>(createEmptyGrid());
  const [error, setError] = useState<string | null>(null);
  const [scanning, setScanning] = useState(false);
  const [scanStatus, setScanStatus] = useState<string | null>(null);
  const cellRefs = useRef<(HTMLInputElement | null)[]>([]);

  const totalCount = grid.reduce((acc, row) => acc + row.filter((v) => v !== null).length, 0);

  const focusCell = (r: number, c: number) => {
    const idx = r * 9 + c;
    const nextEl = cellRefs.current[idx];
    if (nextEl) {
      nextEl.focus();
      nextEl.select();
    }
  };

  const focusNextCell = (r: number, c: number) => {
    const nextIdx = r * 9 + c + 1;
    if (nextIdx < 27) {
      focusCell(Math.floor(nextIdx / 9), nextIdx % 9);
    }
  };

  const handleCellChange = (r: number, c: number, raw: string) => {
    const clean = raw.replace(/[^0-9]/g, '');
    const next = grid.map((row) => [...row]);
    if (!clean) {
      next[r][c] = null;
      setGrid(next);
      setError(null);
      return;
    }

    const val = parseInt(clean, 10);
    if (val >= 1 && val <= 90) {
      next[r][c] = val;
      setGrid(next);
      setError(null);
      // Auto-avanzamento veloce quando la cella è completa
      if (isInColRange(val, c) && ((c === 0 && clean.length === 1) || clean.length === 2)) {
        focusNextCell(r, c);
      }
    }
  };

  const handleCellKeyDown = (r: number, c: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' || e.key === 'ArrowRight') {
      e.preventDefault();
      focusNextCell(r, c);
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      const prevIdx = r * 9 + c - 1;
      if (prevIdx >= 0) focusCell(Math.floor(prevIdx / 9), prevIdx % 9);
    } else if (e.key === 'Backspace' && grid[r][c] === null) {
      const prevIdx = r * 9 + c - 1;
      if (prevIdx >= 0) focusCell(Math.floor(prevIdx / 9), prevIdx % 9);
    }
  };

  const handleOcr = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setScanning(true);
    setError(null);
    setScanStatus('Preparazione griglia 3×9...');

    let worker: Awaited<ReturnType<typeof createWorker>> | null = null;
    try {
      const img = await loadImageFromFile(file);
      const maxWidth = 1350;
      const scale = Math.min(1, maxWidth / img.width);
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(img.width * scale));
      canvas.height = Math.max(1, Math.round(img.height * scale));
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas non disponibile');
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

      const cellW = canvas.width / 9;
      const cellH = canvas.height / 3;
      const padX = cellW * 0.12;
      const padY = cellH * 0.14;

      const candidates: Array<{ r: number; c: number; dataUrl: string }> = [];
      for (let r = 0; r < 3; r++) {
        for (let c = 0; c < 9; c++) {
          const { dataUrl, inkRatio } = binarizeCellCanvas(
            canvas,
            c * cellW + padX,
            r * cellH + padY,
            cellW - padX * 2,
            cellH - padY * 2
          );
          // Salta celle praticamente vuote o piene (sfondo/ombra)
          if (dataUrl && inkRatio >= 0.02 && inkRatio <= 0.55) {
            candidates.push({ r, c, dataUrl });
          }
        }
      }

      if (candidates.length === 0) {
        setError('Griglia non rilevata: ritaglia la foto sui bordi della cartella o inserisci i numeri a mano.');
        return;
      }

      setScanStatus(`Lettura ${candidates.length} celle...`);
      worker = await createWorker('eng');
      await worker.setParameters({
        tessedit_char_whitelist: '0123456789',
        tessedit_pageseg_mode: PSM.SINGLE_LINE,
      });

      const next = createEmptyGrid();
      const seen = new Set<number>();
      let readCount = 0;

      for (const cell of candidates) {
        const { data } = await worker.recognize(cell.dataUrl);
        const rawDigits = (data.text || '').replace(/[^0-9]/g, '');
        if (!rawDigits) continue;
        const val = parseInt(rawDigits, 10);
        if (val >= 1 && val <= 90 && isInColRange(val, cell.c) && !seen.has(val)) {
          next[cell.r][cell.c] = val;
          seen.add(val);
          readCount++;
        }
      }

      setGrid(next);
      if (readCount === 0) {
        setError('Nessun numero riconosciuto nelle decine corrette. Ritaglia bene la cartella 3×9 o inserisci a mano.');
      } else {
        setError(`Letti ${readCount}/15 numeri (griglia 3×9): controlla e completa le celle mancanti.`);
      }
    } catch {
      setError('Scansione non riuscita. Inserisci i numeri a mano.');
    } finally {
      if (worker) {
        await worker.terminate().catch(() => {});
      }
      setScanning(false);
      setScanStatus(null);
    }
  };

  const handleSave = () => {
    const check = validateGrid(grid);
    if (!check.valid) {
      setError(check.message || 'Schedina non valida');
      return;
    }
    onSave({
      id: generateId(),
      label: label.trim() || defaultLabel,
      grid,
    });
  };

  return (
    <div className="t-card p-4 space-y-3">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="t-display text-lg font-bold">Nuova Cartella</h3>
          <p className="text-[11px] opacity-65">
            Numeri inseriti: <strong>{totalCount}/15</strong> (5 per riga)
          </p>
        </div>
        <button onClick={onCancel} className="p-1 opacity-70 hover:opacity-100" aria-label="Chiudi">
          <X size={18} />
        </button>
      </div>

      <div className="flex flex-wrap gap-2">
        <input
          type="text"
          value={label}
          onChange={(e) => setLabel(e.target.value)}
          placeholder="Nome cartella (es. Cartella #1)"
          className="flex-1 rounded border px-3 py-2 text-sm"
          style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface-alt)', color: 'var(--text)' }}
        />
        <label className="t-btn-secondary flex cursor-pointer items-center gap-1.5 px-3 py-2 text-xs">
          {scanning ? <Loader2 size={16} className="animate-spin" /> : <Camera size={16} />}
          {scanning ? 'Lettura...' : 'Foto 3×9'}
          <input
            type="file"
            accept="image/*"
            capture="environment"
            className="hidden"
            disabled={scanning}
            onChange={handleOcr}
          />
        </label>
        {totalCount > 0 && (
          <button
            type="button"
            onClick={() => {
              setGrid(createEmptyGrid());
              setError(null);
            }}
            className="t-btn-secondary flex items-center gap-1 px-2.5 py-2 text-xs"
            title="Svuota griglia"
          >
            <RotateCcw size={14} />
          </button>
        )}
      </div>

      <p className="text-[10px] opacity-60">
        Per la foto: inquadra o ritaglia esattamente il rettangolo 3×9 della cartella con buona luce.
        {scanStatus ? ` (${scanStatus})` : ''}
      </p>

      <div className="overflow-x-auto py-1">
        <div className="grid grid-cols-9 gap-1 pb-1">
          {COL_LABELS.map((lbl, c) => (
            <span key={c} className="text-center text-[9px] font-bold opacity-50">
              {lbl}
            </span>
          ))}
        </div>
        <div className="space-y-1">
          {grid.map((row, r) => {
            const rowCount = row.filter((v) => v !== null).length;
            return (
              <div key={r} className="space-y-0.5">
                <div className="grid grid-cols-9 gap-1">
                  {row.map((val, c) => {
                    const outOfRange = val !== null && !isInColRange(val, c);
                    return (
                      <input
                        key={`${r}-${c}`}
                        ref={(el) => {
                          cellRefs.current[r * 9 + c] = el;
                        }}
                        type="text"
                        inputMode="numeric"
                        maxLength={2}
                        value={val ?? ''}
                        onChange={(e) => handleCellChange(r, c, e.target.value)}
                        onKeyDown={(e) => handleCellKeyDown(r, c, e)}
                        className="t-display h-10 w-full min-w-[30px] rounded border text-center text-sm font-bold focus:outline-none"
                        style={{
                          borderColor: outOfRange ? 'var(--accent)' : 'var(--border)',
                          backgroundColor: val ? 'var(--surface)' : 'var(--surface-alt)',
                          color: outOfRange ? 'var(--accent)' : 'var(--text)',
                        }}
                      />
                    );
                  })}
                </div>
                <div className="text-right text-[9px] opacity-50">
                  Riga {r + 1}: {rowCount}/5
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {error && <p className="text-xs font-semibold" style={{ color: 'var(--accent)' }}>{error}</p>}

      <div className="flex justify-end gap-2">
        <button onClick={onCancel} className="t-btn-secondary px-4 py-2 text-sm">
          Annulla
        </button>
        <button onClick={handleSave} className="t-btn-primary flex items-center gap-1.5 px-4 py-2 text-sm">
          <Check size={16} /> Salva
        </button>
      </div>
    </div>
  );
};
