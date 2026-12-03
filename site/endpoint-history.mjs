// Private estate only. Retain actual observed HTTP probes; never infer continuity.
const DAY=86400000;
const allowed=new Set(["up","locked","down","none"]);
export function endpointKey(value){try{const u=new URL(value);if(u.protocol!=="https:"||u.username||u.password||u.search||u.hash)return null;return u.href.replace(/\/$/,"");}catch{return null;}}
export function endpointHistory(current,previous,now=Date.now()){
 const map=new Map();
 const add=(url,p)=>{const key=endpointKey(url);if(!key||!Number.isSafeInteger(p?.at)||p.at>now+120000||p.at<now-90*DAY||!allowed.has(p.state))return;const rows=map.get(key)??new Map();const ms=typeof p.ms==="number"&&Number.isFinite(p.ms)&&p.ms>=0&&p.ms<=120000&&["up","locked"].includes(p.state)?p.ms:null;rows.set(Math.floor(p.at/3600000),{at:p.at,state:p.state,ms});map.set(key,rows);};
 for(const item of Array.isArray(previous?.endpointHistory)?previous.endpointHistory:[])for(const p of Array.isArray(item.points)?item.points:[])add(item.url,p);
 for(const c of [previous,current]){
  const at=Date.parse(c?.generatedAt??"");if(!Number.isFinite(at))continue;
  for(const r of Array.isArray(c?.dash)?c.dash:[]){
   // Only actual HTTP probes, not historical links or repository checks.
   if(!allowed.has(r.live)||!/HTTP \d{3}|Unreachable or timeout|Redirect limit reached|Redirect not eligible/i.test(r.note??""))continue;
   add(r.url,{at,state:r.live,ms:r.ms});
  }
 }
 return [...map.entries()].slice(0,500).map(([url,rows])=>({url,points:[...rows.values()].sort((a,b)=>a.at-b.at).slice(-90)}));
}
export function endpointSeries(item){
 const points=(item?.points??[]).filter(p=>Number.isSafeInteger(p.at)).map(p=>({at:p.at,n:typeof p.ms==="number"?p.ms:null}));
 return points.filter(p=>p.n!==null).length>=2?{label:"HTTP response latency · recorded probes",unit:"ms (probe)",kind:"sampled",points}:null;
}
