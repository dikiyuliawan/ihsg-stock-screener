"use client";

import { useEffect, useRef, useState } from "react";
import {
  ColorType,
  CrosshairMode,
  LineStyle,
  SeriesMarker,
  Time,
  UTCTimestamp,
  createChart,
} from "lightweight-charts";
import { Waves } from "lucide-react";
import { Candle, ChartOverlayPoint, StockSetup } from "@/lib/types";

interface StockChartProps {
  candles: Candle[];
  ema20: ChartOverlayPoint[];
  ema50: ChartOverlayPoint[];
  setup: StockSetup;
  height?: number;
}

export function StockChart({
  candles,
  ema20,
  ema50,
  setup,
  height = 370,
}: StockChartProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [showWave, setShowWave] = useState(true);
  const [showEma, setShowEma] = useState(true);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || candles.length === 0) return;

    const chart = createChart(el, {
      width: Math.max(el.clientWidth, 280),
      height,
      layout: {
        background: { type: ColorType.Solid, color: "#FFFFFF" },
        textColor: "#667085",
        fontFamily: "var(--font-mono), ui-monospace, monospace",
        fontSize: 11,
      },
      handleScroll: {
        mouseWheel: true,
        pressedMouseMove: true,
        horzTouchDrag: true,
        vertTouchDrag: false,
      },
      handleScale: {
        axisPressedMouseMove: true,
        mouseWheel: true,
        pinch: true,
      },
      grid: {
        vertLines: { color: "#F2F4F7" },
        horzLines: { color: "#F2F4F7" },
      },
      crosshair: {
        mode: CrosshairMode.Normal,
        vertLine: {
          color: "#98A2B3",
          style: LineStyle.Dashed,
          labelBackgroundColor: "#1D2939",
        },
        horzLine: {
          color: "#98A2B3",
          style: LineStyle.Dashed,
          labelBackgroundColor: "#1D2939",
        },
      },
      rightPriceScale: {
        borderColor: "#EAECF0",
        scaleMargins: { top: 0.1, bottom: 0.24 },
      },
      timeScale: {
        borderColor: "#EAECF0",
        timeVisible: setup.timeframe === "1h",
        secondsVisible: false,
      },
    });

    const priceFormat = {
      type: "price" as const,
      precision: 0,
      minMove: 1,
    };

    const candleSeries = chart.addCandlestickSeries({
      upColor: "#00AA5B",
      downColor: "#E53935",
      borderUpColor: "#00AA5B",
      borderDownColor: "#E53935",
      wickUpColor: "#00AA5B",
      wickDownColor: "#E53935",
      priceFormat,
    });

    candleSeries.setData(
      candles.map((c) => ({
        time: c.time as UTCTimestamp,
        open: c.open,
        high: c.high,
        low: c.low,
        close: c.close,
      }))
    );

    // Volume Histogram integrated cleanly in lower 20% pane
    const volumeSeries = chart.addHistogramSeries({
      priceFormat: { type: "volume" },
      priceScaleId: "",
      lastValueVisible: false,
      priceLineVisible: false,
    });
    volumeSeries.priceScale().applyOptions({
      scaleMargins: { top: 0.8, bottom: 0 },
    });
    volumeSeries.setData(
      candles.map((c) => ({
        time: c.time as UTCTimestamp,
        value: c.volume,
        color:
          c.close >= c.open
            ? "rgba(0, 170, 91, 0.26)"
            : "rgba(229, 57, 53, 0.24)",
      }))
    );

    // Optional EMA 20 & EMA 50 overlays
    if (showEma && ema20.length > 0) {
      const ema20Series = chart.addLineSeries({
        color: "#2563EB",
        lineWidth: 1,
        priceLineVisible: false,
        lastValueVisible: false,
        crosshairMarkerVisible: false,
      });
      ema20Series.setData(
        ema20.map((p) => ({ time: p.time as UTCTimestamp, value: p.value }))
      );
    }

    if (showEma && ema50.length > 0) {
      const ema50Series = chart.addLineSeries({
        color: "#8B5CF6",
        lineWidth: 1,
        priceLineVisible: false,
        lastValueVisible: false,
        crosshairMarkerVisible: false,
      });
      ema50Series.setData(
        ema50.map((p) => ({ time: p.time as UTCTimestamp, value: p.value }))
      );
    }

    // Optional Elliott Wave ZigZag Line + Wave Pivot Markers
    const firstCandleTime = candles[0].time;
    const validPivotsMap = new Map<number, (typeof setup.wave.pivots)[number]>();
    for (const p of setup.wave.pivots) {
      if (p.time >= firstCandleTime) {
        validPivotsMap.set(p.time, p);
      }
    }
    const sortedPivots = Array.from(validPivotsMap.values()).sort(
      (a, b) => a.time - b.time
    );

    if (showWave && sortedPivots.length >= 2) {
      const waveLine = chart.addLineSeries({
        color: "rgba(79, 70, 229, 0.72)",
        lineWidth: 2,
        lineStyle: LineStyle.Dashed,
        priceLineVisible: false,
        lastValueVisible: false,
        crosshairMarkerVisible: false,
      });
      waveLine.setData(
        sortedPivots.map((p) => ({
          time: p.time as UTCTimestamp,
          value: p.price,
        }))
      );

      const markers: SeriesMarker<Time>[] = sortedPivots.map((p) => ({
        time: p.time as UTCTimestamp,
        position: p.kind === "HIGH" ? "aboveBar" : "belowBar",
        color: p.isDeveloping ? "#D97706" : "#4F46E5",
        shape: "circle",
        text: p.isDeveloping ? `(${p.label})` : p.label,
      }));
      candleSeries.setMarkers(markers);
    }

    // Trade Plan Price Lines (Entry / TP1 / TP2 / SL)
    if (setup.action === "BUY" || setup.action === "WATCHLIST") {
      candleSeries.createPriceLine({
        price: setup.takeProfits.tp2.price,
        color: "#00AA5B",
        lineWidth: 1,
        lineStyle: LineStyle.Dashed,
        axisLabelVisible: true,
        title: `TP2 (${setup.takeProfits.tp2.rr}R)`,
      });

      candleSeries.createPriceLine({
        price: setup.takeProfits.tp1.price,
        color: "#10B981",
        lineWidth: 1,
        lineStyle: LineStyle.Dotted,
        axisLabelVisible: true,
        title: `TP1 (${setup.takeProfits.tp1.rr}R)`,
      });

      candleSeries.createPriceLine({
        price: setup.entry.ideal,
        color: "#2563EB",
        lineWidth: 2,
        lineStyle: LineStyle.Solid,
        axisLabelVisible: true,
        title: "ENTRY",
      });

      candleSeries.createPriceLine({
        price: setup.stopLoss.price,
        color: "#E53935",
        lineWidth: 2,
        lineStyle: LineStyle.Solid,
        axisLabelVisible: true,
        title: "SL",
      });
    } else {
      candleSeries.createPriceLine({
        price: setup.indicators.nearestResistance,
        color: "#98A2B3",
        lineWidth: 1,
        lineStyle: LineStyle.Dashed,
        axisLabelVisible: true,
        title: "RES",
      });
      candleSeries.createPriceLine({
        price: setup.indicators.nearestSupport,
        color: "#98A2B3",
        lineWidth: 1,
        lineStyle: LineStyle.Dashed,
        axisLabelVisible: true,
        title: "SUP",
      });
    }

    const visibleBars = setup.timeframe === "1h" ? 90 : 85;
    if (candles.length > visibleBars) {
      chart.timeScale().setVisibleLogicalRange({
        from: candles.length - visibleBars,
        to: candles.length + 5,
      });
    } else {
      chart.timeScale().fitContent();
    }

    const resizeObserver = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const { width } = entry.contentRect;
        if (width > 0) {
          chart.applyOptions({ width });
        }
      }
    });
    resizeObserver.observe(el);

    return () => {
      resizeObserver.disconnect();
      chart.remove();
    };
  }, [candles, ema20, ema50, setup, height, showWave, showEma]);

  return (
    <div className="rounded-2xl border border-[#EAECF0] bg-white shadow-[0_1px_2px_rgba(16,24,40,0.04)] overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 border-b border-[#F2F4F7] text-xs">
        <div className="flex flex-wrap items-center gap-3 text-[#667085]">
          <span className="font-semibold text-[#111827]">
            Chart {setup.ticker} ({setup.timeframe.toUpperCase()})
          </span>
          {showEma && (
            <>
              <span className="inline-flex items-center gap-1.5 text-[11px]">
                <span className="w-2.5 h-0.5 rounded-full bg-[#2563EB] inline-block" />
                EMA 20
              </span>
              <span className="inline-flex items-center gap-1.5 text-[11px]">
                <span className="w-2.5 h-0.5 rounded-full bg-[#8B5CF6] inline-block" />
                EMA 50
              </span>
            </>
          )}
          {showWave && setup.wave.pivots.length >= 2 && (
            <span className="inline-flex items-center gap-1.5 text-[11px] text-[#4F46E5] font-medium">
              <span className="w-2.5 h-0.5 rounded-full bg-[#4F46E5] inline-block" />
              ZigZag {setup.wave.shortBadge}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setShowEma((v) => !v)}
            className={`px-2.5 py-1 rounded-full text-[11px] font-medium border transition-colors ${
              showEma
                ? "bg-[#EFF6FF] text-[#2563EB] border-[#BFDBFE]"
                : "bg-white text-[#667085] border-[#EAECF0] hover:bg-[#F9FAFB]"
            }`}
          >
            EMA
          </button>
          <button
            type="button"
            onClick={() => setShowWave((v) => !v)}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-medium border transition-colors ${
              showWave
                ? "bg-[#EEF2FF] text-[#4F46E5] border-[#C7D2FE]"
                : "bg-white text-[#667085] border-[#EAECF0] hover:bg-[#F9FAFB]"
            }`}
          >
            <Waves className="w-3 h-3" />
            Elliott Wave
          </button>
        </div>
      </div>

      <div ref={containerRef} className="w-full" style={{ height }} />

      {(setup.action === "BUY" || setup.action === "WATCHLIST") && (
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2 border-t border-[#F2F4F7] bg-[#FCFCFD] text-[11px] text-[#667085]">
          <div className="flex flex-wrap items-center gap-3">
            <span className="text-[#2563EB] font-medium">― Entry</span>
            <span className="text-[#00AA5B] font-medium">┄ TP1 / TP2</span>
            <span className="text-[#E53935] font-medium">― Stop Loss</span>
          </div>
          <span className="text-[10px] text-[#98A2B3]">
            Volume histogram ditampilkan di bagian bawah chart
          </span>
        </div>
      )}
    </div>
  );
}
