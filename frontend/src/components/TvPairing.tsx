import React, { useEffect, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { WS_URL } from '../lib/config';

interface Props {
  onPaired: (roomName: string) => void;
}

export const TvPairing: React.FC<Props> = ({ onPaired }) => {
  const [sessionId] = useState(() => Math.random().toString(36).slice(2, 10));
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

  return (
    <div className="flex min-h-screen flex-col items-center justify-center p-8 text-center">
      <div className="t-card max-w-lg space-y-6 p-10">
        <h1 className="t-display text-4xl font-bold">Modalità TV / Tabellone</h1>
        <p className="text-base opacity-80">
          Inquadra questo QR Code dal telefono di un giocatore o del Master per associare lo schermo alla partita.
        </p>
        <div className="mx-auto inline-block rounded-xl bg-white p-5 shadow-inner">
          <QRCodeSVG value={pairUrl} size={220} />
        </div>
        <p className="text-xs opacity-60">Codice sessione: {sessionId.toUpperCase()}</p>
      </div>
    </div>
  );
};
