import {metricExplanation} from "./metric-glossary.mjs";
const escape=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
let sequence=0;
export function metricLabel(source,label){
 const id="metric-help-"+(++sequence),meaning=metricExplanation(source,label);
 return escape(label)+' <button type="button" class="metric-help-button" aria-label="What does '+escape(label)+' mean?" aria-describedby="'+id+'" aria-expanded="false" data-metric-button>ⓘ</button><span class="metric-tooltip" role="tooltip" id="'+id+'" hidden>'+escape(meaning)+'</span>';
}
export function mountMetricHelp(root=document){
 let active=null,pinned=false,leaveTimer;
 const owner=target=>target?.closest?.("[data-metric-help]");
 const close=()=>{clearTimeout(leaveTimer);if(active){const tip=active.querySelector(".metric-tooltip");if(tip)tip.hidden=true;active.querySelector("[data-metric-button]")?.setAttribute("aria-expanded","false");}active=null;pinned=false;};
 const position=()=>{if(!active?.isConnected){close();return;}const tip=active.querySelector(".metric-tooltip"),button=active.querySelector("[data-metric-button]");if(!button.getClientRects().length){close();return;}const r=button.getBoundingClientRect();const w=tip.offsetWidth,h=tip.offsetHeight;tip.style.left=Math.max(8,Math.min(r.left,innerWidth-w-8))+"px";tip.style.top=Math.max(8,Math.min(r.bottom,innerHeight-h-8))+"px";};
 const open=row=>{clearTimeout(leaveTimer);if(!row)return;if(active!==row){close();active=row;}row.querySelector(".metric-tooltip").hidden=false;row.querySelector("[data-metric-button]").setAttribute("aria-expanded","true");position();};
 root.addEventListener("pointerover",e=>{const row=owner(e.target);if(e.pointerType!=="touch"&&row){clearTimeout(leaveTimer);if(!row.contains(e.relatedTarget))open(row);}});
 root.addEventListener("pointerout",e=>{const row=owner(e.target);if(row&&row===active&&!row.contains(e.relatedTarget)){if(!pinned&&!row.contains(document.activeElement))leaveTimer=setTimeout(()=>{if(active===row&&!pinned)close();},150);}});
 root.addEventListener("focusin",e=>{if(e.target.matches("[data-metric-button]"))open(owner(e.target));});
 root.addEventListener("focusout",e=>{if(active&&active.contains(e.target)&&!active.contains(e.relatedTarget))close();});
 root.addEventListener("click",e=>{const button=e.target.closest?.("[data-metric-button]");if(button){const row=owner(button);if(active===row&&pinned){close();return;}open(row);pinned=true;}else if(active&&!active.contains(e.target))close();});
 root.addEventListener("keydown",e=>{if(e.key==="Escape"&&active){e.stopPropagation();close();}});
 window.addEventListener("resize",()=>{if(active)position();},{passive:true});window.addEventListener("scroll",()=>{if(active)position();},{passive:true,capture:true});
 new MutationObserver(()=>{if(active&&!active.isConnected)close();}).observe(root,{childList:true,subtree:true});
}
