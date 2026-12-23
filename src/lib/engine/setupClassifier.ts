import {
  ActionSignal,
  Candle,
  ElliottWaveAnalysis,
  MarketRegime,
  ScoreBreakdown,
  SetupStrategy,
  TargetLevel,
  Timeframe,
  VolumeMetrics,
} from "@/lib/types";
import { roundIdxPrice, stepIdxTicks } from "@/lib/engine/idxTick";
import {
  detectBullishCandlePattern,
  findSwingStructure,
  PrecomputedIndicators,
  roundNum,
} from "@/lib/engine/indicators";
import { analyzeVolumeAtBar } from "@/lib/engine/volumeAnalysis";
import { detectElliottWaveAtBar } from "@/lib/engine/elliottWave";
import { formatIdrPrice } from "@/lib/format";

export type HtfBias = "BULLISH" | "BEARISH" | "NEUTRAL";

export interface CandidateIdxSetup {
  action: ActionSignal;
  strategy: SetupStrategy;
  marketRegime: MarketRegime;
  entryIdeal: number;
  entryZoneLow: number;
  entryZoneHigh: number;
  entryType: "LIMIT_BOW" | "BREAKOUT_BUY" | "PULLBACK_LIMIT" | "NONE";
  stopLoss: number;
  stopLossPct: number;
  tp1: TargetLevel;
  tp2: TargetLevel;
  tp3: TargetLevel;
  invalidationPrice: number;
  invalidationRule: string;
  wave: ElliottWaveAnalysis;
  volume: VolumeMetrics;
  candlePattern: string | null;
  nearestSupport: number;
  nearestResistance: number;
  score: ScoreBreakdown;
  reasons: string[];
  warnings: string[];
}

interface RiskBounds {
  minSlPct: number;
  maxSlPct: number;
  maxVolatileAtrPct: number;
}

function getTimeframeBounds(tf: Timeframe): RiskBounds {
  switch (tf) {
    case "1h":
      return { minSlPct: 1.4, maxSlPct: 5.5, maxVolatileAtrPct: 4.5 };
    case "1d":
      return { minSlPct: 2.5, maxSlPct: 9.0, maxVolatileAtrPct: 8.5 };
    case "1w":
      return { minSlPct: 4.5, maxSlPct: 15.0, maxVolatileAtrPct: 14.0 };
  }
}

export function determineHtfBiasAtTime(
  htfCandles: Candle[],
  htfEma20: number[],
  htfEma50: number[],
  timestampSec: number
): HtfBias {
  let idx = -1;
  for (let i = htfCandles.length - 1; i >= 0; i--) {
    if (htfCandles[i].time <= timestampSec) {
      idx = i;
      break;
    }
  }
  if (idx < 20) return "NEUTRAL";

  const close = htfCandles[idx].close;
  const e20 = htfEma20[idx];
  const e50 = htfEma50[idx];
  const e20Prev = htfEma20[Math.max(0, idx - 4)];

  if (!Number.isFinite(e20)) return "NEUTRAL";

  let score = 0;
  if (close > e20) score += 1;
  else score -= 1;

  if (Number.isFinite(e50)) {
    if (close > e50) score += 1;
    else score -= 1;

    if (e20 > e50) score += 1;
    else score -= 1;
  }

  if (Number.isFinite(e20Prev)) {
    if (e20 > e20Prev * 1.005) score += 1;
    else if (e20 < e20Prev * 0.995) score -= 1;
  }

  if (score >= 2) return "BULLISH";
  if (score <= -2) return "BEARISH";
  return "NEUTRAL";
}

function buildFallbackCandidate(
  action: "WAIT" | "AVOID",
  price: number,
  atr: number,
  regime: MarketRegime,
  support: number,
  resistance: number,
  timeframe: Timeframe,
  wave: ElliottWaveAnalysis,
  volume: VolumeMetrics,
  candlePattern: string | null,
  reason: string,
  warnings: string[],
  score: ScoreBreakdown
): CandidateIdxSetup {
  const safeAtr = Number.isFinite(atr) && atr > 0 ? atr : price * 0.025;
  const entryIdeal = roundIdxPrice(price, "nearest");
  const sl = roundIdxPrice(
    support > 0 && support < price ? support - safeAtr * 0.35 : price - safeAtr * 1.5,
    "floor"
  );
  const safeSl = sl < entryIdeal ? sl : stepIdxTicks(entryIdeal, -3);
  const risk = Math.max(entryIdeal - safeSl, 1);

  const tp1Price = roundIdxPrice(
    resistance > entryIdeal ? resistance : entryIdeal + risk * 1.5,
    "nearest"
  );
  const tp2Price = Math.max(
    stepIdxTicks(tp1Price, 2),
    roundIdxPrice(entryIdeal + risk * 2.5, "nearest")
  );
  const tp3Price = Math.max(
    stepIdxTicks(tp2Price, 2),
    roundIdxPrice(entryIdeal + risk * 4.0, "nearest")
  );

  return {
    action,
    strategy: "NONE",
    marketRegime: regime,
    entryIdeal,
    entryZoneLow: roundIdxPrice(entryIdeal - safeAtr * 0.25, "floor"),
    entryZoneHigh: roundIdxPrice(entryIdeal + safeAtr * 0.25, "ceil"),
    entryType: "NONE",
    stopLoss: safeSl,
    stopLossPct: roundNum((risk / entryIdeal) * 100, 2),
    tp1: {
      price: tp1Price,
      pct: roundNum(((tp1Price - entryIdeal) / entryIdeal) * 100, 2),
      rr: roundNum((tp1Price - entryIdeal) / risk, 2),
    },
    tp2: {
      price: tp2Price,
      pct: roundNum(((tp2Price - entryIdeal) / entryIdeal) * 100, 2),
      rr: roundNum((tp2Price - entryIdeal) / risk, 2),
    },
    tp3: {
      price: tp3Price,
      pct: roundNum(((tp3Price - entryIdeal) / entryIdeal) * 100, 2),
      rr: roundNum((tp3Price - entryIdeal) / risk, 2),
    },
    invalidationPrice: safeSl,
    invalidationRule:
      action === "AVOID"
        ? `Hindari entry saat ini. Tunggu struktur kembali stabil di atas ${formatIdrPrice(roundIdxPrice(resistance, "ceil"))} disertai volume akumulasi.`
        : `Belum ada setup aktif di ${timeframe.toUpperCase()}. Pantau breakout di atas ${formatIdrPrice(roundIdxPrice(resistance, "ceil"))} atau BOW di support ${formatIdrPrice(roundIdxPrice(support, "nearest"))}.`,
    wave,
    volume,
    candlePattern,
    nearestSupport: roundIdxPrice(support, "nearest"),
    nearestResistance: roundIdxPrice(resistance, "nearest"),
    score,
    reasons: [reason],
    warnings,
  };
}

function computeScoreBreakdown(params: {
  regime: MarketRegime;
  htfBias: HtfBias;
  ema20: number;
  ema50: number;
  ema200: number;
  price: number;
  adx: number;
  rsi: number;
  macdHist: number;
  macdHistPrev: number;
  volume: VolumeMetrics;
  wave: ElliottWaveAnalysis;
  tp2RR: number;
  rsVsIhsgPct: number | null;
  action: ActionSignal;
}): ScoreBreakdown {
  const {
    regime,
    htfBias,
    ema20,
    ema50,
    ema200,
    price,
    adx,
    rsi,
    macdHist,
    macdHistPrev,
    volume,
    wave,
    tp2RR,
    rsVsIhsgPct,
    action,
  } = params;

  // 1. Trend (0 - 25)
  let trend = 8;
  if (regime === "UPTREND") trend += 9;
  else if (regime === "SIDEWAYS") trend += 4;
  else if (regime === "DOWNTREND") trend -= 5;

  if (htfBias === "BULLISH") trend += 5;
  else if (htfBias === "BEARISH") trend -= 4;

  if (Number.isFinite(ema200) && price > ema200) trend += 3;
  if (ema20 > ema50 && adx >= 20) trend += 2;
  trend = Math.max(0, Math.min(25, Math.round(trend)));

  // 2. Volume & Money Flow (0 - 25)
  let volScore = 9;
  if (volume.volumeSignal === "VOLUME_BREAKOUT") volScore += 13;
  else if (volume.volumeSignal === "AKUMULASI") volScore += 10;
  else if (volume.volumeSignal === "DRY_UP_PULLBACK") volScore += 9;
  else if (volume.volumeSignal === "DISTRIBUSI") volScore -= 8;

  if (volume.obvTrend === "ACCUMULATION") volScore += 3;
  else if (volume.obvTrend === "DISTRIBUTION") volScore -= 3;
  if (volume.isLiquid) volScore += 2;
  else volScore -= 4;
  volScore = Math.max(0, Math.min(25, Math.round(volScore)));

  // 3. Momentum (0 - 15)
  let momentum = 5;
  if (rsi >= 42 && rsi <= 68) momentum += 4;
  else if (rsi >= 30 && rsi < 42) momentum += 3; // BOW oversold zone
  else if (rsi > 75) momentum -= 2;

  if (Number.isFinite(macdHist) && Number.isFinite(macdHistPrev)) {
    if (macdHist > 0 && macdHist >= macdHistPrev) momentum += 4;
    else if (macdHist > macdHistPrev) momentum += 2;
    else if (macdHist < 0 && macdHist < macdHistPrev) momentum -= 2;
  }

  if (rsVsIhsgPct !== null) {
    if (rsVsIhsgPct >= 3) momentum += 2;
    else if (rsVsIhsgPct <= -5) momentum -= 1;
  }
  momentum = Math.max(0, Math.min(15, Math.round(momentum)));

  // 4. Elliott Wave Position (0 - 20)
  let waveScore = 8;
  switch (wave.phase) {
    case "WAVE_2":
      waveScore = 19;
      break;
    case "WAVE_3":
      waveScore = wave.entryQuality === "PRIME" ? 18 : 13;
      break;
    case "WAVE_4":
      waveScore = 15;
      break;
    case "WAVE_1":
      waveScore = 14;
      break;
    case "BASE":
      waveScore = 11;
      break;
    case "WAVE_C":
      waveScore = wave.entryQuality === "CAUTION" ? 10 : 5;
      break;
    case "WAVE_5":
      waveScore = 7;
      break;
    case "WAVE_A":
    case "WAVE_B":
      waveScore = 3;
      break;
  }
  if (wave.confidence === "LOW") waveScore = Math.round(waveScore * 0.85);
  waveScore = Math.max(0, Math.min(20, waveScore));

  // 5. Risk/Reward (0 - 15)
  let rrScore = 4;
  if (action === "BUY") {
    if (tp2RR >= 2.8) rrScore = 15;
    else if (tp2RR >= 2.3) rrScore = 13;
    else if (tp2RR >= 1.8) rrScore = 11;
    else rrScore = 7;
  } else if (action === "WATCHLIST") {
    rrScore = tp2RR >= 2.0 ? 10 : 7;
  } else if (action === "AVOID") {
    rrScore = 2;
  }

  const total = Math.max(
    0,
    Math.min(100, trend + volScore + momentum + waveScore + rrScore)
  );

  return {
    trend,
    volume: volScore,
    momentum,
    wave: waveScore,
    riskReward: rrScore,
    total,
  };
}

/**
 * Strictly causal IDX technical setup evaluator at bar `i`.
 * Used BOTH for live scanning and walk-forward backtesting.
 */
export function evaluateIdxCandidateAtBar(
  candles: Candle[],
  ind: PrecomputedIndicators,
  i: number,
  htfBias: HtfBias,
  timeframe: Timeframe,
  rsVsIhsgPct: number | null = null
): CandidateIdxSetup {
  const c = candles[i];
  const price = c.close;
  const ema20 = ind.ema20[i];
  const ema50 = ind.ema50[i];
  const ema200 = ind.ema200[i];
  const rsi = ind.rsi14[i];
  const macdHist = ind.macdHist[i];
  const macdHistPrev = i > 0 ? ind.macdHist[i - 1] : macdHist;
  const atr = ind.atr14[i];
  const adx = ind.adx14[i];
  const plusDI = ind.plusDI[i];
  const minusDI = ind.minusDI[i];
  const vwap = ind.vwap[i];

  const bounds = getTimeframeBounds(timeframe);
  const swing = findSwingStructure(candles, i, 3, 3, 75);
  const support = swing.nearestSupport ?? swing.recentLow;
  const resistance = swing.nearestResistance ?? swing.recentHigh;

  const volume = analyzeVolumeAtBar(candles, ind, i, timeframe);
  const wave = detectElliottWaveAtBar(candles, ind.atr14, i, timeframe);
  const candlePattern = detectBullishCandlePattern(candles, i);

  const warnings: string[] = [];
  if (!volume.isLiquid) {
    warnings.push(
      `Likuiditas relatif tipis (rata-rata nilai transaksi < ambang likuid) — waspada spread & slippage.`
    );
  }
  if (volume.volumeSignal === "DISTRIBUSI") {
    warnings.push(
      `Terdeteksi tekanan distribusi volume tinggi (RVOL ${volume.rvol}x di candle turun).`
    );
  }
  if (wave.phase === "WAVE_5") {
    warnings.push(
      `Estimasi berada di Wave 5 (fase akhir tren naik) — disiplin trailing stop & jangan mengejar pucuk.`
    );
  } else if (wave.phase === "WAVE_B") {
    warnings.push(
      `Estimasi pantulan Wave B (lower-high) — rawan bull trap sebelum koreksi Wave C.`
    );
  }

  if (
    !Number.isFinite(ema20) ||
    !Number.isFinite(ema50) ||
    !Number.isFinite(rsi) ||
    !Number.isFinite(atr) ||
    !Number.isFinite(adx) ||
    atr <= 0
  ) {
    const emptyScore = computeScoreBreakdown({
      regime: "SIDEWAYS",
      htfBias,
      ema20: price,
      ema50: price,
      ema200: NaN,
      price,
      adx: 15,
      rsi: 50,
      macdHist: 0,
      macdHistPrev: 0,
      volume,
      wave,
      tp2RR: 1.5,
      rsVsIhsgPct,
      action: "WAIT",
    });
    return buildFallbackCandidate(
      "WAIT",
      price,
      price * 0.025,
      "SIDEWAYS",
      support,
      resistance,
      timeframe,
      wave,
      volume,
      candlePattern,
      "Data historis candle belum mencukupi untuk evaluasi teknikal penuh.",
      warnings,
      emptyScore
    );
  }

  const atrPct = (atr / price) * 100;

  // 1. Classify Market Regime
  let marketRegime: MarketRegime = "SIDEWAYS";
  if (atrPct > bounds.maxVolatileAtrPct && adx < 20) {
    marketRegime = "VOLATILE";
  } else if (ema20 > ema50 && (adx >= 17 || price > ema20)) {
    marketRegime = "UPTREND";
  } else if (ema20 < ema50 && adx >= 18 && minusDI > plusDI) {
    marketRegime = "DOWNTREND";
  } else {
    marketRegime = "SIDEWAYS";
  }

  const distFromEma20Atr = (price - ema20) / atr;
  const distFromEma50Atr = (price - ema50) / atr;
  const distToSupportAtr = (price - support) / atr;
  const range = Math.max(c.high - c.low, 1e-6);
  const closePos = (c.close - c.low) / range;
  const macdImproving =
    Number.isFinite(macdHist) &&
    Number.isFinite(macdHistPrev) &&
    macdHist > macdHistPrev;

  // Hard AVOID guard: heavy distribution in downtrend or Wave B trap with distribution
  if (
    (marketRegime === "DOWNTREND" && volume.volumeSignal === "DISTRIBUSI") ||
    (wave.phase === "WAVE_B" && htfBias === "BEARISH" && volume.obvTrend === "DISTRIBUTION")
  ) {
    const avoidScore = computeScoreBreakdown({
      regime: marketRegime,
      htfBias,
      ema20,
      ema50,
      ema200,
      price,
      adx,
      rsi,
      macdHist,
      macdHistPrev,
      volume,
      wave,
      tp2RR: 1.0,
      rsVsIhsgPct,
      action: "AVOID",
    });
    return buildFallbackCandidate(
      "AVOID",
      price,
      atr,
      marketRegime,
      support,
      resistance,
      timeframe,
      wave,
      volume,
      candlePattern,
      `Saham sedang dalam tekanan jual (${marketRegime}, ${volume.volumeSignal}) searah tren turun — hindari tangkap pisau jatuh.`,
      warnings,
      avoidScore
    );
  }

  // 2. Evaluate IDX Long-Only Technical Setups (Priority Order)
  let action: ActionSignal = "WAIT";
  let strategy: SetupStrategy = "NONE";
  const reasons: string[] = [];

  const isWaveBowFriendly =
    wave.phase === "WAVE_2" ||
    wave.phase === "WAVE_4" ||
    (wave.phase === "WAVE_C" && wave.entryQuality === "CAUTION");

  // STRATEGY A: VOLUME BREAKOUT (VBO)
  const isBreakoutPrice =
    price >= swing.prev20High - 0.25 * atr &&
    c.close > c.open &&
    closePos >= 0.58;

  if (
    isBreakoutPrice &&
    volume.rvol >= 1.45 &&
    volume.obvTrend !== "DISTRIBUTION" &&
    rsi >= 50 &&
    rsi <= 78 &&
    distFromEma20Atr <= 2.8 &&
    wave.phase !== "WAVE_B"
  ) {
    action = htfBias === "BEARISH" && rsi > 66 ? "WATCHLIST" : "BUY";
    strategy = "VOLUME_BREAKOUT";
    reasons.push(
      `Breakout area resistance 20-bar (${formatIdrPrice(roundIdxPrice(swing.prev20High, "nearest"))}) dengan lonjakan volume ${volume.rvol}x rata-rata.`
    );
    reasons.push(
      `Closing candle solid (${Math.round(closePos * 100)}% range) didukung OBV ${volume.obvTrend.toLowerCase()} & MFI ${volume.mfi14}.`
    );
  }

  // STRATEGY B: BUY ON WEAKNESS (BOW)
  if (strategy === "NONE" && volume.volumeSignal !== "DISTRIBUSI") {
    const nearSupportZone =
      distToSupportAtr >= -0.35 &&
      distToSupportAtr <= 1.25;
    const nearEma50Zone =
      Math.abs(distFromEma50Atr) <= 0.95 && price >= ema50 * 0.96;
    const healthyBowRsi = rsi >= 26 && rsi <= 50;
    const bowMacroOk =
      htfBias !== "BEARISH" ||
      candlePattern !== null ||
      volume.volumeSignal === "DRY_UP_PULLBACK" ||
      volume.volumeSignal === "AKUMULASI";

    if (
      (nearSupportZone || nearEma50Zone || isWaveBowFriendly) &&
      healthyBowRsi &&
      distFromEma20Atr <= 0.45 &&
      wave.phase !== "WAVE_B" &&
      bowMacroOk
    ) {
      const hasBowTrigger =
        volume.volumeSignal === "DRY_UP_PULLBACK" ||
        volume.volumeSignal === "AKUMULASI" ||
        candlePattern !== null ||
        macdImproving ||
        wave.phase === "WAVE_2" ||
        wave.phase === "WAVE_4";

      action =
        hasBowTrigger && marketRegime !== "DOWNTREND"
          ? "BUY"
          : hasBowTrigger && (candlePattern !== null || volume.volumeSignal === "DRY_UP_PULLBACK")
          ? "WATCHLIST"
          : "WATCHLIST";
      strategy = "BUY_ON_WEAKNESS";

      reasons.push(
        `Area Buy on Weakness (BOW) dekat support ${formatIdrPrice(roundIdxPrice(support, "nearest"))} dengan RSI ${roundNum(rsi, 1)} (terkoreksi sehat).`
      );
      if (volume.volumeSignal === "DRY_UP_PULLBACK") {
        reasons.push(
          `Volume saat koreksi menyusut (${volume.rvol}x rata-rata / dry-up) — tekanan jual mulai melemah.`
        );
      } else if (volume.volumeSignal === "AKUMULASI") {
        reasons.push(
          `Terdapat serapan/akumulasi di area bawah (rasio vol naik/turun ${volume.upDownVolRatio}x).`
        );
      }
      if (isWaveBowFriendly) {
        reasons.push(
          `Struktur ${wave.statusLabel}${wave.fibRetracementPct ? ` (retracement ${wave.fibRetracementPct}%)` : ""} mendukung entry bertahap.`
        );
      }
    }
  }

  // STRATEGY C: TREND PULLBACK (BOP)
  if (
    strategy === "NONE" &&
    marketRegime === "UPTREND" &&
    volume.volumeSignal !== "DISTRIBUSI" &&
    htfBias !== "BEARISH"
  ) {
    if (
      distFromEma20Atr >= -1.15 &&
      distFromEma20Atr <= 0.95 &&
      rsi >= 42 &&
      rsi <= 65 &&
      wave.phase !== "WAVE_5"
    ) {
      action = "BUY";
      strategy = "TREND_PULLBACK";
      reasons.push(
        `Struktur Uptrend terkonfirmasi (EMA20 > EMA50, ADX ${roundNum(adx, 1)}) searah bias HTF ${htfBias}.`
      );
      reasons.push(
        `Harga berada di zona value pullback EMA20 (${formatIdrPrice(roundIdxPrice(ema20, "nearest"))}) dengan RSI sehat ${roundNum(rsi, 1)}.`
      );
    }
  }

  // STRATEGY D: EARLY REVERSAL / ACCUMULATION BASE
  if (
    strategy === "NONE" &&
    volume.volumeSignal !== "DISTRIBUSI" &&
    (marketRegime === "SIDEWAYS" || marketRegime === "DOWNTREND")
  ) {
    const reclaimedEma20 = price > ema20 && candles[Math.max(0, i - 3)].close <= ema20 * 1.01;
    const accumVolume =
      volume.volumeSignal === "AKUMULASI" ||
      volume.volumeSignal === "VOLUME_BREAKOUT" ||
      volume.upDownVolRatio >= 1.25;

    if (
      reclaimedEma20 &&
      accumVolume &&
      macdImproving &&
      rsi >= 45 &&
      rsi <= 64 &&
      wave.phase !== "WAVE_B"
    ) {
      action = htfBias === "BEARISH" ? "WATCHLIST" : "BUY";
      strategy = "EARLY_REVERSAL";
      reasons.push(
        `Sinyal Early Reversal: harga berhasil reclaim di atas EMA20 (${formatIdrPrice(roundIdxPrice(ema20, "nearest"))}) dengan momentum MACD membaik.`
      );
      reasons.push(
        `Didukung aliran volume akumulasi (RVOL ${volume.rvol}x, rasio vol naik/turun ${volume.upDownVolRatio}x).`
      );
    }
  }

  // If no strategy matched, classify as WAIT (or AVOID if deep bearish)
  if (strategy === "NONE") {
    const isOverextended = marketRegime === "UPTREND" && distFromEma20Atr > 1.25;
    const finalPassiveAction: "WAIT" | "AVOID" =
      marketRegime === "DOWNTREND" && htfBias === "BEARISH" ? "AVOID" : "WAIT";

    const passiveReason = isOverextended
      ? `Tren sedang naik namun harga sudah jauh di atas EMA20 (overextended, RSI ${roundNum(rsi, 1)}). Tunggu pullback sehat ke area ${formatIdrPrice(roundIdxPrice(ema20, "nearest"))}.`
      : marketRegime === "DOWNTREND"
      ? `Struktur masih downtrend di bawah EMA20 & EMA50 (ADX ${roundNum(adx, 1)}). Tunggu pembentukan base atau sinyal reversal terkonfirmasi.`
      : `Harga masih di tengah range (Support ${formatIdrPrice(roundIdxPrice(support, "nearest"))} – Resistance ${formatIdrPrice(roundIdxPrice(resistance, "nearest"))}). Risk/Reward belum optimal.`;

    const passiveScore = computeScoreBreakdown({
      regime: marketRegime,
      htfBias,
      ema20,
      ema50,
      ema200,
      price,
      adx,
      rsi,
      macdHist,
      macdHistPrev,
      volume,
      wave,
      tp2RR: 1.5,
      rsVsIhsgPct,
      action: finalPassiveAction,
    });

    return buildFallbackCandidate(
      finalPassiveAction,
      price,
      atr,
      marketRegime,
      support,
      resistance,
      timeframe,
      wave,
      volume,
      candlePattern,
      passiveReason,
      warnings,
      passiveScore
    );
  }

  // 3. Compute Precise Entry, SL, TP1/TP2/TP3, and Invalidation snapped to Fraksi Harga BEI
  let entryRaw = price;
  let entryType: "LIMIT_BOW" | "BREAKOUT_BUY" | "PULLBACK_LIMIT" = "PULLBACK_LIMIT";

  if (strategy === "VOLUME_BREAKOUT") {
    entryRaw = price;
    entryType = "BREAKOUT_BUY";
  } else if (strategy === "BUY_ON_WEAKNESS") {
    const bowAnchor = Math.max(support + 0.15 * atr, price - 0.35 * atr);
    entryRaw = Math.min(price, bowAnchor);
    entryType = "LIMIT_BOW";
  } else if (strategy === "TREND_PULLBACK") {
    const pbAnchor = Math.max(ema20, support + 0.2 * atr);
    entryRaw = price > pbAnchor ? Math.max(pbAnchor, price - 0.45 * atr) : price;
    entryType = entryRaw < price * 0.997 ? "PULLBACK_LIMIT" : "BREAKOUT_BUY";
  } else {
    entryRaw = Math.min(price, Math.max(ema20, price - 0.25 * atr));
    entryType = "PULLBACK_LIMIT";
  }

  const entryIdeal = roundIdxPrice(entryRaw, "nearest");
  const zoneHalf = Math.min(0.25 * atr, entryIdeal * 0.01);
  const entryZoneLow = roundIdxPrice(Math.max(1, entryIdeal - zoneHalf), "floor");
  const entryZoneHigh = roundIdxPrice(entryIdeal + zoneHalf, "ceil");

  // Structural Stop Loss below support (or wave invalidation) + ATR buffer
  let structuralAnchor =
    swing.nearestSupport !== null &&
    swing.nearestSupport < entryIdeal &&
    entryIdeal - swing.nearestSupport <= 3.0 * atr
      ? swing.nearestSupport
      : entryIdeal - 1.35 * atr;

  if (
    wave.invalidationPrice !== null &&
    wave.invalidationPrice < entryIdeal &&
    entryIdeal - wave.invalidationPrice <= 2.8 * atr &&
    (wave.phase === "WAVE_2" || wave.phase === "WAVE_4")
  ) {
    structuralAnchor = Math.min(structuralAnchor, wave.invalidationPrice);
  }

  const rawSl = structuralAnchor - 0.35 * atr;
  const minRisk = Math.max(0.85 * atr, entryIdeal * (bounds.minSlPct / 100));
  const maxRisk = Math.min(3.2 * atr, entryIdeal * (bounds.maxSlPct / 100));
  const clampedRisk = Math.min(Math.max(entryIdeal - rawSl, minRisk), maxRisk);

  let stopLoss = roundIdxPrice(Math.max(1, entryIdeal - clampedRisk), "floor");
  if (stopLoss >= entryIdeal) {
    stopLoss = stepIdxTicks(entryIdeal, -2);
  }
  const actualRisk = entryIdeal - stopLoss;

  if (actualRisk <= 0) {
    const score = computeScoreBreakdown({
      regime: marketRegime,
      htfBias,
      ema20,
      ema50,
      ema200,
      price,
      adx,
      rsi,
      macdHist,
      macdHistPrev,
      volume,
      wave,
      tp2RR: 1.0,
      rsVsIhsgPct,
      action: "WAIT",
    });
    return buildFallbackCandidate(
      "WAIT",
      price,
      atr,
      marketRegime,
      support,
      resistance,
      timeframe,
      wave,
      volume,
      candlePattern,
      "Jarak Stop Loss terlalu sempit terhadap fraksi harga BEI.",
      warnings,
      score
    );
  }

  const invalidationPrice = stepIdxTicks(stopLoss, -1);

  // Take Profit Targets snapped to Fraksi Harga BEI
  const tp1Raw = entryIdeal + actualRisk * 1.5;
  let tp2Raw = entryIdeal + actualRisk * 2.5;
  if (
    swing.nearestResistance !== null &&
    swing.nearestResistance > entryIdeal + actualRisk * 1.9 &&
    swing.nearestResistance < entryIdeal + actualRisk * 3.5
  ) {
    tp2Raw = swing.nearestResistance;
  }
  let tp3Raw = Math.max(entryIdeal + actualRisk * 4.0, tp2Raw + actualRisk * 1.2);
  if (
    wave.projectedTarget !== null &&
    wave.projectedTarget > tp2Raw * 1.04 &&
    wave.projectedTarget < entryIdeal + actualRisk * 6.5
  ) {
    tp3Raw = wave.projectedTarget;
  }

  const tp1Price = roundIdxPrice(tp1Raw, "nearest");
  const tp2Price = Math.max(stepIdxTicks(tp1Price, 2), roundIdxPrice(tp2Raw, "nearest"));
  const tp3Price = Math.max(stepIdxTicks(tp2Price, 2), roundIdxPrice(tp3Raw, "nearest"));

  const tp1RR = roundNum((tp1Price - entryIdeal) / actualRisk, 2);
  const tp2RR = roundNum((tp2Price - entryIdeal) / actualRisk, 2);
  const tp3RR = roundNum((tp3Price - entryIdeal) / actualRisk, 2);

  if (tp2RR < 1.8 && action === "BUY") {
    action = "WATCHLIST";
    warnings.push(
      `Risk/Reward ke resistance terdekat 1:${tp2RR} (sedikit di bawah ideal 1:1.8) — tunggu pullback lebih dalam.`
    );
  }

  if (candlePattern) {
    reasons.push(`Konfirmasi candlestick: pola ${candlePattern} pada bar terakhir.`);
  }
  if (rsVsIhsgPct !== null && rsVsIhsgPct >= 2.5) {
    reasons.push(
      `Outperform IHSG sebesar +${roundNum(rsVsIhsgPct, 1)}% dalam 20 bar terakhir (Relative Strength kuat).`
    );
  }
  reasons.push(
    `Stop Loss disiplin di ${formatIdrPrice(stopLoss)} (-${roundNum((actualRisk / entryIdeal) * 100, 2)}%) dengan target TP2 ${formatIdrPrice(tp2Price)} (1:${tp2RR} R:R).`
  );

  const score = computeScoreBreakdown({
    regime: marketRegime,
    htfBias,
    ema20,
    ema50,
    ema200,
    price,
    adx,
    rsi,
    macdHist,
    macdHistPrev,
    volume,
    wave,
    tp2RR,
    rsVsIhsgPct,
    action,
  });

  return {
    action,
    strategy,
    marketRegime,
    entryIdeal,
    entryZoneLow,
    entryZoneHigh,
    entryType,
    stopLoss,
    stopLossPct: roundNum((actualRisk / entryIdeal) * 100, 2),
    tp1: {
      price: tp1Price,
      pct: roundNum(((tp1Price - entryIdeal) / entryIdeal) * 100, 2),
      rr: tp1RR,
    },
    tp2: {
      price: tp2Price,
      pct: roundNum(((tp2Price - entryIdeal) / entryIdeal) * 100, 2),
      rr: tp2RR,
    },
    tp3: {
      price: tp3Price,
      pct: roundNum(((tp3Price - entryIdeal) / entryIdeal) * 100, 2),
      rr: tp3RR,
    },
    invalidationPrice,
    invalidationRule: `Setup batal jika candle ${timeframe.toUpperCase()} closing di bawah ${formatIdrPrice(invalidationPrice)} (support jebol), atau jika harga menyentuh TP1 (${formatIdrPrice(tp1Price)}) sebelum antrean entry terisi.`,
    wave,
    volume,
    candlePattern,
    nearestSupport: roundIdxPrice(support, "nearest"),
    nearestResistance: roundIdxPrice(resistance, "nearest"),
    score,
    reasons,
    warnings,
  };
}
