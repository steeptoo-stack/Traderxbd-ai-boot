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
- `extension/` — Chrome Manifest V3 extension (`manifest.json`, `background.js`, `content.js`, `popup.html`, `popup.js`, `logo.jpg`)
- `vercel.json` / `render.yaml` — Deployment configurations for Vercel and Render

---

## Chrome Extension Installation (Load Unpacked)

1. Sign in to the TraderXBD web dashboard and open **Chrome Extension**.
2. Click **Download Extension (.zip)** and extract it (or point directly to the `extension/` directory in this repository).
3. Open `chrome://extensions` in Google Chrome and enable **Developer mode**.
4. Click **Load unpacked** and select the extracted `extension` folder.
5. Click the **TraderXBD – AI BOT** icon in your Chrome toolbar, paste your **Dashboard Backend URL** and your personal **Extension Sync Key**, and click **Save Connection**.
6. Open your Quotex trading chart. Drag the glowing TraderXBD logo anywhere on screen and click it to scan the open chart.

---

## Deployment Guide

### 1. GitHub
Push the repository to GitHub (`.env` and `node_modules` are excluded via `.gitignore`).

### 2. PostgreSQL Database
Provision a PostgreSQL instance (Cloud SQL, Render PostgreSQL, or Supabase/Neon) and configure `SQL_HOST`, `SQL_USER`, `SQL_PASSWORD`, `SQL_DB_NAME`, `SQL_ADMIN_USER`, and `SQL_ADMIN_PASSWORD`. Push the Drizzle schema:
```bash
npx drizzle-kit push --config=src/db/drizzle.config.ts
```

### 3. Backend on Render
Use `render.yaml` or create a Render Web Service:
- **Build Command**: `npm install && npm run build`
- **Start Command**: `NODE_ENV=production node server.ts`
- **Environment Variables**: `GEMINI_API_KEY`, `SQL_HOST`, `SQL_USER`, `SQL_PASSWORD`, `SQL_DB_NAME`, `APP_URL`

### 4. Frontend on Vercel
Update the backend destination URL in `vercel.json` to your Render service URL and deploy the repository on Vercel (`npm run build`, output directory `dist`).

---

## Security & Responsible Use

- Never collects Quotex login credentials, passwords, or payment details.
- Never bypasses browser permissions (`activeTab` screen capture runs only on explicit user click).
- Never clicks Quotex trade buttons or executes financial trades automatically.
- All Gemini API keys remain strictly on the backend (`process.env.GEMINI_API_KEY`).
- Signals are analytical estimates only and never guarantee future candle direction.
