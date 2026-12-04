// Read only the owner-private data branch and never place raw health or route data in public artifacts.
export async function parkrunCards(fetchImpl=fetch,token=process.env.MONITOR_GH_TOKEN):Promise<any[]> {
 if(!token)return [];
 const base="https://api.github.com/repos/Parris-Tech-Services/JoshHub";
 const opts={cache:"no-store" as const,redirect:"error" as const,signal:AbortSignal.timeout(12000)};
 const headers={authorization:"Bearer "+token,accept:"application/vnd.github+json"};
 try{
  const meta=await fetchImpl(base,{...opts,headers});if(!meta.ok)return [];
  const m=await meta.json();if(m.private!==true||m.visibility!=="private")return [];
  const res=await fetchImpl(base+"/contents/monitor-data/parkrun-analysis.json?ref=monitor-connector-data",{...opts,headers:{...headers,accept:"application/vnd.github.raw+json"}});if(!res.ok)return [];
  const text=await res.text();if(text.length>500000)return [];
  const d=JSON.parse(text);if(d.schema!==1||!Array.isArray(d.results)||!d.results.length||!Number.isFinite(Date.parse(d.generated_at)))return [];
  const rows=d.results;
  if(rows.some((r:any,i:number)=>r.run_number!==i+1||!/^\d{4}-\d{2}-\d{2}$/.test(r.event_date)||typeof r.venue!=="string"||r.venue.length>100||!Number.isFinite(r.finish_seconds)||r.finish_seconds<=0||r.finish_seconds>86400))return [];
  const last=rows.at(-1),best=rows.reduce((a:any,b:any)=>a.finish_seconds<=b.finish_seconds?a:b);
  const time=(s:number)=>Math.floor(s/60)+":"+String(s%60).padStart(2,"0");
  const numeric=(n:unknown)=>typeof n==="number"&&Number.isFinite(n)?n:null;
  const points=(field:string,scale=1)=>rows.map((r:any)=>({at:Date.parse(r.event_date+"T12:00:00Z"),n:numeric(r[field])===null?null:r[field]/scale}));
  return [{id:"parkrun-private",name:"Parkrun history",group:"Personal",status:"ok",summary:"Official 5 km results · modelled or measured start weather · nominal-window HR",observedAt:last.event_date+"T12:00:00Z",generatedAt:d.generated_at,ms:0,metrics:[
   {label:"Official runs",value:rows.length},{label:"Courses",value:new Set(rows.map((r:any)=>r.venue)).size},
   {label:"Personal best",value:time(best.finish_seconds)+" · "+best.event_date+" · "+best.venue},
   {label:"Latest official finish",value:time(last.finish_seconds)+" · "+last.event_date+" · "+last.venue},
   {label:"Temperature coverage",value:rows.filter((r:any)=>numeric(r.temperature_start_c)!==null).length+" / "+rows.length},
   {label:"Native HR coverage",value:rows.filter((r:any)=>r.race_window_hr_samples>0).length+" / "+rows.length},
   {label:"Finish time",value:time(last.finish_seconds),series:{label:"Official 5 km finish",unit:"min",kind:"daily",points:points("finish_seconds",60)}},
   {label:"Start temperature",value:numeric(last.temperature_start_c)===null?"Unavailable":last.temperature_start_c+" °C · "+(last.weather_source==="BOM measured station"?"BOM station":"ERA5-Land modelled"),series:{label:"Start temperature · station/modelled",unit:"°C",kind:"daily",points:points("temperature_start_c")}},
   {label:"Nominal race-window average HR",value:numeric(last.race_window_avg_hr)===null?"Unavailable":last.race_window_avg_hr+" bpm",series:{label:"Nominal race-window average HR",unit:"bpm",kind:"daily",points:points("race_window_avg_hr")}}
  ]}];
 }catch{return [];}
}
