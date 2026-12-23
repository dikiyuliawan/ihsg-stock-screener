export type Timeframe = "1h" | "1d" | "1w";
export type HtfTimeframe = "1d" | "1w" | "1mo";
export type UniverseId = "all" | "lq45" | "popular";

export type SectorName =
  | "Perbankan"
  | "Energi & Tambang"
  | "Konsumer"
  | "Telco & Tech"
  | "Industri & Bahan Baku"
  | "Properti & Infra"
  | "Kesehatan"
  | "Lainnya";

export type StockGroup = "LQ45" | "POPULAR";

export type ActionSignal = "BUY" | "WATCHLIST" | "WAIT" | "AVOID";

export type SetupStrategy =
  | "BUY_ON_WEAKNESS"
  | "VOLUME_BREAKOUT"
  | "TREND_PULLBACK"
  | "EARLY_REVERSAL"
  | "NONE";

export type MarketRegime = "UPTREND" | "DOWNTREND" | "SIDEWAYS" | "VOLATILE";

export type VolumeSignal =
  | "VOLUME_BREAKOUT"
  | "AKUMULASI"
  | "DRY_UP_PULLBACK"
  | "DISTRIBUSI"
  | "NETRAL";

export type ObvTrend = "ACCUMULATION" | "DISTRIBUTION" | "NEUTRAL";

export type WavePhase =
  | "WAVE_1"
  | "WAVE_2"
  | "WAVE_3"
  | "WAVE_4"
  | "WAVE_5"
  | "WAVE_A"
  | "WAVE_B"
  | "WAVE_C"
  | "BASE";

export type WaveEntryQuality = "PRIME" | "GOOD" | "CAUTION" | "AVOID";
export type ConfidenceLevel = "HIGH" | "MEDIUM" | "LOW";

export interface Candle {
  /** Unix timestamp in seconds */
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export interface StockMeta {
  ticker: string;
  yahooSymbol: string;
  name: string;
  sector: SectorName;
  groups: StockGroup[];
}

export interface TargetLevel {
  price: number;
  pct: number;
  rr: number;
}

export interface WavePivot {
  time: number;
  price: number;
  label: string;
  kind: "HIGH" | "LOW";
  isDeveloping?: boolean;
}

export interface ElliottWaveAnalysis {
  phase: WavePhase;
  /** Short badge e.g. "Wave 2", "Wave 3", "Wave C", "Base" */
  shortBadge: string;
  /** Descriptive title e.g. "Wave 2 • Zona BOW Ideal" */
  statusLabel: string;
  entryQuality: WaveEntryQuality;
  confidence: ConfidenceLevel;
  /** Retracement % of prior leg when in pullback/corrective wave */
  fibRetracementPct: number | null;
  /** Projected Fibonacci target price for next wave move */
  projectedTarget: number | null;
  /** Wave count invalidation price (snapped to IDX tick) */
  invalidationPrice: number | null;
  /** Pivots to plot ZigZag + wave markers on chart */
  pivots: WavePivot[];
  summary: string;
}

export interface VolumeMetrics {
  /** Relative volume vs 20-bar moving average */
  rvol: number;
  /** Average 20-bar daily/bar transaction value in IDR */
  avgValueIdr: number;
  /** Latest bar transaction value in IDR */
  lastValueIdr: number;
  obvTrend: ObvTrend;
  /** Money Flow Index (14) 0-100 */
  mfi14: number;
  /** Ratio of up-candle volume to down-candle volume over last 10 bars */
  upDownVolRatio: number;
  volumeSignal: VolumeSignal;
  isLiquid: boolean;
  summary: string;
}

export interface IndicatorSnapshot {
  ema20: number;
  ema50: number;
  ema200: number;
  rsi14: number;
  macdLine: number;
  macdSignal: number;
  macdHist: number;
  adx14: number;
  atr14: number;
  atrPct: number;
  vwap: number;
  htfTrend: "BULLISH" | "BEARISH" | "NEUTRAL";
  /** Relative performance vs IHSG (^JKSE) over last 20 bars in percentage points */
  rsVsIhsgPct: number | null;
  candlePattern: string | null;
  nearestSupport: number;
  nearestResistance: number;
}

export interface ProbabilityMetrics {
  /** Calibrated probability of hitting TP1 before SL (0-100) */
  tp1Prob: number;
  /** Calibrated probability of hitting TP2 before SL (0-100) */
  tp2Prob: number;
  confidence: ConfidenceLevel;
  /** Expected value in R-multiples assuming 50% TP1 + 50% TP2 exit */
  expectedValueR: number;
  sampleSize: number;
  historicalWinRateTp1: number;
  historicalWinRateTp2: number;
  profitFactor: number;
}

export interface ScoreBreakdown {
  /** 0-25: Trend structure + HTF alignment */
  trend: number;
  /** 0-25: Volume accumulation / RVOL / MFI */
  volume: number;
  /** 0-15: RSI / MACD / RS vs IHSG */
  momentum: number;
  /** 0-20: Elliott Wave phase favorability */
  wave: number;
  /** 0-15: Risk/Reward & distance to support */
  riskReward: number;
  /** 0-100 composite score */
  total: number;
}

export interface StockSetup {
  ticker: string;
  yahooSymbol: string;
  name: string;
  sector: SectorName;
  groups: StockGroup[];
  timeframe: Timeframe;
  htfTimeframe: HtfTimeframe;
  currentPrice: number;
  previousClose: number;
  changePct: number;
  dayHigh: number;
  dayLow: number;
  action: ActionSignal;
  strategy: SetupStrategy;
  marketRegime: MarketRegime;
  entry: {
    ideal: number;
    zoneLow: number;
    zoneHigh: number;
    type: "LIMIT_BOW" | "BREAKOUT_BUY" | "PULLBACK_LIMIT" | "NONE";
    distanceFromCurrentPct: number;
  };
  stopLoss: {
    price: number;
    distancePct: number;
  };
  takeProfits: {
    tp1: TargetLevel;
    tp2: TargetLevel;
    tp3: TargetLevel;
  };
  invalidation: {
    price: number;
    rule: string;
  };
  wave: ElliottWaveAnalysis;
  volume: VolumeMetrics;
  indicators: IndicatorSnapshot;
  probability: ProbabilityMetrics;
  score: ScoreBreakdown;
  reasons: string[];
  warnings: string[];
  updatedAt: number;
}

export interface MarketPulse {
  symbol: string;
  name: string;
  price: number;
  changePct: number;
  regime: "BULLISH" | "SIDEWAYS" | "BEARISH";
  ema20: number;
  ema50: number;
  updatedAt: number;
}

export interface ChartOverlayPoint {
  time: number;
  value: number;
}

export interface ScanSummary {
  scannedCount: number;
  buyCount: number;
  watchlistCount: number;
  bowCount: number;
  vboCount: number;
  pullbackCount: number;
  reversalCount: number;
  waveIdealCount: number;
}

export interface ScanResponse {
  timeframe: Timeframe;
  htfTimeframe: HtfTimeframe;
  universe: UniverseId;
  marketPulse: MarketPulse | null;
  summary: ScanSummary;
  setups: StockSetup[];
  updatedAt: number;
}

export interface StockDetailResponse {
  setup: StockSetup;
  candles: Candle[];
  ema20Series: ChartOverlayPoint[];
  ema50Series: ChartOverlayPoint[];
  marketPulse: MarketPulse | null;
}

// === Panggil.net IDX Intelligence & Conglomerate Radar ===

export interface ConglomerateGroupDef {
  id: string;
  name: string;
  controller: string;
  accentBg: string;
  accentText: string;
  description: string;
  tickers: string[];
}

export interface ForeignOwnershipPoint {
  date: string;
  foreignPct: number;
  localPct: number;
}

export type ForeignFlowTrend =
  | "ACCUMULATING"
  | "DISTRIBUTING"
  | "STABLE"
  | "UNKNOWN";

export interface ForeignOwnershipSummary {
  asOf: string | null;
  latestForeignPct: number | null;
  latestLocalPct: number | null;
  prevMonthForeignPct: number | null;
  delta1mPp: number | null;
  delta3mPp: number | null;
  delta12mPp: number | null;
  trend: ForeignFlowTrend;
  series: ForeignOwnershipPoint[];
}

export interface ShareholderEntry {
  name: string;
  ownershipPct: number;
  changePp: number | null;
  shares: number | null;
  category: string | null;
}

export interface ShareholdersSummary {
  asOf: string | null;
  previousAsOf: string | null;
  totalMajorPct: number | null;
  holders: ShareholderEntry[];
}

export interface ConglomerateIntel {
  source: "panggil" | "local" | "hybrid";
  asOf: string | null;
  groupId: string | null;
  groupName: string | null;
  controller: string | null;
  relatedTickers: string[];
  allGroupNames: string[];
}

export interface FinancialsSummary {
  period: string | null;
  revenueGrowthYoYPct: number | null;
  netIncomeGrowthYoYPct: number | null;
  grossMarginPct: number | null;
  operatingMarginPct: number | null;
  netMarginPct: number | null;
}

export interface IdxConfluenceTag {
  id: string;
  label: string;
  tone: "positive" | "negative" | "neutral" | "info";
  detail: string;
}

export interface IdxIntelResponse {
  ticker: string;
  configured: boolean;
  source: "panggil" | "cached" | "local-fallback";
  fetchedAt: number;
  cacheExpiresAt: number | null;
  conglomerate: ConglomerateIntel;
  ownership: ForeignOwnershipSummary | null;
  shareholders: ShareholdersSummary | null;
  financials: FinancialsSummary | null;
  confluenceTags: IdxConfluenceTag[];
  warnings: string[];
}

export type GroupRotationStatus =
  | "HOT_RALLY"
  | "AKUMULASI_GRUP"
  | "MIXED"
  | "TERTEKAN";

export interface ConglomerateBreadth {
  group: ConglomerateGroupDef;
  scannedSetups: StockSetup[];
  unscannedTickers: string[];
  buyCount: number;
  watchCount: number;
  akumulasiCount: number;
  breakoutCount: number;
  greenCount: number;
  avgChangePct: number;
  avgScore: number;
  leader: StockSetup | null;
  laggardCandidate: StockSetup | null;
  rotationStatus: GroupRotationStatus;
}

export function getHtfForTimeframe(tf: Timeframe): HtfTimeframe {
  switch (tf) {
    case "1h":
      return "1d";
    case "1d":
      return "1w";
    case "1w":
      return "1mo";
  }
}
