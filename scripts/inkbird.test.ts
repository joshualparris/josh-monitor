import { test } from "node:test";
import assert from "node:assert/strict";
import {parseInkbird} from "./inkbird";
const now=Date.parse("2026-01-01T12:00:00Z");
const fixture={schema:2,latest:{observed_at_utc:"2026-01-01T11:55:00Z",temperature_c:23.1,humidity_percent:48.2},hours:[{hour_utc:"2026-01-01T11:00:00Z",samples:8,temp_c:{min:22,max:24,mean:23},humidity_pct:{min:44,max:50,mean:47}}]};
test("valid current reading stays private and has observed ranges",()=>{const r=parseInkbird(fixture,now);assert.equal(r.group,"Personal");assert.equal(r.status,"ok");assert.equal(r.metrics.find(m=>m.label==="Temperature")?.value,"23.1 °C");assert.equal(r.metrics.find(m=>m.label==="Humidity")?.pct,48.2);assert.equal(r.metrics.some(m=>m.label==="Battery"),false);assert.ok(r.metrics.some(m=>m.label.startsWith("Temperature observed min")));});
test("old readings clearly flagged",()=>{const r=parseInkbird(fixture,now+60*60000);assert.equal(r.status,"warn");assert.match(r.summary,/stale/);});
test("bad measurements never passed off as current",()=>{for(const p of [{...fixture,latest:null},{...fixture,latest:{...fixture.latest,humidity_percent:101}},{...fixture,latest:{...fixture.latest,observed_at_utc:"2026-01-02T00:00:00Z"}}]){const r=parseInkbird(p,now);assert.equal(r.status,"warn");assert.equal(r.metrics.some(m=>m.label==="Temperature"),false);}});

test("sensor is labelled as office climate",()=>{assert.equal(parseInkbird(fixture,now).name,"Inkbird office climate");});
