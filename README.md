# TraderXBD – AI BOT

**Advanced Quotex Chart Analysis & Trading Signal System**

TraderXBD AI BOT is an intelligent, current-chart-only trading analysis assistant. There is **no manual market selection**—the system automatically detects and analyzes whichever Quotex chart is currently open on the user's screen via the floating Manifest V3 Chrome Extension or explicit browser tab capture.

---

## Core Capabilities

- **Automatic Current Chart Detection**: Captures the active visible chart only upon explicit user click, identifies asset name, detects **OTC vs Regular** market mode, reads visible timeframe, separates completed candles from the live forming candle, and warns if clarity is low.
- **Dedicated OTC Market Analysis Mode**: Treats OTC charts independently without substituting regular interbank Forex data or behavior.
- **20-Strategy Confluence Engine**: Evaluates Support & Resistance, Supply & Demand Zones, Breakout & Retest, False Breakout Detection, Trend Following, Price Action, Candlestick Patterns, Engulfing, Pin Bar, Hammer/Shooting Star, Doji, Inside Bar, Liquidity Sweeps, EMA 9/21/50, RSI, MACD, Bollinger Bands, Multi-Timeframe Confirmation, Momentum Analysis, and Combined AI Confluence.
- **Strict Trade Filter**: Automatically outputs `WAIT` when strategies conflict, sideways compression lacks confirmation, or confidence falls below the configured threshold.
- **Honest Performance Tracking**: Distinguishes between Average AI Confidence, Historically Measured Prediction Accuracy, and Actual Verified Winning Percentage using PostgreSQL persistence and manual trade outcome confirmation (`Trade Taken`, `Not Taken`, `Prediction Correct`, `Prediction Incorrect`).

---

## Folder Structure

- `server.ts` — Express + WebSocket (`/ws`) + Vite full-stack server with Gemini Vision analysis and `/api/extension/download` ZIP exporter
- `src/services/chartAnalyzer.ts` — `@google/genai` multimodal chart vision engine, 20-strategy evaluator, and strict trade filter
- `src/db/` — PostgreSQL Drizzle ORM schema (`schema.ts`), lazy connection pool (`index.ts`), and repositories (`users.ts`, `signals.ts`)
- `src/components/` — React + TypeScript + Tailwind CSS terminal UI (`CandlestickChart`, `SignalDetailPanel`, `LiveScannerCard`, `StrategyEngineView`, `TradingHistoryTable`, `AccuracyPerformanceView`, `ExtensionView`, `SettingsView`)
- `extension/` — Chrome Manifest V3 extension (`manifest.json`, `background.js`, `content.js`, `dashboard-bridge.js`, `popup.html`, `popup.js`, `logo.jpg`, `icon16.png`, `icon48.png`, `icon128.png`)
- `vercel.json` / `render.yaml` — Deployment configurations for Vercel and Render

---

## Chrome Extension Installation (Desktop Load Unpacked)

> **Platform Compatibility Note:** Standard **Android Chrome** and iOS mobile browsers do **not** support desktop Chrome Extensions (`chrome://extensions` / Load Unpacked). The floating Chrome Extension requires a desktop Chromium browser (Google Chrome, Brave, Microsoft Edge, or Opera on Windows, macOS, or Linux). Mobile users can use the TraderXBD Web Terminal directly in their browser to analyze uploaded or pasted chart screenshots.

1. Sign in to the TraderXBD web dashboard and open **Chrome Extension**.
2. Click **Download Extension (.zip)** and extract all files into a dedicated folder on your computer (or select the `extension/` folder directly from this repository).
3. Open desktop Chrome and navigate to `chrome://extensions`, then enable **Developer mode**.
4. Click **Load unpacked** and select the extracted folder containing `manifest.json`.
5. Refresh your TraderXBD Web Dashboard tab and click **One-Click Pair Extension** (or open the extension popup from the Chrome toolbar, verify your Backend URL and Extension Sync Key, and click **Save & Verify**).
6. Open your live Quotex trading chart. Drag the glowing TraderXBD logo anywhere on screen and click it (or click **Scan Active Quotex Tab** in the popup) to analyze the open chart.

---

## Deployment Guide

### 1. GitHub
Push the repository to GitHub (`.env*`, `node_modules/`, `dist/`, and private key files are excluded via `.gitignore`).

### 2. PostgreSQL Database
Provision a PostgreSQL instance (Cloud SQL, Render PostgreSQL, or Supabase/Neon) and configure `SQL_HOST`, `SQL_USER`, `SQL_PASSWORD`, `SQL_DB_NAME`, `SQL_ADMIN_USER`, and `SQL_ADMIN_PASSWORD`. Push the Drizzle schema:
```bash
npx drizzle-kit push --config=src/db/drizzle.config.ts
```

### 3. Firebase Authentication Configuration
1. **Authorized Domains**: When deploying to Vercel, Render, or a custom domain (or running locally on `localhost`), open **Firebase Console → Authentication → Settings → Authorized domains** and add your deployment hostname (e.g., `your-app.vercel.app`, `localhost`) so Sign-In and verification links succeed without `auth/unauthorized-domain`.
2. **Sign-in Providers**: Under **Firebase Console → Authentication → Sign-in method**, ensure **Email/Password** (with Email link optional) and **Google** are both **Enabled**.
3. **Prevent Duplicate Accounts**: Under **Firebase Console → Authentication → Settings → User account linking**, keep **Link accounts that use the same email** ("One account per email address") enabled so existing Google accounts cannot be duplicated.

### 4. Super Admin Panel (`/admin`) Environment Variables
Generate a scrypt password hash locally and configure `ADMIN_USERNAME` and `ADMIN_PASSWORD_HASH` as server-side secrets (never commit passwords or hashes to GitHub):
```bash
node -e "const c=require('crypto');const p='YOUR_STRONG_PASSWORD';const s=c.randomBytes(16).toString('hex');console.log('scrypt$'+s+'$'+c.scryptSync(p,s,64).toString('hex'))"
```

### 5. Backend on Render
Use `render.yaml` or create a Render Web Service:
- **Build Command**: `npm install && npm run build`
- **Start Command**: `NODE_ENV=production node server.ts`
- **Environment Variables**: `GEMINI_API_KEY`, `SQL_HOST`, `SQL_USER`, `SQL_PASSWORD`, `SQL_DB_NAME`, `APP_URL`, `FRONTEND_URL`, `ADMIN_USERNAME`, `ADMIN_PASSWORD_HASH`

### 6. Frontend on Vercel
Update the backend destination URL in `vercel.json` to your Render service URL and deploy the repository on Vercel (`npm run build`, output directory `dist`).

---

## Security & Responsible Use

- Never collects Quotex login credentials, passwords, or payment details.
- Never bypasses browser permissions (`activeTab` / explicit user click screen capture only).
- Never clicks Quotex trade buttons or executes financial trades automatically.
- All Gemini API keys and database credentials remain strictly on the backend (`process.env`).
- Signals are analytical estimates only and never guarantee future candle direction.
