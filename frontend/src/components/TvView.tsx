import React, { useEffect, useRef, useState } from 'react';
import { QrCode, Trophy } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { Board } from './Board';
import type { GameState, WinnerRecord } from '../types';
import { playCelebrationSound, playDrawSound } from '../lib/audio';

interface Props {
  state: GameState;
  roomName: string;
  connected: boolean;
  wakeLockActive: boolean;
  onDisconnect: () => void;
}

export const TvView: React.FC<Props> = ({ state, roomName, connected, wakeLockActive, onDisconnect }) => {
  const [celebration, setCelebration] = useState<WinnerRecord | null>(null);
  const lastWinnerRef = useRef(state.winners.length);
  const lastDrawnRef = useRef(state.drawnNumbers.length);
  const lastThree = state.drawnNumbers.slice(-3).reverse();
  const latest = state.drawnNumbers[state.drawnNumbers.length - 1];

  useEffect(() => {
    if (state.winners.length > lastWinnerRef.current) {
      setCelebration(state.winners[state.winners.length - 1]);
      playCelebrationSound();
      const timer = window.setTimeout(() => setCelebration(null), 4500);
      lastWinnerRef.current = state.winners.length;
      return () => window.clearTimeout(timer);
    }
    lastWinnerRef.current = state.winners.length;
  }, [state.winners]);

  useEffect(() => {
    if (state.drawnNumbers.length > lastDrawnRef.current) {
      playDrawSound();
    }
    lastDrawnRef.current = state.drawnNumbers.length;
  }, [state.drawnNumbers.length]);

  const joinUrl = `${window.location.origin}/?join=${encodeURIComponent(roomName)}`;

  return (
    <div className="t-tv-shell">
      {celebration && (
        <div className="t-tv-celebration" role="status" aria-live="polite">
          <div className="t-tv-celebration-card">
            <Trophy size={42} />
            <strong className="t-tv-celebration-prize">{celebration.prize}!</strong>
            {celebration.winners.length > 0 && (
              <span>
                Vince {celebration.winners.map((winner) => winner.playerName).join(' · ')}
              </span>
            )}
            {celebration.numbers && celebration.numbers.length > 0 && (
              <span className="t-tv-celebration-numbers">
                {celebration.numbers.join(', ')}
              </span>
            )}
          </div>
        </div>
      )}

      <div className="t-card flex-1 p-3 h-full overflow-hidden">
        <Board drawnNumbers={state.drawnNumbers} fullHeight />
      </div>

      <aside className="t-card t-tv-sidebar flex flex-col justify-between p-4">
        <div className="space-y-3 min-h-0">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-widest opacity-60">Partita</p>
            <h1 className="t-display truncate text-2xl font-bold">{state.roomName}</h1>
          </div>

          <div className="t-tv-prize">
            <p className="text-[11px] font-bold uppercase tracking-wider opacity-85">In palio</p>
            <p className="t-display text-3xl font-bold">{state.currentPrize}</p>
          </div>

          <div className="t-tv-latest-box">
            <span className="text-[10px] font-bold uppercase tracking-widest opacity-65">Ultimo numero</span>
            <strong className="t-display t-tv-latest-number">{latest ?? '—'}</strong>
          </div>

          <div className="space-y-1.5">
            <p className="text-[11px] font-bold uppercase tracking-widest opacity-60">Ultimi 3 usciti</p>
            <div className="flex justify-center">
              {lastThree.length === 0 && <span className="opacity-40 text-sm">—</span>}
              {lastThree.map((number, index) => (
                <div
                  key={`${number}-${index}`}
                  className={`t-display t-tv-ball ${index === 0 ? 't-tv-ball-latest' : ''} flex h-12 w-12 items-center justify-center rounded-full text-xl font-bold shadow`}
                >
                  {number}
                </div>
              ))}
            </div>
          </div>

          {state.winners.length > 0 && (
            <div className="space-y-1.5">
              <p className="text-[11px] font-bold uppercase tracking-widest opacity-60">Albo vincite</p>
              {state.winners.map((record, index) => (
                <div key={`${record.prize}-${index}`} className="t-tv-winner text-xs space-y-0.5">
                  <div className="t-tv-winner-title flex items-center justify-between font-bold">
                    <span className="flex items-center gap-1"><Trophy size={12} /> {record.prize}</span>
                    {record.drawnCount !== undefined && (
                      <span className="text-[10px] opacity-75">al {record.drawnCount}° num.</span>
                    )}
                  </div>
                  {record.winners.length > 0 && (
                    <p className="font-semibold">
                      {record.winners.map((winner) =>
                        winner.cardLabel && winner.cardLabel !== 'Verifica'
                          ? `${winner.playerName} (${winner.cardLabel})`
                          : winner.playerName
                      ).join(', ')}
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="t-tv-divider space-y-2 pt-3">
          {state.tvShowJoinQr && (
            <div className="t-tv-join-qr" aria-label="QR code accesso rapido giocatori">
              <div className="rounded-lg bg-white p-1.5">
                <QRCodeSVG value={joinUrl} size={86} />
              </div>
              <span><QrCode size={12} /> Inquadra per giocare</span>
            </div>
          )}
          <div className="flex items-center justify-between text-[11px] opacity-65">
            <span>{connected ? '● Live' : '○ Riconnessione'}</span>
            <span>{wakeLockActive ? 'Always-On' : ''}</span>
          </div>
          <button onClick={onDisconnect} className="t-btn-secondary w-full py-2 text-xs">
            Cambia partita
          </button>
        </div>
      </aside>
    </div>
  );
};
