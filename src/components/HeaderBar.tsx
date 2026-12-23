"use client";

import { RefreshCw, TrendingDown, TrendingUp, Minus, Activity } from "lucide-react";
import { MarketPulse, Timeframe, UniverseId } from "@/lib/types";
import { formatIndexLevel, formatSignedPct } from "@/lib/format";

interface HeaderBarProps {
  timeframe: Timeframe;
  onTimeframeChange: (tf: Timeframe) => void;
  universe: UniverseId;
  onUniverseChange: (u: UniverseId) => void;
  marketPulse: MarketPulse | null;
  loading: boolean;
  updatedAt: number | null;
  onRefresh: () => void;
}

const TIMEFRAMES: { value: Timeframe; label: string; sub: string }[] = [
  { value: "1h", label: "1H", sub: "Intraday" },
  { value: "1d", label: "1D", sub: "Swing" },
  { value: "1w", label: "1W", sub: "Position" },
];

const UNIVERSES: { value: UniverseId; label: string }[] = [
  { value: "all", label: "LQ45 + Populer" },
  { value: "lq45", label: "LQ45" },
  { value: "popular", label: "Top Populer" },
];

export function HeaderBar({
  timeframe,
  onTimeframeChange,
  universe,
  onUniverseChange,
  marketPulse,
  loading,
  updatedAt,
  onRefresh,
}: HeaderBarProps) {
  const updatedLabel = updatedAt
    ? new Date(updatedAt).toLocaleTimeString("id-ID", {
        hour: "2-digit",
        minute: "2-digit",
      })
    : null;

  return (
    <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-[#EAECF0]">
      <div className="max-w-[1400px] mx-auto px-3.5 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
        {/* Brand + IHSG Market Pulse */}
        <div className="flex flex-wrap items-center gap-3 sm:gap-4">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-[#00AA5B] text-white flex items-center justify-center shadow-xs shrink-0">
              <Activity className="w-4 h-4 stroke-[2.5]" />
            </div>
            <div>
              <h1 className="text-sm sm:text-[15px] font-bold tracking-tight text-[#111827] leading-none">
                IHSG Scanner
              </h1>
              <p className="text-[11px] text-[#667085] mt-1 leading-none">
                Teknikal • Elliott Wave • Konglomerasi & KSEI
                {updatedLabel && (
                  <span className="hidden sm:inline font-mono-num text-[#98A2B3]">
                    {" "}
                    • {updatedLabel} WIB
                  </span>
                )}
              </p>
            </div>
          </div>

          {/* IHSG Composite Pulse Pill */}
          {marketPulse && (
            <div className="inline-flex items-center gap-2 rounded-full bg-[#F9FAFB] border border-[#EAECF0] px-3 py-1.5 text-xs">
              <span className="font-semibold text-[#344054]">IHSG</span>
              <span className="font-mono-num font-bold text-[#111827]">
                {formatIndexLevel(marketPulse.price)}
              </span>
              <span
                className={`inline-flex items-center gap-0.5 font-mono-num font-semibold ${
                  marketPulse.changePct > 0
                    ? "text-[#00AA5B]"
                    : marketPulse.changePct < 0
                    ? "text-[#E53935]"
                    : "text-[#667085]"
                }`}
              >
                {marketPulse.changePct > 0 ? (
                  <TrendingUp className="w-3 h-3" />
                ) : marketPulse.changePct < 0 ? (
                  <TrendingDown className="w-3 h-3" />
                ) : (
                  <Minus className="w-3 h-3" />
                )}
                {formatSignedPct(marketPulse.changePct)}
              </span>
              <span
                className={`hidden md:inline-flex text-[10px] font-semibold px-2 py-0.5 rounded-full ${
                  marketPulse.regime === "BULLISH"
                    ? "bg-[#ECFDF3] text-[#00AA5B]"
                    : marketPulse.regime === "BEARISH"
                    ? "bg-[#FEF2F2] text-[#E53935]"
                    : "bg-[#F2F4F7] text-[#475467]"
                }`}
              >
                {marketPulse.regime === "BULLISH"
                  ? "Bullish"
                  : marketPulse.regime === "BEARISH"
                  ? "Bearish"
                  : "Sideways"}
              </span>
            </div>
          )}
        </div>

        {/* Right Controls */}
        <div className="flex items-center gap-2 w-full sm:w-auto justify-between sm:justify-end">
          {/* Segmented Timeframe Control */}
          <div className="inline-flex items-center rounded-xl bg-[#F2F4F7] p-0.5 border border-[#EAECF0]">
            {TIMEFRAMES.map((tf) => {
              const active = timeframe === tf.value;
              return (
                <button
                  key={tf.value}
                  type="button"
                  onClick={() => onTimeframeChange(tf.value)}
                  className={`px-3 py-1.5 rounded-[10px] text-xs font-semibold transition-all ${
                    active
                      ? "bg-white text-[#00AA5B] shadow-[0_1px_2px_rgba(16,24,40,0.08)]"
                      : "text-[#667085] hover:text-[#111827]"
                  }`}
                >
                  {tf.label}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2">
            {/* Universe Selector */}
            <select
              aria-label="Pilih Daftar Saham"
              value={universe}
              onChange={(e) => onUniverseChange(e.target.value as UniverseId)}
              className="rounded-xl bg-white border border-[#D0D5DD] px-2.5 sm:px-3 py-1.5 text-xs font-medium text-[#344054] focus:outline-none focus:border-[#00AA5B] hover:border-[#98A2B3] transition-colors"
            >
              {UNIVERSES.map((u) => (
                <option key={u.value} value={u.value}>
                  {u.label}
                </option>
              ))}
            </select>

            {/* Clean Primary Emerald Refresh Button */}
            <button
              type="button"
              onClick={onRefresh}
              disabled={loading}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#00AA5B] hover:bg-[#00944F] px-3 sm:px-3.5 py-1.5 text-xs font-semibold text-white shadow-xs transition-colors disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
              <span>Scan</span>
            </button>
          </div>
        </div>
      </div>
    </header>
  );
}
