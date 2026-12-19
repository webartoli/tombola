import React, { useEffect, useState } from 'react';
import { ArrowLeft, Link2 } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { API_URL, WS_URL } from '../lib/config';

interface Props {
  onPaired: (roomName: string) => void;
  onBack: () => void;
}

export const TvPairing: React.FC<Props> = ({ onPaired, onBack }) => {
  const [sessionId] = useState(() => Math.random().toString(36).slice(2, 10));
  const [manualName, setManualName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const pairUrl = `${window.location.origin}/?pairTv=${sessionId}`;

  useEffect(() => {
    const ws = new WebSocket(`${WS_URL}/ws/tv/${sessionId}`);
    ws.onmessage = (evt) => {
      try {
        const msg = JSON.parse(evt.data);
        if (msg.type === 'TV_PAIRED' && msg.roomName) {
          onPaired(msg.roomName);
        }
      } catch {
        // ignore
      }
    };
    return () => ws.close();
  }, [sessionId, onPaired]);

  const handleManualConnect = async () => {
    setError(null);
    const name = manualName.trim();
    if (!name) return;
    try {
      const res = await fetch(`${API_URL}/api/rooms/${encodeURIComponent(name)}/exists`);
      const data = await res.json();
      if (!data.exists) {
        setError('Nessuna partita trovata con questo nome.');
        return;
      }
      onPaired(data.roomName || name);
    } catch {
      setError('Errore di connessione.');
    }
  };

  return (
    <div className="relative flex h-screen w-screen flex-col items-center justify-center overflow-hidden p-6 text-center">
      <button
        onClick={onBack}
        className="t-btn-secondary absolute left-6 top-6 flex items-center gap-1.5 px-3 py-2 text-xs"
      >
        <ArrowLeft size={14} /> Indietro
      </button>

      <div className="t-card flex w-full max-w-2xl flex-col items-center gap-6 p-8 sm:flex-row sm:text-left">
        <div className="shrink-0 rounded-xl bg-white p-4 shadow-inner">
          <QRCodeSVG value={pairUrl} size={200} />
        </div>

        <div className="flex-1 space-y-4">
          <div>
            <h1 className="t-display text-3xl font-bold">Collega la TV</h1>
            <p className="mt-1 text-sm opacity-75">
              Inquadra il QR Code col telefono oppure scrivi qui sotto il nome della partita.
            </p>
          </div>

          <div className="flex gap-2">
            <input
              type="text"
              value={manualName}
              onChange={(e) => setManualName(e.target.value)}
              placeholder="Nome partita (es. Natale2026)"
              className="flex-1 rounded border px-3 py-2 text-sm"
              style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface-alt)', color: 'var(--text)' }}
              onKeyDown={(e) => e.key === 'Enter' && handleManualConnect()}
            />
            <button onClick={handleManualConnect} className="t-btn-primary px-4 py-2 text-sm">
              Collega
            </button>
          </div>
          {error && <p className="text-xs font-bold" style={{ color: 'var(--accent)' }}>{error}</p>}
        </div>
      </div>

      {/* Overlay URL diretto in basso */}
      <div
        className="mt-6 flex items-center gap-2 rounded-full border px-4 py-1.5 text-xs opacity-70"
        style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface)' }}
      >
        <Link2 size={14} />
        <span className="font-mono">{pairUrl}</span>
      </div>
    </div>
  );
};
