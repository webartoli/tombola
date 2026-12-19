import React from 'react';
import { X } from 'lucide-react';

interface Props {
  open: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
}

export const Drawer: React.FC<Props> = ({ open, onClose, title, children }) => {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div className="absolute inset-0 bg-black/50 backdrop-blur-[1px]" onClick={onClose} />
      <aside
        className="relative z-10 flex h-full w-80 max-w-[85vw] flex-col border-l p-5 shadow-2xl overflow-y-auto"
        style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)', color: 'var(--text)' }}
      >
        <div className="mb-5 flex items-center justify-between border-b pb-3" style={{ borderColor: 'var(--border)' }}>
          <h2 className="t-display text-xl font-bold">{title}</h2>
          <button onClick={onClose} className="t-btn-secondary p-1.5" aria-label="Chiudi menu">
            <X size={18} />
          </button>
        </div>
        <div className="flex-1 space-y-5">{children}</div>
      </aside>
    </div>
  );
};
