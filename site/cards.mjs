import {validateSeries,validatePartition,cardState,states,instant} from "./monitor-contract.mjs";
import {sourceName,sourceLink,stateIcon} from "./presentation.mjs";
import {historicalView,nativeSeries} from "./history-nav.mjs";
import {noteForCard} from "./environment-history.mjs";
import {wrapSeries,snapshotAnalytics,dailyClimate,sleepDistribution,estateLatency,formatAt,seriesGap} from "./analytics.mjs";
import {sourceAnnotations,annotationsHTML} from "./quality.mjs";
import {calendarSchedule} from "./calendar-schedule.mjs";
import {metricLabel} from "./metric-help.mjs";
// One read-only presentation layer for public and decrypted private cards.
export const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const statusText=states;
const num=new Intl.NumberFormat("en-AU",{maximumFractionDigits:2});
const local=new Intl.DateTimeFormat("en-AU",{timeZone:"Australia/Sydney",day:"numeric",month:"short",hour:"numeric",minute:"2-digit"});
const utcTime=new Intl.DateTimeFormat("en-AU",{timeZone:"Australia/Sydney",hour:"numeric",minute:"2-digit"});
const finite=v=>typeof v==="number"&&Number.isFinite(v);
const valueText=v=>finite(v)?num.format(v):typeof v==="string"?v:"Not available";
const timestamp=v=>typeof v==="string"&&/^\d{4}-\d{2}-\d{2}T/.test(v)?Date.parse(v):NaN;
const isMeta=l=>/^(source|provenance|connection|rule|data last committed|snapshot taken|updated|data ends|observed at|reading age|last updated|data last updated)\b/i.test(l);
const exactScalar=v=>finite(v)||typeof v==="string"&&/^(?:[+$-]?\d[\d,.]*(?:\s*(?:% RH|%|°C|kg|bpm|ms|steps|h|min|km\/h|\/min|\/100))?(?:\s*\/\s*\d[\d,.]*)?|\d+h\s*\d+m|\d[\d,.]*\s+of\s+\d[\d,.]*)$/i.test(v.trim());
const get=(metrics,label)=>metrics.find(m=>m.label===label);
export const statusOf=cardState;
const dateValue=(m,now)=>{if(m.label==="Observed at (UTC)"&&Number.isFinite(timestamp(m.value)))return local.format(timestamp(m.value))+" (Sydney) · "+m.value;if(m.label==="Reading age"){return valueText(m.value)+" at snapshot";}return valueText(m.value);};
export function parseSeries(m){return validateSeries(m?.series);}
export function lineChart(s){return wrapSeries(s,drawSeries);}
export function drawSeries(s){
 if(!validateSeries(s))return "";
 const p=s.points,valid=p.filter(x=>x.n!==null),lo=Math.min(...valid.map(x=>finite(x.lo)?x.lo:x.n)),hi=Math.max(...valid.map(x=>finite(x.hi)?x.hi:x.n)),pad=Math.max((hi-lo)*.12,s.unit.startsWith("%")?1:.2),min=(s.unit==="steps"||s.unit==="h (scheduled)"||(s.unit==="h"&&s.kind==="daily")?0:["count","%","% RH","h","ms","kg","AQI","ML","% full","µg/m³"].includes(s.unit)?Math.max(0,lo-pad):lo-pad),max=(["%","% RH"].includes(s.unit)?Math.min(100,hi+pad):hi+pad);
 const x=t=>53+(t-p[0].at)/(p.at(-1).at-p[0].at)*242,y=n=>10+(max-n)/(max-min)*76;
 const gap=seriesGap(s);const chunks=[];let segment=[];
 for(let i=0;i<p.length;i++){if(p[i].n===null||(i&&p[i].at-p[i-1].at>gap)){if(segment.length)chunks.push(segment);segment=[];}if(p[i].n!==null)segment.push(p[i]);}if(segment.length)chunks.push(segment);
 const band=valid.filter(v=>finite(v.lo)&&finite(v.hi)).map(v=>'<line x1="'+x(v.at)+'" x2="'+x(v.at)+'" y1="'+y(v.lo)+'" y2="'+y(v.hi)+'" stroke="currentColor" stroke-width="5" opacity=".24"/>').join("");
 const bars=s.unit==='steps'||s.unit==="h (scheduled)"||(s.unit==='h'&&s.kind==='daily');
 const dot=(v,cls)=>'<circle class="'+cls+'" cx="'+x(v.at).toFixed(2)+'" cy="'+y(v.n).toFixed(2)+'" r="2.5" fill="currentColor"/>';
 const segments=chunks.map(c=>c.length===1?dot(c[0],"chart-isolated"):'<polyline class="chart-segment" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" vector-effect="non-scaling-stroke" points="'+c.map(v=>x(v.at).toFixed(2)+","+y(v.n).toFixed(2)).join(" ")+'"/>').join("");
 const bridges=chunks.slice(1).map((c,i)=>{const a=chunks[i].at(-1),b=c[0];return '<line class="chart-gap-bridge" x1="'+x(a.at).toFixed(2)+'" y1="'+y(a.n).toFixed(2)+'" x2="'+x(b.at).toFixed(2)+'" y2="'+y(b.n).toFixed(2)+'" stroke="currentColor" stroke-width="1.5" stroke-dasharray="4 4" opacity=".65" vector-effect="non-scaling-stroke"/>';}).join("");
 const path=bars?valid.map(v=>'<rect x="'+(x(v.at)-2)+'" y="'+y(v.n)+'" width="4" height="'+Math.max(0,y(min)-y(v.n))+'" fill="currentColor"/>').join(""):segments+bridges+'<g class="chart-all-points">'+valid.map(v=>dot(v,"chart-point")).join("")+'</g>';
 const date=t=>s.kind==="monthly"?new Intl.DateTimeFormat("en-AU",{timeZone:"UTC",month:"short",year:"numeric"}).format(t):s.kind==="daily"?new Intl.DateTimeFormat("en-AU",{timeZone:"UTC",day:"numeric",month:"short",year:"numeric"}).format(t):local.format(t);
 const unit=s.unit,ticks=[max,(max+min)/2,min];
 const grid=ticks.map(v=>'<path d="M53 '+y(v)+'H295" stroke="var(--line)" fill="none" stroke-dasharray="3 4"/><text x="47" y="'+(y(v)+3)+'" text-anchor="end" font-size="10" fill="var(--mut)">'+esc(num.format(v))+'</text>').join("");
 const table=p.map(v=>'<tr><th scope="row">'+esc(date(v.at))+'</th><td>'+esc(v.n===null?"Missing":String(v.n)+" "+unit)+'</td><td>'+esc(finite(v.lo)&&finite(v.hi)?v.lo+'–'+v.hi:'—')+'</td><td>'+esc(v.samples??'—')+'</td><td>'+esc(new Date(v.at).toISOString())+'</td></tr>').join("");
 return '<figure class="mini-chart"><figcaption><span>'+esc(s.label)+' ('+esc(unit)+')</span><strong>'+esc(num.format(lo)+"–"+num.format(hi)+" "+unit)+'</strong></figcaption><svg class="chart-svg '+(unit==="°C"?"temp-chart":"cool-chart")+'" viewBox="0 0 300 96" role="img" aria-label="'+esc(s.label+", observed range "+num.format(lo)+" to "+num.format(hi)+" "+unit)+'">'+grid+band+path+'</svg><div class="chart-axis"><span>'+esc(date(p[0].at))+'</span><span>'+esc(date(p.at(-1).at))+'</span></div><p class="sub chart-note">Local scale (not necessarily zero) · '+valid.length+'/'+p.length+' recorded points · '+(bars?'bars show recorded values':'<span class="chart-note-gaps">gaps are not interpolated</span><span class="chart-note-connected">dashed lines bridge gaps visually; no readings added</span><span class="chart-note-points">recorded points only</span>')+'</p><details class="chart-table"><summary>Chart data ('+p.length+')</summary><div class="table-scroll"><table><thead><tr><th scope="col">Time</th><th scope="col">Value ('+esc(unit)+')</th><th scope="col">Min–max</th><th scope="col">Samples</th><th scope="col">UTC</th></tr></thead><tbody>'+table+'</tbody></table></div></details></figure>';
}
function metricRow(m,now,source=""){
 const pct=finite(m.pct)&&m.pct>=0&&m.pct<=100?m.pct:null;
 return '<div class="metric" data-metric-help><dt>'+metricLabel(source,m.label)+'</dt><dd>'+esc(dateValue(m,now))+(pct===null?"":'<div class="metric-bar" aria-hidden="true"><i style="width:'+pct+'%"></i></div>')+'</dd></div>';
}
function safeSummary(r,now,status){
 if(r.id==="inkbird"){const t=instant(r.observedAt);if(Number.isFinite(t)){const age=Math.max(0,Math.floor((now-t)/60000));return (status==="stale"?"Stale reading · ":"Last measured · ")+local.format(t)+" Sydney";}}
 return valueText(r.summary);
}
function comparisonTable(headers,rows){
 return '<details class="chart-table"><summary>Exact values table</summary><div class="table-scroll" tabindex="0" role="region" aria-label="Comparison data table"><table><thead><tr>'+headers.map(h=>'<th scope="col">'+esc(h)+'</th>').join("")+'</tr></thead><tbody>'+rows.map(row=>'<tr><th scope="row">'+esc(row[0])+'</th>'+row.slice(1).map(v=>'<td>'+esc(v)+'</td>').join("")+'</tr>').join("")+'</tbody></table></div></details>';
}
function partitionChart(r,metrics){
 let total,parts,label;
 if(r.id==="feed-tasks"){total=get(metrics,"Tasks in register")?.value;parts=["P0","P1","P2"].map(l=>({label:l,value:get(metrics,l)?.value}));if(Number.isSafeInteger(total)&&parts.every(p=>Number.isSafeInteger(p.value)&&p.value>=0)){const remainder=total-parts.reduce((a,p)=>a+p.value,0);if(remainder>0)parts.push({label:"Other / not shown",value:remainder});}label="Registered task priorities";}
 else{const m=metrics.find(m=>m.parts);if(!m)return "";total=m.value;parts=m.parts;label=r.id==="feed-registry"?"Registry statuses":m.label;}
 if(!validatePartition(total,parts))return "";
 return '<figure class="compare-chart"><figcaption>'+esc(label)+' · total '+num.format(total)+'</figcaption>'+[...parts].sort((a,b)=>b.value-a.value).map(p=>'<div class="compare-row"><span>'+esc(p.label)+'</span><strong>'+num.format(p.value)+'</strong><div class="metric-bar" aria-hidden="true"><i style="width:'+(p.value/total*100).toFixed(2)+'%"></i></div></div>').join("")+'<div class="chart-axis"><span>0</span><span>'+num.format(total)+'</span></div>'+comparisonTable(["Category","Count"],parts.map(p=>[p.label,p.value]))+'</figure>';
}
function partFigure(label,parts,total,note=""){
 if(!validatePartition(total,parts))return "";
 return '<figure class="compare-chart"><figcaption>'+esc(label)+' · '+total+' recorded</figcaption>'+parts.map(p=>'<div class="compare-row"><span>'+esc(p.label)+'</span><strong>'+num.format(p.value)+'</strong><div class="metric-bar" aria-hidden="true"><i style="width:'+p.value/total*100+'%"></i></div></div>').join("")+'<p class="sub">'+esc(note)+'</p>'+comparisonTable(["Category","Count"],parts.map(p=>[p.label,p.value]))+'</figure>';
}
function fleetDetails(card){
 const rows=Array.isArray(card.fleetHistory)?card.fleetHistory:[];
 if(!rows.length)return "";
 const current=new Set((card.fleetEvidence??[]).map(r=>r.id));
 return '<details class="chart-table"><summary>Individual fleet and hosting observations ('+rows.length+')</summary><p class="sub">Recorded source state, not continuous availability. Paused is not failed. Missing from this response does not mean disconnected.</p><label>Search fleet observations <input type="search" data-issue-filter></label><div class="table-scroll" tabindex="0" role="region" aria-label="Fleet observations"><table><thead><tr><th scope="col">Entity</th><th scope="col">Last recorded state</th><th scope="col">Checked Sydney</th><th scope="col">Previous observations</th></tr></thead><tbody>'+rows.map(r=>{const p=r.points.at(-1);return '<tr data-issue-row><th scope="row">'+esc(r.name)+'</th><td>'+esc(p.state)+(current.has(r.id)?"":" · not in current response")+'</td><td>'+esc(formatAt(p.at,"sampled"))+'</td><td><details><summary>'+r.points.length+' recorded checks</summary><ul>'+r.points.slice().reverse().map(q=>'<li>'+esc(formatAt(q.at,"sampled"))+' · '+esc(q.state)+'</li>').join("")+'</ul></details></td></tr>';}).join("")+'</tbody></table></div></details>';
}
function timelineChart(card){
 const rows=(card.historyCaptures??[]).filter(c=>Number.isSafeInteger(c.at)&&Object.hasOwn(states,c.status)).slice(-48);
 if(!rows.length)return "";
 return '<figure class="compare-chart"><figcaption>Observed status timeline · latest '+rows.length+' captures</figcaption><div class="capture-timeline" aria-hidden="true">'+rows.map(c=>'<span class="capture-state" data-capture-state="'+esc(c.status)+'" title="'+esc(formatAt(c.at,"sampled")+" · "+states[c.status])+'"></span>').join("")+'</div><p class="sub">Discrete captured status; gaps are not assumed healthy or failed.</p><details class="chart-table"><summary>Captured status table</summary><div class="table-scroll"><table><thead><tr><th scope="col">Capture time</th><th scope="col">Status</th></tr></thead><tbody>'+rows.map(c=>'<tr><th scope="row">'+esc(formatAt(c.at,"sampled"))+'</th><td>'+esc(states[c.status])+'</td></tr>').join("")+'</tbody></table></div></details></figure>';
}
export function renderEstateAnalytics(card){
 const checks=card.checks??{},parts=[["Reachable","reachable"],["Protected","protected"],["Failed","failed"],["Unknown","unknown"]].map(([label,k])=>({label,value:checks[k]}));
 const latency=estateLatency(card.dash??card.rows);
 return '<div class="card estate-analytics" data-scope="private">'+partFigure("Deduplicated website checks",parts,checks.total,"Protected is not an outage; unknown is not a failure.")+(latency?'<p>Median measured HTTP response: <strong>'+num.format(latency.median)+' ms</strong> · '+latency.count+' distinct responding endpoints</p>':"")+snapshotAnalytics(card).map(lineChart).join("")+timelineChart(card)+'</div>';
}
function comparisonCharts(r,metrics){
 const groups=[];
 if(r.id==="connector-calendar"){
  const schedule=calendarSchedule(r);if(schedule){const rows=schedule.dailyScheduled;groups.push('<figure class="compare-chart"><figcaption>Scheduled calendar hours · seven local dates</figcaption><p class="sub">'+(schedule.stale?"Stale schedule · ":"Schedule captured · ")+esc(local.format(Date.parse(schedule.dailyObservedAt)))+' Sydney. Timed events including sleep; overlapping intervals counted once. Not actual activity.</p>'+rows.map(p=>'<div class="compare-row"><span>'+esc(p.date)+'</span><strong>'+num.format(p.hours)+' h</strong><div class="metric-bar" aria-hidden="true"><i style="width:'+(p.hours/25*100)+'%"></i></div></div>').join("")+comparisonTable(["Sydney date","Scheduled hours"],rows.map(p=>[p.date,p.hours]))+'</figure>');}
 }
 if(r.id==="feed-finance"){
  const series=metrics.filter(m=>m.series?.kind==="monthly"&&m.series?.unit==="AUD");
  const actual=series.find(m=>m.label==="Monthly actual outflows")?.series,planned=series.find(m=>m.label==="Monthly budget benchmark")?.series;
  if(validateSeries(actual,1)&&validateSeries(planned,1)){
   const pairs=actual.points.flatMap(p=>{const b=planned.points.find(x=>x.at===p.at);return finite(p.n)&&finite(b?.n)&&p.n>=0&&b.n>=0?[{at:p.at,a:p.n,b:b.n}]:[];});
   const max=Math.max(1,...pairs.flatMap(p=>[p.a,p.b])),dv=Math.max(1,...pairs.map(p=>Math.abs(p.a-p.b)));
   if(pairs.length)groups.push('<figure class="compare-chart"><figcaption>Actual vs budget · AUD · historical snapshot, not live bank data</figcaption>'+pairs.map(p=>'<div class="finance-row"><strong>'+esc(new Date(p.at).toISOString().slice(0,7))+'</strong><div><span>Actual '+esc(num.format(p.a))+'</span><div class="metric-bar"><i style="width:'+p.a/max*100+'%"></i></div><span>Budget '+esc(num.format(p.b))+'</span><div class="metric-bar"><i class="budget-bar" style="width:'+p.b/max*100+'%"></i></div></div><div>Variance '+esc(num.format(p.a-p.b))+'<div class="variance-track"><i style="left:'+((p.a-p.b)<0?50-Math.abs(p.a-p.b)/dv*50:50)+'%;width:'+Math.abs(p.a-p.b)/dv*50+'%"></i></div></div></div>').join('')+'<p class="sub">Variance baseline 0 at centre; negative is below budget.</p>'+comparisonTable(["Month","Actual AUD","Budget AUD","Variance AUD"],pairs.map(p=>[new Date(p.at).toISOString().slice(0,7),p.a,p.b,p.a-p.b]))+'</figure>');
  }
 }
 const parts=metrics.filter(m=>m.parts&&validatePartition(m.value,m.parts)).slice(0,4);
 for(const m of parts.slice(r.id==="feed-registry"?1:0))groups.push('<figure class="compare-chart"><figcaption>'+esc(m.label)+' · total '+num.format(m.value)+'</figcaption>'+[...m.parts].sort((a,b)=>b.value-a.value).map(p=>'<div class="compare-row"><span>'+esc(p.label)+'</span><strong>'+num.format(p.value)+'</strong><div class="metric-bar"><i style="width:'+p.value/m.value*100+'%"></i></div></div>').join('')+comparisonTable(["Category","Count"],m.parts.map(p=>[p.label,p.value]))+'</figure>');
 if(r.id==="github"){
  const individual=(Array.isArray(r.securityIssues)?r.securityIssues:[]).filter(x=>/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(x.repo)&&Number.isSafeInteger(x.number)&&x.number>0&&["critical","high","medium","low"].includes(x.severity)&&Number.isFinite(Date.parse(x.createdAt))).slice(0,1000);
  if(individual.length)groups.push('<details class="chart-table"><summary>Individual open Dependabot alerts ('+individual.length+' returned, capped at 1,000)</summary><label>Filter individual alerts <input type="search" data-issue-filter></label><div class="table-scroll" tabindex="0" role="region" aria-label="Individual security alerts"><table><thead><tr><th scope="col">Repository / alert</th><th scope="col">Severity</th><th scope="col">Package</th><th scope="col">Created</th></tr></thead><tbody>'+individual.map(x=>'<tr data-issue-row><th scope="row"><a href="https://github.com/'+esc(x.repo)+'/security/dependabot/'+x.number+'" target="_blank" rel="noopener noreferrer">'+esc(x.repo)+' #'+x.number+'</a></th><td>'+esc(x.severity)+'</td><td>'+esc(x.packageName)+'</td><td>'+esc(x.createdAt.slice(0,10))+'</td></tr>').join("")+'</tbody></table></div><p class="sub">Returned open alerts only; incomplete provider scope is not an all-clear.</p></details>');
  const items=metrics.filter(m=>/^(Critical|High|Medium|Low) Dependabot alerts$/.test(m.label)&&finite(m.value));
  const issues=metrics.filter(m=>m.label.startsWith("Security · "));if(issues.length)groups.push('<details class="chart-table"><summary>Repositories with reported open security alerts ('+issues.length+')</summary><label>Filter security repositories <input type="search" data-issue-filter></label><div class="table-scroll"><table><thead><tr><th scope="col">Repository</th><th scope="col">Returned severity counts</th></tr></thead><tbody>'+issues.map(m=>'<tr data-issue-row><th scope="row">'+esc(m.label.slice(11))+'</th><td>'+esc(m.value)+'</td></tr>').join("")+'</tbody></table></div></details>');
  const max=Math.max(1,...items.map(m=>m.value));if(items.length)groups.push('<figure class="compare-chart"><figcaption>Open Dependabot alerts · reported scope only</figcaption>'+items.map(m=>'<div class="compare-row"><span>'+esc(m.label)+'</span><strong>'+num.format(m.value)+'</strong><div class="metric-bar"><i style="width:'+m.value/max*100+'%"></i></div></div>').join('')+comparisonTable(["Severity","Reported alerts"],items.map(m=>[m.label,m.value]))+'</figure>');
 }
 return groups.join('');
}
export function timeDetails(r){return [["Observed",r.observedAt],["Collected",r.collectedAt],["Source published",r.sourcePublishedAt],["Snapshot published",r.publishedAt]].map(([label,v])=>{const t=instant(v);return '<div class="metric"><dt>'+label+'</dt><dd>'+ (Number.isFinite(t)?'<time datetime="'+esc(v)+'">'+esc(local.format(t))+' Sydney</time><br><span class="sub">'+esc(v)+'</span>':'Not reported')+'</dd></div>';}).join("");}
export function ageLabel(r,now=Date.now()){const t=instant(r.observedAt??r.sourcePublishedAt??r.collectedAt??r.publishedAt);if(!Number.isFinite(t))return "Time not reported";const mins=Math.max(0,Math.floor((now-t)/60000));return (r.observedAt?"Observed":r.sourcePublishedAt?"Source published":r.collectedAt?"Collected":"Snapshot published")+" "+(mins<60?mins+" min":mins<1440?Math.floor(mins/60)+" h":Math.floor(mins/1440)+" d")+" ago";}
const priorityLabels={
 inkbird:["Temperature","Humidity"],"feed-tasks":["Tasks in register"],"feed-registry":["Canonical register size"],action1:["Endpoints","Online"],weather:["Temperature","Humidity"],
};
export function renderCard(r,now=Date.now(),scope="public"){
 const metrics=Array.isArray(r.metrics)?r.metrics.filter(m=>m&&typeof m.label==="string"):[],status=statusOf(r,now);
 const series=metrics.map(m=>({m,s:parseSeries(m)})).filter(x=>x.s);
 const extended=nativeSeries(r).filter(s=>validateSeries(s));
 if(r.id.startsWith('fitbit-')&&extended.length){series.splice(0,series.length,...extended.map(s=>({m:null,s})));}else for(const x of series){const full=extended.find(s=>s.label===x.s.label&&s.unit===x.s.unit&&s.kind===x.s.kind);if(full)x.s=full;}
 for(const s of extended)if(!series.some(x=>x.s.label===s.label))series.push({m:null,s});
 for(const s of snapshotAnalytics(r))if(!series.some(x=>x.s.label===s.label))series.push({m:null,s});
 if(r.id==="inkbird")for(const x of [...series]){const s=dailyClimate(x.s);if(s&&!series.some(y=>y.s.label===s.label))series.push({m:null,s});}
 const used=new Set(series.map(x=>x.m));
 const primary=(r.id.startsWith("fitbit-")?[metrics[0]?.label]:priorityLabels[r.id]??[]).map(l=>get(metrics,l)).filter(m=>m&&(exactScalar(m.value)||finite(m.numeric)));
 if(!primary.length)primary.push(...metrics.filter(m=>!used.has(m)&&!isMeta(m.label)&&!/^Raw /i.test(m.label)&&exactScalar(m.value)).slice(0,2));
 primary.forEach(m=>used.add(m));
 const compare=partitionChart(r,metrics)+comparisonCharts(r,metrics)+series.map(x=>sleepDistribution(x.s)).filter(Boolean).map(d=>partFigure(d.label+" · duration distribution",d.parts,d.total,"Recorded source days only; no diagnosis.")).join("")+(/fleet|hosting/i.test(r.group)?timelineChart(r)+fleetDetails(r):"");
 const preview=metrics.filter(m=>!used.has(m)&&!isMeta(m.label)&&!/^Raw /i.test(m.label)&&String(m.value??"").length<=48&&m.label.length<=60&&!(compare&&/^(P[012]|Live \/ protected|Private \/ none \/ stale)$/.test(m.label))).slice(0,r.id==="inkbird"?2:3);
 const headline=primary.map(m=>'<div class="kpi" data-metric-help><span>'+metricLabel(r.id,m.label)+'</span><strong>'+esc(valueText(m.value))+'</strong></div>').join("");
 const url=sourceLink(r),details='<div class="metric"><dt>Source</dt><dd>'+esc(sourceName(r))+(url?' · <a href="'+esc(url)+'" target="_blank" rel="noopener noreferrer">Open source</a>':"")+'</dd></div><div class="metric"><dt>Scope</dt><dd>'+esc(scope)+'</dd></div>'+timeDetails(r)+metrics.map(m=>metricRow(m,now,r.id)).join("");
 return '<article class="card monitor-card" id="card-'+esc(encodeURIComponent(r.id))+'" data-card-id="'+esc(r.id)+'" data-status="'+status+'" data-scope="'+esc(scope)+'"><header class="card-heading"><h3>'+esc(r.name)+'</h3><span class="st"><span class="dot '+status+'" aria-hidden="true"></span>'+stateIcon[status]+' '+statusText[status]+'</span></header><p class="scope-label">'+esc(scope)+'</p><div class="card-live"><p class="card-summary">'+esc(primary.length&&status==='ok'&&primary.some(m=>String(r.summary??'').includes(String(m.value)))?'See readings below':safeSummary(r,now,status))+'</p><p class="card-age sub" data-age>'+esc(ageLabel(r,now))+'</p>'+(headline?'<div class="kpi-grid">'+headline+'</div>':"")+series.map(x=>lineChart(x.s)).join("")+compare+annotationsHTML(sourceAnnotations(r),"Source changes and interruptions")+(preview.length?'<dl class="metric-list">'+preview.map(m=>metricRow(m,now,r.id)).join("")+'</dl>':"")+'</div><section class="card-history" hidden aria-label="Historical readings"></section>'+('<div class="card-actions"><button type="button" data-history-open>History</button><button type="button" data-detail>Details</button><button type="button" data-pin aria-pressed="false" aria-label="Pin '+esc(r.name)+'">☆ Pin</button><button type="button" data-hide aria-pressed="false" aria-label="Hide '+esc(r.name)+'">Hide</button>'+(url?'<a class="card-link" href="'+esc(url)+'" target="_blank" rel="noopener noreferrer">Open source ↗</a>':'')+'</div>')+('<details class="card-details"><summary>All readings &amp; source details ('+metrics.length+')</summary><dl class="metric-list">' +details+'</dl></details>')+'</article>';
}
export function renderGroups(results,groups,now=Date.now(),scope="public"){
 return groups.map(g=>{const rows=results.filter(r=>r.group===g);if(!rows.length)return "";const rank={down:0,unavailable:1,stale:2,delayed:3,warn:4,unknown:5,unconfigured:6,protected:7,ok:8,disabled:9};rows.sort((a,b)=>rank[statusOf(a,now)]-rank[statusOf(b,now)]);return '<section class="monitor-group" id="group-'+esc(encodeURIComponent(g))+'"><h2>'+esc(g)+' <span class="group-count">'+rows.length+' cards</span></h2><div class="grid">'+rows.map(r=>renderCard(r,now,scope)).join("")+'</div></section>';}).join("");
}

const fullDate=new Intl.DateTimeFormat("en-AU",{timeZone:"Australia/Sydney",dateStyle:"medium",timeStyle:"short"});
const calendarDate=new Intl.DateTimeFormat("en-AU",{timeZone:"UTC",dateStyle:"medium"});
export function renderHistorical(card,selected){
 const h=historicalView(card,selected);if(!h)return "";
 const date=(p,s)=>s.kind==="daily"||s.kind==="monthly"?calendarDate.format(p.at):fullDate.format(p.at)+" Sydney";
 const nav='<div class="history-card-nav"><button type="button" data-history-step="-1" aria-label="Previous period">‹</button><strong>'+esc(h.window.label)+'</strong><button type="button" data-history-step="1" aria-label="Next period">›</button><button type="button" data-history-latest>Latest</button></div>';
 const charts=h.series.map(s=>{const actual=s.points.filter(p=>p.n!==null),last=actual.at(-1);return '<div class="history-reading"><span>'+esc(s.label)+'</span><strong>'+esc(num.format(last.n)+" "+s.unit)+'</strong><p class="sub">Last recorded in period · '+esc(date(last,s))+' · '+actual.length+' recorded '+(actual.length===1?'point':'points')+'</p>'+(actual.length>=2?lineChart(s):'<p class="sub">One recorded reading; no trend line.</p>')+'</div>';}).join("");
 const latest=h.captures.at(-1);
 const records=latest?'<details class="history-captures" '+(!charts?'open':'')+'><summary>Captured dashboard readings ('+h.captures.length+')</summary><label>Snapshot captured <select data-capture-select>'+h.captures.map((r,i)=>'<option value="'+i+'"'+(i===h.captures.length-1?' selected':'')+'>'+esc(fullDate.format(r.at))+'</option>').join("")+'</select></label><div data-capture-body>'+renderCapture(latest,card.id)+'</div></details>':"";
 const info=noteForCard(card);const sourceNote=info?'<p class="sub">'+esc(info.note)+' <a href="'+esc(info.url)+'" target="_blank" rel="noopener noreferrer">Historical source ↗</a></p>':"";
 const empty=!charts&&!latest?'<p class="history-empty">No recorded data for this period.'+(selected.period==="hour"&&h.measurement?' This source reports daily values, not hourly readings.':'')+'</p>':"";
 return nav+charts+records+empty+sourceNote;
}
export function renderCapture(r,source=""){
 if(!r)return '<p class="sub">No capture selected.</p>';
 return '<p class="sub">Captured '+esc(fullDate.format(r.at))+' Sydney · '+esc(new Date(r.at).toISOString())+(r.observedAt?' · Source timestamp '+esc(r.observedAt):' · Observation time not reported')+'</p><p class="sub">Status at capture: '+esc(states[r.status]??"Unknown")+'</p><dl class="metric-list">'+r.metrics.map(m=>metricRow(m,r.at,source)).join("")+'</dl>';
}
