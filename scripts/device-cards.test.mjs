import assert from "node:assert/strict";
import { test } from "node:test";

import { DEVICE_FRESH_MS, deviceCard, deviceCards, deviceMetrics, historyPoints } from "../site/device-cards.mjs";

const now = Date.parse("2026-12-06T04:40:00Z");
const snap = (observedAt, readings) => ({
  data: { device: "JPARRISDESKTOP", observedAt, readings, units: { cpu_temp_c: "°C", fan_rpm: "rpm", cpu_util_pct: "%" } },
  fetched_at: observedAt,
  attribution: "DadLAN",
});

test("builds a card from a snapshot with labelled values and units", () => {
  const card = deviceCard("jpdesktop", snap("2026-12-06T04:39:00Z", { cpu_temp_c: 52.5, cpu_util_pct: 12 }), {}, now);
  assert.equal(card.id, "device-jpdesktop");
  assert.equal(card.name, "JPARRISDESKTOP");
  assert.equal(card.group, "Computers");
  assert.equal(card.state, "ok");
  assert.deepEqual(card.metrics.map((m) => m.label), ["CPU temperature", "CPU utilisation"]);
  assert.equal(card.metrics[0].value, "52.5 °C");
  assert.equal(card.metrics[1].numeric, 12);
});

test("a device that stopped reporting becomes stale, not silently healthy", () => {
  const old = new Date(now - DEVICE_FRESH_MS - 60000).toISOString();
  assert.equal(deviceCard("imac2017", snap(old, { cpu_temp_c: 37.5 }), {}, now).state, "stale");
});

test("no snapshot means no card, rather than an empty healthy one", () => {
  assert.equal(deviceCard("imac2017", undefined, {}, now), null);
  assert.equal(deviceCard("imac2017", { data: { readings: {} } }, {}, now), null);
  assert.deepEqual(deviceCards({}, {}, now), []);
});

test("absent sensors are omitted, never rendered as zero", () => {
  const metrics = deviceMetrics(snap("2026-12-06T04:39:00Z", { cpu_temp_c: 52.5 }), {});
  assert.equal(metrics.length, 1);
  assert.ok(!metrics.some((m) => m.label === "GPU temperature"));
});

test("non-chartable units stay metric-only; chartable units get a validated series", () => {
  const history = {
    cpu_temp_c: [ { t: "2026-12-06T04:37:00Z", n: 51 }, { t: "2026-12-06T04:39:00Z", n: 52.5 } ],
    fan_rpm: [ { t: "2026-12-06T04:37:00Z", n: 800 }, { t: "2026-12-06T04:39:00Z", n: 810 } ],
  };
  const metrics = deviceMetrics(snap("2026-12-06T04:39:00Z", { cpu_temp_c: 52.5, fan_rpm: 810 }), history);
  const cpu = metrics.find((m) => m.label === "CPU temperature");
  const fan = metrics.find((m) => m.label === "Fan speed");
  assert.equal(cpu.series.unit, "°C");
  assert.equal(cpu.series.points.length, 2);
  assert.equal(fan.series, undefined, "rpm is outside the contract bounds, so no chart");
  assert.equal(fan.numeric, 810);
});

test("a single history point is not drawn as a trend", () => {
  const metrics = deviceMetrics(snap("2026-12-06T04:39:00Z", { cpu_temp_c: 52.5 }), { cpu_temp_c: [{ t: "2026-12-06T04:39:00Z", n: 52.5 }] });
  assert.equal(metrics[0].series, undefined);
});

test("history rows are normalised, sorted and cleaned of junk", () => {
  const points = historyPoints([
    { t: "2026-12-06T04:39:00Z", n: 52.5 },
    { t: "2026-12-06T04:37:00Z", value: 51 },
    { t: "nonsense", n: 1 },
    { t: "2026-12-06T04:38:00Z", n: null },
  ]);
  assert.deepEqual(points.map((p) => p.n), [51, 52.5]);
});
