import type { ProbeResult, Metric } from "./providers";

export const INKBIRD_DASHBOARD = "https://dadlan-inkbird.vercel.app/";
export const INKBIRD_FEED = "https://raw.githubusercontent.com/Parris-Tech-Services/DadlanControlCentre/data/inkbird/latest.json";
type Result = Omit<ProbeResult,"ms">;
const meta = { id:"inkbird", name:"Inkbird office climate", group:"Personal" as const };
const number = (v:unknown, min:number, max:number): v is number => typeof v==="number" && Number.isFinite(v) && v>=min && v<=max;
const record = (v:unknown): Record<string,unknown> => v && typeof v==="object" && !Array.isArray(v) ? v as Record<string,unknown> : {};
const stamp = (v:unknown) => typeof v==="string" && /^\d{4}-\d{2}-\d{2}T.*(?:Z|[+-]\d{2}:\d{2})$/.test(v) ? Date.parse(v) : NaN;
const fixed = (v:number) => v.toFixed(1);
const provenance:Metric = {label:"Source",value:"DadLAN Inkbird sensor feed"};
export function parseInkbird(payload:unknown,now=Date.now()):Result {
  const p=record(payload), l=record(p.latest);
  const t=l.temperature_c,h=l.humidity_percent,observed=stamp(l.observed_at_utc);
  if(p.schema!==2 || !number(t,-40,100) || !number(h,0,100) || !Number.isFinite(observed) || observed>now+120000)
    return {...meta,status:"warn",summary:"No valid current sensor reading",metrics:[provenance]};
  const age=Math.max(0,Math.floor((now-observed)/60000));
  const stale=now-observed>15*60000;
  const metrics:Metric[]=[
    {label:"Temperature",value:fixed(t)+" °C"},
    {label:"Humidity",value:fixed(h)+"% RH",pct:h},
    {label:"Observed at (UTC)",value:new Date(observed).toISOString()},
    {label:"Reading age",value:age+" min"},
  ];
  if(number(l.battery_percent,0,100))metrics.push({label:"Battery",value:fixed(l.battery_percent)+"%",pct:l.battery_percent});
  if(number(l.dew_point_c,-80,100))metrics.push({label:"Dew point",value:fixed(l.dew_point_c)+" °C"});
  const hours=Array.isArray(p.hours)?p.hours:[], cutoff=now-86400000;
  const valid=hours.map(record).filter(row=>{const at=stamp(row.hour_utc);return at>=cutoff && at<=now && number(row.samples,1,1000);});
  for(const [field,label,unit,min,max] of [["temp_c","Temperature","°C",-40,100],["humidity_pct","Humidity","% RH",0,100]] as const){
    const series=valid.map(row=>({at:stamp(row.hour_utc),m:record(row[field]),samples:Number(row.samples)})).filter(({m,samples})=>Number.isSafeInteger(samples)&&number(m.min,min,max)&&number(m.max,min,max)&&number(m.mean,min,max)&&Number(m.min)<=Number(m.mean)&&Number(m.mean)<=Number(m.max)).sort((a,b)=>a.at-b.at);
    if(series.length){
      metrics.push({label:label+" observed min / max (last 24 h, hourly bins)",value:fixed(Math.min(...series.map(x=>Number(x.m.min))))+" / "+fixed(Math.max(...series.map(x=>Number(x.m.max))))+" "+unit});
      metrics.push({label:label+" hourly means (UTC)",value:series.map(x=>new Date(x.at).toISOString().slice(0,16)+" "+fixed(Number(x.m.mean))).join(" · "),series:{label:label+" · hourly average",unit,kind:"hourly",points:[...new Map(series.map(x=>[x.at,{at:x.at,n:Number(x.m.mean),lo:Number(x.m.min),hi:Number(x.m.max),samples:x.samples}])).values()]}});
    }
  }
  metrics.push(provenance);
  return {...meta,status:stale?"warn":"ok",state:stale?"stale":"ok",observedAt:new Date(observed).toISOString(),sourcePublishedAt:Number.isFinite(stamp(p.published_at_utc))?new Date(stamp(p.published_at_utc)).toISOString():undefined,collectedAt:new Date(now).toISOString(),freshForMs:900000,summary:fixed(t)+" °C · "+fixed(h)+"% RH"+(stale?" — stale ("+age+" min old)":" · measured "+age+" min ago"),metrics};
}
export async function inkbird():Promise<ProbeResult>{
  const start=Date.now();
  try{
    const response=await fetch(INKBIRD_FEED,{cache:"no-store",signal:AbortSignal.timeout(12000),redirect:"error"});
    if(!response.ok)return {...meta,status:"down",summary:"Sensor feed HTTP "+response.status,metrics:[provenance],ms:Date.now()-start};
    return {...parseInkbird(await response.json()),ms:Date.now()-start};
  }catch{return {...meta,status:"down",summary:"Sensor feed unavailable",metrics:[provenance],ms:Date.now()-start};}
}
