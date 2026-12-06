// Device telemetry cards: warehouse /latest snapshots -> Josh Monitor cards.
//
// Devices push into the same warehouse the environmental providers use, so they are
// rendered by the existing renderCard/renderGroups. This module only maps data; it
// never touches layout. A reading that is absent is omitted, never filled with zero.
import { validateSeries } from "./monitor-contract.mjs";

/** Parameters we render, in display order, with the label a person would read. */
export const DEVICE_METRICS = [
  { parameter: "cpu_temp_c", label: "CPU temperature", unit: "°C" },
  { parameter: "gpu_temp_c", label: "GPU temperature", unit: "°C" },
  { parameter: "ssd_temp_c", label: "SSD temperature", unit: "°C" },
  { parameter: "fan_rpm", label: "Fan speed", unit: "rpm" },
  { parameter: "cpu_util_pct", label: "CPU utilisation", unit: "%" },
  { parameter: "ram_util_pct", label: "RAM utilisation", unit: "%" },
  { parameter: "battery_temp_c", label: "Battery temperature", unit: "°C" },
  { parameter: "battery_pct", label: "Battery level", unit: "%" },
  { parameter: "cpu_mhz", label: "CPU clock", unit: "MHz" },
  { parameter: "uptime_h", label: "Uptime", unit: "h" },
];

/** Units the monitor contract can chart. Anything else is a metric row only. */
const CHARTABLE = new Set(["°C", "%", "h"]);

/** A device reporting every 2 minutes is stale well before 15 minutes. */
export const DEVICE_FRESH_MS = 15 * 60 * 1000;

export const DEVICES = {
  jpdesktop: "JPARRISDESKTOP",
  imac2017: "iMac 2017",
  "android-phone": "Samsung phone",
};

const num = (v) => (typeof v === "number" && Number.isFinite(v) ? v : null);

/**
 * Normalises warehouse /history rows to chart points. Accepts the shapes the
 * history route and the collectors emit, ignoring anything unparseable.
 */
export function historyPoints(rows) {
  const points = [];
  for (const r of Array.isArray(rows) ? rows : []) {
    const at = Date.parse(r?.t ?? r?.at ?? r?.observed_at ?? r?.observedAt ?? "");
    const n = num(r?.n ?? r?.value ?? r?.v);
    if (!Number.isSafeInteger(at) || n === null) continue;
    points.push({ at, n });
  }
  return points.sort((a, b) => a.at - b.at);
}

/**
 * Builds the metric rows for one device. `latest` is the /latest response for the
 * provider; `history` optionally maps parameter -> rows for chart series.
 */
export function deviceMetrics(latest, history = {}) {
  const data = latest?.data ?? {};
  const readings = data.readings ?? {};
  const units = data.units ?? {};
  const metrics = [];

  for (const def of DEVICE_METRICS) {
    const numeric = num(readings[def.parameter]);
    if (numeric === null) continue; // absent sensor stays absent
    const unit = units[def.parameter] ?? def.unit;
    const metric = { label: def.label, value: `${numeric} ${unit}`, numeric, unit };
    if (CHARTABLE.has(unit)) {
      const points = historyPoints(history[def.parameter]);
      if (points.length >= 2) {
        const series = validateSeries({ unit, kind: "sampled", label: def.label, points });
        if (series) metric.series = series;
      }
    }
    metrics.push(metric);
  }
  return metrics;
}

/** One card for one provider. Returns null when the provider has never reported. */
export function deviceCard(provider, latest, history = {}, now = Date.now()) {
  const data = latest?.data;
  const observedAt = data?.observedAt ?? null;
  const observed = observedAt ? Date.parse(observedAt) : NaN;
  if (!data || !Number.isSafeInteger(observed)) return null;

  const metrics = deviceMetrics(latest, history);
  if (!metrics.length) return null;

  const state = now - observed > DEVICE_FRESH_MS ? "stale" : "ok";
  return {
    id: `device-${provider}`,
    name: DEVICES[provider] ?? data.device ?? provider,
    group: "Computers",
    state,
    observedAt: new Date(observed).toISOString(),
    publishedAt: latest.fetched_at ?? latest.fetchedAt ?? new Date(now).toISOString(),
    freshForMs: DEVICE_FRESH_MS,
    attribution: latest.attribution ?? "DadLAN",
    summary: "Hardware sensors reported by the device itself.",
    metrics,
  };
}

/** Cards for every provider that has published a snapshot, in stable order. */
export function deviceCards(snapshots, history = {}, now = Date.now()) {
  const out = [];
  for (const provider of Object.keys(DEVICES)) {
    const card = deviceCard(provider, snapshots?.[provider], history[provider] ?? {}, now);
    if (card) out.push(card);
  }
  return out;
}
