"use client";

import { useState } from "react";
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  BarChart3,
  Building2,
  Check,
  Clock,
  Copy,
  Eye,
  ShieldAlert,
  Sparkles,
  Target,
  TrendingUp,
  Waves,
  X,
  XCircle,
} from "lucide-react";
import { IdxIntelResponse, StockDetailResponse, StockSetup } from "@/lib/types";
import {
  formatCompactIdr,
  formatIdrPrice,
  formatSignedPct,
  formatTradePlanText,
  getStrategyLabel,
  getVolumeSignalLabel,
} from "@/lib/format";
import { getPrimaryConglomerateForTicker } from "@/lib/market/conglomerates";
import { StockChart } from "@/components/StockChart";
import { LotRiskCalculator } from "@/components/LotRiskCalculator";
import { IdxIntelPanel } from "@/components/IdxIntelPanel";

export function ActionBadge({
  action,
  size = "sm",
}: {
  action: StockSetup["action"];
  size?: "sm" | "lg";
}) {
  const pad = size === "lg" ? "px-3 py-1 text-xs" : "px-2 py-0.5 text-[10px]";
  if (action === "BUY") {
    return (
      <span
        className={`inline-flex items-center gap-1 rounded-full font-bold tracking-wide bg-[#ECFDF3] text-[#00AA5B] border border-[#A6F4C5] ${pad}`}
      >
        <TrendingUp className={size === "lg" ? "w-3.5 h-3.5" : "w-3 h-3"} />
        BUY
      </span>
    );
  }
  if (action === "WATCHLIST") {
    return (
      <span
        className={`inline-flex items-center gap-1 rounded-full font-semibold tracking-wide bg-[#FFFBEB] text-[#B45309] border border-[#FDE68A] ${pad}`}
      >
        <Eye className={size === "lg" ? "w-3.5 h-3.5" : "w-3 h-3"} />
        WATCH
      </span>
    );
  }
  if (action === "AVOID") {
    return (
      <span
        className={`inline-flex items-center gap-1 rounded-full font-semibold tracking-wide bg-[#FEF2F2] text-[#E53935] border border-[#FECACA] ${pad}`}
      >
        <XCircle className={size === "lg" ? "w-3.5 h-3.5" : "w-3 h-3"} />
        AVOID
      </span>
    );
  }
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full font-medium tracking-wide bg-[#F2F4F7] text-[#667085] border border-[#EAECF0] ${pad}`}
    >
      <Clock className={size === "lg" ? "w-3.5 h-3.5" : "w-3 h-3"} />
      WAIT
    </span>
  );
}

export function WavePill({
  wave,
}: {
  wave: StockSetup["wave"];
}) {
  const styles: Record<StockSetup["wave"]["entryQuality"], string> = {
    PRIME: "bg-[#EEF2FF] text-[#4338CA] border-[#C7D2FE]",
    GOOD: "bg-[#EFF6FF] text-[#1D4ED8] border-[#BFDBFE]",
    CAUTION: "bg-[#FFFBEB] text-[#B45309] border-[#FDE68A]",
    AVOID: "bg-[#FEF2F2] text-[#B91C1C] border-[#FECACA]",
  };
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${styles[wave.entryQuality]}`}
    >
      {wave.shortBadge}
    </span>
  );
}

interface StockDetailPanelProps {
  setup: StockSetup;
  detailData: StockDetailResponse | null;
  detailLoading: boolean;
  idxIntel?: IdxIntelResponse | null;
  idxIntelLoading?: boolean;
  onRefreshIdxIntel?: () => void;
  onLoadIdxFinancials?: () => void;
  onSelectTicker?: (ticker: string) => void;
  compact?: boolean;
  onClose?: () => void;
}

export function StockDetailPanel({
  setup,
  detailData,
  detailLoading,
  idxIntel = null,
  idxIntelLoading = false,
  onRefreshIdxIntel,
  onLoadIdxFinancials,
  onSelectTicker,
  compact = false,
  onClose,
}: StockDetailPanelProps) {
  const [copied, setCopied] = useState(false);

  const localGroup = getPrimaryConglomerateForTicker(setup.ticker);
  const activeIntel =
    idxIntel && idxIntel.ticker === setup.ticker ? idxIntel : null;
  const displayGroupName =
    activeIntel?.conglomerate.groupName ?? localGroup?.name ?? null;
  const confluenceTags = activeIntel?.confluenceTags ?? [];

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(formatTradePlanText(setup));
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  const chartReady = detailData && detailData.setup.ticker === setup.ticker;
  const hasActionablePlan =
    setup.action === "BUY" || setup.action === "WATCHLIST";

  const scoreBars = [
    { label: "Tren & HTF", val: setup.score.trend, max: 25 },
    { label: "Volume & Flow", val: setup.score.volume, max: 25 },
    { label: "Elliott Wave", val: setup.score.wave, max: 20 },
    { label: "Momentum", val: setup.score.momentum, max: 15 },
    { label: "Risk / Reward", val: setup.score.riskReward, max: 15 },
  ];

  return (
    <div
      className={
        compact
          ? "bg-[#F9FAFB] border-t border-[#EAECF0] px-3.5 py-4 space-y-3.5"
          : "space-y-4"
      }
    >
      {/* Hero Summary Card */}
      <div
        className={
          compact
            ? "space-y-3.5"
            : "rounded-2xl border border-[#EAECF0] bg-white p-5 shadow-[0_1px_2px_rgba(16,24,40,0.04)]"
        }
      >
        {compact ? (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-medium text-[#475467] bg-white border border-[#EAECF0] px-2.5 py-0.5 rounded-full">
                {setup.sector}
              </span>
              {setup.strategy !== "NONE" && (
                <span className="text-[11px] font-semibold text-[#00AA5B] bg-[#ECFDF3] border border-[#D1FADF] px-2.5 py-0.5 rounded-full">
                  {getStrategyLabel(setup.strategy)}
                </span>
              )}
              <span className="text-[11px] font-mono-num text-[#667085] bg-white border border-[#EAECF0] px-2 py-0.5 rounded-full">
                Skor <strong className="text-[#111827]">{setup.score.total}</strong>/100
              </span>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex items-center gap-1 rounded-lg bg-white hover:bg-[#F9FAFB] border border-[#D0D5DD] px-2.5 py-1 text-[11px] font-medium text-[#344054]"
              >
                {copied ? (
                  <>
                    <Check className="w-3 h-3 text-[#00AA5B]" />
                    <span className="text-[#00AA5B]">Tersalin</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3 h-3" />
                    <span>Copy</span>
                  </>
                )}
              </button>
              {onClose && (
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Tutup detail"
                  className="inline-flex items-center justify-center rounded-lg bg-white border border-[#D0D5DD] p-1 text-[#667085] hover:text-[#111827]"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
        ) : (
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-2xl font-extrabold tracking-tight text-[#111827]">
                  {setup.ticker}
                </h2>
                <ActionBadge action={setup.action} size="lg" />
                {setup.strategy !== "NONE" && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#ECFDF3] text-[#008A49] border border-[#D1FADF] px-2.5 py-0.5 text-xs font-semibold">
                    <Sparkles className="w-3 h-3" />
                    {getStrategyLabel(setup.strategy)}
                  </span>
                )}
                <span className="text-xs font-medium text-[#667085] bg-[#F2F4F7] px-2.5 py-0.5 rounded-full">
                  {setup.sector}
                </span>
                {displayGroupName && (
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#4338CA] bg-[#EEF2FF] border border-[#C7D2FE] px-2.5 py-0.5 rounded-full">
                    <Building2 className="w-3 h-3" />
                    {displayGroupName}
                  </span>
                )}
              </div>

              {confluenceTags.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5">
                  {confluenceTags.map((tag) => (
                    <span
                      key={tag.id}
                      title={tag.detail}
                      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold border ${
                        tag.tone === "positive"
                          ? "bg-[#ECFDF3] text-[#008A49] border-[#A6F4C5]"
                          : tag.tone === "negative"
                          ? "bg-[#FEF2F2] text-[#E53935] border-[#FECACA]"
                          : "bg-[#F2F4F7] text-[#475467] border-[#EAECF0]"
                      }`}
                    >
                      {tag.label}
                    </span>
                  ))}
                </div>
              )}

              <p className="text-xs text-[#667085]">{setup.name}</p>

              <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 pt-1 text-xs text-[#667085]">
                <span className="text-xl font-bold font-mono-num text-[#111827]">
                  {formatIdrPrice(setup.currentPrice)}
                </span>
                <span
                  className={`inline-flex items-center gap-0.5 font-mono-num font-semibold text-sm ${
                    setup.changePct > 0
                      ? "text-[#00AA5B]"
                      : setup.changePct < 0
                      ? "text-[#E53935]"
                      : "text-[#667085]"
                  }`}
                >
                  {setup.changePct >= 0 ? (
                    <ArrowUpRight className="w-4 h-4" />
                  ) : (
                    <ArrowDownRight className="w-4 h-4" />
                  )}
                  {formatSignedPct(setup.changePct)}
                </span>
                <span className="h-3.5 w-px bg-[#EAECF0]" />
                <span>
                  Avg Val:{" "}
                  <strong className="font-mono-num text-[#344054]">
                    {formatCompactIdr(setup.volume.avgValueIdr)}
                  </strong>
                </span>
                <span>
                  HTF {setup.htfTimeframe.toUpperCase()}:{" "}
                  <strong
                    className={
                      setup.indicators.htfTrend === "BULLISH"
                        ? "text-[#00AA5B]"
                        : setup.indicators.htfTrend === "BEARISH"
                        ? "text-[#E53935]"
                        : "text-[#475467]"
                    }
                  >
                    {setup.indicators.htfTrend}
                  </strong>
                </span>
                {setup.indicators.rsVsIhsgPct !== null && (
                  <span>
                    vs IHSG:{" "}
                    <strong
                      className={`font-mono-num ${
                        setup.indicators.rsVsIhsgPct >= 0
                          ? "text-[#00AA5B]"
                          : "text-[#E53935]"
                      }`}
                    >
                      {formatSignedPct(setup.indicators.rsVsIhsgPct, 1)}
                    </strong>
                  </span>
                )}
              </div>
            </div>

            <div className="flex items-center gap-2.5">
              {/* Composite Technical Score Pill */}
              <div className="rounded-xl bg-[#F9FAFB] border border-[#EAECF0] px-3.5 py-2 text-center">
                <div className="text-[10px] font-medium uppercase tracking-wider text-[#667085]">
                  Skor Teknikal
                </div>
                <div
                  className={`text-lg font-extrabold font-mono-num leading-tight mt-0.5 ${
                    setup.score.total >= 72
                      ? "text-[#00AA5B]"
                      : setup.score.total >= 55
                      ? "text-[#2563EB]"
                      : "text-[#667085]"
                  }`}
                >
                  {setup.score.total}
                  <span className="text-xs font-medium text-[#98A2B3]">/100</span>
                </div>
              </div>

              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex items-center gap-1.5 rounded-xl bg-white hover:bg-[#F9FAFB] border border-[#D0D5DD] px-3 py-2 text-xs font-semibold text-[#344054] transition-colors"
              >
                {copied ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-[#00AA5B]" />
                    <span className="text-[#00AA5B]">Tersalin</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>Copy Plan</span>
                  </>
                )}
              </button>
            </div>
          </div>
        )}

        {/* WAVE & VOLUME INSIGHT STRIP (2 clean cards) */}
        <div
          className={`grid grid-cols-1 md:grid-cols-2 gap-3 ${
            compact ? "" : "mt-5"
          }`}
        >
          {/* Elliott Wave Insight Card */}
          <div className="rounded-xl border border-[#E0E7FF] bg-[#F5F7FF]/60 p-3.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-bold text-[#3730A3]">
                <Waves className="w-4 h-4 text-[#4F46E5]" />
                <span>Estimasi Elliott Wave</span>
              </div>
              <div className="flex items-center gap-1.5">
                <WavePill wave={setup.wave} />
                <span className="text-[10px] font-medium text-[#667085] bg-white px-2 py-0.5 rounded-full border border-[#EAECF0]">
                  {setup.wave.confidence}
                </span>
              </div>
            </div>

            <div className="text-xs font-semibold text-[#111827] mt-2">
              {setup.wave.statusLabel}
            </div>
            <p className="text-[11px] text-[#475467] mt-1 leading-relaxed">
              {setup.wave.summary}
            </p>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 mt-2.5 pt-2 border-t border-[#E0E7FF]/80 text-[11px] font-mono-num text-[#475467]">
              {setup.wave.fibRetracementPct !== null && (
                <span>
                  Retrace:{" "}
                  <strong className="text-[#111827]">
                    {setup.wave.fibRetracementPct}%
                  </strong>
                </span>
              )}
              {setup.wave.projectedTarget !== null && (
                <span>
                  Proyeksi:{" "}
                  <strong className="text-[#00AA5B]">
                    {formatIdrPrice(setup.wave.projectedTarget)}
                  </strong>
                </span>
              )}
              {setup.wave.invalidationPrice !== null && (
                <span>
                  Batal Wave:{" "}
                  <strong className="text-[#E53935]">
                    {formatIdrPrice(setup.wave.invalidationPrice)}
                  </strong>
                </span>
              )}
            </div>
          </div>

          {/* Volume & Money Flow Insight Card */}
          <div className="rounded-xl border border-[#EAECF0] bg-[#FCFCFD] p-3.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-bold text-[#111827]">
                <BarChart3 className="w-4 h-4 text-[#00AA5B]" />
                <span>Volume & Aliran Dana</span>
              </div>
              <span
                className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border ${
                  setup.volume.volumeSignal === "VOLUME_BREAKOUT" ||
                  setup.volume.volumeSignal === "AKUMULASI"
                    ? "bg-[#ECFDF3] text-[#00AA5B] border-[#A6F4C5]"
                    : setup.volume.volumeSignal === "DRY_UP_PULLBACK"
                    ? "bg-[#EFF6FF] text-[#2563EB] border-[#BFDBFE]"
                    : setup.volume.volumeSignal === "DISTRIBUSI"
                    ? "bg-[#FEF2F2] text-[#E53935] border-[#FECACA]"
                    : "bg-[#F2F4F7] text-[#475467] border-[#EAECF0]"
                }`}
              >
                {getVolumeSignalLabel(setup.volume.volumeSignal)}
              </span>
            </div>

            <p className="text-[11px] text-[#475467] mt-2 leading-relaxed">
              {setup.volume.summary}
            </p>

            <div className="grid grid-cols-4 gap-2 mt-2.5 pt-2 border-t border-[#F2F4F7] text-[11px] font-mono-num">
              <div>
                <div className="text-[10px] text-[#98A2B3]">RVOL</div>
                <div
                  className={`font-bold ${
                    setup.volume.rvol >= 1.5
                      ? "text-[#00AA5B]"
                      : "text-[#111827]"
                  }`}
                >
                  {setup.volume.rvol}x
                </div>
              </div>
              <div>
                <div className="text-[10px] text-[#98A2B3]">MFI 14</div>
                <div className="font-bold text-[#111827]">
                  {setup.volume.mfi14}
                </div>
              </div>
              <div>
                <div className="text-[10px] text-[#98A2B3]">Up/Dn Vol</div>
                <div
                  className={`font-bold ${
                    setup.volume.upDownVolRatio >= 1.2
                      ? "text-[#00AA5B]"
                      : setup.volume.upDownVolRatio < 0.85
                      ? "text-[#E53935]"
                      : "text-[#111827]"
                  }`}
                >
                  {setup.volume.upDownVolRatio}x
                </div>
              </div>
              <div>
                <div className="text-[10px] text-[#98A2B3]">OBV</div>
                <div
                  className={`font-bold text-[10px] mt-0.5 ${
                    setup.volume.obvTrend === "ACCUMULATION"
                      ? "text-[#00AA5B]"
                      : setup.volume.obvTrend === "DISTRIBUTION"
                      ? "text-[#E53935]"
                      : "text-[#667085]"
                  }`}
                >
                  {setup.volume.obvTrend === "ACCUMULATION"
                    ? "Naik"
                    : setup.volume.obvTrend === "DISTRIBUTION"
                    ? "Turun"
                    : "Datar"}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* 4-BOX ACTIONABLE TRADING PLAN (Fraksi Harga BEI) */}
        {hasActionablePlan ? (
          <div
            className={`grid grid-cols-2 xl:grid-cols-4 gap-2.5 sm:gap-3 ${
              compact ? "" : "mt-4"
            }`}
          >
            {/* 1. Entry */}
            <div className="col-span-1 xl:order-1 rounded-xl bg-[#EFF6FF]/60 border border-[#BFDBFE] p-3.5">
              <div className="flex items-center justify-between text-[11px] font-semibold text-[#1D4ED8]">
                <span>Area Entry</span>
                <span className="text-[10px] px-1.5 py-0.5 rounded-md bg-white text-[#2563EB] border border-[#DBEAFE]">
                  {setup.entry.type === "LIMIT_BOW"
                    ? "BOW Limit"
                    : setup.entry.type === "BREAKOUT_BUY"
                    ? "BOB"
                    : "Pullback"}
                </span>
              </div>
              <div className="text-lg font-extrabold font-mono-num text-[#111827] mt-1.5">
                {formatIdrPrice(setup.entry.ideal)}
              </div>
              <div className="text-[11px] font-mono-num text-[#475467] mt-1">
                Zona: {formatIdrPrice(setup.entry.zoneLow)} –{" "}
                {formatIdrPrice(setup.entry.zoneHigh)}
              </div>
              <div className="text-[10px] text-[#667085] mt-0.5 font-mono-num">
                Jarak dr harga: {formatSignedPct(setup.entry.distanceFromCurrentPct)}
              </div>
            </div>

            {/* 3. Stop Loss */}
            <div className="col-span-1 xl:order-3 rounded-xl bg-[#FEF2F2]/60 border border-[#FECACA] p-3.5">
              <div className="flex items-center justify-between text-[11px] font-semibold text-[#B91C1C]">
                <span>Stop Loss</span>
                <span className="text-[10px] font-mono-num text-[#E53935] bg-white px-1.5 py-0.5 rounded-md border border-[#FECACA]">
                  -{setup.stopLoss.distancePct}%
                </span>
              </div>
              <div className="text-lg font-extrabold font-mono-num text-[#E53935] mt-1.5">
                {formatIdrPrice(setup.stopLoss.price)}
              </div>
              <div className="text-[11px] text-[#667085] mt-1.5 leading-snug">
                Fraksi BEI di bawah support + ATR. Geser ke BE saat TP1 tercapai.
              </div>
            </div>

            {/* 2. Take Profit */}
            <div className="col-span-2 sm:col-span-1 xl:order-2 rounded-xl bg-[#ECFDF3]/70 border border-[#A6F4C5] p-3.5">
              <div className="flex items-center justify-between text-[11px] font-semibold text-[#008A49]">
                <span className="inline-flex items-center gap-1">
                  <Target className="w-3.5 h-3.5" /> Target Profit
                </span>
                <span className="text-[10px] font-mono-num bg-white text-[#00AA5B] px-1.5 py-0.5 rounded-md border border-[#D1FADF]">
                  1:{setup.takeProfits.tp2.rr} R:R
                </span>
              </div>
              <div className="mt-2 space-y-1.5 font-mono-num text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-[#667085]">TP1</span>
                  <span className="font-bold text-[#008A49]">
                    {formatIdrPrice(setup.takeProfits.tp1.price)}
                  </span>
                  <span className="text-[10px] text-[#00AA5B]">
                    +{setup.takeProfits.tp1.pct}% ({setup.takeProfits.tp1.rr}R)
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[#667085]">TP2</span>
                  <span className="font-bold text-[#00AA5B]">
                    {formatIdrPrice(setup.takeProfits.tp2.price)}
                  </span>
                  <span className="text-[10px] text-[#00AA5B]">
                    +{setup.takeProfits.tp2.pct}% ({setup.takeProfits.tp2.rr}R)
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[#667085]">TP3</span>
                  <span className="font-semibold text-[#344054]">
                    {formatIdrPrice(setup.takeProfits.tp3.price)}
                  </span>
                  <span className="text-[10px] text-[#667085]">
                    +{setup.takeProfits.tp3.pct}% ({setup.takeProfits.tp3.rr}R)
                  </span>
                </div>
              </div>
            </div>

            {/* 4. Invalidation */}
            <div className="col-span-2 sm:col-span-1 xl:order-4 rounded-xl bg-[#FFFBEB]/70 border border-[#FDE68A] p-3.5">
              <div className="flex items-center justify-between text-[11px] font-semibold text-[#B45309]">
                <span className="inline-flex items-center gap-1">
                  <ShieldAlert className="w-3.5 h-3.5" /> Invalidasi
                </span>
                <span className="text-[10px] bg-white text-[#B45309] px-1.5 py-0.5 rounded-md border border-[#FDE68A]">
                  Close {setup.timeframe.toUpperCase()}
                </span>
              </div>
              <div className="text-lg font-extrabold font-mono-num text-[#B45309] mt-1.5">
                {formatIdrPrice(setup.invalidation.price)}
              </div>
              <div className="text-[11px] text-[#78350F] mt-1.5 leading-snug">
                {setup.invalidation.rule}
              </div>
            </div>
          </div>
        ) : (
          <div
            className={`rounded-xl border p-4 ${
              setup.action === "AVOID"
                ? "bg-[#FEF2F2]/70 border-[#FECACA]"
                : "bg-[#F9FAFB] border-[#EAECF0]"
            } ${compact ? "" : "mt-4"}`}
          >
            <div className="flex items-start gap-2.5">
              {setup.action === "AVOID" ? (
                <XCircle className="w-5 h-5 text-[#E53935] shrink-0 mt-0.5" />
              ) : (
                <Clock className="w-5 h-5 text-[#D97706] shrink-0 mt-0.5" />
              )}
              <div>
                <div className="text-xs sm:text-sm font-bold text-[#111827]">
                  {setup.action === "AVOID"
                    ? "AVOID — Tekanan Jual / Struktur Kurang Mendukung"
                    : "WAIT — Tunggu Area Entry Lebih Optimal"}
                </div>
                <p className="text-xs text-[#475467] mt-1 leading-relaxed">
                  {setup.reasons[0]}
                </p>
                <p className="text-xs text-[#667085] mt-1.5">
                  {setup.invalidation.rule}
                </p>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Interactive Light Candlestick + Volume + Elliott Wave Chart */}
      {chartReady ? (
        <StockChart
          candles={detailData.candles}
          ema20={detailData.ema20Series}
          ema50={detailData.ema50Series}
          setup={setup}
          height={compact ? 280 : 370}
        />
      ) : (
        <div
          className="rounded-2xl border border-[#EAECF0] bg-white flex items-center justify-center text-xs text-[#667085]"
          style={{ height: compact ? 320 : 410 }}
        >
          {detailLoading
            ? `Memuat chart ${setup.ticker}.JK...`
            : "Chart belum tersedia."}
        </div>
      )}

      {/* Panggil.net IDX Smart Money, KSEI & Conglomerate Intelligence */}
      <IdxIntelPanel
        ticker={setup.ticker}
        intel={activeIntel}
        loading={idxIntelLoading}
        onRefresh={() => onRefreshIdxIntel?.()}
        onLoadFinancials={() => onLoadIdxFinancials?.()}
        onSelectTicker={onSelectTicker}
      />

      {/* Bottom 2-Column Section: Reasons/Score/Backtest & IDR Lot Calculator */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="rounded-2xl border border-[#EAECF0] bg-white p-4 shadow-[0_1px_2px_rgba(16,24,40,0.04)] space-y-4">
          {/* Score Breakdown */}
          <div>
            <div className="flex items-center justify-between mb-2.5">
              <span className="text-sm font-semibold text-[#111827]">
                Rincian Skor & Teknikal
              </span>
              <span className="text-xs font-mono-num font-bold text-[#00AA5B]">
                {setup.score.total}/100
              </span>
            </div>
            <div className="space-y-2">
              {scoreBars.map((b) => (
                <div key={b.label} className="flex items-center gap-2.5 text-xs">
                  <span className="w-24 text-[#667085] shrink-0 text-[11px]">
                    {b.label}
                  </span>
                  <div className="flex-1 h-1.5 rounded-full bg-[#F2F4F7] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[#00AA5B] transition-all"
                      style={{ width: `${Math.round((b.val / b.max) * 100)}%` }}
                    />
                  </div>
                  <span className="w-10 text-right font-mono-num text-[11px] font-semibold text-[#344054]">
                    {b.val}/{b.max}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Reasons & Warnings */}
          <div className="pt-3 border-t border-[#F2F4F7] space-y-2">
            <ul className="space-y-1.5 text-xs text-[#344054] leading-relaxed">
              {setup.reasons.map((reason, idx) => (
                <li key={idx} className="flex items-start gap-2">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#00AA5B] mt-1.5 shrink-0" />
                  <span>{reason}</span>
                </li>
              ))}
            </ul>

            {setup.warnings.length > 0 && (
              <div className="rounded-xl bg-[#FFFBEB] border border-[#FDE68A] p-2.5 space-y-1">
                {setup.warnings.map((warn, idx) => (
                  <div
                    key={idx}
                    className="flex items-start gap-2 text-[11px] text-[#92400E]"
                  >
                    <AlertTriangle className="w-3.5 h-3.5 text-[#D97706] shrink-0 mt-0.5" />
                    <span>{warn}</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Compact Technical Indicators Grid */}
          <div className="grid grid-cols-3 gap-2 pt-2 border-t border-[#F2F4F7] text-[11px] font-mono-num">
            <div className="rounded-xl bg-[#F9FAFB] px-2.5 py-2 border border-[#EAECF0]">
              <div className="text-[#98A2B3] text-[10px]">RSI (14)</div>
              <div className="font-bold text-[#111827] mt-0.5">
                {setup.indicators.rsi14}
              </div>
            </div>
            <div className="rounded-xl bg-[#F9FAFB] px-2.5 py-2 border border-[#EAECF0]">
              <div className="text-[#98A2B3] text-[10px]">ADX / ATR</div>
              <div className="font-bold text-[#111827] mt-0.5">
                {setup.indicators.adx14} • {setup.indicators.atrPct}%
              </div>
            </div>
            <div className="rounded-xl bg-[#F9FAFB] px-2.5 py-2 border border-[#EAECF0]">
              <div className="text-[#98A2B3] text-[10px]">MACD Hist</div>
              <div
                className={`font-bold mt-0.5 ${
                  setup.indicators.macdHist >= 0
                    ? "text-[#00AA5B]"
                    : "text-[#E53935]"
                }`}
              >
                {setup.indicators.macdHist >= 0 ? "+" : ""}
                {setup.indicators.macdHist}
              </div>
            </div>
          </div>

          {/* Walk-Forward Backtest Calibration Strip */}
          <div className="rounded-xl bg-[#F9FAFB] border border-[#EAECF0] p-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-[#344054]">
                Backtest Historis (Walk-Forward)
              </span>
              <span className="font-mono-num text-[11px] text-[#475467]">
                TP1 <strong className="text-[#00AA5B]">{setup.probability.tp1Prob}%</strong> •
                TP2 <strong className="text-[#2563EB]">{setup.probability.tp2Prob}%</strong> •
                EV{" "}
                <strong
                  className={
                    setup.probability.expectedValueR >= 0
                      ? "text-[#00AA5B]"
                      : "text-[#E53935]"
                  }
                >
                  {setup.probability.expectedValueR >= 0 ? "+" : ""}
                  {setup.probability.expectedValueR}R
                </strong>
              </span>
            </div>
            <div className="mt-2 h-1.5 rounded-full bg-[#EAECF0] overflow-hidden flex">
              <div
                className="bg-[#00AA5B]"
                style={{ width: `${Math.min(100, setup.probability.tp2Prob)}%` }}
              />
              <div
                className="bg-[#60A5FA]"
                style={{
                  width: `${Math.max(
                    0,
                    setup.probability.tp1Prob - setup.probability.tp2Prob
                  )}%`,
                }}
              />
            </div>
            <div className="mt-1.5 flex items-center justify-between text-[10px] font-mono-num text-[#667085]">
              <span>
                Sampel: {setup.probability.sampleSize} setup | Win TP1:{" "}
                {setup.probability.historicalWinRateTp1}% | PF:{" "}
                {setup.probability.profitFactor}
              </span>
              <span>{setup.probability.confidence}</span>
            </div>
          </div>
        </div>

        {/* IDR Lot & Risk Calculator */}
        <LotRiskCalculator setup={setup} />
      </div>

      {!compact && (
        <p className="text-[11px] text-[#98A2B3] text-center pb-3">
          Disclaimer: Hasil pemindaian teknikal, estimasi Elliott Wave, dan backtest historis bersifat alat bantu riset dan bukan ajakan membeli/menjual saham. Selalu gunakan manajemen risiko disiplin.
        </p>
      )}
    </div>
  );
}
