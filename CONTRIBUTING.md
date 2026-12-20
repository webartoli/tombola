# Contributing & Technical Guide

Questa guida raccoglie tutte le informazioni tecniche per sviluppatori e contributori: architettura, sviluppo locale, build, variabili d'ambiente e deploy automatico su Cloudflare.

## 1. Architettura
Il progetto è un monorepo composto da due cartelle, deployate come **unico Cloudflare Worker** con **Workers Static Assets** sul **piano gratuito di Cloudflare**:

```text
tombola-pwa/
├── worker/      # Cloudflare Worker + Durable Objects + WebSockets + config Wrangler
├── frontend/    # React + Vite + Tailwind CSS + vite-plugin-pwa (servito via Static Assets)
└── .github/     # GitHub Actions per deploy automatico
```

- **Frontend (`frontend/`):** Single Page Application compilata in `frontend/dist/` e servita come asset statici dallo stesso Worker (`not_found_handling = "single-page-application"`). Gestisce Service Worker, manifest PWA per iOS/Android, `Screen Wake Lock API` e OCR lato client tramite `tesseract.js`.
- **Backend (`worker/`):** Intercetta `/api/*`, `/ws/*` e `/health` (`run_worker_first`). Ogni partita è un'istanza isolata di un **Durable Object** (`GameRoom`, con storage SQLite per il piano Free), identificata dal nome normalizzato della partita. Gestisce stato persistente, token segreto del Master, PIN opzionale di recupero e broadcast **WebSocket** a bassa latenza.
- **TV Pairing:** Ogni schermata TV apre una sessione dedicata `__tv__<sessionId>` in ascolto su WebSocket. Può essere associata sia via QR Code (`POST /api/tv/:sessionId/pair`) sia inserendo manualmente il nome della partita dalla TV stessa.

## 2. Requisiti locali
- Node.js >= 20
- npm >= 10
- Account Cloudflare (per `wrangler deploy`)

## 3. Avvio in locale
1. **Worker (terminale 1):**
   ```bash
   cd worker
   npm install
   npx wrangler dev
   ```
   Espone di default `http://localhost:8787` (HTTP) e `ws://localhost:8787` (WebSocket).

2. **Frontend (terminale 2):**
   ```bash
   cd frontend
   npm install
   npm run dev
   ```
   Il dev server di Vite fa proxy automatico di `/api`, `/ws` e `/health` verso `http://localhost:8787`.

## 4. Variabili d'ambiente (`frontend/.env`, opzionali)
In produzione frontend e backend condividono la stessa origin, quindi non serve alcuna variabile. Per puntare a un backend diverso puoi impostare:
```env
VITE_API_URL=http://localhost:8787
VITE_WS_URL=ws://localhost:8787
```

## 5. Deploy su Cloudflare
**Manuale:**
```bash
cd frontend && npm run build
cd ../worker && npx wrangler deploy
```

**Automatico con GitHub Actions:**
Il workflow `.github/workflows/deploy.yml` effettua build del frontend e deploy del Worker (con Static Assets e Durable Objects) ad ogni push su `main`.

Secrets richiesti su GitHub (*Settings → Secrets and variables → Actions*):
- **Secrets:** `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`

## 6. Protocollo WebSocket (`GameRoom`)
- Client → Server:
  - `CLAIM_PRIZE` (giocatore: invia richiesta di vincita)
  - `DRAW_NUMBER`, `UNDO_LAST`, `RECTIFY_NUMBER` (master)
  - `SET_PRIZE`, `SET_LOCK_MODE`, `SET_BOARD_THEME` (master)
  - `APPROVE_CLAIMS`, `REJECT_CLAIM`, `RESET_GAME` (master)
- Server → Client:
  - `STATE_SYNC`: invia l'intero oggetto `GameState` aggiornato
  - `NUMBER_DRAWN`, `NEW_CLAIM`, `WINNER_ANNOUNCED`, `TV_PAIRED`, `ERROR`

## 7. Linee guida UX & Design System
- Tutti i temi (`nonna`, `circolo`, `minimal`) e modalità (`light`, `dark`) sono definiti tramite CSS custom properties in `frontend/src/index.css`.
- La vista TV è vincolata a `100vh x 100vw` con `overflow: hidden` (nessuno scroll).
- La vista Master usa un tastierino numerico custom con auto-salvataggio a 2 cifre per ridurre lo scroll su smartphone.
- La vista Giocatore impila le cartelle come accordion e relega tabellone completo e temi nel burger menu.
