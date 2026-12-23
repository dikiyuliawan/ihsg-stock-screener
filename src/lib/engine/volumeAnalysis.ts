import { Candle, ObvTrend, Timeframe, VolumeMetrics, VolumeSignal } from "@/lib/types";
import {
  calcUpDownVolRatio,
  PrecomputedIndicators,
  roundNum,
} from "@/lib/engine/indicators";
import { formatCompactIdr } from "@/lib/format";

function getLiquidityThresholdIdr(tf: Timeframe): number {
  switch (tf) {
    case "1h":
      return 600_000_000; // Rp 600 Jt / jam
    case "1d":
      return 5_000_000_000; // Rp 5 Miliar / hari
    case "1w":
      return 25_000_000_000; // Rp 25 Miliar / minggu
  }
}

export function analyzeVolumeAtBar(
  candles: Candle[],
  ind: PrecomputedIndicators,
  i: number,
  timeframe: Timeframe
): VolumeMetrics {
  const c = candles[i];
  const prevClose = i > 0 ? candles[i - 1].close : c.open;
  const rvol = roundNum(Number.isFinite(ind.rvol[i]) ? ind.rvol[i] : 1, 2);
  const mfi14 = roundNum(Number.isFinite(ind.mfi14[i]) ? ind.mfi14[i] : 50, 1);

  const lastValueIdr = c.close * c.volume;
  const avgValueIdr = Number.isFinite(ind.avgValue20[i])
    ? ind.avgValue20[i]
    : lastValueIdr;
  const isLiquid = avgValueIdr >= getLiquidityThresholdIdr(timeframe);

  const obv = ind.obv[i];
  const obvEma = ind.obvEma20[i];
  const obvPrev = ind.obv[Math.max(0, i - 5)];

  let obvTrend: ObvTrend = "NEUTRAL";
  if (Number.isFinite(obvEma)) {
    if (obv > obvEma && obv >= obvPrev) obvTrend = "ACCUMULATION";
    else if (obv < obvEma && obv <= obvPrev) obvTrend = "DISTRIBUTION";
  }

  const upDownVolRatio = calcUpDownVolRatio(candles, i, 10);

  const isGreen = c.close > c.open || c.close > prevClose;
  const isRed = c.close < c.open && c.close < prevClose;
  const range = Math.max(c.high - c.low, 1e-6);
  const closePos = (c.close - c.low) / range;

  let volumeSignal: VolumeSignal = "NETRAL";
  let summary = `Volume relatif ${rvol}x rata-rata 20 bar dengan nilai transaksi rata-rata ${formatCompactIdr(avgValueIdr)}.`;

  if (rvol >= 1.5 && isGreen && closePos >= 0.55 && obvTrend !== "DISTRIBUTION") {
    volumeSignal = "VOLUME_BREAKOUT";
    summary = `Lonjakan volume ${rvol}x rata-rata disertai closing kuat (${Math.round(closePos * 100)}% range) — indikasi minat beli agresif.`;
  } else if (
    isRed &&
    rvol >= 1.4 &&
    closePos <= 0.45 &&
    (obvTrend === "DISTRIBUTION" || upDownVolRatio < 0.85)
  ) {
    volumeSignal = "DISTRIBUSI";
    summary = `Tekanan jual besar (RVOL ${rvol}x pada candle merah, OBV melemah) — waspada fase distribusi.`;
  } else if (
    !isGreen &&
    rvol <= 0.85 &&
    upDownVolRatio >= 0.95 &&
    obvTrend !== "DISTRIBUTION"
  ) {
    volumeSignal = "DRY_UP_PULLBACK";
    summary = `Volume koreksi menyusut (${rvol}x rata-rata) — tekanan jual melemah, sehat untuk Buy on Weakness.`;
  } else if (
    (obvTrend === "ACCUMULATION" && upDownVolRatio >= 1.2) ||
    (rvol >= 1.2 && isGreen && mfi14 >= 48)
  ) {
    volumeSignal = "AKUMULASI";
    summary = `Aliran dana positif (rasio vol naik/turun ${upDownVolRatio}x, MFI ${mfi14}) menandakan akumulasi bertahap.`;
  }

  return {
    rvol,
    avgValueIdr,
    lastValueIdr,
    obvTrend,
    mfi14,
    upDownVolRatio,
    volumeSignal,
    isLiquid,
    summary,
  };
}
