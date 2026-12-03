import {validateSeries,finite,states,instant} from "./monitor-contract.mjs";
const DAY=86400000,step={hourly:3600000,daily:DAY};
const num=new Intl.NumberFormat("en-AU",{maximumFractionDigits:2});
const date=new Intl.DateTimeFormat("en-AU",{timeZone:"Australia/Sydney",dateStyle:"medium",timeStyle:"short"});
export const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
// Only like-for-like, fully covered regular bins. No comparisons for cumulative snapshots, irregular samples or monthly periods.
export function comparePeriods(s,span,end){
 if(!validateSeries(s,1)||!step[s.kind]||!Number.isSafeInteger(span)||span<step[s.kind]||span%step[s.kind]||!Number.isSafeInteger(end))return null;
 const interval=step[s.kind],expected=span/interval;
 if(expected>1000||end%interval!==0)return null;
 const map=new Map(s.points.map(p=>[p.at,p]));
 const collect=last=>Array.from({length:expected},(_,i)=>map.get(last-(expected-1-i)*interval));
 const a=collect(end),b=collect(end-span);
 const count=ps=>ps.filter(p=>finite(p?.n)).length;
 const ca=count(a),cb=count(b),result={expected,currentCount:ca,priorCount:cb,currentEnd:end,priorEnd:end-span};
 if(ca!==expected||cb!==expected)return result;
 // Hourly averages may have different underlying sample counts. Use weighted means only when every bin supplies valid counts.
 const weighted=[...a,...b].every(p=>Number.isSafeInteger(p.samples)&&p.samples>0);
 if(!weighted&&[...a,...b].some(p=>p.samples!==undefined))return result;
 // Hourly climate bins without sample counts are not comparable as actual observation means.
 if(s.kind==="hourly"&&["°C","% RH"].includes(s.unit)&&!weighted)return result;
 const summary=ps=>{const n=ps.reduce((sum,p)=>sum+(weighted?p.samples:1),0);return {value:ps.reduce((sum,p)=>sum+p.n*(weighted?p.samples:1),0)/n,samples:weighted?n:null};};
 const current=summary(a),prior=summary(b);
 return {...result,current,prior,delta:current.value-prior.value,unit:s.unit};
}
export function comparisonText(c){
 if(!c)return "Equivalent interval comparison unavailable for this granularity or period.";
 const coverage="Coverage: "+c.currentCount+"/"+c.expected+" current and "+c.priorCount+"/"+c.expected+" prior bins.";
 if(!c.current||!c.prior)return coverage+" No delta: comparable complete measurements unavailable.";
 return coverage+" Mean "+num.format(c.current.value)+" vs "+num.format(c.prior.value)+" "+c.unit+"; delta "+(c.delta>0?"+":"")+num.format(c.delta)+" "+c.unit+"."+(c.current.samples!==null?" Actual samples: "+c.current.samples+" vs "+c.prior.samples+".":" Equal-weight recorded bins.");
}
export function gapAnnotations(s,interval){
 if(!validateSeries(s,1))return [];
 const out=[];
 for(let i=0;i<s.points.length;i++){const p=s.points[i],prev=s.points[i-1];if(p.n===null)out.push({at:p.at,text:"Explicit missing value"});if(prev&&p.at-prev.at>interval)out.push({at:p.at,text:"Gap since previous recorded bin; reason unknown"});}
 return out.slice(-100);
}
export function sourceAnnotations(card){
 const out=[];let prev=null;
 for(const c of (card.historyCaptures??[]).filter(c=>Number.isSafeInteger(c.at)&&Object.hasOwn(states,c.status)).sort((a,b)=>a.at-b.at)){
  if(prev&&c.status!==prev.status)out.push({at:c.at,text:"Observed status: "+states[prev.status]+" → "+states[c.status]+" (transition time unknown)"});
  if(prev&&Number.isFinite(instant(c.observedAt))&&Number.isFinite(instant(prev.observedAt))&&instant(c.observedAt)>instant(prev.observedAt))out.push({at:c.at,text:"New source observation: "+c.observedAt});
  prev=c;
 }
 return out.slice(-30).reverse();
}
export function annotationsHTML(rows,label){
 if(!rows.length)return "";
 return '<details class="quality-annotations"><summary>'+esc(label)+' ('+rows.length+')</summary><ul>'+rows.map(r=>'<li><time datetime="'+new Date(r.at).toISOString()+'">'+esc(date.format(r.at))+'</time> — '+esc(r.text)+'</li>').join("")+'</ul><p class="sub">Recorded evidence only; time alignment is descriptive, not causal.</p></details>';
}
export function targetControls(s){
 return '<details class="quality-target"><summary>Personal reference target</summary><p class="sub">Optional, session-only reference in '+esc(s.unit)+'. Not a clinical or provider threshold.</p><label>Target ('+esc(s.unit)+') <input type="number" step="any" data-target-number inputmode="decimal"></label><label>Meaning / source <input type="text" maxlength="100" data-target-meaning placeholder="e.g. my preferred office temperature"></label><button type="button" data-target-set>Apply target</button><button type="button" data-target-clear>Clear</button><p data-target-result role="status"></p></details>';
}
export function targetValue(s,n,meaning){
 if(!validateSeries(s,1)||!finite(n)||typeof meaning!=="string"||!meaning.trim()||meaning.length>100)return null;
 if(!validateSeries({...s,points:[{at:s.points[0].at,n}]},1))return null;
 const p=s.points.filter(p=>p.n!==null).at(-1);
 return {n,meaning:meaning.trim(),delta:p.n-n};
}
export const estateLabels={up:"Reachable",locked:"Protected",down:"Failed",missing:"Missing / inaccessible",none:"Unverified / no site",repo:"Repository only"};
export function estatePage(rows,{query="",status="",sort="name",direction="asc",page=1,pageSize=25,deployed=true}={}){
 const q=query.trim().toLowerCase(),allowed=["name","cat","live","ms"];if(!allowed.includes(sort))sort="name";
 const filtered=rows.filter(r=>(!deployed||safeLink(r.url))&&(!status||r.live===status)&&(!q||[r.name,r.cat,r.live,estateLabels[r.live],r.note,r.url,r.repoUrl].join(" ").toLowerCase().includes(q)));
 filtered.sort((a,b)=>{let x=a[sort],y=b[sort];if(sort==="ms"){if(!finite(x))return finite(y)?1:0;if(!finite(y))return -1;return (x-y)*(direction==="desc"?-1:1);}return String(x??"").localeCompare(String(y??""))*(direction==="desc"?-1:1);});
 pageSize=[10,25,50,100].includes(pageSize)?pageSize:25;const pages=Math.max(1,Math.ceil(filtered.length/pageSize));page=Math.min(pages,Math.max(1,Math.trunc(page)||1));
 return {rows:filtered.slice((page-1)*pageSize,page*pageSize),total:filtered.length,pages,page,pageSize};
}
export function safeLink(v){try{const u=new URL(v);return u.protocol==="https:"&&!u.username&&!u.password?u.href:null;}catch{return null;}}
export function estateTable(rows,checked,history=[],draw=null){
 const link=(url,name)=>safeLink(url)?'<a href="'+esc(safeLink(url))+'" target="_blank" rel="noopener noreferrer">'+esc(name)+'</a>':esc(name);
 const when=Number.isFinite(instant(checked))?date.format(instant(checked))+" Sydney":"Not reported";
 const historyMap=new Map(history.map(x=>[x.url,x]));const detail=r=>{const key=safeLink(r.url)?.replace(/\/$/,""),item=historyMap.get(key);if(!item?.points?.length)return "";return '<details><summary>Recorded checks ('+item.points.length+')</summary><p>Discrete observations only; not continuous uptime.</p><div class="table-scroll" tabindex="0" role="region" aria-label="Endpoint check history"><table><thead><tr><th scope="col">Checked Sydney</th><th scope="col">Status</th><th scope="col">Response</th></tr></thead><tbody>'+item.points.slice(-20).reverse().map(p=>'<tr><th scope="row">'+esc(date.format(p.at))+'</th><td>'+esc(estateLabels[p.state]??"Unknown")+'</td><td>'+esc(p.ms===null?"Not measured":p.ms+" ms")+'</td></tr>').join("")+'</tbody></table></div>'+(draw?draw(item):"")+'</details>';};
 return '<div class="table-scroll estate-table" tabindex="0" role="region" aria-label="Deployment evidence table, horizontally scrollable"><table><caption>Deployment evidence · snapshot checked '+esc(when)+'</caption><thead><tr><th scope="col">Project</th><th scope="col">Category</th><th scope="col">Status</th><th scope="col">Response</th><th scope="col">Evidence</th></tr></thead><tbody>'+rows.map(r=>'<tr><th scope="row">'+link(r.url,r.name)+(safeLink(r.repoUrl)?' · '+link(r.repoUrl,"Code"):"")+'</th><td>'+esc(r.cat)+'</td><td>'+esc(estateLabels[r.live]??"Unknown")+'</td><td>'+esc(finite(r.ms)&&["up","locked"].includes(r.live)?r.ms+" ms":"Not measured")+'</td><td>'+esc(r.note??"No explanation reported")+detail(r)+'</td></tr>').join("")+'</tbody></table></div>';
}
