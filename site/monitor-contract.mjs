// Validated, numeric chart contract. Presentation strings are never chart inputs.
export const finite=v=>typeof v==="number"&&Number.isFinite(v);
export const instant=v=>typeof v==="string"&&/^\d{4}-\d{2}-\d{2}T.*(?:Z|[+-]\d{2}:\d{2})$/.test(v)?Date.parse(v):NaN;
const bounds={index:[0,1000000],mm:[0,3000],"°C":[-80,100],"% RH":[0,100],"%":[0,100],h:[0,24],bpm:[1,300],ms:[0,10000],steps:[0,1000000],kg:[0,500],AQI:[0,1000],"µg/m³":[0,100000],ML:[0,10000000],"% full":[0,200],"US$":[-1000000,1000000],AUD:[-100000000,100000000],count:[0,1000000000],"ms (probe)":[0,120000],"h (scheduled)":[0,10000]};
export function validateSeries(s,minRecorded=2){
 if(!s||!Object.hasOwn(bounds,s.unit)||!["hourly","daily","monthly","sampled"].includes(s.kind)||typeof s.label!=="string"||!Array.isArray(s.points)||s.points.length<minRecorded||s.points.length>2000)return null;
 const [min,max]=bounds[s.unit];let previous=-Infinity;let count=0;
 for(const p of s.points){if(!p||!Number.isSafeInteger(p.at)||p.at<=previous||p.at<Date.UTC(1900,0,1)||p.at>4102444800000||!(p.n===null||(finite(p.n)&&p.n>=min&&p.n<=max)))return null;if((p.lo!==undefined||p.hi!==undefined)&&(!finite(p.n)||!finite(p.lo)||!finite(p.hi)||p.lo<min||p.hi>max||p.lo>p.n||p.hi<p.n))return null;if(p.samples!==undefined&&(!Number.isSafeInteger(p.samples)||p.samples<1||p.samples>1000000))return null;previous=p.at;if(p.n!==null)count++;}
 return count>=minRecorded?s:null;
}
export function validatePartition(total,parts){
 if(!Number.isSafeInteger(total)||total<=0||!Array.isArray(parts)||parts.length<2||parts.length>50||parts.some(p=>!p||typeof p.label!=="string"||!Number.isSafeInteger(p.value)||p.value<0)||new Set(parts.map(p=>p.label)).size!==parts.length||parts.reduce((n,p)=>n+p.value,0)!==total)return null;
 return parts;
}
export const publicIds=new Set(["weather","waternsw","fire","air","dubbo-air","adzuna","mapillary","device-jpdesktop","device-imac2017","device-android-phone"]);
export function uniqueCards(cards){const seen=new Set();return (Array.isArray(cards)?cards:[]).filter(c=>c&&typeof c.id==="string"&&c.id&&typeof c.name==="string"&&typeof c.group==="string"&&Array.isArray(c.metrics)&&!seen.has(c.id)&&seen.add(c.id));}
export function chartNumber(m){return finite(m?.numeric)?m.numeric:finite(m?.value)?m.value:null;}
export const states={ok:"Healthy",warn:"Attention",down:"Failed",unconfigured:"Not configured",stale:"Stale",delayed:"Delayed",unknown:"Unknown",disabled:"Disabled",protected:"Protected",unavailable:"Unavailable"};
export function sourceState(c,now=Date.now()){
 const state=Object.hasOwn(states,c.state)?c.state:Object.hasOwn(states,c.status)?c.status:"unknown";
 if(["disabled","down","unconfigured","unknown","unavailable","protected"].includes(state))return state;
 const observed=instant(c.observedAt);
 if(finite(c.freshForMs)&&c.freshForMs>0&&Number.isFinite(observed)&&now-observed>c.freshForMs)return c.id.startsWith("connector-")&&now-observed<=10800000?"delayed":"stale";
 return state;
}
export const SNAPSHOT_LATE_MS=35*60000;
export function cardState(c,now=Date.now()){
 const state=sourceState(c,now),published=instant(c.publishedAt);
 return state==="ok"&&Number.isFinite(published)&&now-published>SNAPSHOT_LATE_MS?"stale":state;
}
// A publication delay is one shared issue, not a failure of every source.
export function attentionModel(cards,publication,now=Date.now()){
 const rows=uniqueCards(cards),order=["down","unavailable","stale","delayed","warn","unknown","unconfigured"];
 const issues=rows.map(card=>({card,state:sourceState(card,now)})).filter(x=>order.includes(x.state)).sort((a,b)=>order.indexOf(a.state)-order.indexOf(b.state));
 const late=new Map();
 const add=(t,id)=>{if(!Number.isFinite(t)||now-t<=SNAPSHOT_LATE_MS)return;if(!late.has(t))late.set(t,new Set());if(id)late.get(t).add(id);};
 add(instant(publication));
 for(const c of rows)add(instant(c.publishedAt),c.id);
 // The public header and cards normally refer to exactly the same publication.
 const snapshots=[...late].map(([at,ids])=>({at,ageMinutes:Math.floor((now-at)/60000),affected:ids.size})).sort((a,b)=>a.at-b.at);
 return {issues,snapshots,issueCount:issues.length+snapshots.length};
}
export function counts(cards,now=Date.now()){const out=Object.fromEntries(Object.keys(states).map(k=>[k,0]));for(const c of uniqueCards(cards))out[cardState(c,now)]++;return out;}
export function normalizeTimedRows(rows,key,unit,kind,label,timeKey="t"){
 const points=[];const seen=new Set();
 for(const r of Array.isArray(rows)?rows:[]){const t=r?.[timeKey],at=timeKey==="date"&&typeof t==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(t)?Date.parse(t+"T00:00:00Z"):instant(t);
 if(!Number.isSafeInteger(at)||seen.has(at))continue;seen.add(at);
 const v=r[key];const b=bounds[unit];points.push({at,n:b&&finite(v)&&v>=b[0]&&v<=b[1]?v:null});}
 points.sort((a,b)=>a.at-b.at);return validateSeries({unit,kind,label,points:points.slice(-1500)});
}
export function partitionCards(publicCards,privateCards){const pub=uniqueCards(publicCards),ids=new Set(pub.map(c=>c.id));return {pub,priv:uniqueCards(privateCards).filter(c=>!ids.has(c.id))};}

export const QUARTER_MS=15*60000;
// Raw archive stays at 60 days. Preserve timestamps; never synthesize a missing slot.
export function recordQuarterHour(rows,sample,now=Date.now()){
 const valid=(Array.isArray(rows)?rows:[]).filter(p=>p&&Number.isFinite(instant(p.t))&&instant(p.t)>=now-60*86400000&&instant(p.t)<=now+120000).sort((a,b)=>instant(a.t)-instant(b.t));
 const at=instant(sample?.t);if(Number.isFinite(at)&&at<=now+120000&&at>=now-60*86400000&&!valid.some(p=>Math.floor(instant(p.t)/QUARTER_MS)===Math.floor(at/QUARTER_MS)))valid.push(sample);
 return valid.sort((a,b)=>instant(a.t)-instant(b.t)).slice(-5760);
}
export function captureCoverage(rows,key,now=Date.now()){
 const last=Math.floor(now/QUARTER_MS)-1,first=last-95;
 const slots=new Set();for(const row of Array.isArray(rows)?rows:[]){const at=instant(row?.t),slot=Math.floor(at/QUARTER_MS);if(slot>=first&&slot<=last&&finite(row[key]))slots.add(slot);}
 return {recorded:slots.size,expected:96,percent:Math.round(100*slots.size/96)};
}
export function publicHistorySeries(rows,key,unit,label,now=Date.now()){
 const cut=now-14*86400000,older=new Map(),recent=[];
 for(const p of (Array.isArray(rows)?rows:[]).slice().sort((a,b)=>instant(a?.t)-instant(b?.t))){const at=instant(p?.t);if(!Number.isFinite(at)||at<now-60*86400000||at>now+120000)continue;if(at>=cut)recent.push(p);else {const h=Math.floor(at/3600000);if(!older.has(h)||finite(p[key]))older.set(h,p);}}
 const short=normalizeTimedRows(recent,key,unit,"sampled",label+" · Monitor samples (recent 15-minute target)");
 const long=normalizeTimedRows([...older.values()],key,unit,"sampled",label+" · Older monitor samples (hourly display)");
 return [...(short?[{...short,cadenceMs:QUARTER_MS}]:[]),...(long?[long]:[])];
}
