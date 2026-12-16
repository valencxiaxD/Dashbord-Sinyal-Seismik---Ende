export interface AnalysisParams {
  source_mode: "local" | "fdsn" | "current";
  event_name: string;
  event_mag: number;
  origin_time: string;
  event_lat: number;
  event_lon: number;
  event_depth: number;
  network: string;
  station: string;
  channel: string;
  pre_p: number;
  post_p: number;
  taper_pct: number;
  f_min_analysis: number;
  welch_seg_sec: number;
  welch_overlap: number;
  bp_fmin: number;
  bp_fmax: number;
  bp_corners: number;
  bp_zerophase: boolean;
}

export interface TraceSeries {
  location: string;
  channel: string;
  full: {
    t: number[];
    raw: number[];
    detrended: number[];
    tapered: number[];
    filtered: number[];
  };
  before: {
    t: number[];
    raw: number[];
    tapered: number[];
    filtered: number[];
  };
  after: {
    t: number[];
    raw: number[];
    tapered: number[];
    filtered: number[];
  };
  zoom_pre_p: {
    t: number[];
    nofilter: number[];
    filtered: number[];
  };
  fft: {
    f_before: number[];
    amp_before: number[];
    f_after: number[];
    amp_after: number[];
    amp_filtered: number[];
  };
  psd: {
    f: number[];
    before_db: number[];
    after_db: number[];
    filtered_db: number[];
    before_lin: number[];
    after_lin: number[];
  };
  snr_curve: {
    f: number[];
    snr_db: number[];
    cum_f: number[];
    cum_pct: number[];
    f95: number;
    f999: number;
  };
}

export interface AnalysisResponse {
  meta: {
    source: string;
    status: string;
    event_name: string;
    origin_time: string;
    event_lat: number;
    event_lon: number;
    event_depth: number;
    event_mag: number | null;
    network: string;
    station: string;
    station_lat: number;
    station_lon: number;
    station_elevation: number;
    locations: string[];
    distance_deg: number;
    distance_km: number;
    p_travel_time: number;
    p_time: string;
    s_travel_time: number | null;
    s_time: string | null;
    sp_diff: number | null;
    model: string;
  };
  logs: string[];
  params: {
    pre_p: number;
    post_p: number;
    taper_pct: number;
    f_min_analysis: number;
    welch_seg_sec: number;
    welch_overlap: number;
    bp_fmin: number;
    bp_fmax: number;
    bp_corners: number;
    bp_zerophase: boolean;
    sampling_rate: number;
    nyquist: number;
    duration: number;
  };
  validation_summary: {
    total_traces: number;
    valid_traces: number;
    invalid_traces: number;
    total_critical_issues: number;
    total_spikes: number;
    reference_sr: number;
    overall_status: string;
  };
  tables: {
    inventory: Record<string, any>[];
    validation: Record<string, any>[];
    segmentation: Record<string, any>[];
    time_domain: Record<string, any>[];
    fft: Record<string, any>[];
    psd_summary: Record<string, any>[];
    psd_bands: Record<string, any>[];
    snr_traces: Record<string, any>[];
    snr_bands: Record<string, any>[];
    eval_snr: Record<string, any>[];
    eval_psd: Record<string, any>[];
    eval_retention: Record<string, any>[];
    correlation: Record<string, any>[];
  };
  series: Record<string, TraceSeries>;
  raw_bhz_equality: {
    available: boolean;
    trace_00?: string;
    trace_10?: string;
    npts_00?: number;
    npts_10?: number;
    np_array_equal?: boolean;
    max_abs_diff?: number | null;
    message?: string;
  };
  conclusion: {
    mean_snr_before: number;
    mean_snr_after: number;
    mean_delta_snr: number;
    mean_retention_pct: number;
    mean_hf_reduction_db: number;
    mean_corr_after: number;
    mean_f95: number;
    mean_f999: number;
    rms_before: number;
    rms_after: number;
    dom_fft_after: number;
    psd_centroid_after: number;
    verdict: string;
  };
}

export interface SensorComparisonResponse {
  response_metadata: Record<string, any>[];
  comparison_table: Record<string, any>[];
  series: Record<
    string,
    Record<
      string,
      {
        t: number[];
        v00: number[];
        v10: number[];
        f_coh: number[];
        cxy: number[];
        fmin: number;
        fmax: number;
      }
    >
  >;
  info: {
    common_start: string;
    npts: number;
    sampling_rate: number;
    pre_filt: number[];
    water_level: number;
  };
}
