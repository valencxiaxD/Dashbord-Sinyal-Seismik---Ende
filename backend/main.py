import io
import os
from fastapi import FastAPI, UploadFile, File, Form, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, StreamingResponse
from pydantic import BaseModel
import obspy

from seismic_engine import (
    CFG,
    route,
    compute_travel_times,
    load_miniseed_source,
    fetch_earthscope_source,
    run_complete_analysis,
    run_sensor_comparison_00_10,
)

app = FastAPI(title="Ende Earthquake Seismic Analysis API", version="1.1.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

STATE = {
    "stream": None,
    "meta": None,
    "logs": [],
    "uploaded_bytes": None,
    "uploaded_name": None,
}


class AnalyzeRequest(BaseModel):
    source_mode: str = "local"
    event_name: str = CFG.EVENT_NAME
    event_mag: float = CFG.EVENT_MAG
    origin_time: str = str(CFG.ORIGIN_TIME)
    event_lat: float = CFG.EVENT_LAT
    event_lon: float = CFG.EVENT_LON
    event_depth: float = CFG.EVENT_DEPTH
    network: str = CFG.NETWORK
    station: str = CFG.STATION
    channel: str = CFG.CHANNEL_PATTERN
    pre_p: float = CFG.PRE_P
    post_p: float = CFG.POST_P
    taper_pct: float = CFG.TAPER_PCT
    f_min_analysis: float = CFG.F_MIN
    welch_seg_sec: float = CFG.WELCH_SEG_SEC
    welch_overlap: float = CFG.WELCH_OVERLAP
    bp_fmin: float = CFG.F_MIN
    bp_fmax: float = CFG.F_MAX
    bp_corners: int = CFG.FILTER_CORNERS
    bp_zerophase: bool = CFG.ZERO_PHASE


@app.get("/api/health")
def health():
    return {"status": "ok", "has_stream": STATE["stream"] is not None}


@app.post("/api/analyze")
def analyze(req: AnalyzeRequest):
    try:
        if req.source_mode == "fdsn":
            st, meta, logs = fetch_earthscope_source(
                origin_time_str=req.origin_time,
                event_lat=req.event_lat,
                event_lon=req.event_lon,
                event_depth=req.event_depth,
                event_name=req.event_name,
                event_mag=req.event_mag,
                network=req.network,
                station=req.station,
                channel=req.channel,
                pre_p=req.pre_p,
                post_p=req.post_p,
            )
            STATE["stream"] = st
            STATE["meta"] = meta
            STATE["logs"] = logs
            STATE["uploaded_bytes"] = None
            STATE["uploaded_name"] = None
        elif req.source_mode == "current" and STATE["stream"] is not None:
            if STATE["uploaded_bytes"] is not None:
                st, meta, logs = load_miniseed_source(
                    uploaded_bytes=STATE["uploaded_bytes"],
                    uploaded_name=STATE["uploaded_name"],
                    origin_time_str=req.origin_time,
                    event_lat=req.event_lat,
                    event_lon=req.event_lon,
                    event_depth=req.event_depth,
                    event_name=req.event_name,
                    event_mag=req.event_mag,
                    try_fdsn=False,
                )
            elif STATE["meta"] and STATE["meta"].get("source") == "EarthScope FDSN Live":
                origin_utc = obspy.UTCDateTime(req.origin_time)
                tt = compute_travel_times(
                    req.event_lat,
                    req.event_lon,
                    req.event_depth,
                    STATE["meta"]["station_lat"],
                    STATE["meta"]["station_lon"],
                    origin_utc,
                )
                first_tr = STATE["stream"][0]
                if not (first_tr.stats.starttime <= tt["p_time"] <= first_tr.stats.endtime):
                    tt["p_time"] = first_tr.stats.starttime + req.pre_p
                meta = dict(STATE["meta"])
                meta.update({
                    "event_name": req.event_name,
                    "event_mag": req.event_mag,
                    "origin_time": str(origin_utc),
                    "event_lat": req.event_lat,
                    "event_lon": req.event_lon,
                    "event_depth": req.event_depth,
                    "distance_deg": round(tt["distance_deg"], 4),
                    "distance_km": round(tt["distance_km"], 2),
                    "p_travel_time": round(tt["p_travel_time"], 2),
                    "p_time": str(tt["p_time"]),
                    "s_travel_time": round(tt["s_travel_time"], 2) if tt["s_travel_time"] == tt["s_travel_time"] else None,
                    "s_time": str(tt["s_time"]) if tt["s_time"] else None,
                    "sp_diff": round(tt["sp_diff"], 2) if tt["sp_diff"] == tt["sp_diff"] else None,
                    "p_time_utc": tt["p_time"],
                })
                st = STATE["stream"]
                logs = STATE["logs"]
            else:
                st, meta, logs = load_miniseed_source(
                    origin_time_str=req.origin_time,
                    event_lat=req.event_lat,
                    event_lon=req.event_lon,
                    event_depth=req.event_depth,
                    event_name=req.event_name,
                    event_mag=req.event_mag,
                    try_fdsn=False,
                )
            STATE["stream"] = st
            STATE["meta"] = meta
            STATE["logs"] = logs
        else:
            st, meta, logs = load_miniseed_source(
                origin_time_str=req.origin_time,
                event_lat=req.event_lat,
                event_lon=req.event_lon,
                event_depth=req.event_depth,
                event_name=req.event_name,
                event_mag=req.event_mag,
                try_fdsn=False,
            )
            STATE["stream"] = st
            STATE["meta"] = meta
            STATE["logs"] = logs
            STATE["uploaded_bytes"] = None
            STATE["uploaded_name"] = None

        return run_complete_analysis(
            st_raw=STATE["stream"],
            meta=STATE["meta"],
            logs=STATE["logs"],
            pre_p=req.pre_p,
            post_p=req.post_p,
            taper_pct=req.taper_pct,
            f_min_analysis=req.f_min_analysis,
            welch_seg_sec=req.welch_seg_sec,
            welch_overlap=req.welch_overlap,
            bp_fmin=req.bp_fmin,
            bp_fmax=req.bp_fmax,
            bp_corners=req.bp_corners,
            bp_zerophase=req.bp_zerophase,
        )
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc))


@app.post("/api/upload")
async def upload_miniseed(
    file: UploadFile = File(...),
    event_name: str = Form(CFG.EVENT_NAME),
    event_mag: float = Form(CFG.EVENT_MAG),
    origin_time: str = Form(str(CFG.ORIGIN_TIME)),
    event_lat: float = Form(CFG.EVENT_LAT),
    event_lon: float = Form(CFG.EVENT_LON),
    event_depth: float = Form(CFG.EVENT_DEPTH),
    pre_p: float = Form(CFG.PRE_P),
    post_p: float = Form(CFG.POST_P),
    taper_pct: float = Form(CFG.TAPER_PCT),
    f_min_analysis: float = Form(CFG.F_MIN),
    welch_seg_sec: float = Form(CFG.WELCH_SEG_SEC),
    welch_overlap: float = Form(CFG.WELCH_OVERLAP),
    bp_fmin: float = Form(CFG.F_MIN),
    bp_fmax: float = Form(CFG.F_MAX),
    bp_corners: int = Form(CFG.FILTER_CORNERS),
    bp_zerophase: bool = Form(CFG.ZERO_PHASE),
):
    try:
        raw_bytes = await file.read()
        st, meta, logs = load_miniseed_source(
            uploaded_bytes=raw_bytes,
            uploaded_name=file.filename,
            origin_time_str=origin_time,
            event_lat=event_lat,
            event_lon=event_lon,
            event_depth=event_depth,
            event_name=event_name,
            event_mag=event_mag,
            try_fdsn=False,
        )
        STATE["stream"] = st
        STATE["meta"] = meta
        STATE["logs"] = logs
        STATE["uploaded_bytes"] = raw_bytes
        STATE["uploaded_name"] = file.filename

        return run_complete_analysis(
            st_raw=st,
            meta=meta,
            logs=logs,
            pre_p=pre_p,
            post_p=post_p,
            taper_pct=taper_pct,
            f_min_analysis=f_min_analysis,
            welch_seg_sec=welch_seg_sec,
            welch_overlap=welch_overlap,
            bp_fmin=bp_fmin,
            bp_fmax=bp_fmax,
            bp_corners=bp_corners,
            bp_zerophase=bp_zerophase,
        )
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc))


@app.post("/api/sensor-comparison")
def sensor_comparison():
    try:
        if STATE["stream"] is None:
            st, meta, logs = load_miniseed_source(try_fdsn=False)
            STATE["stream"] = st
            STATE["meta"] = meta
            STATE["logs"] = logs
        return run_sensor_comparison_00_10(STATE["stream"], STATE["meta"])
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc))


@app.get("/api/download-miniseed")
def download_miniseed():
    if STATE["uploaded_bytes"] is not None:
        fname = STATE["uploaded_name"] or "uploaded_seismic.miniseed"
        return StreamingResponse(
            io.BytesIO(STATE["uploaded_bytes"]),
            media_type="application/octet-stream",
            headers={"Content-Disposition": f'attachment; filename="{fname}"'},
        )
    if STATE["stream"] is not None and STATE["meta"] and STATE["meta"].get("source") == "EarthScope FDSN Live":
        buf = io.BytesIO()
        STATE["stream"].write(buf, format="MSEED")
        buf.seek(0)
        fname = f"{STATE['meta']['network']}_{STATE['meta']['station']}_fdsn.miniseed"
        return StreamingResponse(
            buf,
            media_type="application/octet-stream",
            headers={"Content-Disposition": f'attachment; filename="{fname}"'},
        )
    path = route(CFG.name_data, CFG.dir_input)
    if not path or not os.path.exists(path):
        raise HTTPException(status_code=404, detail="File MiniSEED tidak ditemukan.")
    return FileResponse(path, filename=CFG.name_data, media_type="application/octet-stream")
