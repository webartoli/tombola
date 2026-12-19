import { GameRoom } from './GameRoom';

export { GameRoom };

export interface Env {
  GAME_ROOMS: DurableObjectNamespace;
}

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
};

function normalizeRoomId(name: string): string {
  return name.trim().toLowerCase().replace(/[^a-z0-9-_]/g, '-');
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    if (request.method === 'OPTIONS') {
      return new Response(null, { headers: CORS_HEADERS });
    }

    const url = new URL(request.url);
    const path = url.pathname;

    // Health check
    if (path === '/health') {
      return new Response(JSON.stringify({ ok: true }), {
        headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
      });
    }

    // Create a new room
    if (path === '/api/rooms/create' && request.method === 'POST') {
      try {
        const body = (await request.json()) as {
          name?: string;
          pin?: string;
          lockMode?: 'RIGHE' | 'SCHEDA';
          boardTheme?: 'nonna' | 'circolo' | 'minimal';
          boardColorMode?: 'light' | 'dark';
        };
        const rawName = (body.name || '').trim();
        if (!rawName || rawName.length < 2) {
          return new Response(JSON.stringify({ error: 'Nome partita non valido.' }), {
            status: 400,
            headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
          });
        }
        const roomId = normalizeRoomId(rawName);
        const stub = env.GAME_ROOMS.get(env.GAME_ROOMS.idFromName(roomId));
        const res = await stub.fetch('https://internal/init', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            roomName: rawName,
            pin: (body.pin || '').trim(),
            lockMode: body.lockMode || 'RIGHE',
            boardTheme: body.boardTheme || 'nonna',
            boardColorMode: body.boardColorMode || 'dark',
          }),
        });
        const data = await res.text();
        return new Response(data, {
          status: res.status,
          headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
        });
      } catch (err) {
        return new Response(JSON.stringify({ error: 'Errore nella creazione.' }), {
          status: 500,
          headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
        });
      }
    }

    // Check if room exists
    if (path.startsWith('/api/rooms/') && path.endsWith('/exists')) {
      const parts = path.split('/');
      const rawName = decodeURIComponent(parts[3] || '');
      const roomId = normalizeRoomId(rawName);
      const stub = env.GAME_ROOMS.get(env.GAME_ROOMS.idFromName(roomId));
      const res = await stub.fetch('https://internal/exists');
      const data = await res.text();
      return new Response(data, {
        status: res.status,
        headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
      });
    }

    // Recover master token with PIN
    if (path.startsWith('/api/rooms/') && path.endsWith('/recover-master') && request.method === 'POST') {
      const parts = path.split('/');
      const rawName = decodeURIComponent(parts[3] || '');
      const roomId = normalizeRoomId(rawName);
      const body = await request.text();
      const stub = env.GAME_ROOMS.get(env.GAME_ROOMS.idFromName(roomId));
      const res = await stub.fetch('https://internal/recover-master', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body,
      });
      const data = await res.text();
      return new Response(data, {
        status: res.status,
        headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
      });
    }

    // WebSocket for GameRoom: /ws/room/:roomName
    if (path.startsWith('/ws/room/')) {
      const rawName = decodeURIComponent(path.replace('/ws/room/', ''));
      const roomId = normalizeRoomId(rawName);
      const stub = env.GAME_ROOMS.get(env.GAME_ROOMS.idFromName(roomId));
      return stub.fetch(request);
    }

    // WebSocket for TV QR Pairing: /ws/tv/:sessionId
    if (path.startsWith('/ws/tv/')) {
      const sessionId = decodeURIComponent(path.replace('/ws/tv/', ''));
      const stub = env.GAME_ROOMS.get(env.GAME_ROOMS.idFromName(`__tv__${sessionId}`));
      return stub.fetch(request);
    }

    // Pair TV via HTTP POST: /api/tv/:sessionId/pair
    if (path.startsWith('/api/tv/') && path.endsWith('/pair') && request.method === 'POST') {
      const parts = path.split('/');
      const sessionId = decodeURIComponent(parts[3] || '');
      const body = await request.text();
      const stub = env.GAME_ROOMS.get(env.GAME_ROOMS.idFromName(`__tv__${sessionId}`));
      const res = await stub.fetch('https://internal/tv-pair', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body,
      });
      const data = await res.text();
      return new Response(data, {
        status: res.status,
        headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
      });
    }

    return new Response('Tombola Worker attivo', { status: 200, headers: CORS_HEADERS });
  },
};
