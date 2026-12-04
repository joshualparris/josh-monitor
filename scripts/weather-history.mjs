import {weatherDefinitions,parseWeather,weatherSeries} from "../site/weather-history.mjs";
const day=86400000,iso=t=>new Date(t).toISOString().slice(0,10);
const location={latitude:"-32.2336",longitude:"148.2408"};
async function get(host,params){
 const url=new URL(host);for(const [k,v] of Object.entries({...location,...params}))url.searchParams.set(k,v);
 const r=await fetch(url,{signal:AbortSignal.timeout(25000),redirect:"error"});if(!r.ok)throw Error("Weather archive HTTP "+r.status);
 const body=await r.json();if(body.error)throw Error("Weather archive unavailable");return body;
}
export async function updateWeatherArchive(previous,now=Date.now(),load=get){
 const series={};for(const [id,key,label] of weatherDefinitions){const s=weatherSeries(previous,key).find(x=>x.label===label);if(s)series[id]=s.points;}
 const updated={...previous?.updated};const date=iso(now),last=iso(now-6*day),start=iso(now-5*365*day),recentStart=iso(now-50*day);
 const archive="https://archive-api.open-meteo.com/v1/archive";
 const groups=[
 ["daily",archive,{start_date:start,end_date:last,daily:"temperature_2m_mean,temperature_2m_min,temperature_2m_max",timezone:"Australia/Sydney",models:"era5"},[["daily-mean","temperature_2m_mean"],["daily-min","temperature_2m_min"],["daily-max","temperature_2m_max"]],"daily",date],
 ["hourly",archive,{start_date:recentStart,end_date:last,hourly:"temperature_2m,relative_humidity_2m",timezone:"GMT",models:"era5"},[["archive-hour-temp","temperature_2m"],["archive-hour-humidity","relative_humidity_2m"]],"hourly",date],
 ["recent","https://api.open-meteo.com/v1/forecast",{past_days:"7",forecast_days:"1",hourly:"temperature_2m,relative_humidity_2m",timezone:"GMT"},[["recent-hour-temp","temperature_2m"],["recent-hour-humidity","relative_humidity_2m"]],"hourly",new Date(now).toISOString().slice(0,13)]
 ];
 await Promise.all(groups.map(async ([group,host,params,fields,kind,stamp])=>{
 if(updated[group]===stamp&&fields.every(([id])=>series[id]?.some(p=>p.n!==null)))return;
 try{const body=await load(host,params),next=fields.map(([id,field])=>[id,parseWeather(body,kind,field,now)]);if(next.some(([,p])=>!p.some(x=>x.n!==null)))throw Error("Empty weather history");for(const [id,p] of next){const byAt=new Map((series[id]??[]).map(v=>[v.at,v]));for(const v of p)if(v.n!==null||!byAt.has(v.at))byAt.set(v.at,v);const cutoff=kind==="daily"?now-5*366*day:now-50*day;series[id]=[...byAt.values()].filter(v=>v.at>=cutoff&&v.at<=now).sort((a,b)=>a.at-b.at).slice(-2000);}updated[group]=stamp;}catch{console.warn("Weather archive "+group+" refresh unavailable; preserving prior valid data.");}
 }));
 return {schema:1,location:"Narromine, NSW",updated,series};
}
