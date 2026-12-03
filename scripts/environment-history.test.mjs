import {test} from "node:test";import assert from "node:assert/strict";import {airPoints,dailyMeans,damPoints,monthlyDam,updateEnvironmentArchive} from "./environment-history.mjs";import {environmentSeries} from "../site/environment-history.mjs";import {historicalView,selection} from "../site/history-nav.mjs";
const now=Date.parse("2026-12-03T04:00:00Z");
test("CAMS hourly data includes zero, missing and excludes future",()=>{const b={hourly:{time:["2026-11-28T00:00","2026-11-28T01:00","2026-12-04T00:00"],us_aqi:[0,null,3]}};assert.deepEqual(airPoints(b,"us_aqi",now).map(x=>x.n),[0,null]);});
test("daily volume is not percentage; excludes wrong station and invalid quality",()=>{const rows=[{station_no:"421078",date:"2026-11-28",volume_ml:123456,quality_code:140},{station_no:"421148",date:"2026-11-28",volume_ml:99,quality_code:10},{station_no:"421078",date:"2026-11-29",volume_ml:1,quality_code:255}];assert.deepEqual(damPoints({rows},"421078",now).map(x=>x.n),[123456]);});
test("monthly percentage permits flood storage but not fake daily values",()=>{const p=monthlyDam({dams:[{resources:[{date:"2026-11-01",percentage_full:115},{date:"2026-12-01",percentage_full:100}]}]},now);assert.equal(p[0].n,115);const s=environmentSeries({series:{"burrendong-month":p}},"burrendong_pct");assert.equal(historicalView({id:"waternsw",historySeries:s},selection("day","2026-11-28")).series.length,0);assert.equal(historicalView({id:"waternsw",historySeries:s},selection("month","2026-11-28")).series[0].points[0].n,115);});
test("complete local day aggregated, missing day not fabricated",()=>{const pts=Array.from({length:24},(_,i)=>({at:Date.parse("2026-11-27T13:00Z")+i*3600000,n:10}));assert.equal(dailyMeans(pts,now)[0].n,10);assert.equal(dailyMeans(pts.slice(0,12),now).length,0);});
test("prior archive survives source outage",async()=>{const old={series:{"burrendong-volume":[{at:Date.parse("2026-11-28T00:00Z"),n:123456}]},updated:{}};const r=await updateEnvironmentArchive(old,now,async()=>{throw Error("offline")});assert.deepEqual(r.series["burrendong-volume"],old.series["burrendong-volume"]);});

test("historic source archives use validated chart dates and preserve partial months", async () => {
 const {readFileSync} = await import("node:fs");
 const {mergeMonthlyVolume, monthlyVolume} = await import("./environment-history.mjs");
 const dam = JSON.parse(readFileSync(new URL("./bom-storage-archive.json", import.meta.url)));
 const fire = JSON.parse(readFileSync(new URL("./rfs-archive.json", import.meta.url)));
 const firePoints = fire.snapshots.map(row => ({at: Date.parse(row.day + "T00:00:00Z"), n: row.narromine}));
 assert.equal(environmentSeries({series: {"rfs-narromine": firePoints}}, "fire_incidents")[0].points.length, 88);
 assert.ok(firePoints.some(point => point.n === 0));
 for (const [name, year] of [["burrendong", 1965], ["windamere", 1985]]) {
  const seed = dam.series[name];
  assert.equal(new Date(seed[0].at).getUTCFullYear(), year);
  assert.equal(environmentSeries({series: {[name + "-long-volume"]: seed}}, name + "_pct")[0].points.length, seed.length);
  const last = seed.find(point => point.samples > 1);
  const partial = monthlyVolume([{at: last.at, n: 10}], now);
  assert.deepEqual(mergeMonthlyVolume(seed, [], partial), seed);
 }
});

test("station observations reject invalid dates, flagged weather, and duplicate-hour inflation", async () => {
 const {dustWatchDaily, ghcnDaily, updateObservedArchive} = await import("./observed-history.mjs");
 const before = "2026-12-03";
 const rows = Array.from({length: 18}, (_, hour) => ({
  Site_Id: 9830, Date: "2026-11-29", Hour: hour + 1, Value: 0,
  Parameter: {ParameterCode: "PM10d", Units: "µg/m³", SubCategory: "Hourly", Frequency: "Hourly average"}
 }));
 assert.equal(dustWatchDaily(rows, before)["dubbo-pm10"][0].n, 0);
 assert.equal(dustWatchDaily(Array(24).fill(rows[0]), before)["dubbo-pm10"].length, 0);
 const csv = "ID,DATE,ELEMENT,DATA_VALUE,M_FLAG,Q_FLAG,S_FLAG,OBS_TIME\n" +
  "ASN00065070,20261129,TMAX,307,,,a,\nASN00065070,20261130,TMAX,100,,X,a,\n" +
  "ASN00065070,20261131,TMAX,100,,,a,\nASN00065070,20261129,PRCP,0,,,a,";
 const daily = ghcnDaily(csv, before);
 assert.deepEqual(daily["dubbo-tmax"].map(point => point.n), [30.7]);
 assert.equal(daily["dubbo-rain"][0].n, 0);
 const seed = {"dubbo-pm10": dustWatchDaily(rows, before)["dubbo-pm10"]};
 const archive = await updateObservedArchive(null, seed, now, async () => { throw Error("offline"); });
 assert.deepEqual(archive.series, seed);
});

test("IVI uses the verified workbook during outages and refreshes only complete releases", async () => {
 const {updateIviArchive} = await import("./ivi-history.mjs");
 let calls = 0;
 const outage = async () => { calls++; throw Error("blocked"); };
 const seed = await updateIviArchive(null, now, outage);
 assert.equal(seed.series["ivi-ads"].length, 198);
 assert.equal(seed.series["ivi-ads"].at(-1).n, 1376);
 assert.equal(seed.series["ivi-index"].at(-1).n, 253.2);
 assert.deepEqual(await updateIviArchive(seed, now, outage), seed);
 assert.equal(calls, 1);
 const nextDay = now + 86400000;
 const stale = await updateIviArchive(seed, nextDay, async () => ({
  "ivi-ads": seed.series["ivi-ads"].slice(0, -1), "ivi-index": seed.series["ivi-index"].slice(0, -1)
 }));
 assert.deepEqual(stale.series, seed.series);
 const fresh = await updateIviArchive(seed, nextDay, async () => seed.series);
 assert.equal(fresh.checked, "2026-12-04");
 assert.equal(environmentSeries(fresh, "dubbo_ivi").length, 2);
});
