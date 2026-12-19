import React from 'react';
import { Moon, Sun } from 'lucide-react';
import type { ColorMode, ThemeId } from '../types';

interface Props {
  theme: ThemeId;
  colorMode: ColorMode;
  onChangeTheme: (t: ThemeId) => void;
  onChangeColorMode: (m: ColorMode) => void;
  label?: string;
}

const THEMES: { id: ThemeId; label: string }[] = [
  { id: 'nonna', label: 'Nonna' },
  { id: 'circolo', label: 'Circolo' },
  { id: 'minimal', label: 'Minimal' },
];

export const ThemeSwitcher: React.FC<Props> = ({
  theme,
  colorMode,
  onChangeTheme,
  onChangeColorMode,
  label,
}) => {
  return (
    <div className="flex flex-wrap items-center gap-2">
      {label && <span className="text-xs font-semibold opacity-75">{label}</span>}
      <div className="flex items-center gap-1 rounded-md border p-0.5" style={{ borderColor: 'var(--border)' }}>
        {THEMES.map((t) => (
          <button
            key={t.id}
            onClick={() => onChangeTheme(t.id)}
            className="px-2 py-1 text-xs font-semibold transition-colors"
            style={{
              backgroundColor: theme === t.id ? 'var(--accent)' : 'transparent',
              color: theme === t.id ? 'var(--accent-text)' : 'var(--text)',
              borderRadius: 'var(--radius)',
            }}
          >
            {t.label}
          </button>
        ))}
      </div>
      <button
        onClick={() => onChangeColorMode(colorMode === 'light' ? 'dark' : 'light')}
        className="t-btn-secondary flex items-center gap-1 px-2 py-1 text-xs"
        title="Cambia tema chiaro/scuro"
      >
        {colorMode === 'light' ? <Moon size={14} /> : <Sun size={14} />}
      </button>
    </div>
  );
};
