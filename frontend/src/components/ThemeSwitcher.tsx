import React from 'react';
import { Moon, Sun } from 'lucide-react';
import type { ColorMode, ThemeId } from '../types';

interface Props {
  theme: ThemeId;
  colorMode: ColorMode;
  onChangeTheme: (t: ThemeId) => void;
  onChangeColorMode: (m: ColorMode) => void;
}

const THEMES: { id: ThemeId; label: string; desc: string }[] = [
  { id: 'nonna', label: 'Tavolo della Nonna', desc: 'Calda, classica e tradizionale' },
  { id: 'circolo', label: 'Circolo Bolognese', desc: 'Alto contrasto, numeri grandi' },
  { id: 'minimal', label: 'Minimalismo', desc: 'Pulita, ordinata e moderna' },
];

export const ThemeSwitcher: React.FC<Props> = ({
  theme,
  colorMode,
  onChangeTheme,
  onChangeColorMode,
}) => {
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <span className="text-xs font-bold uppercase tracking-wider opacity-70">Luminosità</span>
        <button
          onClick={() => onChangeColorMode(colorMode === 'light' ? 'dark' : 'light')}
          className="t-btn-secondary flex items-center gap-2 px-3 py-1.5 text-xs"
        >
          {colorMode === 'light' ? <Moon size={14} /> : <Sun size={14} />}
          {colorMode === 'light' ? 'Passa a Scuro' : 'Passa a Chiaro'}
        </button>
      </div>
      <div className="space-y-2">
        <span className="text-xs font-bold uppercase tracking-wider opacity-70">Stile grafico</span>
        {THEMES.map((t) => {
          const active = theme === t.id;
          return (
            <button
              key={t.id}
              onClick={() => onChangeTheme(t.id)}
              className="flex w-full flex-col items-start rounded-lg border p-3 text-left transition-colors"
              style={{
                borderColor: active ? 'var(--accent)' : 'var(--border)',
                backgroundColor: active ? 'var(--accent)' : 'var(--surface-alt)',
                color: active ? 'var(--accent-text)' : 'var(--text)',
              }}
            >
              <span className="text-sm font-bold">{t.label}</span>
              <span className="text-[11px] opacity-80">{t.desc}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
};
