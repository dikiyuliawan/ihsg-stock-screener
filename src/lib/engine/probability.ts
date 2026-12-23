import {
  Candle,
  ConfidenceLevel,
  ProbabilityMetrics,
  StockMeta,
  StockSetup,
  Timeframe,
  getHtfForTimeframe,
} from "@/lib/types";
import {
  calcEMA,
  calcRelativeStrengthVsIhsg,
  precomputeIndicators,
  PrecomputedIndicators,
  roundNum,
} from "@/lib/engine/indicators";
import { roundIdxPrice } from "@/lib/engine/idxTick";
import {
  CandidateIdxSetup,
  determineHtfBiasAtTime,
  evaluateIdxCandidateAtBar,
  HtfBias,
} from "@/lib/engine/setupClassifier";

interface BacktestStats {
  sampleSize: number;
  winsTp1: number;
  winsTp2: number;
  grossProfitR: number;
  grossLossR: number;
}

/**
 * Strictly causal walk-forward backtest (Long-Only IDX equities).
 * Evaluates historical BUY/WATCHLIST candidates bar-by-bar with realistic limit fill
 * and conservative SL-first tie breaking when both SL & TP touch in the same bar.
 */
export function runWalkForwardBacktest(
  candles: Candle[],
  ind: PrecomputedIndicators,
  htfCandles: Candle[],
  htfEma20: number[],
  htfEma50: number[],
  timeframe: Timeframe
): BacktestStats {
  const stats: BacktestStats = {
    sampleSize: 0,
    winsTp1: 0,
    winsTp2: 0,
    grossProfitR: 0,
    grossLossR: 0,
  };

  const len = candles.length;
  if (len < 90) return stats;

  const startBar = Math.max(55, len - 240);
  const endBar = len - 10;
  const maxFillWaitBars = 5;
  const maxHoldBars = timeframe === "1h" ? 35 : timeframe === "1d" ? 30 : 20;
  const cooldownBars = 4;

  let nextAllowedBar = startBar;

  for (let i = startBar; i <= endBar; i++) {
    if (i < nextAllowedBar) continue;

    const htfBias = determineHtfBiasAtTime(
      htfCandles,
      htfEma20,
      htfEma50,
      candles[i].time
    );

    const cand = evaluateIdxCandidateAtBar(candles, ind, i, htfBias, timeframe, null);
    if (cand.action !== "BUY" && cand.action !== "WATCHLIST") continue;

    // 1. Simulate entry fill
    let fillBar = -1;
    if (cand.entryType === "BREAKOUT_BUY") {
      fillBar = i + 1;
    } else {
      for (let f = i + 1; f <= Math.min(i + maxFillWaitBars, len - 2); f++) {
        const bar = candles[f];
        if (bar.close < cand.invalidationPrice || bar.high >= cand.tp1.price) {
          break;
        }
        if (bar.low <= cand.entryZoneHigh && bar.high >= cand.entryZoneLow) {
          fillBar = f;
          break;
        }
      }
    }

    if (fillBar === -1) continue;

    // 2. Simulate outcome forward
    let hitTp1 = false;
    let hitTp2 = false;
    let hitSl = false;
    let resolved = false;

    const holdEnd = Math.min(fillBar + maxHoldBars, len - 1);
    for (let j = fillBar + 1; j <= holdEnd; j++) {
      const bar = candles[j];
      // Conservative: check SL first if both touched on same candle
      if (bar.low <= cand.stopLoss) {
        hitSl = true;
        resolved = true;
        break;
      }
      if (!hitTp1 && bar.high >= cand.tp1.price) {
        hitTp1 = true;
      }
      if (bar.high >= cand.tp2.price) {
        hitTp2 = true;
        resolved = true;
        break;
      }
    }

    stats.sampleSize += 1;
    if (hitTp1) stats.winsTp1 += 1;
    if (hitTp2) stats.winsTp2 += 1;

    let realizedR = 0;
    if (hitTp2) {
      realizedR = 0.5 * cand.tp1.rr + 0.5 * cand.tp2.rr;
    } else if (hitTp1 && hitSl) {
      realizedR = 0.5 * cand.tp1.rr - 0.5 * 1.0;
    } else if (hitTp1 && !resolved) {
      realizedR = 0.5 * cand.tp1.rr;
    } else if (hitSl) {
      realizedR = -1.0;
    } else {
      const exitClose = candles[holdEnd].close;
      const risk = Math.max(cand.entryIdeal - cand.stopLoss, 1);
      realizedR = Math.max(
        -1,
        Math.min(cand.tp2.rr, (exitClose - cand.entryIdeal) / risk)
      );
    }

    if (realizedR >= 0) stats.grossProfitR += realizedR;
    else stats.grossLossR += Math.abs(realizedR);

    nextAllowedBar = fillBar + cooldownBars;
  }

  return stats;
}

/**
 * Bayesian Beta-Binomial calibration toward theoretical R:R prior + bounded confluence tilt.
 */
export function calibrateProbability(
  cand: CandidateIdxSetup,
  stats: BacktestStats,
  htfBias: HtfBias
): ProbabilityMetrics {
  const priorStrength = 8;
  const priorTp1 = 1 / (1 + Math.max(cand.tp1.rr, 0.5));
  const priorTp2 = 1 / (1 + Math.max(cand.tp2.rr, 1.0));

  const baseTp1 =
    (stats.winsTp1 + priorStrength * priorTp1) / (stats.sampleSize + priorStrength);
  const baseTp2 =
    (stats.winsTp2 + priorStrength * priorTp2) / (stats.sampleSize + priorStrength);

  let adj = 0;
  if (htfBias === "BULLISH") adj += 0.035;
  else if (htfBias === "BEARISH") adj -= 0.035;

  if (
    cand.volume.volumeSignal === "VOLUME_BREAKOUT" ||
    cand.volume.volumeSignal === "AKUMULASI" ||
    cand.volume.volumeSignal === "DRY_UP_PULLBACK"
  ) {
    adj += 0.025;
  } else if (cand.volume.volumeSignal === "DISTRIBUSI") {
    adj -= 0.05;
  }

  if (cand.wave.phase === "WAVE_2" || cand.wave.phase === "WAVE_3") adj += 0.025;
  else if (cand.wave.phase === "WAVE_B" || cand.wave.phase === "WAVE_5") adj -= 0.03;

  if (stats.sampleSize >= 8 && stats.grossProfitR > stats.grossLossR * 1.2) {
    adj += 0.015;
  }

  adj = Math.max(-0.08, Math.min(0.08, adj));

  const calibratedTp1 = Math.max(0.24, Math.min(0.76, baseTp1 + adj));
  const calibratedTp2 = Math.max(
    0.14,
    Math.min(calibratedTp1 - 0.06, Math.min(0.6, baseTp2 + adj * 0.8))
  );

  const evTp1 = calibratedTp1 * cand.tp1.rr - (1 - calibratedTp1);
  const evTp2 = calibratedTp2 * cand.tp2.rr - (1 - calibratedTp2);
  const expectedValueR = roundNum(0.5 * evTp1 + 0.5 * evTp2, 2);

  const rawWinTp1 =
    stats.sampleSize > 0
      ? roundNum((stats.winsTp1 / stats.sampleSize) * 100, 1)
      : roundNum(priorTp1 * 100, 1);
  const rawWinTp2 =
    stats.sampleSize > 0
      ? roundNum((stats.winsTp2 / stats.sampleSize) * 100, 1)
      : roundNum(priorTp2 * 100, 1);

  const profitFactor =
    stats.grossLossR > 0
      ? roundNum(stats.grossProfitR / stats.grossLossR, 2)
      : stats.grossProfitR > 0
      ? 2.4
      : 1.0;

  let confidence: ConfidenceLevel = "LOW";
  if (stats.sampleSize >= 10 && expectedValueR >= 0.2 && calibratedTp1 >= 0.5) {
    confidence = "HIGH";
  } else if (stats.sampleSize >= 5 && expectedValueR >= 0.05) {
    confidence = "MEDIUM";
  }

  return {
    tp1Prob: roundNum(calibratedTp1 * 100, 1),
    tp2Prob: roundNum(calibratedTp2 * 100, 1),
    confidence,
    expectedValueR,
    sampleSize: stats.sampleSize,
    historicalWinRateTp1: rawWinTp1,
    historicalWinRateTp2: rawWinTp2,
    profitFactor,
  };
}

export interface AnalyzeStockInput {
  meta: StockMeta;
  candles: Candle[];
  htfCandles: Candle[];
  ihsgCandles: Candle[];
  timeframe: Timeframe;
  regularMarketPrice: number;
  previousClose: number;
  dayHigh: number;
  dayLow: number;
}

/**
 * Full quantitative pipeline for an IDX stock.
 */
export function analyzeIdxStock(input: AnalyzeStockInput): {
  setup: StockSetup;
  indicators: PrecomputedIndicators;
} {
  const {
    meta,
    candles,
    htfCandles,
    ihsgCandles,
    timeframe,
    regularMarketPrice,
    previousClose,
    dayHigh,
    dayLow,
  } = input;

  const htfTimeframe = getHtfForTimeframe(timeframe);
  const ind = precomputeIndicators(candles);

  const htfCloses = htfCandles.map((c) => c.close);
  const htfEma20 = calcEMA(htfCloses, 20);
  const htfEma50 = calcEMA(htfCloses, 50);

  const lastIdx = candles.length - 1;
  const lastCandle = candles[lastIdx];
  const currentPrice =
    regularMarketPrice > 0 ? roundIdxPrice(regularMarketPrice, "nearest") : lastCandle.close;
  const prevClose = previousClose > 0 ? previousClose : lastCandle.open;
  const changePct =
    prevClose > 0 ? roundNum(((currentPrice - prevClose) / prevClose) * 100, 2) : 0;

  const htfBias = determineHtfBiasAtTime(
    htfCandles,
    htfEma20,
    htfEma50,
    lastCandle.time
  );

  const rsVsIhsgPct = calcRelativeStrengthVsIhsg(candles, ihsgCandles, 20);

  const cand = evaluateIdxCandidateAtBar(
    candles,
    ind,
    lastIdx,
    htfBias,
    timeframe,
    rsVsIhsgPct
  );

  const btStats = runWalkForwardBacktest(
    candles,
    ind,
    htfCandles,
    htfEma20,
    htfEma50,
    timeframe
  );

  const probability = calibrateProbability(cand, btStats, htfBias);

  // Downgrade BUY to WATCHLIST if historical walk-forward EV is strictly negative
  let finalAction = cand.action;
  const warnings = [...cand.warnings];
  if (finalAction === "BUY" && probability.expectedValueR < -0.05 && btStats.sampleSize >= 6) {
    finalAction = "WATCHLIST";
    warnings.push(
      `Expected Value historis (${probability.expectedValueR}R dari ${btStats.sampleSize} sampel) negatif — diturunkan ke Watchlist, tunggu konfirmasi tambahan.`
    );
  }

  const entryDistPct =
    currentPrice > 0
      ? roundNum(((cand.entryIdeal - currentPrice) / currentPrice) * 100, 2)
      : 0;

  const atrVal = Number.isFinite(ind.atr14[lastIdx]) ? ind.atr14[lastIdx] : 0;

  const setup: StockSetup = {
    ticker: meta.ticker,
    yahooSymbol: meta.yahooSymbol,
    name: meta.name,
    sector: meta.sector,
    groups: meta.groups,
    timeframe,
    htfTimeframe,
    currentPrice,
    previousClose: roundIdxPrice(prevClose, "nearest"),
    changePct,
    dayHigh: roundIdxPrice(dayHigh > 0 ? dayHigh : lastCandle.high, "nearest"),
    dayLow: roundIdxPrice(dayLow > 0 ? dayLow : lastCandle.low, "nearest"),
    action: finalAction,
    strategy: cand.strategy,
    marketRegime: cand.marketRegime,
    entry: {
      ideal: cand.entryIdeal,
      zoneLow: cand.entryZoneLow,
      zoneHigh: cand.entryZoneHigh,
      type: finalAction === "BUY" || finalAction === "WATCHLIST" ? cand.entryType : "NONE",
      distanceFromCurrentPct: entryDistPct,
    },
    stopLoss: {
      price: cand.stopLoss,
      distancePct: cand.stopLossPct,
    },
    takeProfits: {
      tp1: cand.tp1,
      tp2: cand.tp2,
      tp3: cand.tp3,
    },
    invalidation: {
      price: cand.invalidationPrice,
      rule: cand.invalidationRule,
    },
    wave: cand.wave,
    volume: cand.volume,
    indicators: {
      ema20: roundIdxPrice(
        Number.isFinite(ind.ema20[lastIdx]) ? ind.ema20[lastIdx] : currentPrice,
        "nearest"
      ),
      ema50: roundIdxPrice(
        Number.isFinite(ind.ema50[lastIdx]) ? ind.ema50[lastIdx] : currentPrice,
        "nearest"
      ),
      ema200: roundIdxPrice(
        Number.isFinite(ind.ema200[lastIdx]) ? ind.ema200[lastIdx] : currentPrice,
        "nearest"
      ),
      rsi14: roundNum(
        Number.isFinite(ind.rsi14[lastIdx]) ? ind.rsi14[lastIdx] : 50,
        1
      ),
      macdLine: roundNum(
        Number.isFinite(ind.macdLine[lastIdx]) ? ind.macdLine[lastIdx] : 0,
        2
      ),
      macdSignal: roundNum(
        Number.isFinite(ind.macdSignal[lastIdx]) ? ind.macdSignal[lastIdx] : 0,
        2
      ),
      macdHist: roundNum(
        Number.isFinite(ind.macdHist[lastIdx]) ? ind.macdHist[lastIdx] : 0,
        2
      ),
      adx14: roundNum(
        Number.isFinite(ind.adx14[lastIdx]) ? ind.adx14[lastIdx] : 15,
        1
      ),
      atr14: roundNum(atrVal, 1),
      atrPct: currentPrice > 0 ? roundNum((atrVal / currentPrice) * 100, 2) : 0,
      vwap: roundIdxPrice(
        Number.isFinite(ind.vwap[lastIdx]) ? ind.vwap[lastIdx] : currentPrice,
        "nearest"
      ),
      htfTrend: htfBias,
      rsVsIhsgPct,
      candlePattern: cand.candlePattern,
      nearestSupport: cand.nearestSupport,
      nearestResistance: cand.nearestResistance,
    },
    probability,
    score: cand.score,
    reasons: cand.reasons,
    warnings,
    updatedAt: Date.now(),
  };

  return { setup, indicators: ind };
}
