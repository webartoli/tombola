import { useEffect, useRef, useState } from 'react';
import { WS_URL } from '../lib/config';
import type { GameState } from '../types';

export function useGameSocket(roomName: string | null) {
  const [state, setState] = useState<GameState | null>(null);
  const [connected, setConnected] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const wsRef = useRef<WebSocket | null>(null);

  useEffect(() => {
    if (!roomName) return;

    let closed = false;
    let retryTimer: number | undefined;

    function connect() {
      if (closed || !roomName) return;
      const ws = new WebSocket(`${WS_URL}/ws/room/${encodeURIComponent(roomName)}`);
      wsRef.current = ws;

      ws.onopen = () => {
        setConnected(true);
        setError(null);
      };

      ws.onmessage = (evt) => {
        try {
          const msg = JSON.parse(evt.data);
          if (msg.type === 'STATE_SYNC' && msg.state) {
            setState(msg.state);
          } else if (msg.type === 'ERROR') {
            setError(msg.message || 'Errore di connessione');
          }
        } catch {
          // ignore
        }
      };

      ws.onclose = () => {
        setConnected(false);
        if (!closed) {
          retryTimer = window.setTimeout(connect, 1800);
        }
      };
    }

    connect();

    return () => {
      closed = true;
      if (retryTimer) clearTimeout(retryTimer);
      wsRef.current?.close();
    };
  }, [roomName]);

  const send = (payload: Record<string, unknown>) => {
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify(payload));
    }
  };

  return { state, connected, error, send };
}
