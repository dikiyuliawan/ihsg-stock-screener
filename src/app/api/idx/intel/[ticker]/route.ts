import { NextRequest, NextResponse } from "next/server";
import { IdxIntelResponse } from "@/lib/types";
import { normalizeIdxTicker } from "@/lib/market/universe";
import {
  PanggilApiError,
  isPanggilConfigured,
  queryPanggilFreeIdxCached,
} from "@/lib/panggil/client";
import { getCachedEntry } from "@/lib/panggil/cache";
import {
  buildIdxConfluenceTags,
  normalizeIdxConglomerate,
  normalizeIdxFinancials,
  normalizeIdxOwnership,
  normalizeIdxShareholders,
} from "@/lib/panggil/normalize";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ ticker: string }> }
) {
  const { ticker: rawTicker } = await context.params;
  const ticker = normalizeIdxTicker(rawTicker);

  if (!ticker || ticker.length < 3 || ticker.length > 6) {
    return NextResponse.json(
      { error: "Kode saham BEI tidak valid (contoh: BBCA, BREN, PANI)." },
      { status: 400 }
    );
  }

  const { searchParams } = new URL(request.url);
  const forceRefresh = searchParams.get("refresh") === "1";
  const includeFinancials = searchParams.get("includeFinancials") === "1";

  const configured = isPanggilConfigured();
  if (!configured) {
    const localConglomerate = normalizeIdxConglomerate(ticker, null);
    const fallback: IdxIntelResponse = {
      ticker,
      configured: false,
      source: "local-fallback",
      fetchedAt: Date.now(),
      cacheExpiresAt: null,
      conglomerate: localConglomerate,
      ownership: null,
      shareholders: null,
      financials: null,
      confluenceTags: [],
      warnings: [
        "PANGGIL_KEY belum diisi di .env.local. Menampilkan peta konglomerasi lokal; tambahkan PANGGIL_KEY untuk mengaktifkan data porsi asing 13 bulan, pemegang saham >1% KSEI, dan fundamental Rp0 dari Panggil.net.",
      ],
    };
    return NextResponse.json(fallback, {
      headers: { "Cache-Control": "no-store" },
    });
  }

  const warnings: string[] = [];

  // Core 3 operations (all Rp0 & heavily cached 24h-7d).
  // Financials is loaded on-demand when requested or served immediately if already cached.
  const cachedFinancials = !includeFinancials && !forceRefresh
    ? await getCachedEntry<unknown>(`v1:idx.financials:${ticker}`)
    : null;

  const shouldFetchFinancials = includeFinancials || Boolean(cachedFinancials);

  const [ownershipRes, shareholdersRes, conglomerateRes, financialsRes] =
    await Promise.allSettled([
      queryPanggilFreeIdxCached("idx.ownership", ticker, { forceRefresh }),
      queryPanggilFreeIdxCached("idx.shareholders", ticker, { forceRefresh }),
      queryPanggilFreeIdxCached("idx.conglomerates", ticker, { forceRefresh }),
      shouldFetchFinancials
        ? queryPanggilFreeIdxCached("idx.financials", ticker, { forceRefresh })
        : Promise.resolve(null),
    ]);

  const recordError = (label: string, reason: unknown) => {
    if (reason instanceof PanggilApiError) {
      warnings.push(`${label}: ${reason.message}`);
    } else if (reason instanceof Error) {
      warnings.push(`${label}: ${reason.message}`);
    } else {
      warnings.push(`${label}: gagal memuat data.`);
    }
  };

  let allFromCache = true;
  let fetchedAt = Date.now();
  let minExpiresAt: number | null = null;

  const trackMeta = (
    res: { fromCache: boolean; fetchedAt: number; expiresAt: number } | null
  ) => {
    if (!res) return;
    if (!res.fromCache) allFromCache = false;
    fetchedAt = Math.min(fetchedAt, res.fetchedAt);
    minExpiresAt =
      minExpiresAt === null
        ? res.expiresAt
        : Math.min(minExpiresAt, res.expiresAt);
  };

  const ownershipRaw =
    ownershipRes.status === "fulfilled"
      ? (trackMeta(ownershipRes.value), ownershipRes.value.data)
      : (recordError("Porsi Asing", ownershipRes.reason), null);

  const shareholdersRaw =
    shareholdersRes.status === "fulfilled"
      ? (trackMeta(shareholdersRes.value), shareholdersRes.value.data)
      : (recordError("Pemegang >1%", shareholdersRes.reason), null);

  const conglomerateRaw =
    conglomerateRes.status === "fulfilled"
      ? (trackMeta(conglomerateRes.value), conglomerateRes.value.data)
      : (recordError("Konglomerasi", conglomerateRes.reason), null);

  const financialsRaw =
    financialsRes.status === "fulfilled" && financialsRes.value
      ? (trackMeta(financialsRes.value), financialsRes.value.data)
      : financialsRes.status === "rejected"
      ? (recordError("Fundamental", financialsRes.reason), null)
      : null;

  const ownership = normalizeIdxOwnership(ownershipRaw);
  const shareholders = normalizeIdxShareholders(shareholdersRaw);
  const conglomerate = normalizeIdxConglomerate(ticker, conglomerateRaw);
  const financials = normalizeIdxFinancials(financialsRaw);

  const confluenceTags = buildIdxConfluenceTags({
    conglomerate,
    ownership,
    shareholders,
    financials,
  });

  // Deduplicate identical rate-limit/auth warnings across parallel calls
  const uniqueWarnings = Array.from(new Set(warnings));

  const payload: IdxIntelResponse = {
    ticker,
    configured: true,
    source: allFromCache ? "cached" : "panggil",
    fetchedAt,
    cacheExpiresAt: minExpiresAt,
    conglomerate,
    ownership,
    shareholders,
    financials,
    confluenceTags,
    warnings: uniqueWarnings,
  };

  return NextResponse.json(payload, {
    headers: {
      "Cache-Control": "private, max-age=300",
    },
  });
}
