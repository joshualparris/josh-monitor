import {execFile} from "node:child_process";
import {readFileSync} from "node:fs";
import {fileURLToPath} from "node:url";
import {promisify} from "node:util";
import {validateSeries} from "../site/monitor-contract.mjs";
import {sydneyDate} from "../site/history-nav.mjs";

const seed = JSON.parse(readFileSync(new URL("./ivi-seed.json", import.meta.url), "utf8"));
const keys = [["ivi-ads", "count"], ["ivi-index", "index"]];
const run = promisify(execFile);

async function readRelease() {
 const script = fileURLToPath(new URL("./import-ivi.py", import.meta.url));
 const {stdout} = await run("python3", [script], {timeout: 40000, maxBuffer: 200000});
 return JSON.parse(stdout);
}

function fullRelease(candidate, baseline) {
 return keys.every(([key, unit]) => {
  const points = candidate?.[key];
  return validateSeries({points, unit, label: key, kind: "monthly"}, 12)
   && points[0].at <= baseline[key][0].at
   && points.at(-1).at >= baseline[key].at(-1).at;
 }) && candidate["ivi-ads"].length === candidate["ivi-index"].length
    && candidate["ivi-ads"].every((p, i) => p.at === candidate["ivi-index"][i].at);
}

export async function updateIviArchive(previous, now = Date.now(), load = readRelease) {
 const attempt = sydneyDate(now);
 const series = fullRelease(previous?.series, seed) ? previous.series : seed;
 if (previous?.attempt === attempt) return {...previous, series};
 try {
  const release = await load();
  if (!fullRelease(release, series)) throw Error("IVI archive coverage regressed");
  return {series: release, attempt, checked: attempt};
 } catch {
  console.warn("JSA regional IVI unavailable or invalid; retained verified workbook data.");
  return {series, attempt, checked: previous?.checked ?? null};
 }
}
