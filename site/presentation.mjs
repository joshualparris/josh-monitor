import {finite,instant,normalizeTimedRows,publicIds,cardState,states} from "./monitor-contract.mjs";
export const sections=[["overview","Overview"],["health","Health & home"],["personal","Personal organisation"],["fleet","Fleet"],["code","Code & security"],["hosting","Hosting & services"],["estate","Estate"],["all","All cards"]];
const healthIds=new Set(["body","sleep","hrv","inkbird","withings","healthfeed","ja-body","connector-healthSync"]);
export function sectionOf(c){
 if(c.id==="dashboards"||c.group==="Dashboards")return "estate";
 if(c.group==="Health"||c.group==="Environment"||healthIds.has(c.id)||c.id.startsWith("fitbit-")||/sleep|health|weight|hrv|climate/i.test(c.name))return "health";
 if(c.group==="Fleet")return "fleet";if(c.group==="Code")return "code";
 if(["Hosting","AI","Voice","Maps","Edge"].includes(c.group))return "hosting";return "personal";
}
export const safeLink=v=>{try{const u=new URL(v);return u.protocol==="https:"&&!u.username&&!u.password&&!u.search&&!u.hash?u.href:null;}catch{return null;}};
export const sourceUrls={inkbird:"https://dadlan-inkbird.vercel.app/",weather:"https://open-meteo.com/",air:"https://open-meteo.com/",waternsw:"https://www.waternsw.com.au/",fire:"https://www.rfs.nsw.gov.au/",action1:"https://app.au.action1.com/",github:"https://github.com/",vercel:"https://vercel.com/",cloudflare:"https://dash.cloudflare.com/",openrouter:"https://openrouter.ai/",elevenlabs:"https://elevenlabs.io/",cartesia:"https://play.cartesia.ai/",mapillary:"https://www.mapillary.com/",dashboards:"https://joshhub-backup.onrender.com/estate/dashboards"};
export const sourceName=c=>String(c.sourceName??c.metrics?.find(m=>/^(source|provenance)$/i.test(m.label))?.value??c.name);
export const sourceLink=c=>safeLink(c.sourceUrl??sourceUrls[c.id]);
export function matchCard(c,filters,now=Date.now()){
 const st=cardState(c,now),q=String(filters.query??"").trim().toLocaleLowerCase();
 const text=[c.name,c.group,sourceName(c),...(c.metrics??[]).map(m=>m.label)].join(" ").toLocaleLowerCase();
 return (!q||text.includes(q))&&(!filters.status||st===filters.status)&&(!filters.source||sourceName(c)===filters.source)&&(!filters.freshness||(filters.freshness==="overdue"?["stale","delayed"].includes(st):filters.freshness==="unknown"? !Number.isFinite(instant(c.observedAt??c.sourcePublishedAt??c.collectedAt)):!["stale","delayed","unavailable","unknown","down","disabled","unconfigured"].includes(st)&&Number.isFinite(instant(c.observedAt??c.sourcePublishedAt??c.collectedAt)))) ;
}
export const defaultPrefs={theme:"system",density:"comfortable",pins:[],hidden:[],hideLow:false,chartMode:"gaps"};
export function cleanPrefs(p){
 return {theme:["light","dark","system"].includes(p?.theme)?p.theme:"system",density:p?.density==="compact"?"compact":"comfortable",pins:Array.isArray(p?.pins)?[...new Set(p.pins.filter(x=>publicIds.has(x)))]:[],hidden:Array.isArray(p?.hidden)?[...new Set(p.hidden.filter(x=>publicIds.has(x)))]:[],hideLow:p?.hideLow===true,chartMode:["gaps","connected","points"].includes(p?.chartMode)?p.chartMode:"gaps"};
}
export function dayStamp(s){if(typeof s!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(s))return null;const t=Date.parse(s+"T00:00:00Z");return Number.isFinite(t)&&new Date(t).toISOString().slice(0,10)===s?t:null;}
export function calendarCoverage(days,key,end,valid,convert=v=>v,window=7){
 const at=dayStamp(end);if(at===null||!Number.isInteger(window)||window<1||window>366)return {points:[],recorded:0,expected:window};
 const byDay=new Map();for(const d of Array.isArray(days)?days:[]){const t=dayStamp(d?.date);if(t===null)continue;const n=valid(d[key])?convert(d[key]):null;if(byDay.has(t)&&byDay.get(t)!==n)byDay.set(t,null);else byDay.set(t,n);}
 const points=Array.from({length:window},(_,i)=>{const t=at-(window-1-i)*86400000;return {at:t,n:byDay.get(t)??null};});
 return {points,recorded:points.filter(p=>p.n!==null).length,expected:window};
}
export const fitbitDefs=[["sleep_minutes","Sleep","h",v=>v/60,0,1440],["steps","Steps","steps",v=>v,0,1000000],["resting_hr_bpm","Resting heart rate","bpm",v=>v,1,300],["hrv_rmssd_ms","HRV (RMSSD)","ms",v=>v,0,10000],["spo2_percent","Blood oxygen","%",v=>v,0,100]];
export function fitbitCards(f,now=Date.now()){
 const today=new Intl.DateTimeFormat("en-CA",{timeZone:"Australia/Sydney",year:"numeric",month:"2-digit",day:"2-digit"}).format(now);
 const days=(Array.isArray(f?.days)?f.days:[]).filter(d=>dayStamp(d?.date)!==null&&d.date<=today).sort((a,b)=>a.date.localeCompare(b.date));
 const end=days.at(-1)?.date??today,published=instant(f?.published_at_utc),sourcePublishedAt=Number.isFinite(published)?f.published_at_utc:undefined;
 return fitbitDefs.map(([key,label,unit,convert,min,max])=>{
 const valid=v=>finite(v)&&v>=min&&v<=max,coverage=calendarCoverage(days,key,end,valid,convert),latest=days.filter(d=>valid(d[key])).at(-1),v=latest?convert(latest[key]):null;
 const full=calendarCoverage(days,key,end,valid,convert,Math.min(366,Math.max(1,Math.round((dayStamp(end)-dayStamp(days[0]?.date??end))/86400000)+1)));
 const state=!latest?"unavailable":!Number.isFinite(published)||now-published>21600000||dayStamp(today)-dayStamp(latest.date)>86400000*2?"stale":"ok";
 return {id:"fitbit-"+key,name:label+" · Fitbit",group:"Health",status:state==="ok"?"ok":"warn",state,summary:latest?"Latest recorded "+latest.date:"No verified reading",sourceName:"Google Health / Fitbit via DadLAN",historySeries:[{label:label+" · daily",unit,kind:"daily",points:full.points}],sourcePublishedAt,collectedAt:new Date(now).toISOString(),metrics:[{label:key==="steps"&&latest?.date===today?"Steps today":"Latest recorded value",value:v===null?"Not available":String(Math.round(v*100)/100)+" "+unit,numeric:v},{label:"Measurement date",value:latest?.date??"Not reported"},{label:"Calendar coverage",value:coverage.recorded+" / "+coverage.expected+" days ("+end+" end)"},{label:"Raw recorded value",value:latest?latest[key]:"Not available"},{label:"Raw unit",value:key==="sleep_minutes"?"minutes":unit},{label:"Last 7 calendar days",value:coverage.recorded+" recorded days",series:{label:label+" · 7 calendar days",unit,kind:"daily",points:coverage.points}}],ms:0};
 });
}
export const stateIcon={ok:"✓",down:"!",warn:"!",stale:"◷",delayed:"◷",unavailable:"–",unknown:"?",disabled:"Ⅱ",unconfigured:"–",protected:"▣"};
