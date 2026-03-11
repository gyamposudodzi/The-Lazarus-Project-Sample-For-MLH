import React, { useEffect, useRef, useState, useMemo } from 'react';
import { createChart, ColorType, CrosshairMode } from 'lightweight-charts';
import { useTheme } from '../context/ThemeContext';
import { useWebSocket } from '../context/WebSocketContext';

const InteractiveChart = ({ symbol = 'BTCUSDT', height = 500 }) => {
  // I use these refs to keep track of the chart and the series without re-rendering.
  const chartContainerRef = useRef(null);
  const chartRef = useRef(null);
  const candlestickSeriesRef = useRef(null);
  const volumeSeriesRef = useRef(null);

  const { theme } = useTheme();
  const { subscribe, unsubscribe, lastMessage } = useWebSocket();
  const [data, setData] = useState([]);
  const [isLoading, setIsLoading] = useState(true);

  // I've defined my chart colors based on the current theme (dark or light).
  const chartColors = useMemo(() => {
    const isDark = theme === 'dark';
    return {
      background: isDark ? '#0f172a' : '#ffffff',
      text: isDark ? '#94a3b8' : '#64748b',
      grid: isDark ? '#1e293b' : '#f1f5f9',
      upColor: '#10b981',
      downColor: '#ef4444',
    };
  }, [theme]);

  // I initialize the chart here using the lightweight-charts library.
  useEffect(() => {
    if (!chartContainerRef.current) return;

    // I create the main chart instance.
    const chart = createChart(chartContainerRef.current, {
      layout: {
        background: { type: ColorType.Solid, color: chartColors.background },
        textColor: chartColors.text,
      },
      width: chartContainerRef.current.clientWidth,
      height: height,
      grid: {
        vertLines: { color: chartColors.grid },
        horzLines: { color: chartColors.grid },
      },
      crosshair: {
        mode: CrosshairMode.Normal,
      },
      // I disable the time scale right-padding to make it feel more "infinite".
      timeScale: {
        borderColor: chartColors.grid,
        timeVisible: true,
        secondsVisible: false,
      },
    });

    // I add a candlestick series for price action.
    const candlestickSeries = chart.addCandlestickSeries({
      upColor: chartColors.upColor,
      downColor: chartColors.downColor,
      borderVisible: false,
      wickUpColor: chartColors.upColor,
      wickDownColor: chartColors.downColor,
    });

    // And a volume series at the bottom.
    const volumeSeries = chart.addHistogramSeries({
      color: '#3b82f6',
      priceFormat: { type: 'volume' },
      priceScaleId: '', // I overlay this on the main scale.
    });

    // I scale the volume so it doesn't overlap too much with the candles.
    volumeSeries.priceScale().applyOptions({
      scaleMargins: {
        top: 0.8,
        bottom: 0,
      },
    });

    chartRef.current = chart;
    candlestickSeriesRef.current = candlestickSeries;
    volumeSeriesRef.current = volumeSeries;

    // I handle window resizing so the chart always fits its container.
    const handleResize = () => {
      chart.applyOptions({ width: chartContainerRef.current.clientWidth });
    };

    window.addEventListener('resize', handleResize);

    return () => {
      window.removeEventListener('resize', handleResize);
      chart.remove();
    };
  }, [chartColors, height]);

  // I fetch the initial data for the symbol when it changes.
  useEffect(() => {
    const fetchHistory = async () => {
      setIsLoading(true);
      try {
        // I'm using a placeholder API endpoint here.
        // TODO: Replace with my real backend URL.
        const response = await fetch(`/api/v1/market/history?symbol=${symbol}&interval=1h`);
        const json = await response.json();

        // I map the data to the format the chart expects.
        if (json && json.data) {
          const formattedData = json.data.map(d => ({
            time: d.timestamp / 1000,
            open: d.open,
            high: d.high,
            low: d.low,
            close: d.close,
          }));

          const volumeData = json.data.map(d => ({
            time: d.timestamp / 1000,
            value: d.volume,
            color: d.close >= d.open ? 'rgba(16, 185, 129, 0.5)' : 'rgba(239, 68, 68, 0.5)',
          }));

          setData(formattedData);
          candlestickSeriesRef.current.setData(formattedData);
          volumeSeriesRef.current.setData(volumeData);
        }
      } catch (err) {
        console.error("I couldn't load the chart history:", err);
      } finally {
        setIsLoading(false);
      }
    };

    fetchHistory();

    // I subscribe to live updates via my WebSocket service.
    subscribe(`kline.${symbol}`);

    return () => {
      unsubscribe(`kline.${symbol}`);
    };
  }, [symbol, subscribe, unsubscribe]);

  // I update the last candle in real-time as WebSocket messages arrive.
  useEffect(() => {
    if (!lastMessage || lastMessage.stream !== `kline.${symbol}`) return;

    const k = lastMessage.data.k; // I'm using Binance's kline format here.
    const update = {
      time: k.t / 1000,
      open: parseFloat(k.o),
      high: parseFloat(k.h),
      low: parseFloat(k.l),
      close: parseFloat(k.c),
    };

    const volUpdate = {
      time: k.t / 1000,
      value: parseFloat(k.v),
      color: parseFloat(k.c) >= parseFloat(k.o) ? 'rgba(16, 185, 129, 0.5)' : 'rgba(239, 68, 68, 0.5)',
    };

    candlestickSeriesRef.current.update(update);
    volumeSeriesRef.current.update(volUpdate);
  }, [lastMessage, symbol]);

  return (
    <div className="relative w-full rounded-xl overflow-hidden bg-slate-900/50 border border-slate-800">
      {isLoading && (
        <div className="absolute inset-0 flex items-center justify-center bg-slate-950/40 backdrop-blur-sm z-10">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-500"></div>
        </div>
      )}
      <div className="p-4 border-b border-slate-800 flex justify-between items-center bg-slate-900/80">
        <h3 className="text-sm font-semibold text-slate-200">
          Price Chart — {symbol}
        </h3>
        <div className="flex gap-2">
          {/* I'll add timeframe selectors here later. */}
          <button className="px-2 py-1 text-xs rounded bg-slate-800 text-slate-400 hover:text-white transition-colors">1H</button>
          <button className="px-2 py-1 text-xs rounded bg-slate-800 text-slate-400 hover:text-white transition-colors">4H</button>
          <button className="px-2 py-1 text-xs rounded bg-slate-800 text-slate-400 hover:text-white transition-colors">1D</button>
        </div>
      </div>
      <div ref={chartContainerRef} className="w-full" />
    </div>
  );
};

export default InteractiveChart;
