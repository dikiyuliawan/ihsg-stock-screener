import { Candle, MarketPulse, Timeframe } from "@/lib/types";
import { calcEMA, roundNum } from "@/lib/engine/indicators";

const YAHOO_HOSTS = [
  "https://query1.finance.yahoo.com",
  "https://query2.finance.yahoo.com",
];

const USER_AGENT =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

const REQUEST_TIMEOUT_MS = 8500;

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

const memoryCache = new Map<string, CacheEntry<unknown>>();

function getCached<T>(key: string): T | null {
  const entry = memoryCache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    memoryCache.delete(key);
    return null;
  }
  return entry.value as T;
}

function setCached<T>(key: string, value: T, ttlMs: number): void {
  memoryCache.set(key, { value, expiresAt: Date.now() + ttlMs });
}

function getCacheTtlMs(tf: Timeframe): number {
  switch (tf) {
    case "1h":
      return 60 * 1000;
    case "1d":
      return 180 * 1000;
    case "1w":
      return 300 * 1000;
  }
}

function getYahooParams(tf: Timeframe): { interval: string; range: string } {
  switch (tf) {
    case "1h":
      return { interval: "1h", range: "60d" };
    case "1d":
      return { interval: "1d", range: "2y" };
    case "1w":
      return { interval: "1wk", range: "5y" };
  }
}

interface YahooChartResponse {
  chart?: {
    result?: Array<{
      meta?: {
        symbol?: string;
        longName?: string;
        shortName?: string;
        regularMarketPrice?: number;
        chartPreviousClose?: number;
        previousClose?: number;
        regularMarketDayHigh?: number;
        regularMarketDayLow?: number;
      };
      timestamp?: number[];
      indicators?: {
        quote?: Array<{
          open?: Array<number | null>;
          high?: Array<number | null>;
          low?: Array<number | null>;
          close?: Array<number | null>;
          volume?: Array<number | null>;
        }>;
      };
    }>;
    error?: { code?: string; description?: string } | null;
  };
}

export interface YahooChartResult {
  symbol: string;
  longName: string | null;
  regularMarketPrice: number;
  previousClose: number;
  dayHigh: number;
  dayLow: number;
  candles: Candle[];
}

async function fetchYahooJson(pathAndQuery: string): Promise<YahooChartResponse> {
  let lastError: Error | null = null;

  for (let attempt = 0; attempt < YAHOO_HOSTS.length; attempt++) {
    const host = YAHOO_HOSTS[attempt];
    const url = `${host}${pathAndQuery}`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

    try {
      const res = await fetch(url, {
        signal: controller.signal,
        headers: {
          Accept: "application/json",
          "User-Agent": USER_AGENT,
          "Accept-Language": "en-US,en;q=0.9",
        },
        cache: "no-store",
      });

      if (!res.ok) {
        throw new Error(`Yahoo HTTP ${res.status} for ${pathAndQuery}`);
      }

      const json = (await res.json()) as YahooChartResponse;
      if (json.chart?.error) {
        throw new Error(
          json.chart.error.description || json.chart.error.code || "Yahoo chart error"
        );
      }
      return json;
    } catch (err) {
      lastError = err instanceof Error ? err : new Error("Yahoo request failed");
    } finally {
      clearTimeout(timer);
    }
  }

  throw lastError ?? new Error("Gagal mengambil data pasar dari Yahoo Finance.");
}

export async function fetchYahooChart(
  yahooSymbol: string,
  timeframe: Timeframe
): Promise<YahooChartResult> {
  const cacheKey = `yf:${yahooSymbol}:${timeframe}`;
  const cached = getCached<YahooChartResult>(cacheKey);
  if (cached) return cached;

  const { interval, range } = getYahooParams(timeframe);
  const path = `/v8/finance/chart/${encodeURIComponent(
    yahooSymbol
  )}?interval=${interval}&range=${range}&includePrePost=false`;

  const json = await fetchYahooJson(path);
  const result = json.chart?.result?.[0];
  if (!result || !result.timestamp || !result.indicators?.quote?.[0]) {
    throw new Error(`Data candlestick tidak ditemukan untuk ${yahooSymbol}.`);
  }

  const timestamps = result.timestamp;
  const quote = result.indicators.quote[0];
  const opens = quote.open ?? [];
  const highs = quote.high ?? [];
  const lows = quote.low ?? [];
  const closes = quote.close ?? [];
  const volumes = quote.volume ?? [];

  const dedup = new Map<number, Candle>();
  for (let i = 0; i < timestamps.length; i++) {
    const t = timestamps[i];
    const o = opens[i];
    const h = highs[i];
    const l = lows[i];
    const c = closes[i];
    const v = volumes[i] ?? 0;

    if (
      typeof t !== "number" ||
      typeof o !== "number" ||
      typeof h !== "number" ||
      typeof l !== "number" ||
      typeof c !== "number" ||
      !Number.isFinite(o) ||
      !Number.isFinite(h) ||
      !Number.isFinite(l) ||
      !Number.isFinite(c) ||
      c <= 0 ||
      h <= 0 ||
      l <= 0
    ) {
      continue;
    }

    dedup.set(t, {
      time: t,
      open: o,
      high: Math.max(h, o, c),
      low: Math.min(l, o, c),
      close: c,
      volume: typeof v === "number" && Number.isFinite(v) && v >= 0 ? v : 0,
    });
  }

  const candles = Array.from(dedup.values()).sort((a, b) => a.time - b.time);
  if (candles.length < 30) {
    throw new Error(`Histori candle ${yahooSymbol} terlalu pendek (${candles.length} bar).`);
  }

  const lastBar = candles[candles.length - 1];
  const prevBar = candles[candles.length - 2];
  const meta = result.meta ?? {};

  const regularMarketPrice =
    typeof meta.regularMarketPrice === "number" && meta.regularMarketPrice > 0
      ? meta.regularMarketPrice
      : lastBar.close;

  // Use previous bar close for accurate daily change on daily/weekly timeframe
  const previousClose =
    timeframe === "1d" && prevBar
      ? prevBar.close
      : typeof meta.previousClose === "number" && meta.previousClose > 0
      ? meta.previousClose
      : prevBar
      ? prevBar.close
      : lastBar.open;

  const dayHigh =
    typeof meta.regularMarketDayHigh === "number" && meta.regularMarketDayHigh > 0
      ? meta.regularMarketDayHigh
      : lastBar.high;

  const dayLow =
    typeof meta.regularMarketDayLow === "number" && meta.regularMarketDayLow > 0
      ? meta.regularMarketDayLow
      : lastBar.low;

  const parsed: YahooChartResult = {
    symbol: yahooSymbol,
    longName: meta.longName || meta.shortName || null,
    regularMarketPrice,
    previousClose,
    dayHigh,
    dayLow,
    candles,
  };

  setCached(cacheKey, parsed, getCacheTtlMs(timeframe));
  return parsed;
}

/**
 * Resamples LTF candles into Higher Timeframe (HTF) locally:
 * - 1h -> 1d (WIB trading date bucket, UTC+7)
 * - 1d -> 1w (ISO Monday week bucket in WIB)
 * - 1w -> 1mo (YYYY-MM bucket in WIB)
 * Saves 50% of external API calls and keeps LTF/HTF timestamps synchronized.
 */
export function resampleCandlesToHtf(
  candles: Candle[],
  timeframe: Timeframe
): Candle[] {
  if (candles.length === 0) return [];

  const WIB_OFFSET_SEC = 7 * 3600;
  const buckets = new Map<string, Candle>();
  const order: string[] = [];

  for (const c of candles) {
    const wibDate = new Date((c.time + WIB_OFFSET_SEC) * 1000);
    const y = wibDate.getUTCFullYear();
    const m = wibDate.getUTCMonth();
    const d = wibDate.getUTCDate();

    let key: string;
    if (timeframe === "1h") {
      key = `${y}-${m}-${d}`;
    } else if (timeframe === "1d") {
      // Monday-start ISO week key
      const dayOfWeek = (wibDate.getUTCDay() + 6) % 7; // Mon=0..Sun=6
      const monday = new Date(Date.UTC(y, m, d - dayOfWeek));
      key = `${monday.getUTCFullYear()}-${monday.getUTCMonth()}-${monday.getUTCDate()}`;
    } else {
      key = `${y}-${m}`;
    }

    const existing = buckets.get(key);
    if (!existing) {
      buckets.set(key, { ...c });
      order.push(key);
    } else {
      existing.high = Math.max(existing.high, c.high);
      existing.low = Math.min(existing.low, c.low);
      existing.close = c.close;
      existing.volume += c.volume;
      // Keep the latest bar timestamp so causal HTF lookup matches bar closure
      existing.time = c.time;
    }
  }

  return order.map((k) => buckets.get(k)!);
}

export async function fetchIhsgContext(timeframe: Timeframe): Promise<{
  pulse: MarketPulse | null;
  candles: Candle[];
}> {
  try {
    // Always fetch daily IHSG for macro pulse, plus requested timeframe for RS comparison
    const [dailyChart, tfChart] = await Promise.all([
      fetchYahooChart("^JKSE", "1d"),
      timeframe === "1d"
        ? Promise.resolve(null)
        : fetchYahooChart("^JKSE", timeframe).catch(() => null),
    ]);

    const dailyCandles = dailyChart.candles;
    const closes = dailyCandles.map((c) => c.close);
    const ema20Arr = calcEMA(closes, 20);
    const ema50Arr = calcEMA(closes, 50);
    const lastIdx = dailyCandles.length - 1;

    const price = dailyChart.regularMarketPrice;
    const prev = dailyChart.previousClose || price;
    const changePct = prev > 0 ? roundNum(((price - prev) / prev) * 100, 2) : 0;

    const ema20 = Number.isFinite(ema20Arr[lastIdx]) ? ema20Arr[lastIdx] : price;
    const ema50 = Number.isFinite(ema50Arr[lastIdx]) ? ema50Arr[lastIdx] : price;

    let regime: "BULLISH" | "SIDEWAYS" | "BEARISH" = "SIDEWAYS";
    if (price > ema20 && ema20 > ema50) {
      regime = "BULLISH";
    } else if (price < ema20 && ema20 < ema50) {
      regime = "BEARISH";
    }

    const pulse: MarketPulse = {
      symbol: "^JKSE",
      name: "IHSG",
      price: roundNum(price, 2),
      changePct,
      regime,
      ema20: roundNum(ema20, 2),
      ema50: roundNum(ema50, 2),
      updatedAt: Date.now(),
    };

    return {
      pulse,
      candles: tfChart ? tfChart.candles : dailyCandles,
    };
  } catch {
    return { pulse: null, candles: [] };
  }
}
