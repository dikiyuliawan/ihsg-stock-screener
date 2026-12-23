import { describe, expect, it } from "vitest";
import { Candle, StockMeta } from "@/lib/types";
import {
  getIdxTickSize,
  roundIdxPrice,
  stepIdxTicks,
} from "@/lib/engine/idxTick";
import { resampleCandlesToHtf } from "@/lib/market/yahoo";
import { precomputeIndicators } from "@/lib/engine/indicators";
import { analyzeVolumeAtBar } from "@/lib/engine/volumeAnalysis";
import { detectElliottWaveAtBar } from "@/lib/engine/elliottWave";
import { evaluateIdxCandidateAtBar } from "@/lib/engine/setupClassifier";
import { analyzeIdxStock } from "@/lib/engine/probability";

const DAY_SEC = 86400;
const BASE_TIME = 1704067200; // 2024-01-01 00:00:00 UTC (Monday)

function makeSeriesFromCloses(
  closes: number[],
  volumes?: number[],
  spreadPct = 0.015
): Candle[] {
  return closes.map((close, idx) => {
    const prev = idx > 0 ? closes[idx - 1] : close;
    const open = prev;
    const high = Math.max(open, close) * (1 + spreadPct * 0.5);
    const low = Math.min(open, close) * (1 - spreadPct * 0.5);
    return {
      time: BASE_TIME + idx * DAY_SEC,
      open,
      high,
      low,
      close,
      volume: volumes ? volumes[idx] : 10_000_000,
    };
  });
}

function interpolateSegment(start: number, end: number, steps: number): number[] {
  const out: number[] = [];
  for (let i = 1; i <= steps; i++) {
    out.push(start + ((end - start) * i) / steps);
  }
  return out;
}

describe("IDX Fraksi Harga (idxTick)", () => {
  it("returns official BEI tick sizes across all price brackets", () => {
    expect(getIdxTickSize(150)).toBe(1);
    expect(getIdxTickSize(199)).toBe(1);
    expect(getIdxTickSize(200)).toBe(2);
    expect(getIdxTickSize(498)).toBe(2);
    expect(getIdxTickSize(500)).toBe(5);
    expect(getIdxTickSize(1995)).toBe(5);
    expect(getIdxTickSize(2000)).toBe(10);
    expect(getIdxTickSize(4990)).toBe(10);
    expect(getIdxTickSize(5000)).toBe(25);
    expect(getIdxTickSize(9450)).toBe(25);
  });

  it("rounds prices cleanly in nearest, floor, and ceil modes", () => {
    expect(roundIdxPrice(9463, "nearest")).toBe(9475);
    expect(roundIdxPrice(9463, "floor")).toBe(9450);
    expect(roundIdxPrice(9463, "ceil")).toBe(9475);
    expect(roundIdxPrice(1233, "floor")).toBe(1230);
    expect(roundIdxPrice(499, "floor")).toBe(498);
  });

  it("steps across bracket boundaries cleanly", () => {
    expect(stepIdxTicks(500, -1)).toBe(498);
    expect(stepIdxTicks(2000, -1)).toBe(1995);
    expect(stepIdxTicks(5000, -1)).toBe(4990);
    expect(stepIdxTicks(498, 1)).toBe(500);
  });
});

describe("HTF Resampler (1d -> 1w)", () => {
  it("aggregates daily bars into accurate weekly OHLCV", () => {
    // 5 days in week 1 (Mon-Fri) + 5 days in week 2
    const candles: Candle[] = [
      { time: BASE_TIME + 0 * DAY_SEC, open: 1000, high: 1050, low: 990, close: 1020, volume: 100 },
      { time: BASE_TIME + 1 * DAY_SEC, open: 1020, high: 1080, low: 1010, close: 1070, volume: 200 },
      { time: BASE_TIME + 2 * DAY_SEC, open: 1070, high: 1090, low: 1040, close: 1060, volume: 150 },
      { time: BASE_TIME + 7 * DAY_SEC, open: 1060, high: 1120, low: 1050, close: 1110, volume: 300 },
      { time: BASE_TIME + 8 * DAY_SEC, open: 1110, high: 1150, low: 1100, close: 1140, volume: 250 },
    ];

    const weekly = resampleCandlesToHtf(candles, "1d");
    expect(weekly).toHaveLength(2);
    expect(weekly[0].open).toBe(1000);
    expect(weekly[0].high).toBe(1090);
    expect(weekly[0].low).toBe(990);
    expect(weekly[0].close).toBe(1060);
    expect(weekly[0].volume).toBe(450);

    expect(weekly[1].open).toBe(1060);
    expect(weekly[1].high).toBe(1150);
    expect(weekly[1].low).toBe(1050);
    expect(weekly[1].close).toBe(1140);
    expect(weekly[1].volume).toBe(550);
  });
});

describe("Volume Analyzer", () => {
  it("detects VOLUME_BREAKOUT on strong green volume surge", () => {
    const closes = [...Array(30).fill(1000), 1060];
    const volumes = [...Array(30).fill(5_000_000), 15_000_000];
    const candles = makeSeriesFromCloses(closes, volumes);
    candles[30] = {
      ...candles[30],
      open: 1005,
      low: 1000,
      high: 1065,
      close: 1060,
      volume: 15_000_000,
    };

    const ind = precomputeIndicators(candles);
    const vol = analyzeVolumeAtBar(candles, ind, 30, "1d");
    expect(vol.volumeSignal).toBe("VOLUME_BREAKOUT");
    expect(vol.rvol).toBeGreaterThanOrEqual(2.5);
  });

  it("detects DISTRIBUSI on high-volume red breakdown", () => {
    const closes = [
      ...interpolateSegment(1200, 1100, 29),
      1020,
    ];
    const volumes = [...Array(29).fill(5_000_000), 14_000_000];
    const candles = makeSeriesFromCloses(closes, volumes);
    candles[29] = {
      ...candles[29],
      open: 1100,
      high: 1105,
      low: 1015,
      close: 1020,
      volume: 14_000_000,
    };

    const ind = precomputeIndicators(candles);
    const vol = analyzeVolumeAtBar(candles, ind, 29, "1d");
    expect(vol.volumeSignal).toBe("DISTRIBUSI");
  });

  it("detects DRY_UP_PULLBACK when volume dries up on slight pullback", () => {
    const closes = [
      ...interpolateSegment(1000, 1200, 28),
      1190,
      1180,
    ];
    const volumes = [
      ...Array(28).fill(8_000_000),
      4_500_000,
      3_200_000,
    ];
    const candles = makeSeriesFromCloses(closes, volumes);
    candles[29] = {
      ...candles[29],
      open: 1190,
      high: 1195,
      low: 1175,
      close: 1180,
      volume: 3_200_000,
    };

    const ind = precomputeIndicators(candles);
    const vol = analyzeVolumeAtBar(candles, ind, 29, "1d");
    expect(vol.volumeSignal).toBe("DRY_UP_PULLBACK");
    expect(vol.rvol).toBeLessThan(0.8);
  });
});

describe("Algorithmic Elliott Wave Detector", () => {
  it("detects Wave 2 pullback on healthy ~50% retracement of Wave 1", () => {
    // Base/down -> 0(1000) -> 1(1400) -> 2(1200, 50% retrace)
    const closes = [
      ...interpolateSegment(1150, 1000, 20), // into 0
      ...interpolateSegment(1000, 1400, 20), // Wave 1
      ...interpolateSegment(1400, 1200, 12), // Wave 2 pullback (50%)
    ];
    const candles = makeSeriesFromCloses(closes, undefined, 0.01);
    const ind = precomputeIndicators(candles);
    const wave = detectElliottWaveAtBar(candles, ind.atr14, candles.length - 1, "1d");

    expect(wave.phase).toBe("WAVE_2");
    expect(wave.entryQuality).toBe("PRIME");
    expect(wave.fibRetracementPct).toBeGreaterThan(35);
    expect(wave.fibRetracementPct).toBeLessThan(65);
    expect(wave.projectedTarget).toBeGreaterThan(1400);
  });

  it("detects Wave 3 impulse breakout above Wave 1 high", () => {
    const closes = [
      ...interpolateSegment(1150, 1000, 18), // into 0
      ...interpolateSegment(1000, 1300, 18), // Wave 1
      ...interpolateSegment(1300, 1150, 12), // Wave 2 (50%)
      ...interpolateSegment(1150, 1520, 16), // Wave 3 breakout above 1300
    ];
    const candles = makeSeriesFromCloses(closes, undefined, 0.01);
    const ind = precomputeIndicators(candles);
    const wave = detectElliottWaveAtBar(candles, ind.atr14, candles.length - 1, "1d");

    expect(wave.phase).toBe("WAVE_3");
    expect(wave.pivots.length).toBeGreaterThanOrEqual(4);
    expect(wave.projectedTarget).toBeGreaterThan(1500);
  });

  it("detects Wave 4 non-overlapping consolidation above Wave 1 peak", () => {
    const closes = [
      ...interpolateSegment(1150, 1000, 15), // into 0
      ...interpolateSegment(1000, 1250, 15), // Wave 1 (peak 1250)
      ...interpolateSegment(1250, 1125, 10), // Wave 2
      ...interpolateSegment(1125, 1600, 18), // Wave 3 (peak 1600)
      ...interpolateSegment(1600, 1420, 10), // Wave 4 (~38% retrace, stays > 1250)
    ];
    const candles = makeSeriesFromCloses(closes, undefined, 0.01);
    const ind = precomputeIndicators(candles);
    const wave = detectElliottWaveAtBar(candles, ind.atr14, candles.length - 1, "1d");

    expect(wave.phase).toBe("WAVE_4");
    expect(wave.entryQuality).toBe("GOOD");
  });

  it("detects corrective Wave C after A-B-C lower high & lower low", () => {
    const closes = [
      ...interpolateSegment(1000, 1600, 20), // Peak 0 at 1600
      ...interpolateSegment(1600, 1300, 14), // Wave A drop (-300)
      ...interpolateSegment(1300, 1450, 10), // Wave B lower-high bounce (50%)
      ...interpolateSegment(1450, 1150, 14), // Wave C drop (-300 = 100% of A)
    ];
    const candles = makeSeriesFromCloses(closes, undefined, 0.01);
    const ind = precomputeIndicators(candles);
    const wave = detectElliottWaveAtBar(candles, ind.atr14, candles.length - 1, "1d");

    expect(wave.phase).toBe("WAVE_C");
  });
});

describe("IDX Setup Classifier & Full Pipeline", () => {
  it("classifies VOLUME_BREAKOUT and snaps all prices to valid BEI ticks", () => {
    // Realistic uptrend -> oscillating consolidation box (2350-2420) -> high-volume breakout to 2470
    const box: number[] = [];
    for (let k = 0; k < 24; k++) {
      box.push(2385 + (k % 2 === 0 ? 25 : -25));
    }
    const closes = [
      ...interpolateSegment(2150, 2380, 40),
      ...box,
      2470,
    ];
    const volumes = [
      ...Array(closes.length - 1).fill(8_000_000),
      22_000_000,
    ];
    const candles = makeSeriesFromCloses(closes, volumes, 0.02);
    const last = candles.length - 1;
    candles[last] = {
      ...candles[last],
      open: 2400,
      low: 2390,
      high: 2480,
      close: 2470,
      volume: 22_000_000,
    };

    const ind = precomputeIndicators(candles);
    const cand = evaluateIdxCandidateAtBar(candles, ind, last, "BULLISH", "1d", 4.2);

    expect(cand.strategy).toBe("VOLUME_BREAKOUT");
    expect(cand.action).toBe("BUY");
    // Verify valid BEI tick size (2000-5000 => step 10)
    expect(cand.entryIdeal % getIdxTickSize(cand.entryIdeal)).toBe(0);
    expect(cand.stopLoss % getIdxTickSize(cand.stopLoss)).toBe(0);
    expect(cand.tp1.price % getIdxTickSize(cand.tp1.price)).toBe(0);
    expect(cand.tp2.price % getIdxTickSize(cand.tp2.price)).toBe(0);
    expect(cand.stopLoss).toBeLessThan(cand.entryIdeal);
    expect(cand.tp1.price).toBeGreaterThan(cand.entryIdeal);
  });

  it("classifies BUY_ON_WEAKNESS on healthy dry-up pullback near support", () => {
    const closes = [
      ...interpolateSegment(1000, 1250, 45),
      ...interpolateSegment(1250, 1170, 8), // healthy pullback toward EMA50/support
    ];
    const volumes = [
      ...Array(45).fill(10_000_000),
      ...Array(8).fill(4_500_000), // volume dry-up
    ];
    const candles = makeSeriesFromCloses(closes, volumes, 0.018);
    const last = candles.length - 1;
    candles[last] = {
      ...candles[last],
      open: 1185,
      high: 1190,
      low: 1150,
      close: 1170,
      volume: 4_000_000,
    };

    const ind = precomputeIndicators(candles);
    const cand = evaluateIdxCandidateAtBar(candles, ind, last, "BULLISH", "1d", 1.5);

    expect(cand.strategy).toBe("BUY_ON_WEAKNESS");
    expect(["BUY", "WATCHLIST"]).toContain(cand.action);
    expect(cand.entryIdeal % getIdxTickSize(cand.entryIdeal)).toBe(0);
    expect(cand.stopLoss % getIdxTickSize(cand.stopLoss)).toBe(0);
  });

  it("runs complete analyzeIdxStock pipeline with walk-forward probability calibration", () => {
    // 180-bar oscillating uptrend so walk-forward finds historical setups
    const closes: number[] = [];
    let p = 5000;
    for (let i = 0; i < 180; i++) {
      const cycle = Math.sin(i / 6) * 180;
      p = 5000 + i * 12 + cycle;
      closes.push(roundIdxPrice(p, "nearest"));
    }
    const candles = makeSeriesFromCloses(closes, undefined, 0.02);
    const htfCandles = resampleCandlesToHtf(candles, "1d");

    const meta: StockMeta = {
      ticker: "BBCA",
      yahooSymbol: "BBCA.JK",
      name: "Bank Central Asia Tbk",
      sector: "Perbankan",
      groups: ["LQ45"],
    };

    const { setup } = analyzeIdxStock({
      meta,
      candles,
      htfCandles,
      ihsgCandles: candles,
      timeframe: "1d",
      regularMarketPrice: closes[closes.length - 1],
      previousClose: closes[closes.length - 2],
      dayHigh: candles[candles.length - 1].high,
      dayLow: candles[candles.length - 1].low,
    });

    expect(setup.ticker).toBe("BBCA");
    expect(setup.score.total).toBeGreaterThanOrEqual(0);
    expect(setup.score.total).toBeLessThanOrEqual(100);
    expect(setup.probability.tp1Prob).toBeGreaterThanOrEqual(24);
    expect(setup.probability.tp1Prob).toBeLessThanOrEqual(76);
    expect(Number.isFinite(setup.probability.expectedValueR)).toBe(true);
    expect(setup.stopLoss.price % getIdxTickSize(setup.stopLoss.price)).toBe(0);
    expect(setup.takeProfits.tp1.price).toBeLessThan(setup.takeProfits.tp2.price);
    expect(setup.takeProfits.tp2.price).toBeLessThan(setup.takeProfits.tp3.price);
  });
});
