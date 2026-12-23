"use client";

import { useState } from "react";
import { Calculator } from "lucide-react";
import { StockSetup } from "@/lib/types";
import { formatIdrPrice } from "@/lib/format";

interface LotRiskCalculatorProps {
  setup: StockSetup;
}

const BUY_FEE_RATE = 0.0015; // 0.15% standar sekuritas Indonesia
const SELL_FEE_RATE = 0.0025; // 0.25% standar sekuritas Indonesia (termasuk PPh final 0.1%)

export function LotRiskCalculator({ setup }: LotRiskCalculatorProps) {
  const [modalStr, setModalStr] = useState<string>("20000000");
  const [riskPctStr, setRiskPctStr] = useState<string>("1.5");

  const modal = Math.max(0, Number(modalStr) || 0);
  const riskPct = Math.max(0.25, Math.min(10, Number(riskPctStr) || 0));
  const maxRiskIdr = modal * (riskPct / 100);

  const entryPrice = Math.max(1, setup.entry.ideal);
  const slPrice = Math.max(1, setup.stopLoss.price);
  const riskPerShare = Math.max(1, entryPrice - slPrice);
  const riskPerLot = riskPerShare * 100; // 1 lot BEI = 100 lembar

  // Maximum lots allowed by risk budget AND capped by available cash (including buy fee)
  const lotsByRisk = Math.floor(maxRiskIdr / riskPerLot);
  const costPerLotWithFee = entryPrice * 100 * (1 + BUY_FEE_RATE);
  const maxAffordableLots = Math.floor(modal / Math.max(1, costPerLotWithFee));
  const recommendedLots = Math.max(0, Math.min(lotsByRisk, maxAffordableLots));

  const grossBuyValue = recommendedLots * 100 * entryPrice;
  const buyFee = grossBuyValue * BUY_FEE_RATE;
  const totalCapitalUsed = grossBuyValue + buyFee;
  const allocationPct = modal > 0 ? (totalCapitalUsed / modal) * 100 : 0;

  const actualSlLoss =
    recommendedLots * 100 * riskPerShare +
    buyFee +
    recommendedLots * 100 * slPrice * SELL_FEE_RATE;

  const netProfitTp1 =
    recommendedLots * 100 * (setup.takeProfits.tp1.price - entryPrice) -
    buyFee -
    recommendedLots * 100 * setup.takeProfits.tp1.price * SELL_FEE_RATE;

  const netProfitTp2 =
    recommendedLots * 100 * (setup.takeProfits.tp2.price - entryPrice) -
    buyFee -
    recommendedLots * 100 * setup.takeProfits.tp2.price * SELL_FEE_RATE;

  const presets = [
    { label: "10 Jt", value: "10000000" },
    { label: "20 Jt", value: "20000000" },
    { label: "50 Jt", value: "50000000" },
    { label: "100 Jt", value: "100000000" },
  ];

  return (
    <div className="rounded-2xl border border-[#EAECF0] bg-white p-4 shadow-[0_1px_2px_rgba(16,24,40,0.04)]">
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2 text-sm font-semibold text-[#111827]">
          <div className="w-7 h-7 rounded-lg bg-[#ECFDF3] text-[#00AA5B] flex items-center justify-center">
            <Calculator className="w-4 h-4" />
          </div>
          <span>Kalkulator Lot & Risiko</span>
        </div>
        <span className="text-[11px] font-mono-num text-[#667085] bg-[#F2F4F7] px-2 py-0.5 rounded-full">
          SL -{setup.stopLoss.distancePct}%
        </span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-2.5">
        <label className="block">
          <span className="text-[11px] font-medium text-[#667085] block mb-1">
            Modal Trading (Rp)
          </span>
          <input
            type="number"
            min="100000"
            step="1000000"
            value={modalStr}
            onChange={(e) => setModalStr(e.target.value)}
            className="w-full rounded-xl bg-[#F9FAFB] border border-[#D0D5DD] px-3 py-2 text-sm font-mono-num text-[#111827] focus:bg-white focus:outline-none focus:border-[#00AA5B] focus:ring-2 focus:ring-[#00AA5B]/15 transition-all"
          />
        </label>
        <label className="block">
          <span className="text-[11px] font-medium text-[#667085] block mb-1">
            Batas Risiko / Trade (%)
          </span>
          <input
            type="number"
            min="0.25"
            max="10"
            step="0.25"
            value={riskPctStr}
            onChange={(e) => setRiskPctStr(e.target.value)}
            className="w-full rounded-xl bg-[#F9FAFB] border border-[#D0D5DD] px-3 py-2 text-sm font-mono-num text-[#111827] focus:bg-white focus:outline-none focus:border-[#00AA5B] focus:ring-2 focus:ring-[#00AA5B]/15 transition-all"
          />
        </label>
      </div>

      {/* Quick Modal Presets */}
      <div className="flex items-center gap-1.5 mb-3.5">
        <span className="text-[10px] text-[#98A2B3] mr-0.5">Cepat:</span>
        {presets.map((p) => (
          <button
            key={p.value}
            type="button"
            onClick={() => setModalStr(p.value)}
            className={`px-2 py-0.5 rounded-full text-[11px] font-medium border transition-colors ${
              Number(modalStr) === Number(p.value)
                ? "bg-[#ECFDF3] text-[#00AA5B] border-[#A6F4C5]"
                : "bg-white text-[#667085] border-[#EAECF0] hover:bg-[#F9FAFB]"
            }`}
          >
            {p.label}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-2 gap-2.5 text-xs">
        <div className="rounded-xl bg-[#ECFDF3]/70 border border-[#D1FADF] p-3">
          <div className="text-[#475467] text-[11px]">Rekomendasi Lot</div>
          <div className="font-mono-num font-bold text-[#00AA5B] text-lg mt-0.5">
            {recommendedLots.toLocaleString("id-ID")} Lot
          </div>
          <div className="text-[10px] text-[#667085] font-mono-num mt-0.5">
            {(recommendedLots * 100).toLocaleString("id-ID")} lembar •{" "}
            {allocationPct.toFixed(0)}% modal
          </div>
        </div>

        <div className="rounded-xl bg-[#F9FAFB] border border-[#EAECF0] p-3">
          <div className="text-[#475467] text-[11px]">Total Nilai Beli</div>
          <div className="font-mono-num font-bold text-[#111827] text-sm sm:text-base mt-1">
            {formatIdrPrice(totalCapitalUsed)}
          </div>
          <div className="text-[10px] text-[#667085] font-mono-num mt-0.5">
            Incl. fee beli ~{formatIdrPrice(buyFee)}
          </div>
        </div>

        <div className="rounded-xl bg-[#FEF2F2]/70 border border-[#FECACA] p-3">
          <div className="text-[#475467] text-[11px]">Risiko jika SL (Net)</div>
          <div className="font-mono-num font-semibold text-[#E53935] text-sm mt-0.5">
            -{formatIdrPrice(actualSlLoss)}
          </div>
          <div className="text-[10px] text-[#98A2B3] mt-0.5">
            Batas: {formatIdrPrice(maxRiskIdr)}
          </div>
        </div>

        <div className="rounded-xl bg-[#F9FAFB] border border-[#EAECF0] p-3">
          <div className="text-[#475467] text-[11px]">Est. Profit Bersih</div>
          <div className="font-mono-num font-semibold text-[#00AA5B] text-xs mt-1 space-y-0.5">
            <div>TP1: +{formatIdrPrice(Math.max(0, netProfitTp1))}</div>
            <div>TP2: +{formatIdrPrice(Math.max(0, netProfitTp2))}</div>
          </div>
        </div>
      </div>

      <p className="text-[10px] text-[#98A2B3] mt-3 leading-relaxed">
        Perhitungan menggunakan 1 Lot = 100 lembar & estimasi fee broker 0,15%
        beli / 0,25% jual.
      </p>
    </div>
  );
}
