import { SetupStrategy, StockSetup, VolumeSignal } from "@/lib/types";

export function formatIdrPrice(price: number): string {
  if (!Number.isFinite(price)) return "Rp 0";
  return `Rp ${Math.round(price).toLocaleString("id-ID")}`;
}

export function formatPlainNumber(price: number): string {
  if (!Number.isFinite(price)) return "0";
  return Math.round(price).toLocaleString("id-ID");
}

export function formatIndexLevel(value: number): string {
  if (!Number.isFinite(value)) return "0";
  return value.toLocaleString("id-ID", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export function formatCompactIdr(value: number): string {
  if (!Number.isFinite(value) || value <= 0) return "Rp 0";
  if (value >= 1e12) return `Rp ${(value / 1e12).toFixed(2).replace(".", ",")} T`;
  if (value >= 1e9) return `Rp ${(value / 1e9).toFixed(1).replace(".", ",")} M`;
  if (value >= 1e6) return `Rp ${(value / 1e6).toFixed(0)} Jt`;
  return `Rp ${Math.round(value).toLocaleString("id-ID")}`;
}

export function formatSignedPct(val: number, decimals = 2): string {
  if (!Number.isFinite(val)) return "0,00%";
  const sign = val > 0 ? "+" : "";
  return `${sign}${val.toFixed(decimals).replace(".", ",")}%`;
}

export function getStrategyLabel(strategy: SetupStrategy): string {
  switch (strategy) {
    case "BUY_ON_WEAKNESS":
      return "Buy on Weakness";
    case "VOLUME_BREAKOUT":
      return "Volume Breakout";
    case "TREND_PULLBACK":
      return "Trend Pullback";
    case "EARLY_REVERSAL":
      return "Early Reversal";
    case "NONE":
      return "Wait / Pantau";
  }
}

export function getStrategyShortTag(strategy: SetupStrategy): string {
  switch (strategy) {
    case "BUY_ON_WEAKNESS":
      return "BOW";
    case "VOLUME_BREAKOUT":
      return "Vol Breakout";
    case "TREND_PULLBACK":
      return "Pullback";
    case "EARLY_REVERSAL":
      return "Reversal";
    case "NONE":
      return "-";
  }
}

export function getVolumeSignalLabel(sig: VolumeSignal): string {
  switch (sig) {
    case "VOLUME_BREAKOUT":
      return "Lonjakan Breakout";
    case "AKUMULASI":
      return "Akumulasi";
    case "DRY_UP_PULLBACK":
      return "Dry-Up Pullback";
    case "DISTRIBUSI":
      return "Distribusi";
    case "NETRAL":
      return "Volume Netral";
  }
}

export function formatTradePlanText(setup: StockSetup): string {
  const lines = [
    `[IHSG SCANNER] ${setup.ticker} — ${setup.name}`,
    `Status: ${setup.action} | Strategi: ${getStrategyLabel(setup.strategy)} | Skor: ${setup.score.total}/100`,
    `Harga: ${formatIdrPrice(setup.currentPrice)} (${formatSignedPct(setup.changePct)}) | TF: ${setup.timeframe.toUpperCase()}`,
    `Elliott Wave: ${setup.wave.statusLabel} (${setup.wave.confidence})`,
    `Volume: ${getVolumeSignalLabel(setup.volume.volumeSignal)} (RVOL ${setup.volume.rvol}x, Avg ${formatCompactIdr(setup.volume.avgValueIdr)})`,
  ];

  if (setup.action === "BUY" || setup.action === "WATCHLIST") {
    lines.push(
      `Entry Ideal: ${formatIdrPrice(setup.entry.ideal)} (Zona ${formatIdrPrice(setup.entry.zoneLow)} – ${formatIdrPrice(setup.entry.zoneHigh)})`,
      `Stop Loss: ${formatIdrPrice(setup.stopLoss.price)} (-${setup.stopLoss.distancePct}%)`,
      `TP1: ${formatIdrPrice(setup.takeProfits.tp1.price)} (+${setup.takeProfits.tp1.pct}% / ${setup.takeProfits.tp1.rr}R)`,
      `TP2: ${formatIdrPrice(setup.takeProfits.tp2.price)} (+${setup.takeProfits.tp2.pct}% / ${setup.takeProfits.tp2.rr}R)`,
      `TP3: ${formatIdrPrice(setup.takeProfits.tp3.price)} (+${setup.takeProfits.tp3.pct}% / ${setup.takeProfits.tp3.rr}R)`,
      `Invalidasi: ${setup.invalidation.rule}`
    );
  } else {
    lines.push(`Catatan: ${setup.reasons[0] || setup.invalidation.rule}`);
  }

  return lines.join("\n");
}
