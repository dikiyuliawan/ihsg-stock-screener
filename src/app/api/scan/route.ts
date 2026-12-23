import { NextRequest, NextResponse } from "next/server";
import {
  ScanResponse,
  ScanSummary,
  StockSetup,
  Timeframe,
  UniverseId,
  getHtfForTimeframe,
} from "@/lib/types";
import { getStocksForUniverse } from "@/lib/market/universe";
import {
  fetchIhsgContext,
  fetchYahooChart,
  resampleCandlesToHtf,
} from "@/lib/market/yahoo";
import { analyzeIdxStock } from "@/lib/engine/probability";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const VALID_TIMEFRAMES = new Set<Timeframe>(["1h", "1d", "1w"]);
const VALID_UNIVERSES = new Set<UniverseId>(["all", "lq45", "popular"]);

async function mapWithConcurrency<T, R>(
  items: T[],
  concurrency: number,
  fn: (item: T) => Promise<R | null>
): Promise<R[]> {
  const results: R[] = [];
  let cursor = 0;

  async function worker() {
    while (cursor < items.length) {
      const idx = cursor++;
      try {
        const res = await fn(items[idx]);
        if (res !== null) results.push(res);
      } catch {
        // Skip single failing ticker without failing the entire scan
      }
    }
  }

  const workers = Array.from(
    { length: Math.min(concurrency, items.length) },
    () => worker()
  );
  await Promise.all(workers);
  return results;
}

const ACTION_PRIORITY: Record<StockSetup["action"], number> = {
  BUY: 3,
  WATCHLIST: 2,
  WAIT: 1,
  AVOID: 0,
};

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const tfParam = (searchParams.get("timeframe") ?? "1d") as Timeframe;
    const univParam = (searchParams.get("universe") ?? "all") as UniverseId;

    const timeframe: Timeframe = VALID_TIMEFRAMES.has(tfParam) ? tfParam : "1d";
    const universe: UniverseId = VALID_UNIVERSES.has(univParam) ? univParam : "all";
    const htfTimeframe = getHtfForTimeframe(timeframe);

    const stocks = getStocksForUniverse(universe);
    const ihsgCtx = await fetchIhsgContext(timeframe);

    const setups = await mapWithConcurrency(stocks, 6, async (meta) => {
      const chart = await fetchYahooChart(meta.yahooSymbol, timeframe);
      if (chart.candles.length < 45) return null;

      const htfCandles = resampleCandlesToHtf(chart.candles, timeframe);
      const { setup } = analyzeIdxStock({
        meta,
        candles: chart.candles,
        htfCandles,
        ihsgCandles: ihsgCtx.candles,
        timeframe,
        regularMarketPrice: chart.regularMarketPrice,
        previousClose: chart.previousClose,
        dayHigh: chart.dayHigh,
        dayLow: chart.dayLow,
      });
      return setup;
    });

    if (setups.length === 0) {
      return NextResponse.json(
        {
          error:
            "Tidak dapat memuat data saham BEI dari sumber pasar saat ini. Coba beberapa saat lagi.",
        },
        { status: 502 }
      );
    }

    setups.sort((a, b) => {
      const pDiff = ACTION_PRIORITY[b.action] - ACTION_PRIORITY[a.action];
      if (pDiff !== 0) return pDiff;
      const scoreDiff = b.score.total - a.score.total;
      if (scoreDiff !== 0) return scoreDiff;
      return b.volume.avgValueIdr - a.volume.avgValueIdr;
    });

    const summary: ScanSummary = {
      scannedCount: setups.length,
      buyCount: setups.filter((s) => s.action === "BUY").length,
      watchlistCount: setups.filter((s) => s.action === "WATCHLIST").length,
      bowCount: setups.filter((s) => s.strategy === "BUY_ON_WEAKNESS").length,
      vboCount: setups.filter((s) => s.strategy === "VOLUME_BREAKOUT").length,
      pullbackCount: setups.filter((s) => s.strategy === "TREND_PULLBACK").length,
      reversalCount: setups.filter((s) => s.strategy === "EARLY_REVERSAL").length,
      waveIdealCount: setups.filter(
        (s) => s.wave.phase === "WAVE_2" || s.wave.phase === "WAVE_3"
      ).length,
    };

    const payload: ScanResponse = {
      timeframe,
      htfTimeframe,
      universe,
      marketPulse: ihsgCtx.pulse,
      summary,
      setups,
      updatedAt: Date.now(),
    };

    return NextResponse.json(payload, {
      headers: {
        "Cache-Control": "public, s-maxage=60, stale-while-revalidate=120",
      },
    });
  } catch (err) {
    const message =
      err instanceof Error
        ? err.message
        : "Terjadi kesalahan saat memindai pasar IHSG.";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
