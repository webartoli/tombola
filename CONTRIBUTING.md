# Contributing & Technical Guide

Questa guida raccoglie tutte le informazioni tecniche per sviluppatori e contributori: architettura, sviluppo locale, build, variabili d'ambiente e deploy automatico su Cloudflare.

## 1. Architettura
Il progetto è un monorepo composto da due moduli indipendenti, pensati per girare interamente sul **piano gratuito di Cloudflare**:

```text
tombola-pwa/
├── worker/      # Cloudflare Worker + Durable Objects + WebSockets
├── frontend/    # React + Vite + Tailwind CSS + vite-plugin-pwa
└── .github/     # GitHub Actions per deploy automatico
```

- **Frontend (`frontend/`):** Single Page Application compilata in file statici e servita da **Cloudflare Pages**. Gestisce Service Worker, manifest PWA per iOS/Android, `Screen Wake Lock API` e OCR lato client tramite `tesseract.js`.
- **Backend (`worker/`):** Ogni partita è un'istanza isolata di un **Durable Object** (`GameRoom`), identificata dal nome normalizzato della partita. Gestisce stato persistente, token segreto del Master, PIN opzionale di recupero e broadcast **WebSocket** a bassa latenza.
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
   cp .env.example .env
   npm run dev
   ```

## 4. Variabili d'ambiente (`frontend/.env`)
```env
VITE_API_URL=http://localhost:8787
VITE_WS_URL=ws://localhost:8787
```
In produzione usa gli URL HTTPS e WSS del Worker deployato (es. `https://tombola-worker.<subdomain>.workers.dev` e `wss://tombola-worker.<subdomain>.workers.dev`).

## 5. Deploy automatico con GitHub Actions
I workflow in `.github/workflows/` effettuano il deploy ad ogni push su `main`:
- `deploy-worker.yml`: pubblica il Worker e i Durable Objects.
- `deploy-frontend.yml`: esegue la build Vite PWA e pubblica `dist/` su Cloudflare Pages.

Secrets e Variables richiesti su GitHub (*Settings → Secrets and variables → Actions*):
- **Secrets:** `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`
- **Variables:** `VITE_API_URL`, `VITE_WS_URL`, `CF_PAGES_PROJECT_NAME`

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
