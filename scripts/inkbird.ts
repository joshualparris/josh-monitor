import type { ProbeResult, Metric } from "./providers";

export const INKBIRD_DASHBOARD = "https://dadlan-inkbird.vercel.app/";
export const INKBIRD_COLLECTORS = "https://raw.githubusercontent.com/Parris-Tech-Services/DadlanControlCentre/data/inkbird/collectors.json";
export const INKBIRD_FEED = "https://raw.githubusercontent.com/Parris-Tech-Services/DadlanControlCentre/data/inkbird/latest.json";
type Result = Omit<ProbeResult,"ms">;
const meta = { id:"inkbird", name:"Inkbird office climate", group:"Personal" as const };
const number = (v:unknown, min:number, max:number): v is number => typeof v==="number" && Number.isFinite(v) && v>=min && v<=max;
const record = (v:unknown): Record<string,unknown> => v && typeof v==="object" && !Array.isArray(v) ? v as Record<string,unknown> : {};
const stamp = (v:unknown) => typeof v==="string" && /^\d{4}-\d{2}-\d{2}T.*(?:Z|[+-]\d{2}:\d{2})$/.test(v) ? Date.parse(v) : NaN;
const fixed = (v:number) => v.toFixed(1);
const provenance:Metric = {label:"Source",value:"DadLAN Inkbird sensor feed"};
const age=(v:unknown,now:number)=>{const t=stamp(v);return Number.isFinite(t)?Math.max(0,Math.round((now-t)/60000)):NaN;};
/** Collector availability from the merged collectors.json. Liveness is judged here from timestamps; missing facts are omitted, never guessed. */
export function collectorMetrics(doc:unknown,now:number):Metric[] {
  const d=record(doc), c=record(d.collectors), imac=record(c.imac), tp=record(c.thinkpad), out:Metric[]=[];
  if(d.schema!==1||!Object.keys(c).length)return out;
  const imacAge=age(imac.last_reading_at_utc,now), tpAge=age(tp.last_reading_at_utc,now);
  const active=imacAge<=20?"iMac (primary)":tpAge<=20?"ThinkPad (backup)":"None reporting";
  out.push({label:"Active collector",value:active});
  out.push({label:"iMac (primary)",value:Number.isFinite(imacAge)?(imacAge<=20?"Online":"Not reporting")+" · last reading "+imacAge+" min ago":"No data"});
  if(Object.keys(tp).length){
    const beat=age(tp.updated_at_utc,now);
    out.push({label:"ThinkPad (backup)",value:(beat<=45?(tp.mode==="active"?"Online · active":"Online · standby"):"Not reporting")+(Number.isFinite(tpAge)?" · last reading "+tpAge+" min ago":"")});
    if(number(tp.battery_percent,0,100))out.push({label:"Laptop battery",value:fixed(tp.battery_percent)+"%"+(tp.on_ac===true?" · mains":tp.on_ac===false?" · on battery":""),pct:tp.battery_percent});
    if(number(tp.buffered_readings,0,1e7))out.push({label:"Buffered readings (unsynced)",value:String(tp.buffered_readings)});
    if(number(tp.rssi,-127,0))out.push({label:"Bluetooth signal (ThinkPad)",value:tp.rssi+" dBm"});
    if(typeof tp.version==="string")out.push({label:"Backup collector version",value:tp.version.slice(0,16)});
  }
  const gaps=Array.isArray(d.gaps)?d.gaps.map(record).filter(g=>number(g.minutes,1,1e7)):[], events=Array.isArray(d.events)?d.events.map(record).filter(e=>typeof e.type==="string"&&Number.isFinite(stamp(e.at))):[];
  out.push({label:"Data gaps (last 30 days)",value:gaps.length?gaps.length+" · longest "+Math.max(...gaps.map(g=>Number(g.minutes)))+" min":"none recorded"});
  const last=events.filter(e=>e.type==="failover"||e.type==="failback").sort((a,b)=>stamp(b.at)-stamp(a.at))[0];
  if(last)out.push({label:"Last failover event",value:(last.type==="failover"?"Backup took over":"Handed back to iMac")+" · "+new Date(stamp(last.at)).toISOString()});
  return out;
}
export function parseInkbird(payload:unknown,now=Date.now(),collectors?:unknown):Result {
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
  metrics.push(...collectorMetrics(collectors,now));
  metrics.push(provenance);
  return {...meta,status:stale?"warn":"ok",state:stale?"stale":"ok",observedAt:new Date(observed).toISOString(),sourcePublishedAt:Number.isFinite(stamp(p.published_at_utc))?new Date(stamp(p.published_at_utc)).toISOString():undefined,collectedAt:new Date(now).toISOString(),freshForMs:900000,summary:fixed(t)+" °C · "+fixed(h)+"% RH"+(stale?" — stale ("+age+" min old)":" · measured "+age+" min ago"),metrics};
}
export async function inkbird():Promise<ProbeResult>{
  const start=Date.now();
  try{
    const options={cache:"no-store" as const,signal:AbortSignal.timeout(12000),redirect:"error" as const};
    const [response,collectors]=await Promise.all([fetch(INKBIRD_FEED,options),fetch(INKBIRD_COLLECTORS,options).then(r=>r.ok?r.json():null).catch(()=>null)]);
    if(!response.ok)return {...meta,status:"down",summary:"Sensor feed HTTP "+response.status,metrics:[provenance],ms:Date.now()-start};
    return {...parseInkbird(await response.json(),Date.now(),collectors),ms:Date.now()-start};
  }catch{return {...meta,status:"down",summary:"Sensor feed unavailable",metrics:[provenance],ms:Date.now()-start};}
}
