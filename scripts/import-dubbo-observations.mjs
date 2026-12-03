import {readFileSync, readdirSync, writeFileSync} from "node:fs";
import {join} from "node:path";
import {dustWatchDaily, ghcnDaily} from "./observed-history.mjs";
import {monthlyVolume} from "./environment-history.mjs";
import {sydneyDate} from "../site/history-nav.mjs";

const [airDirectory, weatherCsv] = process.argv.slice(2);
if (!airDirectory || !weatherCsv) throw Error("Supply the annual NSW Air Quality JSON directory and GHCN CSV");
const now = Date.now();
const before = sydneyDate(now);
const daily = ghcnDaily(readFileSync(weatherCsv, "utf8"), before);
for (const file of readdirSync(airDirectory).filter(file => /^\d{4}\.json$/.test(file)).sort()) {
 for (const [key, points] of Object.entries(dustWatchDaily(JSON.parse(readFileSync(join(airDirectory, file), "utf8")), before))) {
  (daily[key] ??= []).push(...points);
 }
}
const series = {};
for (const [key, points] of Object.entries(daily)) {
 const deduped = [...new Map(points.map(point => [point.at, point])).values()].sort((a, b) => a.at - b.at);
 if (!deduped.length) throw Error("No usable observations for " + key);
 series[key + "-month"] = monthlyVolume(deduped, now);
 series[key] = deduped.slice(-45);
 console.log(key, deduped.length, new Date(deduped[0].at).toISOString(), new Date(deduped.at(-1).at).toISOString());
}
writeFileSync(new URL("./dubbo-observations.json", import.meta.url), JSON.stringify(series) + "\n");
