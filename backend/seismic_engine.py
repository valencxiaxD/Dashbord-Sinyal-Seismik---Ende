import io
import os
import math
import numpy as np
import pandas as pd
from scipy import signal as sg
from scipy.integrate import trapezoid
from scipy.stats import pearsonr
import obspy
from obspy import Stream
from obspy.clients.fdsn import Client
from obspy.taup import TauPyModel
from obspy.geodetics import locations2degrees, degrees2kilometers


class CFG:
    dir_input = "data"
    name_data = "ende_signal_seismic.miniseed"
    PRE_P = 60.0
    POST_P = 600.0
    F_MIN = 0.05
    F_MAX = 0.50
    FILTER_CORNERS = 4
    ZERO_PHASE = True
    TAPER_PCT = 0.05
    WELCH_SEG_SEC = 20.0
    WELCH_OVERLAP = 0.50

    EVENT_NAME = "Ende Earthquake"
    ORIGIN_TIME = obspy.UTCDateTime("2026-08-14T21:58:21")
    EVENT_LAT = -8.3358
    EVENT_LON = 121.3446
    EVENT_DEPTH = 10.0
    EVENT_MAG = 7.7
    NETWORK = "II"
    STATION = "KAPI"
    CHANNEL_PATTERN = "BH?"
    TAUP_MODEL = "iasp91"

    PRE_FILT = [0.01, 0.02, 15.0, 18.0]
    WATER_LEVEL = 60.0
    TARGET_SR = 40.0
    EQ_BAND = (0.05, 2.0)
    HF_BAND = (2.0, 15.0)

    PSD_BANDS = [
        ("0.05-0.5 Hz", 0.05, 0.5),
        ("0.5-2 Hz", 0.5, 2.0),
        ("2-5 Hz", 2.0, 5.0),
        ("5-20 Hz", 5.0, 20.0),
    ]
    SNR_BANDS = [
        ("0-0.05 Hz", 0.0, 0.05),
        ("0.05-0.5 Hz", 0.05, 0.5),
        ("0.5-2 Hz", 0.5, 2.0),
        ("2-5 Hz", 2.0, 5.0),
        ("5-20 Hz", 5.0, 20.0),
    ]


def clean_num(val):
    if val is None:
        return None
    if isinstance(val, (float, np.floating)):
        if math.isnan(float(val)) or math.isinf(float(val)):
            return None
        return float(val)
    if isinstance(val, (int, np.integer)):
        return int(val)
    if isinstance(val, (bool, np.bool_)):
        return bool(val)
    return val


def df_to_records(df: pd.DataFrame) -> list:
    records = []
    for row in df.to_dict(orient="records"):
        records.append({k: clean_num(v) for k, v in row.items()})
    return records


def downsample_xy(x: np.ndarray, y: np.ndarray, max_points: int = 2400):
    n = len(x)
    if n <= max_points:
        return [round(float(v), 5) for v in x], [float(v) for v in y]
    step = max(1, n // max_points)
    xs = x[::step]
    ys = y[::step]
    return [round(float(v), 5) for v in xs], [float(v) for v in ys]


def route(namefile: str, base_dir: str = "data"):
    for candidate_dir in [base_dir, os.path.join("..", base_dir), "."]:
        if os.path.exists(candidate_dir):
            for dirpath, _, filenames in os.walk(candidate_dir):
                if namefile in filenames:
                    return os.path.join(dirpath, namefile)
    return None


def compute_travel_times(
    event_lat: float,
    event_lon: float,
    event_depth: float,
    station_lat: float,
    station_lon: float,
    origin_time: obspy.UTCDateTime,
    model_name: str = CFG.TAUP_MODEL,
):
    dist_deg = float(locations2degrees(event_lat, event_lon, station_lat, station_lon))
    dist_km = float(degrees2kilometers(dist_deg))
    model = TauPyModel(model_name)

    p_arrivals = model.get_travel_times(
        source_depth_in_km=event_depth,
        distance_in_degree=dist_deg,
        phase_list=["P"],
    )
    if not p_arrivals:
        raise ValueError("P arrival tidak ditemukan.")

    p_arr = min(p_arrivals, key=lambda x: x.time)
    p_time = origin_time + p_arr.time

    s_arrivals = model.get_travel_times(
        source_depth_in_km=event_depth,
        distance_in_degree=dist_deg,
        phase_list=["S"],
    )
    s_arr = min(s_arrivals, key=lambda x: x.time) if s_arrivals else None
    s_time = origin_time + s_arr.time if s_arr else None

    return {
        "distance_deg": dist_deg,
        "distance_km": dist_km,
        "p_travel_time": float(p_arr.time),
        "p_time": p_time,
        "s_travel_time": float(s_arr.time) if s_arr else np.nan,
        "s_time": s_time,
        "sp_diff": float(s_arr.time - p_arr.time) if s_arr else np.nan,
        "model": model_name,
    }


def load_miniseed_source(
    file_path: str = None,
    uploaded_bytes: bytes = None,
    uploaded_name: str = None,
    origin_time_str: str = str(CFG.ORIGIN_TIME),
    event_lat: float = CFG.EVENT_LAT,
    event_lon: float = CFG.EVENT_LON,
    event_depth: float = CFG.EVENT_DEPTH,
    event_name: str = CFG.EVENT_NAME,
    event_mag: float = CFG.EVENT_MAG,
    station_lat: float = -5.0142,
    station_lon: float = 119.7517,
    try_fdsn: bool = False,
):
    logs = []
    origin_time = obspy.UTCDateTime(origin_time_str)
    if uploaded_bytes is not None:
        st = obspy.read(io.BytesIO(uploaded_bytes))
        source_label = f"Uploaded MiniSEED ({uploaded_name})"
        logs.append(f"Membaca file unggahan: {uploaded_name} ({len(st)} trace).")
    else:
        path = file_path or route(CFG.name_data, CFG.dir_input)
        if not path or not os.path.exists(path):
            raise FileNotFoundError(f"File MiniSEED tidak ditemukan di data/{CFG.name_data}")
        st = obspy.read(path)
        source_label = f"Local MiniSEED ({os.path.basename(path)})"
        logs.append(f"Membaca file lokal: {path} ({len(st)} trace).")

    first_tr = st[0]
    net = first_tr.stats.network or CFG.NETWORK
    sta = first_tr.stats.station or CFG.STATION
    locations = sorted(set(tr.stats.location for tr in st))
    sta_lat, sta_lon, sta_elev = station_lat, station_lon, -300.0

    if try_fdsn:
        try:
            client = Client("EARTHSCOPE")
            inv = client.get_stations(
                network=net,
                station=sta,
                starttime=first_tr.stats.starttime - 3600,
                endtime=first_tr.stats.endtime + 3600,
                channel="BH?",
                level="channel",
            )
            sta_obj = inv[0][0]
            sta_lat = float(sta_obj.latitude)
            sta_lon = float(sta_obj.longitude)
            sta_elev = float(sta_obj.elevation)
            logs.append(f"Sinkronisasi metadata stasiun {net}.{sta} dari EarthScope berhasil.")
        except Exception as exc:
            logs.append(f"Metadata FDSN dilewati ({exc}); menggunakan koordinat stasiun terkalibrasi.")

    tt = compute_travel_times(event_lat, event_lon, event_depth, sta_lat, sta_lon, origin_time)
    if not (first_tr.stats.starttime <= tt["p_time"] <= first_tr.stats.endtime):
        tt["p_time"] = first_tr.stats.starttime + CFG.PRE_P
        logs.append(f"P arrival disesuaikan relatif ke starttime + {CFG.PRE_P}s.")

    meta = {
        "source": source_label,
        "status": "Success",
        "event_name": event_name,
        "origin_time": str(origin_time),
        "event_lat": event_lat,
        "event_lon": event_lon,
        "event_depth": event_depth,
        "event_mag": event_mag,
        "network": net,
        "station": sta,
        "station_lat": sta_lat,
        "station_lon": sta_lon,
        "station_elevation": sta_elev,
        "locations": locations,
        "distance_deg": round(tt["distance_deg"], 4),
        "distance_km": round(tt["distance_km"], 2),
        "p_travel_time": round(tt["p_travel_time"], 2),
        "p_time": str(tt["p_time"]),
        "s_travel_time": clean_num(round(tt["s_travel_time"], 2)) if not np.isnan(tt["s_travel_time"]) else None,
        "s_time": str(tt["s_time"]) if tt["s_time"] else None,
        "sp_diff": clean_num(round(tt["sp_diff"], 2)) if not np.isnan(tt["sp_diff"]) else None,
        "model": tt["model"],
        "p_time_utc": tt["p_time"],
    }
    return st, meta, logs


def fetch_earthscope_source(
    origin_time_str: str = str(CFG.ORIGIN_TIME),
    event_lat: float = CFG.EVENT_LAT,
    event_lon: float = CFG.EVENT_LON,
    event_depth: float = CFG.EVENT_DEPTH,
    event_name: str = CFG.EVENT_NAME,
    event_mag: float = CFG.EVENT_MAG,
    network: str = CFG.NETWORK,
    station: str = CFG.STATION,
    channel: str = CFG.CHANNEL_PATTERN,
    pre_p: float = CFG.PRE_P,
    post_p: float = CFG.POST_P,
):
    logs = []
    origin_time = obspy.UTCDateTime(origin_time_str)
    logs.append("Menghubungkan ke EarthScope FDSN...")
    client = Client("EARTHSCOPE")
    inv = client.get_stations(
        network=network,
        station=station,
        starttime=origin_time - 3600,
        endtime=origin_time + 3600,
        channel=channel,
        level="channel",
    )
    locations = sorted(set(cha.location_code for net in inv for sta in net for cha in sta))
    sta_obj = inv[0][0]
    sta_lat = float(sta_obj.latitude)
    sta_lon = float(sta_obj.longitude)
    sta_elev = float(sta_obj.elevation)

    tt = compute_travel_times(event_lat, event_lon, event_depth, sta_lat, sta_lon, origin_time)
    p_time = tt["p_time"]
    starttime = p_time - pre_p
    endtime = p_time + post_p

    traces = []
    for loc in locations:
        try:
            temp = client.get_waveforms(
                network=network,
                station=station,
                starttime=starttime,
                endtime=endtime,
                location=loc,
                channel=channel,
            )
            traces.append(temp)
            logs.append(f"Location '{loc}': {len(temp)} trace diunduh.")
        except Exception as exc:
            logs.append(f"Location '{loc}' dilewati: {exc}")

    if not traces:
        raise RuntimeError("Tidak ada waveform berhasil diunduh dari EarthScope.")

    st = traces[0].copy()
    for part in traces[1:]:
        st += part

    meta = {
        "source": "EarthScope FDSN Live",
        "status": "Success",
        "event_name": event_name,
        "origin_time": str(origin_time),
        "event_lat": event_lat,
        "event_lon": event_lon,
        "event_depth": event_depth,
        "event_mag": event_mag,
        "network": network,
        "station": station,
        "station_lat": sta_lat,
        "station_lon": sta_lon,
        "station_elevation": sta_elev,
        "locations": locations,
        "distance_deg": round(tt["distance_deg"], 4),
        "distance_km": round(tt["distance_km"], 2),
        "p_travel_time": round(tt["p_travel_time"], 2),
        "p_time": str(tt["p_time"]),
        "s_travel_time": clean_num(round(tt["s_travel_time"], 2)) if not np.isnan(tt["s_travel_time"]) else None,
        "s_time": str(tt["s_time"]) if tt["s_time"] else None,
        "sp_diff": clean_num(round(tt["sp_diff"], 2)) if not np.isnan(tt["sp_diff"]) else None,
        "model": tt["model"],
        "p_time_utc": tt["p_time"],
    }
    return st, meta, logs


def demean_detrend_np(x: np.ndarray) -> np.ndarray:
    arr = np.asarray(x, dtype=np.float64)
    arr = arr - np.mean(arr)
    return sg.detrend(arr, type="linear")


def compute_psd_welch(x: np.ndarray, fs: float, seg_sec: float = 20.0, overlap: float = 0.5):
    arr = np.asarray(x, dtype=np.float64)
    nperseg = min(int(round(seg_sec * fs)), len(arr))
    noverlap = int(round(nperseg * overlap))
    if noverlap >= nperseg:
        noverlap = max(0, nperseg // 2)
    f, p = sg.welch(
        arr,
        fs=fs,
        window="hann",
        nperseg=nperseg,
        noverlap=noverlap,
        detrend="constant",
        scaling="density",
    )
    return f, p


def spectral_summary(f: np.ndarray, p: np.ndarray, f_min: float = CFG.F_MIN):
    m = f >= f_min if f_min > 0 else f > 0
    fv = f[m]
    pv = p[m]
    if fv.size == 0 or np.sum(pv) <= 0:
        return 0.0, 0.0, 0.0
    f_dom = float(fv[int(np.argmax(pv))])
    area = float(trapezoid(pv, fv))
    if area <= 0:
        area = float(np.sum(pv))
        fc = float(np.sum(fv * pv) / area)
        bw = float(np.sqrt(max(0.0, np.sum(((fv - fc) ** 2) * pv) / area)))
    else:
        fc = float(trapezoid(fv * pv, fv) / area)
        bw = float(np.sqrt(max(0.0, trapezoid(((fv - fc) ** 2) * pv, fv) / area)))
    return f_dom, fc, bw


def run_complete_analysis(
    st_raw: Stream,
    meta: dict,
    logs: list,
    pre_p: float = CFG.PRE_P,
    post_p: float = CFG.POST_P,
    taper_pct: float = CFG.TAPER_PCT,
    f_min_analysis: float = CFG.F_MIN,
    welch_seg_sec: float = CFG.WELCH_SEG_SEC,
    welch_overlap: float = CFG.WELCH_OVERLAP,
    bp_fmin: float = CFG.F_MIN,
    bp_fmax: float = CFG.F_MAX,
    bp_corners: int = CFG.FILTER_CORNERS,
    bp_zerophase: bool = CFG.ZERO_PHASE,
) -> dict:
    p_time = meta["p_time_utc"]
    nyquist_min = min(float(tr.stats.sampling_rate) / 2.0 for tr in st_raw)
    if bp_fmin <= 0 or bp_fmin >= bp_fmax or bp_fmax >= nyquist_min:
        raise ValueError(f"Parameter filter tidak valid (0 < {bp_fmin} < {bp_fmax} < {nyquist_min} Hz).")

    # 3. Data Understanding - Trace Inventory
    inv_rows = []
    for tr in st_raw:
        sr = float(tr.stats.sampling_rate)
        dur = float(tr.stats.endtime - tr.stats.starttime)
        inv_rows.append({
            "Trace ID": tr.id,
            "Network": tr.stats.network,
            "Station": tr.stats.station,
            "Location": tr.stats.location,
            "Channel": tr.stats.channel,
            "Start Time (UTC)": str(tr.stats.starttime),
            "End Time (UTC)": str(tr.stats.endtime),
            "Sampling Rate (Hz)": sr,
            "Delta (s)": float(tr.stats.delta),
            "Samples (npts)": int(tr.stats.npts),
            "Duration (s)": round(dur, 4),
            "Nyquist (Hz)": sr / 2.0,
            "Rel Start to P (s)": round(float(tr.stats.starttime - p_time), 3),
            "Rel End to P (s)": round(float(tr.stats.endtime - p_time), 3),
        })

    # 4. Data Validation
    srs = [float(tr.stats.sampling_rate) for tr in st_raw]
    ref_sr = max(set(srs), key=srs.count)
    trace_ids = [tr.id for tr in st_raw]
    gaps_raw = st_raw.get_gaps()
    gap_map = {}
    for g in gaps_raw:
        tid = f"{g[0]}.{g[1]}.{g[2]}.{g[3]}"
        gap_map[tid] = gap_map.get(tid, 0) + 1

    val_rows = []
    for tr in st_raw:
        raw_d = tr.data
        is_masked = np.ma.isMaskedArray(raw_d)
        missing_cnt = int(np.ma.count_masked(raw_d)) if is_masked else 0
        arr = np.asarray(raw_d.filled(np.nan) if is_masked else raw_d, dtype=np.float64)
        nan_cnt = int(np.isnan(arr).sum())
        inf_cnt = int(np.isinf(arr).sum())
        fin = arr[np.isfinite(arr)]
        all_zero = bool(fin.size == 0 or np.all(fin == 0))
        n_clip = int(((fin == np.max(fin)) | (fin == np.min(fin))).sum()) if fin.size > 0 else 0
        clipping = bool(n_clip > 2)

        same = np.diff(fin) == 0 if fin.size > 1 else np.array([])
        run, max_run = 0, 0
        for s in same:
            run = run + 1 if s else 0
            max_run = max(max_run, run)

        sr = float(tr.stats.sampling_rate)
        pre_n = min(int(round(pre_p * sr)), len(fin))
        dx = np.diff(fin[:pre_n]) if pre_n > 2 else np.diff(fin)
        mad = np.median(np.abs(dx - np.median(dx))) * 1.4826 if dx.size > 0 else 0.0
        spikes = int((np.abs(dx - np.median(dx)) > 10 * mad).sum()) if mad > 0 else 0

        dup = bool(trace_ids.count(tr.id) > 1)
        gaps = int(gap_map.get(tr.id, 0))
        sr_ok = bool(np.isclose(sr, ref_sr))
        dur = float(tr.stats.endtime - tr.stats.starttime)
        exp_dur = (tr.stats.npts - 1) / sr
        dur_ok = bool(abs(dur - exp_dur) <= (1.0 / sr + 1e-6))

        crit = sum([
            missing_cnt > 0, nan_cnt > 0, inf_cnt > 0, gaps > 0,
            clipping, dup, all_zero, not sr_ok, not dur_ok
        ])
        val_rows.append({
            "Trace ID": tr.id,
            "Missing": missing_cnt,
            "NaN": nan_cnt,
            "Inf": inf_cnt,
            "Gaps": gaps,
            "Clipping": "Ya" if clipping else "Tidak",
            "Duplicate": "Ya" if dup else "Tidak",
            "Max Const Run": int(max_run + 1),
            "Spikes Pra-P (>10 MAD)": spikes,
            "All-Zero": "Ya" if all_zero else "Tidak",
            "SR Consistent": "Ya" if sr_ok else "Tidak",
            "Npts-Dur Match": "Ya" if dur_ok else "Tidak",
            "Critical Issues": int(crit),
            "Status": "VALID" if crit == 0 else "TIDAK VALID",
        })

    # 5. Segmentation & 6. Preprocessing
    st_before_raw, st_after_raw = Stream(), Stream()
    st_before_dd, st_after_dd = Stream(), Stream()
    st_before_proc, st_after_proc = Stream(), Stream()
    st_full_dd, st_full_proc = Stream(), Stream()
    seg_rows = []

    for tr in st_raw:
        sr = float(tr.stats.sampling_rate)
        npts = int(tr.stats.npts)
        idx_p = int(round(float(p_time - tr.stats.starttime) * sr))
        idx_p = max(1, min(idx_p, npts - 1))
        pre_samples = int(round(pre_p * sr))
        start_b = max(0, idx_p - pre_samples)

        tb = tr.copy()
        tb.data = np.asarray(tr.data[start_b:idx_p], dtype=np.float64)
        tb.stats.starttime = tr.stats.starttime + start_b / sr
        st_before_raw.append(tb)

        post_samples = int(round(post_p * sr))
        end_a = min(npts, idx_p + max(10, post_samples))
        ta = tr.copy()
        ta.data = np.asarray(tr.data[idx_p:end_a], dtype=np.float64)
        ta.stats.starttime = tr.stats.starttime + idx_p / sr
        st_after_raw.append(ta)

        seg_rows.append({
            "Trace ID": tr.id,
            "Sampling Rate (Hz)": sr,
            "P Index": idx_p,
            "Before P Start": str(tb.stats.starttime),
            "Before P Samples": int(tb.stats.npts),
            "Before P Duration (s)": round(tb.stats.npts / sr, 3),
            "After P Start": str(ta.stats.starttime),
            "After P Samples": int(ta.stats.npts),
            "After P Duration (s)": round(ta.stats.npts / sr, 3),
        })

        # Full preprocessing
        tf_dd = tr.copy()
        tf_dd.data = demean_detrend_np(tf_dd.data)
        st_full_dd.append(tf_dd)

        tf_tp = tf_dd.copy()
        tf_tp.taper(max_percentage=taper_pct, type="hann")
        st_full_proc.append(tf_tp)

        # Before P preprocessing
        tb_dd = tb.copy()
        tb_dd.data = demean_detrend_np(tb_dd.data)
        st_before_dd.append(tb_dd)

        tb_tp = tb_dd.copy()
        tb_tp.taper(max_percentage=taper_pct, type="hann")
        st_before_proc.append(tb_tp)

        # After P preprocessing
        ta_dd = ta.copy()
        ta_dd.data = demean_detrend_np(ta_dd.data)
        st_after_dd.append(ta_dd)

        ta_tp = ta_dd.copy()
        ta_tp.taper(max_percentage=taper_pct, type="hann")
        st_after_proc.append(ta_tp)

    # 7. Time-domain Characteristics
    time_rows = []
    for tf, tb, ta in zip(st_full_proc, st_before_proc, st_after_proc):
        for seg_name, tr in [("Full", tf), ("Before P", tb), ("After P", ta)]:
            d = np.asarray(tr.data, dtype=np.float64)
            time_rows.append({
                "Trace ID": tr.id,
                "Segment": seg_name,
                "Mean": float(np.mean(d)),
                "Std Dev": float(np.std(d)),
                "RMS": float(np.sqrt(np.mean(d**2))),
                "Min Amplitude": float(np.min(d)),
                "Max Amplitude": float(np.max(d)),
                "Peak-to-Peak": float(np.max(d) - np.min(d)),
            })

    # 8. FFT Analysis & 9. PSD Welch & 10. Noise & SNR
    fft_rows = []
    psd_rows = []
    psd_band_rows = []
    snr_trace_rows = []
    snr_band_rows = []
    trace_series = {}

    # 11. Bandpass Filtering (Full + separate segments as in Cell 57 & Cell 62)
    st_filtered_full = Stream()
    for tr in st_full_proc:
        tr_f = tr.copy()
        tr_f.filter("bandpass", freqmin=bp_fmin, freqmax=bp_fmax, corners=bp_corners, zerophase=bp_zerophase)
        st_filtered_full.append(tr_f)

    st_before_bp = Stream()
    for tr in st_before_proc:
        tr_f = tr.copy()
        tr_f.filter("bandpass", freqmin=bp_fmin, freqmax=bp_fmax, corners=bp_corners, zerophase=bp_zerophase)
        st_before_bp.append(tr_f)

    st_after_bp = Stream()
    for tr in st_after_proc:
        tr_f = tr.copy()
        tr_f.filter("bandpass", freqmin=bp_fmin, freqmax=bp_fmax, corners=bp_corners, zerophase=bp_zerophase)
        st_after_bp.append(tr_f)

    eval_snr_rows = []
    eval_psd_rows = []
    eval_ret_rows = []
    corr_rows = []

    eps = 1e-30
    for idx in range(len(st_raw)):
        tr_raw = st_raw[idx]
        tid = tr_raw.id
        fs = float(tr_raw.stats.sampling_rate)

        tr_b_raw = st_before_raw[idx]
        tr_a_raw = st_after_raw[idx]
        tr_f_dd = st_full_dd[idx]
        tr_f_pr = st_full_proc[idx]
        tr_b_pr = st_before_proc[idx]
        tr_a_pr = st_after_proc[idx]
        tr_f_bp = st_filtered_full[idx]
        tr_b_bp = st_before_bp[idx]
        tr_a_bp = st_after_bp[idx]

        # FFT Before P & After P
        def calc_fft_one(arr):
            n = len(arr)
            freqs = np.fft.rfftfreq(n, d=1.0 / fs)
            amp = np.abs(np.fft.rfft(arr)) / n
            if n % 2 == 0:
                amp[1:-1] *= 2.0
            else:
                amp[1:] *= 2.0
            f_dom, fc, bw = spectral_summary(freqs, amp, f_min=f_min_analysis)
            m = freqs >= f_min_analysis
            peak_amp = float(amp[m].max()) if np.any(m) else 0.0
            return freqs, amp, float(amp[0]), float(fs / n), f_dom, peak_amp, fc, bw

        fb, ab, dcb, dfb, fdom_b, pamp_b, fcb, bwb = calc_fft_one(tr_b_pr.data)
        fa, aa, dca, dfa, fdom_a, pamp_a, fca, bwa = calc_fft_one(tr_a_pr.data)

        for seg_tag, df_v, dc_v, fd_v, pa_v, fc_v, bw_v in [
            ("Before P", dfb, dcb, fdom_b, pamp_b, fcb, bwb),
            ("After P", dfa, dca, fdom_a, pamp_a, fca, bwa),
        ]:
            fft_rows.append({
                "Trace ID": tid,
                "Segment": seg_tag,
                "Freq Resolution (Hz)": round(df_v, 6),
                "DC Component": round(dc_v, 6),
                "Dominant Freq (Hz)": round(fd_v, 4),
                "Peak Amplitude": round(pa_v, 4),
                "Spectral Centroid (Hz)": round(fc_v, 4),
                "Spectral Bandwidth (Hz)": round(bw_v, 4),
            })

        # PSD Welch Before P & After P
        fp_b, pxx_b = compute_psd_welch(tr_b_pr.data, fs, seg_sec=welch_seg_sec, overlap=welch_overlap)
        fp_a, pxx_a = compute_psd_welch(tr_a_pr.data, fs, seg_sec=welch_seg_sec, overlap=welch_overlap)

        for seg_tag, f_w, p_w, data_arr in [
            ("Before P", fp_b, pxx_b, tr_b_pr.data),
            ("After P", fp_a, pxx_a, tr_a_pr.data),
        ]:
            fd_w, fc_w, bw_w = spectral_summary(f_w, p_w, f_min=f_min_analysis)
            ptot = float(trapezoid(p_w, f_w))
            var_v = float(np.var(data_arr))
            psd_rows.append({
                "Trace ID": tid,
                "Segment": seg_tag,
                "Dominant Freq (Hz)": round(fd_w, 4),
                "Spectral Centroid (Hz)": round(fc_w, 4),
                "Spectral Bandwidth (Hz)": round(bw_w, 4),
                "Total Spectral Power": round(ptot, 4),
                "Signal Variance": round(var_v, 4),
                "PSD / Variance Ratio": round(ptot / max(var_v, eps), 4),
            })
            b_powers = {}
            for b_name, f1, f2 in CFG.PSD_BANDS:
                bm = (f_w >= f1) & (f_w <= f2)
                b_powers[b_name] = float(trapezoid(p_w[bm], f_w[bm])) if np.sum(bm) >= 2 else 0.0
            s4 = sum(b_powers.values())
            b_row = {"Trace ID": tid, "Segment": seg_tag}
            for b_name, _, _ in CFG.PSD_BANDS:
                b_row[f"{b_name} (%)"] = round(100.0 * b_powers[b_name] / max(ptot, eps), 3)
                b_row[f"{b_name} Norm (%)"] = round(100.0 * b_powers[b_name] / max(s4, eps), 3)
            psd_band_rows.append(b_row)

        # Noise Identification & SNR
        n_rms = float(np.sqrt(np.mean(tr_b_pr.data**2)))
        s_rms = float(np.sqrt(np.mean(tr_a_pr.data**2)))
        n_pow = float(np.mean(tr_b_pr.data**2))
        s_pow = float(np.mean(tr_a_pr.data**2))
        bb_snr = float(10.0 * np.log10(max(s_pow, eps) / max(n_pow, eps)))

        pa_fft_pow = np.abs(np.fft.rfft(tr_a_pr.data)) ** 2
        pa_fft_pow[0] = 0.0
        cum_a = np.cumsum(pa_fft_pow) / max(np.sum(pa_fft_pow), eps)
        f95 = float(fa[np.searchsorted(cum_a, 0.95)])
        f999 = float(fa[np.searchsorted(cum_a, 0.999)])

        ptot_nb = float(trapezoid(pxx_b, fp_b))
        ptot_na = float(trapezoid(pxx_a, fp_a))
        dom_n_band, max_nb = "", -1.0
        dom_s_band, max_sa = "", -1.0

        for b_name, f1, f2 in CFG.SNR_BANDS:
            bm = (fp_a >= f1) & (fp_a <= f2)
            pb_val = float(trapezoid(pxx_b[bm], fp_b[bm])) if np.sum(bm) >= 2 else 0.0
            pa_val = float(trapezoid(pxx_a[bm], fp_a[bm])) if np.sum(bm) >= 2 else 0.0
            if pb_val > max_nb:
                max_nb, dom_n_band = pb_val, b_name
            if pa_val > max_sa:
                max_sa, dom_s_band = pa_val, b_name
            snr_band_rows.append({
                "Trace ID": tid,
                "Band": b_name,
                "Noise Power": round(pb_val, 4),
                "Signal Power": round(pa_val, 4),
                "Noise Share (%)": round(100.0 * pb_val / max(ptot_nb, eps), 3),
                "Signal Share (%)": round(100.0 * pa_val / max(ptot_na, eps), 3),
                "SNR (dB)": round(float(10.0 * np.log10(max(pa_val, eps) / max(pb_val, eps))), 3),
            })

        snr_trace_rows.append({
            "Trace ID": tid,
            "Noise RMS": round(n_rms, 4),
            "Signal RMS": round(s_rms, 4),
            "Noise Power": round(n_pow, 4),
            "Signal Power": round(s_pow, 4),
            "Broadband SNR (dB)": round(bb_snr, 3),
            "Dominant Noise Band": dom_n_band,
            "Dominant Signal Band": dom_s_band,
            "Freq 95% Cum Energy (Hz)": round(f95, 4),
            "Freq 99.9% Cum Energy (Hz)": round(f999, 4),
        })

        # Filtering Evaluation
        pn_bef = float(np.mean(tr_b_pr.data**2))
        pn_aft = float(np.mean(tr_b_bp.data**2))
        ps_bef = float(np.mean(tr_a_pr.data**2))
        ps_aft = float(np.mean(tr_a_bp.data**2))
        snr_bef = float(10.0 * np.log10(max(ps_bef, eps) / max(pn_bef, eps)))
        snr_aft = float(10.0 * np.log10(max(ps_aft, eps) / max(pn_aft, eps)))
        eval_snr_rows.append({
            "Trace ID": tid,
            "Noise Power Before": round(pn_bef, 4),
            "Noise Power After": round(pn_aft, 4),
            "Signal Power Before": round(ps_bef, 4),
            "Signal Power After": round(ps_aft, 4),
            "SNR Before (dB)": round(snr_bef, 3),
            "SNR After (dB)": round(snr_aft, 3),
            "Delta SNR (dB)": round(snr_aft - snr_bef, 3),
        })

        # PSD Evaluation (No-Filter After P vs Bandpass After P)
        fp_nf, p_nf = compute_psd_welch(tr_a_pr.data, fs, seg_sec=welch_seg_sec, overlap=welch_overlap)
        fp_bp, p_bp = compute_psd_welch(tr_a_bp.data, fs, seg_sec=welch_seg_sec, overlap=welch_overlap)
        fd_nf, fc_nf, bw_nf = spectral_summary(fp_nf, p_nf, f_min=bp_fmin)
        fd_bp, fc_bp, bw_bp = spectral_summary(fp_bp, p_bp, f_min=bp_fmin)

        pt_nf = float(trapezoid(p_nf, fp_nf))
        pt_bp = float(trapezoid(p_bp, fp_bp))
        in_m = (fp_nf >= bp_fmin) & (fp_nf <= bp_fmax)
        hf_m = fp_nf > bp_fmax

        pin_nf = float(trapezoid(p_nf[in_m], fp_nf[in_m])) if np.sum(in_m) >= 2 else 0.0
        pin_bp = float(trapezoid(p_bp[in_m], fp_bp[in_m])) if np.sum(in_m) >= 2 else 0.0
        phf_nf = float(trapezoid(p_nf[hf_m], fp_nf[hf_m])) if np.sum(hf_m) >= 2 else 0.0
        phf_bp = float(trapezoid(p_bp[hf_m], fp_bp[hf_m])) if np.sum(hf_m) >= 2 else 0.0

        ret_pct = 100.0 * pin_bp / max(pin_nf, eps)
        hf_red_db = float(10.0 * np.log10(max(phf_nf, eps) / max(phf_bp, eps)))
        spec_snr_bef = float(10.0 * np.log10(max(pin_nf, eps) / max(pt_nf - pin_nf, eps)))
        spec_snr_aft = float(10.0 * np.log10(max(pin_bp, eps) / max(pt_bp - pin_bp, eps)))

        eval_psd_rows.append({
            "Trace ID": tid,
            "Dom Freq Before (Hz)": round(fd_nf, 4),
            "Dom Freq After (Hz)": round(fd_bp, 4),
            "Centroid Before (Hz)": round(fc_nf, 4),
            "Centroid After (Hz)": round(fc_bp, 4),
            "Bandwidth Before (Hz)": round(bw_nf, 4),
            "Bandwidth After (Hz)": round(bw_bp, 4),
            "Total Power Before": round(pt_nf, 4),
            "Total Power After": round(pt_bp, 4),
            "In-Band Retention (%)": round(ret_pct, 3),
            "HF Reduction (dB)": round(hf_red_db, 3),
            "Spectral SNR Before (dB)": round(spec_snr_bef, 3),
            "Spectral SNR After (dB)": round(spec_snr_aft, 3),
        })
        eval_ret_rows.append({
            "Trace ID": tid,
            "In-Band Power Before": round(pin_nf, 4),
            "In-Band Power After": round(pin_bp, 4),
            "In-Band Retention (%)": round(ret_pct, 3),
            "HF Power Before": round(phf_nf, 4),
            "HF Power After": round(phf_bp, 4),
            "HF Reduction (dB)": round(hf_red_db, 3),
        })

        # Correlation
        r_full = float(pearsonr(tr_f_pr.data, tr_f_bp.data)[0])
        r_bef = float(pearsonr(tr_b_pr.data, tr_b_bp.data)[0])
        r_aft = float(pearsonr(tr_a_pr.data, tr_a_bp.data)[0])
        corr_rows.append({
            "Trace ID": tid,
            "Pearson r (Full)": round(r_full, 4),
            "Pearson r (Before P)": round(r_bef, 4),
            "Pearson r (After P)": round(r_aft, 4),
        })

        # Downsampled chart series for fast smooth rendering in Next.js
        t_full_rel = tr_raw.times() + float(tr_raw.stats.starttime - p_time)
        t_bef_rel = tr_b_raw.times() + float(tr_b_raw.stats.starttime - p_time)
        t_aft_rel = tr_a_raw.times() + float(tr_a_raw.stats.starttime - p_time)
        t_from_start = tr_raw.times()
        z_mask = (t_from_start >= 0.0) & (t_from_start <= 50.0)

        _, raw_ds = downsample_xy(t_full_rel, tr_raw.data, 2200)
        _, dd_ds = downsample_xy(t_full_rel, tr_f_dd.data, 2200)
        t_ds, pr_ds = downsample_xy(t_full_rel, tr_f_pr.data, 2200)
        _, bp_ds = downsample_xy(t_full_rel, tr_f_bp.data, 2200)

        tb_ds, b_raw_ds = downsample_xy(t_bef_rel, tr_b_raw.data, 1200)
        _, b_pr_ds = downsample_xy(t_bef_rel, tr_b_pr.data, 1200)
        _, b_bp_ds = downsample_xy(t_bef_rel, tr_b_bp.data, 1200)

        ta_ds, a_raw_ds = downsample_xy(t_aft_rel, tr_a_raw.data, 2000)
        _, a_pr_ds = downsample_xy(t_aft_rel, tr_a_pr.data, 2000)
        _, a_bp_ds = downsample_xy(t_aft_rel, tr_a_bp.data, 2000)

        # FFT of filtered After P for evaluation
        fa_bp, aa_bp, _, _, _, _, _, _ = calc_fft_one(tr_a_bp.data)
        fft_b_f, fft_b_a = downsample_xy(fb[1:], ab[1:], 1500)
        fft_a_f, fft_a_a = downsample_xy(fa[1:], aa[1:], 1500)
        _, fft_bp_a = downsample_xy(fa_bp[1:], aa_bp[1:], 1500)

        snr_curve_db = 10.0 * np.log10(np.maximum(pxx_a, eps) / np.maximum(pxx_b, eps))
        cum_f_ds, cum_pct_ds = downsample_xy(fa, cum_a * 100.0, 1200)

        trace_series[tid] = {
            "location": tr_raw.stats.location,
            "channel": tr_raw.stats.channel,
            "full": {
                "t": t_ds,
                "raw": raw_ds,
                "detrended": dd_ds,
                "tapered": pr_ds,
                "filtered": bp_ds,
            },
            "before": {
                "t": tb_ds,
                "raw": b_raw_ds,
                "tapered": b_pr_ds,
                "filtered": b_bp_ds,
            },
            "after": {
                "t": ta_ds,
                "raw": a_raw_ds,
                "tapered": a_pr_ds,
                "filtered": a_bp_ds,
            },
            "zoom_pre_p": {
                "t": [round(float(v), 4) for v in t_from_start[z_mask]],
                "nofilter": [float(v) for v in tr_f_pr.data[z_mask]],
                "filtered": [float(v) for v in tr_f_bp.data[z_mask]],
            },
            "fft": {
                "f_before": fft_b_f,
                "amp_before": fft_b_a,
                "f_after": fft_a_f,
                "amp_after": fft_a_a,
                "amp_filtered": fft_bp_a,
            },
            "psd": {
                "f": [round(float(v), 5) for v in fp_a[1:]],
                "before_db": [round(float(10.0 * np.log10(max(v, eps))), 3) for v in pxx_b[1:]],
                "after_db": [round(float(10.0 * np.log10(max(v, eps))), 3) for v in pxx_a[1:]],
                "filtered_db": [round(float(10.0 * np.log10(max(v, eps))), 3) for v in p_bp[1:]],
                "before_lin": [float(v) for v in pxx_b[1:]],
                "after_lin": [float(v) for v in pxx_a[1:]],
            },
            "snr_curve": {
                "f": [round(float(v), 5) for v in fp_a[1:]],
                "snr_db": [round(float(v), 3) for v in snr_curve_db[1:]],
                "cum_f": cum_f_ds,
                "cum_pct": [round(float(v), 3) for v in cum_pct_ds],
                "f95": round(f95, 4),
                "f999": round(f999, 4),
            },
        }

    # Raw BHZ equality check (00 vs 10)
    st00_z = st_raw.select(location="00", channel="BHZ")
    st10_z = st_raw.select(location="10", channel="BHZ")
    if len(st00_z) > 0 and len(st10_z) > 0:
        d00 = np.asarray(st00_z[0].data)
        d10 = np.asarray(st10_z[0].data)
        raw_eq = {
            "available": True,
            "trace_00": st00_z[0].id,
            "trace_10": st10_z[0].id,
            "npts_00": int(len(d00)),
            "npts_10": int(len(d10)),
            "np_array_equal": bool(np.array_equal(d00, d10)),
            "max_abs_diff": float(np.max(np.abs(d00.astype(np.float64) - d10.astype(np.float64)))) if len(d00) == len(d10) else None,
        }
    else:
        raw_eq = {"available": False, "message": "Pasangan BHZ 00 & 10 tidak lengkap."}

    # Dynamic Conclusion Summary
    mean_snr_b = float(np.mean([r["SNR Before (dB)"] for r in eval_snr_rows]))
    mean_snr_a = float(np.mean([r["SNR After (dB)"] for r in eval_snr_rows]))
    mean_dsnr = float(np.mean([r["Delta SNR (dB)"] for r in eval_snr_rows]))
    mean_ret = float(np.mean([r["In-Band Retention (%)"] for r in eval_ret_rows]))
    mean_hfred = float(np.mean([r["HF Reduction (dB)"] for r in eval_ret_rows]))
    mean_corr = float(np.mean([r["Pearson r (After P)"] for r in corr_rows]))
    mean_f95 = float(np.mean([r["Freq 95% Cum Energy (Hz)"] for r in snr_trace_rows]))
    mean_f999 = float(np.mean([r["Freq 99.9% Cum Energy (Hz)"] for r in snr_trace_rows]))
    rms_b_avg = float(np.mean([r["RMS"] for r in time_rows if r["Segment"] == "Before P"]))
    rms_a_avg = float(np.mean([r["RMS"] for r in time_rows if r["Segment"] == "After P"]))
    dom_fft_avg = float(np.mean([r["Dominant Freq (Hz)"] for r in fft_rows if r["Segment"] == "After P"]))
    psd_cent_avg = float(np.mean([r["Spectral Centroid (Hz)"] for r in psd_rows if r["Segment"] == "After P"]))

    if mean_dsnr > 0 and mean_ret >= 80.0 and mean_corr >= 0.70:
        verdict = "Efektif dan seimbang: meningkatkan SNR sekaligus mempertahankan energi in-band dan bentuk gelombang utama."
    elif mean_dsnr > 0 and mean_ret < 80.0:
        verdict = "Peningkatan SNR disertai atenuasi energi in-band yang cukup besar — perlu kehati-hatian pada batasan passband."
    else:
        verdict = "Reduksi noise frekuensi tinggi berhasil di domain spektral, namun ΔSNR broadband tidak meningkat positif karena dominasi energi sinyal atau noise in-band."

    meta_clean = {k: v for k, v in meta.items() if k != "p_time_utc"}
    valid_cnt = sum(1 for r in val_rows if r["Status"] == "VALID")

    return {
        "meta": meta_clean,
        "logs": logs,
        "params": {
            "pre_p": pre_p,
            "post_p": post_p,
            "taper_pct": taper_pct,
            "f_min_analysis": f_min_analysis,
            "welch_seg_sec": welch_seg_sec,
            "welch_overlap": welch_overlap,
            "bp_fmin": bp_fmin,
            "bp_fmax": bp_fmax,
            "bp_corners": bp_corners,
            "bp_zerophase": bp_zerophase,
            "sampling_rate": float(st_raw[0].stats.sampling_rate),
            "nyquist": nyquist_min,
            "duration": round(float(st_raw[0].stats.endtime - st_raw[0].stats.starttime), 2),
        },
        "validation_summary": {
            "total_traces": len(val_rows),
            "valid_traces": valid_cnt,
            "invalid_traces": len(val_rows) - valid_cnt,
            "total_critical_issues": sum(r["Critical Issues"] for r in val_rows),
            "total_spikes": sum(r["Spikes Pra-P (>10 MAD)"] for r in val_rows),
            "reference_sr": ref_sr,
            "overall_status": "VALID" if valid_cnt == len(val_rows) else "PERLU PERHATIAN",
        },
        "tables": {
            "inventory": inv_rows,
            "validation": val_rows,
            "segmentation": seg_rows,
            "time_domain": time_rows,
            "fft": fft_rows,
            "psd_summary": psd_rows,
            "psd_bands": psd_band_rows,
            "snr_traces": snr_trace_rows,
            "snr_bands": snr_band_rows,
            "eval_snr": eval_snr_rows,
            "eval_psd": eval_psd_rows,
            "eval_retention": eval_ret_rows,
            "correlation": corr_rows,
        },
        "series": trace_series,
        "raw_bhz_equality": raw_eq,
        "conclusion": {
            "mean_snr_before": round(mean_snr_b, 3),
            "mean_snr_after": round(mean_snr_a, 3),
            "mean_delta_snr": round(mean_dsnr, 3),
            "mean_retention_pct": round(mean_ret, 3),
            "mean_hf_reduction_db": round(mean_hfred, 3),
            "mean_corr_after": round(mean_corr, 4),
            "mean_f95": round(mean_f95, 4),
            "mean_f999": round(mean_f999, 4),
            "rms_before": round(rms_b_avg, 2),
            "rms_after": round(rms_a_avg, 2),
            "dom_fft_after": round(dom_fft_avg, 4),
            "psd_centroid_after": round(psd_cent_avg, 4),
            "verdict": verdict,
        },
    }


def run_sensor_comparison_00_10(st_raw: Stream, meta: dict) -> dict:
    """Audit instrument response EarthScope, remove_response (VEL), rotasi ZNE, dan komparasi 00 vs 10."""
    origin_time = obspy.UTCDateTime(meta["origin_time"])
    p_time = meta["p_time_utc"]
    client = Client("EARTHSCOPE")
    inv_resp = client.get_stations(
        network=meta["network"],
        station=meta["station"],
        starttime=origin_time - 3600,
        endtime=origin_time + 3600,
        channel="BH?",
        level="response",
    )

    resp_rows = []
    for net in inv_resp:
        for sta in net:
            for cha in sta:
                sens = (
                    float(cha.response.instrument_sensitivity.value)
                    if cha.response and cha.response.instrument_sensitivity
                    else np.nan
                )
                resp_rows.append({
                    "Location": cha.location_code,
                    "Channel": cha.code,
                    "Sensor": cha.sensor.description if cha.sensor else "-",
                    "Depth (m)": float(cha.depth),
                    "Azimuth (deg)": float(cha.azimuth),
                    "Dip (deg)": float(cha.dip),
                    "Sensitivity": clean_num(sens),
                })

    st_proc = st_raw.copy()
    t0 = max(tr.stats.starttime for tr in st_proc)
    t1 = min(tr.stats.endtime for tr in st_proc)
    st_proc.trim(starttime=t0, endtime=t1, pad=False)

    for tr in st_proc:
        tr.data = np.asarray(tr.data, dtype=np.float64)
        tr.detrend("demean")
        tr.detrend("linear")
        tr.taper(max_percentage=CFG.TAPER_PCT, type="hann")
        tr.remove_response(
            inventory=inv_resp,
            output="VEL",
            pre_filt=CFG.PRE_FILT,
            water_level=CFG.WATER_LEVEL,
        )

    ts = max(tr.stats.starttime for tr in st_proc)
    te = min(tr.stats.endtime for tr in st_proc)
    npts_common = int(np.floor((te - ts) * CFG.TARGET_SR)) + 1
    st_proc.interpolate(sampling_rate=CFG.TARGET_SR, starttime=ts, npts=npts_common, method="lanczos", a=12)

    st_00 = st_proc.select(location="00").copy()
    st_10 = st_proc.select(location="10").copy()
    st_00.rotate(method="->ZNE", inventory=inv_resp)
    st_10.rotate(method="->ZNE", inventory=inv_resp)

    eps = 1e-30
    comp_rows = []
    comp_series = {}
    bands = [
        ("Earthquake Band (0.05-2 Hz)", CFG.EQ_BAND[0], CFG.EQ_BAND[1]),
        ("High-Frequency Band (2-15 Hz)", CFG.HF_BAND[0], CFG.HF_BAND[1]),
    ]

    for b_label, f1, f2 in bands:
        comp_series[b_label] = {}
        for comp in ["Z", "N", "E"]:
            t00 = st_00.select(component=comp)[0].copy()
            t10 = st_10.select(component=comp)[0].copy()
            t00.filter("bandpass", freqmin=f1, freqmax=f2, corners=4, zerophase=True)
            t10.filter("bandpass", freqmin=f1, freqmax=f2, corners=4, zerophase=True)

            fs = float(t00.stats.sampling_rate)
            v00 = t00.data
            v10 = t10.data
            r_p = float(pearsonr(v00, v10)[0])

            a = v00 - np.mean(v00)
            b = v10 - np.mean(v10)
            cc = sg.correlate(b, a, mode="full") / max(np.sqrt(np.sum(a**2) * np.sum(b**2)), eps)
            lags = sg.correlation_lags(len(b), len(a), mode="full")
            bi = int(np.argmax(cc))
            ncc_max = float(cc[bi])
            lag_samp = int(lags[bi])
            lag_sec = float(lag_samp / fs)

            rmse = float(np.sqrt(np.mean((v10 - v00) ** 2)))
            nrmse = float(rmse / max(np.sqrt(np.mean(v00**2)), eps))
            pgv00 = float(np.max(np.abs(v00)))
            pgv10 = float(np.max(np.abs(v10)))
            pgv_ratio = float(pgv10 / max(pgv00, eps))

            nperseg = min(int(round(20.0 * fs)), len(v00))
            fc, cxy = sg.coherence(v00, v10, fs=fs, window="hann", nperseg=nperseg, noverlap=nperseg // 2)
            cm = (fc >= f1) & (fc <= f2)
            mean_coh = float(np.mean(cxy[cm])) if np.any(cm) else 0.0

            p_idx = max(1, min(int(round(float(p_time - t00.stats.starttime) * fs)), len(v00) - 1))
            snr00 = float(10.0 * np.log10(max(np.mean(v00[p_idx:] ** 2), eps) / max(np.mean(v00[:p_idx] ** 2), eps)))
            snr10 = float(10.0 * np.log10(max(np.mean(v10[p_idx:] ** 2), eps) / max(np.mean(v10[:p_idx] ** 2), eps)))

            comp_rows.append({
                "Band": b_label,
                "Component": comp,
                "Pearson r": round(r_p, 4),
                "NCC Max": round(ncc_max, 4),
                "Best Lag (samples)": lag_samp,
                "Best Lag (s)": round(lag_sec, 4),
                "NRMSE": round(nrmse, 4),
                "PGV 00 (m/s)": pgv00,
                "PGV 10 (m/s)": pgv10,
                "PGV Ratio (10/00)": round(pgv_ratio, 4),
                "Mean Coherence": round(mean_coh, 4),
                "SNR Loc 00 (dB)": round(snr00, 3),
                "SNR Loc 10 (dB)": round(snr10, 3),
            })

            t_rel = t00.times() + float(t00.stats.starttime - p_time)
            tds, v00_ds = downsample_xy(t_rel, v00, 1800)
            _, v10_ds = downsample_xy(t_rel, v10, 1800)
            comp_series[b_label][comp] = {
                "t": tds,
                "v00": v00_ds,
                "v10": v10_ds,
                "f_coh": [round(float(x), 4) for x in fc],
                "cxy": [round(float(x), 4) for x in cxy],
                "fmin": f1,
                "fmax": f2,
            }

    return {
        "response_metadata": resp_rows,
        "comparison_table": comp_rows,
        "series": comp_series,
        "info": {
            "common_start": str(ts),
            "npts": npts_common,
            "sampling_rate": CFG.TARGET_SR,
            "pre_filt": CFG.PRE_FILT,
            "water_level": CFG.WATER_LEVEL,
        },
    }
