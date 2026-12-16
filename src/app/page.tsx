"use client";

import React, { useEffect, useState, useCallback } from "react";
import {
  AnalysisParams,
  AnalysisResponse,
  SensorComparisonResponse,
} from "@/types/seismic";
import Sidebar from "@/components/Sidebar";
import HeaderBar from "@/components/HeaderBar";
import OverviewBento from "@/components/OverviewBento";
import AnalysisPages from "@/components/AnalysisPages";

const DEFAULT_PARAMS: AnalysisParams = {
  source_mode: "local",
  event_name: "Ende Earthquake",
  event_mag: 7.7,
  origin_time: "2026-08-14T21:58:21",
  event_lat: -8.3358,
  event_lon: 121.3446,
  event_depth: 10.0,
  network: "II",
  station: "KAPI",
  channel: "BH?",
  pre_p: 60.0,
  post_p: 600.0,
  taper_pct: 0.05,
  f_min_analysis: 0.05,
  welch_seg_sec: 20.0,
  welch_overlap: 0.5,
  bp_fmin: 0.05,
  bp_fmax: 0.5,
  bp_corners: 4,
  bp_zerophase: true,
};

export default function HomePage() {
  const [activeTab, setActiveTab] = useState<string>("overview");
  const [selectedTrace, setSelectedTrace] = useState<string>("II.KAPI.00.BH1");
  const [params, setParams] = useState<AnalysisParams>(DEFAULT_PARAMS);
  const [data, setData] = useState<AnalysisResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [statusBanner, setStatusBanner] = useState<string | null>(null);

  const [sensorComp, setSensorComp] =
    useState<SensorComparisonResponse | null>(null);
  const [sensorLoading, setSensorLoading] = useState<boolean>(false);

  const runAnalysis = useCallback(
    async (override?: Partial<AnalysisParams>) => {
      const nextParams = { ...params, ...(override || {}) };
      setParams(nextParams);
      setLoading(true);
      setError(null);
      try {
        const res = await fetch("/api/analyze", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(nextParams),
        });
        if (!res.ok) {
          const errJson = await res.json().catch(() => ({}));
          throw new Error(errJson.detail || `HTTP ${res.status}`);
        }
        const json: AnalysisResponse = await res.json();
        setData(json);
        const tids = Object.keys(json.series);
        if (tids.length > 0 && !tids.includes(selectedTrace)) {
          setSelectedTrace(tids[0]);
        }
        setStatusBanner(
          `Pipeline diperbarui (${json.meta.source}) • Segmen ${json.params.pre_p}s/${json.params.post_p}s • Taper ${(
            json.params.taper_pct * 100
          ).toFixed(1)}% • BP ${json.params.bp_fmin}–${json.params.bp_fmax} Hz`
        );
      } catch (err: any) {
        setError(
          err?.message ||
            "Gagal terhubung ke backend Python FastAPI (port 8000)."
        );
      } finally {
        setLoading(false);
      }
    },
    [params, selectedTrace]
  );

  useEffect(() => {
    runAnalysis({ source_mode: "local" });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleUploadFile = async (file: File) => {
    setLoading(true);
    setError(null);
    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("event_name", params.event_name);
      fd.append("event_mag", String(params.event_mag));
      fd.append("origin_time", params.origin_time);
      fd.append("event_lat", String(params.event_lat));
      fd.append("event_lon", String(params.event_lon));
      fd.append("event_depth", String(params.event_depth));
      fd.append("pre_p", String(params.pre_p));
      fd.append("post_p", String(params.post_p));
      fd.append("taper_pct", String(params.taper_pct));
      fd.append("f_min_analysis", String(params.f_min_analysis));
      fd.append("welch_seg_sec", String(params.welch_seg_sec));
      fd.append("welch_overlap", String(params.welch_overlap));
      fd.append("bp_fmin", String(params.bp_fmin));
      fd.append("bp_fmax", String(params.bp_fmax));
      fd.append("bp_corners", String(params.bp_corners));
      fd.append("bp_zerophase", String(params.bp_zerophase));

      const res = await fetch("/api/upload", { method: "POST", body: fd });
      if (!res.ok) {
        const errJson = await res.json().catch(() => ({}));
        throw new Error(errJson.detail || `Upload error ${res.status}`);
      }
      const json: AnalysisResponse = await res.json();
      setData(json);
      setSensorComp(null);
      const tids = Object.keys(json.series);
      if (tids.length > 0) setSelectedTrace(tids[0]);
      setStatusBanner(
        `Berhasil memuat file "${file.name}" (${json.validation_summary.total_traces} trace)`
      );
    } catch (err: any) {
      setError(err?.message || "Gagal memproses file MiniSEED.");
    } finally {
      setLoading(false);
    }
  };

  const handleRunSensorComp = async () => {
    setSensorLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/sensor-comparison", { method: "POST" });
      if (!res.ok) {
        const errJson = await res.json().catch(() => ({}));
        throw new Error(errJson.detail || `Sensor comparison error ${res.status}`);
      }
      const json: SensorComparisonResponse = await res.json();
      setSensorComp(json);
      setStatusBanner("Audit Instrument Response & Komparasi Sensor 00 vs 10 selesai.");
    } catch (err: any) {
      setError(err?.message || "Gagal menjalankan komparasi sensor 00 vs 10.");
    } finally {
      setSensorLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#E3EFEA] p-2 sm:p-4 lg:p-6">
      <div className="mx-auto flex min-h-[calc(100vh-3rem)] max-w-[1440px] flex-col overflow-hidden rounded-[28px] bg-[#F6FBF9] shadow-2xl border border-white/80 lg:flex-row">
        <Sidebar
          activeTab={activeTab}
          onSelectTab={setActiveTab}
          traceCount={data?.validation_summary.total_traces ?? 6}
          samplingRate={data?.params.sampling_rate ?? 40}
          loading={loading}
          onRefresh={() => runAnalysis({ source_mode: "current" })}
        />

        <main className="flex-1 overflow-y-auto p-5 sm:p-7">
          <HeaderBar
            activeTab={activeTab}
            onSelectTab={setActiveTab}
            stationLabel={
              data ? `${data.meta.network}.${data.meta.station}` : "II.KAPI"
            }
            originTime={data?.meta.origin_time ?? params.origin_time}
            passbandLabel={
              data
                ? `${data.params.bp_fmin}–${data.params.bp_fmax} Hz`
                : `${params.bp_fmin}–${params.bp_fmax} Hz`
            }
            backendConnected={Boolean(data)}
          />

          {error && (
            <div className="mb-5 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-xs font-semibold text-rose-800">
              <div>Terjadi kendala: {error}</div>
              <div className="mt-1 font-normal text-rose-700">
                Pastikan backend Python FastAPI berjalan di port 8000 (gunakan{" "}
                <code>run_windows.bat</code> atau <code>./run_mac_linux.sh</code>).
              </div>
            </div>
          )}

          {statusBanner && !error && (
            <div className="mb-4 flex items-center justify-between gap-3 rounded-2xl border border-[#C3E956] bg-[#EEF9D4] px-4 py-2.5 text-xs font-bold text-[#2E4A09]">
              <span>
                {loading
                  ? "Sedang memproses ulang sinyal dengan parameter terbaru..."
                  : statusBanner}
              </span>
              <button
                onClick={() => setStatusBanner(null)}
                className="shrink-0 rounded-lg bg-white/80 px-2.5 py-0.5 text-[11px] font-extrabold text-[#151B18] hover:bg-white"
              >
                Tutup
              </button>
            </div>
          )}

          {!data && loading ? (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              {[1, 2, 3, 4, 5, 6].map((i) => (
                <div
                  key={i}
                  className="h-44 animate-pulse rounded-bento bg-white border border-mint-border"
                />
              ))}
            </div>
          ) : data ? (
            activeTab === "overview" ? (
              <OverviewBento
                data={data}
                onNavigate={(tabId, traceId) => {
                  if (traceId) setSelectedTrace(traceId);
                  setActiveTab(tabId);
                }}
              />
            ) : (
              <AnalysisPages
                activeTab={activeTab}
                data={data}
                params={params}
                selectedTrace={selectedTrace}
                onSelectTrace={setSelectedTrace}
                onUpdateParams={(patch) =>
                  setParams((prev) => ({ ...prev, ...patch }))
                }
                onRunAnalysis={runAnalysis}
                onUploadFile={handleUploadFile}
                loading={loading}
                sensorComp={sensorComp}
                sensorLoading={sensorLoading}
                onRunSensorComp={handleRunSensorComp}
              />
            )
          ) : null}
        </main>
      </div>
    </div>
  );
}
