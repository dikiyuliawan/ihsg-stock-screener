import { SectorName, StockGroup, StockMeta, UniverseId } from "@/lib/types";

interface RawStockDef {
  ticker: string;
  name: string;
  sector: SectorName;
  groups: StockGroup[];
}

const RAW_STOCKS: RawStockDef[] = [
  // === PERBANKAN ===
  { ticker: "BBCA", name: "Bank Central Asia Tbk", sector: "Perbankan", groups: ["LQ45", "POPULAR"] },
  { ticker: "BBRI", name: "Bank Rakyat Indonesia Tbk", sector: "Perbankan", groups: ["LQ45", "POPULAR"] },
  { ticker: "BMRI", name: "Bank Mandiri (Persero) Tbk", sector: "Perbankan", groups: ["LQ45", "POPULAR"] },
  { ticker: "BBNI", name: "Bank Negara Indonesia Tbk", sector: "Perbankan", groups: ["LQ45"] },
  { ticker: "BBTN", name: "Bank Tabungan Negara Tbk", sector: "Perbankan", groups: ["LQ45"] },
  { ticker: "BRIS", name: "Bank Syariah Indonesia Tbk", sector: "Perbankan", groups: ["POPULAR"] },
  { ticker: "ARTO", name: "Bank Jago Tbk", sector: "Perbankan", groups: ["POPULAR"] },

  // === ENERGI & TAMBANG ===
  { ticker: "ADRO", name: "Alamtri Resources Indonesia Tbk", sector: "Energi & Tambang", groups: ["LQ45", "POPULAR"] },
  { ticker: "AADI", name: "Adaro Andalan Indonesia Tbk", sector: "Energi & Tambang", groups: ["LQ45", "POPULAR"] },
  { ticker: "ADMR", name: "Adaro Minerals Indonesia Tbk", sector: "Energi & Tambang", groups: ["LQ45"] },
  { ticker: "AMMN", name: "Amman Mineral Internasional Tbk", sector: "Energi & Tambang", groups: ["LQ45", "POPULAR"] },
  { ticker: "ANTM", name: "Aneka Tambang Tbk", sector: "Energi & Tambang", groups: ["LQ45", "POPULAR"] },
  { ticker: "INCO", name: "Vale Indonesia Tbk", sector: "Energi & Tambang", groups: ["LQ45"] },
  { ticker: "MDKA", name: "Merdeka Copper Gold Tbk", sector: "Energi & Tambang", groups: ["LQ45"] },
  { ticker: "MBMA", name: "Merdeka Battery Materials Tbk", sector: "Energi & Tambang", groups: ["LQ45"] },
  { ticker: "PTBA", name: "Bukit Asam Tbk", sector: "Energi & Tambang", groups: ["LQ45"] },
  { ticker: "ITMG", name: "Indo Tambangraya Megah Tbk", sector: "Energi & Tambang", groups: ["LQ45"] },
  { ticker: "UNTR", name: "United Tractors Tbk", sector: "Energi & Tambang", groups: ["LQ45"] },
  { ticker: "PGAS", name: "Perusahaan Gas Negara Tbk", sector: "Energi & Tambang", groups: ["LQ45"] },
  { ticker: "MEDC", name: "Medco Energi Internasional Tbk", sector: "Energi & Tambang", groups: ["LQ45"] },
  { ticker: "AKRA", name: "AKR Corporindo Tbk", sector: "Energi & Tambang", groups: ["LQ45"] },
  { ticker: "ELSA", name: "Elnusa Tbk", sector: "Energi & Tambang", groups: ["LQ45"] },
  { ticker: "ESSA", name: "ESSA Industries Indonesia Tbk", sector: "Energi & Tambang", groups: ["LQ45"] },
  { ticker: "BUMI", name: "Bumi Resources Tbk", sector: "Energi & Tambang", groups: ["LQ45", "POPULAR"] },
  { ticker: "DEWA", name: "Darma Henwa Tbk", sector: "Energi & Tambang", groups: ["LQ45"] },
  { ticker: "HRTA", name: "Hartadinata Abadi Tbk", sector: "Energi & Tambang", groups: ["LQ45"] },
  { ticker: "BREN", name: "Barito Renewables Energy Tbk", sector: "Energi & Tambang", groups: ["POPULAR"] },
  { ticker: "CUAN", name: "Petrindo Jaya Kreasi Tbk", sector: "Energi & Tambang", groups: ["POPULAR"] },
  { ticker: "PTRO", name: "Petrosea Tbk", sector: "Energi & Tambang", groups: ["POPULAR"] },
  { ticker: "RAJA", name: "Rukun Raharja Tbk", sector: "Energi & Tambang", groups: ["POPULAR"] },
  { ticker: "NCKL", name: "Trimegah Bangun Persada Tbk", sector: "Energi & Tambang", groups: ["POPULAR"] },
  { ticker: "PGEO", name: "Pertamina Geothermal Energy Tbk", sector: "Energi & Tambang", groups: ["POPULAR"] },

  // === TELCO & TECH ===
  { ticker: "TLKM", name: "Telkom Indonesia (Persero) Tbk", sector: "Telco & Tech", groups: ["LQ45", "POPULAR"] },
  { ticker: "ISAT", name: "Indosat Ooredoo Hutchison Tbk", sector: "Telco & Tech", groups: ["LQ45"] },
  { ticker: "EXCL", name: "XL Axiata Tbk", sector: "Telco & Tech", groups: ["LQ45"] },
  { ticker: "GOTO", name: "GoTo Gojek Tokopedia Tbk", sector: "Telco & Tech", groups: ["LQ45", "POPULAR"] },
  { ticker: "EMTK", name: "Elang Mahkota Teknologi Tbk", sector: "Telco & Tech", groups: ["LQ45"] },

  // === KONSUMER ===
  { ticker: "ICBP", name: "Indofood CBP Sukses Makmur Tbk", sector: "Konsumer", groups: ["LQ45"] },
  { ticker: "INDF", name: "Indofood Sukses Makmur Tbk", sector: "Konsumer", groups: ["LQ45"] },
  { ticker: "AMRT", name: "Sumber Alfaria Trijaya Tbk", sector: "Konsumer", groups: ["LQ45"] },
  { ticker: "CPIN", name: "Charoen Pokphand Indonesia Tbk", sector: "Konsumer", groups: ["LQ45"] },
  { ticker: "JPFA", name: "Japfa Comfeed Indonesia Tbk", sector: "Konsumer", groups: ["LQ45"] },
  { ticker: "UNVR", name: "Unilever Indonesia Tbk", sector: "Konsumer", groups: ["LQ45"] },
  { ticker: "GGRM", name: "Gudang Garam Tbk", sector: "Konsumer", groups: ["LQ45"] },
  { ticker: "ERAA", name: "Erajaya Swasembada Tbk", sector: "Konsumer", groups: ["LQ45"] },
  { ticker: "MAPI", name: "Mitra Adiperkasa Tbk", sector: "Konsumer", groups: ["POPULAR"] },
  { ticker: "MYOR", name: "Mayora Indah Tbk", sector: "Konsumer", groups: ["POPULAR"] },
  { ticker: "ACES", name: "Aspirasi Hidup Indonesia Tbk", sector: "Konsumer", groups: ["POPULAR"] },

  // === INDUSTRI & BAHAN BAKU ===
  { ticker: "ASII", name: "Astra International Tbk", sector: "Industri & Bahan Baku", groups: ["LQ45", "POPULAR"] },
  { ticker: "BRPT", name: "Barito Pacific Tbk", sector: "Industri & Bahan Baku", groups: ["LQ45", "POPULAR"] },
  { ticker: "TPIA", name: "Chandra Asri Pacific Tbk", sector: "Industri & Bahan Baku", groups: ["POPULAR"] },
  { ticker: "INKP", name: "Indah Kiat Pulp & Paper Tbk", sector: "Industri & Bahan Baku", groups: ["LQ45"] },
  { ticker: "SMGR", name: "Semen Indonesia (Persero) Tbk", sector: "Industri & Bahan Baku", groups: ["LQ45"] },

  // === PROPERTI & INFRA ===
  { ticker: "PWON", name: "Pakuwon Jati Tbk", sector: "Properti & Infra", groups: ["LQ45"] },
  { ticker: "PANI", name: "Pantai Indah Kapuk Dua Tbk", sector: "Properti & Infra", groups: ["POPULAR"] },
  { ticker: "BSDE", name: "Bumi Serpong Damai Tbk", sector: "Properti & Infra", groups: ["POPULAR"] },
  { ticker: "CTRA", name: "Ciputra Development Tbk", sector: "Properti & Infra", groups: ["POPULAR"] },

  // === KESEHATAN ===
  { ticker: "KLBF", name: "Kalbe Farma Tbk", sector: "Kesehatan", groups: ["LQ45"] },
];

export const IDX_UNIVERSE: StockMeta[] = RAW_STOCKS.map((s) => ({
  ...s,
  yahooSymbol: `${s.ticker}.JK`,
}));

export const STOCK_META_MAP = new Map<string, StockMeta>(
  IDX_UNIVERSE.map((s) => [s.ticker, s])
);

export const ALL_SECTORS: SectorName[] = [
  "Perbankan",
  "Energi & Tambang",
  "Konsumer",
  "Telco & Tech",
  "Industri & Bahan Baku",
  "Properti & Infra",
  "Kesehatan",
  "Lainnya",
];

export function getStocksForUniverse(universe: UniverseId): StockMeta[] {
  if (universe === "lq45") {
    return IDX_UNIVERSE.filter((s) => s.groups.includes("LQ45"));
  }
  if (universe === "popular") {
    return IDX_UNIVERSE.filter((s) => s.groups.includes("POPULAR"));
  }
  return IDX_UNIVERSE;
}

export function normalizeIdxTicker(raw: string): string {
  return raw
    .trim()
    .toUpperCase()
    .replace(/\.JK$/i, "")
    .replace(/[^A-Z0-9]/g, "");
}

export function resolveStockMeta(rawTicker: string, fallbackName?: string): StockMeta {
  const ticker = normalizeIdxTicker(rawTicker);
  const known = STOCK_META_MAP.get(ticker);
  if (known) return known;

  return {
    ticker,
    yahooSymbol: `${ticker}.JK`,
    name: fallbackName?.trim() || `${ticker} (BEI)`,
    sector: "Lainnya",
    groups: [],
  };
}
