import {definitions,environmentSeries} from "../site/environment-history.mjs";
import {sydneyDate} from "../site/history-nav.mjs";
const DAY=86400000,iso=t=>new Date(t).toISOString().slice(0,10);
const fields=[["aq","us_aqi"],["pm25","pm2_5"],["pm10","pm10"]];
async function json(url,options={}){const r=await fetch(url,{...options,signal:AbortSignal.timeout(25000),redirect:"error"});if(!r.ok)throw Error("HTTP "+r.status);return r.json();}
export function airPoints(body,field,now){const t=body?.hourly?.time,v=body?.hourly?.[field];if(!Array.isArray(t)||!Array.isArray(v)||t.length!==v.length||t.length>2000)return [];const map=new Map();for(let i=0;i<t.length;i++){const at=typeof t[i]==="string"&&/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(t[i])?Date.parse(t[i]+"Z"):NaN,n=v[i];if(Number.isSafeInteger(at)&&at<=now&&(n===null||typeof n==="number"&&Number.isFinite(n)&&n>=0&&n<=(field==="us_aqi"?1000:100000)))map.set(at,n);}return [...map].sort((a,b)=>a[0]-b[0]).map(([at,n])=>({at,n}));}
export function dailyMeans(points,now){const days=new Map();for(const p of points){const d=sydneyDate(p.at);if(d>=sydneyDate(now))continue;const rows=days.get(d)??new Map();rows.set(p.at,p.n);days.set(d,rows);}return [...days].sort((a,b)=>a[0].localeCompare(b[0])).flatMap(([d,rows])=>{const values=[...rows.values()].filter(n=>n!==null);return values.length>=23?[{at:Date.parse(d+"T00:00:00Z"),n:Math.round(values.reduce((a,b)=>a+b,0)/values.length*100)/100}]:[];});}
export function damPoints(body,station,now){const rows=Array.isArray(body)?body:body?.rows;if(!Array.isArray(rows))return [];const map=new Map();for(const r of rows){if(String(r.station_no)!==station||typeof r.date!=="string"||!/^\d{4}-\d\d-\d\d$/.test(r.date)||r.date>=sydneyDate(now)||typeof r.volume_ml!=="number"||!Number.isFinite(r.volume_ml)||r.volume_ml<0||r.volume_ml>10000000||!Number.isInteger(r.quality_code)||r.quality_code>=200)continue;const at=Date.parse(r.date+"T00:00:00Z");if(Number.isSafeInteger(at)&&iso(at)===r.date)map.set(at,r.volume_ml);}return [...map].sort((a,b)=>a[0]-b[0]).slice(-1830).map(([at,n])=>({at,n}));}
export function monthlyDam(body,now){const rows=body?.dams?.[0]?.resources;if(!Array.isArray(rows))return [];const m=new Map();for(const r of rows){const d=r.date??r.month??r.resource_date;const n=r.percentage_full;if(typeof d!=="string"||!/^\d{4}-\d\d-01(?:T.*)?$/.test(d)||d.slice(0,7)>=sydneyDate(now).slice(0,7)||typeof n!=="number"||!Number.isFinite(n)||n<0||n>200)continue;const at=Date.parse(d.slice(0,10)+"T00:00:00Z");if(Number.isSafeInteger(at))m.set(at,n);}return [...m].sort((a,b)=>a[0]-b[0]).map(([at,n])=>({at,n}));}
export async function updateEnvironmentArchive(previous,now=Date.now(),load=json,waterMonthly=async()=>null){
 const series={};for(const [id,key,label] of definitions){const s=environmentSeries(previous,key).find(x=>x.label===label);if(s)series[id]=s.points;}
 const updated={...previous?.updated},day=iso(now),hour=new Date(now).toISOString().slice(0,13);
 const merge=(id,points)=>{if(!points.some(p=>p.n!==null))throw Error("Empty archive");const m=new Map((series[id]??[]).map(p=>[p.at,p.n]));for(const p of points){if(p.n!==null||!m.has(p.at))m.set(p.at,p.n);}series[id]=[...m].sort((a,b)=>a[0]-b[0]).slice(-(id.endsWith("-hour")?1488:1830)).map(([at,n])=>({at,n}));};
 const airUrl=(from,to)=>{const u=new URL("https://air-quality-api.open-meteo.com/v1/air-quality");Object.entries({latitude:"-32.2336",longitude:"148.2408",domains:"cams_global",timezone:"GMT",hourly:"us_aqi,pm2_5,pm10",start_date:from,end_date:to}).forEach(([k,v])=>u.searchParams.set(k,v));return u.href;};
 const air=async()=>{if(updated.air!==hour){try{const b=await load(airUrl(iso(now-60*DAY),day));for(const [id,field] of fields){const p=airPoints(b,field,now);merge(id+"-hour",p);merge(id+"-day",dailyMeans(p,now));}updated.air=hour;}catch{console.warn("CAMS recent history unavailable; prior data retained.");}}
 // One older chunk per publication; no repeated bulk query or false completion.
 const start=Math.max(Date.parse("2022-08-01T00:00:00Z"),now-4*365*DAY);let cursor=Number.isFinite(previous?.airCursor)?previous.airCursor:now-61*DAY;
 if(cursor>=start&&updated.airBackfill!==day){try{const from=Math.max(start,cursor-59*DAY),b=await load(airUrl(iso(from),iso(cursor)));for(const [id,field] of fields)merge(id+"-day",dailyMeans(airPoints(b,field,now),now));cursor=from-DAY;updated.airBackfill=day;}catch{console.warn("CAMS older history unavailable; prior data retained.");}}return cursor;};
 const dams=async()=>{for(const [id,station] of [["burrendong","421078"],["windamere","421148"]]){if(updated[id+"-volume"]===day)continue;try{const u=new URL("https://publicdata.au/api/v1/datasets/au-water-storage-levels/rows");u.searchParams.set("station_no","eq."+station);u.searchParams.set("date","gte."+iso(now-5*365*DAY));u.searchParams.set("limit","2000");const b=await load(u.href);merge(id+"-volume",damPoints(b,station,now));updated[id+"-volume"]=day;}catch{console.warn("BOM "+id+" daily archive unavailable; prior data retained.");}}};
 const [cursor]=await Promise.all([air(),dams()]);
 // One WaterNSW historical request per snapshot to respect existing provider quota.
 const monthlyStations=[["burrendong","421078"],["windamere","421148"]];if(updated.monthlyAttempt==="burrendong")monthlyStations.reverse();
 for(const [id,station] of monthlyStations){if(updated[id+"-month"]===day)continue;updated.monthlyAttempt=id;try{const b=await waterMonthly(station,iso(now-5*365*DAY),day);merge(id+"-month",monthlyDam(b,now));updated[id+"-month"]=day;}catch{console.warn("WaterNSW "+id+" monthly archive unavailable; prior data retained.");}break;}
 return {schema:1,updated,series,airCursor:cursor};
}

export function monthlyVolume(points, now) {
 const months = new Map();
 const currentMonth = sydneyDate(now).slice(0, 7);
 for (const {at, n} of points) {
  if (n === null) continue;
  const month = iso(at).slice(0, 7);
  if (month >= currentMonth) continue;
  const stats = months.get(month) ?? {sum: 0, samples: 0};
  stats.sum += n;
  stats.samples++;
  months.set(month, stats);
 }
 return [...months].sort(([a], [b]) => a.localeCompare(b)).map(([month, {sum, samples}]) => ({
  at: Date.parse(month + "-01T00:00:00Z"),
  n: Math.round(sum / samples * 100) / 100,
  samples
 }));
}

export function mergeMonthlyVolume(seed, previous, recent) {
 const months = new Map();
 for (const point of [...seed, ...previous, ...recent]) {
  if (point.samples >= (months.get(point.at)?.samples ?? 0)) months.set(point.at, point);
 }
 return [...months.values()].sort((a, b) => a.at - b.at);
}
