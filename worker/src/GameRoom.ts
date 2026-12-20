import type { ClaimRequest, ColorMode, GameState, LockMode, PrizeType, ThemeId } from './types';

export class GameRoom {
  private state: DurableObjectState;
  private sessions: Set<WebSocket> = new Set();

  constructor(state: DurableObjectState) {
    this.state = state;
  }

  private async getGameState(): Promise<GameState | null> {
    return (await this.state.storage.get<GameState>('gameState')) || null;
  }

  private async saveGameState(game: GameState): Promise<void> {
    game.updatedAt = Date.now();
    await this.state.storage.put('gameState', game);
  }

  private broadcast(payload: unknown) {
    const msg = JSON.stringify(payload);
    for (const ws of this.sessions) {
      try {
        ws.send(msg);
      } catch {
        this.sessions.delete(ws);
      }
    }
  }

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname === '/tv-pair' && request.method === 'POST') {
      const body = (await request.json()) as { roomName?: string };
      const roomName = (body.roomName || '').trim();
      if (!roomName) {
        return new Response(JSON.stringify({ error: 'Nome partita mancante' }), { status: 400 });
      }
      await this.state.storage.put('pairedRoom', roomName);
      this.broadcast({ type: 'TV_PAIRED', roomName });
      return new Response(JSON.stringify({ ok: true, roomName }), { status: 200 });
    }

    if (url.pathname.startsWith('/ws/tv/')) {
      if (request.headers.get('Upgrade') !== 'websocket') {
        return new Response('Expected WebSocket', { status: 426 });
      }
      const pair = new WebSocketPair();
      const [client, server] = Object.values(pair);
      server.accept();
      this.sessions.add(server);

      const pairedRoom = await this.state.storage.get<string>('pairedRoom');
      if (pairedRoom) {
        server.send(JSON.stringify({ type: 'TV_PAIRED', roomName: pairedRoom }));
      }

      server.addEventListener('close', () => this.sessions.delete(server));
      server.addEventListener('error', () => this.sessions.delete(server));
      return new Response(null, { status: 101, webSocket: client });
    }

    if (url.pathname === '/init' && request.method === 'POST') {
      const existing = await this.getGameState();
      if (existing && existing.exists) {
        return new Response(JSON.stringify({ error: 'Esiste già una partita attiva con questo nome.' }), {
          status: 409,
        });
      }
      const body = (await request.json()) as {
        roomName: string;
        pin?: string;
        lockMode?: LockMode;
        boardTheme?: ThemeId;
        boardColorMode?: ColorMode;
      };
      const masterToken = crypto.randomUUID();
      const game: GameState = {
        roomName: body.roomName,
        exists: true,
        drawnNumbers: [],
        currentPrize: 'AMBO',
        lockMode: body.lockMode || 'RIGHE',
        boardTheme: body.boardTheme || 'nonna',
        boardColorMode: body.boardColorMode || 'dark',
        tvShowJoinQr: false,
        claims: [],
        winners: [],
        awardedPrizes: [],
        createdAt: Date.now(),
        updatedAt: Date.now(),
      };
      await this.state.storage.put('masterToken', masterToken);
      if (body.pin) {
        await this.state.storage.put('masterPin', body.pin);
      }
      await this.saveGameState(game);
      return new Response(JSON.stringify({ ok: true, masterToken, state: game }), { status: 201 });
    }

    if (url.pathname === '/exists') {
      const existing = await this.getGameState();
      return new Response(JSON.stringify({ exists: Boolean(existing?.exists), roomName: existing?.roomName || null }), {
        status: 200,
      });
    }

    if (url.pathname === '/recover-master' && request.method === 'POST') {
      const body = (await request.json()) as { pin?: string };
      const savedPin = await this.state.storage.get<string>('masterPin');
      const masterToken = await this.state.storage.get<string>('masterToken');
      if (!savedPin || !masterToken) {
        return new Response(JSON.stringify({ error: 'Nessun PIN impostato per questa partita.' }), { status: 400 });
      }
      if ((body.pin || '').trim() !== savedPin) {
        return new Response(JSON.stringify({ error: 'PIN errato.' }), { status: 403 });
      }
      return new Response(JSON.stringify({ ok: true, masterToken }), { status: 200 });
    }

    if (request.headers.get('Upgrade') === 'websocket') {
      const pair = new WebSocketPair();
      const [client, server] = Object.values(pair);
      server.accept();
      this.sessions.add(server);

      const game = await this.getGameState();
      if (game) {
        server.send(JSON.stringify({ type: 'STATE_SYNC', state: game }));
      } else {
        server.send(JSON.stringify({ type: 'ERROR', message: 'Partita non trovata.' }));
      }

      server.addEventListener('message', async (evt) => {
        try {
          const msg = JSON.parse(String(evt.data));
          await this.handleMessage(server, msg);
        } catch {
          server.send(JSON.stringify({ type: 'ERROR', message: 'Messaggio non valido.' }));
        }
      });

      server.addEventListener('close', () => this.sessions.delete(server));
      server.addEventListener('error', () => this.sessions.delete(server));

      return new Response(null, { status: 101, webSocket: client });
    }

    return new Response('Not Found', { status: 404 });
  }

  private async isMaster(token?: string): Promise<boolean> {
    if (!token) return false;
    const saved = await this.state.storage.get<string>('masterToken');
    return Boolean(saved && token === saved);
  }

  private async handleMessage(ws: WebSocket, msg: any) {
    const game = await this.getGameState();
    if (!game) {
      ws.send(JSON.stringify({ type: 'ERROR', message: 'Partita inesistente.' }));
      return;
    }

    if (msg.type === 'CLAIM_PRIZE') {
      const claim: ClaimRequest = {
        id: crypto.randomUUID(),
        playerName: String(msg.playerName || 'Giocatore').slice(0, 40),
        cardId: String(msg.cardId || ''),
        cardLabel: String(msg.cardLabel || 'Schedina'),
        prize: msg.prize as PrizeType,
        rowIndex: typeof msg.rowIndex === 'number' ? msg.rowIndex : null,
        numbers: Array.isArray(msg.numbers)
          ? msg.numbers.map((n: any) => Number(n)).filter((n: number) => n >= 1 && n <= 90).slice(0, 15)
          : undefined,
        clientId: String(msg.clientId || ''),
        createdAt: Date.now(),
      };
      const dup = game.claims.some(
        (c) => c.cardId === claim.cardId && c.prize === claim.prize && c.rowIndex === claim.rowIndex
      );
      if (!dup) {
        game.claims.push(claim);
        await this.saveGameState(game);
        this.broadcast({ type: 'STATE_SYNC', state: game });
        this.broadcast({ type: 'NEW_CLAIM', claim });
      }
      return;
    }

    if (!(await this.isMaster(msg.masterToken))) {
      ws.send(JSON.stringify({ type: 'ERROR', message: 'Azione riservata al Master.' }));
      return;
    }

    switch (msg.type) {
      case 'DRAW_NUMBER': {
        const n = Number(msg.number);
        if (n >= 1 && n <= 90 && !game.drawnNumbers.includes(n)) {
          game.drawnNumbers.push(n);
          await this.saveGameState(game);
          this.broadcast({ type: 'STATE_SYNC', state: game });
          this.broadcast({ type: 'NUMBER_DRAWN', number: n });
        }
        break;
      }

      case 'UNDO_LAST': {
        if (game.drawnNumbers.length > 0) {
          game.drawnNumbers.pop();
          await this.saveGameState(game);
          this.broadcast({ type: 'STATE_SYNC', state: game });
        }
        break;
      }

      case 'RECTIFY_NUMBER': {
        const oldNum = Number(msg.oldNumber);
        const newNum = Number(msg.newNumber);
        if (oldNum >= 1 && oldNum <= 90) {
          const idx = game.drawnNumbers.indexOf(oldNum);
          if (idx !== -1) {
            if (!newNum || newNum < 1 || newNum > 90) {
              game.drawnNumbers.splice(idx, 1);
            } else if (!game.drawnNumbers.includes(newNum)) {
              game.drawnNumbers[idx] = newNum;
            }
            await this.saveGameState(game);
            this.broadcast({ type: 'STATE_SYNC', state: game });
          }
        }
        break;
      }

      case 'SET_PRIZE': {
        const prize = msg.prize as PrizeType;
        if (['AMBO', 'TERNO', 'QUATERNA', 'CINQUINA', 'TOMBOLA'].includes(prize)) {
          game.currentPrize = prize;
          await this.saveGameState(game);
          this.broadcast({ type: 'STATE_SYNC', state: game });
        }
        break;
      }

      case 'SET_LOCK_MODE': {
        if (msg.lockMode === 'RIGHE' || msg.lockMode === 'SCHEDA') {
          game.lockMode = msg.lockMode;
          await this.saveGameState(game);
          this.broadcast({ type: 'STATE_SYNC', state: game });
        }
        break;
      }

      case 'SET_BOARD_THEME': {
        if (['nonna', 'circolo', 'minimal'].includes(msg.theme)) {
          game.boardTheme = msg.theme as ThemeId;
        }
        if (msg.colorMode === 'light' || msg.colorMode === 'dark') {
          game.boardColorMode = msg.colorMode as ColorMode;
        }
        await this.saveGameState(game);
        this.broadcast({ type: 'STATE_SYNC', state: game });
        break;
      }

      case 'SET_TV_JOIN_QR': {
        game.tvShowJoinQr = Boolean(msg.show);
        await this.saveGameState(game);
        this.broadcast({ type: 'STATE_SYNC', state: game });
        break;
      }

      case 'APPROVE_CLAIMS': {
        const claimIds = (msg.claimIds || []) as string[];
        const selected = game.claims.filter((c) => claimIds.includes(c.id));
        if (selected.length === 0) return;
        const prize = selected[0].prize;
        const record = {
          prize,
          winners: selected.map((c) => ({
            playerName: c.playerName,
            cardId: c.cardId,
            cardLabel: c.cardLabel,
            rowIndex: c.rowIndex,
          })),
          numbers: selected.flatMap((c) => c.numbers || []).filter((n, i, all) => all.indexOf(n) === i),
          drawnCount: game.drawnNumbers.length,
          confirmedAt: Date.now(),
        };
        game.winners.push(record);
        if (!game.awardedPrizes.includes(prize)) {
          game.awardedPrizes.push(prize);
        }
        game.claims = game.claims.filter((c) => c.prize !== prize);

        const order: PrizeType[] = ['AMBO', 'TERNO', 'QUATERNA', 'CINQUINA', 'TOMBOLA'];
        const curIdx = order.indexOf(prize);
        if (curIdx >= 0 && curIdx < order.length - 1) {
          game.currentPrize = order[curIdx + 1];
        }

        await this.saveGameState(game);
        this.broadcast({ type: 'STATE_SYNC', state: game });
        this.broadcast({ type: 'WINNER_ANNOUNCED', winner: record });
        break;
      }

      case 'REJECT_CLAIM': {
        const claimId = String(msg.claimId || '');
        game.claims = game.claims.filter((c) => c.id !== claimId);
        await this.saveGameState(game);
        this.broadcast({ type: 'STATE_SYNC', state: game });
        break;
      }

      case 'RECORD_VERIFIED_WIN': {
        const prize = msg.prize as PrizeType;
        const numbers = Array.isArray(msg.numbers)
          ? msg.numbers.map((n: any) => Number(n)).filter((n: number) => n >= 1 && n <= 90)
          : [];
        const playerName = String(msg.playerName || '').trim();
        const record = {
          prize,
          winners: playerName
            ? [{ playerName: playerName.slice(0, 40), cardId: 'manual', cardLabel: 'Verifica', rowIndex: null }]
            : [],
          numbers,
          drawnCount: game.drawnNumbers.length,
          confirmedAt: Date.now(),
        };
        game.winners.push(record);
        if (!game.awardedPrizes.includes(prize)) {
          game.awardedPrizes.push(prize);
        }
        const order: PrizeType[] = ['AMBO', 'TERNO', 'QUATERNA', 'CINQUINA', 'TOMBOLA'];
        const curIdx = order.indexOf(prize);
        if (curIdx >= 0 && curIdx < order.length - 1) {
          game.currentPrize = order[curIdx + 1];
        }
        await this.saveGameState(game);
        this.broadcast({ type: 'STATE_SYNC', state: game });
        this.broadcast({ type: 'WINNER_ANNOUNCED', winner: record });
        break;
      }

      case 'RESET_GAME': {
        game.drawnNumbers = [];
        game.currentPrize = 'AMBO';
        game.claims = [];
        game.winners = [];
        game.awardedPrizes = [];
        game.tvShowJoinQr = false;
        await this.saveGameState(game);
        this.broadcast({ type: 'STATE_SYNC', state: game });
        break;
      }
    }
  }
}
