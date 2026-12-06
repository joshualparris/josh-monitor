// Renders device cards through the REAL renderer (site/cards.mjs) and asserts the
// produced HTML. This is the closest we can get to dashboard verification without a
// browser: if the markup is wrong here, it is wrong on the page.
import assert from "node:assert/strict";
import { test } from "node:test";

import { renderCard, renderGroups } from "../site/cards.mjs";
import { deviceCards } from "../site/device-cards.mjs";

const now = Date.parse("2026-12-06T05:00:00Z");
const snap = (observedAt, readings, units) => ({
  data: { device: "d", observedAt, readings, units },
  fetched_at: observedAt,
  attribution: "DadLAN",
});

const live = {
  imac2017: snap("2026-12-06T04:59:00Z", { cpu_temp_c: 37.69, gpu_temp_c: 32, fan_rpm: 1203 }, {
    cpu_temp_c: "°C", gpu_temp_c: "°C", fan_rpm: "rpm",
  }),
};
const history = {
  imac2017: {
    cpu_temp_c: [
      { t: "2026-12-06T04:55:00Z", n: 37.2 },
      { t: "2026-12-06T04:59:00Z", n: 37.69 },
    ],
  },
};

test("a device card renders name, readings and units into real markup", () => {
  const [card] = deviceCards(live, history, now);
  const html = renderCard(card, now, "Public");
  assert.match(html, /iMac 2017/, "card name is rendered");
  assert.match(html, /37\.69 °C/, "the reading and its unit appear together");
  assert.match(html, /1203 rpm/, "non-chartable readings still render");
  assert.match(html, /data-card-id="device-imac2017"/, "stable id for deep links");
  assert.match(html, /data-status="ok"/, "healthy state");
  assert.match(html, /<svg/, "a chart is drawn for the chartable series");
});

test("a silent device renders as stale rather than healthy", () => {
  const stale = {
    imac2017: snap("2026-12-06T04:00:00Z", { cpu_temp_c: 37.69 }, { cpu_temp_c: "°C" }),
  };
  const [card] = deviceCards(stale, {}, now);
  const html = renderCard(card, now, "Public");
  assert.match(html, /data-status="stale"/);
  assert.doesNotMatch(html, /data-status="ok"/, "stale must not masquerade as healthy");
  assert.match(html, /Stale/, "the state is stated to the reader");
});

test("the device card survives group rendering alongside other groups", () => {
  const cards = deviceCards(live, history, now);
  const html = renderGroups(cards, ["Fleet", "Environment"], now, "Public");
  assert.match(html, /id="group-Fleet"/);
  assert.match(html, /iMac 2017/);
});

test("no readings means nothing is rendered at all", () => {
  const empty = { imac2017: snap("2026-12-06T04:59:00Z", {}, {}) };
  assert.deepEqual(deviceCards(empty, {}, now), []);
});
