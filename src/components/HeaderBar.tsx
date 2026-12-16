"use client";

import React, { useState } from "react";
import { Search, Radio, Sliders } from "lucide-react";
import { NAV_ITEMS } from "./Sidebar";

interface HeaderBarProps {
  activeTab: string;
  onSelectTab: (id: string) => void;
  stationLabel: string;
  originTime: string;
  passbandLabel: string;
  backendConnected: boolean;
}

export default function HeaderBar({
  activeTab,
  onSelectTab,
  stationLabel,
  originTime,
  passbandLabel,
  backendConnected,
}: HeaderBarProps) {
  const [search, setSearch] = useState("");
  const currentItem = NAV_ITEMS.find((n) => n.id === activeTab);

  const matches = search.trim()
    ? NAV_ITEMS.filter((n) =>
        n.label.toLowerCase().includes(search.toLowerCase())
      )
    : [];

  return (
    <header className="mb-6 flex flex-wrap items-center justify-between gap-4">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight text-[#151B18]">
          {activeTab === "overview"
            ? "Ende Earthquake Analysis 👋"
            : currentItem?.label || "Seismic Dashboard"}
        </h1>
        <p className="mt-0.5 text-xs font-medium text-[#5B7366]">
          Stasiun <span className="font-bold text-[#1F4B2C]">{stationLabel}</span>{" "}
          • Origin <span className="font-mono">{originTime}</span> • Model TauP{" "}
          <span className="font-semibold">iasp91</span>
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        {/* Global Quick Search */}
        <div className="relative">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6B8577]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari modul analisis..."
            className="w-56 rounded-full border border-mint-border bg-white py-2 pl-9 pr-4 text-xs font-medium text-[#151B18] shadow-sm placeholder-[#7C9688] focus:border-[#4D7111] focus:outline-none sm:w-64"
          />
          {matches.length > 0 && (
            <div className="absolute right-0 z-30 mt-1.5 w-64 rounded-2xl border border-mint-border bg-white p-1.5 shadow-xl">
              {matches.map((m) => (
                <button
                  key={m.id}
                  onClick={() => {
                    onSelectTab(m.id);
                    setSearch("");
                  }}
                  className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-xs font-semibold text-[#151B18] hover:bg-[#EEF9D4]"
                >
                  <span>{m.label}</span>
                  <span className="text-[10px] text-[#4D7111]">Buka →</span>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Active Passband Pill */}
        <button
          onClick={() => onSelectTab("filtering")}
          className="inline-flex items-center gap-1.5 rounded-full border border-mint-border bg-white px-3.5 py-2 text-xs font-bold text-[#1F4B2C] shadow-sm transition hover:bg-[#EEF9D4]"
        >
          <Sliders className="h-3.5 w-3.5 text-[#4D7111]" />
          <span>BP {passbandLabel}</span>
        </button>

        {/* Backend Status Avatar Pill */}
        <div className="flex items-center gap-2 rounded-full border border-mint-border bg-white py-1.5 pl-2.5 pr-3.5 shadow-sm">
          <span
            className={`flex h-6 w-6 items-center justify-center rounded-full ${
              backendConnected
                ? "bg-[#C3E956] text-[#151B18]"
                : "bg-amber-200 text-amber-900"
            }`}
          >
            <Radio className="h-3.5 w-3.5" />
          </span>
          <span className="text-xs font-bold text-[#151B18]">
            {backendConnected ? "ObsPy Live" : "Connecting"}
          </span>
        </div>
      </div>
    </header>
  );
}
