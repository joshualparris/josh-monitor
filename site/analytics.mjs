// Pure model + local interactions. No network calls, storage, or synthetic readings.
import {validateSeries,finite,instant} from "./monitor-contract.mjs";
import {comparePeriods,comparisonText,gapAnnotations,annotationsHTML,targetControls,targetValue} from "./quality.mjs";
const DAY=86400000;
export const ranges=[["all","All recorded",null],["24h","24h",DAY],["7d","7d",7*DAY],["30d","30d",30*DAY],["90d","90d",90*DAY]];
export const gapMs={hourly:3600000,daily:DAY,monthly:32*DAY,sampled:90*60000};
export const escapeHtml=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const fmt=new Intl.NumberFormat("en-AU",{maximumFractionDigits:2});
const local=new Intl.DateTimeFormat("en-AU",{timeZone:"Australia/Sydney",dateStyle:"medium",timeStyle:"short"});
const day=new Intl.DateTimeFormat("en-AU",{timeZone:"UTC",dateStyle:"medium"});
export const formatAt=(at,kind)=>kind==="daily"||kind==="monthly"?day.format(at):local.format(at)+" Sydney";
export function coverage(s){
 const valid=validateSeries(s,1);if(!valid)return null;
 const actual=valid.points.filter(p=>p.n!==null),first=actual[0].at,last=actual.at(-1).at;
 return {first,last,count:actual.length,missing:valid.points.length-actual.length,span:last-first,extent:Math.max(0,last-first)+(s.kind==="monthly"?0:gapMs[s.kind]||0)};
}
export function rangeAvailable(s,ms){const c=coverage(s);return c!==null&&c.count>=2&&(ms===null||c.extent>=ms);}
export function sliceRange(s,range,start,end){
 const c=coverage(s);if(!c)return null;
 let from=c.first,to=c.last;
 if(range==="custom"){if(!Number.isFinite(start)||!Number.isFinite(end)||start>end)return null;from=start;to=end;}
 else{const r=ranges.find(x=>x[0]===range);if(!r||!rangeAvailable(s,r[2]))return null;if(r[2]!==null)from=to-r[2]+1;}
 const points=s.points.filter(p=>p.at>=from&&p.at<=to);
 return validateSeries({...s,points},1);
}
export function gapCount(s){
 if(!validateSeries(s,1))return 0;
 return s.points.reduce((n,p,i)=>n+(p.n===null?1:0)+(i&&p.at-s.points[i-1].at>gapMs[s.kind]?1:0),0);
}
export function nearestPoint(s,at){
 if(!validateSeries(s,1)||!Number.isFinite(at))return null;
 return s.points.reduce((a,p)=>Math.abs(p.at-at)<Math.abs(a.at-at)?p:a);
}
export function rangeControls(s){
 const c=coverage(s);if(!c)return "";
 const opts=ranges.map(([id,label,ms])=>'<option value="'+id+'"'+(!rangeAvailable(s,ms)?' disabled':'')+'>'+label+'</option>').join("");
 const iso=t=>new Date(t).toISOString().slice(0,10);
 return '<div class="analytical-controls"><label>Chart period <select data-chart-range>'+opts+'<option value="custom">Custom dates</option></select></label><label data-chart-custom hidden>From (UTC date) <input type="date" data-chart-start min="'+iso(c.first)+'" max="'+iso(c.last)+'" value="'+iso(c.first)+'"></label><label data-chart-custom hidden>To (UTC date) <input type="date" data-chart-end min="'+iso(c.first)+'" max="'+iso(c.last)+'" value="'+iso(c.last)+'"></label><button type="button" data-chart-reset>Reset</button><button type="button" data-chart-expand aria-expanded="false">Expand</button></div>';
}
export function chartInspection(s){
 const c=coverage(s);if(!c)return "";
 const sampleCounts=s.points.filter(p=>p.n!==null&&Number.isSafeInteger(p.samples)&&p.samples>0);
 const counts=sampleCounts.length===c.count?' · '+sampleCounts.reduce((n,p)=>n+p.samples,0)+' actual samples':'';
 return '<div class="chart-inspection"><label>Inspect point <input data-chart-point type="range" min="0" max="'+(s.points.length-1)+'" step="1" value="'+(s.points.length-1)+'" aria-label="Inspect '+escapeHtml(s.label)+' point"></label><output data-chart-value aria-live="polite"></output><p class="sub">'+c.count+' recorded points · '+gapCount(s)+' gap markers'+counts+' · '+escapeHtml(formatAt(c.first,s.kind))+' – '+escapeHtml(formatAt(c.last,s.kind))+'</p></div>';
}
export const DEFER_POINTS=200;
export function wrapSeries(s,drawing){
 if(!validateSeries(s))return "";
 return '<section class="analytical-chart" data-chart-model="'+escapeHtml(JSON.stringify(s))+'"><div class="chart-plot"><div data-chart-drawing'+(s.points.length>DEFER_POINTS?' data-chart-deferred><p class="sub">Recorded chart: '+escapeHtml(s.label)+' · '+s.points.length+' bins</p><button type="button" data-load-chart>Show chart and data table</button>': '>'+drawing(s))+'</div><output data-chart-peek hidden aria-hidden="true"></output></div><details class="chart-tools"><summary>Explore readings</summary>'+rangeControls(s)+'<div data-inspection>'+chartInspection(s)+'</div><p class="sub" data-period-comparison aria-live="polite"></p>'+targetControls(s)+'<div data-gap-annotations>'+annotationsHTML(gapAnnotations(s,gapMs[s.kind]),"Recorded gaps")+'</div></details></section>';
}
export function relatedSeriesGroups(series){
 const groups=new Map();
 for(const s of series){const c=coverage(s);if(!c)continue;const key=s.kind+"|"+c.last;const g=groups.get(key)??[];g.push(s);groups.set(key,g);}
 return [...groups.values()];
}
export function renderRelatedSeries(series,render){
 return relatedSeriesGroups(series).map(group=>{
  const available=ranges.filter(([id,label,span])=>group.every(s=>rangeAvailable(s,span)));
  const control=group.length>1&&available.length>1?'<label class="shared-range">Related chart period <select data-shared-range><option value="" disabled>Individual periods</option>'+available.map(([id,label])=>'<option value="'+id+'"'+(id==="all"?" selected":"")+'>'+label+'</option>').join("")+'</select></label>':"";
  return '<div class="related-series" data-series-group>'+control+group.map(render).join("")+'</div>';
 }).join("");
}
function currentModel(el){
 try{const s=JSON.parse(el.dataset.chartModel),range=el.querySelector("[data-chart-range]").value;
 return sliceRange(s,range,Date.parse(el.querySelector("[data-chart-start]").value+"T00:00:00Z"),Date.parse(el.querySelector("[data-chart-end]").value+"T23:59:59.999Z"));}catch{return null;}
}
export function mountAnalytics(root,drawing){
 const deferred=new Set();let observer;
 const materialize=el=>{const area=el.querySelector("[data-chart-deferred]");if(!area||!el.isConnected)return;const s=currentModel(el),hadFocus=area.contains(document.activeElement);observer?.unobserve(el);deferred.delete(el);area.removeAttribute("data-chart-deferred");area.innerHTML=s&&validateSeries(s)?drawing(s):"<p>No trend for selected period.</p>";if(s)show(el,s,Number(el.querySelector("[data-chart-point]")?.value??s.points.length-1));if(hadFocus)el.querySelector(".chart-table summary")?.focus({preventScroll:true});};
 if(typeof IntersectionObserver!=="undefined")observer=new IntersectionObserver(entries=>{for(const e of entries)if(e.isIntersecting)materialize(e.target);},{rootMargin:"200px"});
 const show=(el,s,i,share=false)=>{
  if(!s||!s.points[i])return;
  const p=s.points[i],out=el.querySelector("[data-chart-value]"),input=el.querySelector("[data-chart-point]");
  if(!out||!input)return;
  input.value=String(i);
  const value=p.n===null?"Missing":fmt.format(p.n)+" "+s.unit;
  const band=finite(p.lo)&&finite(p.hi)?" · range "+fmt.format(p.lo)+"–"+fmt.format(p.hi)+" "+s.unit:"";
  const samples=Number.isSafeInteger(p.samples)?" · "+p.samples+" samples":"";
  out.textContent=formatAt(p.at,s.kind)+" · "+value+band+samples;
  input.setAttribute("aria-valuetext",out.textContent);
  const svg=el.querySelector(".chart-svg");
  if(svg&&s.points.length>1){let cursor=svg.querySelector("[data-chart-cursor]");if(!cursor){cursor=document.createElementNS("http://www.w3.org/2000/svg","line");cursor.setAttribute("data-chart-cursor","");cursor.setAttribute("stroke","currentColor");cursor.setAttribute("stroke-dasharray","3 3");cursor.setAttribute("opacity",".7");cursor.setAttribute("y1","8");cursor.setAttribute("y2","88");svg.append(cursor);}const x=53+(p.at-s.points[0].at)/(s.points.at(-1).at-s.points[0].at)*242;cursor.setAttribute("x1",String(x));cursor.setAttribute("x2",String(x));}
  // Exact same timestamp and granularity only, inside the same unlocked scope and visible view.
  if(share)for(const other of root.querySelectorAll("[data-chart-model]")){if(other===el||other.closest("[hidden]")||!other.getClientRects().length||other.closest("[data-scope]")?.dataset.scope!==el.closest("[data-scope]")?.dataset.scope)continue;const os=currentModel(other);if(os?.kind===s.kind){const k=os.points.findIndex(q=>q.at===p.at&&q.n!==null);if(k>=0)show(other,os,k,false);}}
 };
 const refresh=el=>{const s=currentModel(el);const target=el.querySelector("[data-target-result]");if(target)target.textContent="Apply target again for this period.";const full=JSON.parse(el.dataset.chartModel),range=el.querySelector("[data-chart-range]").value,span=ranges.find(x=>x[0]===range)?.[2];const cmp=el.querySelector("[data-period-comparison]");if(cmp)cmp.textContent=span&&s?comparisonText(comparePeriods(full,span,s.points.at(-1).at)):"";const gaps=el.querySelector("[data-gap-annotations]");if(gaps)gaps.innerHTML=s?annotationsHTML(gapAnnotations(s,gapMs[s.kind]),"Recorded gaps"):"";for(const x of el.querySelectorAll("[data-chart-custom]"))x.hidden=el.querySelector("[data-chart-range]").value!=="custom";const area=el.querySelector("[data-chart-drawing]");area.removeAttribute("data-chart-deferred");observer?.unobserve(el);deferred.delete(el);area.innerHTML=s&&validateSeries(s)?drawing(s):s?'<p class="sub">One recorded point; no trend line.</p>':'<p class="sub">No recorded data for this period.</p>';const inspection=el.querySelector("[data-inspection]");inspection.innerHTML=s?chartInspection(s):"";if(s)show(el,s,s.points.length-1); };
 const syncShared=el=>{const group=el.closest("[data-series-group]"),shared=group?.querySelector("[data-shared-range]");if(!shared)return;const values=[...group.querySelectorAll("[data-chart-range]")].map(x=>x.value);shared.value=values.every(v=>v===values[0])&&[...shared.options].some(o=>o.value===values[0])?values[0]:"";};
 root.addEventListener("change",e=>{if(e.target.matches("[data-shared-range]")){const group=e.target.closest("[data-series-group]");for(const el of group.querySelectorAll("[data-chart-model]")){el.querySelector("[data-chart-range]").value=e.target.value;refresh(el);}return;}const el=e.target.closest("[data-chart-model]");if(el&&e.target.matches("[data-chart-range],[data-chart-start],[data-chart-end]")){refresh(el);syncShared(el);}});
 root.addEventListener("input",e=>{if(e.target.matches("[data-issue-filter]")){const q=e.target.value.toLowerCase();for(const row of e.target.closest("details").querySelectorAll("[data-issue-row]"))row.hidden=!row.textContent.toLowerCase().includes(q);return;}const el=e.target.closest("[data-chart-model]");if(el&&e.target.matches("[data-chart-point]"))show(el,currentModel(el),Number(e.target.value),true);});
 root.addEventListener("click",e=>{const el=e.target.closest("[data-chart-model]");if(!el)return;const b=e.target.closest("button");if(b?.hasAttribute("data-load-chart")){materialize(el);const summary=el.querySelector(".chart-table summary");summary?.focus();return;}if(b?.hasAttribute("data-target-clear")){el.querySelector("[data-target-number]").value="";el.querySelector("[data-target-meaning]").value="";el.querySelector("[data-target-result]").textContent="Target cleared.";}if(b?.hasAttribute("data-target-set")){const inp=el.querySelector("[data-target-number]"),s=currentModel(el),t=targetValue(s,inp.value.trim()===""?NaN:Number(inp.value),el.querySelector("[data-target-meaning]").value);el.querySelector("[data-target-result]").textContent=t?("Personal reference: "+fmt.format(t.n)+" "+s.unit+" · "+t.meaning+" · last selected reading minus target: "+fmt.format(t.delta)+" "+s.unit):"Enter a valid number and meaning/source.";}if(b?.hasAttribute("data-chart-reset")){el.querySelector("[data-chart-range]").value="all";refresh(el);syncShared(el);}if(b?.hasAttribute("data-chart-expand")){materialize(el);const expanded=el.classList.toggle("chart-expanded");b.setAttribute("aria-expanded",String(expanded));b.textContent=expanded?"Collapse":"Expand";} });
 const pointer=e=>{const svg=e.target.closest(".chart-svg"),el=svg?.closest("[data-chart-model]");if(!el)return;const s=currentModel(el);if(!s||s.points.length<2)return;const rect=svg.getBoundingClientRect();if(!rect.width)return;const x=(e.clientX-rect.left)/rect.width*300,at=s.points[0].at+Math.max(0,Math.min(1,(x-53)/242))*(s.points.at(-1).at-s.points[0].at);const p=nearestPoint(s,at);if(p){show(el,s,s.points.indexOf(p),true);const peek=el.querySelector("[data-chart-peek]");if(peek){peek.textContent=el.querySelector("[data-chart-value]")?.textContent??"";peek.hidden=!!el.querySelector(".chart-tools")?.open;}}};
 root.addEventListener("pointerout",e=>{const svg=e.target.closest?.(".chart-svg");if(svg&&(!e.relatedTarget||!svg.contains(e.relatedTarget))){const peek=svg.closest("[data-chart-model]")?.querySelector("[data-chart-peek]");if(peek)peek.hidden=true;}});root.addEventListener("pointerdown",pointer);root.addEventListener("pointermove",e=>{if(e.pointerType==="mouse"||e.buttons)pointer(e);});
 // Populate newly rendered charts without retaining decrypted models outside the DOM.
 const init=()=>{for(const el of deferred)if(!el.isConnected){observer?.unobserve(el);deferred.delete(el);}for(const el of root.querySelectorAll("[data-chart-model]")){if(el.querySelector("[data-chart-deferred]")&&!deferred.has(el)){if(observer){deferred.add(el);observer.observe(el);}else materialize(el);}const out=el.querySelector("[data-chart-value]");if(out&&!out.textContent){const s=currentModel(el);if(s)show(el,s,s.points.length-1);}}};
 new MutationObserver(records=>{if(records.some(r=>[...r.addedNodes,...r.removedNodes].some(n=>n.nodeType===1&&(n.matches?.("[data-chart-model]")||n.querySelector?.("[data-chart-model]")))))init();}).observe(root,{childList:true,subtree:true});init();
 root.addEventListener("keydown",e=>{if(e.key==="Escape"){const el=e.target.closest(".chart-expanded");if(el)el.querySelector("[data-chart-expand]")?.click();}});
}
export function capturedSeries(card,label,unit){
 const points=new Map();
 for(const r of Array.isArray(card.historyCaptures)?card.historyCaptures:[]){
  const m=r.metrics?.find(m=>m.label===label);
  if(Number.isSafeInteger(r.at)&&finite(m?.value))points.set(r.at,{at:r.at,n:m.value});
 }
 const series={label:label+" · captured snapshots",unit,kind:"sampled",points:[...points.values()].sort((a,b)=>a.at-b.at)};
 return validateSeries(series);
}
export function snapshotAnalytics(card){
 const metrics=card.metrics??[],out=[];
 if(card.id.startsWith("local-")||card.id.startsWith("connector-")||["github","action1","vercel","openrouter","cloudflare","cartesia","elevenlabs","groq","deepseek","dashboards"].includes(card.id)){
  const labels=[...new Set([...metrics.map(m=>m.label),...(card.historyCaptures??[]).flatMap(c=>c.metrics?.map(m=>m.label)??[])])];
  const candidates=labels.flatMap(label=>{let unit=null;
   if(label==="HTTP median response (ms)")unit="ms (probe)";
   else if(/\(US\$\)$/.test(label))unit="US$";
   else if(/scheduled hours/i.test(label))unit="h (scheduled)";
   else if(/^(Critical|High|Medium|Low) Dependabot alerts$|^Website checks · |^HTTP response samples$/.test(label))unit="count";
   else if(!/percent|hours|age|score|rate|latency|^Security · /i.test(label)&&metrics.some(m=>m.label===label&&Number.isSafeInteger(m.value)&&m.value>=0))unit="count";
   return unit?[[label,unit]]:[];});
  candidates.sort((a,b)=>Number(/Dependabot alerts|HTTP median|scheduled hours|\(US\$\)/i.test(b[0]))-Number(/Dependabot alerts|HTTP median|scheduled hours|\(US\$\)/i.test(a[0])));
  for(const [label,unit] of candidates){const s=capturedSeries(card,label,unit);if(s)out.push(s);if(out.length>=8)break;}
 }
 return out;
}
export function dailyClimate(s){
 if(s?.kind!=="hourly"||!["°C","% RH"].includes(s.unit)||!validateSeries(s,1))return null;
 const days=new Map();
 for(const p of s.points){if(p.n===null||!finite(p.lo)||!finite(p.hi)||!Number.isSafeInteger(p.samples)||p.samples<1)continue;
  const at=Math.floor(p.at/DAY)*DAY,d=days.get(at)??{at,sum:0,samples:0,lo:Infinity,hi:-Infinity};
  d.sum+=p.n*p.samples;d.samples+=p.samples;d.lo=Math.min(d.lo,p.lo);d.hi=Math.max(d.hi,p.hi);days.set(at,d);}
 const points=[...days.values()].map(d=>({at:d.at,n:Math.min(d.hi,Math.max(d.lo,d.sum/d.samples)),lo:d.lo,hi:d.hi,samples:d.samples}));
 return validateSeries({label:s.label.split(" · ")[0]+" · daily recorded bins (UTC)",unit:s.unit,kind:"daily",points});
}
export function sleepDistribution(s){
 if(s?.unit!=="h"||s.kind!=="daily"||!validateSeries(s,7)||!/sleep/i.test(s.label))return null;
 const points=s.points.filter(p=>p.n!==null),parts=[{label:"Under 6 h",value:0},{label:"6 to under 7 h",value:0},{label:"7–9 h",value:0},{label:"Over 9 h",value:0}];
 for(const {n} of points)parts[n<6?0:n<7?1:n<=9?2:3].value++;
 return {label:s.label,total:points.length,parts};
}
export function estateLatency(rows){
 const urls=new Map();
 for(const r of Array.isArray(rows)?rows:[]){if(!["up","locked"].includes(r.live)||!finite(r.ms)||r.ms<=0||typeof r.url!=="string")continue;const key=r.url.replace(/\/$/,"");if(!urls.has(key))urls.set(key,r.ms);}
 const a=[...urls.values()].sort((x,y)=>x-y);return a.length?{median:(a[Math.floor((a.length-1)/2)]+a[Math.floor(a.length/2)])/2,count:a.length}:null;
}
