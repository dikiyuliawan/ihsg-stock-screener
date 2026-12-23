import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import {
  buildIdxConfluenceTags,
  normalizeIdxConglomerate,
  normalizeIdxFinancials,
  normalizeIdxOwnership,
  normalizeIdxShareholders,
} from "@/lib/panggil/normalize";
import {
  computeConglomerateBreadth,
  getPrimaryConglomerateForTicker,
} from "@/lib/market/conglomerates";
import { executePanggilFreeIdxOp } from "@/lib/panggil/client";
import { StockSetup } from "@/lib/types";

describe("Panggil.net IDX Normalizers", () => {
  it("parses official Panggil Showcase idx.ownership foreignPctByMonth payload accurately", () => {
    // Official payload structure from panggil.net/id/showcase/porsi-asing
    const sample = {
      ticker: "BBCA",
      asOf: "2026-11-30",
      foreignPctByMonth: {
        "2025-11-28": 33.4567,
        "2025-12-30": 33.2911,
        "2026-08-31": 29.4611,
        "2026-09-30": 29.3125,
        "2026-10-30": 28.6022,
        "2026-11-30": 28.8809,
      },
    };

    const result = normalizeIdxOwnership(sample);
    expect(result).not.toBeNull();
    expect(result?.asOf).toBe("2026-11-30");
    expect(result?.latestForeignPct).toBe(28.88);
    expect(result?.latestLocalPct).toBe(71.12);
    expect(result?.series).toHaveLength(6);
    expect(result?.delta1mPp).toBeCloseTo(0.28, 2);
    expect(result?.delta3mPp).toBeCloseTo(-0.58, 2);
    expect(result?.delta12mPp).toBeCloseTo(-4.58, 2);
    expect(result?.trend).toBe("DISTRIBUTING");
  });

  it("classifies accumulating foreign flow and builds positive confluence tags", () => {
    const sample = {
      ticker: "BREN",
      asOf: "2026-11-30",
      foreignPctByMonth: {
        "2026-08-31": 10.0,
        "2026-09-30": 10.4,
        "2026-10-30": 10.9,
        "2026-11-30": 11.5,
      },
    };

    const ownership = normalizeIdxOwnership(sample);
    expect(ownership?.trend).toBe("ACCUMULATING");
    expect(ownership?.delta3mPp).toBe(1.5);

    const shareholders = normalizeIdxShareholders({
      asOf: "2026-11-30",
      previousAsOf: "2026-10-30",
      shareholders: [
        {
          name: "PT Barito Pacific Tbk",
          ownershipPct: 64.66,
          changePp: 0.35,
          shares: 86500000000,
        },
        {
          name: "Green Era Energy Pte Ltd",
          ownershipPct: 23.6,
          changePp: 0,
          shares: 31500000000,
        },
      ],
    });

    expect(shareholders?.holders).toHaveLength(2);
    expect(shareholders?.totalMajorPct).toBe(88.26);

    const financials = normalizeIdxFinancials({
      period: "2026Q3",
      growthYoYPct: { revenue: 18.4, netIncome: 24.5 },
      marginPct: { gross: 58.2, operating: 47.1, net: 31.6 },
    });

    expect(financials?.period).toBe("2026Q3");
    expect(financials?.netIncomeGrowthYoYPct).toBe(24.5);
    expect(financials?.netMarginPct).toBe(31.6);

    const conglomerate = normalizeIdxConglomerate("BREN", {
      asOf: "2026-11-30",
      groupName: "Barito Group",
      relatedTickers: ["BRPT", "TPIA", "CUAN", "PTRO", "CDIA"],
    });

    expect(conglomerate.source).toBe("hybrid");
    expect(conglomerate.groupName).toBe("Barito Group");
    expect(conglomerate.relatedTickers).toContain("CDIA");
    expect(conglomerate.relatedTickers).toContain("PTRO");
    expect(conglomerate.relatedTickers).not.toContain("BREN");

    const tags = buildIdxConfluenceTags({
      conglomerate,
      ownership,
      shareholders,
      financials,
    });
    expect(tags.map((t) => t.id)).toEqual([
      "foreign-accum",
      "holder-buy",
      "earnings-growth",
    ]);
  });

  it("handles not_covered payloads gracefully without throwing", () => {
    expect(normalizeIdxOwnership({ status: "not_covered" })).toBeNull();
    expect(normalizeIdxShareholders({ status: "not_covered" })).toBeNull();
    expect(normalizeIdxFinancials({ status: "not_covered" })).toBeNull();

    const fallback = normalizeIdxConglomerate("BBCA", {
      status: "not_covered",
    });
    expect(fallback.source).toBe("local");
    expect(fallback.groupName).toBe("Grup Djarum");
    expect(fallback.relatedTickers).toContain("TOWR");
  });
});

describe("Conglomerate Breadth & Rotation Analyzer", () => {
  const makeMockSetup = (
    ticker: string,
    overrides: Partial<StockSetup> = {}
  ): StockSetup =>
    ({
      ticker,
      yahooSymbol: `${ticker}.JK`,
      name: `${ticker} Tbk`,
      sector: "Energi & Tambang",
      groups: ["POPULAR"],
      timeframe: "1d",
      htfTimeframe: "1w",
      currentPrice: 1000,
      previousClose: 980,
      changePct: 2.04,
      dayHigh: 1020,
      dayLow: 980,
      action: "BUY",
      strategy: "VOLUME_BREAKOUT",
      marketRegime: "UPTREND",
      entry: {
        ideal: 1000,
        zoneLow: 980,
        zoneHigh: 1010,
        type: "BREAKOUT_BUY",
        distanceFromCurrentPct: 0,
      },
      stopLoss: { price: 940, distancePct: 6 },
      takeProfits: {
        tp1: { price: 1090, pct: 9, rr: 1.5 },
        tp2: { price: 1150, pct: 15, rr: 2.5 },
        tp3: { price: 1240, pct: 24, rr: 4.0 },
      },
      invalidation: { price: 940, rule: "Close < 940" },
      wave: {
        phase: "WAVE_3",
        shortBadge: "Wave 3",
        statusLabel: "Wave 3",
        entryQuality: "PRIME",
        confidence: "HIGH",
        fibRetracementPct: null,
        projectedTarget: 1200,
        invalidationPrice: 940,
        pivots: [],
        summary: "Impulse",
      },
      volume: {
        rvol: 2.1,
        avgValueIdr: 150e9,
        lastValueIdr: 300e9,
        obvTrend: "ACCUMULATION",
        mfi14: 65,
        upDownVolRatio: 1.8,
        volumeSignal: "VOLUME_BREAKOUT",
        isLiquid: true,
        summary: "Breakout",
      },
      indicators: {
        ema20: 950,
        ema50: 900,
        ema200: 850,
        rsi14: 62,
        macdLine: 10,
        macdSignal: 6,
        macdHist: 4,
        adx14: 28,
        atr14: 30,
        atrPct: 3,
        vwap: 990,
        htfTrend: "BULLISH",
        rsVsIhsgPct: 4.5,
        candlePattern: null,
        nearestSupport: 940,
        nearestResistance: 1100,
      },
      probability: {
        tp1Prob: 64,
        tp2Prob: 45,
        confidence: "HIGH",
        expectedValueR: 0.6,
        sampleSize: 20,
        historicalWinRateTp1: 65,
        historicalWinRateTp2: 45,
        profitFactor: 1.8,
      },
      score: {
        trend: 22,
        volume: 22,
        momentum: 13,
        wave: 18,
        riskReward: 12,
        total: 87,
      },
      reasons: [],
      warnings: [],
      updatedAt: Date.now(),
      ...overrides,
    }) as StockSetup;

  it("detects HOT_RALLY group, leader, and BOW sympathy laggard", () => {
    expect(getPrimaryConglomerateForTicker("BREN")?.id).toBe("barito");

    const setups = [
      makeMockSetup("BREN", {
        changePct: 5.5,
        score: { trend: 23, volume: 23, momentum: 14, wave: 18, riskReward: 12, total: 90 },
      }),
      makeMockSetup("CUAN", {
        changePct: 3.2,
        score: { trend: 20, volume: 20, momentum: 12, wave: 16, riskReward: 12, total: 80 },
      }),
      makeMockSetup("PTRO", {
        changePct: -0.5,
        action: "WATCHLIST",
        strategy: "BUY_ON_WEAKNESS",
        wave: {
          phase: "WAVE_2",
          shortBadge: "Wave 2",
          statusLabel: "Wave 2",
          entryQuality: "PRIME",
          confidence: "HIGH",
          fibRetracementPct: 50,
          projectedTarget: 1200,
          invalidationPrice: 900,
          pivots: [],
          summary: "Pullback",
        },
        score: { trend: 18, volume: 18, momentum: 10, wave: 18, riskReward: 12, total: 76 },
      }),
    ];

    const breadth = computeConglomerateBreadth(setups);
    const barito = breadth.find((b) => b.group.id === "barito");
    expect(barito).toBeDefined();
    expect(barito?.rotationStatus).toBe("HOT_RALLY");
    expect(barito?.leader?.ticker).toBe("BREN");
    expect(barito?.laggardCandidate?.ticker).toBe("PTRO");
    expect(barito?.unscannedTickers).toEqual(["BRPT", "TPIA"]);
  });
});

describe("Panggil.net Client Guardrails", () => {
  const originalKey = process.env.PANGGIL_KEY;

  beforeEach(() => {
    process.env.PANGGIL_KEY = "pg_live_test_key_0123456789abcdef";
  });

  afterEach(() => {
    if (originalKey === undefined) {
      delete process.env.PANGGIL_KEY;
    } else {
      process.env.PANGGIL_KEY = originalKey;
    }
  });

  it("sends X-Max-Charge-Idr: 0, Idempotency-Key, and polls pending results", async () => {
    const calls: Array<{ url: string; init?: RequestInit }> = [];

    const mockFetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      calls.push({ url, init });

      if (url.endsWith("/v1/query")) {
        return new Response(
          JSON.stringify({ state: "pending", retryAfterSeconds: 0.01 }),
          { status: 202, headers: { "Content-Type": "application/json" } }
        );
      }

      return new Response(
        JSON.stringify({
          state: "settled",
          chargedIdr: 0,
          data: [{ ticker: "BBCA", asOf: "2026-11-30", foreignPctByMonth: { "2026-11-30": 28.88 } }],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    }) as unknown as typeof fetch;

    const data = await executePanggilFreeIdxOp("idx.ownership", "bbca.jk", mockFetch);
    expect(calls).toHaveLength(2);
    expect(calls[0].url).toBe("https://panggil.net/v1/query");
    const headers = calls[0].init?.headers as Record<string, string>;
    expect(headers["X-Max-Charge-Idr"]).toBe("0");
    expect(headers["Idempotency-Key"]).toBeTruthy();
    expect(JSON.parse(String(calls[0].init?.body))).toEqual({
      op: "idx.ownership",
      q: "BBCA",
    });
    expect(calls[1].url).toContain("/v1/results/");
    expect((data as { ticker: string }).ticker).toBe("BBCA");
  });
});
