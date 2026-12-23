import { NextRequest, NextResponse } from "next/server";
import {
  ChartOverlayPoint,
  StockDetailResponse,
  Timeframe,
} from "@/lib/types";
import { normalizeIdxTicker, resolveStockMeta } from "@/lib/market/universe";
import {
  fetchIhsgContext,
  fetchYahooChart,
  resampleCandlesToHtf,
} from "@/lib/market/yahoo";
import { analyzeIdxStock } from "@/lib/engine/probability";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

const VALID_TIMEFRAMES = new Set<Timeframe>(["1h", "1d", "1w"]);

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ ticker: string }> }
) {
  try {
    const { ticker: rawTicker } = await context.params;
    const ticker = normalizeIdxTicker(rawTicker);

    if (!ticker || ticker.length < 3 || ticker.length > 6) {
      return NextResponse.json(
        { error: "Kode saham BEI tidak valid (contoh: BBCA, BBRI, BREN, PANI)." },
        { status: 400 }
      );
    }

    const { searchParams } = new URL(request.url);
    const tfParam = (searchParams.get("timeframe") ?? "1d") as Timeframe;
    const timeframe: Timeframe = VALID_TIMEFRAMES.has(tfParam) ? tfParam : "1d";

    const yahooSymbol = `${ticker}.JK`;
    const [chart, ihsgCtx] = await Promise.all([
      fetchYahooChart(yahooSymbol, timeframe),
      fetchIhsgContext(timeframe),
    ]);

    const meta = resolveStockMeta(ticker, chart.longName ?? undefined);
    const htfCandles = resampleCandlesToHtf(chart.candles, timeframe);

    const { setup, indicators } = analyzeIdxStock({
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

    const sliceCount = 180;
    const startIdx = Math.max(0, chart.candles.length - sliceCount);
    const visibleCandles = chart.candles.slice(startIdx);

    const ema20Series: ChartOverlayPoint[] = [];
    const ema50Series: ChartOverlayPoint[] = [];

    for (let i = startIdx; i < chart.candles.length; i++) {
      const t = chart.candles[i].time;
      if (Number.isFinite(indicators.ema20[i])) {
        ema20Series.push({ time: t, value: Math.round(indicators.ema20[i]) });
      }
      if (Number.isFinite(indicators.ema50[i])) {
        ema50Series.push({ time: t, value: Math.round(indicators.ema50[i]) });
      }
    }

    const payload: StockDetailResponse = {
      setup,
      candles: visibleCandles,
      ema20Series,
      ema50Series,
      marketPulse: ihsgCtx.pulse,
    };

    return NextResponse.json(payload, {
      headers: {
        "Cache-Control": "public, s-maxage=45, stale-while-revalidate=90",
      },
    });
  } catch (err) {
    const message =
      err instanceof Error
        ? err.message
        : "Emiten tidak ditemukan atau data pasar belum tersedia.";
    return NextResponse.json({ error: message }, { status: 404 });
  }
}
