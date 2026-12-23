"use client";

import { useState } from "react";
import {
  AlertCircle,
  ArrowDownRight,
  ArrowUpRight,
  Building2,
  // Database,
  Globe,
  KeyRound,
  Landmark,
  RefreshCw,
  TrendingUp,
  Users,
} from "lucide-react";
import { ForeignOwnershipPoint, IdxIntelResponse } from "@/lib/types";
import { formatSignedPct } from "@/lib/format";

interface IdxIntelPanelProps {
  ticker: string;
  intel: IdxIntelResponse | null;
  loading: boolean;
  onRefresh: () => void;
  onLoadFinancials: () => void;
  onSelectTicker?: (ticker: string) => void;
}

type IntelTab = "OWNERSHIP" | "SHAREHOLDERS" | "CONGLOMERATE";

function formatShortMonth(dateStr: string): string {
  const parts = dateStr.split("-");
  if (parts.length < 2) return dateStr;
  const months = [
    "Jan",
    "Feb",
    "Mar",
    "Apr",
    "Mei",
    "Jun",
    "Jul",
    "Agu",
    "Sep",
    "Okt",
    "Nov",
    "Des",
  ];
  const m = Number(parts[1]);
  const y = parts[0].slice(-2);
  if (m >= 1 && m <= 12) return `${months[m - 1]} '${y}`;
  return dateStr;
}

function formatPp(val: number | null): string {
  if (val === null || !Number.isFinite(val)) return "-";
  const sign = val > 0 ? "+" : "";
  return `${sign}${val.toFixed(2).replace(".", ",")} pp`;
}

function formatPctId(val: number | null, decimals = 2): string {
  if (val === null || !Number.isFinite(val)) return "-";
  return `${val.toFixed(decimals).replace(".", ",")}%`;
}

function formatCompactShares(shares: number | null): string {
  if (shares === null || !Number.isFinite(shares) || shares <= 0) return "-";
  if (shares >= 1e9) return `${(shares / 1e9).toFixed(2).replace(".", ",")} M lbr`;
  if (shares >= 1e6) return `${(shares / 1e6).toFixed(1).replace(".", ",")} Jt lbr`;
  return `${shares.toLocaleString("id-ID")} lbr`;
}

function ForeignTrendSparkline({ series }: { series: ForeignOwnershipPoint[] }) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  if (series.length < 2) {
    return null;
  }

  const width = 520;
  const height = 130;
  const padX = 16;
  const padY = 18;
  const vals = series.map((s) => s.foreignPct);
  const minVal = Math.min(...vals);
  const maxVal = Math.max(...vals);
  const range = Math.max(0.5, maxVal - minVal);
  const yMin = Math.max(0, minVal - range * 0.15);
  const yMax = Math.min(100, maxVal + range * 0.15);
  const ySpan = Math.max(0.5, yMax - yMin);

  const coords = series.map((pt, idx) => {
    const x = padX + (idx / (series.length - 1)) * (width - padX * 2);
    const y = height - padY - ((pt.foreignPct - yMin) / ySpan) * (height - padY * 2);
    return { x, y, pt };
  });

  const linePath = coords
    .map((c, i) => `${i === 0 ? "M" : "L"} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`)
    .join(" ");

  const areaPath = `${linePath} L ${coords[coords.length - 1].x.toFixed(1)} ${(
    height - padY
  ).toFixed(1)} L ${coords[0].x.toFixed(1)} ${(height - padY).toFixed(1)} Z`;

  const isUp = series[series.length - 1].foreignPct >= series[0].foreignPct;
  const strokeColor = isUp ? "#00AA5B" : "#E53935";
  const fillId = isUp ? "foreignAreaGreen" : "foreignAreaRed";

  const activeIndex = hoverIdx !== null ? hoverIdx : series.length - 1;
  const activePoint = coords[activeIndex];

  return (
    <div className="rounded-xl bg-[#F9FAFB] border border-[#EAECF0] p-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] mb-1.5">
        <span className="font-semibold text-[#344054]">
          Tren Porsi Asing ({series.length} Bulan Terakhir)
        </span>
        {activePoint && (
          <span className="font-mono-num text-[#475467]">
            {formatShortMonth(activePoint.pt.date)}:{" "}
            <strong className="text-[#111827]">
              {formatPctId(activePoint.pt.foreignPct)}
            </strong>{" "}
            <span className="text-[#98A2B3]">
              (Lokal {formatPctId(activePoint.pt.localPct)})
            </span>
          </span>
        )}
      </div>

      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-[125px] overflow-visible select-none"
        role="img"
        aria-label="Grafik tren porsi kepemilikan asing 13 bulan"
      >
        <defs>
          <linearGradient id={fillId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={strokeColor} stopOpacity="0.22" />
            <stop offset="100%" stopColor={strokeColor} stopOpacity="0.01" />
          </linearGradient>
        </defs>

        {/* Subtle horizontal reference lines */}
        <line
          x1={padX}
          y1={padY}
          x2={width - padX}
          y2={padY}
          stroke="#EAECF0"
          strokeDasharray="3 3"
        />
        <line
          x1={padX}
          y1={height - padY}
          x2={width - padX}
          y2={height - padY}
          stroke="#EAECF0"
        />

        <path d={areaPath} fill={`url(#${fillId})`} />
        <path
          d={linePath}
          fill="none"
          stroke={strokeColor}
          strokeWidth="2.25"
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {coords.map((c, idx) => {
          const isSelected = idx === activeIndex;
          return (
            <g
              key={c.pt.date}
              onMouseEnter={() => setHoverIdx(idx)}
              onMouseLeave={() => setHoverIdx(null)}
              onClick={() => setHoverIdx(idx)}
              className="cursor-pointer"
            >
              <circle cx={c.x} cy={c.y} r="10" fill="transparent" />
              <circle
                cx={c.x}
                cy={c.y}
                r={isSelected ? "4.5" : "2.8"}
                fill={isSelected ? strokeColor : "#FFFFFF"}
                stroke={strokeColor}
                strokeWidth="2"
              />
            </g>
          );
        })}
      </svg>

      <div className="flex items-center justify-between text-[10px] font-mono-num text-[#98A2B3] mt-1">
        <span>
          {formatShortMonth(series[0].date)} ({formatPctId(series[0].foreignPct)})
        </span>
        <span>
          Min {formatPctId(minVal)} • Max {formatPctId(maxVal)}
        </span>
        <span>
          {formatShortMonth(series[series.length - 1].date)} (
          {formatPctId(series[series.length - 1].foreignPct)})
        </span>
      </div>
    </div>
  );
}

export function IdxIntelPanel({
  ticker,
  intel,
  loading,
  onRefresh,
  onLoadFinancials,
  onSelectTicker,
}: IdxIntelPanelProps) {
  const [activeTab, setActiveTab] = useState<IntelTab>("OWNERSHIP");

  const ownership = intel?.ownership ?? null;
  const shareholders = intel?.shareholders ?? null;
  const conglomerate = intel?.conglomerate ?? null;
  const financials = intel?.financials ?? null;

  // const sourceLabel = !intel
  //   ? "Memuat..."
  //   : !intel.configured
  //   ? "Peta Lokal"
  //   : intel.source === "cached"
  //   ? "Panggil.net • Cache Rp0"
  //   : "Panggil.net • Live Rp0";

  return (
    <div className="rounded-2xl border border-[#EAECF0] bg-white p-4 shadow-[0_1px_2px_rgba(16,24,40,0.04)] space-y-3.5">
      {/* Panel Header */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-7 h-7 rounded-lg bg-[#EEF2FF] text-[#4338CA] flex items-center justify-center shrink-0">
            <Landmark className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-sm font-semibold text-[#111827]">
                Smart Money, KSEI & Konglomerasi
              </h3>
              {/* <span
                className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold border ${
                  intel?.configured
                    ? "bg-[#ECFDF3] text-[#008A49] border-[#A6F4C5]"
                    : "bg-[#F2F4F7] text-[#475467] border-[#EAECF0]"
                }`}
              >
                <Database className="w-2.5 h-2.5" />
                {sourceLabel}
              </span> */}
            </div>
            <p className="text-[11px] text-[#667085]">
              Data kepemilikan bulanan KSEI, pemegang &gt;1%, peta grup & fundamental{" "}
              <strong className="text-[#344054]">{ticker}</strong>
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onRefresh}
          disabled={loading}
          title="Muat ulang data KSEI & Konglomerasi"
          className="inline-flex items-center gap-1 rounded-lg bg-[#F9FAFB] hover:bg-[#F2F4F7] border border-[#EAECF0] px-2.5 py-1.5 text-[11px] font-medium text-[#344054] transition-colors disabled:opacity-50"
        >
          <RefreshCw className={`w-3 h-3 ${loading ? "animate-spin" : ""}`} />
          <span>Sync</span>
        </button>
      </div>

      {/* Tab Switcher */}
      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar border-b border-[#F2F4F7] pb-2">
        {(
          [
            { id: "OWNERSHIP", label: "Porsi Asing (13B)", icon: Globe },
            {
              id: "SHAREHOLDERS",
              label: `Pemegang >1%${
                shareholders ? ` (${shareholders.holders.length})` : ""
              }`,
              icon: Users,
            },
            {
              id: "CONGLOMERATE",
              label: "Grup & Fundamental",
              icon: Building2,
            },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-1.5 shrink-0 px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors ${
                active
                  ? "bg-[#111827] text-white"
                  : "bg-[#F9FAFB] text-[#475467] hover:bg-[#F2F4F7] border border-[#EAECF0]"
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Setup Banner when PANGGIL_KEY is not configured yet */}
      {intel && !intel.configured && (
        <div className="rounded-xl border border-[#C7D2FE] bg-[#EEF2FF]/70 p-3 flex items-start gap-2.5">
          <KeyRound className="w-4 h-4 text-[#4338CA] shrink-0 mt-0.5" />
          <div className="text-xs text-[#312E81] space-y-1">
            <div className="font-semibold">
              Aktifkan Data KSEI & Fundamental Live Gratis (Rp0) via Panggil.net
            </div>
            <p className="text-[11px] text-[#4338CA] leading-relaxed">
              Tambahkan{" "}
              <code className="px-1.5 py-0.5 rounded bg-white border border-[#C7D2FE] font-mono text-[10px]">
                PANGGIL_KEY=pg_live_...
              </code>{" "}
              di file{" "}
              <code className="px-1 py-0.5 rounded bg-white border border-[#C7D2FE] font-mono text-[10px]">
                .env.local
              </code>{" "}
              lalu restart server. Semua 6 endpoint IDX dipanggil dengan{" "}
              <code className="font-mono text-[10px]">X-Max-Charge-Idr: 0</code>{" "}
              dan di-cache 24 jam–7 hari.
            </p>
          </div>
        </div>
      )}

      {/* Warnings (e.g. rate limit / invalid key) */}
      {intel && intel.configured && intel.warnings.length > 0 && (
        <div className="rounded-xl border border-[#FDE68A] bg-[#FFFBEB] p-2.5 space-y-1">
          {intel.warnings.map((w, i) => (
            <div
              key={i}
              className="flex items-start gap-2 text-[11px] text-[#92400E]"
            >
              <AlertCircle className="w-3.5 h-3.5 text-[#D97706] shrink-0 mt-0.5" />
              <span>{w}</span>
            </div>
          ))}
        </div>
      )}

      {/* Loading Skeleton */}
      {loading && !intel ? (
        <div className="space-y-2.5">
          <div className="grid grid-cols-3 gap-2">
            <div className="h-14 rounded-xl bg-[#F2F4F7] animate-pulse" />
            <div className="h-14 rounded-xl bg-[#F2F4F7] animate-pulse" />
            <div className="h-14 rounded-xl bg-[#F2F4F7] animate-pulse" />
          </div>
          <div className="h-28 rounded-xl bg-[#F2F4F7] animate-pulse" />
        </div>
      ) : null}

      {/* TAB 1: FOREIGN OWNERSHIP (13 MONTHS) */}
      {activeTab === "OWNERSHIP" && (
        <div className="space-y-3">
          {ownership ? (
            <>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                <div className="rounded-xl bg-[#F9FAFB] border border-[#EAECF0] p-2.5">
                  <div className="text-[10px] text-[#667085]">Porsi Asing</div>
                  <div className="text-base font-extrabold font-mono-num text-[#111827] mt-0.5">
                    {formatPctId(ownership.latestForeignPct)}
                  </div>
                  <div className="text-[10px] text-[#98A2B3] font-mono-num">
                    Lokal {formatPctId(ownership.latestLocalPct)}
                  </div>
                </div>

                <div className="rounded-xl bg-[#F9FAFB] border border-[#EAECF0] p-2.5">
                  <div className="text-[10px] text-[#667085]">Perubahan 1B</div>
                  <div
                    className={`text-sm font-bold font-mono-num mt-1 inline-flex items-center gap-0.5 ${
                      (ownership.delta1mPp ?? 0) > 0
                        ? "text-[#00AA5B]"
                        : (ownership.delta1mPp ?? 0) < 0
                        ? "text-[#E53935]"
                        : "text-[#475467]"
                    }`}
                  >
                    {(ownership.delta1mPp ?? 0) > 0 ? (
                      <ArrowUpRight className="w-3.5 h-3.5" />
                    ) : (ownership.delta1mPp ?? 0) < 0 ? (
                      <ArrowDownRight className="w-3.5 h-3.5" />
                    ) : null}
                    {formatPp(ownership.delta1mPp)}
                  </div>
                </div>

                <div className="rounded-xl bg-[#F9FAFB] border border-[#EAECF0] p-2.5">
                  <div className="text-[10px] text-[#667085]">Perubahan 3B</div>
                  <div
                    className={`text-sm font-bold font-mono-num mt-1 ${
                      (ownership.delta3mPp ?? 0) > 0
                        ? "text-[#00AA5B]"
                        : (ownership.delta3mPp ?? 0) < 0
                        ? "text-[#E53935]"
                        : "text-[#475467]"
                    }`}
                  >
                    {formatPp(ownership.delta3mPp)}
                  </div>
                </div>

                <div className="rounded-xl bg-[#F9FAFB] border border-[#EAECF0] p-2.5">
                  <div className="text-[10px] text-[#667085]">Status Arus Asing</div>
                  <div className="mt-1">
                    <span
                      className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-bold border ${
                        ownership.trend === "ACCUMULATING"
                          ? "bg-[#ECFDF3] text-[#008A49] border-[#A6F4C5]"
                          : ownership.trend === "DISTRIBUTING"
                          ? "bg-[#FEF2F2] text-[#E53935] border-[#FECACA]"
                          : "bg-white text-[#475467] border-[#EAECF0]"
                      }`}
                    >
                      {ownership.trend === "ACCUMULATING"
                        ? "Akumulasi Asing"
                        : ownership.trend === "DISTRIBUTING"
                        ? "Distribusi Asing"
                        : ownership.trend === "STABLE"
                        ? "Stabil"
                        : "Belum Terklasifikasi"}
                    </span>
                  </div>
                  {ownership.asOf && (
                    <div className="text-[10px] text-[#98A2B3] font-mono-num mt-0.5">
                      Per {ownership.asOf}
                    </div>
                  )}
                </div>
              </div>

              <ForeignTrendSparkline series={ownership.series} />
            </>
          ) : (
            <div className="rounded-xl bg-[#F9FAFB] border border-[#EAECF0] p-4 text-center text-xs text-[#667085]">
              {intel?.configured
                ? `Data porsi kepemilikan asing KSEI belum tersedia untuk ${ticker}.`
                : `Menunggu PANGGIL_KEY untuk menampilkan grafik porsi asing 13 bulan ${ticker}.`}
            </div>
          )}

          {/* Always show quick conglomerate ribbon on main tab if ticker belongs to a group */}
          {conglomerate?.groupName && (
            <div className="rounded-xl bg-[#F9FAFB] border border-[#EAECF0] p-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs">
                <Building2 className="w-3.5 h-3.5 text-[#4338CA]" />
                <span className="font-semibold text-[#111827]">
                  {conglomerate.groupName}
                </span>
                {conglomerate.controller && (
                  <span className="text-[11px] text-[#667085]">
                    • {conglomerate.controller}
                  </span>
                )}
              </div>
              {conglomerate.relatedTickers.length > 0 && (
                <div className="flex flex-wrap items-center gap-1">
                  <span className="text-[10px] text-[#98A2B3] mr-1">
                    Satu grup:
                  </span>
                  {conglomerate.relatedTickers.slice(0, 6).map((rel) => (
                    <button
                      key={rel}
                      type="button"
                      onClick={() => onSelectTicker?.(rel)}
                      className="px-2 py-0.5 rounded-md bg-white hover:bg-[#ECFDF3] hover:text-[#008A49] hover:border-[#A6F4C5] border border-[#EAECF0] text-[10px] font-mono-num font-bold text-[#344054] transition-colors"
                    >
                      {rel}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: MAJOR SHAREHOLDERS (>1% KSEI) */}
      {activeTab === "SHAREHOLDERS" && (
        <div className="space-y-2.5">
          {shareholders && shareholders.holders.length > 0 ? (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#667085]">
                <span>
                  Pemegang saham terdaftar &gt;1% (KSEI
                  {shareholders.asOf ? ` per ${shareholders.asOf}` : ""})
                </span>
                {shareholders.totalMajorPct !== null && (
                  <span className="font-mono-num font-semibold text-[#344054]">
                    Total &gt;1%: {formatPctId(shareholders.totalMajorPct)}
                  </span>
                )}
              </div>

              <div className="divide-y divide-[#F2F4F7] rounded-xl border border-[#EAECF0] overflow-hidden">
                {shareholders.holders.slice(0, 12).map((h, idx) => (
                  <div
                    key={`${h.name}-${idx}`}
                    className="px-3 py-2.5 bg-white hover:bg-[#F9FAFB] transition-colors space-y-1.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-[#111827] truncate">
                          {h.name}
                        </div>
                        <div className="flex items-center gap-2 text-[10px] text-[#98A2B3] font-mono-num">
                          {h.shares !== null && (
                            <span>{formatCompactShares(h.shares)}</span>
                          )}
                          {h.category && <span>• {h.category}</span>}
                        </div>
                      </div>

                      <div className="text-right shrink-0">
                        <div className="text-xs font-mono-num font-bold text-[#111827]">
                          {formatPctId(h.ownershipPct)}
                        </div>
                        {h.changePp !== null && h.changePp !== 0 && (
                          <div
                            className={`text-[10px] font-mono-num font-semibold ${
                              h.changePp > 0 ? "text-[#00AA5B]" : "text-[#E53935]"
                            }`}
                          >
                            {formatPp(h.changePp)}
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="h-1.5 rounded-full bg-[#F2F4F7] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[#4F46E5]"
                        style={{
                          width: `${Math.min(100, Math.max(2, h.ownershipPct))}%`,
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </>
          ) : (
            <div className="rounded-xl bg-[#F9FAFB] border border-[#EAECF0] p-4 text-center text-xs text-[#667085]">
              {intel?.configured
                ? `Data pemegang saham >1% KSEI belum tersedia untuk ${ticker}.`
                : `Menunggu PANGGIL_KEY untuk menampilkan daftar pemegang saham >1% KSEI.`}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: CONGLOMERATE & FINANCIALS */}
      {activeTab === "CONGLOMERATE" && (
        <div className="space-y-3">
          {/* Conglomerate Group Card */}
          <div className="rounded-xl bg-[#F9FAFB] border border-[#EAECF0] p-3.5 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Building2 className="w-4 h-4 text-[#4338CA]" />
                <span className="text-xs font-bold text-[#111827]">
                  {conglomerate?.groupName || "Tidak Terpetakan ke Grup Konglomerasi Utama"}
                </span>
              </div>
              {conglomerate && (
                <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-white border border-[#EAECF0] text-[#667085]">
                  Sumber:{" "}
                  {conglomerate.source === "hybrid"
                    ? "Panggil.net + Lokal"
                    : conglomerate.source === "panggil"
                    ? "Panggil.net"
                    : "Peta Lokal"}
                </span>
              )}
            </div>

            {conglomerate?.controller && (
              <div className="text-[11px] text-[#475467]">
                Pengendali / Afiliasi Utama:{" "}
                <strong className="text-[#111827]">{conglomerate.controller}</strong>
              </div>
            )}

            {conglomerate && conglomerate.relatedTickers.length > 0 ? (
              <div className="space-y-1.5">
                <div className="text-[11px] text-[#667085]">
                  Emiten terkait dalam grup (klik untuk analisa langsung):
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {conglomerate.relatedTickers.map((rel) => (
                    <button
                      key={rel}
                      type="button"
                      onClick={() => onSelectTicker?.(rel)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white hover:bg-[#ECFDF3] hover:text-[#008A49] hover:border-[#A6F4C5] border border-[#EAECF0] text-xs font-mono-num font-bold text-[#111827] transition-colors"
                    >
                      {rel}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <p className="text-[11px] text-[#667085]">
                Emiten ini belum tercatat memiliki saham saudara dalam pemetaan grup konglomerasi saat ini.
              </p>
            )}
          </div>

          {/* Financials Snapshot (on-demand to conserve free quota) */}
          <div className="rounded-xl bg-[#F9FAFB] border border-[#EAECF0] p-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <TrendingUp className="w-3.5 h-3.5 text-[#00AA5B]" />
                <span className="text-xs font-bold text-[#111827]">
                  Ringkasan Fundamental YoY & Margin
                </span>
                {financials?.period && (
                  <span className="text-[10px] font-mono-num px-1.5 py-0.5 rounded bg-white border border-[#EAECF0] text-[#667085]">
                    {financials.period}
                  </span>
                )}
              </div>

              {intel?.configured && !financials && (
                <button
                  type="button"
                  onClick={onLoadFinancials}
                  disabled={loading}
                  className="inline-flex items-center gap-1 rounded-lg bg-[#00AA5B] hover:bg-[#00944F] px-2.5 py-1 text-[11px] font-semibold text-white transition-colors disabled:opacity-50"
                >
                  Muat Fundamental (Rp0)
                </button>
              )}
            </div>

            {financials ? (
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                <div className="rounded-lg bg-white border border-[#EAECF0] p-2">
                  <div className="text-[10px] text-[#667085]">Pendapatan YoY</div>
                  <div
                    className={`text-xs font-bold font-mono-num mt-0.5 ${
                      (financials.revenueGrowthYoYPct ?? 0) >= 0
                        ? "text-[#00AA5B]"
                        : "text-[#E53935]"
                    }`}
                  >
                    {financials.revenueGrowthYoYPct !== null
                      ? formatSignedPct(financials.revenueGrowthYoYPct, 1)
                      : "-"}
                  </div>
                </div>
                <div className="rounded-lg bg-white border border-[#EAECF0] p-2">
                  <div className="text-[10px] text-[#667085]">Laba Bersih YoY</div>
                  <div
                    className={`text-xs font-bold font-mono-num mt-0.5 ${
                      (financials.netIncomeGrowthYoYPct ?? 0) >= 0
                        ? "text-[#00AA5B]"
                        : "text-[#E53935]"
                    }`}
                  >
                    {financials.netIncomeGrowthYoYPct !== null
                      ? formatSignedPct(financials.netIncomeGrowthYoYPct, 1)
                      : "-"}
                  </div>
                </div>
                <div className="rounded-lg bg-white border border-[#EAECF0] p-2">
                  <div className="text-[10px] text-[#667085]">Gross Margin</div>
                  <div className="text-xs font-bold font-mono-num text-[#111827] mt-0.5">
                    {formatPctId(financials.grossMarginPct, 1)}
                  </div>
                </div>
                <div className="rounded-lg bg-white border border-[#EAECF0] p-2">
                  <div className="text-[10px] text-[#667085]">Oper. Margin</div>
                  <div className="text-xs font-bold font-mono-num text-[#111827] mt-0.5">
                    {formatPctId(financials.operatingMarginPct, 1)}
                  </div>
                </div>
                <div className="rounded-lg bg-white border border-[#EAECF0] p-2">
                  <div className="text-[10px] text-[#667085]">Net Margin</div>
                  <div className="text-xs font-bold font-mono-num text-[#111827] mt-0.5">
                    {formatPctId(financials.netMarginPct, 1)}
                  </div>
                </div>
              </div>
            ) : (
              <p className="text-[11px] text-[#667085]">
                {intel?.configured
                  ? "Klik tombol di atas untuk memuat pertumbuhan YoY & margin laba dari Panggil.net (di-cache 72 jam untuk menghemat kuota gratis)."
                  : "Tersedia otomatis setelah PANGGIL_KEY ditambahkan di .env.local."}
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
