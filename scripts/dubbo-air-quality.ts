const SOURCE_URL =
  "https://data.airquality.nsw.gov.au/api/Data/get_Observations";
const RETENTION_MS = 30 * 24 * 60 * 60 * 1000;
const PARAMETERS = new Set(["PM2.5d", "PM10d", "TSPd"]);

export type DubboPoint = { t: string; v: number };
export type DubboSeries = {
  stationId: string;
  parameter: string;
  unit: string;
  points: DubboPoint[];
};
export type DubboHealthState = "LIVE" | "STALE" | "OFFLINE" | "SCHEMA_CHANGED";
export type DubboHistory = {
  schemaVersion: 1;
  generatedAt: string;
  series: DubboSeries[];
  health?: {
    state: DubboHealthState;
    checkedAt: string;
    latestObservationAt: string | null;
  };
  alerts?: Array<{ id: string; state: DubboHealthState; at: string }>;
};

export class DubboFeedError extends Error {
  constructor(readonly state: "OFFLINE" | "SCHEMA_CHANGED") {
    super("Dubbo source request failed");
  }
}

type AirRow = {
  Site_Id?: unknown;
  Parameter?: { ParameterCode?: unknown; Units?: unknown };
  Date?: unknown;
  Hour?: unknown;
  Value?: unknown;
};

function sydneyDate(at: Date) {
  const parts = new Intl.DateTimeFormat("en-AU", {
    timeZone: "Australia/Sydney",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(at);
  const date = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${date.year}-${date.month}-${date.day}`;
}

/** NSW Air Quality documents its observations as AEST even during daylight saving. */
export function airObservationTime(date: string, hour: number): string | null {
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
    !Number.isInteger(hour) ||
    hour < 1 ||
    hour > 24
  )
    return null;
  const [year, month, day] = date.split("-").map(Number);
  const validated = new Date(Date.UTC(year, month - 1, day));
  if (
    validated.getUTCFullYear() !== year ||
    validated.getUTCMonth() !== month - 1 ||
    validated.getUTCDate() !== day
  )
    return null;
  // Hour is documented as 1-24 and represents the hour ending time.
  const instant =
    Date.UTC(year, month - 1, day) +
    hour * 60 * 60 * 1000 -
    10 * 60 * 60 * 1000;
  return new Date(instant).toISOString();
}

export function normalizeDubboRows(input: unknown): DubboSeries[] {
  if (!Array.isArray(input)) return [];
  const grouped = new Map<string, DubboSeries>();
  for (const raw of input as AirRow[]) {
    const parameter = raw?.Parameter?.ParameterCode;
    if (
      raw?.Site_Id !== 9830 ||
      typeof parameter !== "string" ||
      !PARAMETERS.has(parameter) ||
      typeof raw.Value !== "number" ||
      !Number.isFinite(raw.Value) ||
      raw.Value < 0 ||
      typeof raw.Date !== "string" ||
      typeof raw.Hour !== "number"
    )
      continue;
    const t = airObservationTime(raw.Date, raw.Hour);
    if (!t) continue;
    const key = `${parameter}`;
    const series = grouped.get(key) ?? {
      stationId: "9830",
      parameter,
      unit:
        typeof raw.Parameter?.Units === "string"
          ? raw.Parameter.Units
          : "µg/m³",
      points: [],
    };
    series.points.push({ t, v: raw.Value });
    grouped.set(key, series);
  }
  return [...grouped.values()].map((series) => ({
    ...series,
    points: dedupePoints(series.points),
  }));
}

export function mergeDubboHistory(
  previous: unknown,
  incoming: DubboSeries[],
  now = Date.now(),
): DubboHistory {
  const existing =
    previous && typeof previous === "object"
      ? (previous as Partial<DubboHistory>)
      : {};
  const all: DubboSeries[] = Array.isArray(existing.series)
    ? existing.series
    : [];
  const merged = new Map<string, DubboSeries>();
  for (const series of [...all, ...incoming]) {
    if (
      series.stationId !== "9830" ||
      !PARAMETERS.has(series.parameter) ||
      !Array.isArray(series.points)
    )
      continue;
    const key = `${series.stationId}\u0000${series.parameter}`;
    const target = merged.get(key) ?? {
      stationId: "9830",
      parameter: series.parameter,
      unit:
        typeof series.unit === "string" ? series.unit.slice(0, 32) : "µg/m³",
      points: [],
    };
    target.points.push(...series.points);
    merged.set(key, target);
  }
  const cutoff = now - RETENTION_MS;
  return {
    schemaVersion: 1,
    generatedAt: new Date(now).toISOString(),
    series: [...merged.values()]
      .map((series) => ({
        ...series,
        points: dedupePoints(series.points).filter((point) => {
          const t = Date.parse(point.t);
          return (
            Number.isFinite(t) &&
            t >= cutoff &&
            t <= now + 60 * 60 * 1000 &&
            Number.isFinite(point.v) &&
            point.v >= 0
          );
        }),
      }))
      .filter((series) => series.points.length > 0)
      .sort((a, b) => a.parameter.localeCompare(b.parameter)),
    health: existing.health,
    alerts: Array.isArray(existing.alerts) ? existing.alerts.slice(-100) : [],
  };
}

export function withDubboHealth(
  history: DubboHistory,
  state: DubboHealthState,
  checkedAt = new Date().toISOString(),
): DubboHistory {
  const latestObservationAt =
    history.series
      .flatMap((series) => series.points.map((point) => point.t))
      .sort()
      .at(-1) ?? null;
  const priorState = history.health?.state;
  const alerts = [...(history.alerts ?? [])];
  if (priorState !== state)
    alerts.push({ id: `source-${state.toLowerCase()}`, state, at: checkedAt });
  return {
    ...history,
    health: { state, checkedAt, latestObservationAt },
    alerts: alerts.slice(-100),
  };
}

function dedupePoints(points: DubboPoint[]): DubboPoint[] {
  const byTime = new Map<string, DubboPoint>();
  for (const point of points) {
    if (
      !point ||
      typeof point.t !== "string" ||
      !Number.isFinite(Date.parse(point.t)) ||
      typeof point.v !== "number" ||
      !Number.isFinite(point.v) ||
      point.v < 0
    )
      continue;
    byTime.set(new Date(point.t).toISOString(), {
      t: new Date(point.t).toISOString(),
      v: point.v,
    });
  }
  return [...byTime.values()].sort((a, b) => a.t.localeCompare(b.t));
}

export async function fetchDubboAirQuality(
  now = new Date(),
  fetcher: typeof fetch = fetch,
): Promise<DubboSeries[]> {
  const end = sydneyDate(now);
  const start = sydneyDate(new Date(now.getTime() - RETENTION_MS));
  const response = await fetcher(SOURCE_URL, {
    method: "POST",
    headers: { "content-type": "application/json", accept: "application/json" },
    body: JSON.stringify({
      Sites: [9830],
      StartDate: start,
      EndDate: end,
      Categories: ["Averages"],
      SubCategories: ["Hourly"],
    }),
    redirect: "error",
    signal: AbortSignal.timeout(12_000),
  });
  if (!response.ok) throw new DubboFeedError("OFFLINE");
  const body: unknown = await response.json().catch(() => null);
  if (!Array.isArray(body)) throw new DubboFeedError("SCHEMA_CHANGED");
  if (
    body.some(
      (row) =>
        !row ||
        typeof row !== "object" ||
        !["Site_Id", "Parameter", "Date", "Hour", "Value"].every(
          (field) => field in row,
        ),
    )
  )
    throw new DubboFeedError("SCHEMA_CHANGED");
  return normalizeDubboRows(body);
}

export const dubboHistoryRetentionMs = RETENTION_MS;
