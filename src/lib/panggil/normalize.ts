import {
  ConglomerateIntel,
  FinancialsSummary,
  ForeignFlowTrend,
  ForeignOwnershipPoint,
  ForeignOwnershipSummary,
  IdxConfluenceTag,
  ShareholderEntry,
  ShareholdersSummary,
} from "@/lib/types";
import { getLocalConglomeratesForTicker } from "@/lib/market/conglomerates";

type UnknownRecord = Record<string, unknown>;

function asRecord(val: unknown): UnknownRecord | null {
  if (val && typeof val === "object" && !Array.isArray(val)) {
    return val as UnknownRecord;
  }
  return null;
}

function asString(val: unknown): string | null {
  if (typeof val === "string" && val.trim().length > 0) {
    return val.trim();
  }
  return null;
}

function asNumber(val: unknown): number | null {
  if (typeof val === "number" && Number.isFinite(val)) return val;
  if (typeof val === "string") {
    const cleaned = val.replace(/[%,\s]/g, "").trim();
    if (!cleaned) return null;
    const n = Number(cleaned);
    if (Number.isFinite(n)) return n;
  }
  return null;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function isNotCovered(rec: UnknownRecord | null): boolean {
  if (!rec) return true;
  const status = asString(rec.status)?.toLowerCase();
  return status === "not_covered" || status === "unavailable";
}

function extractTickerCode(raw: unknown): string | null {
  const s = asString(raw);
  if (!s) return null;
  const cleaned = s.toUpperCase().replace(/\.JK$/i, "").trim();
  if (/^[A-Z]{4,5}$/.test(cleaned)) {
    return cleaned;
  }
  return null;
}

/**
 * Normalize Panggil `idx.ownership` response (`data[0]`).
 * Matches official Panggil Showcase schema: `{ ticker, asOf, foreignPctByMonth: { "YYYY-MM-DD": number } }`
 * and flexibly supports alternative array-based shapes if returned.
 */
export function normalizeIdxOwnership(
  raw: unknown
): ForeignOwnershipSummary | null {
  const rec = asRecord(raw);
  if (!rec || isNotCovered(rec)) return null;

  const series: ForeignOwnershipPoint[] = [];

  // Primary schema documented at panggil.net/id/showcase/porsi-asing
  const byMonth = asRecord(
    rec.foreignPctByMonth ?? rec.foreign_pct_by_month ?? rec.monthlyForeignPct
  );

  if (byMonth) {
    const entries = Object.entries(byMonth)
      .map(([date, val]) => {
        const foreignPct = asNumber(val);
        if (foreignPct === null) return null;
        return {
          date,
          foreignPct: round2(foreignPct),
          localPct: round2(Math.max(0, 100 - foreignPct)),
        };
      })
      .filter((p): p is ForeignOwnershipPoint => p !== null)
      .sort((a, b) => a.date.localeCompare(b.date));

    series.push(...entries);
  } else {
    // Fallback array shapes: history / series / months / items
    const arrCandidate =
      rec.history ?? rec.series ?? rec.months ?? rec.items ?? rec.monthly;
    if (Array.isArray(arrCandidate)) {
      for (const item of arrCandidate) {
        const row = asRecord(item);
        if (!row) continue;
        const date =
          asString(row.date) ??
          asString(row.asOf) ??
          asString(row.month) ??
          asString(row.period);
        const foreignPct = asNumber(
          row.foreignPct ??
            row.foreign_pct ??
            row.foreignOwnershipPct ??
            row.foreign
        );
        if (!date || foreignPct === null) continue;
        const localRaw = asNumber(row.localPct ?? row.local_pct ?? row.local);
        series.push({
          date,
          foreignPct: round2(foreignPct),
          localPct:
            localRaw !== null
              ? round2(localRaw)
              : round2(Math.max(0, 100 - foreignPct)),
        });
      }
      series.sort((a, b) => a.date.localeCompare(b.date));
    }
  }

  const latestFromSeries = series.length > 0 ? series[series.length - 1] : null;
  const prev1m = series.length >= 2 ? series[series.length - 2] : null;
  const prev3m =
    series.length >= 4
      ? series[series.length - 4]
      : series.length >= 2
      ? series[0]
      : null;
  const prev12m = series.length >= 2 ? series[0] : null;

  const latestForeignPct =
    latestFromSeries?.foreignPct ??
    asNumber(rec.foreignPct ?? rec.foreign_pct ?? rec.latestForeignPct);
  const latestLocalPct =
    latestFromSeries?.localPct ??
    asNumber(rec.localPct ?? rec.local_pct) ??
    (latestForeignPct !== null ? round2(Math.max(0, 100 - latestForeignPct)) : null);

  if (latestForeignPct === null && series.length === 0) return null;

  const delta1mPp =
    latestForeignPct !== null && prev1m
      ? round2(latestForeignPct - prev1m.foreignPct)
      : null;
  const delta3mPp =
    latestForeignPct !== null && prev3m
      ? round2(latestForeignPct - prev3m.foreignPct)
      : null;
  const delta12mPp =
    latestForeignPct !== null && prev12m
      ? round2(latestForeignPct - prev12m.foreignPct)
      : null;

  let trend: ForeignFlowTrend = "UNKNOWN";
  if (delta3mPp !== null || delta1mPp !== null) {
    const d3 = delta3mPp ?? delta1mPp ?? 0;
    const d1 = delta1mPp ?? 0;
    if (d3 >= 0.4 || (d1 >= 0.25 && d3 >= 0)) {
      trend = "ACCUMULATING";
    } else if (d3 <= -0.4 || (d1 <= -0.25 && d3 <= 0)) {
      trend = "DISTRIBUTING";
    } else {
      trend = "STABLE";
    }
  }

  return {
    asOf: asString(rec.asOf) ?? latestFromSeries?.date ?? null,
    latestForeignPct: latestForeignPct !== null ? round2(latestForeignPct) : null,
    latestLocalPct: latestLocalPct !== null ? round2(latestLocalPct) : null,
    prevMonthForeignPct: prev1m ? prev1m.foreignPct : null,
    delta1mPp,
    delta3mPp,
    delta12mPp,
    trend,
    series,
  };
}

/**
 * Normalize Panggil `idx.shareholders` response (`data[0]`).
 * Uses documented keys: `asOf`, `previousAsOf`, `ownershipPct`, `changePp`
 * while flexibly scanning holder array keys.
 */
export function normalizeIdxShareholders(
  raw: unknown
): ShareholdersSummary | null {
  const rec = asRecord(raw);
  if (!rec || isNotCovered(rec)) return null;

  const arrayKeys = [
    "shareholders",
    "holders",
    "majorShareholders",
    "items",
    "rows",
    "list",
    "entries",
    "data",
  ];

  let rawList: unknown[] = [];
  for (const key of arrayKeys) {
    if (Array.isArray(rec[key])) {
      rawList = rec[key] as unknown[];
      break;
    }
  }

  // Fallback: inspect first array property containing objects
  if (rawList.length === 0) {
    for (const val of Object.values(rec)) {
      if (Array.isArray(val) && val.length > 0 && asRecord(val[0])) {
        rawList = val;
        break;
      }
    }
  }

  const holders: ShareholderEntry[] = [];
  for (const item of rawList) {
    const row = asRecord(item);
    if (!row) continue;
    const name =
      asString(row.name) ??
      asString(row.holder) ??
      asString(row.holderName) ??
      asString(row.shareholder) ??
      asString(row.shareholderName) ??
      asString(row.registeredName) ??
      asString(row.investorName);

    const ownershipPct = asNumber(
      row.ownershipPct ??
        row.ownership_pct ??
        row.pct ??
        row.percentage ??
        row.percent
    );

    if (!name || ownershipPct === null) continue;

    const changePp = asNumber(
      row.changePp ??
        row.change_pp ??
        row.deltaPp ??
        row.delta_pp ??
        row.changePct ??
        row.change
    );

    const shares = asNumber(
      row.shares ?? row.shareCount ?? row.totalShares ?? row.quantity
    );

    const category =
      asString(row.category) ??
      asString(row.type) ??
      asString(row.investorType) ??
      asString(row.origin) ??
      null;

    holders.push({
      name,
      ownershipPct: round2(ownershipPct),
      changePp: changePp !== null ? round2(changePp) : null,
      shares: shares !== null ? Math.round(shares) : null,
      category,
    });
  }

  if (holders.length === 0) return null;

  holders.sort((a, b) => b.ownershipPct - a.ownershipPct);
  const totalMajorPct = round2(
    holders.reduce((acc, h) => acc + h.ownershipPct, 0)
  );

  return {
    asOf: asString(rec.asOf) ?? asString(rec.date) ?? null,
    previousAsOf:
      asString(rec.previousAsOf) ?? asString(rec.previousDate) ?? null,
    totalMajorPct,
    holders,
  };
}

/**
 * Normalize Panggil `idx.conglomerates` response (`data[0]`) and merge
 * with our curated local IDX conglomerate map for maximum coverage.
 */
export function normalizeIdxConglomerate(
  ticker: string,
  raw: unknown
): ConglomerateIntel {
  const upper = ticker.trim().toUpperCase().replace(/\.JK$/i, "");
  const localGroups = getLocalConglomeratesForTicker(upper);
  const primaryLocal = localGroups[0] ?? null;

  const rec = asRecord(raw);
  if (!rec || isNotCovered(rec)) {
    const localSiblings = Array.from(
      new Set(
        localGroups.flatMap((g) => g.tickers).filter((t) => t !== upper)
      )
    );
    return {
      source: "local",
      asOf: null,
      groupId: primaryLocal?.id ?? null,
      groupName: primaryLocal?.name ?? null,
      controller: primaryLocal?.controller ?? null,
      relatedTickers: localSiblings,
      allGroupNames: localGroups.map((g) => g.name),
    };
  }

  const groupNames = new Set<string>();
  const relatedTickers = new Set<string>();
  let controller: string | null =
    asString(rec.controller) ??
    asString(rec.owner) ??
    asString(rec.founder) ??
    asString(rec.principal) ??
    null;

  const singleGroup =
    asString(rec.groupName) ??
    asString(rec.group) ??
    asString(rec.conglomerate) ??
    asString(rec.conglomerateName) ??
    asString(rec.businessGroup) ??
    asString(rec.name);
  if (singleGroup && singleGroup.toUpperCase() !== upper) {
    groupNames.add(singleGroup);
  }

  // Scan nested arrays for groups or related stocks
  const collectTickers = (arr: unknown) => {
    if (!Array.isArray(arr)) return;
    for (const item of arr) {
      const code = extractTickerCode(item);
      if (code && code !== upper) {
        relatedTickers.add(code);
        continue;
      }
      const obj = asRecord(item);
      if (!obj) continue;
      const objCode =
        extractTickerCode(obj.ticker) ??
        extractTickerCode(obj.symbol) ??
        extractTickerCode(obj.code);
      if (objCode && objCode !== upper) {
        relatedTickers.add(objCode);
      }
      const objGroupName =
        asString(obj.groupName) ??
        asString(obj.name) ??
        asString(obj.group) ??
        asString(obj.conglomerate);
      if (objGroupName && objGroupName.toUpperCase() !== upper && !objCode) {
        groupNames.add(objGroupName);
      }
      if (!controller) {
        controller =
          asString(obj.controller) ??
          asString(obj.owner) ??
          asString(obj.founder) ??
          null;
      }
      collectTickers(
        obj.tickers ??
          obj.members ??
          obj.relatedTickers ??
          obj.stocks ??
          obj.companies ??
          obj.peers ??
          obj.issuers
      );
    }
  };

  collectTickers(rec.groups);
  collectTickers(rec.conglomerates);
  collectTickers(rec.relatedTickers);
  collectTickers(rec.related);
  collectTickers(rec.tickers);
  collectTickers(rec.members);
  collectTickers(rec.stocks);
  collectTickers(rec.companies);
  collectTickers(rec.peers);
  collectTickers(rec.issuers);

  const hasPanggilGroup = groupNames.size > 0 || relatedTickers.size > 0;

  // Merge local group siblings as supplement so Radar Konglomerasi stays rich
  for (const g of localGroups) {
    if (groupNames.size === 0) groupNames.add(g.name);
    for (const t of g.tickers) {
      if (t !== upper) relatedTickers.add(t);
    }
  }

  const allGroupNames = Array.from(groupNames);
  const finalGroupName = allGroupNames[0] ?? primaryLocal?.name ?? null;
  const finalController = controller ?? primaryLocal?.controller ?? null;

  return {
    source: hasPanggilGroup && primaryLocal ? "hybrid" : hasPanggilGroup ? "panggil" : "local",
    asOf: asString(rec.asOf) ?? asString(rec.date) ?? asString(rec.updatedAt) ?? null,
    groupId: primaryLocal?.id ?? null,
    groupName: finalGroupName,
    controller: finalController,
    relatedTickers: Array.from(relatedTickers),
    allGroupNames,
  };
}

/**
 * Normalize Panggil `idx.financials` response (`data[0]`).
 * Uses documented keys: `growthYoYPct`, `marginPct`, `period`.
 */
export function normalizeIdxFinancials(raw: unknown): FinancialsSummary | null {
  const rec = asRecord(raw);
  if (!rec || isNotCovered(rec)) return null;

  const period =
    asString(rec.period) ??
    asString(rec.latestPeriod) ??
    asString(rec.fiscalPeriod) ??
    asString(rec.asOf) ??
    null;

  const growthObj = asRecord(rec.growthYoYPct ?? rec.growthYoY ?? rec.yoyGrowthPct);
  const marginObj = asRecord(rec.marginPct ?? rec.margins ?? rec.profitability);

  const revenueGrowthYoYPct = asNumber(
    growthObj?.revenue ??
      growthObj?.revenuePct ??
      growthObj?.sales ??
      rec.revenueGrowthYoYPct ??
      rec.revenueGrowthPct
  );

  const netIncomeGrowthYoYPct = asNumber(
    growthObj?.netIncome ??
      growthObj?.netProfit ??
      growthObj?.profit ??
      growthObj?.earnings ??
      rec.netIncomeGrowthYoYPct ??
      rec.netIncomeGrowthPct ??
      rec.profitGrowthYoYPct
  );

  const grossMarginPct = asNumber(
    marginObj?.gross ?? marginObj?.grossMarginPct ?? rec.grossMarginPct
  );
  const operatingMarginPct = asNumber(
    marginObj?.operating ??
      marginObj?.operatingMarginPct ??
      rec.operatingMarginPct
  );
  const netMarginPct = asNumber(
    marginObj?.net ?? marginObj?.netMarginPct ?? rec.netMarginPct
  );

  if (
    revenueGrowthYoYPct === null &&
    netIncomeGrowthYoYPct === null &&
    grossMarginPct === null &&
    operatingMarginPct === null &&
    netMarginPct === null
  ) {
    return null;
  }

  return {
    period,
    revenueGrowthYoYPct:
      revenueGrowthYoYPct !== null ? round2(revenueGrowthYoYPct) : null,
    netIncomeGrowthYoYPct:
      netIncomeGrowthYoYPct !== null ? round2(netIncomeGrowthYoYPct) : null,
    grossMarginPct: grossMarginPct !== null ? round2(grossMarginPct) : null,
    operatingMarginPct:
      operatingMarginPct !== null ? round2(operatingMarginPct) : null,
    netMarginPct: netMarginPct !== null ? round2(netMarginPct) : null,
  };
}

/**
 * Derive concise Smart Money & Fundamental confluence tags for the detail header.
 */
export function buildIdxConfluenceTags(params: {
  conglomerate: ConglomerateIntel;
  ownership: ForeignOwnershipSummary | null;
  shareholders: ShareholdersSummary | null;
  financials: FinancialsSummary | null;
}): IdxConfluenceTag[] {
  const tags: IdxConfluenceTag[] = [];
  const { ownership, shareholders, financials } = params;

  if (ownership && ownership.trend === "ACCUMULATING") {
    const delta = ownership.delta3mPp ?? ownership.delta1mPp ?? 0;
    tags.push({
      id: "foreign-accum",
      label: `Asing Akumulasi (${delta >= 0 ? "+" : ""}${delta.toFixed(2).replace(".", ",")} pp)`,
      tone: "positive",
      detail: `Porsi kepemilikan asing meningkat menuju ${ownership.latestForeignPct?.toFixed(2).replace(".", ",") ?? "-"}% (data KSEI per ${ownership.asOf ?? "-"}).`,
    });
  } else if (ownership && ownership.trend === "DISTRIBUTING") {
    const delta = ownership.delta3mPp ?? ownership.delta1mPp ?? 0;
    tags.push({
      id: "foreign-dist",
      label: `Asing Distribusi (${delta.toFixed(2).replace(".", ",")} pp)`,
      tone: "negative",
      detail: `Porsi kepemilikan asing menyusut ke ${ownership.latestForeignPct?.toFixed(2).replace(".", ",") ?? "-"}% (data KSEI per ${ownership.asOf ?? "-"}).`,
    });
  }

  if (shareholders && shareholders.holders.length > 0) {
    const bigBuyer = shareholders.holders.find(
      (h) => h.changePp !== null && h.changePp >= 0.2
    );
    const bigSeller = shareholders.holders.find(
      (h) => h.changePp !== null && h.changePp <= -0.2
    );
    if (bigBuyer && bigBuyer.changePp !== null) {
      tags.push({
        id: "holder-buy",
        label: `Pemegang >1% Tambah (+${bigBuyer.changePp.toFixed(2).replace(".", ",")} pp)`,
        tone: "positive",
        detail: `${bigBuyer.name} menambah kepemilikan menjadi ${bigBuyer.ownershipPct.toFixed(2).replace(".", ",")}%.`,
      });
    } else if (bigSeller && bigSeller.changePp !== null) {
      tags.push({
        id: "holder-sell",
        label: `Pemegang >1% Kurangi (${bigSeller.changePp.toFixed(2).replace(".", ",")} pp)`,
        tone: "negative",
        detail: `${bigSeller.name} mengurangi porsi menjadi ${bigSeller.ownershipPct.toFixed(2).replace(".", ",")}%.`,
      });
    }
  }

  if (financials && financials.netIncomeGrowthYoYPct !== null) {
    if (financials.netIncomeGrowthYoYPct >= 10) {
      tags.push({
        id: "earnings-growth",
        label: `Laba YoY +${financials.netIncomeGrowthYoYPct.toFixed(1).replace(".", ",")}%`,
        tone: "positive",
        detail: `Pertumbuhan laba bersih YoY solid pada periode ${financials.period ?? "terbaru"}.`,
      });
    } else if (financials.netIncomeGrowthYoYPct <= -15) {
      tags.push({
        id: "earnings-drop",
        label: `Laba YoY ${financials.netIncomeGrowthYoYPct.toFixed(1).replace(".", ",")}%`,
        tone: "negative",
        detail: `Kontraksi laba bersih YoY pada periode ${financials.period ?? "terbaru"}.`,
      });
    }
  }

  return tags;
}
