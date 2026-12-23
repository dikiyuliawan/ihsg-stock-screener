import {
  ConglomerateBreadth,
  ConglomerateGroupDef,
  GroupRotationStatus,
  StockSetup,
} from "@/lib/types";

/**
 * Curated IDX Conglomerate & Major Business Group mapping.
 * Used for instant 0-API-cost Radar Konglomerasi breadth & rotation,
 * and seamlessly augmented by live Panggil.net `idx.conglomerates` when configured.
 */
export const IDX_CONGLOMERATES: ConglomerateGroupDef[] = [
  {
    id: "barito",
    name: "Grup Barito",
    controller: "Prajogo Pangestu",
    accentBg: "bg-[#ECFDF3]",
    accentText: "text-[#008A49]",
    description: "Energi terbarukan, petrokimia, batu bara & jasa tambang",
    tickers: ["BREN", "CUAN", "PTRO", "BRPT", "TPIA"],
  },
  {
    id: "salim",
    name: "Grup Salim",
    controller: "Anthoni Salim",
    accentBg: "bg-[#EFF6FF]",
    accentText: "text-[#1D4ED8]",
    description: "Konsumer, tambang tembaga/batu bara, ritel & infrastruktur",
    tickers: ["INDF", "ICBP", "AMMN", "BUMI", "DEWA", "DNET", "IMAS", "LSIP"],
  },
  {
    id: "adaro",
    name: "Grup Adaro / Alamtri",
    controller: "Boy Thohir",
    accentBg: "bg-[#FEF3C7]",
    accentText: "text-[#B45309]",
    description: "Batu bara termal/metalurgi, energi hijau & mineral",
    tickers: ["ADRO", "AADI", "ADMR", "ESSA", "MDKA", "MBMA"],
  },
  {
    id: "aguan",
    name: "Grup Agung Sedayu",
    controller: "Sugianto Kusuma (Aguan)",
    accentBg: "bg-[#FFEDD5]",
    accentText: "text-[#C2410C]",
    description: "Properti kawasan PIK2 & distribusi ritel",
    tickers: ["PANI", "CBDK", "ERAA"],
  },
  {
    id: "djarum",
    name: "Grup Djarum",
    controller: "Keluarga Hartono",
    accentBg: "bg-[#EEF2FF]",
    accentText: "text-[#4338CA]",
    description: "Perbankan swasta terbesar, menara telekomunikasi & e-commerce",
    tickers: ["BBCA", "TOWR", "BELI", "SUPR"],
  },
  {
    id: "astra",
    name: "Grup Astra",
    controller: "Jardine Matheson",
    accentBg: "bg-[#F3E8FF]",
    accentText: "text-[#7E22CE]",
    description: "Otomotif, alat berat & kontraktor tambang, agribisnis",
    tickers: ["ASII", "UNTR", "AALI", "AUTO", "ASGR"],
  },
  {
    id: "sinarmas",
    name: "Grup Sinar Mas",
    controller: "Keluarga Widjaja",
    accentBg: "bg-[#FCE7F3]",
    accentText: "text-[#BE185D]",
    description: "Pulp & paper, properti BSD, energi & jasa keuangan",
    tickers: ["INKP", "TKIM", "BSDE", "DSSA", "DMAS", "SMMA"],
  },
  {
    id: "bakrie",
    name: "Grup Bakrie",
    controller: "Keluarga Bakrie",
    accentBg: "bg-[#FEF2F2]",
    accentText: "text-[#B91C1C]",
    description: "Tambang batu bara, emas, migas & kendaraan listrik",
    tickers: ["BUMI", "DEWA", "BRMS", "ENRG", "VKTR", "BNBR"],
  },
  {
    id: "hapsoro",
    name: "Grup Hapsoro",
    controller: "Happy Hapsoro",
    accentBg: "bg-[#ECFEFF]",
    accentText: "text-[#0E7490]",
    description: "Infrastruktur gas & energi, perhotelan & properti",
    tickers: ["RAJA", "RATU", "BUVA", "MINA", "SINI"],
  },
  {
    id: "emtek",
    name: "Grup Emtek",
    controller: "Keluarga Sariaatmadja",
    accentBg: "bg-[#F5F3FF]",
    accentText: "text-[#6D28D9]",
    description: "Teknologi, media, ekosistem digital & rumah sakit",
    tickers: ["EMTK", "SCMA", "BUKA", "SAME"],
  },
  {
    id: "harita",
    name: "Grup Harita",
    controller: "Keluarga Lim",
    accentBg: "bg-[#FEF9C3]",
    accentText: "text-[#A16207]",
    description: "Hilirisasi nikel, bauksit & mineral industri",
    tickers: ["NCKL", "CITA", "TIRT"],
  },
  {
    id: "bumn",
    name: "Grup BUMN / Danantara",
    controller: "Pemerintah RI",
    accentBg: "bg-[#F0FDF4]",
    accentText: "text-[#15803D]",
    description: "Perbankan Himbara, telekomunikasi, tambang & energi negara",
    tickers: [
      "BBRI",
      "BMRI",
      "BBNI",
      "BBTN",
      "BRIS",
      "TLKM",
      "ANTM",
      "PTBA",
      "PGAS",
      "SMGR",
      "PGEO",
      "ELSA",
    ],
  },
];

export const CONGLOMERATE_BY_ID = new Map<string, ConglomerateGroupDef>(
  IDX_CONGLOMERATES.map((g) => [g.id, g])
);

/**
 * Lookup all curated conglomerate groups that contain a given IDX ticker.
 */
export function getLocalConglomeratesForTicker(
  ticker: string
): ConglomerateGroupDef[] {
  const upper = ticker.trim().toUpperCase().replace(/\.JK$/i, "");
  return IDX_CONGLOMERATES.filter((g) => g.tickers.includes(upper));
}

/**
 * Primary curated group for a ticker (first match in priority order).
 */
export function getPrimaryConglomerateForTicker(
  ticker: string
): ConglomerateGroupDef | null {
  return getLocalConglomeratesForTicker(ticker)[0] ?? null;
}

/**
 * Compute live rotation breadth across curated conglomerate groups
 * using the already-fetched technical scan setups (zero extra API hits).
 */
export function computeConglomerateBreadth(
  setups: StockSetup[],
  groups: ConglomerateGroupDef[] = IDX_CONGLOMERATES
): ConglomerateBreadth[] {
  const setupMap = new Map<string, StockSetup>(
    setups.map((s) => [s.ticker, s])
  );

  const items: ConglomerateBreadth[] = groups.map((group) => {
    const scannedSetups: StockSetup[] = [];
    const unscannedTickers: string[] = [];

    for (const ticker of group.tickers) {
      const found = setupMap.get(ticker);
      if (found) {
        scannedSetups.push(found);
      } else {
        unscannedTickers.push(ticker);
      }
    }

    const buyCount = scannedSetups.filter((s) => s.action === "BUY").length;
    const watchCount = scannedSetups.filter(
      (s) => s.action === "WATCHLIST"
    ).length;
    const akumulasiCount = scannedSetups.filter(
      (s) =>
        s.volume.volumeSignal === "AKUMULASI" ||
        s.volume.volumeSignal === "VOLUME_BREAKOUT"
    ).length;
    const breakoutCount = scannedSetups.filter(
      (s) => s.strategy === "VOLUME_BREAKOUT"
    ).length;
    const greenCount = scannedSetups.filter((s) => s.changePct > 0).length;

    const avgChangePct =
      scannedSetups.length > 0
        ? Number(
            (
              scannedSetups.reduce((acc, s) => acc + s.changePct, 0) /
              scannedSetups.length
            ).toFixed(2)
          )
        : 0;

    const avgScore =
      scannedSetups.length > 0
        ? Math.round(
            scannedSetups.reduce((acc, s) => acc + s.score.total, 0) /
              scannedSetups.length
          )
        : 0;

    // Leader: highest score / changePct combination
    const sortedByStrength = [...scannedSetups].sort((a, b) => {
      const aStrength = a.score.total * 0.6 + a.changePct * 4;
      const bStrength = b.score.total * 0.6 + b.changePct * 4;
      return bStrength - aStrength;
    });
    const leader = sortedByStrength[0] ?? null;

    // Laggard / Sympathy Play candidate: not the leader, prefers BOW / Wave 2 / WATCHLIST or lower daily gain with decent score
    const laggardPool = scannedSetups.filter(
      (s) => s.ticker !== leader?.ticker && s.action !== "AVOID"
    );
    laggardPool.sort((a, b) => {
      const aSympathy =
        (a.strategy === "BUY_ON_WEAKNESS" ? 25 : 0) +
        (a.wave.phase === "WAVE_2" ? 20 : 0) +
        (a.action === "BUY" ? 15 : a.action === "WATCHLIST" ? 10 : 0) +
        a.score.total * 0.4 -
        Math.max(0, a.changePct) * 2;
      const bSympathy =
        (b.strategy === "BUY_ON_WEAKNESS" ? 25 : 0) +
        (b.wave.phase === "WAVE_2" ? 20 : 0) +
        (b.action === "BUY" ? 15 : b.action === "WATCHLIST" ? 10 : 0) +
        b.score.total * 0.4 -
        Math.max(0, b.changePct) * 2;
      return bSympathy - aSympathy;
    });
    const laggardCandidate = laggardPool[0] ?? null;

    const n = scannedSetups.length;
    let rotationStatus: GroupRotationStatus = "MIXED";
    if (n > 0) {
      const buyRatio = buyCount / n;
      const akmRatio = akumulasiCount / n;
      if (
        (buyCount >= 2 && avgChangePct >= 0.8) ||
        (buyRatio >= 0.5 && avgChangePct >= 1.2) ||
        (breakoutCount >= 1 && greenCount / n >= 0.65)
      ) {
        rotationStatus = "HOT_RALLY";
      } else if (
        buyCount + watchCount >= Math.ceil(n * 0.5) ||
        akmRatio >= 0.5 ||
        avgScore >= 60
      ) {
        rotationStatus = "AKUMULASI_GRUP";
      } else if (avgChangePct <= -1.0 && buyCount === 0) {
        rotationStatus = "TERTEKAN";
      }
    }

    return {
      group,
      scannedSetups,
      unscannedTickers,
      buyCount,
      watchCount,
      akumulasiCount,
      breakoutCount,
      greenCount,
      avgChangePct,
      avgScore,
      leader,
      laggardCandidate,
      rotationStatus,
    };
  });

  const statusRank: Record<GroupRotationStatus, number> = {
    HOT_RALLY: 3,
    AKUMULASI_GRUP: 2,
    MIXED: 1,
    TERTEKAN: 0,
  };

  items.sort((a, b) => {
    const rDiff = statusRank[b.rotationStatus] - statusRank[a.rotationStatus];
    if (rDiff !== 0) return rDiff;
    if (b.buyCount !== a.buyCount) return b.buyCount - a.buyCount;
    if (b.avgScore !== a.avgScore) return b.avgScore - a.avgScore;
    return b.avgChangePct - a.avgChangePct;
  });

  return items;
}
