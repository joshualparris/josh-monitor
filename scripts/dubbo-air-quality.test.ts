import { test } from "node:test";
import assert from "node:assert/strict";
import {
  airObservationTime,
  DubboFeedError,
  fetchDubboAirQuality,
  mergeDubboHistory,
  normalizeDubboRows,
  withDubboHealth,
} from "./dubbo-air-quality";

test("Dubbo rows are allow-listed, normalized, and deduplicated", () => {
  const rows = normalizeDubboRows([
    {
      Site_Id: 9830,
      Parameter: { ParameterCode: "PM2.5d", Units: "µg/m³" },
      Date: "2026-12-02",
      Hour: 24,
      Value: 4.2,
    },
    {
      Site_Id: 9830,
      Parameter: { ParameterCode: "PM2.5d", Units: "µg/m³" },
      Date: "2026-12-02",
      Hour: 24,
      Value: 5,
    },
    {
      Site_Id: 1,
      Parameter: { ParameterCode: "PM2.5d" },
      Date: "2026-12-02",
      Hour: 23,
      Value: 3,
    },
    {
      Site_Id: 9830,
      Parameter: { ParameterCode: "unknown" },
      Date: "2026-12-02",
      Hour: 23,
      Value: 3,
    },
    {
      Site_Id: 9830,
      Parameter: { ParameterCode: "PM10d" },
      Date: "2026-12-02",
      Hour: 25,
      Value: 3,
    },
    {
      Site_Id: 9830,
      Parameter: { ParameterCode: "TSPd" },
      Date: "2026-12-02",
      Hour: 23,
      Value: Number.NaN,
    },
  ]);
  assert.deepEqual(rows, [
    {
      stationId: "9830",
      parameter: "PM2.5d",
      unit: "µg/m³",
      points: [{ t: "2026-12-02T14:00:00.000Z", v: 5 }],
    },
  ]);
});

test("health alerts are recorded on state transitions without repeating each poll", () => {
  const history = mergeDubboHistory(
    null,
    [
      {
        stationId: "9830",
        parameter: "PM10d",
        unit: "µg/m³",
        points: [{ t: "2026-12-02T14:00:00.000Z", v: 4 }],
      },
    ],
    Date.parse("2026-12-02T14:10:00.000Z"),
  );
  const first = withDubboHealth(history, "LIVE", "2026-12-02T14:10:00.000Z");
  const same = withDubboHealth(first, "LIVE", "2026-12-02T14:20:00.000Z");
  const stale = withDubboHealth(same, "STALE", "2026-12-02T18:00:00.000Z");
  assert.equal(same.alerts?.length, 1);
  assert.deepEqual(
    stale.alerts?.map((alert) => alert.state),
    ["LIVE", "STALE"],
  );
  assert.equal(stale.health?.latestObservationAt, "2026-12-02T14:00:00.000Z");
});

test("NSW AEST hour-ending observations map to stable UTC ISO timestamps", () => {
  assert.equal(
    airObservationTime("2026-12-02", 24),
    "2026-12-02T14:00:00.000Z",
  );
  assert.equal(
    airObservationTime("2026-06-02", 24),
    "2026-06-02T14:00:00.000Z",
  );
  assert.equal(airObservationTime("2026-10-04", 2), "2026-10-03T16:00:00.000Z");
  assert.equal(airObservationTime("2026-02-31", 1), null);
});

test("history merges on station, parameter and observation time with 30-day retention", () => {
  const now = Date.parse("2026-12-03T00:00:00.000Z");
  const history = mergeDubboHistory(
    {
      schemaVersion: 1,
      series: [
        {
          stationId: "9830",
          parameter: "PM10d",
          unit: "µg/m³",
          points: [
            { t: "2026-11-30T00:00:00.000Z", v: 10 },
            { t: "2026-10-01T00:00:00.000Z", v: 99 },
          ],
        },
      ],
    },
    [
      {
        stationId: "9830",
        parameter: "PM10d",
        unit: "µg/m³",
        points: [
          { t: "2026-11-30T00:00:00.000Z", v: 11 },
          { t: "2026-12-01T00:00:00.000Z", v: 8 },
        ],
      },
    ],
    now,
  );
  assert.deepEqual(history.series[0].points, [
    { t: "2026-11-30T00:00:00.000Z", v: 11 },
    { t: "2026-12-01T00:00:00.000Z", v: 8 },
  ]);
});

test("provider failures and response schema changes are classified without exposing response bodies", async () => {
  const schemaFetcher = (async () =>
    new Response(JSON.stringify({ rows: [] }), {
      status: 200,
    })) as typeof fetch;
  await assert.rejects(
    fetchDubboAirQuality(new Date("2026-12-03T00:00:00Z"), schemaFetcher),
    (error: unknown) =>
      error instanceof DubboFeedError && error.state === "SCHEMA_CHANGED",
  );
  const offlineFetcher = (async () =>
    new Response("private provider error", { status: 503 })) as typeof fetch;
  await assert.rejects(
    fetchDubboAirQuality(new Date("2026-12-03T00:00:00Z"), offlineFetcher),
    (error: unknown) =>
      error instanceof DubboFeedError &&
      error.state === "OFFLINE" &&
      !error.message.includes("private"),
  );
});
