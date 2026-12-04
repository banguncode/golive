import { useEffect, useRef } from "react";
import ApexCharts, { type ApexOptions } from "apexcharts";
import { useTheme } from "@/context/ThemeContext";

interface ApexChartProps {
  options: ApexOptions;
  series: ApexOptions["series"];
  type: NonNullable<ApexOptions["chart"]>["type"];
  height?: number | string;
}

export function ApexChart({ options, series, type, height = 300 }: ApexChartProps) {
  const elRef = useRef<HTMLDivElement | null>(null);
  const chartRef = useRef<ApexCharts | null>(null);
  const { darkMode } = useTheme();

  useEffect(() => {
    if (!elRef.current) return;
    const merged: ApexOptions = {
      ...options,
      chart: {
        ...options.chart,
        type,
        height,
        fontFamily: "Outfit, sans-serif",
        background: "transparent",
      },
      theme: { mode: darkMode ? "dark" : "light" },
      series,
    };
    const chart = new ApexCharts(elRef.current, merged);
    chartRef.current = chart;
    void chart.render();
    return () => {
      chart.destroy();
      chartRef.current = null;
    };
    // Re-create chart when type, height, or theme changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [type, height, darkMode]);

  useEffect(() => {
    if (!chartRef.current) return;
    void chartRef.current.updateOptions(
      {
        ...options,
        theme: { mode: darkMode ? "dark" : "light" },
      },
      false,
      false,
    );
    if (series) {
      void chartRef.current.updateSeries(series as never, false);
    }
  }, [options, series, darkMode]);

  return <div ref={elRef} className="w-full" />;
}
