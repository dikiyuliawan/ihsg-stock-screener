"use client";

import { useMemo } from "react";
import {
  ArrowRight,
  Building2,
  Flame,
  Sparkles,
  TrendingDown,
  TrendingUp,
} from "lucide-react";
import {
  ConglomerateBreadth,
  GroupRotationStatus,
  StockSetup,
} from "@/lib/types";
import { computeConglomerateBreadth } from "@/lib/market/conglomerates";
import { formatSignedPct, getStrategyShortTag } from "@/lib/format";

interface ConglomerateRadarViewProps {
  setups: StockSetup[];
  loading: boolean;
  onSelectGroupFilter: (groupId: string) => void;
  onSelectTicker: (ticker: string) => void;
}

function RotationBadge({ status }: { status: GroupRotationStatus }) {
  switch (status) {
    case "HOT_RALLY":
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-[#ECFDF3] text-[#008A49] border border-[#A6F4C5] px-2.5 py-0.5 text-[10px] font-bold">
          <Flame className="w-3 h-3" />
          Grup Rally
        </span>
      );
    case "AKUMULASI_GRUP":
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-[#EFF6FF] text-[#1D4ED8] border border-[#BFDBFE] px-2.5 py-0.5 text-[10px] font-bold">
          <TrendingUp className="w-3 h-3" />
          Akumulasi Grup
        </span>
      );
    case "TERTEKAN":
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-[#FEF2F2] text-[#E53935] border border-[#FECACA] px-2.5 py-0.5 text-[10px] font-bold">
          <TrendingDown className="w-3 h-3" />
          Tertekan
        </span>
      );
    default:
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-[#F2F4F7] text-[#475467] border border-[#EAECF0] px-2.5 py-0.5 text-[10px] font-semibold">
          Campuran
        </span>
      );
  }
}

export function ConglomerateRadarView({
  setups,
  loading,
  onSelectGroupFilter,
  onSelectTicker,
}: ConglomerateRadarViewProps) {
  const breadthList: ConglomerateBreadth[] = useMemo(
    () => computeConglomerateBreadth(setups),
    [setups]
  );

  const hotCount = breadthList.filter(
    (b) => b.rotationStatus === "HOT_RALLY"
  ).length;
  const accumCount = breadthList.filter(
    (b) => b.rotationStatus === "AKUMULASI_GRUP"
  ).length;
  const totalBuyInGroups = breadthList.reduce((acc, b) => acc + b.buyCount, 0);

  if (loading && setups.length === 0) {
    return (
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {Array.from({ length: 6 }).map((_, i) => (
          <div
            key={i}
            className="h-60 rounded-2xl border border-[#EAECF0] bg-white animate-pulse"
          />
        ))}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Radar Summary Header */}
      <div className="rounded-2xl border border-[#EAECF0] bg-white p-4 shadow-[0_1px_2px_rgba(16,24,40,0.03)] flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-0.5">
          <div className="flex items-center gap-2">
            <Building2 className="w-4 h-4 text-[#00AA5B]" />
            <h2 className="text-sm sm:text-base font-bold text-[#111827]">
              Radar Rotasi Konglomerasi IDX
            </h2>
          </div>
          <p className="text-xs text-[#667085]">
            Deteksi kekompakan grup besar di BEI — pantau saham{" "}
            <strong className="text-[#111827]">Leader</strong> yang sudah breakout dan kandidat{" "}
            <strong className="text-[#111827]">Laggard / Sympathy Play</strong> dalam satu grup.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="inline-flex items-center gap-1.5 rounded-xl bg-[#ECFDF3] border border-[#A6F4C5] px-3 py-1.5 font-semibold text-[#008A49]">
            <Flame className="w-3.5 h-3.5" />
            {hotCount} Grup Rally
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-xl bg-[#EFF6FF] border border-[#BFDBFE] px-3 py-1.5 font-semibold text-[#1D4ED8]">
            <TrendingUp className="w-3.5 h-3.5" />
            {accumCount} Akumulasi
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-xl bg-[#F9FAFB] border border-[#EAECF0] px-3 py-1.5 font-mono-num font-semibold text-[#344054]">
            {totalBuyInGroups} Sinyal BUY Grup
          </span>
        </div>
      </div>

      {/* Group Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {breadthList.map((item) => {
          const { group, scannedSetups, unscannedTickers } = item;
          const totalScanned = scannedSetups.length;
          const buyPct =
            totalScanned > 0 ? Math.round((item.buyCount / totalScanned) * 100) : 0;
          const watchPct =
            totalScanned > 0
              ? Math.round((item.watchCount / totalScanned) * 100)
              : 0;

          return (
            <div
              key={group.id}
              className="rounded-2xl border border-[#EAECF0] bg-white p-4 shadow-[0_1px_2px_rgba(16,24,40,0.04)] hover:border-[#D0D5DD] transition-all flex flex-col justify-between gap-3.5"
            >
              <div className="space-y-3">
                {/* Card Top */}
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span
                        className={`inline-flex items-center justify-center w-7 h-7 rounded-lg text-[11px] font-extrabold shrink-0 ${group.accentBg} ${group.accentText}`}
                      >
                        {group.name.replace("Grup ", "").slice(0, 2).toUpperCase()}
                      </span>
                      <div className="min-w-0">
                        <h3 className="text-sm font-bold text-[#111827] truncate">
                          {group.name}
                        </h3>
                        <p className="text-[11px] text-[#667085] truncate">
                          {group.controller}
                        </p>
                      </div>
                    </div>
                  </div>
                  <RotationBadge status={item.rotationStatus} />
                </div>

                {/* KPI Mini Row */}
                <div className="grid grid-cols-4 gap-1.5 text-center">
                  <div className="rounded-xl bg-[#F9FAFB] border border-[#EAECF0] py-1.5 px-1">
                    <div className="text-[10px] text-[#667085]">BUY</div>
                    <div className="text-xs font-extrabold font-mono-num text-[#00AA5B]">
                      {item.buyCount}
                    </div>
                  </div>
                  <div className="rounded-xl bg-[#F9FAFB] border border-[#EAECF0] py-1.5 px-1">
                    <div className="text-[10px] text-[#667085]">Watch</div>
                    <div className="text-xs font-extrabold font-mono-num text-[#B45309]">
                      {item.watchCount}
                    </div>
                  </div>
                  <div className="rounded-xl bg-[#F9FAFB] border border-[#EAECF0] py-1.5 px-1">
                    <div className="text-[10px] text-[#667085]">Avg %</div>
                    <div
                      className={`text-xs font-extrabold font-mono-num ${
                        item.avgChangePct > 0
                          ? "text-[#00AA5B]"
                          : item.avgChangePct < 0
                          ? "text-[#E53935]"
                          : "text-[#475467]"
                      }`}
                    >
                      {totalScanned > 0 ? formatSignedPct(item.avgChangePct, 1) : "-"}
                    </div>
                  </div>
                  <div className="rounded-xl bg-[#F9FAFB] border border-[#EAECF0] py-1.5 px-1">
                    <div className="text-[10px] text-[#667085]">Skor</div>
                    <div className="text-xs font-extrabold font-mono-num text-[#111827]">
                      {totalScanned > 0 ? item.avgScore : "-"}
                    </div>
                  </div>
                </div>

                {/* Breadth Bar */}
                {totalScanned > 0 && (
                  <div className="space-y-1">
                    <div className="h-1.5 rounded-full bg-[#F2F4F7] overflow-hidden flex">
                      <div
                        className="bg-[#00AA5B]"
                        style={{ width: `${buyPct}%` }}
                      />
                      <div
                        className="bg-[#F59E0B]"
                        style={{ width: `${watchPct}%` }}
                      />
                    </div>
                    <div className="flex items-center justify-between text-[10px] text-[#98A2B3] font-mono-num">
                      <span>
                        {item.greenCount}/{totalScanned} hijau • {item.akumulasiCount} akumulasi
                      </span>
                      <span>{group.tickers.length} emiten</span>
                    </div>
                  </div>
                )}

                {/* Leader vs Laggard / Sympathy Play */}
                {(item.leader || item.laggardCandidate) && (
                  <div className="grid grid-cols-2 gap-2">
                    {item.leader && (
                      <button
                        type="button"
                        onClick={() => onSelectTicker(item.leader!.ticker)}
                        className="text-left rounded-xl bg-[#ECFDF3]/60 hover:bg-[#ECFDF3] border border-[#A6F4C5] p-2 transition-colors"
                      >
                        <div className="text-[10px] font-semibold text-[#008A49]">
                          Leader Grup
                        </div>
                        <div className="mt-0.5 flex items-baseline justify-between gap-1">
                          <span className="text-xs font-extrabold font-mono-num text-[#111827]">
                            {item.leader.ticker}
                          </span>
                          <span
                            className={`text-[10px] font-mono-num font-bold ${
                              item.leader.changePct >= 0
                                ? "text-[#00AA5B]"
                                : "text-[#E53935]"
                            }`}
                          >
                            {formatSignedPct(item.leader.changePct, 1)}
                          </span>
                        </div>
                        <div className="text-[10px] text-[#667085] truncate">
                          Skor {item.leader.score.total} • {item.leader.wave.shortBadge}
                        </div>
                      </button>
                    )}

                    {item.laggardCandidate && (
                      <button
                        type="button"
                        onClick={() =>
                          onSelectTicker(item.laggardCandidate!.ticker)
                        }
                        className="text-left rounded-xl bg-[#EFF6FF]/60 hover:bg-[#EFF6FF] border border-[#BFDBFE] p-2 transition-colors"
                      >
                        <div className="text-[10px] font-semibold text-[#1D4ED8] inline-flex items-center gap-1">
                          <Sparkles className="w-2.5 h-2.5" />
                          Sympathy / Laggard
                        </div>
                        <div className="mt-0.5 flex items-baseline justify-between gap-1">
                          <span className="text-xs font-extrabold font-mono-num text-[#111827]">
                            {item.laggardCandidate.ticker}
                          </span>
                          <span
                            className={`text-[10px] font-mono-num font-bold ${
                              item.laggardCandidate.changePct >= 0
                                ? "text-[#00AA5B]"
                                : "text-[#E53935]"
                            }`}
                          >
                            {formatSignedPct(item.laggardCandidate.changePct, 1)}
                          </span>
                        </div>
                        <div className="text-[10px] text-[#667085] truncate">
                          {item.laggardCandidate.strategy !== "NONE"
                            ? getStrategyShortTag(item.laggardCandidate.strategy)
                            : item.laggardCandidate.wave.shortBadge}{" "}
                          • Skor {item.laggardCandidate.score.total}
                        </div>
                      </button>
                    )}
                  </div>
                )}

                {/* Member Ticker Chips */}
                <div className="flex flex-wrap gap-1.5">
                  {scannedSetups.map((s) => (
                    <button
                      key={s.ticker}
                      type="button"
                      onClick={() => onSelectTicker(s.ticker)}
                      className="inline-flex items-center gap-1 rounded-lg bg-[#F9FAFB] hover:bg-[#ECFDF3] border border-[#EAECF0] hover:border-[#A6F4C5] px-2 py-1 text-[11px] font-mono-num transition-colors"
                    >
                      <span
                        className={`w-1.5 h-1.5 rounded-full ${
                          s.action === "BUY"
                            ? "bg-[#00AA5B]"
                            : s.action === "WATCHLIST"
                            ? "bg-[#F59E0B]"
                            : s.action === "AVOID"
                            ? "bg-[#E53935]"
                            : "bg-[#98A2B3]"
                        }`}
                      />
                      <span className="font-bold text-[#111827]">{s.ticker}</span>
                      <span
                        className={`text-[10px] font-semibold ${
                          s.changePct > 0
                            ? "text-[#00AA5B]"
                            : s.changePct < 0
                            ? "text-[#E53935]"
                            : "text-[#667085]"
                        }`}
                      >
                        {formatSignedPct(s.changePct, 1)}
                      </span>
                    </button>
                  ))}

                  {unscannedTickers.map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => onSelectTicker(t)}
                      title={`Analisa live ${t}.JK + KSEI`}
                      className="inline-flex items-center gap-1 rounded-lg bg-white hover:bg-[#EEF2FF] border border-dashed border-[#D0D5DD] hover:border-[#C7D2FE] px-2 py-1 text-[11px] font-mono-num text-[#667085] hover:text-[#4338CA] transition-colors"
                    >
                      <span className="font-semibold">{t}</span>
                      <span className="text-[9px] uppercase tracking-wider">
                        Live
                      </span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Footer Action */}
              <div className="pt-2 border-t border-[#F2F4F7] flex items-center justify-between gap-2">
                <span className="text-[10px] text-[#98A2B3] truncate">
                  {group.description}
                </span>
                <button
                  type="button"
                  onClick={() => onSelectGroupFilter(group.id)}
                  className="shrink-0 inline-flex items-center gap-1 text-xs font-semibold text-[#00AA5B] hover:text-[#008A49]"
                >
                  <span>Filter</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
