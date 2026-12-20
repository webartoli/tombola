import React, { useEffect, useRef, useState } from 'react';
import {
  Bell,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CheckCircle2,
  ChevronUp,
  Grid3X3,
  Lock,
  Unlock,
  Hash,
  Home,
  KeyRound,
  Menu,
  Pencil,
  Plus,
  QrCode,
  RotateCcw,
  Trash2,
  Trophy,
  Tv,
  Undo2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { Board } from './components/Board';
import { CardEditor } from './components/CardEditor';
import { Drawer } from './components/Drawer';
import { NumberKeypad } from './components/NumberKeypad';
import { ThemeSwitcher } from './components/ThemeSwitcher';
import { TvPairing } from './components/TvPairing';
import { TvView } from './components/TvView';
import { useGameSocket } from './hooks/useGameSocket';
import { useWakeLock } from './hooks/useWakeLock';
import { API_URL, generateId, getOrCreateClientId } from './lib/config';
import { getHapticsEnabled, setHapticsEnabled, vibrate } from './lib/haptics';
import { getSoundEnabled, playDrawSound, setSoundEnabled } from './lib/audio';
import { checkEligibleWin, getCardProgress, getLockedStatus, PRIZE_ORDER } from './lib/tombolaLogic';
import type { ColorMode, LockMode, PlayerCard, PlayerProfile, PrizeType, ThemeId } from './types';

type Screen = 'home' | 'master-new' | 'master-recover' | 'player-join' | 'master' | 'player' | 'tv' | 'tv-pair';

const PLAYERS_KEY = 'tombola_players_v2';
const THEME_KEY = 'tombola_theme_v2';
const MODE_KEY = 'tombola_mode_v2';
const LAST_COUNT_KEY = 'tombola_last_count_v4';
const AUTO_COLLAPSE_KEY = 'tombola_auto_collapse_v4';
const ONBOARDING_KEY = 'tombola_onboarding_v1';

export default function App() {
  const [pairTvSession, setPairTvSession] = useState<string | null>(() => {
    try {
      return new URLSearchParams(window.location.search).get('pairTv');
    } catch {
      return null;
    }
  });
  const [pairTvRoom, setPairTvRoom] = useState<string>(() => {
    try {
      return localStorage.getItem('tombola_last_room') || '';
    } catch {
      return '';
    }
  });
  const [pairTvStatus, setPairTvStatus] = useState<'idle' | 'loading' | 'success'>('idle');
  const [pairTvError, setPairTvError] = useState<string | null>(null);
  const [screen, setScreen] = useState<Screen>(() => {
    try {
      return new URLSearchParams(window.location.search).get('pairTv') ? 'tv-pair' : 'home';
    } catch {
      return 'home';
    }
  });
  const [roomName, setRoomName] = useState<string | null>(() => localStorage.getItem('tombola_last_room'));
  const [masterToken, setMasterToken] = useState<string | null>(() => localStorage.getItem('tombola_master_token'));
  const [clientId] = useState(getOrCreateClientId);

  // Temi locali
  const [playerTheme, setPlayerTheme] = useState<ThemeId>(
    () => (localStorage.getItem(THEME_KEY) as ThemeId) || 'nonna'
  );
  const [playerColorMode, setPlayerColorMode] = useState<ColorMode>(
    () => (localStorage.getItem(MODE_KEY) as ColorMode) || 'light'
  );

  // Menu & Modal states
  const [menuOpen, setMenuOpen] = useState(false);
  const [showBoardModal, setShowBoardModal] = useState(false);
  const [showRectifyModal, setShowRectifyModal] = useState(false);
  const [masterInputMode, setMasterInputMode] = useState<'keypad' | 'board'>('keypad');

  // Forms
  const [formRoom, setFormRoom] = useState('');
  const [formPin, setFormPin] = useState('');
  const [formLockMode, setFormLockMode] = useState<LockMode>('RIGHE');
  const [formError, setFormError] = useState<string | null>(null);
  const [rectifyOld, setRectifyOld] = useState('');
  const [rectifyNew, setRectifyNew] = useState('');

  // Multi-profilo giocatori + Accordion cartelle
  const [players, setPlayers] = useState<PlayerProfile[]>(() => {
    try {
      return JSON.parse(localStorage.getItem(PLAYERS_KEY) || '[]');
    } catch {
      return [];
    }
  });
  const [newPlayerName, setNewPlayerName] = useState('');
  const [showAddPlayerInput, setShowAddPlayerInput] = useState(false);
  const [editingPlayerId, setEditingPlayerId] = useState<string | null>(null);
  const [editingPlayerName, setEditingPlayerName] = useState('');
  const [addingCardFor, setAddingCardFor] = useState<string | null>(null);
  const [openCardIds, setOpenCardIds] = useState<string[]>([]);
  const [autoCollapseCards, setAutoCollapseCards] = useState<boolean>(() => {
    const saved = localStorage.getItem(AUTO_COLLAPSE_KEY);
    return saved === null ? true : saved === 'true';
  });
  const [lastNumbersCount, setLastNumbersCount] = useState<number>(() => {
    const saved = localStorage.getItem(LAST_COUNT_KEY);
    return saved === null ? 3 : Math.max(0, Math.min(5, parseInt(saved, 10) || 3));
  });
  const [editsLocked, setEditsLocked] = useState<boolean>(false);
  const [autoLockedOnce, setAutoLockedOnce] = useState<boolean>(false);
  const [verifyMode, setVerifyMode] = useState<boolean>(false);
  const [verifyNumbers, setVerifyNumbers] = useState<number[]>([]);
  const [verifyPlayerName, setVerifyPlayerName] = useState<string>('');
  const [manualClaimPlayer, setManualClaimPlayer] = useState<PlayerProfile | null>(null);
  const [manualClaimNumbers, setManualClaimNumbers] = useState<number[]>([]);
  const [manualClaimError, setManualClaimError] = useState<string | null>(null);
  const [showJoinQr, setShowJoinQr] = useState<boolean>(false);
  const [hapticsEnabled, setHapticsEnabledState] = useState<boolean>(getHapticsEnabled);
  const [soundEnabled, setSoundEnabledState] = useState<boolean>(getSoundEnabled);
  const [onboardingStep, setOnboardingStep] = useState<number | null>(() =>
    localStorage.getItem(ONBOARDING_KEY) ? null : 0
  );
  const [showMasterPortraitBoard, setShowMasterPortraitBoard] = useState<boolean>(false);
  const [showPlayerPortraitBoard, setShowPlayerPortraitBoard] = useState<boolean>(false);
  const [selectedClaims, setSelectedClaims] = useState<string[]>([]);
  const [toast, setToast] = useState<string | null>(null);
  const lastPrizeRef = useRef<PrizeType | null>(null);
  const lastWinnersCountRef = useRef<number>(0);
  const lastClaimsCountRef = useRef<number>(0);
  const nearWinRef = useRef<string>('');

  const { state, connected, send } = useGameSocket(roomName);
  const wakeLockActive = useWakeLock(Boolean(roomName || screen === 'tv'));

  useEffect(() => {
    localStorage.setItem(PLAYERS_KEY, JSON.stringify(players));
  }, [players]);

  useEffect(() => {
    localStorage.setItem(THEME_KEY, playerTheme);
    localStorage.setItem(MODE_KEY, playerColorMode);
  }, [playerTheme, playerColorMode]);

  useEffect(() => {
    localStorage.setItem(LAST_COUNT_KEY, String(lastNumbersCount));
  }, [lastNumbersCount]);

  useEffect(() => {
    localStorage.setItem(AUTO_COLLAPSE_KEY, String(autoCollapseCards));
  }, [autoCollapseCards]);

  useEffect(() => {
    setHapticsEnabled(hapticsEnabled);
  }, [hapticsEnabled]);

  useEffect(() => {
    setSoundEnabled(soundEnabled);
  }, [soundEnabled]);

  useEffect(() => {
    if (!state) return;
    const previousCount = lastClaimsCountRef.current;
    if (screen === 'master' && state.claims.length > previousCount) {
      vibrate([90, 50, 90]);
    }
    lastClaimsCountRef.current = state.claims.length;
  }, [state?.claims.length, screen, hapticsEnabled]);

  useEffect(() => {
    if (!state || screen !== 'player') return;
    const drawn = new Set(state.drawnNumbers);
    let nearWinKey = '';

    for (const player of players) {
      for (const card of player.cards) {
        if (state.currentPrize === 'TOMBOLA') {
          const hits = card.grid.flat().filter((number) => number !== null && drawn.has(number)).length;
          if (hits === 13) nearWinKey = `tombola-${card.id}-${hits}`;
        } else {
          const required = PRIZE_ORDER.includes(state.currentPrize)
            ? ({ AMBO: 2, TERNO: 3, QUATERNA: 4, CINQUINA: 5 } as Record<string, number>)[state.currentPrize]
            : 0;
          for (let rowIndex = 0; rowIndex < card.grid.length; rowIndex++) {
            const hits = card.grid[rowIndex].filter((number) => number !== null && drawn.has(number)).length;
            if (required > 0 && hits === required - 1) {
              nearWinKey = `row-${card.id}-${rowIndex}-${required}-${hits}`;
              break;
            }
          }
        }
        if (nearWinKey) break;
      }
      if (nearWinKey) break;
    }

    if (nearWinKey && nearWinKey !== nearWinRef.current) {
      vibrate([60, 40, 60]);
      showToast(state.currentPrize === 'TOMBOLA' ? 'Tombola vicina: mancano 2 caselle!' : 'Sei a un numero dalla vincita!');
    }
    nearWinRef.current = nearWinKey;
  }, [state?.drawnNumbers.length, state?.currentPrize, screen, players, hapticsEnabled]);

  // Auto-disabilita modifiche giocatore all'arrivo del primo numero dal Master
  useEffect(() => {
    if (screen === 'player' && state && state.drawnNumbers.length > 0 && !autoLockedOnce) {
      setEditsLocked(true);
      setAutoLockedOnce(true);
    }
  }, [screen, state?.drawnNumbers.length, autoLockedOnce]);

  // Se il Master assegna un premio (o cambia premio), interrompe qualsiasi verifica in corso e riprende il gioco
  useEffect(() => {
    if (!state) return;
    const winnerAdded = state.winners.length > lastWinnersCountRef.current;
    const prizeChanged = lastPrizeRef.current !== null && state.currentPrize !== lastPrizeRef.current;

    if (winnerAdded || prizeChanged) {
      const wasVerifying = verifyMode || Boolean(manualClaimPlayer);
      if (verifyMode) {
        setVerifyMode(false);
        setVerifyNumbers([]);
        setVerifyPlayerName('');
      }
      if (manualClaimPlayer) {
        setManualClaimPlayer(null);
        setManualClaimNumbers([]);
        setManualClaimError(null);
      }
      setSelectedClaims([]);
      if (wasVerifying || winnerAdded) {
        showToast(
          winnerAdded
            ? `Premio assegnato! Si passa a ${state.currentPrize}.`
            : `Si gioca per ${state.currentPrize}.`
        );
      }
    }

    lastPrizeRef.current = state.currentPrize;
    lastWinnersCountRef.current = state.winners.length;
  }, [state?.currentPrize, state?.winners.length]);

  const activeTheme = screen === 'tv' && state ? state.boardTheme : playerTheme;
  const activeColorMode = screen === 'tv' && state ? state.boardColorMode : playerColorMode;

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', activeTheme);
    document.documentElement.setAttribute('data-mode', activeColorMode);
  }, [activeTheme, activeColorMode]);

  const handlePairTvSubmit = async () => {
    const name = pairTvRoom.trim();
    if (!pairTvSession || !name) {
      setPairTvError('Inserisci il nome della partita.');
      return;
    }
    setPairTvError(null);
    setPairTvStatus('loading');
    try {
      const existsRes = await fetch(`${API_URL}/api/rooms/${encodeURIComponent(name)}/exists`);
      const existsData = await existsRes.json();
      if (!existsData.exists) {
        setPairTvStatus('idle');
        setPairTvError('Nessuna partita trovata con questo nome.');
        return;
      }
      const resolvedName = existsData.roomName || name;
      const pairRes = await fetch(`${API_URL}/api/tv/${encodeURIComponent(pairTvSession)}/pair`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ roomName: resolvedName }),
      });
      if (!pairRes.ok) {
        setPairTvStatus('idle');
        setPairTvError('Errore durante il collegamento alla TV.');
        return;
      }
      setPairTvRoom(resolvedName);
      setPairTvStatus('success');
      window.history.replaceState({}, '', '/');
    } catch {
      setPairTvStatus('idle');
      setPairTvError('Errore di connessione.');
    }
  };

  const exitPairTv = () => {
    setPairTvSession(null);
    setPairTvStatus('idle');
    setPairTvError(null);
    window.history.replaceState({}, '', '/');
    setScreen('home');
  };

  // Gestione accesso diretto giocatore via QR (?join=NomePartita)
  useEffect(() => {
    let joinRoom: string | null = null;
    try {
      joinRoom = new URLSearchParams(window.location.search).get('join');
    } catch {
      return;
    }
    if (!joinRoom) return;
    const trimmed = joinRoom.trim();
    if (!trimmed) return;
    fetch(`${API_URL}/api/rooms/${encodeURIComponent(trimmed)}/exists`)
      .then((res) => res.json())
      .then((data) => {
        window.history.replaceState({}, '', '/');
        if (data.exists) {
          const resolved = data.roomName || trimmed;
          setRoomName(resolved);
          localStorage.setItem('tombola_last_room', resolved);
          setScreen('player');
          showToast(`Entrato in “${resolved}”!`);
        } else {
          setFormError('Partita del QR Code non trovata.');
          setScreen('player-join');
        }
      })
      .catch(() => {
        window.history.replaceState({}, '', '/');
        setFormError('Errore di connessione.');
        setScreen('player-join');
      });
  }, []);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3000);
  };

  // --- API HANDLERS ---
  const handleCreateRoom = async () => {
    setFormError(null);
    const name = formRoom.trim();
    if (name.length < 2) {
      setFormError('Inserisci un nome di almeno 2 caratteri.');
      return;
    }
    try {
      const res = await fetch(`${API_URL}/api/rooms/create`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name,
          pin: formPin.trim(),
          lockMode: formLockMode,
          boardTheme: playerTheme,
          boardColorMode: playerColorMode,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFormError(data.error || 'Impossibile creare la partita.');
        return;
      }
      localStorage.setItem('tombola_last_room', name);
      localStorage.setItem('tombola_master_token', data.masterToken);
      setRoomName(name);
      setMasterToken(data.masterToken);
      setScreen('master');
    } catch {
      setFormError('Errore di rete verso il server.');
    }
  };

  const handleRecoverMaster = async () => {
    setFormError(null);
    const name = formRoom.trim();
    const pin = formPin.trim();
    if (!name || !pin) {
      setFormError('Inserisci sia il nome della partita che il PIN.');
      return;
    }
    try {
      const res = await fetch(`${API_URL}/api/rooms/${encodeURIComponent(name)}/recover-master`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pin }),
      });
      const data = await res.json();
      if (!res.ok || !data.masterToken) {
        setFormError(data.error || 'PIN errato o partita non trovata.');
        return;
      }
      localStorage.setItem('tombola_last_room', name);
      localStorage.setItem('tombola_master_token', data.masterToken);
      setRoomName(name);
      setMasterToken(data.masterToken);
      setScreen('master');
    } catch {
      setFormError('Errore di connessione.');
    }
  };

  const handleJoinRoom = async () => {
    setFormError(null);
    const name = formRoom.trim();
    if (!name) {
      setFormError('Inserisci il nome della partita.');
      return;
    }
    try {
      const res = await fetch(`${API_URL}/api/rooms/${encodeURIComponent(name)}/exists`);
      const data = await res.json();
      if (!data.exists) {
        setFormError('Nessuna partita attiva con questo nome.');
        return;
      }
      localStorage.setItem('tombola_last_room', data.roomName || name);
      setRoomName(data.roomName || name);
      setScreen('player');
    } catch {
      setFormError('Errore di connessione.');
    }
  };

  // --- PLAYER MANAGEMENT ---
  const addPlayer = () => {
    const name = newPlayerName.trim();
    if (!name) return;
    setPlayers((prev) => [...prev, { id: generateId(), name, cards: [] }]);
    setNewPlayerName('');
    setShowAddPlayerInput(false);
  };

  const savePlayerRename = (id: string) => {
    const name = editingPlayerName.trim();
    if (name) {
      setPlayers((prev) => prev.map((p) => (p.id === id ? { ...p, name } : p)));
    }
    setEditingPlayerId(null);
  };

  const deletePlayer = (id: string, name: string) => {
    if (confirm(`Vuoi eliminare "${name}" e tutte le sue cartelle?`)) {
      setPlayers((prev) => prev.filter((p) => p.id !== id));
    }
  };

  const addCardToPlayer = (playerId: string, card: PlayerCard) => {
    setPlayers((prev) =>
      prev.map((p) => (p.id === playerId ? { ...p, cards: [...p.cards, card] } : p))
    );
    setAddingCardFor(null);
    setOpenCardIds((prev) => (autoCollapseCards ? [card.id] : [...prev, card.id]));
  };

  const removeCard = (playerId: string, cardId: string) => {
    setPlayers((prev) =>
      prev.map((p) => (p.id === playerId ? { ...p, cards: p.cards.filter((c) => c.id !== cardId) } : p))
    );
  };

  const stepPrize = (delta: number) => {
    if (!state || !masterToken) return;
    const idx = PRIZE_ORDER.indexOf(state.currentPrize);
    const nextIdx = Math.max(0, Math.min(PRIZE_ORDER.length - 1, idx + delta));
    send({ type: 'SET_PRIZE', prize: PRIZE_ORDER[nextIdx], masterToken });
  };

  const lastDrawnDisplay = state && lastNumbersCount > 0 ? state.drawnNumbers.slice(-lastNumbersCount).reverse() : [];
  const lastThreeTv = state ? state.drawnNumbers.slice(-3).reverse() : [];
  const lastWinner = state && state.winners.length > 0 ? state.winners[state.winners.length - 1] : null;
  const verifyRequiredCount = state
    ? state.currentPrize === 'AMBO' ? 2
      : state.currentPrize === 'TERNO' ? 3
      : state.currentPrize === 'QUATERNA' ? 4
      : state.currentPrize === 'CINQUINA' ? 5
      : 15
    : 2;

  const handleToggleCard = (cardId: string) => {
    setOpenCardIds((prev) => {
      const isOpen = prev.includes(cardId);
      if (isOpen) return prev.filter((id) => id !== cardId);
      return autoCollapseCards ? [cardId] : [...prev, cardId];
    });
  };

  // ==================== 0. ASSOCIAZIONE TV VIA QR (?pairTv=...) ====================
  if (screen === 'tv-pair') {
    return (
      <div className="mx-auto flex min-h-full max-w-md flex-col justify-center gap-5 p-6">
        <div className="t-card space-y-4 p-6">
          <div className="flex items-center gap-3">
            <div
              className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl"
              style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-text)' }}
            >
              <Tv size={24} />
            </div>
            <div>
              <h2 className="t-display text-2xl font-bold">Collega TV</h2>
              <p className="text-xs opacity-70">Associa la schermata della TV a una partita</p>
            </div>
          </div>

          {pairTvStatus === 'success' ? (
            <div className="space-y-4">
              <div
                className="flex items-center gap-2 rounded-lg border p-3 text-sm font-semibold"
                style={{ borderColor: 'var(--highlight)', color: 'var(--highlight)' }}
              >
                <CheckCircle2 size={18} className="shrink-0" />
                <span>TV collegata alla partita “{pairTvRoom}”!</span>
              </div>
              <button onClick={exitPairTv} className="t-btn-primary w-full py-3 text-sm">
                Torna alla Home
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              <p className="text-sm opacity-80">
                Conferma o scrivi il nome della partita da mostrare sulla TV.
              </p>
              <input
                type="text"
                value={pairTvRoom}
                onChange={(e) => {
                  setPairTvRoom(e.target.value);
                  setPairTvError(null);
                }}
                placeholder="Nome della partita (es. Natale2026)"
                className="w-full rounded border px-3 py-2.5 text-sm"
                style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface-alt)', color: 'var(--text)' }}
                onKeyDown={(e) => e.key === 'Enter' && handlePairTvSubmit()}
              />
              {pairTvError && (
                <p className="text-xs font-bold" style={{ color: 'var(--accent)' }}>
                  {pairTvError}
                </p>
              )}
              <button
                type="button"
                disabled={pairTvStatus === 'loading'}
                onClick={handlePairTvSubmit}
                className="t-btn-primary flex w-full items-center justify-center gap-2 py-3 text-sm disabled:opacity-50"
              >
                <Tv size={16} />
                {pairTvStatus === 'loading' ? 'Collegamento...' : 'Collega questa TV'}
              </button>
              <button
                type="button"
                onClick={exitPairTv}
                className="t-btn-secondary w-full py-2.5 text-xs"
              >
                Annulla
              </button>
            </div>
          )}
        </div>
      </div>
    );
  }

  // ==================== 1. HOME (4 PULSANTI) ====================
  if (screen === 'home') {
    const onboarding = [
      { icon: <Plus size={22} />, title: 'Scegli il tuo ruolo', text: 'Master per estrarre, Giocatore per usare le cartelle, TV per lo schermo grande.' },
      { icon: <Bell size={22} />, title: 'Urla solo quando vinci', text: 'Il giocatore invia la richiesta al Master, che verifica e assegna il premio.' },
      { icon: <Tv size={22} />, title: 'Collega tutto', text: 'Usa i QR per invitare i giocatori o collegare la TV senza interrompere la partita.' },
    ];
    const finishOnboarding = () => {
      localStorage.setItem(ONBOARDING_KEY, 'done');
      setOnboardingStep(null);
    };
    return (
      <>
      <div className="mx-auto flex min-h-full max-w-md flex-col justify-center gap-5 p-6">
        <div className="text-center space-y-1">
          <h1 className="t-display text-4xl font-bold">Tombola Online</h1>
          <p className="text-sm opacity-75">Scegli il tuo ruolo per iniziare</p>
        </div>

        <div className="grid gap-3">
          <button
            onClick={() => { setFormError(null); setScreen('master-new'); }}
            className="t-card flex items-center gap-4 p-4 text-left transition-transform active:scale-[0.98]"
          >
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl" style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-text)' }}>
              <Plus size={24} />
            </div>
            <div>
              <div className="t-display text-lg font-bold">Sono il Master</div>
              <div className="text-xs opacity-70">Inizia una nuova partita</div>
            </div>
          </button>

          <button
            onClick={() => { setFormError(null); setScreen('master-recover'); }}
            className="t-card flex items-center gap-4 p-4 text-left transition-transform active:scale-[0.98]"
          >
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl" style={{ backgroundColor: 'var(--surface-alt)', color: 'var(--text)' }}>
              <KeyRound size={22} />
            </div>
            <div>
              <div className="t-display text-lg font-bold">Ripristina Master</div>
              <div className="text-xs opacity-70">Rientra in una partita con PIN</div>
            </div>
          </button>

          <button
            onClick={() => { setFormError(null); setScreen('player-join'); }}
            className="t-card flex items-center gap-4 p-4 text-left transition-transform active:scale-[0.98]"
          >
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl" style={{ backgroundColor: 'var(--highlight)', color: 'var(--highlight-text)' }}>
              <Users size={22} />
            </div>
            <div>
              <div className="t-display text-lg font-bold">Sono un Giocatore</div>
              <div className="text-xs opacity-70">Partecipa con le tue cartelle</div>
            </div>
          </button>

          <button
            onClick={() => setScreen('tv')}
            className="t-card flex items-center gap-4 p-4 text-left transition-transform active:scale-[0.98]"
          >
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl" style={{ backgroundColor: 'var(--surface-alt)', color: 'var(--text)' }}>
              <Tv size={22} />
            </div>
            <div>
              <div className="t-display text-lg font-bold">Sono una TV</div>
              <div className="text-xs opacity-70">Mostra il tabellone a tutto schermo</div>
            </div>
          </button>
        </div>
      </div>
      {onboardingStep !== null && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/55 p-4">
          <div className="t-card w-full max-w-sm space-y-4 p-5">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-bold uppercase tracking-widest opacity-60">
                Guida rapida {onboardingStep + 1}/{onboarding.length}
              </span>
              <button onClick={finishOnboarding} className="text-xs font-bold opacity-65 hover:opacity-100">
                Salta
              </button>
            </div>
            <div className="flex items-start gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl" style={{ backgroundColor: 'var(--highlight)', color: 'var(--highlight-text)' }}>
                {onboarding[onboardingStep].icon}
              </div>
              <div>
                <h2 className="t-display text-lg font-bold">{onboarding[onboardingStep].title}</h2>
                <p className="mt-1 text-sm opacity-75">{onboarding[onboardingStep].text}</p>
              </div>
            </div>
            <div className="flex items-center justify-between">
              <div className="flex gap-1">
                {onboarding.map((_, index) => (
                  <span
                    key={index}
                    className="h-1.5 rounded-full"
                    style={{
                      width: index === onboardingStep ? 18 : 6,
                      backgroundColor: index === onboardingStep ? 'var(--highlight)' : 'var(--border)',
                    }}
                  />
                ))}
              </div>
              <button
                onClick={() => {
                  if (onboardingStep === onboarding.length - 1) finishOnboarding();
                  else setOnboardingStep((step) => (step === null ? 0 : step + 1));
                }}
                className="t-btn-primary px-4 py-2 text-xs"
              >
                {onboardingStep === onboarding.length - 1 ? 'Inizia' : 'Avanti'}
              </button>
            </div>
          </div>
        </div>
      )}
      </>
    );
  }

  // ==================== 2. SOTTO-SCHERMATE DI INGRESSO ====================
  if (screen === 'master-new' || screen === 'master-recover' || screen === 'player-join') {
    const isNew = screen === 'master-new';
    const isRecover = screen === 'master-recover';
    return (
      <div className="mx-auto flex min-h-full max-w-md flex-col justify-center gap-5 p-6">
        <button onClick={() => setScreen('home')} className="t-btn-secondary self-start px-3 py-1.5 text-xs">
          ← Indietro
        </button>

        <div className="t-card space-y-4 p-6">
          <h2 className="t-display text-2xl font-bold">
            {isNew ? 'Nuova partita' : isRecover ? 'Ripristina Master' : 'Entra come Giocatore'}
          </h2>

          <div className="space-y-3">
            <input
              type="text"
              value={formRoom}
              onChange={(e) => setFormRoom(e.target.value)}
              placeholder="Nome della partita (es. Natale2026)"
              className="w-full rounded border px-3 py-2.5 text-sm"
              style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface-alt)', color: 'var(--text)' }}
            />

            {(isNew || isRecover) && (
              <input
                type="text"
                inputMode="numeric"
                value={formPin}
                onChange={(e) => setFormPin(e.target.value)}
                placeholder={isNew ? 'PIN di 4 cifre (opzionale, per ripristino)' : 'PIN del Master'}
                className="w-full rounded border px-3 py-2.5 text-sm"
                style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface-alt)', color: 'var(--text)' }}
              />
            )}

            {isNew && (
              <div className="space-y-1.5 pt-1 text-xs">
                <span className="font-bold opacity-75">Dopo una vincita (fino a Cinquina) blocca:</span>
                <div className="grid grid-cols-2 gap-2">
                  {(['RIGHE', 'SCHEDA'] as LockMode[]).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setFormLockMode(m)}
                      className="rounded border py-2 font-bold"
                      style={{
                        backgroundColor: formLockMode === m ? 'var(--accent)' : 'transparent',
                        color: formLockMode === m ? 'var(--accent-text)' : 'var(--text)',
                        borderColor: 'var(--border)',
                      }}
                    >
                      {m === 'RIGHE' ? 'Solo la riga' : 'Intera scheda'}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {formError && <p className="text-xs font-bold" style={{ color: 'var(--accent)' }}>{formError}</p>}

          <button
            onClick={isNew ? handleCreateRoom : isRecover ? handleRecoverMaster : handleJoinRoom}
            className="t-btn-primary w-full py-3 text-sm"
          >
            {isNew ? 'Crea e inizia' : isRecover ? 'Riprendi controllo' : 'Entra in partita'}
          </button>
        </div>
      </div>
    );
  }

  // ==================== 3. TV FULL-SCREEN NO SCROLL ====================
  if (screen === 'tv') {
    if (!roomName || !state) {
      return (
        <TvPairing
          onBack={() => setScreen('home')}
          onPaired={(name) => {
            setRoomName(name);
            localStorage.setItem('tombola_last_room', name);
          }}
        />
      );
    }
    return (
      <TvView
        state={state}
        roomName={roomName}
        connected={connected}
        wakeLockActive={wakeLockActive}
        onDisconnect={() => {
          localStorage.removeItem('tombola_last_room');
          setRoomName(null);
        }}
      />
    );
  }

  // ==================== 4. MASTER VIEW (VIEWPORT FIT) ====================
  if (screen === 'master') {
    return (
      <div className="t-screen-full mx-auto flex max-w-lg md:max-w-3xl lg:max-w-[1440px] flex-col overflow-hidden p-3 gap-2">
        {/* Header compatto con Burger Button */}
        <header className="t-card flex items-center justify-between px-3 py-2 shrink-0">
          <div className="min-w-0">
            <h1 className="t-display truncate text-base md:text-lg font-bold">{state?.roomName || roomName}</h1>
            <p className="text-[10px] md:text-xs opacity-65">
              {connected ? '● Live' : '○ Offline'} • Estratti: {state?.drawnNumbers.length || 0}/90
            </p>
          </div>
          <div className="flex items-center gap-2">
            {/* Pulsante Verifica Vincita */}
            <button
              onClick={() => {
                setVerifyMode((v) => !v);
                setVerifyNumbers([]);
                setVerifyPlayerName('');
              }}
              className={verifyMode ? 't-btn-primary flex items-center gap-1 px-2.5 py-1.5 text-xs' : 't-btn-secondary flex items-center gap-1 px-2.5 py-1.5 text-xs'}
            >
              <CheckCircle2 size={14} />
              {verifyMode ? 'Esci verifica' : 'Verifica'}
            </button>
            {state && state.drawnNumbers.length > 0 && (
              <button
                onClick={() => {
                  send({ type: 'UNDO_LAST', masterToken });
                  showToast('Ultimo numero annullato');
                }}
                className="t-btn-secondary flex items-center gap-1 px-2.5 py-1.5 text-xs"
                aria-label="Annulla ultimo numero estratto"
              >
                <Undo2 size={14} />
                Undo
              </button>
            )}
            {/* Switch Tastierino / Tabellone su mobile */}
            {!verifyMode && (
              <button
                onClick={() => setMasterInputMode((m) => (m === 'keypad' ? 'board' : 'keypad'))}
                className="t-btn-secondary flex md:hidden items-center gap-1 px-2.5 py-1.5 text-xs"
              >
                {masterInputMode === 'keypad' ? <Grid3X3 size={14} /> : <Hash size={14} />}
                {masterInputMode === 'keypad' ? 'Tabellone' : 'Tastierino'}
              </button>
            )}
            {/* Toggle Tabellone collassabile su iPad verticale */}
            <button
              onClick={() => setShowMasterPortraitBoard((v) => !v)}
              className="t-btn-secondary hidden md:flex lg:hidden items-center gap-1 px-2.5 py-1.5 text-xs"
            >
              <Grid3X3 size={14} />
              {showMasterPortraitBoard ? 'Nascondi tabellone' : 'Mostra tabellone'}
            </button>
            <button onClick={() => setMenuOpen(true)} className="t-btn-secondary p-2" aria-label="Menu">
              <Menu size={18} />
            </button>
          </div>
        </header>

        {/* Corpo responsive: Cabina di regia su iPad landscape (Tabellone sx + Comandi dx) */}
        {state && masterToken && (
          <div className="flex-1 min-h-0 flex flex-col lg:grid lg:grid-cols-[1.65fr_1fr] gap-2.5 overflow-hidden">
            {/* Colonna Tabellone: sempre visibile su iPad landscape, collassabile su iPad portrait */}
            <div
              className={`t-card p-2.5 overflow-hidden min-h-0 ${
                showMasterPortraitBoard ? 'hidden md:block md:h-[42%] lg:h-full' : 'hidden lg:block lg:h-full'
              }`}
            >
              <Board
                drawnNumbers={state.drawnNumbers}
                interactive
                fullHeight
                onToggleNumber={(n) => {
                  if (state.drawnNumbers.includes(n)) {
                    send({ type: 'RECTIFY_NUMBER', oldNumber: n, newNumber: 0, masterToken });
                    showToast(`Numero ${n} rimosso dal tabellone`);
                  } else {
                    send({ type: 'DRAW_NUMBER', number: n, masterToken });
                    playDrawSound();
                  }
                }}
              />
            </div>

            {/* Colonna Comandi: Premio, Ultimi 3, Alert Urla!, Tastierino / Verifica */}
            <div className="flex-1 min-h-0 flex flex-col gap-2 overflow-hidden">
              {/* Premio + Ultimi 3 (affiancati su iPad portrait) */}
              <div className="flex flex-col md:flex-row lg:flex-col gap-2 shrink-0">
                <div
                  className="t-card flex flex-1 items-center justify-between px-2 py-2 shrink-0"
                  style={{ backgroundColor: 'var(--highlight)', color: 'var(--highlight-text)' }}
                >
                  <button
                    onClick={() => stepPrize(-1)}
                    disabled={state.currentPrize === 'AMBO'}
                    className="rounded p-1.5 hover:bg-black/10 disabled:opacity-30"
                    aria-label="Premio precedente"
                  >
                    <ChevronLeft size={24} />
                  </button>
                  <div className="text-center">
                    <span className="block text-[10px] font-bold uppercase tracking-widest opacity-80">In palio ora</span>
                    <span className="t-display text-2xl font-bold leading-tight">{state.currentPrize}</span>
                  </div>
                  <button
                    onClick={() => stepPrize(1)}
                    disabled={state.currentPrize === 'TOMBOLA'}
                    className="rounded p-1.5 hover:bg-black/10 disabled:opacity-30"
                    aria-label="Premio successivo"
                  >
                    <ChevronRight size={24} />
                  </button>
                </div>

                {/* Feedback ultimi 3 numeri estratti (compatto) */}
                <div className="t-card flex shrink-0 items-center justify-between px-3 py-1.5 md:min-w-[200px] lg:min-w-0">
                  <span className="text-[10px] font-bold uppercase tracking-wider opacity-65 mr-2">Ultimi 3</span>
                  <div className="flex items-center gap-1.5">
                    {lastThreeTv.length === 0 ? (
                      <span className="text-xs opacity-40">—</span>
                    ) : (
                      lastThreeTv.map((n, i) => (
                        <span
                          key={`${n}-${i}`}
                          className="t-display flex h-7 w-7 items-center justify-center rounded-full text-xs font-bold"
                          style={{
                            backgroundColor: i === 0 ? 'var(--accent)' : 'var(--surface-alt)',
                            color: i === 0 ? 'var(--accent-text)' : 'var(--text)',
                            border: '1px solid var(--border)',
                          }}
                        >
                          {n}
                        </span>
                      ))
                    )}
                  </div>
                </div>
              </div>

              {/* Alert richieste "Urla!" */}
              {state.claims.length > 0 && (
                <div className="t-card shrink-0 space-y-2 p-2.5" style={{ borderColor: 'var(--accent)' }}>
                  <div className="flex items-center gap-1.5 text-xs font-bold" style={{ color: 'var(--accent)' }}>
                    <Bell size={14} /> {state.claims.length} richieste di vincita!
                  </div>
                  <div className="max-h-28 space-y-1 overflow-y-auto">
                    {state.claims.map((c) => (
                      <div key={c.id} className="flex items-center justify-between gap-2 rounded border px-2 py-1.5 text-xs" style={{ borderColor: 'var(--border)' }}>
                        <label className="flex cursor-pointer items-center gap-1.5 min-w-0">
                          <input
                            type="checkbox"
                            checked={selectedClaims.includes(c.id)}
                            onChange={(e) =>
                              setSelectedClaims((prev) =>
                                e.target.checked ? [...prev, c.id] : prev.filter((id) => id !== c.id)
                              )
                            }
                          />
                          <span className="truncate">
                            <strong>{c.playerName}</strong> ({c.cardLabel}) – {c.prize}
                          </span>
                        </label>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              setVerifyMode(true);
                              setVerifyPlayerName(c.playerName);
                              const m = c.cardLabel.match(/Verifica:\s*([\d,\s]+)/i);
                              if (m) {
                                const parsed = m[1]
                                  .split(',')
                                  .map((x) => parseInt(x.trim(), 10))
                                  .filter((n) => !Number.isNaN(n) && n >= 1 && n <= 90 && state.drawnNumbers.includes(n));
                                setVerifyNumbers(Array.from(new Set(parsed)).slice(0, verifyRequiredCount));
                              } else {
                                setVerifyNumbers([]);
                              }
                            }}
                            className="t-btn-secondary px-2 py-0.5 text-[10px]"
                            title="Verifica vincita"
                          >
                            Verifica
                          </button>
                          <button
                            onClick={() => send({ type: 'REJECT_CLAIM', claimId: c.id, masterToken })}
                            className="font-bold opacity-60 hover:opacity-100 p-0.5"
                            title="Rifiuta richiesta"
                          >
                            <X size={14} />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                  <button
                    disabled={selectedClaims.length === 0}
                    onClick={() => {
                      send({ type: 'APPROVE_CLAIMS', claimIds: selectedClaims, masterToken });
                      setSelectedClaims([]);
                    }}
                    className="t-btn-primary w-full py-1.5 text-xs disabled:opacity-40"
                  >
                    Assegna a selezionati ({selectedClaims.length})
                  </button>
                </div>
              )}

              {/* Area principale: Verifica Vincita, Tastierino o Tabellone (mobile) */}
              <div className="flex-1 min-h-0 flex flex-col gap-2">
                {verifyMode ? (
                  <>
                    <div className="t-card p-3 space-y-2 shrink-0" style={{ borderColor: 'var(--highlight)' }}>
                      <div className="flex items-center justify-between text-xs font-bold">
                        <span style={{ color: 'var(--highlight)' }}>
                          Verifica {state.currentPrize} ({verifyNumbers.length}/{verifyRequiredCount} numeri)
                        </span>
                        {verifyNumbers.length > 0 && (
                          <button onClick={() => setVerifyNumbers([])} className="opacity-60 hover:opacity-100">
                            Svuota
                          </button>
                        )}
                      </div>
                      <div className="flex flex-wrap gap-1.5 min-h-[28px]">
                        {verifyNumbers.length === 0 && (
                          <span className="text-[11px] opacity-60">Inserisci col tastierino i numeri dichiarati...</span>
                        )}
                        {verifyNumbers.map((num) => (
                          <button
                            key={num}
                            onClick={() => setVerifyNumbers((prev) => prev.filter((x) => x !== num))}
                            className="t-display flex h-7 items-center gap-1 rounded-full px-2.5 text-xs font-bold"
                            style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-text)' }}
                          >
                            {num} <X size={10} />
                          </button>
                        ))}
                      </div>
                      <div className="flex gap-2 pt-1">
                        <input
                          type="text"
                          value={verifyPlayerName}
                          onChange={(e) => setVerifyPlayerName(e.target.value)}
                          placeholder="Nome vincitore (opzionale)"
                          className="flex-1 rounded border px-2.5 py-1.5 text-xs"
                          style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface-alt)', color: 'var(--text)' }}
                        />
                        <button
                          disabled={verifyNumbers.length !== verifyRequiredCount}
                          onClick={() => {
                            send({
                              type: 'RECORD_VERIFIED_WIN',
                              prize: state.currentPrize,
                              numbers: verifyNumbers,
                              playerName: verifyPlayerName.trim(),
                              masterToken,
                            });
                            setVerifyNumbers([]);
                            setVerifyPlayerName('');
                            setVerifyMode(false);
                            showToast(`Vincita ${state.currentPrize} pubblicata sulla TV!`);
                          }}
                          className="t-btn-primary px-3 py-1.5 text-xs disabled:opacity-40"
                          style={{ backgroundColor: 'var(--highlight)', color: 'var(--highlight-text)' }}
                        >
                          Conferma
                        </button>
                      </div>
                    </div>
                    <div className="flex-1 min-h-0">
                      <NumberKeypad
                        drawnNumbers={[]}
                        onSubmitNumber={(n) => {
                          if (!state.drawnNumbers.includes(n)) {
                            showToast(`Il ${n} NON è ancora uscito!`);
                            return;
                          }
                          if (verifyNumbers.includes(n)) {
                            showToast(`Il ${n} è già nella verifica.`);
                            return;
                          }
                          if (verifyNumbers.length >= verifyRequiredCount) {
                            showToast(`Hai già inserito ${verifyRequiredCount} numeri per ${state.currentPrize}.`);
                            return;
                          }
                          setVerifyNumbers((prev) => [...prev, n]);
                        }}
                      />
                    </div>
                  </>
                ) : (
                  <>
                    <div className={masterInputMode === 'keypad' ? 'h-full' : 'hidden md:block h-full'}>
                      <NumberKeypad
                        drawnNumbers={state.drawnNumbers}
                        onSubmitNumber={(n) => {
                          if (state.drawnNumbers.includes(n)) {
                            showToast(`Il numero ${n} è già stato estratto`);
                            return;
                          }
                          send({ type: 'DRAW_NUMBER', number: n, masterToken });
                          playDrawSound();
                        }}
                      />
                    </div>
                    {masterInputMode === 'board' && (
                      <div className="t-card h-full p-2 overflow-hidden md:hidden">
                        <Board
                          drawnNumbers={state.drawnNumbers}
                          interactive
                          fullHeight
                          onToggleNumber={(n) => {
                            if (state.drawnNumbers.includes(n)) {
                              send({ type: 'RECTIFY_NUMBER', oldNumber: n, newNumber: 0, masterToken });
                            } else {
                              send({ type: 'DRAW_NUMBER', number: n, masterToken });
                              playDrawSound();
                            }
                          }}
                        />
                      </div>
                    )}
                  </>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Sidebar Menu Master */}
        <Drawer open={menuOpen} onClose={() => setMenuOpen(false)} title="Menu Master">
          {state && masterToken && (
            <div className="space-y-2 border-b pb-4" style={{ borderColor: 'var(--border)' }}>
              <span className="text-xs font-bold uppercase tracking-wider opacity-70">Gestione Numeri</span>
              <button
                onClick={() => { send({ type: 'UNDO_LAST', masterToken }); setMenuOpen(false); showToast('Ultimo numero annullato'); }}
                className="t-btn-secondary flex w-full items-center gap-2 px-3 py-2.5 text-sm"
              >
                <Undo2 size={16} /> Annulla ultimo numero
              </button>
              <button
                onClick={() => { setMenuOpen(false); setShowRectifyModal(true); }}
                className="t-btn-secondary flex w-full items-center gap-2 px-3 py-2.5 text-sm"
              >
                <Pencil size={16} /> Rettifica un numero
              </button>
              <button
                onClick={() => {
                  if (confirm('Vuoi iniziare una nuova manche e azzerare il tabellone?')) {
                    send({ type: 'RESET_GAME', masterToken });
                    setMenuOpen(false);
                  }
                }}
                className="t-btn-secondary flex w-full items-center gap-2 px-3 py-2.5 text-sm"
              >
                <RotateCcw size={16} /> Nuova manche
              </button>
            </div>
          )}

          {state && masterToken && (
            <div className="space-y-2 border-b pb-4" style={{ borderColor: 'var(--border)' }}>
              <span className="text-xs font-bold uppercase tracking-wider opacity-70">Accesso giocatori</span>
              <button
                onClick={() => {
                  const next = !state.tvShowJoinQr;
                  setShowJoinQr(next);
                  send({
                    type: 'SET_TV_JOIN_QR',
                    show: next,
                    masterToken,
                  });
                  setMenuOpen(false);
                }}
                className="t-btn-secondary flex w-full items-center justify-between px-3 py-2.5 text-xs"
              >
                <span className="flex items-center gap-2">
                  <QrCode size={15} /> Mostra QR Code partita
                </span>
                <span className="font-bold" style={{ color: showJoinQr ? 'var(--highlight)' : 'var(--text-muted)' }}>
                  {state.tvShowJoinQr ? 'ON' : 'OFF'}
                </span>
              </button>
            </div>
          )}

          <div className="space-y-2 border-b pb-4" style={{ borderColor: 'var(--border)' }}>
            <span className="text-xs font-bold uppercase tracking-wider opacity-70">Feedback</span>
            <button
              onClick={() => setHapticsEnabledState((enabled) => !enabled)}
              className="t-btn-secondary flex w-full items-center justify-between px-3 py-2.5 text-xs"
            >
              <span>Vibrazione telefono</span>
              <span className="font-bold" style={{ color: hapticsEnabled ? 'var(--highlight)' : 'var(--text-muted)' }}>
                {hapticsEnabled ? 'ON' : 'OFF'}
              </span>
            </button>
            <button
              onClick={() => setSoundEnabledState((enabled) => !enabled)}
              className="t-btn-secondary flex w-full items-center justify-between px-3 py-2.5 text-xs"
            >
              <span>Effetti sonori</span>
              <span className="font-bold" style={{ color: soundEnabled ? 'var(--highlight)' : 'var(--text-muted)' }}>
                {soundEnabled ? 'ON' : 'OFF'}
              </span>
            </button>
          </div>

          {state && masterToken && (
            <div className="space-y-2 border-b pb-4" style={{ borderColor: 'var(--border)' }}>
              <span className="text-xs font-bold uppercase tracking-wider opacity-70">Blocco (Ambo → Cinquina)</span>
              <div className="grid grid-cols-2 gap-2">
                {(['RIGHE', 'SCHEDA'] as LockMode[]).map((m) => (
                  <button
                    key={m}
                    onClick={() => send({ type: 'SET_LOCK_MODE', lockMode: m, masterToken })}
                    className="rounded border py-2 text-xs font-bold"
                    style={{
                      backgroundColor: state.lockMode === m ? 'var(--accent)' : 'transparent',
                      color: state.lockMode === m ? 'var(--accent-text)' : 'var(--text)',
                      borderColor: 'var(--border)',
                    }}
                  >
                    {m === 'RIGHE' ? 'Solo Riga' : 'Intera Scheda'}
                  </button>
                ))}
              </div>
              <p className="text-[11px] opacity-65">Dalla Tombola tutte le cartelle tornano sempre in gioco.</p>
            </div>
          )}

          <div className="space-y-2 border-b pb-4" style={{ borderColor: 'var(--border)' }}>
            <span className="text-xs font-bold uppercase tracking-wider opacity-70">Il tuo tema (Locale)</span>
            <ThemeSwitcher
              theme={playerTheme}
              colorMode={playerColorMode}
              onChangeTheme={setPlayerTheme}
              onChangeColorMode={setPlayerColorMode}
            />
          </div>

          {state && masterToken && (
            <div className="space-y-2 border-b pb-4" style={{ borderColor: 'var(--border)' }}>
              <span className="text-xs font-bold uppercase tracking-wider opacity-70">Tema Tabellone TV</span>
              <ThemeSwitcher
                theme={state.boardTheme}
                colorMode={state.boardColorMode}
                onChangeTheme={(t) => send({ type: 'SET_BOARD_THEME', theme: t, colorMode: state.boardColorMode, masterToken })}
                onChangeColorMode={(m) => send({ type: 'SET_BOARD_THEME', theme: state.boardTheme, colorMode: m, masterToken })}
              />
            </div>
          )}

          <button
            onClick={() => { setMenuOpen(false); setScreen('home'); }}
            className="t-btn-secondary flex w-full items-center gap-2 px-3 py-2.5 text-sm"
          >
            <Home size={16} /> Torna alla Home
          </button>
        </Drawer>

        {/* Popup QR Code accesso diretto giocatori */}
        {showJoinQr && state && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
            <div className="t-card flex w-full max-w-xs flex-col items-center gap-3 p-5 text-center">
              <div className="flex w-full items-center justify-between">
                <h3 className="t-display text-lg font-bold">Invita giocatori</h3>
                <button
                  onClick={() => {
                    setShowJoinQr(false);
                    send({ type: 'SET_TV_JOIN_QR', show: false, masterToken });
                  }}
                  className="t-btn-secondary p-1.5"
                  aria-label="Chiudi QR"
                >
                  <X size={16} />
                </button>
              </div>
              <div className="rounded-xl bg-white p-3 shadow-inner">
                <QRCodeSVG
                  value={`${window.location.origin}/?join=${encodeURIComponent(state.roomName)}`}
                  size={200}
                />
              </div>
              <p className="text-xs opacity-75">
                Inquadra per entrare subito in <strong>{state.roomName}</strong> come giocatore.
              </p>
            </div>
          </div>
        )}

        {/* Popup Rettifica Numero */}
        {showRectifyModal && state && masterToken && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
            <div className="t-card w-full max-w-sm space-y-4 p-5">
              <div className="flex items-center justify-between">
                <h3 className="t-display text-lg font-bold">Rettifica numero</h3>
                <button onClick={() => setShowRectifyModal(false)}><X size={18} /></button>
              </div>
              <p className="text-xs opacity-75">Lascia vuoto "Nuovo" se vuoi solo eliminare il numero.</p>
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  min={1}
                  max={90}
                  value={rectifyOld}
                  onChange={(e) => setRectifyOld(e.target.value)}
                  placeholder="Vecchio"
                  className="w-full rounded border px-3 py-2 text-sm"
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
                  className="w-full rounded border px-3 py-2 text-sm"
                  style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface-alt)' }}
                />
              </div>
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
                  setShowRectifyModal(false);
                  showToast('Numero rettificato');
                }}
                className="t-btn-primary w-full py-2.5 text-sm"
              >
                Applica rettifica
              </button>
            </div>
          </div>
        )}

        {toast && (
          <div className="fixed bottom-4 left-1/2 -translate-x-1/2 rounded-full px-4 py-2 text-xs font-bold shadow-lg" style={{ backgroundColor: 'var(--highlight)', color: 'var(--highlight-text)' }}>
            {toast}
          </div>
        )}
      </div>
    );
  }

  // ==================== 5. PLAYER VIEW (MOBILE + IPAD RESPONSIVE) ====================
  return (
    <div className="t-player-shell mx-auto max-w-lg md:max-w-3xl lg:max-w-[1440px] p-4 lg:p-3 pb-20 lg:pb-3">
      <div className="lg:grid lg:grid-cols-2 lg:gap-4 lg:flex-1 lg:min-h-0 space-y-4 lg:space-y-0">
        {/* Colonna Sinistra: Header, Ultimi N (mobile/portrait), Tabellone collassabile (iPad portrait), Profili & Cartelle */}
        <div className="space-y-4 lg:overflow-y-auto lg:pr-1">
          {/* Header pulito con Burger */}
          <header className="t-card flex items-center justify-between px-3.5 py-2.5">
            <div className="min-w-0">
              <h1 className="t-display truncate text-lg font-bold">{state?.roomName || roomName}</h1>
              <p className="text-[11px] opacity-70">
                In palio: <strong style={{ color: 'var(--accent)' }}>{state?.currentPrize || '...'}</strong> •{' '}
                {connected ? 'Live' : 'Offline'}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowPlayerPortraitBoard((v) => !v)}
                className="t-btn-secondary hidden md:flex lg:hidden items-center gap-1.5 px-2.5 py-2 text-xs"
              >
                <Grid3X3 size={14} />
                {showPlayerPortraitBoard ? 'Nascondi tabellone' : 'Mostra tabellone'}
              </button>
              <button onClick={() => setMenuOpen(true)} className="t-btn-secondary p-2" aria-label="Menu">
                <Menu size={18} />
              </button>
            </div>
          </header>

          {/* Ultimi N numeri compatti (mobile & iPad portrait; su iPad landscape sta nella colonna destra) */}
          {state && lastNumbersCount > 0 && (
            <div className="t-card flex lg:hidden items-center justify-between px-4 py-2.5">
              <span className="text-xs font-bold uppercase opacity-70">Ultimi {lastNumbersCount} usciti</span>
              <div className="flex gap-1.5">
                {lastDrawnDisplay.length === 0 && <span className="text-xs opacity-50">—</span>}
                {lastDrawnDisplay.map((n, i) => (
                  <span
                    key={`${n}-${i}`}
                    className="t-display flex h-9 w-9 items-center justify-center rounded-full text-base font-bold"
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

          {/* Tabellone collassabile su iPad verticale */}
          {state && showPlayerPortraitBoard && (
            <div className="t-card hidden md:block lg:hidden p-3">
              <Board drawnNumbers={state.drawnNumbers} />
            </div>
          )}

      {/* Call to action se non ci sono ancora nomi */}
      {players.length === 0 ? (
        <div className="t-card space-y-4 p-6 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full" style={{ backgroundColor: 'var(--highlight)', color: 'var(--highlight-text)' }}>
            <UserPlus size={28} />
          </div>
          <div>
            <h2 className="t-display text-2xl font-bold">Ciao! Come ti chiami?</h2>
            <p className="mt-1 text-sm opacity-75">
              Scrivi il tuo nome per iniziare a caricare le tue cartelle. Potrai aggiungere anche altri nomi (es. figli o familiari).
            </p>
          </div>
          <div className="flex gap-2">
            <input
              type="text"
              value={newPlayerName}
              onChange={(e) => setNewPlayerName(e.target.value)}
              placeholder="Il tuo nome..."
              className="flex-1 rounded border px-3 py-2.5 text-sm"
              style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface-alt)', color: 'var(--text)' }}
              onKeyDown={(e) => e.key === 'Enter' && addPlayer()}
            />
            <button onClick={addPlayer} className="t-btn-primary px-5 py-2.5 text-sm">
              Inizia
            </button>
          </div>
        </div>
      ) : (
        <>
          {/* Lista profili con cartelle impilate (Accordion) */}
          {players.map((player) => (
            <section key={player.id} className="t-card space-y-3 p-4">
              <div className="flex items-center justify-between gap-2">
                {editingPlayerId === player.id ? (
                  <div className="flex flex-1 gap-1.5">
                    <input
                      type="text"
                      value={editingPlayerName}
                      onChange={(e) => setEditingPlayerName(e.target.value)}
                      className="flex-1 rounded border px-2 py-1 text-sm"
                      style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface-alt)' }}
                      autoFocus
                      onKeyDown={(e) => e.key === 'Enter' && savePlayerRename(player.id)}
                    />
                    <button onClick={() => savePlayerRename(player.id)} className="t-btn-primary px-2.5 py-1 text-xs">
                      OK
                    </button>
                  </div>
                ) : (
                  <div className="flex items-center gap-2">
                    <h3 className="t-display text-xl font-bold">{player.name}</h3>
                    {!editsLocked && (
                      <>
                        <button
                          onClick={() => { setEditingPlayerId(player.id); setEditingPlayerName(player.name); }}
                          className="opacity-50 hover:opacity-100"
                          title="Cambia nome"
                        >
                          <Pencil size={14} />
                        </button>
                        <button
                          onClick={() => deletePlayer(player.id, player.name)}
                          className="opacity-50 hover:opacity-100"
                          title="Elimina giocatore"
                        >
                          <Trash2 size={14} />
                        </button>
                      </>
                    )}
                  </div>
                )}

                {!editsLocked && (
                  <button
                    onClick={() => setAddingCardFor(player.id)}
                    className="t-btn-secondary flex items-center gap-1 px-2.5 py-1.5 text-xs"
                  >
                    <Plus size={14} /> Cartella
                  </button>
                )}
              </div>

              {addingCardFor === player.id && (
                <CardEditor
                  defaultLabel={`Cartella #${player.cards.length + 1}`}
                  onSave={(card) => addCardToPlayer(player.id, card)}
                  onCancel={() => setAddingCardFor(null)}
                />
              )}

              {player.cards.length === 0 && addingCardFor !== player.id && (
                <div className="space-y-2.5">
                  <p className="text-xs opacity-70">
                    {editsLocked
                      ? 'Non hai inserito nessuna cartella. Vai nel menu in alto a destra (≡) per sbloccare le modifiche e aggiungere le tue cartelle per un’esperienza più completa.'
                      : 'Nessuna cartella ancora. Premi "+ Cartella" per aggiungerla.'}
                  </p>
                  {state && (
                    <div className="grid gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          send({
                            type: 'CLAIM_PRIZE',
                            playerName: player.name,
                            cardId: `shout-${player.id}-${state.currentPrize}`,
                            cardLabel: 'In attesa di verifica',
                            prize: state.currentPrize,
                            rowIndex: null,
                            clientId,
                          });
                          vibrate(70);
                          showToast(`Hai urlato ${state.currentPrize}! Il Master è stato avvisato.`);
                        }}
                        className="t-btn-primary flex w-full items-center justify-center gap-2 py-2.5 text-sm"
                        style={{ backgroundColor: 'var(--highlight)', color: 'var(--highlight-text)' }}
                      >
                        <Bell size={16} /> URLA {state.currentPrize}!
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setManualClaimPlayer(player);
                          setManualClaimNumbers([]);
                          setManualClaimError(null);
                        }}
                        className="t-btn-secondary flex w-full items-center justify-center gap-1.5 py-2 text-xs"
                      >
                        <CheckCircle2 size={14} /> Segna numeri per verificare
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* Cartelle impilate (Accordion) */}
              <div className="space-y-2">
                {player.cards.map((card) => {
                  const isOpen = openCardIds.includes(card.id);
                  const drawnSet = state ? new Set(state.drawnNumbers) : new Set<number>();
                  const { cardLocked, lockedRows } = state
                    ? getLockedStatus(card.id, state)
                    : { cardLocked: false, lockedRows: new Set<number>() };
                  const win = state ? checkEligibleWin(card, state) : null;
                  const progress = state ? getCardProgress(card, state) : { maxRowHits: 0, totalHits: 0 };
                  const tombolaAlmostComplete =
                    Boolean(state) &&
                    state.currentPrize === 'TOMBOLA' &&
                    progress.totalHits === 13;

                  return (
                    <div
                      key={card.id}
                      className={`overflow-hidden rounded-lg border ${tombolaAlmostComplete ? 't-card-near-tombola' : ''}`}
                      style={{
                        borderColor: tombolaAlmostComplete ? 'var(--accent)' : win ? 'var(--highlight)' : 'var(--border)',
                        backgroundColor: 'var(--surface-alt)',
                        opacity: cardLocked ? 0.65 : 1,
                      }}
                    >
                      {/* Testata cliccabile della cartella */}
                      <button
                        type="button"
                        onClick={() => handleToggleCard(card.id)}
                        className="flex w-full items-center justify-between px-3 py-2.5 text-left"
                      >
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-bold">{card.label}</span>
                          {win ? (
                            <span className="rounded px-2 py-0.5 text-[10px] font-bold" style={{ backgroundColor: 'var(--highlight)', color: 'var(--highlight-text)' }}>
                              {win.prize}!
                            </span>
                          ) : tombolaAlmostComplete ? (
                            <span className="rounded px-2 py-0.5 text-[10px] font-bold" style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-text)' }}>
                              TOMBOLA: mancano 2!
                            </span>
                          ) : (
                            <span className="text-[11px] opacity-65">
                              {cardLocked ? 'Bloccata' : `${progress.totalHits}/15 estratti`}
                            </span>
                          )}
                        </div>
                        {isOpen ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                      </button>

                      {/* Griglia visibile solo quando aperta */}
                      {isOpen && (
                        <div className="space-y-2 border-t p-2.5" style={{ borderColor: 'var(--border)' }}>
                          <div className="space-y-1">
                            {card.grid.map((row, r) => (
                              <div
                                key={r}
                                className="grid grid-cols-9 gap-1"
                                style={{ opacity: lockedRows.has(r) ? 0.45 : 1 }}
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
                            ))}
                          </div>
                          {!editsLocked && (
                            <div className="flex justify-end">
                              <button
                                onClick={() => removeCard(player.id, card.id)}
                                className="text-[11px] font-semibold opacity-60 hover:opacity-100"
                              >
                                Elimina cartella
                              </button>
                            </div>
                          )}
                        </div>
                      )}

                      {/* Bottone URLA visibile anche se la cartella è chiusa! */}
                      {win && state && (
                        <div className="p-2 pt-0">
                          <button
                            onClick={() =>
                              {
                                const numbers = win.prize === 'TOMBOLA'
                                  ? card.grid.flat().filter((number): number is number =>
                                      number !== null && state.drawnNumbers.includes(number)
                                    )
                                  : card.grid[win.rowIndex ?? -1]?.filter((number): number is number =>
                                      number !== null && state.drawnNumbers.includes(number)
                                    ) || [];
                                send({
                                  type: 'CLAIM_PRIZE',
                                  playerName: player.name,
                                  cardId: card.id,
                                  cardLabel: card.label,
                                  prize: win.prize,
                                  rowIndex: win.rowIndex,
                                  numbers,
                                  clientId,
                                });
                                vibrate(70);
                              }
                            }
                            className="t-btn-primary flex w-full items-center justify-center gap-2 py-2 text-sm"
                            style={{ backgroundColor: 'var(--highlight)', color: 'var(--highlight-text)' }}
                          >
                            <Bell size={16} /> URLA {win.prize}!
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          ))}

          {/* Sezione compatta per aggiungere un altro giocatore */}
          {!editsLocked && (showAddPlayerInput ? (
            <div className="t-card flex gap-2 p-3">
              <input
                type="text"
                value={newPlayerName}
                onChange={(e) => setNewPlayerName(e.target.value)}
                placeholder="Nome altro giocatore..."
                className="flex-1 rounded border px-3 py-1.5 text-sm"
                style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface-alt)', color: 'var(--text)' }}
                autoFocus
                onKeyDown={(e) => e.key === 'Enter' && addPlayer()}
              />
              <button onClick={addPlayer} className="t-btn-primary px-3 py-1.5 text-xs">
                Aggiungi
              </button>
              <button onClick={() => setShowAddPlayerInput(false)} className="t-btn-secondary px-2 py-1.5 text-xs">
                <X size={14} />
              </button>
            </div>
          ) : (
            <button
              onClick={() => setShowAddPlayerInput(true)}
              className="t-btn-secondary flex w-full items-center justify-center gap-1.5 py-2 text-xs opacity-85"
            >
              <UserPlus size={14} /> Aggiungi un altro nome
            </button>
          ))}
        </>
      )}
        </div>

        {/* Colonna Destra (iPad landscape): Premio, Ultimi usciti e Tabellone sempre visibile */}
        <aside className="hidden lg:flex lg:flex-col lg:gap-3 lg:min-h-0">
          {state && (
            <>
              <div className="flex items-stretch gap-3 shrink-0">
                <div
                  className="t-card flex flex-col justify-center px-4 py-2.5 text-center shrink-0 min-w-[150px]"
                  style={{ backgroundColor: 'var(--highlight)', color: 'var(--highlight-text)' }}
                >
                  <span className="text-[10px] font-bold uppercase tracking-widest opacity-85">In palio</span>
                  <span className="t-display text-2xl font-bold leading-tight">{state.currentPrize}</span>
                </div>

                {lastNumbersCount > 0 && (
                  <div className="t-card flex flex-1 items-center justify-between px-4 py-2">
                    <span className="text-xs font-bold uppercase opacity-70">Ultimi {lastNumbersCount}</span>
                    <div className="flex gap-1.5">
                      {lastDrawnDisplay.length === 0 && <span className="text-xs opacity-50">—</span>}
                      {lastDrawnDisplay.map((n, i) => (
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
              </div>

              <div className="t-card flex-1 min-h-0 p-3 overflow-hidden">
                <Board drawnNumbers={state.drawnNumbers} fullHeight />
              </div>
            </>
          )}
        </aside>
      </div>

      {/* Sidebar Menu Giocatore */}
      <Drawer open={menuOpen} onClose={() => setMenuOpen(false)} title="Menu Giocatore">
        <button
          onClick={() => { setMenuOpen(false); setShowBoardModal(true); }}
          className="t-btn-primary flex w-full items-center justify-center gap-2 py-2.5 text-sm"
        >
          <Grid3X3 size={16} /> Vedi Tabellone Completo
        </button>

        <div className="space-y-2 border-t pt-4" style={{ borderColor: 'var(--border)' }}>
          <span className="text-xs font-bold uppercase tracking-wider opacity-70">Feedback</span>
          <button
            onClick={() => setHapticsEnabledState((enabled) => !enabled)}
            className="t-btn-secondary flex w-full items-center justify-between px-3 py-2.5 text-xs"
          >
            <span>Vibrazione telefono</span>
            <span className="font-bold" style={{ color: hapticsEnabled ? 'var(--highlight)' : 'var(--text-muted)' }}>
              {hapticsEnabled ? 'ON' : 'OFF'}
            </span>
          </button>
          <button
            onClick={() => setSoundEnabledState((enabled) => !enabled)}
            className="t-btn-secondary flex w-full items-center justify-between px-3 py-2.5 text-xs"
          >
            <span>Effetti sonori</span>
            <span className="font-bold" style={{ color: soundEnabled ? 'var(--highlight)' : 'var(--text-muted)' }}>
              {soundEnabled ? 'ON' : 'OFF'}
            </span>
          </button>
        </div>

        {/* Flag blocco modifiche */}
        <div className="space-y-2 border-t pt-4" style={{ borderColor: 'var(--border)' }}>
          <span className="text-xs font-bold uppercase tracking-wider opacity-70">Sicurezza</span>
          <button
            onClick={() => setEditsLocked((v) => !v)}
            className="t-btn-secondary flex w-full items-center justify-between px-3 py-2.5 text-xs"
          >
            <span className="flex items-center gap-2">
              {editsLocked ? <Lock size={14} /> : <Unlock size={14} />}
              {editsLocked ? 'Modifiche bloccate' : 'Modifiche abilitate'}
            </span>
            <span className="font-bold" style={{ color: editsLocked ? 'var(--accent)' : 'var(--highlight)' }}>
              {editsLocked ? 'Sblocca' : 'Blocca'}
            </span>
          </button>
          <p className="text-[10px] opacity-65">
            Si blocca in automatico all'uscita del 1° numero per evitare errori accidentali.
          </p>
        </div>

        {/* Quantità ultimi numeri usciti (0 - 5) */}
        <div className="space-y-2 border-t pt-4" style={{ borderColor: 'var(--border)' }}>
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider opacity-70">Ultimi numeri visibili</span>
            <span className="text-xs font-bold">{lastNumbersCount === 0 ? 'Nascosto' : lastNumbersCount}</span>
          </div>
          <div className="grid grid-cols-6 gap-1">
            {[0, 1, 2, 3, 4, 5].map((cnt) => (
              <button
                key={cnt}
                onClick={() => setLastNumbersCount(cnt)}
                className="rounded border py-1.5 text-xs font-bold"
                style={{
                  borderColor: 'var(--border)',
                  backgroundColor: lastNumbersCount === cnt ? 'var(--accent)' : 'var(--surface-alt)',
                  color: lastNumbersCount === cnt ? 'var(--accent-text)' : 'var(--text)',
                }}
              >
                {cnt}
              </button>
            ))}
          </div>
        </div>

        {/* Comportamento apertura cartelle */}
        <div className="space-y-2 border-t pt-4" style={{ borderColor: 'var(--border)' }}>
          <span className="text-xs font-bold uppercase tracking-wider opacity-70">Cartelle</span>
          <button
            onClick={() => setAutoCollapseCards((v) => !v)}
            className="t-btn-secondary flex w-full items-center justify-between px-3 py-2 text-xs"
          >
            <span>Chiudi le altre all'apertura</span>
            <span className="font-bold" style={{ color: autoCollapseCards ? 'var(--highlight)' : 'var(--text-muted)' }}>
              {autoCollapseCards ? 'SÌ' : 'NO'}
            </span>
          </button>
        </div>

        <div className="border-t pt-4" style={{ borderColor: 'var(--border)' }}>
          <ThemeSwitcher
            theme={playerTheme}
            colorMode={playerColorMode}
            onChangeTheme={setPlayerTheme}
            onChangeColorMode={setPlayerColorMode}
          />
        </div>

        <button
          onClick={() => { setMenuOpen(false); setScreen('home'); }}
          className="t-btn-secondary flex w-full items-center gap-2 px-3 py-2.5 text-sm"
        >
          <Home size={16} /> Torna alla Home
        </button>
      </Drawer>

      {/* Modale Verifica manuale per Giocatore senza cartelle */}
      {manualClaimPlayer && state && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-3">
          <div className="t-card flex max-h-[92vh] w-full max-w-md flex-col gap-3 p-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="t-display text-lg font-bold">Verifica {state.currentPrize}</h3>
                <p className="text-xs opacity-70">
                  {manualClaimPlayer.name} — {manualClaimNumbers.length}/{verifyRequiredCount} numeri
                </p>
              </div>
              <button
                onClick={() => {
                  setManualClaimPlayer(null);
                  setManualClaimNumbers([]);
                  setManualClaimError(null);
                }}
                className="t-btn-secondary p-1.5"
              >
                <X size={18} />
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 min-h-[30px]">
              {manualClaimNumbers.length === 0 && (
                <span className="text-[11px] opacity-60">
                  Inserisci col tastierino i numeri della tua vincita...
                </span>
              )}
              {manualClaimNumbers.map((num) => (
                <button
                  key={num}
                  type="button"
                  onClick={() => setManualClaimNumbers((prev) => prev.filter((x) => x !== num))}
                  className="t-display flex h-7 items-center gap-1 rounded-full px-2.5 text-xs font-bold"
                  style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-text)' }}
                >
                  {num} <X size={10} />
                </button>
              ))}
              {manualClaimNumbers.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setManualClaimNumbers([]);
                    setManualClaimError(null);
                  }}
                  className="ml-auto text-[11px] font-semibold opacity-60 hover:opacity-100"
                >
                  Svuota
                </button>
              )}
            </div>

            {manualClaimError && (
              <p className="text-xs font-bold" style={{ color: 'var(--accent)' }}>
                {manualClaimError}
              </p>
            )}

            <div className="min-h-0 flex-1 overflow-y-auto">
              <NumberKeypad
                drawnNumbers={[]}
                onSubmitNumber={(n) => {
                  setManualClaimError(null);
                  if (!state.drawnNumbers.includes(n)) {
                    setManualClaimError(`Il ${n} NON è ancora uscito!`);
                    return;
                  }
                  if (manualClaimNumbers.includes(n)) {
                    setManualClaimError(`Il ${n} è già stato inserito.`);
                    return;
                  }
                  if (manualClaimNumbers.length >= verifyRequiredCount) {
                    setManualClaimError(`Hai già inserito ${verifyRequiredCount} numeri per ${state.currentPrize}.`);
                    return;
                  }
                  setManualClaimNumbers((prev) => [...prev, n]);
                }}
              />
            </div>

            <button
              type="button"
              disabled={manualClaimNumbers.length !== verifyRequiredCount}
              onClick={() => {
                const sorted = [...manualClaimNumbers].sort((a, b) => a - b);
                send({
                  type: 'CLAIM_PRIZE',
                  playerName: manualClaimPlayer.name,
                  cardId: `manual-${manualClaimPlayer.id}-${sorted.join('-')}`,
                  cardLabel: `Verifica: ${sorted.join(', ')}`,
                  prize: state.currentPrize,
                  rowIndex: null,
                  numbers: sorted,
                  clientId,
                });
                vibrate(70);
                setManualClaimPlayer(null);
                setManualClaimNumbers([]);
                setManualClaimError(null);
                showToast(`Richiesta ${state.currentPrize} inviata al Master!`);
              }}
              className="t-btn-primary flex w-full items-center justify-center gap-2 py-2.5 text-sm disabled:opacity-40"
              style={{ backgroundColor: 'var(--highlight)', color: 'var(--highlight-text)' }}
            >
              <Bell size={16} /> Invia {state.currentPrize} al Master
            </button>
          </div>
        </div>
      )}

      {/* Modale Tabellone Completo per Giocatore */}
      {showBoardModal && state && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-3">
          <div className="t-card flex max-h-[90vh] w-full max-w-lg flex-col gap-3 p-4">
            <div className="flex items-center justify-between">
              <h3 className="t-display text-lg font-bold">Tabellone (1–90)</h3>
              <button onClick={() => setShowBoardModal(false)} className="t-btn-secondary p-1.5">
                <X size={18} />
              </button>
            </div>
            <div className="overflow-y-auto">
              <Board drawnNumbers={state.drawnNumbers} />
            </div>
          </div>
        </div>
      )}

      {toast && (
        <div className="fixed bottom-4 left-1/2 -translate-x-1/2 rounded-full px-4 py-2 text-xs font-bold shadow-lg" style={{ backgroundColor: 'var(--highlight)', color: 'var(--highlight-text)' }}>
          {toast}
        </div>
      )}
    </div>
  );
}
