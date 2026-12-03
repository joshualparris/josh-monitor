// Only BOM's public, measured regional weather series are archived.
const stationIds = new Set(["bom-95719","bom-94723","bom-94732","bom-94727","bom-95727","bom-95717","bom-94721","bom-95710"]);
const units = new Map([["Temperature","°C"],["Humidity","%"],["Wind speed","km/h"],["Pressure (MSL)","hPa"],["Rain since 9am","mm"]]);
const retentionMs = 30 * 86400000;
const endpoint = "https://joshhub-gold.vercel.app/api/monitoring/dubbo-iot/stations";

export function mergeBomArchive(previous, payload, now = Date.now()) {
  const rows = new Map();
  const add = (stations, live) => {
    if (!Array.isArray(stations)) return;
    for (const station of stations) {
      if (!stationIds.has(station?.id) || !Array.isArray(station.series)) continue;
      if (live && (station.operator !== "Bureau of Meteorology" || station.category !== "Weather")) continue;
      if (!rows.has(station.id)) rows.set(station.id, new Map());
      const series = rows.get(station.id);
      for (const item of station.series) {
        if (!units.has(item?.parameter) || units.get(item.parameter) !== item.unit ||
            item.timeBasis === "source-local" || !Array.isArray(item.points)) continue;
        if (!series.has(item.parameter)) series.set(item.parameter, new Map());
        const points = series.get(item.parameter);
        for (const point of item.points) {
          if (!Array.isArray(point) || point.length !== 2) continue;
          const [t,v] = point;
          if (!Number.isSafeInteger(t) || t < now-retentionMs || t > now ||
              typeof v !== "number" || !Number.isFinite(v)) continue;
          points.set(t,v);
        }
      }
    }
  };
  if (previous?.schema === 1) add(previous.stations,false);
  add(payload?.stations,true);
  return {
    schema: 1,
    stations: [...rows].flatMap(([id,series]) => {
      const values = [...series].flatMap(([parameter,points]) => points.size ? [{
        parameter,unit:units.get(parameter),points:[...points].sort(([a],[b])=>a-b).slice(-4000)
      }] : []);
      return values.length ? [{id,series:values}] : [];
    })
  };
}

export async function updateBomArchive(previous, now = Date.now(), load = fetch) {
  try {
    const response = await load(endpoint,{cache:"no-store",redirect:"error",signal:AbortSignal.timeout(30000)});
    if (!response.ok) throw Error("BOM station snapshot unavailable");
    const payload = await response.json();
    return mergeBomArchive(previous,payload,now);
  } catch {
    console.warn("BOM snapshot unavailable; retaining prior public observations.");
    return mergeBomArchive(previous,null,now);
  }
}
