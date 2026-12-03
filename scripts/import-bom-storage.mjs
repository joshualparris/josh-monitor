import {readdirSync, readFileSync, writeFileSync} from "node:fs";
import {resolve} from "node:path";
import {damPoints, monthlyVolume} from "./environment-history.mjs";

// Supply five-year JSON windows from the publicdata.au rows API.
const directory = process.argv[2];
if (!directory) throw Error("Supply the directory containing the downloaded BOM windows");
const files = readdirSync(directory);
const now = Date.now();
const series = {};
const versions = new Set();
for (const [dam, station] of [["burrendong", "421078"], ["windamere", "421148"]]) {
  const windows = files.filter(file => file.startsWith(station + "-") && file.endsWith(".json"));
  if (!windows.length) throw Error("Missing windows for " + dam);
  const daily = new Map();
  for (const file of windows) {
    const response = JSON.parse(readFileSync(resolve(directory, file), "utf8"));
    if (!Array.isArray(response.rows) || response.next) throw Error("Incomplete window " + file);
    versions.add(response.this_version);
    for (const point of damPoints(response, station, now)) daily.set(point.at, point);
  }
  series[dam] = monthlyVolume([...daily.values()], now);
  if (!series[dam].length) throw Error("No accepted records for " + dam);
  console.log(dam, daily.size + " daily readings", series[dam].length + " months",
    new Date(series[dam][0].at).toISOString().slice(0, 7));
}
writeFileSync(new URL("./bom-storage-archive.json", import.meta.url),
  JSON.stringify({versions: [...versions], series}) + "\n");
