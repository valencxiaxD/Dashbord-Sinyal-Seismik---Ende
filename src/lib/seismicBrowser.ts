import type { AnalysisParams, AnalysisResponse } from "@/types/seismic";

export interface BrowserTrace {
  id: string;
  network: string;
  station: string;
  location: string;
  channel: string;
  startTime: number;
  sampleRate: number;
  samples: Float64Array;
}

const STATION_LAT = -5.0142;
const STATION_LON = 119.7517;
const EPSILON = 1e-30;
const PSD_BANDS = [
  ["0.05-0.5 Hz", 0.05, 0.5],
  ["0.5-2 Hz", 0.5, 2],
  ["2-5 Hz", 2, 5],
  ["5-20 Hz", 5, 20],
] as const;
const SNR_BANDS = [
  ["0-0.05 Hz", 0, 0.05],
  ...PSD_BANDS,
] as const;

export async function decodeMiniSeed(
  buffer: ArrayBuffer,
  sourceName: string
): Promise<BrowserTrace[]> {
  const { miniseed } = await import("seisplotjs");
  const records = miniseed.parseDataRecords(buffer);

  if (records.length === 0) {
    throw new Error("File MiniSEED tidak berisi data seismik.");
  }

  const traces: BrowserTrace[] = [];
  miniseed.byChannel(records).forEach((channelRecords, id) => {
    const ordered = [...channelRecords].sort(
      (a, b) => a.header.startTime.toMillis() - b.header.startTime.toMillis()
    );
    const first = ordered[0].header;
    const samples: number[] = [];

    for (let index = 0; index < ordered.length; index += 1) {
      const record = ordered[index];
      if (record.header.sampleRate !== first.sampleRate) {
        throw new Error(`Sampling rate tidak konsisten pada trace ${id}.`);
      }
      if (index > 0) {
        const previous = ordered[index - 1].header;
        const expectedStart =
          previous.endTime.toMillis() + 1000 / first.sampleRate;
        if (
          Math.abs(record.header.startTime.toMillis() - expectedStart) >
          1500 / first.sampleRate
        ) {
          throw new Error(
            `Trace ${id} memiliki gap atau overlap; pastikan file berisi segmen kontinu.`
          );
        }
      }
      const decoded = record.decompress();
      for (let sample = 0; sample < decoded.length; sample += 1) {
        samples.push(decoded[sample]);
      }
    }

    traces.push({
      id,
      network: first.netCode,
      station: first.staCode,
      location: first.locCode,
      channel: first.chanCode,
      startTime: first.startTime.toMillis(),
      sampleRate: first.sampleRate,
      samples: Float64Array.from(samples),
    });
  });

  if (traces.length === 0) {
    throw new Error(`Tidak ada trace yang dapat dibaca dari ${sourceName}.`);
  }
  return traces.sort((a, b) => a.id.localeCompare(b.id));
}

function nextPowerOfTwo(value: number): number {
  let size = 1;
  while (size < value) size *= 2;
  return size;
}

function fft(input: ArrayLike<number>): { real: Float64Array; imag: Float64Array } {
  const size = nextPowerOfTwo(input.length);
  const real = new Float64Array(size);
  const imag = new Float64Array(size);
  for (let index = 0; index < input.length; index += 1) real[index] = input[index];

  for (let i = 1, j = 0; i < size; i += 1) {
    let bit = size >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      [real[i], real[j]] = [real[j], real[i]];
      [imag[i], imag[j]] = [imag[j], imag[i]];
    }
  }

  for (let width = 2; width <= size; width *= 2) {
    const angle = (-2 * Math.PI) / width;
    const stepReal = Math.cos(angle);
    const stepImag = Math.sin(angle);
    for (let start = 0; start < size; start += width) {
      let twiddleReal = 1;
      let twiddleImag = 0;
      const half = width >> 1;
      for (let offset = 0; offset < half; offset += 1) {
        const even = start + offset;
        const odd = even + half;
        const productReal =
          twiddleReal * real[odd] - twiddleImag * imag[odd];
        const productImag =
          twiddleReal * imag[odd] + twiddleImag * real[odd];
        real[odd] = real[even] - productReal;
        imag[odd] = imag[even] - productImag;
        real[even] += productReal;
        imag[even] += productImag;
        const nextReal =
          twiddleReal * stepReal - twiddleImag * stepImag;
        twiddleImag =
          twiddleReal * stepImag + twiddleImag * stepReal;
        twiddleReal = nextReal;
      }
    }
  }
  return { real, imag };
}

function detrend(samples: ArrayLike<number>): Float64Array {
  const count = samples.length;
  const output = new Float64Array(count);
  if (count === 0) return output;
  let mean = 0;
  for (let i = 0; i < count; i += 1) mean += samples[i];
  mean /= count;

  const center = (count - 1) / 2;
  let numerator = 0;
  let denominator = 0;
  for (let i = 0; i < count; i += 1) {
    const x = i - center;
    numerator += x * (samples[i] - mean);
    denominator += x * x;
  }
  const slope = denominator === 0 ? 0 : numerator / denominator;
  for (let i = 0; i < count; i += 1) {
    output[i] = samples[i] - mean - slope * (i - center);
  }
  return output;
}

function taper(samples: ArrayLike<number>, percentage: number): Float64Array {
  const output = Float64Array.from(samples);
  const edge = Math.floor(output.length * percentage);
  if (edge < 2) return output;
  for (let i = 0; i < edge; i += 1) {
    const weight = 0.5 * (1 - Math.cos((Math.PI * i) / (edge - 1)));
    output[i] *= weight;
    output[output.length - 1 - i] *= weight;
  }
  return output;
}

function stats(samples: ArrayLike<number>) {
  let sum = 0;
  let sumSquares = 0;
  let min = Infinity;
  let max = -Infinity;
  for (let i = 0; i < samples.length; i += 1) {
    const value = samples[i];
    sum += value;
    sumSquares += value * value;
    min = Math.min(min, value);
    max = Math.max(max, value);
  }
  const mean = sum / Math.max(1, samples.length);
  const variance = Math.max(0, sumSquares / Math.max(1, samples.length) - mean * mean);
  return {
    mean,
    variance,
    std: Math.sqrt(variance),
    rms: Math.sqrt(sumSquares / Math.max(1, samples.length)),
    min: samples.length ? min : 0,
    max: samples.length ? max : 0,
  };
}

function periodogram(
  samples: ArrayLike<number>,
  sampleRate: number
): { frequencies: number[]; power: number[]; amplitude: number[] } {
  const transformed = fft(samples);
  const bins = transformed.real.length / 2 + 1;
  const frequencies = new Array<number>(bins);
  const power = new Array<number>(bins);
  const amplitude = new Array<number>(bins);
  for (let i = 0; i < bins; i += 1) {
    const magnitude = Math.hypot(transformed.real[i], transformed.imag[i]);
    frequencies[i] = (i * sampleRate) / transformed.real.length;
    amplitude[i] =
      (magnitude / samples.length) *
      (i === 0 || i === bins - 1 ? 1 : 2);
    power[i] = magnitude * magnitude;
  }
  return { frequencies, power, amplitude };
}

function welch(
  samples: ArrayLike<number>,
  sampleRate: number,
  segmentSeconds: number,
  overlap: number
): { frequencies: number[]; density: number[] } {
  const segmentLength = Math.min(
    Math.max(2, Math.round(segmentSeconds * sampleRate)),
    samples.length
  );
  const overlapLength = Math.min(
    segmentLength - 1,
    Math.round(segmentLength * overlap)
  );
  const step = Math.max(1, segmentLength - overlapLength);
  const fftSize = nextPowerOfTwo(segmentLength);
  const bins = fftSize / 2 + 1;
  const density = new Float64Array(bins);
  const window = new Float64Array(segmentLength);
  let windowPower = 0;
  for (let i = 0; i < segmentLength; i += 1) {
    window[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / segmentLength);
    windowPower += window[i] * window[i];
  }

  let segmentCount = 0;
  for (let start = 0; start + segmentLength <= samples.length; start += step) {
    let mean = 0;
    for (let i = 0; i < segmentLength; i += 1) mean += samples[start + i];
    mean /= segmentLength;
    const segment = new Float64Array(segmentLength);
    for (let i = 0; i < segmentLength; i += 1) {
      segment[i] = (samples[start + i] - mean) * window[i];
    }
    const transformed = fft(segment);
    for (let i = 0; i < bins; i += 1) {
      const oneSided = i === 0 || i === bins - 1 ? 1 : 2;
      density[i] +=
        (oneSided *
          (transformed.real[i] ** 2 + transformed.imag[i] ** 2)) /
        (sampleRate * windowPower);
    }
    segmentCount += 1;
  }

  const divisor = Math.max(1, segmentCount);
  const stepHz = sampleRate / fftSize;
  return {
    frequencies: Array.from({ length: bins }, (_, i) => i * stepHz),
    density: Array.from(density, (value) => value / divisor),
  };
}

function integrate(y: number[], x: number[]): number {
  let area = 0;
  for (let i = 1; i < Math.min(x.length, y.length); i += 1) {
    area += ((y[i] + y[i - 1]) * (x[i] - x[i - 1])) / 2;
  }
  return area;
}

function spectralSummary(
  frequencies: number[],
  power: number[],
  minimumFrequency: number
) {
  const selected = frequencies
    .map((frequency, index) => ({ frequency, power: power[index] }))
    .filter((point) => point.frequency >= minimumFrequency);
  if (selected.length === 0) return { dominant: 0, centroid: 0, bandwidth: 0 };
  const selectedFrequencies = selected.map((point) => point.frequency);
  const selectedPower = selected.map((point) => point.power);
  let peakIndex = 0;
  for (let index = 1; index < selectedPower.length; index += 1) {
    if (selectedPower[index] > selectedPower[peakIndex]) peakIndex = index;
  }
  const total = integrate(selectedPower, selectedFrequencies);
  if (total <= 0) return { dominant: 0, centroid: 0, bandwidth: 0 };
  const centroid =
    integrate(
      selectedPower.map((value, index) => value * selectedFrequencies[index]),
      selectedFrequencies
    ) / total;
  const variance =
    integrate(
      selectedPower.map(
        (value, index) => value * (selectedFrequencies[index] - centroid) ** 2
      ),
      selectedFrequencies
    ) / total;
  return {
    dominant: selectedFrequencies[peakIndex],
    centroid,
    bandwidth: Math.sqrt(Math.max(0, variance)),
  };
}

function frequenciesDownsampled(
  frequencies: number[],
  values: number[],
  maximum: number
): { frequencies: number[]; values: number[] } {
  const stride = Math.max(1, Math.ceil(frequencies.length / maximum));
  const outF: number[] = [];
  const outV: number[] = [];
  for (let i = 0; i < frequencies.length; i += stride) {
    outF.push(frequencies[i]);
    outV.push(values[i]);
  }
  return { frequencies: outF, values: outV };
}

function correlation(a: ArrayLike<number>, b: ArrayLike<number>): number {
  const length = Math.min(a.length, b.length);
  const sa = stats(a);
  const sb = stats(b);
  let covariance = 0;
  for (let i = 0; i < length; i += 1) {
    covariance += (a[i] - sa.mean) * (b[i] - sb.mean);
  }
  const denominator = Math.sqrt(sa.variance * sb.variance) * length;
  return denominator > 0 ? covariance / denominator : 0;
}

function median(values: number[]): number {
  if (!values.length) return 0;
  const ordered = [...values].sort((a, b) => a - b);
  const middle = Math.floor(ordered.length / 2);
  return ordered.length % 2
    ? ordered[middle]
    : (ordered[middle - 1] + ordered[middle]) / 2;
}

function round(value: number, digits = 4): number {
  const factor = 10 ** digits;
  return Number.isFinite(value) ? Math.round(value * factor) / factor : 0;
}

function sumBand(
  frequencies: number[],
  density: number[],
  low: number,
  high: number
): number {
  const selected = frequencies
    .map((frequency, index) => ({ frequency, power: density[index] }))
    .filter((point) => point.frequency >= low && point.frequency <= high);
  return selected.length > 1
    ? integrate(
        selected.map((point) => point.power),
        selected.map((point) => point.frequency)
      )
    : 0;
}

async function butterworth(
  samples: ArrayLike<number>,
  sampleRate: number,
  params: AnalysisParams
): Promise<Float64Array> {
  const { filter } = await import("seisplotjs");
  const apply = (input: Float64Array) => {
    const iir = filter.createButterworth(
      params.bp_corners,
      filter.BAND_PASS,
      params.bp_fmin,
      params.bp_fmax,
      1 / sampleRate
    );
    const source = Float32Array.from(input);
    const destination = new Float32Array(source.length);
    iir.filter(source, destination);
    return Float64Array.from(destination);
  };

  const forward = apply(Float64Array.from(samples));
  if (!params.bp_zerophase) return forward;
  const reversed = Float64Array.from(forward).reverse();
  return apply(reversed).reverse();
}

function distanceKm(
  latitude: number,
  longitude: number,
  stationLatitude: number,
  stationLongitude: number
): number {
  const radians = (degrees: number) => (degrees * Math.PI) / 180;
  const dLat = radians(stationLatitude - latitude);
  const dLon = radians(stationLongitude - longitude);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(radians(latitude)) *
      Math.cos(radians(stationLatitude)) *
      Math.sin(dLon / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export async function analyzeInBrowser(
  traces: BrowserTrace[],
  params: AnalysisParams,
  sourceName: string
): Promise<AnalysisResponse> {
  if (traces.length === 0) throw new Error("Tidak ada trace untuk dianalisis.");
  const nyquist = Math.min(...traces.map((trace) => trace.sampleRate / 2));
  const numericParams = [
    params.bp_fmin,
    params.bp_fmax,
    params.pre_p,
    params.post_p,
    params.taper_pct,
    params.f_min_analysis,
    params.welch_seg_sec,
    params.welch_overlap,
  ];
  if (numericParams.some((value) => !Number.isFinite(value))) {
    throw new Error("Semua parameter analisis harus berupa angka yang valid.");
  }
  if (
    params.bp_fmin <= 0 ||
    params.bp_fmin >= params.bp_fmax ||
    params.bp_fmax >= nyquist
  ) {
    throw new Error(
      `Batas filter harus memenuhi 0 < minimum < maksimum < ${nyquist} Hz.`
    );
  }
  if (params.pre_p <= 0 || params.post_p <= 0) {
    throw new Error("Durasi segmen pra-P dan pasca-P harus lebih besar dari 0.");
  }
  if (
    !Number.isFinite(params.event_lat) ||
    params.event_lat < -90 ||
    params.event_lat > 90 ||
    !Number.isFinite(params.event_lon) ||
    params.event_lon < -180 ||
    params.event_lon > 180 ||
    !Number.isFinite(Date.parse(params.origin_time))
  ) {
    throw new Error("Koordinat event atau waktu origin tidak valid.");
  }

  const sampleRate = traces[0].sampleRate;
  if (
    traces.some(
      (trace) => Math.abs(trace.sampleRate - sampleRate) > 1e-6
    )
  ) {
    throw new Error(
      "Semua trace dalam satu file harus memiliki sampling rate yang sama."
    );
  }
  if (
    !Number.isInteger(params.bp_corners) ||
    params.bp_corners < 1 ||
    params.bp_corners > 8 ||
    params.welch_seg_sec <= 0 ||
    params.welch_overlap < 0 ||
    params.welch_overlap >= 1 ||
    params.taper_pct < 0 ||
    params.taper_pct > 0.5 ||
    params.f_min_analysis < 0 ||
    params.f_min_analysis >= nyquist
  ) {
    throw new Error("Parameter filter, taper, atau Welch PSD tidak valid.");
  }
  const pIndexByTrace = traces.map((trace) => {
    if (trace.samples.length < 32) {
      throw new Error(`Trace ${trace.id} terlalu pendek untuk dianalisis.`);
    }
    return Math.max(
      16,
      Math.min(trace.samples.length - 16, Math.round(60 * trace.sampleRate))
    );
  });
  const processed = await Promise.all(
    traces.map(async (trace, traceIndex) => {
      const { samples } = trace;
      if (samples.some((value) => !Number.isFinite(value))) {
        throw new Error(`Trace ${trace.id} kosong atau mengandung data non-finite.`);
      }
      const pIndex = pIndexByTrace[traceIndex];
      const preCount = Math.max(1, Math.round(params.pre_p * trace.sampleRate));
      const postCount = Math.max(1, Math.round(params.post_p * trace.sampleRate));
      const preStart = Math.max(0, pIndex - preCount);
      const postEnd = Math.min(samples.length, pIndex + postCount);
      const before = samples.slice(preStart, pIndex);
      const after = samples.slice(pIndex, postEnd);
      const fullDetrended = detrend(samples);
      const fullTapered = taper(fullDetrended, params.taper_pct);
      const beforeTapered = taper(detrend(before), params.taper_pct);
      const afterTapered = taper(detrend(after), params.taper_pct);
      const [fullFiltered, beforeFiltered, afterFiltered] = await Promise.all([
        butterworth(fullTapered, trace.sampleRate, params),
        butterworth(beforeTapered, trace.sampleRate, params),
        butterworth(afterTapered, trace.sampleRate, params),
      ]);

      const beforeFft = periodogram(beforeTapered, trace.sampleRate);
      const afterFft = periodogram(afterTapered, trace.sampleRate);
      const filteredFft = periodogram(afterFiltered, trace.sampleRate);
      const beforePsd = welch(
        beforeTapered,
        trace.sampleRate,
        params.welch_seg_sec,
        params.welch_overlap
      );
      const afterPsd = welch(
        afterTapered,
        trace.sampleRate,
        params.welch_seg_sec,
        params.welch_overlap
      );
      const filteredPsd = welch(
        afterFiltered,
        trace.sampleRate,
        params.welch_seg_sec,
        params.welch_overlap
      );
      return {
        trace,
        pIndex,
        preStart,
        postEnd,
        before,
        after,
        fullDetrended,
        fullTapered,
        fullFiltered,
        beforeTapered,
        afterTapered,
        beforeFiltered,
        afterFiltered,
        beforeFft,
        afterFft,
        filteredFft,
        beforePsd,
        afterPsd,
        filteredPsd,
      };
    })
  );

  const inventory: Record<string, unknown>[] = [];
  const validation: Record<string, unknown>[] = [];
  const segmentation: Record<string, unknown>[] = [];
  const timeDomain: Record<string, unknown>[] = [];
  const fftRows: Record<string, unknown>[] = [];
  const psdRows: Record<string, unknown>[] = [];
  const psdBands: Record<string, unknown>[] = [];
  const snrTraces: Record<string, unknown>[] = [];
  const snrBands: Record<string, unknown>[] = [];
  const evalSnr: Record<string, unknown>[] = [];
  const evalPsd: Record<string, unknown>[] = [];
  const evalRetention: Record<string, unknown>[] = [];
  const correlations: Record<string, unknown>[] = [];
  const series: AnalysisResponse["series"] = {};

  for (const result of processed) {
    const {
      trace,
      pIndex,
      preStart,
      postEnd,
      before,
      after,
      fullDetrended,
      fullTapered,
      fullFiltered,
      beforeTapered,
      afterTapered,
      beforeFiltered,
      afterFiltered,
      beforeFft,
      afterFft,
      filteredFft,
      beforePsd,
      afterPsd,
      filteredPsd,
    } = result;
    const duration = (trace.samples.length - 1) / trace.sampleRate;
    const pTime = trace.startTime + (pIndex * 1000) / trace.sampleRate;
    const timeDomainSets = [
      ["Full", fullTapered],
      ["Before P", beforeTapered],
      ["After P", afterTapered],
    ] as const;
    inventory.push({
      "Trace ID": trace.id,
      Network: trace.network,
      Station: trace.station,
      Location: trace.location,
      Channel: trace.channel,
      "Start Time (UTC)": new Date(trace.startTime).toISOString(),
      "End Time (UTC)": new Date(
        trace.startTime + duration * 1000
      ).toISOString(),
      "Sampling Rate (Hz)": trace.sampleRate,
      "Delta (s)": 1 / trace.sampleRate,
      "Samples (npts)": trace.samples.length,
      "Duration (s)": round(duration),
      "Nyquist (Hz)": trace.sampleRate / 2,
      "Rel Start to P (s)": round(-pIndex / trace.sampleRate, 3),
      "Rel End to P (s)": round(
        duration - pIndex / trace.sampleRate,
        3
      ),
    });

    const finite = Array.from(trace.samples).filter(Number.isFinite);
    const sampleStats = stats(trace.samples);
    const minimum = sampleStats.min;
    const maximum = sampleStats.max;
    const differences = finite.slice(1).map((value, index) => value - finite[index]);
    const preDifferences = differences.slice(
      0,
      Math.max(0, Math.round(params.pre_p * trace.sampleRate) - 1)
    );
    const medianDifference = median(preDifferences);
    const mad =
      median(preDifferences.map((value) => Math.abs(value - medianDifference))) *
      1.4826;
    const spikes =
      mad > 0
        ? preDifferences.filter(
            (value) => Math.abs(value - medianDifference) > 10 * mad
          ).length
        : 0;
    const maxRun = (() => {
      let longest = 1;
      let current = 1;
      for (let i = 1; i < finite.length; i += 1) {
        current = finite[i] === finite[i - 1] ? current + 1 : 1;
        longest = Math.max(longest, current);
      }
      return longest;
    })();
    const allZero = finite.length === 0 || finite.every((value) => value === 0);
    const clippedValues = finite.filter(
      (value) => value === maximum || value === minimum
    ).length;
    const clipping = clippedValues > 2;
    const criticalIssues = Number(allZero) + Number(clipping);
    validation.push({
      "Trace ID": trace.id,
      Missing: 0,
      NaN: 0,
      Inf: 0,
      Gaps: 0,
      Clipping: clipping ? "Ya" : "Tidak",
      Duplicate: "Tidak",
      "Max Const Run": maxRun,
      "Spikes Pra-P (>10 MAD)": spikes,
      "All-Zero": allZero ? "Ya" : "Tidak",
      "SR Consistent": "Ya",
      "Npts-Dur Match": "Ya",
      "Critical Issues": criticalIssues,
      Status: criticalIssues === 0 ? "VALID" : "TIDAK VALID",
    });
    segmentation.push({
      "Trace ID": trace.id,
      "Sampling Rate (Hz)": trace.sampleRate,
      "P Index": pIndex,
      "Before P Start": new Date(
        trace.startTime + (preStart * 1000) / trace.sampleRate
      ).toISOString(),
      "Before P Samples": before.length,
      "Before P Duration (s)": round(before.length / trace.sampleRate, 3),
      "After P Start": new Date(pTime).toISOString(),
      "After P Samples": after.length,
      "After P Duration (s)": round(after.length / trace.sampleRate, 3),
    });
    for (const [segmentName, values] of timeDomainSets) {
      const summary = stats(values);
      timeDomain.push({
        "Trace ID": trace.id,
        Segment: segmentName,
        Mean: summary.mean,
        "Std Dev": summary.std,
        RMS: summary.rms,
        "Min Amplitude": summary.min,
        "Max Amplitude": summary.max,
        "Peak-to-Peak": summary.max - summary.min,
      });
    }

    for (const [segmentName, spectrum] of [
      ["Before P", beforeFft],
      ["After P", afterFft],
    ] as const) {
      const summary = spectralSummary(
        spectrum.frequencies,
        spectrum.power,
        params.f_min_analysis
      );
      let peak = 0;
      spectrum.amplitude.forEach((value, index) => {
        if (
          spectrum.frequencies[index] >= params.f_min_analysis &&
          value > peak
        ) {
          peak = value;
        }
      });
      fftRows.push({
        "Trace ID": trace.id,
        Segment: segmentName,
        "Freq Resolution (Hz)": round(
          trace.sampleRate / nextPowerOfTwo(
            segmentName === "Before P" ? before.length : after.length
          ),
          6
        ),
        "DC Component": round(spectrum.amplitude[0], 6),
        "Dominant Freq (Hz)": round(summary.dominant),
        "Peak Amplitude": round(peak),
        "Spectral Centroid (Hz)": round(summary.centroid),
        "Spectral Bandwidth (Hz)": round(summary.bandwidth),
      });
    }

    for (const [segmentName, spectrum, values] of [
      ["Before P", beforePsd, beforeTapered],
      ["After P", afterPsd, afterTapered],
    ] as const) {
      const summary = spectralSummary(
        spectrum.frequencies,
        spectrum.density,
        params.f_min_analysis
      );
      const totalPower = integrate(spectrum.density, spectrum.frequencies);
      const variance = stats(values).variance;
      psdRows.push({
        "Trace ID": trace.id,
        Segment: segmentName,
        "Dominant Freq (Hz)": round(summary.dominant),
        "Spectral Centroid (Hz)": round(summary.centroid),
        "Spectral Bandwidth (Hz)": round(summary.bandwidth),
        "Total Spectral Power": round(totalPower),
        "Signal Variance": round(variance),
        "PSD / Variance Ratio": round(totalPower / Math.max(variance, EPSILON)),
      });
      const powers = PSD_BANDS.map(([, low, high]) =>
        sumBand(spectrum.frequencies, spectrum.density, low, high)
      );
      const totalBandPower = powers.reduce((sum, power) => sum + power, 0);
      const row: Record<string, unknown> = {
        "Trace ID": trace.id,
        Segment: segmentName,
      };
      PSD_BANDS.forEach(([label], index) => {
        row[`${label} (%)`] = round(
          (100 * powers[index]) / Math.max(totalPower, EPSILON),
          3
        );
        row[`${label} Norm (%)`] = round(
          (100 * powers[index]) / Math.max(totalBandPower, EPSILON),
          3
        );
      });
      psdBands.push(row);
    }

    const noiseStats = stats(beforeTapered);
    const signalStats = stats(afterTapered);
    const snr = 10 * Math.log10(
      Math.max(signalStats.variance, EPSILON) /
        Math.max(noiseStats.variance, EPSILON)
    );
    const totalSignalPower = afterFft.power
      .slice(1)
      .reduce((sum, power) => sum + power, 0);
    let cumulativePower = 0;
    let f95 = 0;
    let f999 = 0;
    const cumulative: number[] = [];
    for (let i = 0; i < afterFft.power.length; i += 1) {
      cumulativePower += i === 0 ? 0 : afterFft.power[i];
      const fraction = cumulativePower / Math.max(totalSignalPower, EPSILON);
      cumulative.push(fraction * 100);
      if (!f95 && fraction >= 0.95) f95 = afterFft.frequencies[i];
      if (!f999 && fraction >= 0.999) f999 = afterFft.frequencies[i];
    }
    let dominantNoiseBand = "";
    let dominantSignalBand = "";
    let maximumNoisePower = -1;
    let maximumSignalPower = -1;
    const noisePowerTotal = integrate(
      beforePsd.density,
      beforePsd.frequencies
    );
    const signalPowerTotal = integrate(afterPsd.density, afterPsd.frequencies);
    SNR_BANDS.forEach(([label, low, high]) => {
      const noisePower = sumBand(
        beforePsd.frequencies,
        beforePsd.density,
        low,
        high
      );
      const signalPower = sumBand(
        afterPsd.frequencies,
        afterPsd.density,
        low,
        high
      );
      if (noisePower > maximumNoisePower) {
        maximumNoisePower = noisePower;
        dominantNoiseBand = label;
      }
      if (signalPower > maximumSignalPower) {
        maximumSignalPower = signalPower;
        dominantSignalBand = label;
      }
      snrBands.push({
        "Trace ID": trace.id,
        Band: label,
        "Noise Power": round(noisePower),
        "Signal Power": round(signalPower),
        "Noise Share (%)": round(
          (100 * noisePower) / Math.max(noisePowerTotal, EPSILON),
          3
        ),
        "Signal Share (%)": round(
          (100 * signalPower) / Math.max(signalPowerTotal, EPSILON),
          3
        ),
        "SNR (dB)": round(
          10 * Math.log10(Math.max(signalPower, EPSILON) / Math.max(noisePower, EPSILON)),
          3
        ),
      });
    });
    snrTraces.push({
      "Trace ID": trace.id,
      "Noise RMS": round(noiseStats.rms),
      "Signal RMS": round(signalStats.rms),
      "Noise Power": round(noiseStats.variance),
      "Signal Power": round(signalStats.variance),
      "Broadband SNR (dB)": round(snr, 3),
      "Dominant Noise Band": dominantNoiseBand,
      "Dominant Signal Band": dominantSignalBand,
      "Freq 95% Cum Energy (Hz)": round(f95),
      "Freq 99.9% Cum Energy (Hz)": round(f999),
    });

    const noiseFilteredPower = stats(beforeFiltered).variance;
    const signalFilteredPower = stats(afterFiltered).variance;
    const snrBefore = 10 * Math.log10(
      Math.max(signalStats.variance, EPSILON) /
        Math.max(noiseStats.variance, EPSILON)
    );
    const snrAfter = 10 * Math.log10(
      Math.max(signalFilteredPower, EPSILON) /
        Math.max(noiseFilteredPower, EPSILON)
    );
    evalSnr.push({
      "Trace ID": trace.id,
      "Noise Power Before": round(noiseStats.variance),
      "Noise Power After": round(noiseFilteredPower),
      "Signal Power Before": round(signalStats.variance),
      "Signal Power After": round(signalFilteredPower),
      "SNR Before (dB)": round(snrBefore, 3),
      "SNR After (dB)": round(snrAfter, 3),
      "Delta SNR (dB)": round(snrAfter - snrBefore, 3),
    });

    const totalBefore = integrate(afterPsd.density, afterPsd.frequencies);
    const totalFiltered = integrate(
      filteredPsd.density,
      filteredPsd.frequencies
    );
    const inBandBefore = sumBand(
      afterPsd.frequencies,
      afterPsd.density,
      params.bp_fmin,
      params.bp_fmax
    );
    const inBandFiltered = sumBand(
      filteredPsd.frequencies,
      filteredPsd.density,
      params.bp_fmin,
      params.bp_fmax
    );
    const highBefore = sumBand(
      afterPsd.frequencies,
      afterPsd.density,
      params.bp_fmax,
      nyquist
    );
    const highFiltered = sumBand(
      filteredPsd.frequencies,
      filteredPsd.density,
      params.bp_fmax,
      nyquist
    );
    const retention = (100 * inBandFiltered) / Math.max(inBandBefore, EPSILON);
    const highReduction = 10 * Math.log10(
      Math.max(highBefore, EPSILON) / Math.max(highFiltered, EPSILON)
    );
    const beforeSummary = spectralSummary(
      afterPsd.frequencies,
      afterPsd.density,
      params.bp_fmin
    );
    const filteredSummary = spectralSummary(
      filteredPsd.frequencies,
      filteredPsd.density,
      params.bp_fmin
    );
    evalPsd.push({
      "Trace ID": trace.id,
      "Dom Freq Before (Hz)": round(beforeSummary.dominant),
      "Dom Freq After (Hz)": round(filteredSummary.dominant),
      "Centroid Before (Hz)": round(beforeSummary.centroid),
      "Centroid After (Hz)": round(filteredSummary.centroid),
      "Bandwidth Before (Hz)": round(beforeSummary.bandwidth),
      "Bandwidth After (Hz)": round(filteredSummary.bandwidth),
      "Total Power Before": round(totalBefore),
      "Total Power After": round(totalFiltered),
      "In-Band Retention (%)": round(retention, 3),
      "HF Reduction (dB)": round(highReduction, 3),
      "Spectral SNR Before (dB)": round(
        10 * Math.log10(
          Math.max(inBandBefore, EPSILON) /
            Math.max(totalBefore - inBandBefore, EPSILON)
        ),
        3
      ),
      "Spectral SNR After (dB)": round(
        10 * Math.log10(
          Math.max(inBandFiltered, EPSILON) /
            Math.max(totalFiltered - inBandFiltered, EPSILON)
        ),
        3
      ),
    });
    evalRetention.push({
      "Trace ID": trace.id,
      "In-Band Power Before": round(inBandBefore),
      "In-Band Power After": round(inBandFiltered),
      "In-Band Retention (%)": round(retention, 3),
      "HF Power Before": round(highBefore),
      "HF Power After": round(highFiltered),
      "HF Reduction (dB)": round(highReduction, 3),
    });
    correlations.push({
      "Trace ID": trace.id,
      "Pearson r (Full)": round(correlation(fullTapered, fullFiltered)),
      "Pearson r (Before P)": round(correlation(beforeTapered, beforeFiltered)),
      "Pearson r (After P)": round(correlation(afterTapered, afterFiltered)),
    });

    const fullTimes = Array.from(samplesRange(trace.samples.length), (i) =>
      round((i - pIndex) / trace.sampleRate, 4)
    );
    const beforeTimes = Array.from(samplesRange(before.length), (i) =>
      round((preStart + i - pIndex) / trace.sampleRate, 4)
    );
    const afterTimes = Array.from(samplesRange(after.length), (i) =>
      round((pIndex + i - pIndex) / trace.sampleRate, 4)
    );
    const fullIndices = sampledIndices(trace.samples.length, 2200);
    const beforeIndices = sampledIndices(before.length, 1200);
    const afterIndices = sampledIndices(after.length, 2000);
    const beforeFftSeries = frequenciesDownsampled(
      beforeFft.frequencies.slice(1),
      beforeFft.amplitude.slice(1),
      1500
    );
    const afterFftSeries = frequenciesDownsampled(
      afterFft.frequencies.slice(1),
      afterFft.amplitude.slice(1),
      1500
    );
    const filteredFftSeries = frequenciesDownsampled(
      filteredFft.frequencies.slice(1),
      filteredFft.amplitude.slice(1),
      1500
    );
    const psdSeries = afterPsd.frequencies
      .map((frequency, index) => ({
        frequency,
        before: beforePsd.density[index] ?? 0,
        after: afterPsd.density[index] ?? 0,
        filtered: filteredPsd.density[index] ?? 0,
      }))
      .slice(1);
    const cumulativeSeries = frequenciesDownsampled(
      afterFft.frequencies,
      cumulative,
      1200
    );
    series[trace.id] = {
      location: trace.location,
      channel: trace.channel,
      full: {
        t: fullIndices.map((i) => fullTimes[i]),
        raw: fullIndices.map((i) => trace.samples[i]),
        detrended: fullIndices.map((i) => fullDetrended[i]),
        tapered: fullIndices.map((i) => fullTapered[i]),
        filtered: fullIndices.map((i) => fullFiltered[i]),
      },
      before: {
        t: beforeIndices.map((i) => beforeTimes[i]),
        raw: beforeIndices.map((i) => before[i]),
        tapered: beforeIndices.map((i) => beforeTapered[i]),
        filtered: beforeIndices.map((i) => beforeFiltered[i]),
      },
      after: {
        t: afterIndices.map((i) => afterTimes[i]),
        raw: afterIndices.map((i) => after[i]),
        tapered: afterIndices.map((i) => afterTapered[i]),
        filtered: afterIndices.map((i) => afterFiltered[i]),
      },
      zoom_pre_p: {
        t: fullTimes.filter((_, i) => i / trace.sampleRate <= 50),
        nofilter: Array.from(fullTapered).filter(
          (_, i) => i / trace.sampleRate <= 50
        ),
        filtered: Array.from(fullFiltered).filter(
          (_, i) => i / trace.sampleRate <= 50
        ),
      },
      fft: {
        f_before: beforeFftSeries.frequencies,
        amp_before: beforeFftSeries.values,
        f_after: afterFftSeries.frequencies,
        amp_after: afterFftSeries.values,
        amp_filtered: filteredFftSeries.values,
      },
      psd: {
        f: psdSeries.map((point) => round(point.frequency, 5)),
        before_db: psdSeries.map((point) =>
          round(10 * Math.log10(Math.max(point.before, EPSILON)), 3)
        ),
        after_db: psdSeries.map((point) =>
          round(10 * Math.log10(Math.max(point.after, EPSILON)), 3)
        ),
        filtered_db: psdSeries.map((point) =>
          round(10 * Math.log10(Math.max(point.filtered, EPSILON)), 3)
        ),
        before_lin: psdSeries.map((point) => point.before),
        after_lin: psdSeries.map((point) => point.after),
      },
      snr_curve: {
        f: psdSeries.map((point) => round(point.frequency, 5)),
        snr_db: psdSeries.map((point, index) =>
          round(
            10 *
              Math.log10(
                Math.max(point.after, EPSILON) /
                  Math.max(beforePsd.density[index + 1] ?? 0, EPSILON)
              ),
            3
          )
        ),
        cum_f: cumulativeSeries.frequencies,
        cum_pct: cumulativeSeries.values,
        f95: round(f95),
        f999: round(f999),
      },
    };
  }

  const allValues = (key: string) =>
    evalSnr.map((row) => Number(row[key]));
  const average = (values: number[]) =>
    values.reduce((sum, value) => sum + value, 0) / Math.max(1, values.length);
  const meanDelta = average(allValues("Delta SNR (dB)"));
  const meanRetention = average(
    evalRetention.map((row) => Number(row["In-Band Retention (%)"]))
  );
  const meanCorrelation = average(
    correlations.map((row) => Number(row["Pearson r (After P)"]))
  );
  const meanHighReduction = average(
    evalRetention.map((row) => Number(row["HF Reduction (dB)"]))
  );
  const meanBeforeRms = average(
    timeDomain
      .filter((row) => row.Segment === "Before P")
      .map((row) => Number(row.RMS))
  );
  const meanAfterRms = average(
    timeDomain
      .filter((row) => row.Segment === "After P")
      .map((row) => Number(row.RMS))
  );
  const meanF95 = average(
    snrTraces.map((row) => Number(row["Freq 95% Cum Energy (Hz)"]))
  );
  const meanF999 = average(
    snrTraces.map((row) => Number(row["Freq 99.9% Cum Energy (Hz)"]))
  );
  const validTraces = validation.filter((row) => row.Status === "VALID").length;
  const first = traces[0];
  const pIndex = pIndexByTrace[0];
  const eventDistance = distanceKm(
    params.event_lat,
    params.event_lon,
    STATION_LAT,
    STATION_LON
  );
  const meanSnrBefore = average(allValues("SNR Before (dB)"));
  const meanSnrAfter = average(allValues("SNR After (dB)"));
  const meanDominantFrequency = average(
    fftRows
      .filter((row) => row.Segment === "After P")
      .map((row) => Number(row["Dominant Freq (Hz)"]))
  );
  const meanCentroid = average(
    psdRows
      .filter((row) => row.Segment === "After P")
      .map((row) => Number(row["Spectral Centroid (Hz)"]))
  );
  const verdict =
    meanDelta > 0 && meanRetention >= 80 && meanCorrelation >= 0.7
      ? "Filter browser meningkatkan SNR sekaligus mempertahankan energi in-band dan bentuk gelombang."
      : "Hasil filter bergantung pada passband dan sinyal; tinjau metrik retensi energi sebelum menggunakan hasil.";
  const meta = {
    source: sourceName,
    status: "Success",
    event_name: params.event_name,
    origin_time: params.origin_time,
    event_lat: params.event_lat,
    event_lon: params.event_lon,
    event_depth: params.event_depth,
    event_mag: params.event_mag,
    network: first.network,
    station: first.station,
    station_lat: STATION_LAT,
    station_lon: STATION_LON,
    station_elevation: -300,
    locations: Array.from(
      new Set(traces.map((trace) => trace.location))
    ).sort(),
    distance_deg: round(eventDistance / 111.195, 4),
    distance_km: round(eventDistance, 2),
    p_travel_time: round(pIndex / first.sampleRate, 2),
    p_time: new Date(
      first.startTime + (pIndex * 1000) / first.sampleRate
    ).toISOString(),
  };

  return {
    meta,
    logs: [
      `${sourceName} dibaca dan didekompresi di browser (${traces.length} trace).`,
      "Demean, detrend, taper, FFT, Welch PSD, SNR, dan Butterworth dihitung di perangkat ini.",
      "EarthScope live fetch, TauP, dan koreksi respons instrumen tidak digunakan.",
    ],
    params: {
      pre_p: params.pre_p,
      post_p: params.post_p,
      taper_pct: params.taper_pct,
      f_min_analysis: params.f_min_analysis,
      welch_seg_sec: params.welch_seg_sec,
      welch_overlap: params.welch_overlap,
      bp_fmin: params.bp_fmin,
      bp_fmax: params.bp_fmax,
      bp_corners: params.bp_corners,
      bp_zerophase: params.bp_zerophase,
      sampling_rate: sampleRate,
      nyquist,
      duration: round((first.samples.length - 1) / sampleRate, 2),
    },
    validation_summary: {
      total_traces: validation.length,
      valid_traces: validTraces,
      invalid_traces: validation.length - validTraces,
      total_critical_issues: validation.reduce(
        (sum, row) => sum + Number(row["Critical Issues"]),
        0
      ),
      total_spikes: validation.reduce(
        (sum, row) => sum + Number(row["Spikes Pra-P (>10 MAD)"]),
        0
      ),
      reference_sr: sampleRate,
      overall_status: validTraces === validation.length ? "VALID" : "PERLU PERHATIAN",
    },
    tables: {
      inventory,
      validation,
      segmentation,
      time_domain: timeDomain,
      fft: fftRows,
      psd_summary: psdRows,
      psd_bands: psdBands,
      snr_traces: snrTraces,
      snr_bands: snrBands,
      eval_snr: evalSnr,
      eval_psd: evalPsd,
      eval_retention: evalRetention,
      correlation: correlations,
    },
    series,
    conclusion: {
      mean_snr_before: round(meanSnrBefore, 3),
      mean_snr_after: round(meanSnrAfter, 3),
      mean_delta_snr: round(meanDelta, 3),
      mean_retention_pct: round(meanRetention, 3),
      mean_hf_reduction_db: round(meanHighReduction, 3),
      mean_corr_after: round(meanCorrelation),
      mean_f95: round(meanF95),
      mean_f999: round(meanF999),
      rms_before: round(meanBeforeRms, 2),
      rms_after: round(meanAfterRms, 2),
      dom_fft_after: round(meanDominantFrequency),
      psd_centroid_after: round(meanCentroid),
      verdict,
    },
  };
}

function* samplesRange(length: number) {
  for (let i = 0; i < length; i += 1) yield i;
}

function sampledIndices(length: number, maximum: number): number[] {
  const stride = Math.max(1, Math.ceil(length / maximum));
  const indices: number[] = [];
  for (let i = 0; i < length; i += stride) indices.push(i);
  return indices;
}
