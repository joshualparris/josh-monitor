import {sydneyDate} from "../site/history-nav.mjs";
import {mergeMonthlyVolume, monthlyVolume} from "./environment-history.mjs";

const dayMs = 86400000;
const iso = at => new Date(at).toISOString().slice(0, 10);
const airFields = {"PM2.5d": "dubbo-pm25", PM10d: "dubbo-pm10"};
const weatherFields = {TMIN: "dubbo-tmin", TMAX: "dubbo-tmax", PRCP: "dubbo-rain"};
export const ghcnUrl = "https://noaa-ghcn-pds.s3.amazonaws.com/csv/by_station/ASN00065070.csv";
const airUrl = "https://data.airquality.nsw.gov.au/api/Data/get_Observations";

function dayKey(day, before) {
 if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || day >= before) return NaN;
 const at = Date.parse(day + "T00:00:00Z");
 return Number.isFinite(at) && iso(at) === day ? at : NaN;
}

export function dustWatchDaily(rows, before) {
 if (!Array.isArray(rows)) throw Error("Unexpected NSW Air Quality response");
 const hourly = Object.fromEntries(Object.values(airFields).map(key => [key, new Map()]));
 for (const row of rows) {
  const parameter = row?.Parameter;
  const key = airFields[parameter?.ParameterCode];
  if (!Object.hasOwn(hourly, key) || row.Site_Id !== 9830 || parameter.Units !== "µg/m³" ||
    parameter.SubCategory !== "Hourly" || parameter.Frequency !== "Hourly average" ||
    !Number.isInteger(row.Hour) || row.Hour < 1 || row.Hour > 24 ||
    typeof row.Value !== "number" || !Number.isFinite(row.Value) || row.Value < 0 || row.Value > 100000) continue;
  const at = dayKey(row.Date, before);
  if (!Number.isFinite(at)) continue;
  const hours = hourly[key].get(at) ?? new Map();
  hours.set(row.Hour, row.Value);
  hourly[key].set(at, hours);
 }
 return Object.fromEntries(Object.entries(hourly).map(([key, days]) => [key,
  [...days].sort(([a], [b]) => a - b).flatMap(([at, hours]) => {
   if (hours.size < 18) return [];
   const average = [...hours.values()].reduce((sum, value) => sum + value, 0) / hours.size;
   return [{at, n: Math.round(average * 100) / 100, samples: hours.size}];
  })
 ]));
}

export function ghcnDaily(csv, before) {
 const [header, ...rows] = csv.split(/\r?\n/);
 if (header !== "ID,DATE,ELEMENT,DATA_VALUE,M_FLAG,Q_FLAG,S_FLAG,OBS_TIME") throw Error("Unexpected GHCN CSV header");
 const fields = Object.fromEntries(Object.values(weatherFields).map(key => [key, new Map()]));
 for (const row of rows) {
  const [station, date, element, value, , quality] = row.split(",");
  const key = weatherFields[element];
  if (station !== "ASN00065070" || !Object.hasOwn(fields, key) || quality !== "" ||
    !/^\d{8}$/.test(date) || !/^-?\d+$/.test(value)) continue;
  const n = Number(value) / 10;
  if (element === "PRCP" ? n < 0 || n > 3000 : n < -80 || n > 100) continue;
  const at = dayKey(date.slice(0, 4) + "-" + date.slice(4, 6) + "-" + date.slice(6), before);
  if (Number.isFinite(at)) fields[key].set(at, {at, n});
 }
 return Object.fromEntries(Object.entries(fields).map(([key, days]) =>
  [key, [...days.values()].sort((a, b) => a.at - b.at)]));
}

async function request(url, options) {
 const response = await fetch(url, {...options, signal: AbortSignal.timeout(20000), redirect: "error"});
 if (!response.ok) throw Error("HTTP " + response.status);
 return response;
}

export async function updateObservedArchive(previous, seed, now = Date.now(), load = request) {
 const day = sydneyDate(now);
 const series = {...seed, ...previous?.series};
 const updated = {...previous?.updated};
 const store = (key, daily) => {
  if (daily.length === 0) return false;
  const byDay = new Map((series[key] ?? []).map(point => [point.at, point]));
  for (const point of daily) byDay.set(point.at, point);
  const merged = [...byDay.values()].sort((a, b) => a.at - b.at);
  series[key + "-month"] = mergeMonthlyVolume(seed[key + "-month"] ?? [], series[key + "-month"] ?? [], monthlyVolume(merged, now));
  series[key] = merged.slice(-1830);
  return true;
 };
 const update = async (id, read) => {
  if (updated[id] === day) return;
  try {
   const processed = Object.entries(await read()).map(([key, rows]) => store(key, rows));
   if (processed.length === 0 || !processed.every(Boolean)) throw Error("Incomplete station series");
   updated[id] = day;
  } catch {
   console.warn("Dubbo " + id + " source incomplete or unavailable; previous observations retained.");
  }
 };
 const before = iso(now + 10 * 3600000);
 await Promise.all([
  update("air quality", async () => {
   const response = await load(airUrl, {
    method: "POST", headers: {"Content-Type": "application/json"},
    body: JSON.stringify({
     Sites: [9830], Parameters: Object.keys(airFields),
     StartDate: iso(now - 75 * dayMs), EndDate: before,
     Categories: ["Averages"], SubCategories: ["Hourly"], Frequency: ["Hourly average"]
    })
   });
   return dustWatchDaily(await response.json(), before);
  }),
  update("weather", async () => ghcnDaily(await (await load(ghcnUrl)).text(), day))
 ]);
 return {series, updated};
}
