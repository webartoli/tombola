# Tombola Online PWA — Specifiche Tecniche e Funzionali (`SPECS.md`)

> **Scopo del documento:** Fornire a un agente AI o a uno sviluppatore tutte le informazioni di contesto, architettura, regole di dominio, contratti API/WebSocket e backlog necessari per continuare lo sviluppo, il debugging e il deploy della **Tombola Online PWA**.

---

## 1. Obiettivo e Vincoli del Progetto
* **Applicazione:** Unico sito internet installabile come **PWA** (iOS/Android/Desktop).
* **Costo di hosting:** Minimo possibile (**0 €/mese**) sfruttando il piano gratuito di **Cloudflare** (Pages + Workers + Durable Objects + WebSockets). Il dominio è già disponibile e gestito su Cloudflare; OVH non viene usato per il runtime.
* **Real-time:** WebSocket bidirezionali gestiti da Durable Objects (una stanza isolata per partita + un canale effimero per il pairing della TV).
* **Always-On:** Screen Wake Lock API attiva durante la partita sia su TV che su dispositivi mobili/tablet.

---

## 2. Architettura del Repository

```text
tombola-pwa/
├── README.md
├── SPECS.md                     # Questo file
├── worker/                      # Backend Cloudflare Worker + Durable Object
│   ├── package.json
│   ├── tsconfig.json
│   ├── wrangler.toml            # Binding Durable Object: GAME_ROOMS -> GameRoom
│   └── src/
│       ├── index.ts             # Routing HTTP + Upgrade WebSocket + CORS
│       ├── GameRoom.ts          # Logica persistente della stanza e channel TV pairing
│       └── types.ts             # Tipi di dominio lato backend
└── frontend/                    # Frontend React + Vite + Tailwind + vite-plugin-pwa
    ├── package.json
    ├── vite.config.ts           # Configurazione PWA e Service Worker
    ├── tailwind.config.js
    ├── postcss.config.js
    ├── tsconfig.json
    ├── index.html               # Font Google: Fraunces, DM Sans, JetBrains Mono, Inter
    ├── .env.example             # VITE_API_URL, VITE_WS_URL
    ├── public/icon.svg
    └── src/
        ├── main.tsx
        ├── App.tsx              # Vista Home, Master, Player e TV
        ├── index.css            # Variabili CSS per i 3 temi (Chiaro & Scuro)
        ├── types.ts             # Tipi di dominio lato frontend
        ├── lib/
        │   ├── config.ts        # API_URL, WS_URL, clientId, isDesktopOrTv()
        │   └── tombolaLogic.ts  # Validazione schedine, blocchi riga/scheda, calcolo premi
        ├── hooks/
        │   ├── useGameSocket.ts # WebSocket con riconnessione automatica
        │   └── useWakeLock.ts   # Screen Wake Lock API
        └── components/
            ├── Board.tsx        # Tabellone 1–90 (compatto, standard, interattivo)
            ├── CardEditor.tsx   # Inserimento manuale 3x9 + OCR Tesseract.js gratuito
            ├── ThemeSwitcher.tsx# Switcher 3 temi + Light/Dark
            └── TvPairing.tsx    # Schermata QR Code per pairing TV
```

---

## 3. Regole di Dominio e Flussi Funzionali

### 3.1 Rilevamento Dispositivo
* **Mobile / Tablet (`window.innerWidth < 1024`):**
  * Chiede se **unirsi a una partita esistente** o **crearne una nuova**.
  * Se si crea una nuova partita, chiede un nome univoco: se non esiste già una stanza attiva con quel nome normalizzato, la crea e assegna al creatore il `masterToken` (salvato in `localStorage`).
* **Desktop / TV (`window.innerWidth >= 1024`):**
  * Mostra la schermata `TvPairing` con un **QR Code** (`?pairTv=<sessionId>`).
  * Qualsiasi giocatore o il Master già connesso a una partita scansiona il QR Code dal telefono, invia `POST /api/tv/:sessionId/pair` con `{ roomName }` e la TV passa automaticamente alla vista **Tabellone 1–90 + Ultimi 3 numeri usciti**.

### 3.2 Ruolo Master e Resilienza
* **Azioni consentite (richiedono `masterToken`):**
  * Estrarre / segnare numeri (1–90) da input numerico o cliccando sul tabellone.
  * Annullare l'ultimo numero estratto (`UNDO_LAST`).
  * Rettificare un numero errato (`RECTIFY_NUMBER`: sostituisce o rimuove).
  * Impostare il premio corrente: `AMBO`, `TERNO`, `QUATERNA`, `CINQUINA`, `TOMBOLA`.
  * Scegliere la regola di blocco: `RIGHE` (solo la riga vincente) oppure `SCHEDA` (intera scheda).
  * Gestire le richieste **"Urla [Premio]!"**: confermare la vincita a **uno o più giocatori (ex aequo)** oppure rifiutare.
  * Impostare il **tema del tabellone TV** (`SET_BOARD_THEME`).
  * Avviare una nuova manche (`RESET_GAME`).
* **Resilienza:** `masterToken` è persistito in `localStorage`. In aggiunta, il Master può impostare un **PIN opzionale** alla creazione per ripristinare il controllo da un altro dispositivo via `POST /api/rooms/:roomName/recover-master`.

### 3.3 Partecipanti e Schedine
* **Multi-profilo:** Ogni dispositivo può gestire più nomi/profili (es. genitori che controllano le schedine dei figli minori), salvati in `localStorage` (`tombola_players_v1`).
* **Caricamento schedine:**
  * Inserimento manuale su griglia 3×9 (validazione: 15 numeri unici, 1–90, massimo 5 per riga).
  * Scansione foto gratuita lato client tramite **Tesseract.js** (`CardEditor.tsx`), che precompila la griglia lasciando all'utente il controllo e la correzione manuale prima del salvataggio.
* **Spunta automatica e Premi:**
  * Ad ogni aggiornamento dello stato (inclusa la rettifica di un numero), il client ricalcola `checkEligibleWin()`.
  * Se un premio è già stato assegnato (`state.awardedPrizes`), **non è più reclamabile**.
  * Se la schedina/riga raggiunge il premio corrente e non è bloccata, compare il pulsante **"URLA [PREMIO]!"**.

### 3.4 Regola di Blocco (Ambo → Cinquina → Tombola)
* `RIGHE`: una riga che ha vinto un premio fino alla Cinquina non può più concorrere a premi successivi fino alla Cinquina; le altre righe della stessa schedina restano valide.
* `SCHEDA`: una schedina che ha vinto un premio non può più concorrere fino alla Cinquina.
* **`TOMBOLA`:** Quando il premio corrente diventa `TOMBOLA`, tutti i blocchi vengono ignorati e **tutte le schedine tornano in gioco**.

---

## 4. Sistema di Temi (Chiaro & Scuro)
Definiti tramite attributi `data-theme` e `data-mode` su `<html>` e variabili CSS in `frontend/src/index.css`:
1. **`nonna` (Tavolo della Nonna):** Editoriale vintage, avorio/rosso lacca in chiaro; panno verde scuro/corallo/ottone in scuro.
2. **`circolo` (Circolo Bolognese / Bar Sport):** Neo-brutalismo retrò, bordi netti e font monospace (`JetBrains Mono`), alto contrasto in stile tabellone meccanico.
3. **`minimal` (Minimalismo Nordico / Ceramica):** Pulizia tattile, blu cobalto/terracotta in chiaro; antracite/ardesia in scuro.

* **Regola:** Ogni giocatore sceglie liberamente il proprio tema locale. Quando il **Master** cambia il proprio tema, invia `SET_BOARD_THEME` al Worker aggiornando automaticamente anche il **Tabellone TV**.

---

## 5. Contratti API & WebSocket (`worker/src/`)

### HTTP Endpoints
| Metodo | Path | Descrizione |
| :--- | :--- | :--- |
| `GET` | `/health` | Health check |
| `POST` | `/api/rooms/create` | Crea stanza (`name`, `pin?`, `lockMode`, `boardTheme`, `boardColorMode`). Ritorna `masterToken` o `409` se già esistente. |
| `GET` | `/api/rooms/:roomName/exists` | Verifica esistenza stanza attiva. |
| `POST` | `/api/rooms/:roomName/recover-master` | Ripristina `masterToken` tramite `{ pin }`. |
| `POST` | `/api/tv/:sessionId/pair` | Associa la TV in attesa al `roomName`. |

### WebSocket Endpoints
* `/ws/room/:roomName` — Canale real-time della partita.
* `/ws/tv/:sessionId` — Canale effimero di attesa pairing QR.

### Messaggi WebSocket (Client → Server)
* `{ type: 'CLAIM_PRIZE', playerName, cardId, cardLabel, prize, rowIndex, clientId }` (Giocatore)
* `{ type: 'DRAW_NUMBER', number, masterToken }` (Master)
* `{ type: 'UNDO_LAST', masterToken }` (Master)
* `{ type: 'RECTIFY_NUMBER', oldNumber, newNumber, masterToken }` (Master — `newNumber: 0` rimuove)
* `{ type: 'SET_PRIZE', prize, masterToken }` (Master)
* `{ type: 'SET_LOCK_MODE', lockMode, masterToken }` (Master)
* `{ type: 'SET_BOARD_THEME', theme, colorMode, masterToken }` (Master)
* `{ type: 'APPROVE_CLAIMS', claimIds, masterToken }` (Master — supporta ex aequo e auto-avanza il premio)
* `{ type: 'REJECT_CLAIM', claimId, masterToken }` (Master)
* `{ type: 'RESET_GAME', masterToken }` (Master)

### Messaggi WebSocket (Server → Client)
* `{ type: 'STATE_SYNC', state: GameState }`
* `{ type: 'NUMBER_DRAWN', number }`
* `{ type: 'NEW_CLAIM', claim: ClaimRequest }`
* `{ type: 'WINNER_ANNOUNCED', winner: WinnerRecord }`
* `{ type: 'TV_PAIRED', roomName }`
* `{ type: 'ERROR', message }`

---

## 6. Roadmap / Miglioramenti Consigliati (Per il prossimo agente)
1. **Feedback sonoro e vibrazione:** Aggiungere notifiche audio/vibrazione (`navigator.vibrate`) sul telefono del Master quando arriva un `NEW_CLAIM` e sui dispositivi dei giocatori/TV su `WINNER_ANNOUNCED`.
2. **Validazione colonne decine in `CardEditor.tsx`:** Migliorare l'editing rapido della griglia 3×9 vincolando ogni colonna alla sua decina (colonna 0: 1–9, 1: 10–19, ..., 8: 80–90).
3. **Banner di festeggiamento su mobile/TV:** Aggiungere un toast/modal animato quando arriva un `WINNER_ANNOUNCED` e permettere di visualizzare lo storico delle vincite (`state.winners`).
4. **Revoca vincita in caso di rettifica:** Nel Worker, quando `RECTIFY_NUMBER` o `UNDO_LAST` rimuove un numero, valutare un avviso al Master se ci sono vincite già confermate che potrebbero essere impattate.
5. **Cleanup stanze inattive:** Implementare un Durable Object Alarm (`state.storage.setAlarm`) per eliminare le stanze inattive dopo 24–48 ore e liberare il nome per future partite.
6. **Deploy e CORS:** Configurare le variabili d'ambiente `VITE_API_URL` e `VITE_WS_URL` su Cloudflare Pages e verificare gli origin consentiti su `worker/src/index.ts`.