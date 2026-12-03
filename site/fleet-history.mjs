const states=new Set(["connected","disconnected","unknown","ready","error","blocked","paused","other"]);
export function fleetHistory(current,previous,now=Date.now()){
 const map=new Map(),limit=90*86400000;
 const add=(id,name,p)=>{if(typeof id!=="string"||!id||id.length>180||typeof name!=="string"||name.length>180||!Number.isSafeInteger(p?.at)||p.at<now-limit||p.at>now+120000||!states.has(p.state))return;
  const row=map.get(id)??{id,name,points:new Map()};row.name=name;row.points.set(Math.floor(p.at/3600000),{at:p.at,state:p.state});map.set(id,row);};
 for(const item of Array.isArray(previous?.fleetHistory)?previous.fleetHistory:[])for(const p of item.points??[])add(item.id,item.name,p);
 for(const card of [previous,current]){const at=Date.parse(card?.observedAt??card?.collectedAt??"");if(!Number.isFinite(at)||!Array.isArray(card?.fleetEvidence))continue;for(const r of card.fleetEvidence)add(r.id,r.name,{at,state:r.state});}
 return [...map.values()].slice(0,250).map(r=>({id:r.id,name:r.name,points:[...r.points.values()].sort((a,b)=>a.at-b.at).slice(-48)}));
}
