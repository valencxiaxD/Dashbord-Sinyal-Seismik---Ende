"use client";

import React, { useState } from "react";
import {
  Activity,
  Compass,
  Radio,
  ChevronRight,
  Clock,
  Waves,
  Filter,
  ShieldCheck,
  Sparkles,
  CheckCircle2,
} from "lucide-react";
import { AnalysisResponse } from "@/types/seismic";

interface OverviewBentoProps {
  data: AnalysisResponse;
  onNavigate: (tabId: string, traceId?: string) => void;
}

export default function OverviewBento({ data, onNavigate }: OverviewBentoProps) {
  const [barMetric, setBarMetric] = useState<"after" | "before" | "delta">("after");
  const [hoveredIdx, setHoveredIdx] = useState<number>(0);

  const { meta, params, tables, conclusion, validation_summary } = data;

  const snrEval = tables.eval_snr || [];
  const barValues = snrEval.map((row) => {
    if (barMetric === "before") return Number(row["SNR Before (dB)"] ?? 0);
    if (barMetric === "delta") return Number(row["Delta SNR (dB)"] ?? 0);
    return Number(row["SNR After (dB)"] ?? 0);
  });

  const maxAbsVal = Math.max(...barValues.map((v) => Math.abs(v)), 1);
  const maxIdx = barValues.reduce(
    (best, val, idx, arr) => (val > arr[best] ? idx : best),
    0
  );

  const scheduleItems = [
    {
      title: `Origin Time (${meta.event_name})`,
      sub: meta.origin_time.replace("T", " ").slice(0, 19) + " UTC",
      icon: Compass,
      bg: "bg-[#EEF9D4] text-[#3F6212]",
      tab: "understanding",
    },
    {
      title: `P-Wave Arrival (+${meta.p_travel_time}s)`,
      sub: meta.p_time.replace("T", " ").slice(0, 22) + " UTC",
      icon: Activity,
      bg: "bg-[#E4F7EE] text-[#15803D]",
      tab: "segmentation",
    },
    {
      title: `S-Wave Arrival (+${meta.s_travel_time ?? "-"}s)`,
      sub: `Selisih S-P: ${meta.sp_diff ?? "-"} detik`,
      icon: Waves,
      bg: "bg-[#E0F2FE] text-[#0369A1]",
      tab: "understanding",
    },
    {
      title: `Bandpass ${params.bp_fmin}–${params.bp_fmax} Hz`,
      sub: `Butterworth Order ${params.bp_corners} • ${params.bp_zerophase ? "Zero-Phase" : "Causal"}`,
      icon: Filter,
      bg: "bg-[#FEF3C7] text-[#B45309]",
      tab: "filtering",
    },
  ];

  // Dynamic calendar derived from meta.origin_time
  const parsedDate = new Date(
    meta.origin_time.endsWith("Z") ? meta.origin_time : `${meta.origin_time}Z`
  );
  const isValidDate = !Number.isNaN(parsedDate.getTime());
  const calYear = isValidDate ? parsedDate.getUTCFullYear() : 2026;
  const calMonth = isValidDate ? parsedDate.getUTCMonth() : 7;
  const calEventDay = isValidDate ? parsedDate.getUTCDate() : 14;
  const monthNames = [
    "January", "February", "March", "April", "May", "June",
    "July", "August", "September", "October", "November", "December",
  ];
  const daysInMonth = new Date(Date.UTC(calYear, calMonth + 1, 0)).getUTCDate();
  const firstDayDow = new Date(Date.UTC(calYear, calMonth, 1)).getUTCDay();
  const startOffset = (firstDayDow + 6) % 7;
  const calDays = Array.from({ length: daysInMonth }, (_, i) => i + 1);

  return (
    <div className="space-y-5">
      {/* ROW 1 */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-12">
        <div
          onClick={() => onNavigate("understanding")}
          className="cursor-pointer rounded-bento bg-white p-4 shadow-bento border border-mint-border transition hover:-translate-y-0.5 xl:col-span-3"
        >
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#EEF9D4] text-[#4D7111]">
              <Compass className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <div className="truncate text-[14px] font-bold text-[#151B18]">
                {meta.event_name}
              </div>
              <div className="text-[11px] font-medium text-[#6B8577]">
                {meta.event_lat.toFixed(4)}°, {meta.event_lon.toFixed(4)}°
              </div>
            </div>
          </div>
          <div className="mt-4 grid grid-cols-2 border-t border-[#EFF6F3] pt-3 text-xs">
            <div>
              <div className="text-[10px] font-medium text-[#7C9688]">Magnitudo</div>
              <div className="mt-0.5 font-extrabold text-[#151B18]">
                M {meta.event_mag ?? "7.7"}
              </div>
            </div>
            <div>
              <div className="text-[10px] font-medium text-[#7C9688]">Kedalaman</div>
              <div className="mt-0.5 font-bold text-[#1F4B2C]">
                {meta.event_depth} km
              </div>
            </div>
          </div>
        </div>

        <div
          onClick={() => onNavigate("acquisition")}
          className="cursor-pointer rounded-bento bg-white p-4 shadow-bento border border-mint-border transition hover:-translate-y-0.5 xl:col-span-3"
        >
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#E5F7ED] text-[#15803D]">
              <Radio className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <div className="truncate text-[14px] font-bold text-[#151B18]">
                Stasiun {meta.network}.{meta.station}
              </div>
              <div className="text-[11px] font-medium text-[#6B8577]">
                Jarak {meta.distance_km} km ({meta.distance_deg}°)
              </div>
            </div>
          </div>
          <div className="mt-4 grid grid-cols-2 border-t border-[#EFF6F3] pt-3 text-xs">
            <div>
              <div className="text-[10px] font-medium text-[#7C9688]">Sampling</div>
              <div className="mt-0.5 font-extrabold text-[#151B18]">
                {params.sampling_rate} Hz
              </div>
            </div>
            <div>
              <div className="text-[10px] font-medium text-[#7C9688]">Lokasi Sensor</div>
              <div className="mt-0.5 font-bold text-[#1F4B2C]">
                {meta.locations.join(" & ")} ({validation_summary.total_traces} tr)
              </div>
            </div>
          </div>
        </div>

        <div
          onClick={() => onNavigate("evaluation")}
          className="cursor-pointer rounded-bento bg-white p-4 shadow-bento border border-mint-border transition hover:-translate-y-0.5 xl:col-span-3"
        >
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#E0F2FE] text-[#0369A1]">
              <Sparkles className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <div className="truncate text-[14px] font-bold text-[#151B18]">
                Kualitas Sinyal & SNR
              </div>
              <div className="text-[11px] font-medium text-[#6B8577]">
                F95% ≤ {conclusion.mean_f95.toFixed(2)} Hz
              </div>
            </div>
          </div>
          <div className="mt-4 grid grid-cols-2 border-t border-[#EFF6F3] pt-3 text-xs">
            <div>
              <div className="text-[10px] font-medium text-[#7C9688]">Mean SNR</div>
              <div className="mt-0.5 font-extrabold text-[#151B18]">
                {conclusion.mean_snr_after.toFixed(2)} dB
              </div>
            </div>
            <div>
              <div className="text-[10px] font-medium text-[#7C9688]">In-Band Ret.</div>
              <div className="mt-0.5 font-bold text-[#4D7111]">
                {conclusion.mean_retention_pct.toFixed(1)}%
              </div>
            </div>
          </div>
        </div>

        <div className="relative overflow-hidden rounded-bento bg-[#151B18] p-5 text-white shadow-bento xl:col-span-3">
          <div className="relative z-10 max-w-[68%]">
            <div className="inline-flex items-center gap-1 rounded-full bg-[#24302A] px-2.5 py-0.5 text-[10px] font-bold text-[#C3E956]">
              <span>ObsPy + SciPy</span>
            </div>
            <h3 className="mt-2 text-[17px] font-extrabold leading-tight">
              Spectral & Filter Lab
            </h3>
            <p className="mt-1 text-[11px] leading-relaxed text-[#9BB0A5]">
              Eksplorasi FFT, Welch PSD, & komparasi sensor 00 vs 10.
            </p>
            <button
              onClick={() => onNavigate("filtering")}
              className="mt-3.5 rounded-xl bg-[#C3E956] px-3.5 py-2 text-xs font-extrabold text-[#151B18] transition hover:bg-[#D5F472]"
            >
              Atur Filter
            </button>
          </div>

          <svg
            viewBox="0 0 120 120"
            className="pointer-events-none absolute -bottom-2 -right-2 h-28 w-28 opacity-90"
            fill="none"
          >
            <circle cx="72" cy="64" r="42" fill="#222E28" />
            <path
              d="M28 68h14l6-22 9 44 9-34 7 18 6-6h16"
              stroke="#C3E956"
              strokeWidth="3.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <circle cx="57" cy="46" r="4" fill="#91EAAF" />
            <circle cx="75" cy="56" r="4" fill="#C3E956" />
          </svg>
        </div>
      </div>

      {/* ROW 2 */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="flex flex-col justify-between rounded-bento bg-white p-5 shadow-bento border border-mint-border lg:col-span-5">
          <div>
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-[16px] font-extrabold text-[#151B18]">
                  SNR Per Trace Activity
                </h3>
                <div className="mt-1 flex items-center gap-2 text-xs">
                  <span className="rounded-md bg-[#E5F7ED] px-1.5 py-0.5 text-[11px] font-bold text-[#15803D]">
                    {conclusion.mean_delta_snr >= 0 ? "+" : ""}
                    {conclusion.mean_delta_snr.toFixed(2)} dB
                  </span>
                  <span className="text-[#6B8577]">
                    rata-rata ΔSNR setelah filtering
                  </span>
                </div>
              </div>

              <select
                value={barMetric}
                onChange={(e) => setBarMetric(e.target.value as any)}
                className="rounded-full border border-mint-border bg-[#F6FBF9] px-3 py-1.5 text-xs font-bold text-[#151B18] focus:outline-none"
              >
                <option value="after">SNR After (dB)</option>
                <option value="before">SNR Before (dB)</option>
                <option value="delta">Delta SNR (dB)</option>
              </select>
            </div>

            <div className="mt-8 grid grid-cols-6 items-end gap-3 px-2 pt-8 h-52 border-b border-[#EFF6F3]">
              {snrEval.map((row, idx) => {
                const val = barValues[idx] ?? 0;
                const pctHeight = Math.max(
                  14,
                  Math.min(100, (Math.abs(val) / maxAbsVal) * 100)
                );
                const isPeak = idx === maxIdx;
                const isHovered = idx === hoveredIdx;
                const shortTrace = String(row["Trace ID"]).split(".").slice(-2).join(".");

                return (
                  <div
                    key={row["Trace ID"]}
                    onMouseEnter={() => setHoveredIdx(idx)}
                    onClick={() => onNavigate("evaluation", row["Trace ID"])}
                    className="relative flex h-full flex-col items-center justify-end pb-2 cursor-pointer"
                  >
                    {isHovered && (
                      <div className="absolute -top-9 z-20 whitespace-nowrap rounded-xl bg-[#151B18] px-2.5 py-1.5 text-[10px] font-bold text-white shadow-float">
                        <div>{val.toFixed(2)} dB</div>
                        <div className="text-[9px] font-normal text-[#C3E956]">
                          {shortTrace}
                        </div>
                      </div>
                    )}

                    <div
                      style={{ height: `${pctHeight}%` }}
                      className={`w-2.5 rounded-full transition-all duration-300 ${
                        isPeak || isHovered
                          ? "bg-[#C3E956] ring-4 ring-[#C3E956]/25"
                          : "bg-[#151B18]"
                      }`}
                    />
                  </div>
                );
              })}
            </div>

            <div className="mt-2.5 grid grid-cols-6 gap-3 px-2 text-center text-[11px] font-bold text-[#6B8577]">
              {snrEval.map((row) => (
                <div key={row["Trace ID"]} className="truncate">
                  {String(row["Trace ID"]).split(".").slice(-2).join(".")}
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="rounded-bento bg-white p-5 shadow-bento border border-mint-border lg:col-span-4">
          <div className="mb-4 flex items-center justify-between">
            <h3 className="text-[16px] font-extrabold text-[#151B18]">
              Seismic Phase Timeline
            </h3>
            <span className="text-[11px] font-bold text-[#4D7111]">
              TauP {meta.model}
            </span>
          </div>

          <div className="space-y-3">
            {scheduleItems.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.title}
                  onClick={() => onNavigate(item.tab)}
                  className="flex w-full items-center justify-between rounded-2xl border border-transparent bg-[#F8FCFA] p-3 text-left transition hover:border-mint-border hover:bg-[#EEF9D4]/45"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${item.bg}`}
                    >
                      <Icon className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="truncate text-[13px] font-bold text-[#151B18]">
                        {item.title}
                      </div>
                      <div className="truncate text-[11px] font-medium text-[#6B8577]">
                        {item.sub}
                      </div>
                    </div>
                  </div>
                  <ChevronRight className="h-4 w-4 shrink-0 text-[#7C9688]" />
                </button>
              );
            })}
          </div>
        </div>

        <div className="space-y-4 lg:col-span-3">
          <div className="rounded-bento bg-white p-4 shadow-bento border border-mint-border">
            <div className="mb-3 flex items-center justify-between">
              <span className="text-xs font-extrabold text-[#151B18]">
                {monthNames[calMonth]}, {calYear}
              </span>
              <span className="rounded-full bg-[#EEF9D4] px-2 py-0.5 text-[10px] font-bold text-[#3F6212]">
                UTC Event
              </span>
            </div>
            <div className="grid grid-cols-7 gap-1 text-center text-[10px] font-bold text-[#8BA396]">
              {["M", "T", "W", "T", "F", "S", "S"].map((d, i) => (
                <div key={i}>{d}</div>
              ))}
            </div>
            <div className="mt-1.5 grid grid-cols-7 gap-1 text-center text-[11px] font-semibold text-[#1D3527]">
              {Array.from({ length: startOffset }).map((_, i) => (
                <div key={`empty-${i}`} />
              ))}
              {calDays.map((day) => {
                const isEventDay = day === calEventDay;
                return (
                  <div
                    key={day}
                    className={`flex h-6 w-6 mx-auto items-center justify-center rounded-full ${
                      isEventDay
                        ? "bg-[#C3E956] font-extrabold text-[#151B18] shadow-sm"
                        : "hover:bg-[#F2F9F6]"
                    }`}
                  >
                    {day}
                  </div>
                );
              })}
            </div>
          </div>

          <div className="rounded-bento bg-white p-4 shadow-bento border border-mint-border">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-xs font-extrabold text-[#151B18]">
                Quality & Pipeline
              </h3>
              <button
                onClick={() => onNavigate("validation")}
                className="flex h-6 w-6 items-center justify-center rounded-full bg-[#C3E956] text-xs font-extrabold text-[#151B18]"
              >
                +
              </button>
            </div>

            <div className="space-y-2.5">
              <div className="flex items-center justify-between text-xs">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="h-4 w-4 text-[#15803D]" />
                  <span className="font-bold text-[#151B18]">Data Integrity</span>
                </div>
                <span className="rounded-full bg-[#E5F7ED] px-2.5 py-0.5 text-[10px] font-bold text-[#15803D]">
                  {validation_summary.valid_traces}/{validation_summary.total_traces} Valid
                </span>
              </div>

              <div className="flex items-center justify-between text-xs">
                <div className="flex items-center gap-2">
                  <Clock className="h-4 w-4 text-[#4D7111]" />
                  <span className="font-bold text-[#151B18]">Windowing</span>
                </div>
                <span className="rounded-full bg-[#EEF9D4] px-2.5 py-0.5 text-[10px] font-bold text-[#3F6212]">
                  {params.pre_p}s / {params.post_p}s
                </span>
              </div>

              <div className="flex items-center justify-between text-xs">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-[#0369A1]" />
                  <span className="font-bold text-[#151B18]">HF Attenuation</span>
                </div>
                <span className="rounded-full bg-[#E0F2FE] px-2.5 py-0.5 text-[10px] font-bold text-[#0369A1]">
                  {conclusion.mean_hf_reduction_db.toFixed(1)} dB
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* ROW 3 */}
      <div className="rounded-bento bg-white p-5 shadow-bento border border-mint-border">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-[16px] font-extrabold text-[#151B18]">
              Traces Under Analysis
            </h3>
            <p className="text-xs text-[#6B8577]">
              Klik kartu trace untuk membuka spektrum FFT & detail gelombang • Retensi in-band ({params.bp_fmin}–{params.bp_fmax} Hz)
            </p>
          </div>
          <button
            onClick={() => onNavigate("conclusion")}
            className="rounded-full bg-[#EEF9D4] px-3.5 py-1.5 text-xs font-bold text-[#3F6212] transition hover:bg-[#C3E956]"
          >
            Lihat Interpretasi Lengkap →
          </button>
        </div>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
          {tables.eval_psd.map((row, idx) => {
            const tid = row["Trace ID"];
            const retPct = Math.min(100, Math.max(0, Number(row["In-Band Retention (%)"] ?? 0)));
            const corrRow = tables.correlation[idx] || {};
            const fftRow =
              tables.fft.find(
                (f) => f["Trace ID"] === tid && f["Segment"] === "After P"
              ) || {};
            const radius = 16;
            const circ = 2 * Math.PI * radius;
            const offset = circ - (retPct / 100) * circ;

            return (
              <div
                key={tid}
                onClick={() => onNavigate("fft", tid)}
                className="flex cursor-pointer items-center justify-between rounded-2xl border border-[#EAF3EF] bg-[#FAFDFC] p-3.5 transition hover:border-[#C3E956] hover:bg-white"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EEF9D4] text-xs font-extrabold text-[#3F6212]">
                    {tid.slice(-3)}
                  </div>
                  <div className="min-w-0">
                    <div className="truncate text-[13px] font-extrabold text-[#151B18]">
                      {tid}
                    </div>
                    <div className="text-[11px] font-medium text-[#6B8577]">
                      Dom: {fftRow["Dominant Freq (Hz)"] ?? "-"} Hz • r ={" "}
                      {corrRow["Pearson r (After P)"] ?? "-"}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <div className="relative h-10 w-10">
                    <svg className="h-10 w-10 -rotate-90" viewBox="0 0 40 40">
                      <circle
                        cx="20"
                        cy="20"
                        r={radius}
                        stroke="#E3EFEA"
                        strokeWidth="3.5"
                        fill="transparent"
                      />
                      <circle
                        cx="20"
                        cy="20"
                        r={radius}
                        stroke="#4D7111"
                        strokeWidth="3.5"
                        strokeDasharray={circ}
                        strokeDashoffset={offset}
                        strokeLinecap="round"
                        fill="transparent"
                      />
                    </svg>
                  </div>
                  <span className="text-xs font-extrabold text-[#151B18]">
                    {retPct.toFixed(0)}%
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
