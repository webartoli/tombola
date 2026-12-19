import React, { useEffect, useState } from 'react';
import { Bell, Plus, QrCode, RotateCcw, Trash2, Trophy, Undo2, Users } from 'lucide-react';
import { Board } from './components/Board';
import { CardEditor } from './components/CardEditor';
import { ThemeSwitcher } from './components/ThemeSwitcher';
import { TvPairing } from './components/TvPairing';
import { useGameSocket } from './hooks/useGameSocket';
import { useWakeLock } from './hooks/useWakeLock';
import { API_URL, getOrCreateClientId, isDesktopOrTv } from './lib/config';
import { checkEligibleWin, getLockedStatus, PRIZE_ORDER } from './lib/tombolaLogic';
import type { ColorMode, LockMode, PlayerCard, PlayerProfile, PrizeType, ThemeId } from './types';

type Role = 'home' | 'master' | 'player' | 'tv';

const PLAYERS_KEY = 'tombola_players_v1';
const THEME_KEY = 'tombola_theme_v1';
const MODE_KEY = 'tombola_mode_v1';

export default function App() {
  const [role, setRole] = useState<Role>(() => (isDesktopOrTv() ? 'tv' : 'home'));
  const [roomName, setRoomName] = useState<string | null>(() => localStorage.getItem('tombola_last_room'));
  const [masterToken, setMasterToken] = useState<string | null>(() => localStorage.getItem('tombola_master_token'));
  const [clientId] = useState(getOrCreateClientId);

  // Local player theme
  const [playerTheme, setPlayerTheme] = useState<ThemeId>(
    () => (localStorage.getItem(THEME_KEY) as ThemeId) || 'nonna'
  );
  const [playerColorMode, setPlayerColorMode] = useState<ColorMode>(
    () => (localStorage.getItem(MODE_KEY) as ColorMode) || 'light'
  );

  // Forms
  const [joinInput, setJoinInput] = useState('');
  const [createInput, setCreateInput] = useState('');
  const [pinInput, setPinInput] = useState('');
  const [lockModeInput, setLockModeInput] = useState<LockMode>('RIGHE');
  const [homeError, setHomeError] = useState<string | null>(null);
  const [manualNumber, setManualNumber] = useState('');
  const [rectifyOld, setRectifyOld] = useState('');
  const [rectifyNew, setRectifyNew] = useState('');

  // Multi-profile player cards
  const [players, setPlayers] = useState<PlayerProfile[]>(() => {
    try {
      return JSON.parse(localStorage.getItem(PLAYERS_KEY) || '[]');
    } catch {
      return [];
    }
  });
  const [newPlayerName, setNewPlayerName] = useState('');
  const [addingCardFor, setAddingCardFor] = useState<string | null>(null);
  const [selectedClaims, setSelectedClaims] = useState<string[]>([]);
  const [tvMessage, setTvMessage] = useState<string | null>(null);

  const { state, connected, send } = useGameSocket(roomName);
  const wakeLockActive = useWakeLock(Boolean(roomName || role === 'tv'));

  // Persist profiles and theme
  useEffect(() => {
    localStorage.setItem(PLAYERS_KEY, JSON.stringify(players));
  }, [players]);

  useEffect(() => {
    localStorage.setItem(THEME_KEY, playerTheme);
    localStorage.setItem(MODE_KEY, playerColorMode);
  }, [playerTheme, playerColorMode]);

  // Apply active theme: TV uses Master's boardTheme; Player/Master use their own
  const activeTheme = role === 'tv' && state ? state.boardTheme : playerTheme;
  const activeColorMode = role === 'tv' && state ? state.boardColorMode : playerColorMode;

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', activeTheme);
    document.documentElement.setAttribute('data-mode', activeColorMode);
  }, [activeTheme, activeColorMode]);

  // Handle ?pairTv=... URL scanned from mobile
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const pairSession = params.get('pairTv');
    if (pairSession && roomName) {
      fetch(`${API_URL}/api/tv/${pairSession}/pair`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ roomName }),
      })
        .then(() => {
          setTvMessage('TV associata con successo alla partita!');
          window.history.replaceState({}, '', '/');
          setTimeout(() => setTvMessage(null), 4000);
        })
        .catch(() => {});
    }
  }, [roomName]);

  const handleCreateRoom = async () => {
    setHomeError(null);
    const name = createInput.trim();
    if (name.length < 2) {
      setHomeError('Inserisci un nome di almeno 2 caratteri.');
      return;
    }
    try {
      const res = await fetch(`${API_URL}/api/rooms/create`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name,
          pin: pinInput.trim(),
          lockMode: lockModeInput,
          boardTheme: playerTheme,
          boardColorMode: playerColorMode,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setHomeError(data.error || 'Impossibile creare la partita.');
        return;
      }
      localStorage.setItem('tombola_last_room', name);
      localStorage.setItem('tombola_master_token', data.masterToken);
      setRoomName(name);
      setMasterToken(data.masterToken);
      setRole('master');
    } catch {
      setHomeError('Errore di rete verso il server.');
    }
  };

  const handleJoinRoom = async () => {
    setHomeError(null);
    const name = joinInput.trim();
    if (!name) return;
    try {
      const res = await fetch(`${API_URL}/api/rooms/${encodeURIComponent(name)}/exists`);
      const data = await res.json();
      if (!data.exists) {
        setHomeError('Nessuna partita attiva con questo nome.');
        return;
      }
      localStorage.setItem('tombola_last_room', data.roomName || name);
      setRoomName(data.roomName || name);
      setRole('player');
    } catch {
      setHomeError('Errore di connessione.');
    }
  };

  const handleRecoverMaster = async () => {
    if (!roomName || !pinInput.trim()) return;
    const res = await fetch(`${API_URL}/api/rooms/${encodeURIComponent(roomName)}/recover-master`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ pin: pinInput.trim() }),
    });
    const data = await res.json();
    if (res.ok && data.masterToken) {
      localStorage.setItem('tombola_master_token', data.masterToken);
      setMasterToken(data.masterToken);
      setRole('master');
    }
  };

  const addPlayer = () => {
    const name = newPlayerName.trim();
    if (!name) return;
    setPlayers((prev) => [...prev, { id: crypto.randomUUID(), name, cards: [] }]);
    setNewPlayerName('');
  };

  const addCardToPlayer = (playerId: string, card: PlayerCard) => {
    setPlayers((prev) =>
      prev.map((p) => (p.id === playerId ? { ...p, cards: [...p.cards, card] } : p))
    );
    setAddingCardFor(null);
  };

  const removeCard = (playerId: string, cardId: string) => {
    setPlayers((prev) =>
      prev.map((p) => (p.id === playerId ? { ...p, cards: p.cards.filter((c) => c.id !== cardId) } : p))
    );
  };

  const lastThree = state ? state.drawnNumbers.slice(-3).reverse() : [];
  const lastWinner = state && state.winners.length > 0 ? state.winners[state.winners.length - 1] : null;

  // --- VIEW: TV / DESKTOP ---
  if (role === 'tv') {
    if (!roomName || !state) {
      return (
        <TvPairing
          onPaired={(name) => {
            setRoomName(name);
            localStorage.setItem('tombola_last_room', name);
          }}
        />
      );
    }
    return (
      <div className="min-h-screen p-6 lg:p-10 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="t-display text-4xl font-bold">{state.roomName}</h1>
            <p className="text-lg opacity-80">
              In palio: <strong style={{ color: 'var(--accent)' }}>{state.currentPrize}</strong> • Blocco:{' '}
              {state.currentPrize === 'TOMBOLA' ? 'Tutte le schede in gioco' : state.lockMode}
            </p>
          </div>
          <div className="t-card flex items-center gap-4 px-6 py-4">
            <span className="text-sm font-bold uppercase tracking-wider opacity-75">Ultimi 3 usciti</span>
            <div className="flex gap-3">
              {lastThree.length === 0 && <span className="opacity-50">—</span>}
              {lastThree.map((n, i) => (
                <div
                  key={`${n}-${i}`}
                  className="t-display flex h-16 w-16 items-center justify-center rounded-full text-3xl font-bold"
                  style={{
                    backgroundColor: i === 0 ? 'var(--accent)' : 'var(--surface-alt)',
                    color: i === 0 ? 'var(--accent-text)' : 'var(--text)',
                    border: '2px solid var(--border)',
                  }}
                >
                  {n}
                </div>
              ))}
            </div>
          </div>
        </div>

        {lastWinner && (
          <div
            className="t-card flex items-center justify-center gap-3 px-6 py-3 text-xl font-bold"
            style={{ backgroundColor: 'var(--highlight)', color: 'var(--highlight-text)' }}
          >
            <Trophy size={24} />
            {lastWinner.prize}: {lastWinner.winners.map((w) => `${w.playerName} (${w.cardLabel})`).join(' • ')}
          </div>
        )}

        <div className="t-card p-6">
          <Board drawnNumbers={state.drawnNumbers} />
        </div>

        <div className="flex items-center justify-between text-xs opacity-60">
          <span>{connected ? 'Connesso in tempo reale' : 'Riconnessione...'} {wakeLockActive && '• Schermo attivo'}</span>
          <button
            onClick={() => {
              localStorage.removeItem('tombola_last_room');
              setRoomName(null);
            }}
            className="underline"
          >
            Cambia partita
          </button>
        </div>
      </div>
    );
  }

  // --- VIEW: HOME (MOBILE / TABLET) ---
  if (role === 'home') {
    return (
      <div className="mx-auto flex min-h-screen max-w-md flex-col justify-center gap-6 p-5">
        <div className="flex items-center justify-between">
          <h1 className="t-display text-3xl font-bold">Tombola Online</h1>
          <ThemeSwitcher
            theme={playerTheme}
            colorMode={playerColorMode}
            onChangeTheme={setPlayerTheme}
            onChangeColorMode={setPlayerColorMode}
          />
        </div>

        <div className="t-card space-y-3 p-5">
          <h2 className="t-display text-xl font-bold">Unisciti a una partita</h2>
          <input
            type="text"
            value={joinInput}
            onChange={(e) => setJoinInput(e.target.value)}
            placeholder="Nome partita (es. Natale2026)"
            className="w-full rounded border px-3 py-2 text-sm"
            style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface-alt)', color: 'var(--text)' }}
          />
          <button onClick={handleJoinRoom} className="t-btn-primary w-full py-2.5 text-sm">
            Entra come Giocatore
          </button>
        </div>

        <div className="t-card space-y-3 p-5">
          <h2 className="t-display text-xl font-bold">Crea nuova partita (Master)</h2>
          <input
            type="text"
            value={createInput}
            onChange={(e) => setCreateInput(e.target.value)}
            placeholder="Nome univoco della partita"
            className="w-full rounded border px-3 py-2 text-sm"
            style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface-alt)', color: 'var(--text)' }}
          />
          <input
            type="text"
            value={pinInput}
            onChange={(e) => setPinInput(e.target.value)}
            placeholder="PIN Master (opzionale, per ripristino)"
            className="w-full rounded border px-3 py-2 text-sm"
            style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface-alt)', color: 'var(--text)' }}
          />
          <div className="flex items-center gap-2 text-xs">
            <span className="font-semibold">Dopo una vincita blocca:</span>
            <button
              type="button"
              onClick={() => setLockModeInput('RIGHE')}
              className="rounded border px-2.5 py-1 font-bold"
              style={{
                backgroundColor: lockModeInput === 'RIGHE' ? 'var(--accent)' : 'transparent',
                color: lockModeInput === 'RIGHE' ? 'var(--accent-text)' : 'var(--text)',
                borderColor: 'var(--border)',
              }}
            >
              Solo Riga
            </button>
            <button
              type="button"
              onClick={() => setLockModeInput('SCHEDA')}
              className="rounded border px-2.5 py-1 font-bold"
              style={{
                backgroundColor: lockModeInput === 'SCHEDA' ? 'var(--accent)' : 'transparent',
                color: lockModeInput === 'SCHEDA' ? 'var(--accent-text)' : 'var(--text)',
                borderColor: 'var(--border)',
              }}
            >
              Intera Scheda
            </button>
          </div>
          <button onClick={handleCreateRoom} className="t-btn-primary w-full py-2.5 text-sm">
            Crea e diventa Master
          </button>
        </div>

        {homeError && (
          <p className="text-center text-sm font-semibold" style={{ color: 'var(--accent)' }}>
            {homeError}
          </p>
        )}

        <button onClick={() => setRole('tv')} className="t-btn-secondary flex items-center justify-center gap-2 py-2 text-xs">
          <QrCode size={14} /> Mostra QR Code per TV
        </button>
      </div>
    );
  }

  // --- HEADER COMUNE MASTER & PLAYER ---
  return (
    <div className="mx-auto max-w-4xl space-y-4 p-4 pb-16">
      <div className="t-card flex flex-wrap items-center justify-between gap-3 p-3">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="t-display text-xl font-bold">{state?.roomName || roomName}</h1>
            <span
              className="rounded px-2 py-0.5 text-[11px] font-bold"
              style={{ backgroundColor: 'var(--highlight)', color: 'var(--highlight-text)' }}
            >
              {state?.currentPrize || '...'}
            </span>
          </div>
          <p className="text-[11px] opacity-70">
            {connected ? 'Live' : 'Riconnessione...'} {wakeLockActive && '• Always-On'} • Ruolo:{' '}
            {role === 'master' ? 'Master' : 'Giocatore'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <ThemeSwitcher
            theme={playerTheme}
            colorMode={playerColorMode}
            onChangeTheme={(t) => {
              setPlayerTheme(t);
              if (role === 'master' && masterToken) {
                send({ type: 'SET_BOARD_THEME', theme: t, colorMode: playerColorMode, masterToken });
              }
            }}
            onChangeColorMode={(m) => {
              setPlayerColorMode(m);
              if (role === 'master' && masterToken) {
                send({ type: 'SET_BOARD_THEME', theme: playerTheme, colorMode: m, masterToken });
              }
            }}
          />
          <button
            onClick={() => setRole('home')}
            className="t-btn-secondary px-2 py-1 text-xs"
          >
            Menu
          </button>
        </div>
      </div>

      {tvMessage && (
        <div className="t-card p-3 text-center text-sm font-bold" style={{ backgroundColor: 'var(--highlight)', color: 'var(--highlight-text)' }}>
          {tvMessage}
        </div>
      )}

      {/* Ultimi 3 numeri */}
      {state && (
        <div className="t-card flex items-center justify-between p-3">
          <span className="text-xs font-bold uppercase opacity-75">Ultimi 3 usciti</span>
          <div className="flex gap-2">
            {lastThree.length === 0 && <span className="text-sm opacity-50">Nessuno</span>}
            {lastThree.map((n, i) => (
              <span
                key={`${n}-${i}`}
                className="t-display flex h-10 w-10 items-center justify-center rounded-full text-lg font-bold"
                style={{
                  backgroundColor: i === 0 ? 'var(--accent)' : 'var(--surface-alt)',
                  color: i === 0 ? 'var(--accent-text)' : 'var(--text)',
                  border: '1.5px solid var(--border)',
                }}
              >
                {n}
              </span>
            ))}
          </div>
        </div>
      )}

      {/* --- MASTER PANEL --- */}
      {role === 'master' && state && masterToken && (
        <div className="space-y-4">
          {/* Richieste "Urla Ambo!" in arrivo */}
          {state.claims.length > 0 && (
            <div className="t-card space-y-3 p-4" style={{ borderColor: 'var(--highlight)' }}>
              <div className="flex items-center gap-2 font-bold">
                <Bell size={18} style={{ color: 'var(--highlight)' }} />
                Richieste di vincita in attesa ({state.claims.length})
              </div>
              <div className="space-y-2">
                {state.claims.map((c) => {
                  const checked = selectedClaims.includes(c.id);
                  return (
                    <div
                      key={c.id}
                      className="flex items-center justify-between rounded border p-2 text-sm"
                      style={{ borderColor: 'var(--border)' }}
                    >
                      <label className="flex cursor-pointer items-center gap-2">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) =>
                            setSelectedClaims((prev) =>
                              e.target.checked ? [...prev, c.id] : prev.filter((id) => id !== c.id)
                            )
                          }
                        />
                        <span>
                          <strong>{c.playerName}</strong> ({c.cardLabel}) — <strong>{c.prize}</strong>
                        </span>
                      </label>
                      <button
                        onClick={() => send({ type: 'REJECT_CLAIM', claimId: c.id, masterToken })}
                        className="text-xs font-bold opacity-70 hover:opacity-100"
                        style={{ color: 'var(--accent)' }}
                      >
                        Rifiuta
                      </button>
                    </div>
                  );
                })}
              </div>
              <button
                disabled={selectedClaims.length === 0}
                onClick={() => {
                  send({ type: 'APPROVE_CLAIMS', claimIds: selectedClaims, masterToken });
                  setSelectedClaims([]);
                }}
                className="t-btn-primary w-full py-2 text-sm disabled:opacity-40"
              >
                Conferma vincita ai selezionati ({selectedClaims.length})
              </button>
            </div>
          )}

          {/* Premio in palio & Regola blocco */}
          <div className="t-card space-y-3 p-4">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-bold uppercase opacity-75">Premio corrente:</span>
              {PRIZE_ORDER.map((p: PrizeType) => (
                <button
                  key={p}
                  onClick={() => send({ type: 'SET_PRIZE', prize: p, masterToken })}
                  className="rounded border px-2.5 py-1 text-xs font-bold"
                  style={{
                    backgroundColor: state.currentPrize === p ? 'var(--accent)' : 'var(--surface-alt)',
                    color: state.currentPrize === p ? 'var(--accent-text)' : 'var(--text)',
                    borderColor: 'var(--border)',
                  }}
                >
                  {p}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="font-bold opacity-75">Blocco (Ambo→Cinquina):</span>
              {(['RIGHE', 'SCHEDA'] as LockMode[]).map((m) => (
                <button
                  key={m}
                  onClick={() => send({ type: 'SET_LOCK_MODE', lockMode: m, masterToken })}
                  className="rounded border px-2 py-1 font-bold"
                  style={{
                    backgroundColor: state.lockMode === m ? 'var(--highlight)' : 'transparent',
                    color: state.lockMode === m ? 'var(--highlight-text)' : 'var(--text)',
                    borderColor: 'var(--border)',
                  }}
                >
                  {m === 'RIGHE' ? 'Solo Riga' : 'Intera Scheda'}
                </button>
              ))}
            </div>
          </div>

          {/* Estrazione e Rettifica */}
          <div className="t-card space-y-3 p-4">
            <div className="flex flex-wrap gap-2">
              <input
                type="number"
                min={1}
                max={90}
                value={manualNumber}
                onChange={(e) => setManualNumber(e.target.value)}
                placeholder="Numero (1-90)"
                className="w-32 rounded border px-3 py-2 text-sm"
                style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface-alt)', color: 'var(--text)' }}
              />
              <button
                onClick={() => {
                  const n = parseInt(manualNumber, 10);
                  if (n >= 1 && n <= 90) {
                    send({ type: 'DRAW_NUMBER', number: n, masterToken });
                    setManualNumber('');
                  }
                }}
                className="t-btn-primary px-4 py-2 text-sm"
              >
                Segna numero
              </button>
              <button
                onClick={() => send({ type: 'UNDO_LAST', masterToken })}
                className="t-btn-secondary flex items-center gap-1 px-3 py-2 text-sm"
              >
                <Undo2 size={14} /> Annulla ultimo
              </button>
              <button
                onClick={() => {
                  if (confirm('Vuoi azzerare la partita?')) {
                    send({ type: 'RESET_GAME', masterToken });
                  }
                }}
                className="t-btn-secondary flex items-center gap-1 px-3 py-2 text-sm"
              >
                <RotateCcw size={14} /> Nuova manche
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-2 text-xs">
              <span className="font-bold opacity-75">Rettifica numero:</span>
              <input
                type="number"
                min={1}
                max={90}
                value={rectifyOld}
                onChange={(e) => setRectifyOld(e.target.value)}
                placeholder="Vecchio"
                className="w-20 rounded border px-2 py-1"
                style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface-alt)' }}
              />
              <span>→</span>
              <input
                type="number"
                min={1}
                max={90}
                value={rectifyNew}
                onChange={(e) => setRectifyNew(e.target.value)}
                placeholder="Nuovo"
                className="w-20 rounded border px-2 py-1"
                style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface-alt)' }}
              />
              <button
                onClick={() => {
                  send({
                    type: 'RECTIFY_NUMBER',
                    oldNumber: parseInt(rectifyOld, 10),
                    newNumber: rectifyNew ? parseInt(rectifyNew, 10) : 0,
                    masterToken,
                  });
                  setRectifyOld('');
                  setRectifyNew('');
                }}
                className="t-btn-secondary px-3 py-1"
              >
                Applica
              </button>
            </div>
          </div>

          <div className="t-card p-3">
            <Board
              drawnNumbers={state.drawnNumbers}
              interactive
              onToggleNumber={(n) => {
                if (state.drawnNumbers.includes(n)) {
                  send({ type: 'RECTIFY_NUMBER', oldNumber: n, newNumber: 0, masterToken });
                } else {
                  send({ type: 'DRAW_NUMBER', number: n, masterToken });
                }
              }}
            />
          </div>
        </div>
      )}

      {/* --- PLAYER PANEL --- */}
      {role === 'player' && state && (
        <div className="space-y-4">
          <div className="t-card p-3">
            <h2 className="mb-2 text-xs font-bold uppercase opacity-75">Tabellone</h2>
            <Board drawnNumbers={state.drawnNumbers} compact />
          </div>

          {/* Aggiungi profilo giocatore */}
          <div className="t-card flex flex-wrap gap-2 p-3">
            <input
              type="text"
              value={newPlayerName}
              onChange={(e) => setNewPlayerName(e.target.value)}
              placeholder="Aggiungi nome (es. Sofia, Marco)"
              className="flex-1 rounded border px-3 py-2 text-sm"
              style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface-alt)', color: 'var(--text)' }}
            />
            <button onClick={addPlayer} className="t-btn-primary flex items-center gap-1 px-4 py-2 text-sm">
              <Users size={16} /> Aggiungi Nome
            </button>
          </div>

          {/* Schedine per ogni profilo */}
          {players.map((player) => (
            <div key={player.id} className="t-card space-y-3 p-4">
              <div className="flex items-center justify-between">
                <h3 className="t-display text-xl font-bold">{player.name}</h3>
                <button
                  onClick={() => setAddingCardFor(player.id)}
                  className="t-btn-secondary flex items-center gap-1 px-3 py-1.5 text-xs"
                >
                  <Plus size={14} /> Aggiungi Schedina
                </button>
              </div>

              {addingCardFor === player.id && (
                <CardEditor
                  onSave={(card) => addCardToPlayer(player.id, card)}
                  onCancel={() => setAddingCardFor(null)}
                />
              )}

              {player.cards.length === 0 && (
                <p className="text-xs opacity-60">Nessuna schedina caricata per {player.name}.</p>
              )}

              <div className="grid gap-3 md:grid-cols-2">
                {player.cards.map((card) => {
                  const drawnSet = new Set(state.drawnNumbers);
                  const { cardLocked, lockedRows } = getLockedStatus(card.id, state);
                  const win = checkEligibleWin(card, state);

                  return (
                    <div
                      key={card.id}
                      className="rounded border p-3 space-y-2"
                      style={{
                        borderColor: win ? 'var(--highlight)' : 'var(--border)',
                        backgroundColor: 'var(--surface-alt)',
                        opacity: cardLocked ? 0.65 : 1,
                      }}
                    >
                      <div className="flex items-center justify-between text-xs font-bold">
                        <span>
                          {card.label} {cardLocked && '(Bloccata fino a Tombola)'}
                        </span>
                        <button onClick={() => removeCard(player.id, card.id)} className="opacity-60 hover:opacity-100">
                          <Trash2 size={14} />
                        </button>
                      </div>

                      <div className="space-y-1">
                        {card.grid.map((row, r) => {
                          const rowLocked = lockedRows.has(r);
                          return (
                            <div
                              key={r}
                              className="grid grid-cols-9 gap-1 rounded"
                              style={{ opacity: rowLocked ? 0.45 : 1 }}
                            >
                              {row.map((num, c) => {
                                const hit = num !== null && drawnSet.has(num);
                                return (
                                  <div
                                    key={c}
                                    className="t-display flex h-8 items-center justify-center rounded border text-xs font-bold"
                                    style={{
                                      borderColor: 'var(--border)',
                                      backgroundColor: hit ? 'var(--accent)' : num ? 'var(--surface)' : 'transparent',
                                      color: hit ? 'var(--accent-text)' : 'var(--text)',
                                    }}
                                  >
                                    {num ?? ''}
                                  </div>
                                );
                              })}
                            </div>
                          );
                        })}
                      </div>

                      {win && (
                        <button
                          onClick={() =>
                            send({
                              type: 'CLAIM_PRIZE',
                              playerName: player.name,
                              cardId: card.id,
                              cardLabel: card.label,
                              prize: win.prize,
                              rowIndex: win.rowIndex,
                              clientId,
                            })
                          }
                          className="t-btn-primary flex w-full items-center justify-center gap-2 py-2 text-sm"
                          style={{ backgroundColor: 'var(--highlight)', color: 'var(--highlight-text)' }}
                        >
                          <Bell size={16} /> URLA {win.prize}!
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          ))}

          {/* Link di recupero Master */}
          {!masterToken && (
            <div className="t-card flex items-center gap-2 p-3 text-xs">
              <input
                type="text"
                value={pinInput}
                onChange={(e) => setPinInput(e.target.value)}
                placeholder="PIN Master (se sei il Master)"
                className="flex-1 rounded border px-2 py-1"
                style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface-alt)' }}
              />
              <button onClick={handleRecoverMaster} className="t-btn-secondary px-3 py-1">
                Ripristina Master
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
