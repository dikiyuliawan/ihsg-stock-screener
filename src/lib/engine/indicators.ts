import { Candle } from "@/lib/types";

export function roundNum(val: number, decimals = 2): number {
  if (!Number.isFinite(val)) return 0;
  const factor = Math.pow(10, decimals);
  return Math.round(val * factor) / factor;
}

export function calcEMA(values: number[], period: number): number[] {
  const result = new Array<number>(values.length).fill(NaN);
  if (values.length < period || period <= 0) return result;

  let sum = 0;
  for (let i = 0; i < period; i++) {
    sum += values[i];
  }
  let ema = sum / period;
  result[period - 1] = ema;

  const k = 2 / (period + 1);
  for (let i = period; i < values.length; i++) {
    ema = values[i] * k + ema * (1 - k);
    result[i] = ema;
  }
  return result;
}

export function calcSMA(values: number[], period: number): number[] {
  const result = new Array<number>(values.length).fill(NaN);
  if (values.length < period || period <= 0) return result;

  let sum = 0;
  for (let i = 0; i < values.length; i++) {
    sum += values[i];
    if (i >= period) sum -= values[i - period];
    if (i >= period - 1) result[i] = sum / period;
  }
  return result;
}

export function calcRSI(closes: number[], period = 14): number[] {
  const result = new Array<number>(closes.length).fill(NaN);
  if (closes.length <= period) return result;

  let gainSum = 0;
  let lossSum = 0;
  for (let i = 1; i <= period; i++) {
    const diff = closes[i] - closes[i - 1];
    if (diff >= 0) gainSum += diff;
    else lossSum += Math.abs(diff);
  }

  let avgGain = gainSum / period;
  let avgLoss = lossSum / period;
  result[period] = avgLoss === 0 ? 100 : 100 - 100 / (1 + avgGain / avgLoss);

  for (let i = period + 1; i < closes.length; i++) {
    const diff = closes[i] - closes[i - 1];
    const gain = diff > 0 ? diff : 0;
    const loss = diff < 0 ? Math.abs(diff) : 0;

    avgGain = (avgGain * (period - 1) + gain) / period;
    avgLoss = (avgLoss * (period - 1) + loss) / period;
    result[i] = avgLoss === 0 ? 100 : 100 - 100 / (1 + avgGain / avgLoss);
  }
  return result;
}

export function calcMACD(
  closes: number[],
  fast = 12,
  slow = 26,
  signalPeriod = 9
): { macdLine: number[]; signalLine: number[]; histogram: number[] } {
  const len = closes.length;
  const macdLine = new Array<number>(len).fill(NaN);
  const signalLine = new Array<number>(len).fill(NaN);
  const histogram = new Array<number>(len).fill(NaN);

  const emaFast = calcEMA(closes, fast);
  const emaSlow = calcEMA(closes, slow);

  const validMacdValues: number[] = [];
  const validIndices: number[] = [];

  for (let i = 0; i < len; i++) {
    if (Number.isFinite(emaFast[i]) && Number.isFinite(emaSlow[i])) {
      const val = emaFast[i] - emaSlow[i];
      macdLine[i] = val;
      validMacdValues.push(val);
      validIndices.push(i);
    }
  }

  const sigCompact = calcEMA(validMacdValues, signalPeriod);
  for (let k = 0; k < validIndices.length; k++) {
    const idx = validIndices[k];
    if (Number.isFinite(sigCompact[k])) {
      signalLine[idx] = sigCompact[k];
      histogram[idx] = macdLine[idx] - sigCompact[k];
    }
  }

  return { macdLine, signalLine, histogram };
}

export function calcATR(candles: Candle[], period = 14): number[] {
  const result = new Array<number>(candles.length).fill(NaN);
  if (candles.length <= period) return result;

  const tr = new Array<number>(candles.length).fill(0);
  tr[0] = candles[0].high - candles[0].low;
  for (let i = 1; i < candles.length; i++) {
    const c = candles[i];
    const prevClose = candles[i - 1].close;
    tr[i] = Math.max(
      c.high - c.low,
      Math.abs(c.high - prevClose),
      Math.abs(c.low - prevClose)
    );
  }

  let sum = 0;
  for (let i = 1; i <= period; i++) sum += tr[i];
  let atr = sum / period;
  result[period] = atr;

  for (let i = period + 1; i < candles.length; i++) {
    atr = (atr * (period - 1) + tr[i]) / period;
    result[i] = atr;
  }
  return result;
}

export function calcADX(
  candles: Candle[],
  period = 14
): { adx: number[]; plusDI: number[]; minusDI: number[] } {
  const len = candles.length;
  const adx = new Array<number>(len).fill(NaN);
  const plusDI = new Array<number>(len).fill(NaN);
  const minusDI = new Array<number>(len).fill(NaN);
  if (len <= period * 2) return { adx, plusDI, minusDI };

  const tr = new Array<number>(len).fill(0);
  const plusDM = new Array<number>(len).fill(0);
  const minusDM = new Array<number>(len).fill(0);

  for (let i = 1; i < len; i++) {
    const curr = candles[i];
    const prev = candles[i - 1];
    tr[i] = Math.max(
      curr.high - curr.low,
      Math.abs(curr.high - prev.close),
      Math.abs(curr.low - prev.close)
    );
    const upMove = curr.high - prev.high;
    const downMove = prev.low - curr.low;
    plusDM[i] = upMove > downMove && upMove > 0 ? upMove : 0;
    minusDM[i] = downMove > upMove && downMove > 0 ? downMove : 0;
  }

  let smoothTR = 0;
  let smoothPlusDM = 0;
  let smoothMinusDM = 0;
  for (let i = 1; i <= period; i++) {
    smoothTR += tr[i];
    smoothPlusDM += plusDM[i];
    smoothMinusDM += minusDM[i];
  }

  const dx = new Array<number>(len).fill(NaN);
  for (let i = period; i < len; i++) {
    if (i > period) {
      smoothTR = smoothTR - smoothTR / period + tr[i];
      smoothPlusDM = smoothPlusDM - smoothPlusDM / period + plusDM[i];
      smoothMinusDM = smoothMinusDM - smoothMinusDM / period + minusDM[i];
    }

    const pdi = smoothTR > 0 ? (smoothPlusDM / smoothTR) * 100 : 0;
    const mdi = smoothTR > 0 ? (smoothMinusDM / smoothTR) * 100 : 0;
    plusDI[i] = pdi;
    minusDI[i] = mdi;

    const diSum = pdi + mdi;
    dx[i] = diSum > 0 ? (Math.abs(pdi - mdi) / diSum) * 100 : 0;
  }

  let dxSum = 0;
  const firstAdxIdx = period * 2 - 1;
  for (let i = period; i <= firstAdxIdx; i++) {
    dxSum += dx[i];
  }
  let smoothAdx = dxSum / period;
  adx[firstAdxIdx] = smoothAdx;

  for (let i = firstAdxIdx + 1; i < len; i++) {
    smoothAdx = (smoothAdx * (period - 1) + dx[i]) / period;
    adx[i] = smoothAdx;
  }

  return { adx, plusDI, minusDI };
}

export function calcRollingVWAP(candles: Candle[], window = 20): number[] {
  const result = new Array<number>(candles.length).fill(NaN);
  let pvSum = 0;
  let vSum = 0;

  for (let i = 0; i < candles.length; i++) {
    const typical = (candles[i].high + candles[i].low + candles[i].close) / 3;
    pvSum += typical * candles[i].volume;
    vSum += candles[i].volume;

    if (i >= window) {
      const old = candles[i - window];
      const oldTypical = (old.high + old.low + old.close) / 3;
      pvSum -= oldTypical * old.volume;
      vSum -= old.volume;
    }

    result[i] = vSum > 0 ? pvSum / vSum : candles[i].close;
  }

  return result;
}

export function calcRVOL(candles: Candle[], lookback = 20): number[] {
  const result = new Array<number>(candles.length).fill(1);
  if (candles.length <= lookback) return result;

  let volSum = 0;
  for (let i = 0; i < lookback; i++) volSum += candles[i].volume;

  for (let i = lookback; i < candles.length; i++) {
    const avg = volSum / lookback;
    result[i] = avg > 0 ? candles[i].volume / avg : 1;
    volSum = volSum - candles[i - lookback].volume + candles[i].volume;
  }
  return result;
}

export function calcOBV(candles: Candle[]): number[] {
  const result = new Array<number>(candles.length).fill(0);
  for (let i = 1; i < candles.length; i++) {
    if (candles[i].close > candles[i - 1].close) {
      result[i] = result[i - 1] + candles[i].volume;
    } else if (candles[i].close < candles[i - 1].close) {
      result[i] = result[i - 1] - candles[i].volume;
    } else {
      result[i] = result[i - 1];
    }
  }
  return result;
}

export function calcMFI(candles: Candle[], period = 14): number[] {
  const result = new Array<number>(candles.length).fill(50);
  if (candles.length <= period) return result;

  const posFlow = new Array<number>(candles.length).fill(0);
  const negFlow = new Array<number>(candles.length).fill(0);

  for (let i = 1; i < candles.length; i++) {
    const tpCurr = (candles[i].high + candles[i].low + candles[i].close) / 3;
    const tpPrev =
      (candles[i - 1].high + candles[i - 1].low + candles[i - 1].close) / 3;
    const rawFlow = tpCurr * candles[i].volume;
    if (tpCurr > tpPrev) posFlow[i] = rawFlow;
    else if (tpCurr < tpPrev) negFlow[i] = rawFlow;
  }

  let posSum = 0;
  let negSum = 0;
  for (let i = 1; i <= period; i++) {
    posSum += posFlow[i];
    negSum += negFlow[i];
  }

  result[period] =
    negSum === 0
      ? posSum > 0
        ? 100
        : 50
      : 100 - 100 / (1 + posSum / negSum);

  for (let i = period + 1; i < candles.length; i++) {
    posSum = posSum - posFlow[i - period] + posFlow[i];
    negSum = negSum - negFlow[i - period] + negFlow[i];
    result[i] =
      negSum === 0
        ? posSum > 0
          ? 100
          : 50
        : 100 - 100 / (1 + posSum / negSum);
  }

  return result;
}

export function calcUpDownVolRatio(
  candles: Candle[],
  endIndex: number,
  lookback = 10
): number {
  const start = Math.max(1, endIndex - lookback + 1);
  let upVol = 0;
  let downVol = 0;

  for (let i = start; i <= endIndex; i++) {
    const c = candles[i];
    const prevClose = candles[i - 1].close;
    if (c.close >= prevClose && c.close >= c.open) {
      upVol += c.volume;
    } else if (c.close < prevClose || c.close < c.open) {
      downVol += c.volume;
    }
  }

  if (downVol <= 0) return upVol > 0 ? 3.0 : 1.0;
  return roundNum(Math.min(5, upVol / downVol), 2);
}

/**
 * Relative Strength vs IHSG (^JKSE) over `lookback` bars in percentage points.
 * Positive = stock outperforms IHSG; Negative = underperforms.
 */
export function calcRelativeStrengthVsIhsg(
  stockCandles: Candle[],
  ihsgCandles: Candle[],
  lookback = 20
): number | null {
  if (stockCandles.length <= lookback || ihsgCandles.length <= lookback) {
    return null;
  }
  const sEnd = stockCandles[stockCandles.length - 1].close;
  const sStart = stockCandles[stockCandles.length - 1 - lookback].close;
  const iEnd = ihsgCandles[ihsgCandles.length - 1].close;
  const iStart = ihsgCandles[ihsgCandles.length - 1 - lookback].close;

  if (sStart <= 0 || iStart <= 0) return null;
  const stockRet = ((sEnd - sStart) / sStart) * 100;
  const ihsgRet = ((iEnd - iStart) / iStart) * 100;
  return roundNum(stockRet - ihsgRet, 2);
}

export interface SwingStructure {
  nearestSupport: number | null;
  nearestResistance: number | null;
  recentLow: number;
  recentHigh: number;
  prev20High: number;
  prev20Low: number;
}

/**
 * Strictly causal pivot finder: only considers pivots fully confirmed
 * at or before `endIndex` (pivot index <= endIndex - right).
 */
export function findSwingStructure(
  candles: Candle[],
  endIndex: number,
  left = 3,
  right = 3,
  lookback = 75
): SwingStructure {
  const refPrice = candles[endIndex].close;
  const start = Math.max(left, endIndex - lookback);
  const maxPivotIdx = endIndex - right;

  const swingLows: number[] = [];
  const swingHighs: number[] = [];

  for (let p = start; p <= maxPivotIdx; p++) {
    let isLow = true;
    let isHigh = true;
    const pLow = candles[p].low;
    const pHigh = candles[p].high;

    for (let k = p - left; k <= p + right; k++) {
      if (k === p) continue;
      if (candles[k].low < pLow) isLow = false;
      if (candles[k].high > pHigh) isHigh = false;
      if (!isLow && !isHigh) break;
    }

    if (isLow) swingLows.push(pLow);
    if (isHigh) swingHighs.push(pHigh);
  }

  let recentLow = Infinity;
  let recentHigh = -Infinity;
  const recentStart = Math.max(0, endIndex - 24);
  for (let i = recentStart; i <= endIndex; i++) {
    if (candles[i].low < recentLow) recentLow = candles[i].low;
    if (candles[i].high > recentHigh) recentHigh = candles[i].high;
  }

  let prev20High = -Infinity;
  let prev20Low = Infinity;
  const prevStart = Math.max(0, endIndex - 20);
  for (let i = prevStart; i < endIndex; i++) {
    if (candles[i].high > prev20High) prev20High = candles[i].high;
    if (candles[i].low < prev20Low) prev20Low = candles[i].low;
  }
  if (!Number.isFinite(prev20High)) prev20High = candles[endIndex].high;
  if (!Number.isFinite(prev20Low)) prev20Low = candles[endIndex].low;

  const supportsBelow = swingLows.filter((l) => l < refPrice * 1.005);
  const resistancesAbove = swingHighs.filter((h) => h > refPrice * 0.995);

  const nearestSupport =
    supportsBelow.length > 0 ? Math.max(...supportsBelow) : null;
  const nearestResistance =
    resistancesAbove.length > 0 ? Math.min(...resistancesAbove) : null;

  return {
    nearestSupport,
    nearestResistance,
    recentLow,
    recentHigh,
    prev20High,
    prev20Low,
  };
}

/**
 * Detects classic bullish candlestick reversal/strength signals at bar `i`.
 */
export function detectBullishCandlePattern(
  candles: Candle[],
  i: number
): string | null {
  if (i < 2) return null;
  const c = candles[i];
  const prev = candles[i - 1];
  const range = c.high - c.low;
  if (range <= 0) return null;

  const body = Math.abs(c.close - c.open);
  const lowerWick = Math.min(c.open, c.close) - c.low;
  const upperWick = c.high - Math.max(c.open, c.close);
  const closePos = (c.close - c.low) / range;

  // Bullish Engulfing
  if (
    prev.close < prev.open &&
    c.close > c.open &&
    c.open <= prev.close * 1.005 &&
    c.close >= prev.open &&
    body > Math.abs(prev.close - prev.open) * 1.05
  ) {
    return "Bullish Engulfing";
  }

  // Hammer / Pin Bar Rejection
  if (
    lowerWick >= body * 1.8 &&
    lowerWick >= range * 0.52 &&
    upperWick <= range * 0.25 &&
    closePos >= 0.62
  ) {
    return "Hammer / Rejection";
  }

  // Strong Marubozu / Conviction Bullish Close
  if (c.close > c.open && body >= range * 0.68 && closePos >= 0.82) {
    return "Bullish Marubozu";
  }

  return null;
}

export interface PrecomputedIndicators {
  ema20: number[];
  ema50: number[];
  ema200: number[];
  rsi14: number[];
  macdLine: number[];
  macdSignal: number[];
  macdHist: number[];
  atr14: number[];
  adx14: number[];
  plusDI: number[];
  minusDI: number[];
  vwap: number[];
  rvol: number[];
  obv: number[];
  obvEma20: number[];
  mfi14: number[];
  avgValue20: number[];
}

export function precomputeIndicators(candles: Candle[]): PrecomputedIndicators {
  const closes = candles.map((c) => c.close);
  const valuesIdr = candles.map((c) => c.close * c.volume);

  const ema20 = calcEMA(closes, 20);
  const ema50 = calcEMA(closes, 50);
  const ema200 = calcEMA(closes, 200);
  const rsi14 = calcRSI(closes, 14);
  const { macdLine, signalLine, histogram } = calcMACD(closes, 12, 26, 9);
  const atr14 = calcATR(candles, 14);
  const { adx, plusDI, minusDI } = calcADX(candles, 14);
  const vwap = calcRollingVWAP(candles, 20);
  const rvol = calcRVOL(candles, 20);
  const obv = calcOBV(candles);
  const obvEma20 = calcEMA(obv, 20);
  const mfi14 = calcMFI(candles, 14);
  const avgValue20 = calcSMA(valuesIdr, 20);

  return {
    ema20,
    ema50,
    ema200,
    rsi14,
    macdLine,
    macdSignal: signalLine,
    macdHist: histogram,
    atr14,
    adx14: adx,
    plusDI,
    minusDI,
    vwap,
    rvol,
    obv,
    obvEma20,
    mfi14,
    avgValue20,
  };
}
