"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  Building2,
  ChevronDown,
  ChevronUp,
  LayoutList,
  Search,
  Sparkles,
  X,
} from "lucide-react";
import {
  IdxIntelResponse,
  ScanResponse,
  SectorName,
  StockDetailResponse,
  StockSetup,
  Timeframe,
  UniverseId,
} from "@/lib/types";
import { ALL_SECTORS, normalizeIdxTicker } from "@/lib/market/universe";
import {
  CONGLOMERATE_BY_ID,
  IDX_CONGLOMERATES,
  computeConglomerateBreadth,
  getPrimaryConglomerateForTicker,
} from "@/lib/market/conglomerates";
import {
  formatCompactIdr,
  formatIdrPrice,
  formatSignedPct,
  getStrategyShortTag,
} from "@/lib/format";
import { HeaderBar } from "@/components/HeaderBar";
import { ConglomerateRadarView } from "@/components/ConglomerateRadarView";
import {
  ActionBadge,
  StockDetailPanel,
  WavePill,
} from "@/components/StockDetailPanel";

type WorkspaceView = "SCREENER" | "CONGLOMERATE";

type QuickFilter =
  | "ALL"
  | "BUY"
  | "BOW"
  | "VBO"
  | "PULLBACK"
  | "WAVE_IDEAL";

type SortBy = "SCORE" | "RVOL" | "CHANGE" | "VALUE";

function useIsDesktop(): boolean | null {
  const [isDesktop, setIsDesktop] = useState<boolean | null>(null);

  useEffect(() => {
    const mq = window.matchMedia("(min-width: 1024px)");
    const update = () => setIsDesktop(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);

  return isDesktop;
}

function getSectorAvatarStyle(sector: SectorName): string {
  switch (sector) {
    case "Perbankan":
      return "bg-[#EFF6FF] text-[#1D4ED8]";
    case "Energi & Tambang":
      return "bg-[#FEF3C7] text-[#B45309]";
    case "Konsumer":
      return "bg-[#ECFDF3] text-[#008A49]";
    case "Telco & Tech":
      return "bg-[#EEF2FF] text-[#4338CA]";
    case "Industri & Bahan Baku":
      return "bg-[#F3E8FF] text-[#7E22CE]";
    case "Properti & Infra":
      return "bg-[#FFEDD5] text-[#C2410C]";
    case "Kesehatan":
      return "bg-[#FCE7F3] text-[#BE185D]";
    default:
      return "bg-[#F2F4F7] text-[#475467]";
  }
}

export function ScreenerWorkspace() {
  const isDesktop = useIsDesktop();
  const [workspaceView, setWorkspaceView] = useState<WorkspaceView>("SCREENER");
  const [timeframe, setTimeframe] = useState<Timeframe>("1d");
  const [universe, setUniverse] = useState<UniverseId>("all");
  const [quickFilter, setQuickFilter] = useState<QuickFilter>("ALL");
  const [sectorFilter, setSectorFilter] = useState<SectorName | "ALL">("ALL");
  const [conglomerateFilter, setConglomerateFilter] = useState<string>("ALL");
  const [sortBy, setSortBy] = useState<SortBy>("SCORE");
  const [searchQuery, setSearchQuery] = useState("");

  const [scanData, setScanData] = useState<ScanResponse | null>(null);
  const [scanLoading, setScanLoading] = useState(true);
  const [scanError, setScanError] = useState<string | null>(null);

  const [selectedTicker, setSelectedTicker] = useState<string | null>(null);
  const [expandedMobileTicker, setExpandedMobileTicker] = useState<string | null>(
    null
  );
  const [detailData, setDetailData] = useState<StockDetailResponse | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [customLookupError, setCustomLookupError] = useState<string | null>(null);

  const [idxIntel, setIdxIntel] = useState<IdxIntelResponse | null>(null);
  const [idxIntelLoading, setIdxIntelLoading] = useState(false);
  const idxIntelCacheRef = useRef<Map<string, IdxIntelResponse>>(new Map());
  const selectedTickerRef = useRef<string | null>(null);

  const rowRefs = useRef<Record<string, HTMLDivElement | null>>({});

  useEffect(() => {
    selectedTickerRef.current = selectedTicker;
  }, [selectedTicker]);

  const fetchScan = useCallback(async (tf: Timeframe, u: UniverseId) => {
    setScanLoading(true);
    setScanError(null);
    setCustomLookupError(null);
    try {
      const res = await fetch(`/api/scan?timeframe=${tf}&universe=${u}`, {
        cache: "no-store",
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.error || "Gagal memindai saham IHSG.");
      }
      const data = json as ScanResponse;
      setScanData(data);

      const defaultPick =
        data.setups.find((s) => s.action === "BUY")?.ticker ??
        data.setups.find((s) => s.action === "WATCHLIST")?.ticker ??
        data.setups[0]?.ticker ??
        null;

      setSelectedTicker((prev) =>
        prev && data.setups.some((s) => s.ticker === prev) ? prev : defaultPick
      );
      setExpandedMobileTicker((prev) =>
        prev && data.setups.some((s) => s.ticker === prev) ? prev : defaultPick
      );
    } catch (err) {
      setScanError(
        err instanceof Error ? err.message : "Gagal terhubung ke server."
      );
    } finally {
      setScanLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchScan(timeframe, universe);
  }, [timeframe, universe, fetchScan]);

  // Fetch full chart + detail for selected ticker (works for scanned OR custom BEI tickers)
  useEffect(() => {
    if (!selectedTicker) return;
    let cancelled = false;
    setDetailLoading(true);
    setCustomLookupError(null);

    fetch(
      `/api/stock/${encodeURIComponent(selectedTicker)}?timeframe=${timeframe}`,
      { cache: "no-store" }
    )
      .then(async (r) => {
        const json = await r.json();
        if (!r.ok) {
          throw new Error(json.error || `Gagal memuat ${selectedTicker}.`);
        }
        return json as StockDetailResponse;
      })
      .then((json) => {
        if (!cancelled) {
          setDetailData(json);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          const inList = scanData?.setups.some(
            (s) => s.ticker === selectedTicker
          );
          if (!inList) {
            setCustomLookupError(
              err instanceof Error
                ? err.message
                : `Kode emiten ${selectedTicker} tidak ditemukan di BEI.`
            );
          }
        }
      })
      .finally(() => {
        if (!cancelled) setDetailLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [selectedTicker, timeframe, scanData?.setups]);

  const fetchIdxIntel = useCallback(
    async (
      ticker: string,
      options?: { refresh?: boolean; includeFinancials?: boolean }
    ) => {
      const upper = normalizeIdxTicker(ticker);
      if (!upper) return;

      const cacheEntry = idxIntelCacheRef.current.get(upper);
      if (
        cacheEntry &&
        !options?.refresh &&
        (!options?.includeFinancials || cacheEntry.financials !== null)
      ) {
        setIdxIntel(cacheEntry);
        return;
      }

      setIdxIntelLoading(true);
      try {
        const params = new URLSearchParams();
        if (options?.refresh) params.set("refresh", "1");
        if (options?.includeFinancials) params.set("includeFinancials", "1");
        const qs = params.toString();
        const url = `/api/idx/intel/${encodeURIComponent(upper)}${
          qs ? `?${qs}` : ""
        }`;
        const res = await fetch(url, { cache: "no-store" });
        if (!res.ok) return;
        const json = (await res.json()) as IdxIntelResponse;
        idxIntelCacheRef.current.set(upper, json);
        if (selectedTickerRef.current === upper) {
          setIdxIntel(json);
        }
      } catch {
        // Non-blocking: technical detail continues working cleanly
      } finally {
        if (selectedTickerRef.current === upper) {
          setIdxIntelLoading(false);
        }
      }
    },
    []
  );

  useEffect(() => {
    if (!selectedTicker) return;
    const cached = idxIntelCacheRef.current.get(selectedTicker);
    if (cached) {
      setIdxIntel(cached);
    } else {
      setIdxIntel(null);
      fetchIdxIntel(selectedTicker);
    }
  }, [selectedTicker, fetchIdxIntel]);

  const hotConglomerateCount = useMemo(() => {
    const list = scanData?.setups ?? [];
    if (list.length === 0) return 0;
    return computeConglomerateBreadth(list).filter(
      (b) =>
        b.rotationStatus === "HOT_RALLY" ||
        b.rotationStatus === "AKUMULASI_GRUP"
    ).length;
  }, [scanData?.setups]);

  const normalizedQuery = useMemo(
    () => normalizeIdxTicker(searchQuery),
    [searchQuery]
  );

  const filteredSetups = useMemo(() => {
    const list = scanData?.setups ?? [];
    const q = searchQuery.trim().toLowerCase();

    const filtered = list.filter((s) => {
      if (quickFilter === "BUY" && s.action !== "BUY") return false;
      if (quickFilter === "BOW" && s.strategy !== "BUY_ON_WEAKNESS")
        return false;
      if (quickFilter === "VBO" && s.strategy !== "VOLUME_BREAKOUT")
        return false;
      if (quickFilter === "PULLBACK" && s.strategy !== "TREND_PULLBACK")
        return false;
      if (
        quickFilter === "WAVE_IDEAL" &&
        s.wave.phase !== "WAVE_2" &&
        s.wave.phase !== "WAVE_3"
      )
        return false;
      if (sectorFilter !== "ALL" && s.sector !== sectorFilter) return false;
      if (conglomerateFilter !== "ALL") {
        const grp = CONGLOMERATE_BY_ID.get(conglomerateFilter);
        if (!grp || !grp.tickers.includes(s.ticker)) return false;
      }
      if (
        q &&
        !s.ticker.toLowerCase().includes(q) &&
        !s.name.toLowerCase().includes(q) &&
        !s.sector.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });

    const sorted = [...filtered];
    if (sortBy === "RVOL") {
      sorted.sort((a, b) => b.volume.rvol - a.volume.rvol);
    } else if (sortBy === "CHANGE") {
      sorted.sort((a, b) => b.changePct - a.changePct);
    } else if (sortBy === "VALUE") {
      sorted.sort((a, b) => b.volume.avgValueIdr - a.volume.avgValueIdr);
    } else {
      const priority: Record<StockSetup["action"], number> = {
        BUY: 3,
        WATCHLIST: 2,
        WAIT: 1,
        AVOID: 0,
      };
      sorted.sort((a, b) => {
        const pDiff = priority[b.action] - priority[a.action];
        if (pDiff !== 0) return pDiff;
        return b.score.total - a.score.total;
      });
    }
    return sorted;
  }, [scanData, quickFilter, sectorFilter, conglomerateFilter, sortBy, searchQuery]);

  const canOfferCustomLookup =
    normalizedQuery.length === 4 &&
    !scanData?.setups.some((s) => s.ticker === normalizedQuery);

  const activeSetup: StockSetup | null = useMemo(() => {
    if (detailData && detailData.setup.ticker === selectedTicker) {
      return detailData.setup;
    }
    return (
      scanData?.setups.find((s) => s.ticker === selectedTicker) ??
      filteredSetups[0] ??
      scanData?.setups[0] ??
      null
    );
  }, [detailData, scanData, filteredSetups, selectedTicker]);

  const handleRowClick = (ticker: string) => {
    if (isDesktop === false) {
      if (expandedMobileTicker === ticker) {
        setExpandedMobileTicker(null);
        return;
      }
      setSelectedTicker(ticker);
      setExpandedMobileTicker(ticker);
      requestAnimationFrame(() => {
        setTimeout(() => {
          rowRefs.current[ticker]?.scrollIntoView({
            behavior: "smooth",
            block: "start",
          });
        }, 50);
      });
    } else {
      setSelectedTicker(ticker);
      setExpandedMobileTicker(ticker);
    }
  };

  const handleCustomLookup = (ticker: string) => {
    setWorkspaceView("SCREENER");
    setSelectedTicker(ticker);
    setExpandedMobileTicker(ticker);
  };

  const handleSelectGroupFilter = (groupId: string) => {
    setConglomerateFilter(groupId);
    setQuickFilter("ALL");
    setSectorFilter("ALL");
    setWorkspaceView("SCREENER");
    const grp = CONGLOMERATE_BY_ID.get(groupId);
    if (grp && scanData?.setups) {
      const firstMember = scanData.setups.find((s) =>
        grp.tickers.includes(s.ticker)
      );
      if (firstMember) {
        setSelectedTicker(firstMember.ticker);
        setExpandedMobileTicker(firstMember.ticker);
      }
    }
  };

  const activeConglomerateDef =
    conglomerateFilter !== "ALL"
      ? CONGLOMERATE_BY_ID.get(conglomerateFilter) ?? null
      : null;

  const summary = scanData?.summary;

  return (
    <div className="min-h-screen flex flex-col bg-[#F7F8FA]">
      <HeaderBar
        timeframe={timeframe}
        onTimeframeChange={setTimeframe}
        universe={universe}
        onUniverseChange={setUniverse}
        marketPulse={scanData?.marketPulse ?? detailData?.marketPulse ?? null}
        loading={scanLoading}
        updatedAt={scanData?.updatedAt ?? null}
        onRefresh={() => fetchScan(timeframe, universe)}
      />

      <main className="flex-1 max-w-[1400px] w-full mx-auto px-3.5 sm:px-6 py-4 sm:py-5 space-y-4">
        {/* Workspace View Switcher: Screener Emiten vs Radar Konglomerasi */}
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="inline-flex items-center rounded-xl bg-white p-1 border border-[#EAECF0] shadow-[0_1px_2px_rgba(16,24,40,0.03)]">
            <button
              type="button"
              onClick={() => setWorkspaceView("SCREENER")}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                workspaceView === "SCREENER"
                  ? "bg-[#111827] text-white shadow-xs"
                  : "text-[#475467] hover:text-[#111827]"
              }`}
            >
              <LayoutList className="w-3.5 h-3.5" />
              <span>Screener Emiten</span>
            </button>
            <button
              type="button"
              onClick={() => setWorkspaceView("CONGLOMERATE")}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                workspaceView === "CONGLOMERATE"
                  ? "bg-[#111827] text-white shadow-xs"
                  : "text-[#475467] hover:text-[#111827]"
              }`}
            >
              <Building2 className="w-3.5 h-3.5" />
              <span>Radar Konglomerasi</span>
              {hotConglomerateCount > 0 && (
                <span
                  className={`ml-0.5 px-1.5 py-0.2 rounded-full text-[10px] font-mono-num font-bold ${
                    workspaceView === "CONGLOMERATE"
                      ? "bg-[#00AA5B] text-white"
                      : "bg-[#ECFDF3] text-[#008A49]"
                  }`}
                >
                  {hotConglomerateCount}
                </span>
              )}
            </button>
          </div>

          {activeConglomerateDef && workspaceView === "SCREENER" && (
            <div className="inline-flex items-center gap-1.5 rounded-full bg-[#EEF2FF] border border-[#C7D2FE] px-3 py-1 text-xs font-semibold text-[#4338CA]">
              <Building2 className="w-3.5 h-3.5" />
              <span>Filter Grup: {activeConglomerateDef.name}</span>
              <button
                type="button"
                onClick={() => setConglomerateFilter("ALL")}
                aria-label="Hapus filter grup konglomerasi"
                className="ml-0.5 rounded-full hover:bg-white/70 p-0.5"
              >
                <X className="w-3 h-3" />
              </button>
            </div>
          )}
        </div>

        {/* Clean Minimalist Summary KPI Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 sm:gap-3">
          <button
            type="button"
            onClick={() => {
              setWorkspaceView("SCREENER");
              setQuickFilter("BUY");
            }}
            className={`text-left rounded-2xl border p-3.5 transition-all bg-white shadow-[0_1px_2px_rgba(16,24,40,0.03)] ${
              quickFilter === "BUY"
                ? "border-[#00AA5B] ring-2 ring-[#00AA5B]/15"
                : "border-[#EAECF0] hover:border-[#D0D5DD]"
            }`}
          >
            <div className="text-[11px] font-medium text-[#667085]">
              Siap Entry (BUY)
            </div>
            <div className="mt-1 flex items-baseline justify-between">
              <span className="text-xl font-extrabold font-mono-num text-[#00AA5B]">
                {summary ? summary.buyCount : "-"}
              </span>
              <span className="text-[10px] font-medium text-[#667085]">
                +{summary?.watchlistCount ?? 0} Watch
              </span>
            </div>
          </button>

          <button
            type="button"
            onClick={() => {
              setWorkspaceView("SCREENER");
              setQuickFilter("BOW");
            }}
            className={`text-left rounded-2xl border p-3.5 transition-all bg-white shadow-[0_1px_2px_rgba(16,24,40,0.03)] ${
              quickFilter === "BOW"
                ? "border-[#2563EB] ring-2 ring-[#2563EB]/15"
                : "border-[#EAECF0] hover:border-[#D0D5DD]"
            }`}
          >
            <div className="text-[11px] font-medium text-[#667085]">
              Buy on Weakness
            </div>
            <div className="mt-1 flex items-baseline justify-between">
              <span className="text-xl font-extrabold font-mono-num text-[#2563EB]">
                {summary ? summary.bowCount : "-"}
              </span>
              <span className="text-[10px] text-[#98A2B3]">Support / Dry-up</span>
            </div>
          </button>

          <button
            type="button"
            onClick={() => {
              setWorkspaceView("SCREENER");
              setQuickFilter("VBO");
            }}
            className={`text-left rounded-2xl border p-3.5 transition-all bg-white shadow-[0_1px_2px_rgba(16,24,40,0.03)] ${
              quickFilter === "VBO"
                ? "border-[#00AA5B] ring-2 ring-[#00AA5B]/15"
                : "border-[#EAECF0] hover:border-[#D0D5DD]"
            }`}
          >
            <div className="text-[11px] font-medium text-[#667085]">
              Buy on Breakout
            </div>
            <div className="mt-1 flex items-baseline justify-between">
              <span className="text-xl font-extrabold font-mono-num text-[#111827]">
                {summary ? summary.vboCount : "-"}
              </span>
              <span className="text-[10px] text-[#98A2B3]">RVOL ≥ 1,5x</span>
            </div>
          </button>

          <button
            type="button"
            onClick={() => {
              setWorkspaceView("SCREENER");
              setQuickFilter("WAVE_IDEAL");
            }}
            className={`text-left rounded-2xl border p-3.5 transition-all bg-white shadow-[0_1px_2px_rgba(16,24,40,0.03)] ${
              quickFilter === "WAVE_IDEAL"
                ? "border-[#4F46E5] ring-2 ring-[#4F46E5]/15"
                : "border-[#EAECF0] hover:border-[#D0D5DD]"
            }`}
          >
            <div className="text-[11px] font-medium text-[#667085]">
              Wave 2 & Wave 3
            </div>
            <div className="mt-1 flex items-baseline justify-between">
              <span className="text-xl font-extrabold font-mono-num text-[#4F46E5]">
                {summary ? summary.waveIdealCount : "-"}
              </span>
              <span className="text-[10px] text-[#98A2B3]">Fase Favorit</span>
            </div>
          </button>
        </div>

        {/* Error Banner */}
        {(scanError || customLookupError) && (
          <div className="rounded-2xl border border-[#FECACA] bg-[#FEF2F2] p-3.5 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 text-xs sm:text-sm text-[#991B1B]">
              <AlertTriangle className="w-4 h-4 text-[#E53935] shrink-0" />
              <span>{customLookupError || scanError}</span>
            </div>
            <button
              type="button"
              onClick={() => {
                setCustomLookupError(null);
                fetchScan(timeframe, universe);
              }}
              className="shrink-0 rounded-xl bg-white hover:bg-[#FEE2E2] border border-[#FECACA] px-3 py-1.5 text-xs font-semibold text-[#B91C1C]"
            >
              Coba Lagi
            </button>
          </div>
        )}

        {/* Main Workspace: Either Conglomerate Radar OR 2-Column Screener */}
        {workspaceView === "CONGLOMERATE" ? (
          <ConglomerateRadarView
            setups={scanData?.setups ?? []}
            loading={scanLoading}
            onSelectGroupFilter={handleSelectGroupFilter}
            onSelectTicker={handleCustomLookup}
          />
        ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* LEFT COLUMN: Stockbit-style Minimalist Screener List */}
          <section className="lg:col-span-4 rounded-2xl border border-[#EAECF0] bg-white shadow-[0_1px_2px_rgba(16,24,40,0.04)] overflow-hidden flex flex-col lg:max-h-[calc(100vh-110px)] lg:sticky lg:top-[74px]">
            <div className="p-3.5 border-b border-[#F2F4F7] space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-[#111827]">
                  Daftar Emiten ({filteredSetups.length})
                </span>
                <span className="text-[11px] text-[#667085]">
                  Dipindai {summary?.scannedCount ?? 0} saham
                </span>
              </div>

              {/* Search Input + Live Custom Ticker */}
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-[#98A2B3] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && canOfferCustomLookup) {
                      handleCustomLookup(normalizedQuery);
                    }
                  }}
                  placeholder="Cari emiten (BBCA, BREN, WIFI...)"
                  className="w-full rounded-xl bg-[#F9FAFB] border border-[#EAECF0] pl-8.5 pr-3 py-2 text-xs text-[#111827] placeholder:text-[#98A2B3] focus:bg-white focus:outline-none focus:border-[#00AA5B] focus:ring-2 focus:ring-[#00AA5B]/15 transition-all"
                />
              </div>

              {/* Instant Custom Ticker Lookup Banner */}
              {canOfferCustomLookup && (
                <button
                  type="button"
                  onClick={() => handleCustomLookup(normalizedQuery)}
                  className="w-full flex items-center justify-between gap-2 rounded-xl bg-[#ECFDF3] hover:bg-[#D1FADF]/80 border border-[#A6F4C5] px-3 py-2 text-left transition-colors"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <Sparkles className="w-3.5 h-3.5 text-[#00AA5B] shrink-0" />
                    <span className="text-xs font-semibold text-[#008A49] truncate">
                      Analisa live {normalizedQuery}.JK
                    </span>
                  </div>
                  <ArrowRight className="w-3.5 h-3.5 text-[#00AA5B] shrink-0" />
                </button>
              )}

              {/* Scrollable Strategy & Wave Pills */}
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                {(
                  [
                    ["ALL", "Semua"],
                    ["BUY", "Siap Entry"],
                    ["BOW", "BOW"],
                    ["VBO", "BOB"],
                    ["PULLBACK", "Pullback"],
                    ["WAVE_IDEAL", "Wave 2/3"],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setQuickFilter(key)}
                    className={`shrink-0 px-2.5 py-1 rounded-full text-[11px] font-semibold border transition-colors ${
                      quickFilter === key
                        ? "bg-[#111827] text-white border-[#111827]"
                        : "bg-white text-[#475467] border-[#EAECF0] hover:bg-[#F9FAFB]"
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              {/* Sector, Conglomerate & Sort Controls */}
              <div className="grid grid-cols-2 gap-2">
                <select
                  aria-label="Filter Sektor"
                  value={sectorFilter}
                  onChange={(e) =>
                    setSectorFilter(e.target.value as SectorName | "ALL")
                  }
                  className="rounded-lg bg-[#F9FAFB] border border-[#EAECF0] px-2.5 py-1.5 text-[11px] font-medium text-[#344054] focus:outline-none focus:border-[#00AA5B]"
                >
                  <option value="ALL">Semua Sektor</option>
                  {ALL_SECTORS.filter((s) => s !== "Lainnya").map((sec) => (
                    <option key={sec} value={sec}>
                      {sec}
                    </option>
                  ))}
                </select>

                <select
                  aria-label="Urutkan Saham"
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as SortBy)}
                  className="rounded-lg bg-[#F9FAFB] border border-[#EAECF0] px-2.5 py-1.5 text-[11px] font-medium text-[#344054] focus:outline-none focus:border-[#00AA5B]"
                >
                  <option value="SCORE">Urut: Skor Terbaik</option>
                  <option value="RVOL">Urut: RVOL Tertinggi</option>
                  <option value="CHANGE">Urut: % Kenaikan</option>
                  <option value="VALUE">Urut: Nilai Transaksi</option>
                </select>

                <select
                  aria-label="Filter Grup Konglomerasi"
                  value={conglomerateFilter}
                  onChange={(e) => setConglomerateFilter(e.target.value)}
                  className="col-span-2 rounded-lg bg-[#F9FAFB] border border-[#EAECF0] px-2.5 py-1.5 text-[11px] font-medium text-[#344054] focus:outline-none focus:border-[#00AA5B]"
                >
                  <option value="ALL">Semua Grup Konglomerasi</option>
                  {IDX_CONGLOMERATES.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.name} ({g.controller})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Stock List Rows */}
            <div className="lg:overflow-y-auto divide-y divide-[#F2F4F7] flex-1">
              {/* If a custom ticker outside the scanned list is currently open on mobile */}
              {isDesktop === false &&
                detailData &&
                selectedTicker === detailData.setup.ticker &&
                !scanData?.setups.some(
                  (s) => s.ticker === detailData.setup.ticker
                ) && (
                  <div className="border-b border-[#EAECF0]">
                    <div className="px-3.5 py-2.5 bg-[#ECFDF3]/60 flex items-center justify-between">
                      <span className="text-xs font-bold text-[#008A49]">
                        Hasil Analisa Custom: {detailData.setup.ticker}
                      </span>
                      <ActionBadge action={detailData.setup.action} />
                    </div>
                    <StockDetailPanel
                      setup={detailData.setup}
                      detailData={detailData}
                      detailLoading={detailLoading}
                      idxIntel={idxIntel}
                      idxIntelLoading={idxIntelLoading}
                      onRefreshIdxIntel={() =>
                        fetchIdxIntel(detailData.setup.ticker, { refresh: true })
                      }
                      onLoadIdxFinancials={() =>
                        fetchIdxIntel(detailData.setup.ticker, {
                          includeFinancials: true,
                        })
                      }
                      onSelectTicker={handleCustomLookup}
                      compact
                      onClose={() => setSelectedTicker(scanData?.setups[0]?.ticker ?? null)}
                    />
                  </div>
                )}

              {scanLoading && !scanData ? (
                <div className="p-4 space-y-2.5">
                  {Array.from({ length: 8 }).map((_, i) => (
                    <div
                      key={i}
                      className="h-16 rounded-xl bg-[#F2F4F7] animate-pulse"
                    />
                  ))}
                </div>
              ) : filteredSetups.length === 0 ? (
                <div className="p-8 text-center space-y-2">
                  <p className="text-xs text-[#667085]">
                    Tidak ada emiten yang sesuai filter saat ini.
                  </p>
                  {quickFilter !== "ALL" ||
                  sectorFilter !== "ALL" ||
                  conglomerateFilter !== "ALL" ? (
                    <button
                      type="button"
                      onClick={() => {
                        setQuickFilter("ALL");
                        setSectorFilter("ALL");
                        setConglomerateFilter("ALL");
                        setSearchQuery("");
                      }}
                      className="text-xs font-semibold text-[#00AA5B] hover:underline"
                    >
                      Reset semua filter
                    </button>
                  ) : null}
                </div>
              ) : (
                filteredSetups.map((item) => {
                  const isDesktopSelected =
                    isDesktop !== false && activeSetup?.ticker === item.ticker;
                  const isMobileExpanded =
                    isDesktop === false && expandedMobileTicker === item.ticker;
                  const isHighlighted = isDesktopSelected || isMobileExpanded;

                  const rowSetup =
                    isMobileExpanded &&
                    detailData &&
                    detailData.setup.ticker === item.ticker
                      ? detailData.setup
                      : item;
                  const rowGroup = getPrimaryConglomerateForTicker(item.ticker);

                  return (
                    <div
                      key={item.ticker}
                      ref={(el) => {
                        rowRefs.current[item.ticker] = el;
                      }}
                      className="scroll-mt-[110px]"
                    >
                      <button
                        type="button"
                        onClick={() => handleRowClick(item.ticker)}
                        aria-expanded={
                          isDesktop === false ? isMobileExpanded : undefined
                        }
                        className={`w-full text-left px-3.5 py-3 transition-colors flex items-center justify-between gap-2.5 ${
                          isHighlighted
                            ? "bg-[#ECFDF3]/60 border-l-[3px] border-l-[#00AA5B]"
                            : "hover:bg-[#F9FAFB] border-l-[3px] border-l-transparent"
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div
                            className={`w-9 h-9 rounded-xl flex items-center justify-center text-[11px] font-extrabold tracking-tight shrink-0 ${getSectorAvatarStyle(
                              item.sector
                            )}`}
                          >
                            {item.ticker.slice(0, 4)}
                          </div>

                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="font-bold text-sm text-[#111827]">
                                {item.ticker}
                              </span>
                              <WavePill wave={item.wave} />
                              {item.strategy !== "NONE" && (
                                <span className="text-[10px] font-semibold text-[#008A49] bg-[#ECFDF3] px-1.5 py-0.5 rounded-md truncate">
                                  {getStrategyShortTag(item.strategy)}
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] text-[#667085] truncate mt-0.5">
                              {item.name}
                            </div>
                            <div className="flex items-center gap-2 text-[10px] font-mono-num text-[#98A2B3] mt-0.5">
                              <span>RVOL {item.volume.rvol}x</span>
                              <span>•</span>
                              <span>{formatCompactIdr(item.volume.avgValueIdr)}</span>
                              {rowGroup && (
                                <>
                                  <span>•</span>
                                  <span className="font-sans font-semibold text-[#4338CA] truncate">
                                    {rowGroup.name.replace("Grup ", "")}
                                  </span>
                                </>
                              )}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <div className="text-right">
                            <div className="font-mono-num font-bold text-xs sm:text-sm text-[#111827]">
                              {formatIdrPrice(item.currentPrice)}
                            </div>
                            <div
                              className={`font-mono-num text-[11px] font-semibold ${
                                item.changePct > 0
                                  ? "text-[#00AA5B]"
                                  : item.changePct < 0
                                  ? "text-[#E53935]"
                                  : "text-[#667085]"
                              }`}
                            >
                              {formatSignedPct(item.changePct)}
                            </div>
                            <div className="flex items-center justify-end gap-1.5 mt-1">
                              <ActionBadge action={item.action} />
                              <span className="text-[10px] font-mono-num font-bold text-[#475467]">
                                {item.score.total}
                              </span>
                            </div>
                          </div>

                          <span className="lg:hidden text-[#98A2B3]">
                            {isMobileExpanded ? (
                              <ChevronUp className="w-4 h-4 text-[#00AA5B]" />
                            ) : (
                              <ChevronDown className="w-4 h-4" />
                            )}
                          </span>
                        </div>
                      </button>

                      {/* Mobile Inline Expandable Detail */}
                      {isMobileExpanded && (
                        <div className="lg:hidden">
                          <StockDetailPanel
                            setup={rowSetup}
                            detailData={detailData}
                            detailLoading={detailLoading}
                            idxIntel={idxIntel}
                            idxIntelLoading={idxIntelLoading}
                            onRefreshIdxIntel={() =>
                              fetchIdxIntel(rowSetup.ticker, { refresh: true })
                            }
                            onLoadIdxFinancials={() =>
                              fetchIdxIntel(rowSetup.ticker, {
                                includeFinancials: true,
                              })
                            }
                            onSelectTicker={handleCustomLookup}
                            compact
                            onClose={() => setExpandedMobileTicker(null)}
                          />
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </section>

          {/* RIGHT COLUMN: Desktop Focused Detail View */}
          <section className="hidden lg:block lg:col-span-8">
            {isDesktop === true ? (
              !activeSetup ? (
                <div className="rounded-2xl border border-[#EAECF0] bg-white p-14 text-center text-sm text-[#667085] shadow-[0_1px_2px_rgba(16,24,40,0.04)]">
                  {scanLoading
                    ? "Memindai saham LQ45 & Top Populer BEI, menghitung Volume, Elliott Wave, dan kalibrasi probabilitas..."
                    : "Pilih emiten di sebelah kiri atau ketik kode saham BEI di kolom pencarian."}
                </div>
              ) : (
                <StockDetailPanel
                  setup={activeSetup}
                  detailData={detailData}
                  detailLoading={detailLoading}
                  idxIntel={idxIntel}
                  idxIntelLoading={idxIntelLoading}
                  onRefreshIdxIntel={() =>
                    fetchIdxIntel(activeSetup.ticker, { refresh: true })
                  }
                  onLoadIdxFinancials={() =>
                    fetchIdxIntel(activeSetup.ticker, {
                      includeFinancials: true,
                    })
                  }
                  onSelectTicker={handleCustomLookup}
                />
              )
            ) : (
              <div className="rounded-2xl border border-[#EAECF0] bg-white p-12 text-center text-sm text-[#98A2B3]">
                Memuat panel analisa...
              </div>
            )}
          </section>
        </div>
        )}

        <p className="lg:hidden text-[11px] text-[#98A2B3] text-center pt-2 pb-4 px-2">
          Disclaimer: Hasil pemindaian teknikal, estimasi Elliott Wave, dan backtest historis bersifat alat bantu riset dan bukan ajakan membeli/menjual saham.
        </p>
      </main>
    </div>
  );
}
