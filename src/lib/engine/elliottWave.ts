import {
  Candle,
  ConfidenceLevel,
  ElliottWaveAnalysis,
  Timeframe,
  WaveEntryQuality,
  WavePhase,
  WavePivot,
} from "@/lib/types";
import { roundIdxPrice } from "@/lib/engine/idxTick";
import { roundNum } from "@/lib/engine/indicators";
import { formatIdrPrice } from "@/lib/format";

interface RawPivot {
  index: number;
  time: number;
  price: number;
  kind: "HIGH" | "LOW";
}

function getMinZigZagPct(tf: Timeframe): number {
  switch (tf) {
    case "1h":
      return 0.024; // 2.4%
    case "1d":
      return 0.05; // 5.0%
    case "1w":
      return 0.095; // 9.5%
  }
}

/**
 * Strictly causal ATR-adaptive ZigZag pivot extractor.
 * Scans candles [startIdx..endIndex] and only commits a pivot once price
 * reverses by at least `max(atrMult * ATR, minPct * pivotPrice)`.
 */
export function extractZigZagPivots(
  candles: Candle[],
  atrArr: number[],
  endIndex: number,
  timeframe: Timeframe,
  lookback = 180
): RawPivot[] {
  const startIdx = Math.max(0, endIndex - lookback);
  if (endIndex - startIdx < 15) return [];

  const minPct = getMinZigZagPct(timeframe);
  const atrMult = timeframe === "1h" ? 2.4 : timeframe === "1d" ? 2.3 : 2.1;

  const pivots: RawPivot[] = [];
  let trend: "UP" | "DOWN" | null = null;
  let extremeIdx = startIdx;
  let extremeHigh = candles[startIdx].high;
  let extremeLow = candles[startIdx].low;

  const getThreshold = (idx: number, refPrice: number): number => {
    const atr = Number.isFinite(atrArr[idx]) ? atrArr[idx] : refPrice * 0.02;
    return Math.max(atr * atrMult, refPrice * minPct);
  };

  for (let i = startIdx + 1; i <= endIndex; i++) {
    const c = candles[i];
    if (trend === null) {
      if (c.high > extremeHigh) {
        extremeHigh = c.high;
        extremeIdx = i;
      }
      if (c.low < extremeLow) {
        extremeLow = c.low;
        extremeIdx = i;
      }
      const thresh = getThreshold(i, c.close);
      if (extremeHigh - extremeLow >= thresh) {
        // Decide initial direction by which extreme happened earlier
        let firstLowIdx = startIdx;
        let firstHighIdx = startIdx;
        for (let k = startIdx; k <= i; k++) {
          if (candles[k].low === extremeLow) firstLowIdx = k;
          if (candles[k].high === extremeHigh) firstHighIdx = k;
        }
        if (firstLowIdx <= firstHighIdx) {
          pivots.push({
            index: firstLowIdx,
            time: candles[firstLowIdx].time,
            price: extremeLow,
            kind: "LOW",
          });
          trend = "UP";
          extremeIdx = firstHighIdx;
          extremeHigh = candles[firstHighIdx].high;
        } else {
          pivots.push({
            index: firstHighIdx,
            time: candles[firstHighIdx].time,
            price: extremeHigh,
            kind: "HIGH",
          });
          trend = "DOWN";
          extremeIdx = firstLowIdx;
          extremeLow = candles[firstLowIdx].low;
        }
      }
    } else if (trend === "UP") {
      if (c.high >= extremeHigh) {
        extremeHigh = c.high;
        extremeIdx = i;
      } else {
        const thresh = getThreshold(i, extremeHigh);
        if (extremeHigh - c.low >= thresh) {
          pivots.push({
            index: extremeIdx,
            time: candles[extremeIdx].time,
            price: extremeHigh,
            kind: "HIGH",
          });
          trend = "DOWN";
          extremeIdx = i;
          extremeLow = c.low;
        }
      }
    } else {
      if (c.low <= extremeLow) {
        extremeLow = c.low;
        extremeIdx = i;
      } else {
        const thresh = getThreshold(i, extremeLow);
        if (c.high - extremeLow >= thresh) {
          pivots.push({
            index: extremeIdx,
            time: candles[extremeIdx].time,
            price: extremeLow,
            kind: "LOW",
          });
          trend = "UP";
          extremeIdx = i;
          extremeHigh = c.high;
        }
      }
    }
  }

  // Append current uncommitted swing extreme so the developing wave is represented
  if (trend === "UP" && extremeIdx > (pivots[pivots.length - 1]?.index ?? -1)) {
    pivots.push({
      index: extremeIdx,
      time: candles[extremeIdx].time,
      price: extremeHigh,
      kind: "HIGH",
    });
  } else if (
    trend === "DOWN" &&
    extremeIdx > (pivots[pivots.length - 1]?.index ?? -1)
  ) {
    pivots.push({
      index: extremeIdx,
      time: candles[extremeIdx].time,
      price: extremeLow,
      kind: "LOW",
    });
  }

  return pivots;
}

function buildBaseWave(
  candles: Candle[],
  endIndex: number,
  rawPivots: RawPivot[]
): ElliottWaveAnalysis {
  const recent = rawPivots.slice(-4).map((p, idx) => ({
    time: p.time,
    price: p.price,
    label: idx === 0 ? "0" : p.kind === "HIGH" ? "H" : "L",
    kind: p.kind,
  }));

  return {
    phase: "BASE",
    shortBadge: "Base",
    statusLabel: "Fase Base / Konsolidasi",
    entryQuality: "GOOD",
    confidence: "LOW",
    fibRetracementPct: null,
    projectedTarget: null,
    invalidationPrice: null,
    pivots: recent,
    summary: `Struktur gelombang pada ${formatIdrPrice(candles[endIndex].close)} masih membentuk konsolidasi/base — tunggu breakout impulsif atau pantulan support yang lebih jelas.`,
  };
}

/**
 * Deterministic algorithmic Elliott Wave + Fibonacci estimator at bar `endIndex`.
 * Strictly causal (uses only bars <= endIndex).
 */
export function detectElliottWaveAtBar(
  candles: Candle[],
  atrArr: number[],
  endIndex: number,
  timeframe: Timeframe
): ElliottWaveAnalysis {
  const rawPivots = extractZigZagPivots(candles, atrArr, endIndex, timeframe);
  const currentBar = candles[endIndex];
  const price = currentBar.close;

  if (rawPivots.length < 3) {
    return buildBaseWave(candles, endIndex, rawPivots);
  }

  // Append live price point if last extreme occurred earlier than endIndex
  const lastRaw = rawPivots[rawPivots.length - 1];
  const developingKind: "HIGH" | "LOW" = lastRaw.kind === "HIGH" ? "LOW" : "HIGH";
  const hasLiveTail = lastRaw.index < endIndex - 1;
  const seq: Array<RawPivot & { isDeveloping?: boolean }> = hasLiveTail
    ? [
        ...rawPivots,
        {
          index: endIndex,
          time: currentBar.time,
          price,
          kind: developingKind,
          isDeveloping: true,
        },
      ]
    : rawPivots.map((p, idx) => ({
        ...p,
        isDeveloping: idx === rawPivots.length - 1,
      }));

  const n = seq.length;

  // --- CASE 1: Check 5-wave / 4-wave Bullish Impulse (L-H-L-H-L-H or L-H-L-H-L) ---
  // Look for Wave 5 (6 points: 0[L], 1[H], 2[L], 3[H], 4[L], 5[H])
  if (n >= 6) {
    const [p0, p1, p2, p3, p4, p5] = seq.slice(n - 6);
    if (
      p0.kind === "LOW" &&
      p1.kind === "HIGH" &&
      p2.kind === "LOW" &&
      p3.kind === "HIGH" &&
      p4.kind === "LOW" &&
      p5.kind === "HIGH"
    ) {
      const w1 = p1.price - p0.price;
      const w3 = p3.price - p2.price;
      const w5 = p5.price - p4.price;
      const validImpulse =
        w1 > 0 &&
        p2.price > p0.price &&
        p3.price > p1.price &&
        p4.price > p1.price * 0.985 && // Elliott no-overlap (with tiny 1.5% IDX wick tolerance)
        p5.price > p3.price &&
        w3 >= Math.min(w1, w5) * 0.9; // Wave 3 is not the shortest

      if (validImpulse) {
        const w3Ratio = w3 / w1;
        const confidence: ConfidenceLevel =
          w3Ratio >= 1.25 && p4.price >= p1.price ? "HIGH" : "MEDIUM";
        const target = roundIdxPrice(p4.price + w1 * 1.0, "nearest");
        const inv = roundIdxPrice(p4.price, "floor");

        return {
          phase: "WAVE_5",
          shortBadge: "Wave 5",
          statusLabel: "Wave 5 • Fase Akhir Tren (Waspada)",
          entryQuality: "CAUTION",
          confidence,
          fibRetracementPct: roundNum(((p3.price - p4.price) / Math.max(w3, 1)) * 100, 1),
          projectedTarget: target > price ? target : roundIdxPrice(p5.price * 1.05, "nearest"),
          invalidationPrice: inv,
          pivots: [p0, p1, p2, p3, p4, p5].map((p, idx) => ({
            time: p.time,
            price: p.price,
            label: String(idx),
            kind: p.kind,
            isDeveloping: p.isDeveloping,
          })),
          summary: `Tren naik memasuki kaki impulsif ke-5 di atas puncak Wave 3 (${formatIdrPrice(p3.price)}). Jangan FOMO mengejar harga jauh — rawan profit taking menuju koreksi ABC.`,
        };
      }
    }
  }

  // Look for Wave 4 (5 points: 0[L], 1[H], 2[L], 3[H], 4[L])
  if (n >= 5) {
    const [p0, p1, p2, p3, p4] = seq.slice(n - 5);
    if (
      p0.kind === "LOW" &&
      p1.kind === "HIGH" &&
      p2.kind === "LOW" &&
      p3.kind === "HIGH" &&
      p4.kind === "LOW"
    ) {
      const w1 = p1.price - p0.price;
      const w3 = p3.price - p2.price;
      const retrace4 = w3 > 0 ? (p3.price - p4.price) / w3 : 1;

      if (
        w1 > 0 &&
        w3 > 0 &&
        p2.price > p0.price &&
        p3.price > p1.price &&
        p4.price >= p1.price * 0.98 &&
        retrace4 >= 0.18 &&
        retrace4 <= 0.62
      ) {
        const confidence: ConfidenceLevel =
          retrace4 >= 0.236 && retrace4 <= 0.5 && p4.price > p1.price
            ? "HIGH"
            : "MEDIUM";
        const targetW5 = roundIdxPrice(p4.price + w1 * 1.0, "nearest");
        const inv = roundIdxPrice(p1.price * 0.99, "floor");

        return {
          phase: "WAVE_4",
          shortBadge: "Wave 4",
          statusLabel: "Wave 4 • Konsolidasi Sehat",
          entryQuality: "GOOD",
          confidence,
          fibRetracementPct: roundNum(retrace4 * 100, 1),
          projectedTarget: targetW5,
          invalidationPrice: inv,
          pivots: [p0, p1, p2, p3, p4].map((p, idx) => ({
            time: p.time,
            price: p.price,
            label: String(idx),
            kind: p.kind,
            isDeveloping: p.isDeveloping,
          })),
          summary: `Koreksi Wave 4 (${roundNum(retrace4 * 100, 1)}% dari Wave 3) masih bertahan di atas puncak Wave 1 (${formatIdrPrice(p1.price)}). Peluang BOW/swing menuju proyeksi Wave 5 di ${formatIdrPrice(targetW5)}.`,
        };
      }
    }
  }

  // Look for Wave 3 (4 points: 0[L], 1[H], 2[L], 3[H])
  if (n >= 4) {
    const [p0, p1, p2, p3] = seq.slice(n - 4);
    if (
      p0.kind === "LOW" &&
      p1.kind === "HIGH" &&
      p2.kind === "LOW" &&
      p3.kind === "HIGH"
    ) {
      const w1 = p1.price - p0.price;
      const retrace2 = w1 > 0 ? (p1.price - p2.price) / w1 : 1;
      if (w1 > 0 && p2.price > p0.price && p3.price > p1.price && retrace2 <= 0.92) {
        const w3Ext = (p3.price - p2.price) / w1;
        const target1618 = roundIdxPrice(p2.price + w1 * 1.618, "nearest");
        const target =
          target1618 > price ? target1618 : roundIdxPrice(p2.price + w1 * 2.0, "nearest");
        const inv = roundIdxPrice(p2.price, "floor");
        const confidence: ConfidenceLevel =
          retrace2 >= 0.32 && retrace2 <= 0.786 ? "HIGH" : "MEDIUM";

        return {
          phase: "WAVE_3",
          shortBadge: "Wave 3",
          statusLabel: "Wave 3 • Momentum Utama",
          entryQuality: w3Ext > 1.75 ? "CAUTION" : "PRIME",
          confidence,
          fibRetracementPct: roundNum(retrace2 * 100, 1),
          projectedTarget: target,
          invalidationPrice: inv,
          pivots: [p0, p1, p2, p3].map((p, idx) => ({
            time: p.time,
            price: p.price,
            label: String(idx),
            kind: p.kind,
            isDeveloping: p.isDeveloping,
          })),
          summary: `Sedang berada di Wave 3 impulsif (ekstensi ${roundNum(w3Ext * 100, 0)}% Wave 1) setelah menembus puncak Wave 1 (${formatIdrPrice(p1.price)}). Target proyeksi Fib di area ${formatIdrPrice(target)}.`,
        };
      }
    }
  }

  // --- CASE 2: Check Corrective A-B-C (4 points: 0[H], A[L], B[H], C[L]) ---
  if (n >= 4) {
    const [p0, pA, pB, pC] = seq.slice(n - 4);
    if (
      p0.kind === "HIGH" &&
      pA.kind === "LOW" &&
      pB.kind === "HIGH" &&
      pC.kind === "LOW"
    ) {
      const legA = p0.price - pA.price;
      const retraceB = legA > 0 ? (pB.price - pA.price) / legA : 0;
      const legC = pB.price - pC.price;

      if (legA > 0 && pB.price < p0.price && pC.price <= pA.price * 1.015) {
        const cToA = legC / legA;
        const nearEndC = cToA >= 0.85 && cToA <= 1.38;
        const confidence: ConfidenceLevel =
          retraceB >= 0.3 && retraceB <= 0.786 ? "HIGH" : "MEDIUM";
        const inv = roundIdxPrice(pC.price * 0.97, "floor");
        const reboundTarget = roundIdxPrice(pB.price, "nearest");

        return {
          phase: "WAVE_C",
          shortBadge: "Wave C",
          statusLabel: nearEndC
            ? "Wave C • Area Akhir Koreksi"
            : "Wave C • Fase Koreksi Turun",
          entryQuality: nearEndC ? "CAUTION" : "AVOID",
          confidence,
          fibRetracementPct: roundNum(cToA * 100, 1),
          projectedTarget: reboundTarget,
          invalidationPrice: inv,
          pivots: [
            { time: p0.time, price: p0.price, label: "0", kind: p0.kind },
            { time: pA.time, price: pA.price, label: "A", kind: pA.kind },
            { time: pB.time, price: pB.price, label: "B", kind: pB.kind },
            {
              time: pC.time,
              price: pC.price,
              label: "C",
              kind: pC.kind,
              isDeveloping: pC.isDeveloping,
            },
          ],
          summary: `Struktur koreksi A-B-C (kaki C = ${roundNum(cToA * 100, 0)}% panjang A). ${
            nearEndC
              ? "Mendekati area jenuh koreksi — pantau candle reversal & volume sebelum BOW."
              : "Tekanan koreksi masih berlangsung — jangan tangkap pisau jatuh."
          }`,
        };
      }
    }
  }

  // --- CASE 3: Check Wave 2 Pullback (3 points: 0[L], 1[H], 2[L]) ---
  if (n >= 3) {
    const [p0, p1, p2] = seq.slice(n - 3);
    if (p0.kind === "LOW" && p1.kind === "HIGH" && p2.kind === "LOW") {
      const w1 = p1.price - p0.price;
      const retrace2 = w1 > 0 ? (p1.price - p2.price) / w1 : 1;

      if (w1 > 0 && p2.price > p0.price && retrace2 >= 0.22 && retrace2 <= 0.85) {
        const isGoldenZone = retrace2 >= 0.35 && retrace2 <= 0.68;
        const confidence: ConfidenceLevel = isGoldenZone ? "HIGH" : "MEDIUM";
        const targetW3 = roundIdxPrice(p2.price + w1 * 1.618, "nearest");
        const inv = roundIdxPrice(p0.price, "floor");

        return {
          phase: "WAVE_2",
          shortBadge: "Wave 2",
          statusLabel: isGoldenZone
            ? "Wave 2 • Zona BOW Ideal"
            : "Wave 2 • Pullback Awal",
          entryQuality: "PRIME",
          confidence,
          fibRetracementPct: roundNum(retrace2 * 100, 1),
          projectedTarget: targetW3,
          invalidationPrice: inv,
          pivots: [p0, p1, p2].map((p, idx) => ({
            time: p.time,
            price: p.price,
            label: String(idx),
            kind: p.kind,
            isDeveloping: p.isDeveloping,
          })),
          summary: `Pullback Wave 2 terkoreksi ${roundNum(retrace2 * 100, 1)}% dari Wave 1 tanpa menembus dasar ${formatIdrPrice(p0.price)}. Zona favorit Buy on Weakness menuju proyeksi Wave 3 di ${formatIdrPrice(targetW3)}.`,
        };
      }
    }

    // Check Wave B bounce (3 points: 0[H], A[L], B[H] where B < 0)
    if (p0.kind === "HIGH" && p1.kind === "LOW" && p2.kind === "HIGH") {
      const legA = p0.price - p1.price;
      const retraceB = legA > 0 ? (p2.price - p1.price) / legA : 0;

      if (legA > 0 && p2.price < p0.price && retraceB >= 0.2 && retraceB <= 0.85) {
        return {
          phase: "WAVE_B",
          shortBadge: "Wave B",
          statusLabel: "Wave B • Pantulan Koreksi (Hati-hati)",
          entryQuality: "AVOID",
          confidence: retraceB >= 0.382 && retraceB <= 0.65 ? "MEDIUM" : "LOW",
          fibRetracementPct: roundNum(retraceB * 100, 1),
          projectedTarget: roundIdxPrice(p0.price, "nearest"),
          invalidationPrice: roundIdxPrice(p1.price, "floor"),
          pivots: [
            { time: p0.time, price: p0.price, label: "0", kind: p0.kind },
            { time: p1.time, price: p1.price, label: "A", kind: p1.kind },
            {
              time: p2.time,
              price: p2.price,
              label: "B",
              kind: p2.kind,
              isDeveloping: p2.isDeveloping,
            },
          ],
          summary: `Pantulan lower-high (Wave B, retrace ${roundNum(retraceB * 100, 1)}% dari turun A) di bawah puncak ${formatIdrPrice(p0.price)}. Rawan bull trap kecuali mampu breakout volume di atas ${formatIdrPrice(p0.price)}.`,
        };
      }

      // If p2 > p0, this is a fresh bullish breakout leg -> Wave 1!
      if (p2.price >= p0.price) {
        const w1 = p2.price - p1.price;
        return {
          phase: "WAVE_1",
          shortBadge: "Wave 1",
          statusLabel: "Wave 1 • Awal Pembalikan Tren",
          entryQuality: "GOOD",
          confidence: "MEDIUM",
          fibRetracementPct: null,
          projectedTarget: roundIdxPrice(p2.price + w1 * 0.618, "nearest"),
          invalidationPrice: roundIdxPrice(p1.price, "floor"),
          pivots: [
            { time: p1.time, price: p1.price, label: "0", kind: p1.kind },
            {
              time: p2.time,
              price: p2.price,
              label: "1",
              kind: p2.kind,
              isDeveloping: p2.isDeveloping,
            },
          ],
          summary: `Kaki kenaikan awal (Wave 1) berhasil melewati swing high sebelumnya (${formatIdrPrice(p0.price)}). Menarik untuk momentum awal atau tunggu pullback Wave 2.`,
        };
      }
    }
  }

  // Fallback Wave A if last leg is sharp drop below prior low
  const pPrev = seq[n - 2];
  const pLast = seq[n - 1];
  if (pPrev.kind === "HIGH" && pLast.kind === "LOW") {
    return {
      phase: "WAVE_A",
      shortBadge: "Wave A",
      statusLabel: "Wave A • Awal Fase Koreksi",
      entryQuality: "AVOID",
      confidence: "LOW",
      fibRetracementPct: null,
      projectedTarget: null,
      invalidationPrice: roundIdxPrice(pLast.price, "floor"),
      pivots: [
        { time: pPrev.time, price: pPrev.price, label: "0", kind: pPrev.kind },
        {
          time: pLast.time,
          price: pLast.price,
          label: "A",
          kind: pLast.kind,
          isDeveloping: pLast.isDeveloping,
        },
      ],
      summary: `Harga mulai terkoreksi dari puncak ${formatIdrPrice(pPrev.price)} (indikasi awal Wave A). Tunggu terbentuknya support kuat sebelum entry.`,
    };
  }

  return buildBaseWave(candles, endIndex, rawPivots);
}
