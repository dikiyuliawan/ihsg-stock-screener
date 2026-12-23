# IHSG Technical Stock Scanner

A clean, minimalist technical stock scanner built specifically for the **Indonesia Stock Exchange (IDX / BEI)**. It scans curated **LQ45 & popular liquid stocks** (plus on-demand lookup for any `.JK` ticker) to surface actionable **Swing (`1D`)**, **Intraday (`1H`)**, and **Position (`1W`)** long-only equity setups—complete with **Buy on Weakness (BOW)**, **Buy on Breakout (BOB)**, **Volume & Money Flow**, **Algorithmic Elliott Wave**, **IDX Tick Size compliance**, and an **IDR Lot Risk Calculator**.

---

## Features

- **Multi-Strategy IDX Screener (Long-Only)**
  - **Buy on Weakness (BOW):** Identifies healthy pullbacks toward structural support, EMA50, or Fibonacci retracement zones (38.2%–61.8%), prioritizing dry-up volume or bullish reversal candlesticks.
  - **Buy on Breakout (BOB):** Filters resistance breakouts (20-bar high) backed by volume expansion (`RVOL >= 1.45x`), positive OBV flow, and strong candle closes while avoiding overextended moves and Wave B traps.
  - **Trend Pullback (BOP):** Detects pullbacks to EMA20/VWAP value zones within confirmed uptrends aligned with Higher Timeframe (HTF) bias.
  - **Early Reversal:** Highlights stocks reclaiming EMA20 from accumulation bases with improving MACD histogram and Up/Down volume ratios.
- **Volume & Money Flow Analysis**
  - Computes **RVOL** (Relative Volume vs. 20-bar average), **OBV Trend**, **MFI (14)**, **10-bar Up/Down Volume Ratio**, and **Average Transaction Value (IDR)** to flag accumulation, dry-up pullbacks, breakout surges, or distribution risk.
- **Algorithmic Elliott Wave & Fibonacci Estimator**
  - Strictly causal **ATR-adaptive ZigZag** engine that validates classic Elliott impulse (`Wave 1–5`) and corrective (`Wave A–C`) structures with Fibonacci ratios and invalidation levels.
  - Toggleable **ZigZag & Wave Pivot markers (`0–5` / `A–C`)** rendered directly on the interactive candlestick chart.
- **IHSG (`^JKSE`) Market Pulse & Relative Strength**
  - Displays live composite index status (`Bullish` / `Sideways` / `Bearish`) in the header and calculates each stock's 20-bar **Relative Strength vs. IHSG**.
- **Official IDX Mechanics**
  - Automatic snapping of all Entry, Stop Loss, TP1/TP2/TP3, and Invalidation levels to official **BEI Price Fractions (Fraksi Harga)**:
    - `< Rp 200` → `Rp 1`
    - `Rp 200 – < Rp 500` → `Rp 2`
    - `Rp 500 – < Rp 2,000` → `Rp 5`
    - `Rp 2,000 – < Rp 5,000` → `Rp 10`
    - `≥ Rp 5,000` → `Rp 25`
  - **IDR Lot & Risk Calculator** using standard `1 Lot = 100 shares` and estimated Indonesian brokerage fees (`0.15%` buy / `0.25%` sell).
- **Walk-Forward Probability Calibration**
  - Runs a strictly causal historical walk-forward backtest per stock and applies Bayesian Beta-Binomial shrinkage to estimate TP1/TP2 probabilities, Profit Factor, and Expected Value (`EV` in `R`).
- **Radar Konglomerasi IDX & Smart Money / KSEI (via Panggil.net — Rp0)**
  - **Radar Rotasi Konglomerasi:** Mengelompokkan emiten ke 12 grup konglomerasi besar BEI (Barito, Salim, Adaro, Agung Sedayu, Djarum, Astra, Sinar Mas, Bakrie, Hapsoro, Emtek, Harita, BUMN) untuk mendeteksi *Group Rally*, *Akumulasi Grup*, saham *Leader*, dan kandidat *Laggard / Sympathy Play*.
  - **Smart Money, KSEI & Fundamental (`idx.ownership`, `idx.shareholders`, `idx.conglomerates`, `idx.financials`):** Menampilkan grafik tren porsi asing 13 bulan, daftar pemegang saham >1% (KSEI) beserta perubahan `pp`, relasi saham satu grup, serta ringkasan pertumbuhan YoY & margin.
  - **Strict Rp0 Guardrail & Cache:** Semua pemanggilan Panggil.net mengirim `X-Max-Charge-Idr: 0` + `Idempotency-Key` dan di-cache lokal (24 jam – 7 hari) agar hemat kuota gratis.
- **On-Demand Custom Ticker Analysis**
  - Search any 4-letter IDX stock code outside the preset universe (e.g., `WIFI`, `SILO`, `BFIN`) to fetch `.JK` data and generate a full technical + Elliott Wave plan on the fly.

---

## Tech Stack

- **Framework:** Next.js 15 (App Router) + React 19 + TypeScript 5.8
- **Styling:** Tailwind CSS v4 (Minimalist Light Fintech UI)
- **Charting:** TradingView `lightweight-charts` v4 (Candlestick + Volume Histogram + EMA 20/50 + Elliott Wave ZigZag overlay)
- **Market Data:** Yahoo Finance v8 Chart API (`.JK` tickers & `^JKSE`) with `query1`/`query2` failover, in-memory TTL caching, and local HTF resampling (`1H → 1D`, `1D → 1W`, `1W → 1M`) to cut external requests by 50%
- **Testing:** Vitest

---

## Getting Started

### Prerequisites

- Node.js `20+`
- npm `10+`

### Installation & Local Development

```bash
git clone <your-repo-url>
cd ihsg-stock-scanner
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

### Scripts

```bash
npm run dev        # Start local development server
npm run build      # Create optimized production build
npm run start      # Start production server
npm test           # Run Vitest unit test suite
npm run test:watch # Run tests in watch mode
```

---

## API Endpoints

| Endpoint | Description |
| :--- | :--- |
| `GET /api/scan?timeframe=1d&universe=all` | Scans the selected universe (`all`, `lq45`, `popular`) on `1h`, `1d`, or `1w` timeframe and returns ranked `StockSetup[]`, summary counts, and IHSG market pulse. |
| `GET /api/stock/[ticker]?timeframe=1d` | Returns full technical analysis, Elliott Wave pivots, OHLCV candles, and EMA overlays for any valid IDX ticker (e.g., `BBCA`, `BREN`, `WIFI`). |
| `GET /api/idx/intel/[ticker]` | Returns Conglomerate mapping, 13-month Foreign Ownership (`idx.ownership`), >1% KSEI Shareholders (`idx.shareholders`), and optional YoY Financials (`idx.financials`) via Panggil.net (`X-Max-Charge-Idr: 0`) with 24h–7d caching and local fallback. |
| `GET /api/idx/status` | Reports whether `PANGGIL_KEY` is configured on the server without exposing credentials. |

### Optional Environment Variables (Panggil.net IDX Intelligence)

Copy `.env.example` to `.env.local` and set your Panggil.net live API key to unlock live KSEI ownership, >1% shareholders, and YoY financials (all free Rp0 IDX endpoints):

```bash
PANGGIL_KEY=pg_live_your_key_here
PANGGIL_BASE_URL=https://panggil.net
```

---

## Deployment (Vercel)

This project is ready for zero-config deployment on **Vercel**:

1. Push this repository to GitHub/GitLab/Bitbucket.
2. Import the repository in the Vercel dashboard.
3. Keep default Next.js build settings (`npm run build`). No environment variables or API keys are required.
4. Both API routes export `maxDuration` and cache headers (`s-maxage` + `stale-while-revalidate`) for fast serverless responses.

---

## Project Structure

```text
src/
├── app/
│   ├── api/
│   │   ├── scan/route.ts          # Universe scanner endpoint
│   │   └── stock/[ticker]/route.ts # Single & custom ticker detail endpoint
│   ├── globals.css
│   ├── layout.tsx
│   └── page.tsx
├── components/
│   ├── HeaderBar.tsx              # Header with IHSG Market Pulse & controls
│   ├── ScreenerWorkspace.tsx      # Main screener list, filters & custom lookup
│   ├── StockDetailPanel.tsx       # Wave/Volume insights, 4-box plan & scores
│   ├── StockChart.tsx             # Lightweight Charts + Volume + Elliott Wave
│   └── LotRiskCalculator.tsx      # IDR position sizing & lot calculator
└── lib/
    ├── engine/
    │   ├── idxTick.ts             # Official IDX price fraction rules
    │   ├── indicators.ts          # EMA, RSI, MACD, ADX, ATR, OBV, MFI, RS
    │   ├── volumeAnalysis.ts      # RVOL, Accumulation, Dry-up, Distribution
    │   ├── elliottWave.ts         # ATR-adaptive ZigZag & Wave/Fib detector
    │   ├── setupClassifier.ts     # BOW, BOB, Pullback, Reversal classifier
    │   ├── probability.ts         # Causal walk-forward backtest & calibration
    │   └── __tests__/engine.test.ts
    ├── market/
    │   ├── universe.ts            # Curated LQ45 + Popular IDX stock metadata
    │   └── yahoo.ts               # Yahoo Finance v8 client & HTF resampler
    ├── format.ts                  # IDR & trade-plan text formatters
    └── types.ts                   # Shared TypeScript interfaces
```

---

## Disclaimer

All technical signals, algorithmic Elliott Wave estimates, and historical walk-forward backtests provided by this application are for **educational and research purposes only** and do not constitute financial advice or a recommendation to buy or sell securities. Market data from Yahoo Finance may be delayed (~15 minutes during IDX trading hours). Always apply disciplined risk management.
