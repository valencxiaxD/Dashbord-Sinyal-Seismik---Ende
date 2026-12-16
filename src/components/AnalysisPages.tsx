"use client";

import React, { useState } from "react";
import { Upload, Globe, Play, Cpu, CheckCircle2, AlertTriangle, RefreshCw } from "lucide-react";
import {
  AnalysisParams,
  AnalysisResponse,
  SensorComparisonResponse,
} from "@/types/seismic";
import PlotlyChart from "./PlotlyChart";
import DataTable from "./DataTable";

interface AnalysisPagesProps {
  activeTab: string;
  data: AnalysisResponse;
  params: AnalysisParams;
  selectedTrace: string;
  onSelectTrace: (tid: string) => void;
  onUpdateParams: (patch: Partial<AnalysisParams>) => void;
  onRunAnalysis: (override?: Partial<AnalysisParams>) => void;
  onUploadFile: (file: File) => void;
  loading: boolean;
  sensorComp: SensorComparisonResponse | null;
  sensorLoading: boolean;
  onRunSensorComp: () => void;
}

export default function AnalysisPages({
  activeTab,
  data,
  params,
  selectedTrace,
  onSelectTrace,
  onUpdateParams,
  onRunAnalysis,
  onUploadFile,
  loading,
  sensorComp,
  sensorLoading,
  onRunSensorComp,
}: AnalysisPagesProps) {
  const traceIds = Object.keys(data.series);
  const [norm100, setNorm100] = useState<boolean>(false);
  const [evalSubTab, setEvalSubTab] = useState<"fft" | "snr" | "psd" | "psd_plot" | "ret">("fft");
  const [compBand, setCompBand] = useState<string>("Earthquake Band (0.05-2 Hz)");
  const [compAxis, setCompAxis] = useState<string>("Z");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);

  const activeTid = traceIds.includes(selectedTrace) ? selectedTrace : traceIds[0];
  const curSeries = data.series[activeTid];

  const TraceSelector = () => (
    <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-white p-3.5 shadow-bento border border-mint-border">
      <div className="flex flex-wrap items-center gap-1.5">
        {traceIds.map((tid) => (
          <button
            key={tid}
            onClick={() => onSelectTrace(tid)}
            className={`rounded-xl px-3 py-1.5 text-xs font-bold transition ${
              activeTid === tid
                ? "bg-[#151B18] text-[#C3E956] shadow-sm"
                : "bg-[#F3FAF7] text-[#355443] hover:bg-[#EEF9D4]"
            }`}
          >
            {tid}
          </button>
        ))}
      </div>
      <div className="text-xs font-semibold text-[#5B7366]">
        Active Trace: <span className="font-extrabold text-[#151B18]">{activeTid}</span>
      </div>
    </div>
  );

  // 2. DATA ACQUISITION
  if (activeTab === "acquisition") {
    return (
      <div className="space-y-5">
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
          <div className="rounded-bento bg-white p-5 shadow-bento border border-mint-border">
            <span className="rounded-full bg-[#EEF9D4] px-2.5 py-1 text-[11px] font-bold text-[#3F6212]">
              Sumber 1 • Lokal Default
            </span>
            <h3 className="mt-3 text-base font-extrabold text-[#151B18]">
              data/ende_signal_seismic.miniseed
            </h3>
            <p className="mt-1 text-xs text-[#5B7366]">
              Dataset rekaman gempa Ende stasiun II.KAPI (6 trace: lokasi 00 & 10, channel BH1/BH2/BHZ).
            </p>
            <button
              onClick={() => onRunAnalysis({ source_mode: "local" })}
              disabled={loading}
              className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#151B18] py-2.5 text-xs font-bold text-[#C3E956] transition hover:bg-[#232D28] disabled:opacity-60"
            >
              <Play className="h-3.5 w-3.5" />
              {loading ? "Memuat Dataset..." : "Muat Dataset Lokal Default"}
            </button>
          </div>

          <div className="rounded-bento bg-white p-5 shadow-bento border border-mint-border">
            <span className="rounded-full bg-[#E5F7ED] px-2.5 py-1 text-[11px] font-bold text-[#15803D]">
              Sumber 2 • Upload File
            </span>
            <h3 className="mt-3 text-base font-extrabold text-[#151B18]">
              Unggah File MiniSEED (.mseed)
            </h3>
            <input
              type="file"
              accept=".miniseed,.mseed,.msd"
              onChange={(e) => setSelectedFile(e.target.files?.[0] || null)}
              className="mt-3 block w-full text-xs text-[#355443] file:mr-3 file:rounded-full file:border-0 file:bg-[#EEF9D4] file:px-3 file:py-1.5 file:text-xs file:font-bold file:text-[#3F6212] cursor-pointer"
            />
            <div className="mt-1.5 truncate text-[11px] text-[#6B8577]">
              {selectedFile ? `Terpilih: ${selectedFile.name}` : "Pilih file .miniseed / .mseed"}
            </div>
            <button
              onClick={() => selectedFile && onUploadFile(selectedFile)}
              disabled={!selectedFile || loading}
              className="mt-2.5 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#4D7111] py-2.5 text-xs font-bold text-white transition hover:bg-[#3B590B] disabled:opacity-50"
            >
              <Upload className="h-3.5 w-3.5" />
              {loading ? "Memproses File..." : "Proses File Unggahan"}
            </button>
          </div>

          <div className="rounded-bento bg-white p-5 shadow-bento border border-mint-border">
            <span className="rounded-full bg-[#E0F2FE] px-2.5 py-1 text-[11px] font-bold text-[#0369A1]">
              Sumber 3 • EarthScope FDSN
            </span>
            <h3 className="mt-3 text-base font-extrabold text-[#151B18]">
              Unduh Langsung via ObsPy Client
            </h3>
            <div className="mt-2 grid grid-cols-3 gap-2 text-xs">
              <input
                value={params.network}
                onChange={(e) => onUpdateParams({ network: e.target.value })}
                placeholder="Net (II)"
                className="rounded-xl border border-mint-border bg-[#F6FBF9] px-2.5 py-1.5 font-bold"
              />
              <input
                value={params.station}
                onChange={(e) => onUpdateParams({ station: e.target.value })}
                placeholder="Sta (KAPI)"
                className="rounded-xl border border-mint-border bg-[#F6FBF9] px-2.5 py-1.5 font-bold"
              />
              <input
                value={params.channel}
                onChange={(e) => onUpdateParams({ channel: e.target.value })}
                placeholder="Cha (BH?)"
                className="rounded-xl border border-mint-border bg-[#F6FBF9] px-2.5 py-1.5 font-bold"
              />
            </div>
            <button
              onClick={() => onRunAnalysis({ source_mode: "fdsn" })}
              disabled={loading}
              className="mt-3 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#C3E956] py-2.5 text-xs font-extrabold text-[#151B18] transition hover:bg-[#D5F472] disabled:opacity-60"
            >
              <Globe className="h-3.5 w-3.5" />
              {loading ? "Mengunduh dari EarthScope..." : "Fetch dari EarthScope"}
            </button>
          </div>
        </div>

        <div className="rounded-bento bg-[#151B18] p-4 text-xs text-[#C3E956]">
          <div className="mb-1.5 font-bold uppercase tracking-wider text-white">
            Log Akuisisi Data ({data.meta.source})
          </div>
          {data.logs.map((lg, i) => (
            <div key={i} className="font-mono text-[11px] text-[#9BB0A5]">
              • {lg}
            </div>
          ))}
        </div>

        <PlotlyChart
          title="Multi-Trace Raw Seismogram Overview"
          subtitle="Seluruh trace yang dimuat (waktu relatif terhadap P arrival, t = 0 s)"
          height={420}
          data={traceIds.map((tid, idx) => {
            const palette = ["#1F4B2C", "#4D7111", "#0D9488", "#2B6CB0", "#D97706", "#7C3AED"];
            return {
              x: data.series[tid].full.t,
              y: data.series[tid].full.raw,
              type: "scatter",
              mode: "lines",
              name: tid,
              line: { width: 1.1, color: palette[idx % palette.length] },
            };
          })}
          layout={{
            xaxis: { title: "Waktu Relatif terhadap Tiba P (s)" },
            yaxis: { title: "Amplitudo (counts)" },
            shapes: [
              {
                type: "line",
                x0: 0,
                x1: 0,
                y0: 0,
                y1: 1,
                xref: "x",
                yref: "paper",
                line: { color: "#DC2626", width: 1.5, dash: "dash" },
              },
            ],
          }}
        />
      </div>
    );
  }

  // 3. DATA UNDERSTANDING
  if (activeTab === "understanding") {
    return (
      <div className="space-y-5">
        <div className="rounded-bento bg-white p-5 shadow-bento border border-mint-border">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-[15px] font-extrabold text-[#151B18]">
                Parameter Hiposenter & Origin Time (TauP {data.meta.model})
              </h3>
              <p className="text-xs text-[#6B8577]">
                Ubah parameter sumber gempa untuk menghitung ulang jarak episenter dan waktu tiba gelombang P & S
              </p>
            </div>
            <button
              onClick={() => onRunAnalysis({ source_mode: "current" })}
              disabled={loading}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#C3E956] px-4 py-2 text-xs font-extrabold text-[#151B18] shadow-sm transition hover:bg-[#D5F472] disabled:opacity-60"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
              {loading ? "Menghitung..." : "Hitung Ulang TauP & Metadata"}
            </button>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-6 text-xs">
            <div>
              <label className="font-bold text-[#355443]">Event Name</label>
              <input
                type="text"
                value={params.event_name}
                onChange={(e) => onUpdateParams({ event_name: e.target.value })}
                className="mt-1 w-full rounded-xl border border-mint-border bg-[#F6FBF9] px-3 py-2 font-bold"
              />
            </div>
            <div>
              <label className="font-bold text-[#355443]">Magnitude (M)</label>
              <input
                type="number"
                step="0.1"
                value={params.event_mag}
                onChange={(e) => onUpdateParams({ event_mag: Number(e.target.value) })}
                className="mt-1 w-full rounded-xl border border-mint-border bg-[#F6FBF9] px-3 py-2 font-bold"
              />
            </div>
            <div>
              <label className="font-bold text-[#355443]">Origin Time (UTC)</label>
              <input
                type="text"
                value={params.origin_time}
                onChange={(e) => onUpdateParams({ origin_time: e.target.value })}
                className="mt-1 w-full rounded-xl border border-mint-border bg-[#F6FBF9] px-3 py-2 font-mono font-bold"
              />
            </div>
            <div>
              <label className="font-bold text-[#355443]">Event Latitude (°)</label>
              <input
                type="number"
                step="0.0001"
                value={params.event_lat}
                onChange={(e) => onUpdateParams({ event_lat: Number(e.target.value) })}
                className="mt-1 w-full rounded-xl border border-mint-border bg-[#F6FBF9] px-3 py-2 font-bold"
              />
            </div>
            <div>
              <label className="font-bold text-[#355443]">Event Longitude (°)</label>
              <input
                type="number"
                step="0.0001"
                value={params.event_lon}
                onChange={(e) => onUpdateParams({ event_lon: Number(e.target.value) })}
                className="mt-1 w-full rounded-xl border border-mint-border bg-[#F6FBF9] px-3 py-2 font-bold"
              />
            </div>
            <div>
              <label className="font-bold text-[#355443]">Kedalaman (km)</label>
              <input
                type="number"
                step="1"
                min="0"
                value={params.event_depth}
                onChange={(e) => onUpdateParams({ event_depth: Number(e.target.value) })}
                className="mt-1 w-full rounded-xl border border-mint-border bg-[#F6FBF9] px-3 py-2 font-bold"
              />
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
          {[
            { k: "Origin Time (UTC)", v: data.meta.origin_time },
            { k: "Koordinat Episenter", v: `${data.meta.event_lat}°, ${data.meta.event_lon}°` },
            { k: "Jarak Episenter", v: `${data.meta.distance_km} km (${data.meta.distance_deg}°)` },
            { k: "Tiba P & S (TauP)", v: `P: +${data.meta.p_travel_time}s | S: +${data.meta.s_travel_time ?? "-"}s` },
          ].map((c) => (
            <div key={c.k} className="rounded-bento bg-white p-4 shadow-bento border border-mint-border">
              <div className="text-[11px] font-semibold text-[#6B8577]">{c.k}</div>
              <div className="mt-1 text-sm font-extrabold text-[#151B18]">{c.v}</div>
            </div>
          ))}
        </div>

        <DataTable
          title="Inventaris Lengkap Trace Seismik"
          subtitle="Metadata channel, koordinat waktu UTC, sampling rate, frekuensi Nyquist, dan selisih waktu relatif terhadap tiba gelombang P"
          rows={data.tables.inventory}
          csvFilename="trace_inventory.csv"
        />

        <TraceSelector />
        {curSeries && (
          <PlotlyChart
            title={`Waveform dengan Penanda Tiba Gelombang P & S • ${activeTid}`}
            subtitle={`P Arrival = 0.00 s | S Arrival = +${data.meta.sp_diff ?? "-"} s`}
            data={[
              {
                x: curSeries.full.t,
                y: curSeries.full.raw,
                type: "scatter",
                mode: "lines",
                name: "Raw Waveform",
                line: { color: "#1F4B2C", width: 1.2 },
              },
            ]}
            layout={{
              xaxis: { title: "Waktu Relatif terhadap P Arrival (s)" },
              yaxis: { title: "Amplitudo (counts)" },
              shapes: [
                {
                  type: "line",
                  x0: 0,
                  x1: 0,
                  y0: 0,
                  y1: 1,
                  yref: "paper",
                  line: { color: "#DC2626", width: 1.8, dash: "dash" },
                },
                ...(data.meta.sp_diff
                  ? [
                      {
                        type: "line",
                        x0: data.meta.sp_diff,
                        x1: data.meta.sp_diff,
                        y0: 0,
                        y1: 1,
                        yref: "paper",
                        line: { color: "#D97706", width: 1.8, dash: "dot" },
                      },
                    ]
                  : []),
              ],
            }}
          />
        )}
      </div>
    );
  }

  // 4. DATA VALIDATION
  if (activeTab === "validation") {
    const vs = data.validation_summary;
    return (
      <div className="space-y-5">
        <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
          <div className="rounded-bento bg-white p-4 shadow-bento border border-mint-border">
            <div className="text-xs text-[#6B8577]">Status Keseluruhan</div>
            <div className="mt-1 text-lg font-extrabold text-[#15803D]">{vs.overall_status}</div>
          </div>
          <div className="rounded-bento bg-white p-4 shadow-bento border border-mint-border">
            <div className="text-xs text-[#6B8577]">Trace Valid</div>
            <div className="mt-1 text-lg font-extrabold text-[#151B18]">
              {vs.valid_traces} / {vs.total_traces}
            </div>
          </div>
          <div className="rounded-bento bg-white p-4 shadow-bento border border-mint-border">
            <div className="text-xs text-[#6B8577]">Total Masalah Kritis</div>
            <div className="mt-1 text-lg font-extrabold text-[#151B18]">{vs.total_critical_issues}</div>
          </div>
          <div className="rounded-bento bg-white p-4 shadow-bento border border-mint-border">
            <div className="text-xs text-[#6B8577]">Spike Pra-P (&gt;10 MAD)</div>
            <div className="mt-1 text-lg font-extrabold text-[#4D7111]">{vs.total_spikes}</div>
          </div>
        </div>

        <DataTable
          title="Audit Validasi Integritas Sinyal Seismik"
          subtitle="Pemeriksaan aktual Missing, NaN, Inf, Gaps, Clipping, Duplicate, Run Konstan, Spike MAD, All-Zero, Sampling Rate, dan Konsistensi Durasi"
          rows={data.tables.validation}
          csvFilename="data_validation.csv"
        />
      </div>
    );
  }

  // 5. SIGNAL SEGMENTATION
  if (activeTab === "segmentation") {
    return (
      <div className="space-y-5">
        <div className="rounded-bento bg-white p-5 shadow-bento border border-mint-border">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-[15px] font-extrabold text-[#151B18]">
                  Pengaturan Jendela Segmentasi Pra-P & Pasca-P
                </h3>
                <span className="rounded-full bg-[#EEF9D4] px-2.5 py-0.5 text-[11px] font-bold text-[#3F6212]">
                  Aktif: {data.params.pre_p}s / {data.params.post_p}s
                </span>
              </div>
              <p className="mt-0.5 text-xs text-[#6B8577]">
                Atur panjang jendela noise sebelum tiba P (PRE_P) dan jendela sinyal gempa setelah tiba P (POST_P)
              </p>
            </div>
            <button
              onClick={() => onRunAnalysis({ source_mode: "current" })}
              disabled={loading}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#C3E956] px-4 py-2 text-xs font-extrabold text-[#151B18] shadow-sm transition hover:bg-[#D5F472] disabled:opacity-60"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
              {loading ? "Memproses..." : "Terapkan Segmentasi"}
            </button>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
            <div className="rounded-2xl bg-[#F6FBF9] p-3.5 border border-mint-border">
              <div className="flex items-center justify-between text-xs font-bold text-[#151B18]">
                <span>Durasi Noise Pra-P (PRE_P)</span>
                <div className="flex items-center gap-1.5">
                  <input
                    type="number"
                    min={10}
                    max={120}
                    step={5}
                    value={params.pre_p}
                    onChange={(e) => onUpdateParams({ pre_p: Number(e.target.value) })}
                    className="w-20 rounded-lg border border-mint-border bg-white px-2 py-1 text-right font-extrabold"
                  />
                  <span>detik</span>
                </div>
              </div>
              <input
                type="range"
                min={10}
                max={120}
                step={5}
                value={params.pre_p}
                onChange={(e) => onUpdateParams({ pre_p: Number(e.target.value) })}
                className="mt-2.5 w-full accent-[#4D7111] cursor-pointer"
              />
            </div>

            <div className="rounded-2xl bg-[#F6FBF9] p-3.5 border border-mint-border">
              <div className="flex items-center justify-between text-xs font-bold text-[#151B18]">
                <span>Durasi Sinyal Pasca-P (POST_P)</span>
                <div className="flex items-center gap-1.5">
                  <input
                    type="number"
                    min={60}
                    max={600}
                    step={30}
                    value={params.post_p}
                    onChange={(e) => onUpdateParams({ post_p: Number(e.target.value) })}
                    className="w-20 rounded-lg border border-mint-border bg-white px-2 py-1 text-right font-extrabold"
                  />
                  <span>detik</span>
                </div>
              </div>
              <input
                type="range"
                min={60}
                max={600}
                step={30}
                value={params.post_p}
                onChange={(e) => onUpdateParams({ post_p: Number(e.target.value) })}
                className="mt-2.5 w-full accent-[#4D7111] cursor-pointer"
              />
            </div>
          </div>
        </div>

        <DataTable
          title="Tabel Pembagian Segmen Before P vs After P"
          subtitle="Pemotongan berbasis indeks sampel tiba gelombang P (idx_p)"
          rows={data.tables.segmentation}
          csvFilename="signal_segmentation.csv"
        />

        <TraceSelector />
        {curSeries && (
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            <PlotlyChart
              title={`Segmen Before P (Noise) • ${activeTid}`}
              subtitle={`Rekaman pra-event (${data.params.pre_p} detik sebelum tiba gelombang P)`}
              height={300}
              data={[
                {
                  x: curSeries.before.t,
                  y: curSeries.before.raw,
                  type: "scatter",
                  mode: "lines",
                  name: "Before P",
                  line: { color: "#0D9488", width: 1.3 },
                },
              ]}
              layout={{ xaxis: { title: "Waktu Relatif P (s)" }, yaxis: { title: "Counts" } }}
            />
            <PlotlyChart
              title={`Segmen After P (Sinyal Gempa) • ${activeTid}`}
              subtitle={`Rekaman pasca-tiba gelombang P (hingga +${data.params.post_p} detik)`}
              height={300}
              data={[
                {
                  x: curSeries.after.t,
                  y: curSeries.after.raw,
                  type: "scatter",
                  mode: "lines",
                  name: "After P",
                  line: { color: "#1F4B2C", width: 1.2 },
                },
              ]}
              layout={{ xaxis: { title: "Waktu Relatif P (s)" }, yaxis: { title: "Counts" } }}
            />
          </div>
        )}
      </div>
    );
  }

  // 6. SIGNAL PREPROCESSING
  if (activeTab === "preprocessing") {
    return (
      <div className="space-y-5">
        <div className="rounded-bento bg-white p-5 shadow-bento border border-mint-border">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-[15px] font-extrabold text-[#151B18]">
                  Hann Taper Percentage: {(params.taper_pct * 100).toFixed(1)}%
                </h3>
                <span className="rounded-full bg-[#EEF9D4] px-2.5 py-0.5 text-[11px] font-bold text-[#3F6212]">
                  Aktif di Server: {(data.params.taper_pct * 100).toFixed(1)}%
                </span>
              </div>
              <p className="mt-0.5 text-xs text-[#6B8577]">
                Demeaning → Linear Detrending → Hann Cosine Tapering pada kedua ujung rekaman
              </p>
            </div>
            <div className="flex items-center gap-3">
              <input
                type="range"
                min={0.01}
                max={0.25}
                step={0.01}
                value={params.taper_pct}
                onChange={(e) => onUpdateParams({ taper_pct: Number(e.target.value) })}
                className="w-40 accent-[#4D7111] cursor-pointer"
              />
              <input
                type="number"
                min={1}
                max={25}
                step={1}
                value={Math.round(params.taper_pct * 100)}
                onChange={(e) =>
                  onUpdateParams({
                    taper_pct: Math.min(0.25, Math.max(0.01, Number(e.target.value) / 100)),
                  })
                }
                className="w-16 rounded-xl border border-mint-border bg-[#F6FBF9] px-2 py-1.5 text-right text-xs font-extrabold"
              />
              <span className="text-xs font-bold text-[#355443]">%</span>
              <button
                onClick={() => onRunAnalysis({ source_mode: "current" })}
                disabled={loading}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#C3E956] px-4 py-2 text-xs font-extrabold text-[#151B18] shadow-sm transition hover:bg-[#D5F472] disabled:opacity-60"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
                {loading ? "Memproses..." : "Update Preprocessing"}
              </button>
            </div>
          </div>
        </div>

        <TraceSelector />
        {curSeries && (
          <div className="space-y-5">
            <PlotlyChart
              title={`Perbandingan Raw vs Demean+Detrend vs Hann Tapered • ${activeTid}`}
              subtitle="Menghilangkan DC offset, tren linear, dan diskontinuitas tepi sebelum FFT/filtering"
              height={370}
              data={[
                {
                  x: curSeries.full.t,
                  y: curSeries.full.raw,
                  type: "scatter",
                  mode: "lines",
                  name: "1. Raw",
                  line: { color: "#94A3B8", width: 1.0 },
                },
                {
                  x: curSeries.full.t,
                  y: curSeries.full.detrended,
                  type: "scatter",
                  mode: "lines",
                  name: "2. Demean + Linear Detrend",
                  line: { color: "#0D9488", width: 1.2 },
                },
                {
                  x: curSeries.full.t,
                  y: curSeries.full.tapered,
                  type: "scatter",
                  mode: "lines",
                  name: `3. Hann Tapered (${(data.params.taper_pct * 100).toFixed(0)}%)`,
                  line: { color: "#4D7111", width: 1.3 },
                },
              ]}
              layout={{
                xaxis: { title: "Waktu Relatif terhadap P (s)" },
                yaxis: { title: "Amplitudo (counts)" },
              }}
            />

            <PlotlyChart
              title={`Zoom Ujung Awal Rekaman (Taper Window) • ${activeTid}`}
              subtitle="Memperlihatkan efek peredaman halus (cosine taper) menuju nol di tepi rekaman"
              height={290}
              data={[
                {
                  x: curSeries.full.t.slice(0, 260),
                  y: curSeries.full.detrended.slice(0, 260),
                  type: "scatter",
                  mode: "lines",
                  name: "Demean + Detrend (Tanpa Taper)",
                  line: { color: "#94A3B8", width: 1.3, dash: "dot" },
                },
                {
                  x: curSeries.full.t.slice(0, 260),
                  y: curSeries.full.tapered.slice(0, 260),
                  type: "scatter",
                  mode: "lines",
                  name: `Hann Tapered (${(data.params.taper_pct * 100).toFixed(0)}%)`,
                  line: { color: "#4D7111", width: 1.6 },
                },
              ]}
              layout={{
                xaxis: { title: "Waktu Relatif terhadap P (s)" },
                yaxis: { title: "Amplitudo (counts)" },
              }}
            />
          </div>
        )}
      </div>
    );
  }

  // 7. SIGNAL CHARACTERISTICS
  if (activeTab === "characteristics") {
    const befRows = data.tables.time_domain.filter((r) => r.Segment === "Before P");
    const aftRows = data.tables.time_domain.filter((r) => r.Segment === "After P");
    return (
      <div className="space-y-5">
        <PlotlyChart
          title="Perbandingan RMS Domain Waktu: Before P vs After P"
          subtitle="Peningkatan energi amplitudo saat kedatangan gelombang seismik gempa Ende"
          height={330}
          data={[
            {
              x: befRows.map((r) => r["Trace ID"]),
              y: befRows.map((r) => r.RMS),
              type: "bar",
              name: "RMS Before P (Noise)",
              marker: { color: "#91EAAF" },
            },
            {
              x: aftRows.map((r) => r["Trace ID"]),
              y: aftRows.map((r) => r.RMS),
              type: "bar",
              name: "RMS After P (Signal)",
              marker: { color: "#1F4B2C" },
            },
          ]}
          layout={{
            barmode: "group",
            yaxis: { title: "RMS Amplitudo (counts)", type: "log" },
          }}
        />

        <DataTable
          title="Karakteristik Statistik Domain Waktu (Full, Before P, After P)"
          subtitle="Mean, Standar Deviasi, RMS, Minimum, Maksimum, dan Peak-to-Peak"
          rows={data.tables.time_domain}
          csvFilename="time_domain_characteristics.csv"
        />
      </div>
    );
  }

  // 8. FFT ANALYSIS
  if (activeTab === "fft") {
    const fftAft = data.tables.fft.filter((r) => r.Segment === "After P");
    return (
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-bento bg-white p-4 shadow-bento border border-mint-border">
          <div>
            <div className="text-xs font-bold text-[#151B18]">
              Batas Frekuensi Bawah Analisis Spektral (F_MIN): {params.f_min_analysis} Hz
            </div>
            <div className="text-[11px] text-[#6B8577]">
              Menghindari drift periode sangat panjang saat menghitung frekuensi dominan & centroid
            </div>
          </div>
          <div className="flex items-center gap-2.5">
            <input
              type="number"
              step="0.01"
              min="0.01"
              max="2.0"
              value={params.f_min_analysis}
              onChange={(e) => onUpdateParams({ f_min_analysis: Number(e.target.value) })}
              className="w-24 rounded-xl border border-mint-border bg-[#F6FBF9] px-3 py-1.5 text-xs font-extrabold"
            />
            <button
              onClick={() => onRunAnalysis({ source_mode: "current" })}
              disabled={loading}
              className="rounded-xl bg-[#C3E956] px-4 py-2 text-xs font-extrabold text-[#151B18] transition hover:bg-[#D5F472] disabled:opacity-60"
            >
              {loading ? "Memproses..." : "Update Analisis FFT"}
            </button>
          </div>
        </div>

        <TraceSelector />
        {curSeries && (
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            <PlotlyChart
              title={`Spektrum FFT (Skala Linear) • ${activeTid}`}
              subtitle="One-sided amplitude spectrum (0.05 – 2.0 Hz fokus energi gempa)"
              height={340}
              data={[
                {
                  x: curSeries.fft.f_before,
                  y: curSeries.fft.amp_before,
                  type: "scatter",
                  mode: "lines",
                  name: "Before P",
                  line: { color: "#0D9488", width: 1.3 },
                },
                {
                  x: curSeries.fft.f_after,
                  y: curSeries.fft.amp_after,
                  type: "scatter",
                  mode: "lines",
                  name: "After P",
                  line: { color: "#1F4B2C", width: 1.4 },
                },
              ]}
              layout={{
                xaxis: { title: "Frekuensi (Hz)", range: [0.05, 2.0] },
                yaxis: { title: "Amplitudo Spektral (counts)" },
              }}
            />

            <PlotlyChart
              title={`Spektrum FFT (Skala Log-Log) • ${activeTid}`}
              subtitle="Distribusi spektral hingga frekuensi Nyquist (20 Hz)"
              height={340}
              data={[
                {
                  x: curSeries.fft.f_before,
                  y: curSeries.fft.amp_before,
                  type: "scatter",
                  mode: "lines",
                  name: "Before P",
                  line: { color: "#0D9488", width: 1.3 },
                },
                {
                  x: curSeries.fft.f_after,
                  y: curSeries.fft.amp_after,
                  type: "scatter",
                  mode: "lines",
                  name: "After P",
                  line: { color: "#4D7111", width: 1.4 },
                },
              ]}
              layout={{
                xaxis: { title: "Frekuensi (Hz)", type: "log" },
                yaxis: { title: "Amplitudo (counts)", type: "log" },
              }}
            />
          </div>
        )}

        <PlotlyChart
          title="Frekuensi Dominan After P per Trace"
          height={290}
          data={[
            {
              x: fftAft.map((r) => r["Trace ID"]),
              y: fftAft.map((r) => r["Dominant Freq (Hz)"]),
              type: "bar",
              marker: { color: "#4D7111" },
              name: "Dominant Freq (Hz)",
            },
          ]}
          layout={{ yaxis: { title: "Frekuensi Dominan (Hz)" } }}
        />

        <DataTable
          title="Tabel Karakteristik Spektrum FFT"
          subtitle="Resolusi frekuensi Δf, komponen DC, frekuensi dominan, amplitudo puncak, centroid, dan bandwidth"
          rows={data.tables.fft}
          csvFilename="fft_characteristics.csv"
        />
      </div>
    );
  }

  // 9. PSD ANALYSIS
  if (activeTab === "psd") {
    const aftBands = data.tables.psd_bands.filter((r) => r.Segment === "After P");
    const suffix = norm100 ? " Norm (%)" : " (%)";
    const bandKeys = ["0.05-0.5 Hz", "0.5-2 Hz", "2-5 Hz", "5-20 Hz"];
    const bandColors = ["#1F4B2C", "#4D7111", "#91EAAF", "#D97706"];

    return (
      <div className="space-y-5">
        <div className="rounded-bento bg-white p-5 shadow-bento border border-mint-border">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-[15px] font-extrabold text-[#151B18]">
                Parameter Estimasi Welch PSD
              </h3>
              <p className="text-xs text-[#6B8577]">
                Aktif: Window {data.params.welch_seg_sec}s • Overlap {(data.params.welch_overlap * 100).toFixed(0)}% • F_MIN {data.params.f_min_analysis} Hz
              </p>
            </div>
            <button
              onClick={() => onRunAnalysis({ source_mode: "current" })}
              disabled={loading}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#C3E956] px-4 py-2 text-xs font-extrabold text-[#151B18] transition hover:bg-[#D5F472] disabled:opacity-60"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
              {loading ? "Menghitung..." : "Update Parameter PSD"}
            </button>
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3 text-xs">
            <div>
              <label className="font-bold text-[#355443]">Welch Window (detik)</label>
              <input
                type="number"
                step="5"
                min="5"
                max="120"
                value={params.welch_seg_sec}
                onChange={(e) => onUpdateParams({ welch_seg_sec: Number(e.target.value) })}
                className="mt-1 w-full rounded-xl border border-mint-border bg-[#F6FBF9] px-3 py-2 font-bold"
              />
            </div>
            <div>
              <label className="font-bold text-[#355443]">Overlap (0.1 – 0.9)</label>
              <input
                type="number"
                step="0.05"
                min="0.1"
                max="0.9"
                value={params.welch_overlap}
                onChange={(e) => onUpdateParams({ welch_overlap: Number(e.target.value) })}
                className="mt-1 w-full rounded-xl border border-mint-border bg-[#F6FBF9] px-3 py-2 font-bold"
              />
            </div>
            <div>
              <label className="font-bold text-[#355443]">F_MIN Analisis (Hz)</label>
              <input
                type="number"
                step="0.01"
                min="0.01"
                max="2.0"
                value={params.f_min_analysis}
                onChange={(e) => onUpdateParams({ f_min_analysis: Number(e.target.value) })}
                className="mt-1 w-full rounded-xl border border-mint-border bg-[#F6FBF9] px-3 py-2 font-bold"
              />
            </div>
          </div>
        </div>

        <TraceSelector />
        {curSeries && (
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            <PlotlyChart
              title={`Welch PSD (dB rel. 1 counts²/Hz) • ${activeTid}`}
              subtitle={`Window Hann ${data.params.welch_seg_sec}s, overlap ${(data.params.welch_overlap * 100).toFixed(0)}%`}
              height={340}
              data={[
                {
                  x: curSeries.psd.f,
                  y: curSeries.psd.before_db,
                  type: "scatter",
                  mode: "lines",
                  name: "Before P (dB)",
                  line: { color: "#0D9488", width: 1.4 },
                },
                {
                  x: curSeries.psd.f,
                  y: curSeries.psd.after_db,
                  type: "scatter",
                  mode: "lines",
                  name: "After P (dB)",
                  line: { color: "#1F4B2C", width: 1.5 },
                },
              ]}
              layout={{
                xaxis: { title: "Frekuensi (Hz)", type: "log" },
                yaxis: { title: "PSD (dB)" },
              }}
            />

            <PlotlyChart
              title={`Welch PSD (Log-Log Linear Density) • ${activeTid}`}
              subtitle="Perbandingan densitas daya spektral Before P vs After P"
              height={340}
              data={[
                {
                  x: curSeries.psd.f,
                  y: curSeries.psd.before_lin,
                  type: "scatter",
                  mode: "lines",
                  name: "Before P",
                  line: { color: "#0D9488", width: 1.4 },
                },
                {
                  x: curSeries.psd.f,
                  y: curSeries.psd.after_lin,
                  type: "scatter",
                  mode: "lines",
                  name: "After P",
                  line: { color: "#4D7111", width: 1.5 },
                },
              ]}
              layout={{
                xaxis: { title: "Frekuensi (Hz)", type: "log" },
                yaxis: { title: "PSD (counts²/Hz)", type: "log" },
              }}
            />
          </div>
        )}

        <PlotlyChart
          title="Distribusi Daya 4 Pita Frekuensi (After P)"
          subtitle="Proporsi energi seismik pada 0.05–0.5 Hz, 0.5–2 Hz, 2–5 Hz, dan 5–20 Hz"
          height={330}
          rightSlot={
            <label className="flex items-center gap-2 text-xs font-bold text-[#1F4B2C] cursor-pointer">
              <input
                type="checkbox"
                checked={norm100}
                onChange={(e) => setNorm100(e.target.checked)}
                className="accent-[#4D7111]"
              />
              Normalisasi 100%
            </label>
          }
          data={bandKeys.map((bk, i) => ({
            x: aftBands.map((r) => r["Trace ID"]),
            y: aftBands.map((r) => r[`${bk}${suffix}`]),
            type: "bar",
            name: bk,
            marker: { color: bandColors[i] },
          }))}
          layout={{
            barmode: "stack",
            yaxis: { title: "Proporsi Daya (%)" },
          }}
        />

        <DataTable
          title="Tabel Karakteristik Welch PSD & Validasi Teorema Parseval"
          subtitle="Total Spectral Power dibandingkan dengan Signal Variance (Rasio P/Var ≈ 1)"
          rows={data.tables.psd_summary}
          csvFilename="psd_characteristics.csv"
        />
      </div>
    );
  }

  // 10. NOISE IDENTIFICATION & SNR
  if (activeTab === "noise_snr") {
    return (
      <div className="space-y-5">
        <TraceSelector />
        {curSeries && (
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            <PlotlyChart
              title={`Kurva SNR Spektral vs Frekuensi • ${activeTid}`}
              subtitle="Rasio daya After-P terhadap Before-P (dB) pada setiap frekuensi"
              height={340}
              data={[
                {
                  x: curSeries.snr_curve.f,
                  y: curSeries.snr_curve.snr_db,
                  type: "scatter",
                  mode: "lines",
                  name: "SNR(f) dB",
                  line: { color: "#1F4B2C", width: 1.5 },
                },
              ]}
              layout={{
                xaxis: { title: "Frekuensi (Hz)", type: "log" },
                yaxis: { title: "SNR (dB)" },
                shapes: [
                  {
                    type: "line",
                    x0: 0.05,
                    x1: 20,
                    y0: 0,
                    y1: 0,
                    line: { color: "#DC2626", width: 1.2, dash: "dash" },
                  },
                ],
              }}
            />

            <PlotlyChart
              title={`Energi Kumulatif After P • ${activeTid}`}
              subtitle={`95% energi ≤ ${curSeries.snr_curve.f95} Hz | 99.9% energi ≤ ${curSeries.snr_curve.f999} Hz`}
              height={340}
              data={[
                {
                  x: curSeries.snr_curve.cum_f,
                  y: curSeries.snr_curve.cum_pct,
                  type: "scatter",
                  mode: "lines",
                  name: "Energi Kumulatif (%)",
                  line: { color: "#4D7111", width: 1.8 },
                },
              ]}
              layout={{
                xaxis: { title: "Frekuensi (Hz)", type: "log" },
                yaxis: { title: "Energi Kumulatif (%)", range: [0, 102] },
                shapes: [
                  {
                    type: "line",
                    x0: curSeries.snr_curve.f95,
                    x1: curSeries.snr_curve.f95,
                    y0: 0,
                    y1: 100,
                    line: { color: "#D97706", width: 1.5, dash: "dash" },
                  },
                ],
              }}
            />
          </div>
        )}

        <DataTable
          title="Ringkasan Noise, Signal RMS, Broadband SNR & Kuantil Energi"
          rows={data.tables.snr_traces}
          csvFilename="snr_trace_summary.csv"
        />

        <DataTable
          title="Rincian SNR per Pita Frekuensi (5 Sub-Band)"
          rows={data.tables.snr_bands}
          csvFilename="snr_band_breakdown.csv"
        />
      </div>
    );
  }

  // 11. BANDPASS FILTERING
  if (activeTab === "filtering") {
    return (
      <div className="space-y-5">
        <div className="rounded-bento bg-white p-5 shadow-bento border border-mint-border">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-[15px] font-extrabold text-[#151B18]">
                  Konfigurasi Filter Butterworth Bandpass
                </h3>
                <span className="rounded-full bg-[#EEF9D4] px-2.5 py-0.5 text-[11px] font-bold text-[#3F6212]">
                  Aktif: {data.params.bp_fmin}–{data.params.bp_fmax} Hz (Orde {data.params.bp_corners})
                </span>
              </div>
              <p className="mt-0.5 text-xs text-[#6B8577]">
                Nyquist Limit: {data.params.nyquist} Hz • Sesuaikan batas frekuensi bawah/atas, orde filter, dan mode zero-phase
              </p>
            </div>
            <button
              onClick={() => onRunAnalysis({ source_mode: "current" })}
              disabled={loading}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#C3E956] px-4 py-2 text-xs font-extrabold text-[#151B18] shadow-sm transition hover:bg-[#D5F472] disabled:opacity-60"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
              {loading ? "Memfilter..." : "Terapkan Filter"}
            </button>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4 text-xs">
            <div>
              <label className="font-bold text-[#355443]">FREQ_MIN (Hz)</label>
              <input
                type="number"
                step="0.01"
                min="0.01"
                max="10"
                value={params.bp_fmin}
                onChange={(e) => onUpdateParams({ bp_fmin: Number(e.target.value) })}
                className="mt-1 w-full rounded-xl border border-mint-border bg-[#F6FBF9] px-3 py-2 font-bold"
              />
            </div>
            <div>
              <label className="font-bold text-[#355443]">FREQ_MAX (Hz)</label>
              <input
                type="number"
                step="0.05"
                min="0.05"
                max="19.5"
                value={params.bp_fmax}
                onChange={(e) => onUpdateParams({ bp_fmax: Number(e.target.value) })}
                className="mt-1 w-full rounded-xl border border-mint-border bg-[#F6FBF9] px-3 py-2 font-bold"
              />
            </div>
            <div>
              <label className="font-bold text-[#355443]">Corners (Orde)</label>
              <input
                type="number"
                min="1"
                max="8"
                value={params.bp_corners}
                onChange={(e) => onUpdateParams({ bp_corners: Number(e.target.value) })}
                className="mt-1 w-full rounded-xl border border-mint-border bg-[#F6FBF9] px-3 py-2 font-bold"
              />
            </div>
            <div className="flex items-end pb-1">
              <label className="flex items-center gap-2 font-bold text-[#151B18] cursor-pointer">
                <input
                  type="checkbox"
                  checked={params.bp_zerophase}
                  onChange={(e) => onUpdateParams({ bp_zerophase: e.target.checked })}
                  className="h-4 w-4 accent-[#4D7111]"
                />
                Zero-Phase (filtfilt)
              </label>
            </div>
          </div>
        </div>

        <TraceSelector />
        {curSeries && (
          <PlotlyChart
            title={`Perbandingan Waveform Sebelum vs Sesudah Bandpass (${data.params.bp_fmin}–${data.params.bp_fmax} Hz) • ${activeTid}`}
            subtitle={`Overlay sinyal preprocessed (No Filter) vs hasil bandpass ${data.params.bp_zerophase ? "zero-phase" : "causal"}`}
            height={380}
            data={[
              {
                x: curSeries.full.t,
                y: curSeries.full.tapered,
                type: "scatter",
                mode: "lines",
                name: "Before Filtering (Preprocessed)",
                line: { color: "#94A3B8", width: 1.1 },
              },
              {
                x: curSeries.full.t,
                y: curSeries.full.filtered,
                type: "scatter",
                mode: "lines",
                name: `After Bandpass (${data.params.bp_fmin}–${data.params.bp_fmax} Hz)`,
                line: { color: "#1F4B2C", width: 1.4 },
              },
            ]}
            layout={{
              xaxis: { title: "Waktu Relatif terhadap P (s)" },
              yaxis: { title: "Amplitudo (counts)" },
            }}
          />
        )}
      </div>
    );
  }

  // 12. FILTERING EVALUATION
  if (activeTab === "evaluation") {
    return (
      <div className="space-y-5">
        <div className="flex flex-wrap gap-2 rounded-2xl bg-white p-3 shadow-bento border border-mint-border">
          {[
            { id: "fft", label: "1. FFT Evaluation" },
            { id: "snr", label: "2. SNR Evaluation" },
            { id: "psd", label: "3. PSD Evaluation Table" },
            { id: "psd_plot", label: "4. PSD No-Filter vs BP" },
            { id: "ret", label: "5. Retention & HF Reduction" },
          ].map((t) => (
            <button
              key={t.id}
              onClick={() => setEvalSubTab(t.id as any)}
              className={`rounded-xl px-3.5 py-2 text-xs font-bold transition ${
                evalSubTab === t.id
                  ? "bg-[#C3E956] text-[#151B18]"
                  : "bg-[#F3FAF7] text-[#355443] hover:bg-[#EEF9D4]"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {evalSubTab === "fft" && (
          <>
            <TraceSelector />
            {curSeries && (
              <PlotlyChart
                title={`Evaluasi Spektrum FFT (Linear-X, Log-Y) dengan Sorotan Passband • ${activeTid}`}
                subtitle={`Area berarsir menunjukkan passband aktif ${data.params.bp_fmin}–${data.params.bp_fmax} Hz`}
                height={380}
                data={[
                  {
                    x: curSeries.fft.f_after,
                    y: curSeries.fft.amp_after,
                    type: "scatter",
                    mode: "lines",
                    name: "Before Filtering",
                    line: { color: "#94A3B8", width: 1.2 },
                  },
                  {
                    x: curSeries.fft.f_after,
                    y: curSeries.fft.amp_filtered,
                    type: "scatter",
                    mode: "lines",
                    name: "After Bandpass",
                    line: { color: "#1F4B2C", width: 1.5 },
                  },
                ]}
                layout={{
                  xaxis: { title: "Frekuensi (Hz)", range: [0, 5] },
                  yaxis: { title: "Amplitudo Spektral (Log)", type: "log" },
                  shapes: [
                    {
                      type: "rect",
                      x0: data.params.bp_fmin,
                      x1: data.params.bp_fmax,
                      y0: 0,
                      y1: 1,
                      yref: "paper",
                      fillcolor: "rgba(195, 233, 86, 0.25)",
                      line: { width: 0 },
                    },
                  ],
                }}
              />
            )}
          </>
        )}

        {evalSubTab === "snr" && (
          <div className="space-y-5">
            <PlotlyChart
              title="SNR Before vs SNR After Filtering per Trace"
              height={320}
              data={[
                {
                  x: data.tables.eval_snr.map((r) => r["Trace ID"]),
                  y: data.tables.eval_snr.map((r) => r["SNR Before (dB)"]),
                  type: "bar",
                  name: "SNR Before (dB)",
                  marker: { color: "#91EAAF" },
                },
                {
                  x: data.tables.eval_snr.map((r) => r["Trace ID"]),
                  y: data.tables.eval_snr.map((r) => r["SNR After (dB)"]),
                  type: "bar",
                  name: "SNR After (dB)",
                  marker: { color: "#1F4B2C" },
                },
              ]}
              layout={{ barmode: "group", yaxis: { title: "SNR (dB)" } }}
            />
            <DataTable
              title="Evaluasi Daya Noise, Daya Signal, dan ΔSNR (Segmen Terpisah)"
              rows={data.tables.eval_snr}
              csvFilename="snr_filtering_evaluation.csv"
            />
          </div>
        )}

        {evalSubTab === "psd" && (
          <DataTable
            title="Evaluasi Spektral PSD Setelah Filtering"
            rows={data.tables.eval_psd}
            csvFilename="psd_filtering_evaluation.csv"
          />
        )}

        {evalSubTab === "psd_plot" && (
          <>
            <TraceSelector />
            {curSeries && (
              <PlotlyChart
                title={`PSD No-Filter vs Bandpass Zero-Phase • ${activeTid}`}
                height={370}
                data={[
                  {
                    x: curSeries.psd.f,
                    y: curSeries.psd.after_db,
                    type: "scatter",
                    mode: "lines",
                    name: "No Filter (dB)",
                    line: { color: "#94A3B8", width: 1.3 },
                  },
                  {
                    x: curSeries.psd.f,
                    y: curSeries.psd.filtered_db,
                    type: "scatter",
                    mode: "lines",
                    name: "Bandpass ZP (dB)",
                    line: { color: "#4D7111", width: 1.6 },
                  },
                ]}
                layout={{
                  xaxis: { title: "Frekuensi (Hz)", type: "log" },
                  yaxis: { title: "PSD (dB)" },
                }}
              />
            )}
          </>
        )}

        {evalSubTab === "ret" && (
          <div className="space-y-5">
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
              <PlotlyChart
                title="Retensi Daya In-Band (%)"
                height={300}
                data={[
                  {
                    x: data.tables.eval_retention.map((r) => r["Trace ID"]),
                    y: data.tables.eval_retention.map((r) => r["In-Band Retention (%)"]),
                    type: "bar",
                    marker: { color: "#4D7111" },
                  },
                ]}
                layout={{ yaxis: { title: "Retensi (%)" } }}
              />
              <PlotlyChart
                title={`Reduksi Daya Frekuensi Tinggi > ${data.params.bp_fmax} Hz (dB)`}
                height={300}
                data={[
                  {
                    x: data.tables.eval_retention.map((r) => r["Trace ID"]),
                    y: data.tables.eval_retention.map((r) => r["HF Reduction (dB)"]),
                    type: "bar",
                    marker: { color: "#151B18" },
                  },
                ]}
                layout={{ yaxis: { title: "Reduksi (dB)" } }}
              />
            </div>
            <DataTable
              title="Tabel Retensi Daya In-Band & Reduksi Frekuensi Tinggi"
              rows={data.tables.eval_retention}
              csvFilename="retention_hf_reduction.csv"
            />
          </div>
        )}
      </div>
    );
  }

  // 13. WAVEFORM & CORRELATION
  if (activeTab === "correlation") {
    return (
      <div className="space-y-5">
        <TraceSelector />
        {curSeries && (
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            <PlotlyChart
              title={`Overlay Waveform Penuh: No Filter vs Bandpass • ${activeTid}`}
              height={340}
              data={[
                {
                  x: curSeries.full.t,
                  y: curSeries.full.tapered,
                  type: "scatter",
                  mode: "lines",
                  name: "No Filter",
                  line: { color: "#94A3B8", width: 1.1 },
                },
                {
                  x: curSeries.full.t,
                  y: curSeries.full.filtered,
                  type: "scatter",
                  mode: "lines",
                  name: "Bandpass ZP",
                  line: { color: "#1F4B2C", width: 1.3 },
                },
              ]}
              layout={{ xaxis: { title: "Waktu Relatif P (s)" }, yaxis: { title: "Counts" } }}
            />

            <PlotlyChart
              title={`Zoom Pra-P (0 – 50 s dari Awal Rekaman) • ${activeTid}`}
              subtitle="Perbandingan mikro-noise sebelum gelombang P tiba"
              height={340}
              data={[
                {
                  x: curSeries.zoom_pre_p.t,
                  y: curSeries.zoom_pre_p.nofilter,
                  type: "scatter",
                  mode: "lines",
                  name: "No Filter",
                  line: { color: "#94A3B8", width: 1.2 },
                },
                {
                  x: curSeries.zoom_pre_p.t,
                  y: curSeries.zoom_pre_p.filtered,
                  type: "scatter",
                  mode: "lines",
                  name: "Bandpass ZP",
                  line: { color: "#4D7111", width: 1.4 },
                },
              ]}
              layout={{ xaxis: { title: "Waktu dari Starttime (s)" }, yaxis: { title: "Counts" } }}
            />
          </div>
        )}

        <DataTable
          title="Koefisien Korelasi Pearson (Full, Before P, After P)"
          rows={data.tables.correlation}
          csvFilename="waveform_correlation.csv"
        />
      </div>
    );
  }

  // 14. INSTRUMENT RESPONSE & SENSOR COMPARISON (00 vs 10)
  if (activeTab === "sensor_comp") {
    const eq = data.raw_bhz_equality;
    const bandSeries = sensorComp?.series?.[compBand]?.[compAxis];

    return (
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-bento bg-white p-5 shadow-bento border border-mint-border">
          <div>
            <span className="rounded-full bg-[#EEF9D4] px-2.5 py-0.5 text-[11px] font-bold text-[#3F6212]">
              Raw Array Identity Check
            </span>
            <h3 className="mt-1.5 text-base font-extrabold text-[#151B18]">
              Pemeriksaan Kesamaan Array Raw BHZ (Lokasi 00 vs 10)
            </h3>
            {eq.available ? (
              <p className="mt-1 text-xs text-[#5B7366]">
                {eq.trace_00} ({eq.npts_00} sampel) vs {eq.trace_10} ({eq.npts_10} sampel) •{" "}
                <span className="font-bold text-[#151B18]">
                  np.array_equal = {String(eq.np_array_equal)}
                </span>{" "}
                • Max Abs Diff = {eq.max_abs_diff ?? "-"} counts
              </p>
            ) : (
              <p className="mt-1 text-xs text-amber-700">{eq.message}</p>
            )}
          </div>

          <button
            onClick={onRunSensorComp}
            disabled={sensorLoading}
            className="inline-flex items-center gap-2 rounded-xl bg-[#151B18] px-4 py-2.5 text-xs font-extrabold text-[#C3E956] transition hover:bg-[#232D28] disabled:opacity-60"
          >
            <Cpu className="h-4 w-4" />
            {sensorLoading
              ? "Menjalankan Deconvolution & Rotasi ZNE..."
              : "Jalankan Audit Response & Komparasi 00 vs 10"}
          </button>
        </div>

        {sensorComp && (
          <>
            <DataTable
              title="Audit Metadata & Sensitivitas Instrumen (EarthScope level='response')"
              rows={sensorComp.response_metadata}
              csvFilename="instrument_response_audit.csv"
            />

            <DataTable
              title="Metrik Kuantitatif Komparasi Sensor Lokasi 00 vs 10 (Velocity ZNE)"
              subtitle="Earthquake Band (0.05–2 Hz) & High-Frequency Band (2–15 Hz)"
              rows={sensorComp.comparison_table}
              csvFilename="sensor_00_vs_10_comparison.csv"
            />

            <div className="flex flex-wrap items-center gap-3 rounded-2xl bg-white p-3.5 shadow-bento border border-mint-border">
              <select
                value={compBand}
                onChange={(e) => setCompBand(e.target.value)}
                className="rounded-xl border border-mint-border bg-[#F6FBF9] px-3 py-1.5 text-xs font-bold"
              >
                {Object.keys(sensorComp.series).map((b) => (
                  <option key={b} value={b}>
                    {b}
                  </option>
                ))}
              </select>

              {["Z", "N", "E"].map((ax) => (
                <button
                  key={ax}
                  onClick={() => setCompAxis(ax)}
                  className={`rounded-xl px-3.5 py-1.5 text-xs font-extrabold ${
                    compAxis === ax
                      ? "bg-[#C3E956] text-[#151B18]"
                      : "bg-[#F3FAF7] text-[#355443]"
                  }`}
                >
                  Komponen {ax}
                </button>
              ))}
            </div>

            {bandSeries && (
              <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
                <PlotlyChart
                  title={`Overlay Ground Velocity (m/s) Loc 00 vs 10 • Komponen ${compAxis}`}
                  subtitle={compBand}
                  height={340}
                  data={[
                    {
                      x: bandSeries.t,
                      y: bandSeries.v00,
                      type: "scatter",
                      mode: "lines",
                      name: "Location 00 (m/s)",
                      line: { color: "#1F4B2C", width: 1.3 },
                    },
                    {
                      x: bandSeries.t,
                      y: bandSeries.v10,
                      type: "scatter",
                      mode: "lines",
                      name: "Location 10 (m/s)",
                      line: { color: "#D97706", width: 1.2, dash: "dot" },
                    },
                  ]}
                  layout={{
                    xaxis: { title: "Waktu Relatif P (s)" },
                    yaxis: { title: "Velocity (m/s)" },
                  }}
                />

                <PlotlyChart
                  title={`Magnitude-Squared Coherence (00 vs 10) • Komponen ${compAxis}`}
                  subtitle="Nilai mendekati 1.0 menunjukkan kesesuaian fase & amplitudo antar sensor"
                  height={340}
                  data={[
                    {
                      x: bandSeries.f_coh,
                      y: bandSeries.cxy,
                      type: "scatter",
                      mode: "lines",
                      name: "Coherence γ²(f)",
                      line: { color: "#4D7111", width: 1.6 },
                    },
                  ]}
                  layout={{
                    xaxis: { title: "Frekuensi (Hz)", range: [0.02, 16] },
                    yaxis: { title: "Coherence", range: [0, 1.05] },
                  }}
                />
              </div>
            )}
          </>
        )}
      </div>
    );
  }

  // 15. CONCLUSION & INTERPRETATION
  const c = data.conclusion;
  return (
    <div className="space-y-5">
      <div className="rounded-bento bg-[#151B18] p-6 text-white shadow-bento">
        <div className="inline-flex items-center gap-2 rounded-full bg-[#24302A] px-3 py-1 text-xs font-bold text-[#C3E956]">
          <CheckCircle2 className="h-4 w-4" />
          <span>Evaluasi Objektif Pipeline Seismik</span>
        </div>
        <h2 className="mt-3 text-xl font-extrabold">{c.verdict}</h2>
        <p className="mt-2 text-xs leading-relaxed text-[#9BB0A5]">
          Seluruh kesimpulan di bawah ini diturunkan secara otomatis dari hasil pemrosesan sinyal aktual pada {data.validation_summary.total_traces} trace stasiun {data.meta.network}.{data.meta.station}.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <div className="rounded-bento bg-white p-5 shadow-bento border border-mint-border">
          <h3 className="text-sm font-extrabold text-[#151B18]">
            1. Karakteristik Domain Waktu & Spektral
          </h3>
          <p className="mt-2 text-xs leading-relaxed text-[#355443]">
            Rata-rata RMS amplitudo meningkat tajam dari <strong>{c.rms_before.toLocaleString()} counts</strong> (segmen noise Before-P) menjadi <strong>{c.rms_after.toLocaleString()} counts</strong> setelah gelombang P tiba. Pada domain frekuensi, rata-rata frekuensi dominan FFT berada pada <strong>{c.dom_fft_after} Hz</strong> dengan centroid PSD <strong>{c.psd_centroid_after} Hz</strong>, serta 95% energi sinyal terakumulasi di bawah <strong>{c.mean_f95} Hz</strong>.
          </p>
        </div>

        <div className="rounded-bento bg-white p-5 shadow-bento border border-mint-border">
          <h3 className="text-sm font-extrabold text-[#151B18]">
            2. Efektivitas Bandpass Zero-Phase ({data.params.bp_fmin}–{data.params.bp_fmax} Hz)
          </h3>
          <p className="mt-2 text-xs leading-relaxed text-[#355443]">
            Penerapan filter Butterworth zero-phase menghasilkan rata-rata SNR broadband dari <strong>{c.mean_snr_before} dB</strong> menjadi <strong>{c.mean_snr_after} dB</strong> (<strong>ΔSNR = {c.mean_delta_snr >= 0 ? "+" : ""}{c.mean_delta_snr} dB</strong>), dengan retensi daya in-band rata-rata <strong>{c.mean_retention_pct}%</strong>, reduksi noise frekuensi tinggi (&gt;{data.params.bp_fmax} Hz) sebesar <strong>{c.mean_hf_reduction_db} dB</strong>, dan korelasi bentuk gelombang pasca-P <strong>r = {c.mean_corr_after}</strong>.
          </p>
        </div>

        <div className="rounded-bento bg-white p-5 shadow-bento border border-mint-border">
          <h3 className="text-sm font-extrabold text-[#151B18]">
            3. Perbandingan Sensor Lokasi 00 vs 10
          </h3>
          <p className="mt-2 text-xs leading-relaxed text-[#355443]">
            Pemeriksaan kesamaan array mentah menunjukkan <code>np.array_equal = {String(data.raw_bhz_equality.np_array_equal)}</code>. Kedua sensor memiliki sensitivitas dan kedalaman instalasi yang berbeda sehingga komparasi fisik yang valid wajib melalui <em>instrument response removal</em> ke unit velocity (m/s) dan rotasi ke koordinat geografis ZNE.
          </p>
        </div>

        <div className="rounded-bento bg-white p-5 shadow-bento border border-mint-border">
          <div className="flex items-center gap-2 text-amber-700">
            <AlertTriangle className="h-4 w-4" />
            <h3 className="text-sm font-extrabold text-[#151B18]">
              4. Catatan Keterbatasan & Rekomendasi
            </h3>
          </div>
          <p className="mt-2 text-xs leading-relaxed text-[#355443]">
            Apabila passband dipersempit hanya pada 0.05–0.5 Hz, energi gelombang tubuh berfrekuensi menengah (0.5–2 Hz) ikut teredam sehingga ΔSNR broadband dapat bernilai moderat atau negatif meskipun noise frekuensi tinggi tertekan puluhan dB. Gunakan rentang 0.05–2.0 Hz bila ingin mempertahankan fase P berfrekuensi lebih tinggi.
          </p>
        </div>
      </div>
    </div>
  );
}
