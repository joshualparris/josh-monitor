// One read-only presentation layer for public and decrypted private cards.
export const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const statusText={ok:"OK",warn:"Attention",down:"Down",unconfigured:"Not configured"};
const num=new Intl.NumberFormat("en-AU",{maximumFractionDigits:2});
const local=new Intl.DateTimeFormat("en-AU",{timeZone:"Australia/Sydney",day:"numeric",month:"short",hour:"numeric",minute:"2-digit"});
const utcTime=new Intl.DateTimeFormat("en-AU",{timeZone:"Australia/Sydney",hour:"numeric",minute:"2-digit"});
const finite=v=>typeof v==="number"&&Number.isFinite(v);
const valueText=v=>finite(v)?num.format(v):typeof v==="string"?v:"Not available";
const timestamp=v=>typeof v==="string"&&/^\d{4}-\d{2}-\d{2}T/.test(v)?Date.parse(v):NaN;
const isMeta=l=>/^(source|provenance|connection|rule|data last committed|snapshot taken|updated|data ends|observed at|reading age|last updated|data last updated)\b/i.test(l);
const exactScalar=v=>finite(v)||typeof v==="string"&&/^(?:[+$-]?\d[\d,.]*(?:\s*(?:% RH|%|°C|kg|bpm|ms|h|min|km\/h|\/min|\/100))?(?:\s*\/\s*\d[\d,.]*)?|\d+h\s*\d+m|\d[\d,.]*\s+of\s+\d[\d,.]*)$/i.test(v.trim());
const get=(metrics,label)=>metrics.find(m=>m.label===label);
const statusOf=(r,now)=>{if(r.id==="inkbird"&&r.status==="ok"){const t=timestamp(get(r.metrics??[],"Observed at (UTC)")?.value);if(Number.isFinite(t)&&now-t>900000)return "warn";}return Object.hasOwn(statusText,r.status)?r.status:"unconfigured";};
const dateValue=(m,now)=>{if(m.label==="Observed at (UTC)"&&Number.isFinite(timestamp(m.value)))return local.format(timestamp(m.value))+" (Sydney)";if(m.label==="Reading age"){return valueText(m.value)+" at snapshot";}return valueText(m.value);};
export function parseSeries(m){
 const label=String(m.label??""),v=m.value;if(typeof v!=="string")return null;
 const hourly=/^(Temperature|Humidity) hourly means \(UTC\)$/.exec(label);
 const monthly=label==="Monthly average, last 12 months"||label==="Nights under 6 h (last 3 months)";
 if(!hourly&&!monthly)return null;
 const points=[];
 for(const part of v.split("·")){
  const match=hourly?/^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2})\s+(-?\d+(?:\.\d+)?)$/.exec(part.trim()):/^(\d{2}|\d{4})-(0[1-9]|1[0-2])\s+(\d+(?:\.\d+)?)\s*(%|h)?$/.exec(part.trim());
  if(!match)return null;
  const at=hourly?Date.parse(match[1]+"Z"):Date.parse((match[1].length===2?"20"+match[1]:match[1])+"-"+match[2]+"-01T00:00:00Z");
  const n=Number(match[hourly?2:3]);
  const unit=hourly?(hourly[1]==="Temperature"?"°C":"% RH"):label.startsWith("Nights")?"%":"h";
  if(!Number.isFinite(at)||!finite(n)||(unit==="°C"&&(n< -40||n>100))||(unit.startsWith("%")&&(n<0||n>100))||(unit==="h"&&(n<0||n>24))||(!hourly&&match[4]&&match[4]!==unit))return null;
  points.push({at,n});
 }
 points.sort((a,b)=>a.at-b.at);
 if(points.length<2||new Set(points.map(p=>p.at)).size!==points.length)return null;
 return {label:hourly?hourly[1]+" · hourly average":label,unit:hourly?(hourly[1]==="Temperature"?"°C":"% RH"):label.startsWith("Nights")?"%":"h",kind:hourly?"hourly":"monthly",points};
}
export function lineChart(s){
 const p=s.points,lo=Math.min(...p.map(x=>x.n)),hi=Math.max(...p.map(x=>x.n)),pad=Math.max((hi-lo)*.12,s.unit.startsWith("%")?1:.2),min=lo-pad,max=hi+pad;
 const x=t=>10+(t-p[0].at)/(p.at(-1).at-p[0].at)*280,y=n=>8+(max-n)/(max-min)*64;
 const chunks=[];let segment=[];
 for(let i=0;i<p.length;i++){if(i&&p[i].at-p[i-1].at>(s.kind==="hourly"?3600000:32*86400000)){chunks.push(segment);segment=[];}segment.push(p[i]);}chunks.push(segment);
 const path=chunks.map(c=>c.length===1?'<circle cx="'+x(c[0].at).toFixed(2)+'" cy="'+y(c[0].n).toFixed(2)+'" r="2.5" fill="currentColor"/>':'<polyline fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" vector-effect="non-scaling-stroke" points="'+c.map(v=>x(v.at).toFixed(2)+","+y(v.n).toFixed(2)).join(" ")+'"/>').join("");
 const date=t=>s.kind==="hourly"?local.format(t):new Intl.DateTimeFormat("en-AU",{timeZone:"UTC",month:"short",year:"2-digit"}).format(t);
 const unit=s.unit;
 const table=p.map(v=>'<tr><th scope="row">'+esc(date(v.at))+'</th><td>'+esc(num.format(v.n)+" "+unit)+'</td></tr>').join("");
 return '<figure class="mini-chart"><figcaption><span>'+esc(s.label)+'</span><strong>'+esc(num.format(lo)+"–"+num.format(hi)+" "+unit)+'</strong></figcaption><svg class="chart-svg '+(unit==="°C"?"temp-chart":"cool-chart")+'" viewBox="0 0 300 80" role="img" aria-label="'+esc(s.label+", range "+num.format(lo)+" to "+num.format(hi)+" "+unit)+'"><path d="M10 8H290 M10 40H290 M10 72H290" stroke="var(--line)" fill="none" stroke-dasharray="3 4"/>'+path+'</svg><div class="chart-axis"><span>'+esc(date(p[0].at))+'</span><span>'+esc(date(p.at(-1).at))+'</span></div><details class="chart-table"><summary>Chart data ('+p.length+')</summary><table><thead><tr><th scope="col">Time</th><th scope="col">Average ('+esc(unit)+')</th></tr></thead><tbody>'+table+'</tbody></table></details></figure>';
}
function metricRow(m,now){
 const pct=finite(m.pct)&&m.pct>=0&&m.pct<=100?m.pct:null;
 return '<div class="metric"><dt>'+esc(m.label)+'</dt><dd>'+esc(dateValue(m,now))+(pct===null?"":'<div class="metric-bar" aria-hidden="true"><i style="width:'+pct+'%"></i></div>')+'</dd></div>';
}
function safeSummary(r,now,status){
 if(r.id==="inkbird"){const t=timestamp(get(r.metrics??[],"Observed at (UTC)")?.value);if(Number.isFinite(t)){const age=Math.max(0,Math.floor((now-t)/60000));return (status==="warn"?"Stale reading · ":"Last measured · ")+local.format(t)+" Sydney · "+age+" min ago";}}
 return valueText(r.summary);
}
function partitionChart(r,metrics){
 let entries=[],total=0,label="";
 if(r.id==="feed-tasks"){
  entries=["P0","P1","P2"].map(l=>({l,n:Number(get(metrics,l)?.value)}));total=Number(get(metrics,"Tasks in register")?.value);label="Registered task priorities";
 }else if(r.id==="feed-registry"){
  const live=String(get(metrics,"Live / protected")?.value??"").match(/^(\d+)\s*\/\s*(\d+)$/),other=String(get(metrics,"Private / none / stale")?.value??"").match(/^(\d+)\s*\/\s*(\d+)\s*\/\s*(\d+)$/);
  if(!live||!other)return "";entries=["Live","Protected","Private","No site","Stale"].map((l,i)=>({l,n:Number([...live.slice(1),...other.slice(1)][i])}));total=Number(get(metrics,"Canonical register size")?.value);label="Registry statuses";
 }else return "";
 if(!Number.isSafeInteger(total)||total<=0||entries.some(p=>!Number.isSafeInteger(p.n)||p.n<0)||entries.reduce((a,p)=>a+p.n,0)>total)return "";
 if(r.id==="feed-tasks"){const rest=total-entries.reduce((a,p)=>a+p.n,0);if(rest)entries.push({l:"Other / not shown",n:rest});}
 else if(entries.reduce((a,p)=>a+p.n,0)!==total)return "";
 return '<figure class="compare-chart"><figcaption>'+esc(label)+'</figcaption>'+entries.map(p=>'<div class="compare-row"><span>'+esc(p.l)+'</span><strong>'+num.format(p.n)+'</strong><div class="metric-bar" aria-hidden="true"><i style="width:'+(p.n/total*100).toFixed(2)+'%"></i></div></div>').join("")+'</figure>';
}
const priorityLabels={
 inkbird:["Temperature","Humidity"],"feed-tasks":["Tasks in register"],"feed-registry":["Canonical register size"],action1:["Endpoints","Online"],weather:["Temperature","Humidity"],
};
export function renderCard(r,now=Date.now()){
 const metrics=Array.isArray(r.metrics)?r.metrics.filter(m=>m&&typeof m.label==="string"):[],status=statusOf(r,now);
 const series=metrics.map(m=>({m,s:parseSeries(m)})).filter(x=>x.s);
 const used=new Set(series.map(x=>x.m));
 const primary=(priorityLabels[r.id]??[]).map(l=>get(metrics,l)).filter(m=>m&&exactScalar(m.value));
 if(!primary.length)primary.push(...metrics.filter(m=>!used.has(m)&&!isMeta(m.label)&&exactScalar(m.value)).slice(0,2));
 primary.forEach(m=>used.add(m));
 const compare=partitionChart(r,metrics);
 const preview=metrics.filter(m=>!used.has(m)&&!isMeta(m.label)&&String(m.value??"").length<=48&&m.label.length<=60&&!(compare&&/^(P[012]|Live \/ protected|Private \/ none \/ stale)$/.test(m.label))).slice(0,r.id==="inkbird"?2:3);
 const headline=primary.map(m=>'<div class="kpi"><span>'+esc(m.label)+'</span><strong>'+esc(valueText(m.value))+'</strong></div>').join("");
 const details=metrics.map(m=>{const s=series.find(x=>x.m===m);return s?'<div class="metric"><dt>'+esc(m.label)+'</dt><dd>'+s.s.points.length+' readings · see chart data above</dd></div>':metricRow(m,now)}).join("");
 return '<article class="card monitor-card" data-card-id="'+esc(r.id)+'" data-status="'+status+'"><header class="card-heading"><h3>'+esc(r.name)+'</h3><span class="st"><span class="dot '+status+'" aria-hidden="true"></span>'+statusText[status]+'</span></header><p class="card-summary">'+esc(safeSummary(r,now,status))+'</p>'+(headline?'<div class="kpi-grid">'+headline+'</div>':"")+series.map(x=>lineChart(x.s)).join("")+compare+(preview.length?'<dl class="metric-list">'+preview.map(m=>metricRow(m,now)).join("")+'</dl>':"")+(r.id==="inkbird"?'<a class="card-link" href="https://dadlan-inkbird.vercel.app/" target="_blank" rel="noopener noreferrer">Open Inkbird dashboard ↗</a>':"")+(metrics.length?'<details class="card-details"><summary>All readings &amp; source details ('+metrics.length+')</summary><dl class="metric-list">'+details+'</dl></details>':"")+'</article>';
}
export function renderGroups(results,groups,now=Date.now()){
 return groups.map(g=>{const rows=results.filter(r=>r.group===g);if(!rows.length)return "";const rank={down:0,warn:1,unconfigured:2,ok:3};rows.sort((a,b)=>rank[statusOf(a,now)]-rank[statusOf(b,now)]);return '<section class="monitor-group"><h2>'+esc(g)+' <span class="group-count">'+rows.length+' cards</span></h2><div class="grid">'+rows.map(r=>renderCard(r,now)).join("")+'</div></section>';}).join("");
}
