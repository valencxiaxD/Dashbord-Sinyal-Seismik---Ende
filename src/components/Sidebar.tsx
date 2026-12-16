"use client";

import React from "react";
import {
  LayoutGrid,
  Database,
  Globe,
  ShieldCheck,
  Scissors,
  SlidersHorizontal,
  BarChart3,
  Activity,
  Waves,
  Volume2,
  Filter,
  CheckCircle2,
  GitCompare,
  Cpu,
  FileText,
  ArrowUpRight,
  RefreshCw,
} from "lucide-react";

export interface NavItem {
  id: string;
  label: string;
  shortLabel: string;
  icon: React.ComponentType<{ className?: string }>;
  badge?: string;
}

export const NAV_ITEMS: NavItem[] = [
  { id: "overview", label: "Dashboard Overview", shortLabel: "Overview", icon: LayoutGrid },
  { id: "acquisition", label: "Data Acquisition", shortLabel: "Acquisition", icon: Database },
  { id: "understanding", label: "Data Understanding", shortLabel: "Metadata & TauP", icon: Globe },
  { id: "validation", label: "Data Validation", shortLabel: "Validation", icon: ShieldCheck, badge: "6" },
  { id: "segmentation", label: "Signal Segmentation", shortLabel: "Segmentation", icon: Scissors },
  { id: "preprocessing", label: "Signal Preprocessing", shortLabel: "Preprocessing", icon: SlidersHorizontal },
  { id: "characteristics", label: "Signal Characteristics", shortLabel: "Time Domain", icon: BarChart3 },
  { id: "fft", label: "FFT Analysis", shortLabel: "FFT Spectrum", icon: Activity },
  { id: "psd", label: "PSD Analysis", shortLabel: "PSD Welch", icon: Waves },
  { id: "noise_snr", label: "Noise & SNR", shortLabel: "Noise & SNR", icon: Volume2 },
  { id: "filtering", label: "Bandpass Filtering", shortLabel: "Bandpass Filter", icon: Filter },
  { id: "evaluation", label: "Filtering Evaluation", shortLabel: "Filter Eval", icon: CheckCircle2 },
  { id: "correlation", label: "Waveform & Correlation", shortLabel: "Correlation", icon: GitCompare },
  { id: "sensor_comp", label: "Response & 00 vs 10", shortLabel: "Sensor 00 vs 10", icon: Cpu },
  { id: "conclusion", label: "Conclusion & Report", shortLabel: "Conclusion", icon: FileText },
];

interface SidebarProps {
  activeTab: string;
  onSelectTab: (id: string) => void;
  traceCount: number;
  samplingRate: number;
  loading: boolean;
  onRefresh: () => void;
}

export default function Sidebar({
  activeTab,
  onSelectTab,
  traceCount,
  samplingRate,
  loading,
  onRefresh,
}: SidebarProps) {
  return (
    <aside className="flex w-full flex-col justify-between bg-[#151B18] p-4 text-white lg:w-[252px] lg:shrink-0 lg:rounded-l-[28px]">
      <div>
        {/* Brand Logo */}
        <div className="mb-6 flex items-center gap-3 px-2 pt-1">
          <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#C3E956] text-[#151B18] shadow-sm">
            <svg
              viewBox="0 0 24 24"
              fill="none"
              className="h-6 w-6"
              stroke="currentColor"
              strokeWidth="2.4"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M2 12h3l2.5-6 4 12 3.5-9 2 3H22" />
            </svg>
          </div>
          <div>
            <div className="text-[17px] font-extrabold tracking-tight text-white">
              SeismoPulse
            </div>
            <div className="text-[11px] font-medium text-[#8FA89B]">
              Ende M7.7 • II.KAPI
            </div>
          </div>
        </div>

        {/* Navigation Links */}
        <nav className="max-h-[540px] space-y-1 overflow-y-auto pr-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => onSelectTab(item.id)}
                className={`group flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-left text-[13px] transition-all ${
                  isActive
                    ? "bg-[#C3E956] font-bold text-[#151B18] shadow-sm"
                    : "font-medium text-[#9BB0A5] hover:bg-[#1F2823] hover:text-white"
                }`}
              >
                <span className="flex items-center gap-2.5 truncate">
                  <Icon
                    className={`h-4 w-4 shrink-0 ${
                      isActive
                        ? "text-[#151B18]"
                        : "text-[#7A9185] group-hover:text-[#C3E956]"
                    }`}
                  />
                  <span className="truncate">{item.shortLabel}</span>
                </span>

                {item.badge && (
                  <span
                    className={`ml-2 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                      isActive
                        ? "bg-[#151B18] text-[#C3E956]"
                        : "bg-[#24302A] text-[#C3E956]"
                    }`}
                  >
                    {traceCount || item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </div>

      {/* Bottom Lime Promo / Quick Action Card (Matches reference image bottom-left card) */}
      <div className="mt-5 rounded-2xl bg-[#C3E956] p-4 text-[#151B18] shadow-md">
        <div className="flex items-start justify-between">
          <div className="flex items-end gap-1 pt-1">
            <span className="h-3 w-1.5 rounded-full bg-[#151B18]/40" />
            <span className="h-6 w-1.5 rounded-full bg-[#151B18]/75" />
            <span className="h-9 w-1.5 rounded-full bg-[#151B18]" />
            <span className="h-5 w-1.5 rounded-full bg-[#151B18]/75" />
            <span className="h-7 w-1.5 rounded-full bg-[#151B18]" />
          </div>
          <a
            href="/api/download-miniseed"
            title="Download MiniSEED Dataset"
            className="flex h-8 w-8 items-center justify-center rounded-full bg-[#151B18] text-[#C3E956] transition hover:scale-105"
          >
            <ArrowUpRight className="h-4 w-4" />
          </a>
        </div>

        <div className="mt-3 text-[13px] font-extrabold leading-snug">
          Dataset MiniSEED Aktif
        </div>
        <div className="mt-0.5 text-[11px] font-medium text-[#151B18]/80">
          {traceCount} Traces • {samplingRate} Hz • Ready
        </div>

        <button
          onClick={onRefresh}
          disabled={loading}
          className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#151B18] py-2 text-xs font-bold text-white transition hover:bg-[#232D28] disabled:opacity-60"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          {loading ? "Memproses..." : "Re-Run Pipeline"}
        </button>
      </div>
    </aside>
  );
}
