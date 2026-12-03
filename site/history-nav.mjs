import {finite,instant,validateSeries,states} from "./monitor-contract.mjs";
import {estateLatency} from "./analytics.mjs";
import {endpointHistory} from "./endpoint-history.mjs";
import {fleetHistory} from "./fleet-history.mjs";
export const DAY=86400000;
const dateFmt=new Intl.DateTimeFormat("en-CA",{timeZone:"Australia/Sydney",year:"numeric",month:"2-digit",day:"2-digit"});
const hourFmt=new Intl.DateTimeFormat("en-AU",{timeZone:"Australia/Sydney",hour:"2-digit",hourCycle:"h23"});
const human=new Intl.DateTimeFormat("en-AU",{timeZone:"UTC",dateStyle:"medium"});
export const periods=["live","hour","day","week","month","year"];
export const sydneyDate=t=>dateFmt.format(t);
export const sydneyHour=t=>Number(hourFmt.format(t));
const iso=t=>new Date(t).toISOString().slice(0,10);
export function dateStamp(d){if(typeof d!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(d))return NaN;const t=Date.parse(d+"T00:00:00Z");return Number.isFinite(t)&&iso(t)===d?t:NaN;}
export function selection(period="live",date=sydneyDate(Date.now()),hour=sydneyHour(Date.now())){return {period:periods.includes(period)?period:"live",date:Number.isFinite(dateStamp(date))?date:sydneyDate(Date.now()),hour:Number.isInteger(hour)&&hour>=0&&hour<24?hour:0};}
export function windowFor(s){
 const at=dateStamp(s.date);if(!Number.isFinite(at)||s.period==="live")return null;
 let start=at,end=at+DAY;const d=new Date(at);
 if(s.period==="week")start=at-6*DAY;
 if(s.period==="month"){start=Date.UTC(d.getUTCFullYear(),d.getUTCMonth(),1);end=Date.UTC(d.getUTCFullYear(),d.getUTCMonth()+1,1);}
 if(s.period==="year"){start=Date.UTC(d.getUTCFullYear(),0,1);end=Date.UTC(d.getUTCFullYear()+1,0,1);}
 const label=s.period==="hour"?human.format(at)+" · "+String(s.hour).padStart(2,"0")+":00–"+String(s.hour).padStart(2,"0")+":59 Sydney":start===end-DAY?human.format(start):human.format(start)+" – "+human.format(end-DAY);
 return {start,end,label,hour:s.period==="hour"?s.hour:null};
}
export function shiftSelection(s,dir,now=Date.now()){
 if(s.period==="live")return s;
 const at=dateStamp(s.date),d=new Date(at);let next=at,hour=s.hour;
 if(s.period==="hour"){const shifted=at+s.hour*3600000+dir*3600000;next=Math.floor(shifted/DAY)*DAY;hour=new Date(shifted).getUTCHours();}
 else if(s.period==="day"||s.period==="week")next=at+dir*(s.period==="day"?DAY:7*DAY);
 else if(s.period==="month")next=Date.UTC(d.getUTCFullYear(),d.getUTCMonth()+dir,1);
 else if(s.period==="year")next=Date.UTC(d.getUTCFullYear()+dir,0,1);
 const today=sydneyDate(now),todayAt=dateStamp(today);
 if(next>todayAt)return s.period==="week"&&dir>0&&at<todayAt?selection(s.period,today,sydneyHour(now)):s;
 if(s.period==="hour"&&next===todayAt&&hour>sydneyHour(now))return s;
 return selection(s.period,iso(next),hour);
}
export function inWindow(at,w,kind="sampled"){
 if(!w||!Number.isSafeInteger(at))return false;
 const calendar=kind==="daily"||kind==="monthly";
 if(calendar&&w.hour!==null)return false;
 // Daily/monthly source timestamps encode calendar dates, not midnight measurements.
 if(kind==="monthly"){const d=new Date(at),end=Date.UTC(d.getUTCFullYear(),d.getUTCMonth()+1,1);return w.start<=at&&w.end>=end;}
 const day=calendar?Math.floor(at/DAY)*DAY:dateStamp(sydneyDate(at));
 return day>=w.start&&day<w.end&&(w.hour===null||sydneyHour(at)===w.hour);
}
const keyFor=s=>JSON.stringify([s.label,s.unit,s.kind]);
export function nativeSeries(card){
 const explicit=Array.isArray(card?.historySeries)?card.historySeries:[];
 const metrics=(card?.metrics??[]).map(m=>m?.series);
 const all=explicit.length?[...explicit,...(card.id?.startsWith("fitbit-")?[]:metrics)]:metrics;
 const unique=new Map();for(const s of all){if(validateSeries(s,1)&&!unique.has(keyFor(s)))unique.set(keyFor(s),s);}return [...unique.values()];
}
export function mergeSeries(previous,current){
 const map=new Map();
 for(const s of [...nativeSeries(previous),...nativeSeries(current)]){
  // Old seven-day Fitbit chart is superseded by the full daily series.
  if(current?.id?.startsWith("fitbit-")&&current.historySeries?.length&&s.label.includes("7 calendar days"))continue;
  const key=keyFor(s),entry=map.get(key)??{...s,points:new Map()};
  for(const p of s.points){if(p.n!==null||!entry.points.has(p.at))entry.points.set(p.at,{...p});}
  map.set(key,entry);
 }
 return [...map.values()].map(s=>({...s,points:[...s.points].sort((a,b)=>a[0]-b[0]).slice(-2000).map(([at,p])=>({...p,at}))})).filter(s=>validateSeries(s,1)).slice(0,12);
}
const safeMetric=m=>m&&typeof m.label==="string"&&m.label.length<=100&&!/^(raw |source|provenance|rule|connection|observed|updated|reading age|measurement date|calendar coverage)/i.test(m.label)&&(finite(m.value)||typeof m.value==="string"&&m.value.length<=120);
export function captureCard(card,at){
 if(!Number.isSafeInteger(at))return null;
 let metrics=(card?.metrics??[]).filter(safeMetric);if(card?.id==="github")metrics.sort((a,b)=>Number(/Dependabot alerts|complete alert pagination|Canonical repos not returned/i.test(b.label))-Number(/Dependabot alerts|complete alert pagination|Canonical repos not returned/i.test(a.label)));metrics=metrics.slice(0,12).map(m=>({label:m.label,value:m.value}));
 if(card?.id==="dashboards"&&card.checks){metrics=["total","reachable","protected","failed","unknown"].filter(k=>Number.isSafeInteger(card.checks[k])&&card.checks[k]>=0).map(k=>({label:"Website checks · "+k,value:card.checks[k]}));const latency=estateLatency(card.dash??card.rows);if(latency)metrics.push({label:"HTTP median response (ms)",value:latency.median},{label:"HTTP response samples",value:latency.count});}
 return {at,observedAt:[card?.observedAt,card?.sourcePublishedAt,card?.collectedAt].find(v=>Number.isFinite(instant(v)))??null,status:Object.hasOwn(states,card?.state)?card.state:Object.hasOwn(states,card?.status)?card.status:"unknown",metrics};
}
export function retainCaptures(records,now=Date.now()){
 const map=new Map();
 for(const r of records.filter(r=>r&&Number.isSafeInteger(r.at)&&r.at<=now+120000&&r.at>=now-400*DAY&&Array.isArray(r.metrics)).sort((a,b)=>a.at-b.at)){
  const bucket=r.at>=now-3*DAY?"h:"+Math.floor(r.at/3600000):"d:"+sydneyDate(r.at);
  map.set(bucket,{at:r.at,observedAt:Number.isFinite(instant(r.observedAt))?r.observedAt:null,status:Object.hasOwn(states,r.status)?r.status:"unknown",metrics:r.metrics.filter(safeMetric).slice(0,12).map(m=>({label:m.label,value:m.value}))});
 }
 return [...map.values()].sort((a,b)=>a.at-b.at).slice(-480);
}
export function archiveCards(current,previous,now=Date.now()){
 const old=new Map((Array.isArray(previous)?previous:[]).map(c=>[c.id,c]));
 return current.map(c=>{
  const p=old.get(c.id),priorAt=instant(p?.publishedAt),captures=[...(Array.isArray(p?.historyCaptures)?p.historyCaptures:[])];
  if(p&&Number.isFinite(priorAt))captures.push(captureCard(p,priorAt));
  captures.push(captureCard(c,now));
  return {...c,historySeries:mergeSeries(p,c),historyCaptures:retainCaptures(captures,now),...(c.id==="dashboards"?{endpointHistory:endpointHistory(c,p,now)}:{}),...(["action1","vercel"].includes(c.id)?{fleetHistory:fleetHistory(c,p,now)}:{})};
 });
}
export function historicalView(card,s){
 const w=windowFor(s);if(!w)return null;
 const series=nativeSeries(card).map(x=>({...x,points:x.points.filter(p=>inWindow(p.at,w,x.kind))})).filter(x=>x.points.some(p=>p.n!==null));
 const captures=(Array.isArray(card.historyCaptures)?card.historyCaptures:[]).filter(x=>x&&inWindow(x.at,w)&&Array.isArray(x.metrics)).sort((a,b)=>a.at-b.at);
 // Fitbit and native health measurement cards use actual measurement dates, never collection dates as substitutes.
 const isMeasurement=card.id?.startsWith("fitbit-")||["body","hrv","sleephist"].includes(card.id);
 const all=nativeSeries(card).flatMap(s=>s.points.filter(p=>p.n!==null).map(p=>p.at));
 const available=all.length?{first:Math.min(...all),last:Math.max(...all)}:null;
 return {window:w,series,captures:isMeasurement?[]:captures,available,measurement:isMeasurement};
}
