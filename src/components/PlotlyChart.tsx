"use client";

import React from "react";
import dynamic from "next/dynamic";
import type { PlotParams } from "react-plotly.js";

const Plot = dynamic<PlotParams>(() => import("react-plotly.js"), {
  ssr: false,
  loading: () => (
    <div className="h-[340px] w-full animate-pulse rounded-2xl bg-[#EEF7F3] flex items-center justify-center text-xs font-medium text-[#4D7111]">
      Memuat visualisasi interaktif...
    </div>
  ),
});

interface PlotlyChartProps {
  title: string;
  subtitle?: string;
  data: any[];
  layout?: Record<string, any>;
  height?: number;
  rightSlot?: React.ReactNode;
}

export default function PlotlyChart({
  title,
  subtitle,
  data,
  layout = {},
  height = 350,
  rightSlot,
}: PlotlyChartProps) {
  const mergedLayout: Record<string, any> = {
    autosize: true,
    height,
    paper_bgcolor: "rgba(0,0,0,0)",
    plot_bgcolor: "#FAFDFC",
    margin: { l: 58, r: 22, t: 24, b: 48 },
    font: {
      family: "Plus Jakarta Sans, sans-serif",
      size: 11.5,
      color: "#1F3A2B",
    },
    legend: {
      orientation: "h",
      y: 1.12,
      x: 0,
      bgcolor: "rgba(255,255,255,0.7)",
    },
    xaxis: {
      gridcolor: "#E3EFEA",
      zerolinecolor: "#CFE2DA",
      ...(layout.xaxis || {}),
    },
    yaxis: {
      gridcolor: "#E3EFEA",
      zerolinecolor: "#CFE2DA",
      ...(layout.yaxis || {}),
    },
    ...layout,
  };

  if (layout.xaxis) {
    mergedLayout.xaxis = {
      gridcolor: "#E3EFEA",
      zerolinecolor: "#CFE2DA",
      ...layout.xaxis,
    };
  }
  if (layout.yaxis) {
    mergedLayout.yaxis = {
      gridcolor: "#E3EFEA",
      zerolinecolor: "#CFE2DA",
      ...layout.yaxis,
    };
  }

  return (
    <div className="rounded-bento bg-white p-5 shadow-bento border border-mint-border">
      <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="text-[15px] font-bold text-[#151B18]">{title}</h3>
          {subtitle && (
            <p className="mt-0.5 text-xs text-[#5B7366]">{subtitle}</p>
          )}
        </div>
        {rightSlot}
      </div>
      <div className="w-full overflow-hidden">
        <Plot
          data={data}
          layout={mergedLayout}
          useResizeHandler={true}
          style={{ width: "100%", height: `${height}px` }}
          config={{
            responsive: true,
            displaylogo: false,
            modeBarButtonsToRemove: ["lasso2d", "select2d"],
          }}
        />
      </div>
    </div>
  );
}
