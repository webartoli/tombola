# Tombola Online PWA (Cloudflare Workers + Durable Objects)

Unica web app installabile come PWA, con costi di hosting pari a **0 €** (piano gratuito di Cloudflare Pages + Workers + Durable Objects + WebSockets).

## Caratteristiche principali
- **Real-time via WebSocket** con Durable Objects (una stanza isolata per ogni partita).
- **Multi-dispositivo**:
  - **Mobile / Tablet**: Crea una nuova partita (diventi Master) oppure unisciti a una esistente.
  - **PC / TV**: Mostra un **QR Code** univoco; chiunque in partita lo scansiona per associare la TV e mostrare il tabellone 1–90 + ultimi 3 numeri estratti.
- **Resilienza Master**: Token segreto in `localStorage` + PIN a 4 cifre per riprendere il controllo in qualsiasi momento anche da un altro dispositivo.
- **Regola di blocco Ambo → Cinquina**: Il Master sceglie se bloccare la **riga** o l'intera **scheda** dopo una vincita. Con la **Tombola** tutte le schede tornano automaticamente in gioco.
- **Gestione multi-nome (es. figli/famiglia)**: Un partecipante può salvare più profili e associare le rispettive schedine 3x9.
- **Caricamento schedine gratuito**:
  - Inserimento manuale guidato su griglia 3x9 con validazione delle decine.
  - Scansione foto lato client con **Tesseract.js** (OCR gratuito, apre la griglia precompilata per verifica).
- **Flusso "Urla Ambo!"**: I giocatori inviano la richiesta al Master, che può assegnare il premio a un solo giocatore, **ex aequo** a più giocatori, o rifiutare.
- **3 Temi grafici (Chiaro & Scuro)**:
  - *Tavolo della Nonna* (Editoriale vintage avorio & feltro verde)
  - *Circolo Bolognese* (Neo-brutalismo retrò & tabellone meccanico flip-dot)
  - *Minimalismo Nordico* (Ceramica pulita & blu cobalto / ardesia)
  - Ogni giocatore sceglie il proprio tema; il Master imposta anche quello della TV/Tabellone.
- **Screen Wake Lock API**: Mantiene lo schermo sempre acceso durante la partita.

## Struttura del progetto
```text
tombola-pwa/
├── worker/      # Backend Cloudflare Worker + Durable Object
└── frontend/    # Frontend React + Vite + Tailwind + PWA
```

## Avvio in locale
1. **Backend (Worker)**
   ```bash
   cd worker
   npm install
   npx wrangler dev
   ```
2. **Frontend (PWA)**
   ```bash
   cd frontend
   npm install
   npm run dev
   ```
   Per puntare al Worker in locale o in produzione, crea `frontend/.env`:
   ```env
   VITE_WS_URL=ws://localhost:8787
   ```
   (In produzione usa `wss://tuo-worker.tuodominio.it` oppure `wss://tombola-worker.<subdomain>.workers.dev`).

## Deploy gratuito su Cloudflare
1. **Deploy Worker**:
   ```bash
   cd worker
   npx wrangler login
   npx wrangler deploy
   ```
2. **Deploy Frontend su Cloudflare Pages**:
   - Collega il repository su Cloudflare Pages (o usa `npx wrangler pages deploy dist`).
   - Build command: `npm run build`
   - Output directory: `dist`
   - Imposta la variabile d'ambiente `VITE_WS_URL` con l'URL `wss://...` del Worker.
   - Collega il tuo dominio personalizzato dal pannello DNS di Cloudflare.
