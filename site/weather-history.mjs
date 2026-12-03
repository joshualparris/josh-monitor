import {validateSeries} from "./monitor-contract.mjs";
export const weatherDefinitions=[
 ["daily-mean","temp_c","Outdoor temperature · ERA5 daily mean","°C","daily"],
 ["daily-min","temp_c","Outdoor temperature · ERA5 daily minimum","°C","daily"],
 ["daily-max","temp_c","Outdoor temperature · ERA5 daily maximum","°C","daily"],
 ["archive-hour-temp","temp_c","Outdoor temperature · ERA5 hourly estimate","°C","hourly"],
 ["archive-hour-humidity","humidity","Outdoor humidity · ERA5 hourly estimate","% RH","hourly"],
 ["recent-hour-temp","temp_c","Outdoor temperature · recent weather-model estimate","°C","hourly"],
 ["recent-hour-humidity","humidity","Outdoor humidity · recent weather-model estimate","% RH","hourly"]
];
export function weatherSeries(archive,key){
 return weatherDefinitions.filter(d=>d[1]===key).flatMap(([id,,label,unit,kind])=>{
 const s=validateSeries({label,unit,kind,points:archive?.series?.[id]??[]},1);return s?[s]:[];
 });
}
export function parseWeather(body,kind,field,now=Date.now()){
 const rows=body?.[kind],times=rows?.time,values=rows?.[field];if(!Array.isArray(times)||!Array.isArray(values)||times.length!==values.length||times.length>2000)return [];
 const out=new Map(),humidity=field.includes("humidity");for(let i=0;i<times.length;i++){const t=times[i],v=values[i];const at=kind==="daily"&&typeof t==="string"&&/^\d{4}-\d\d-\d\d$/.test(t)?Date.parse(t+"T00:00:00Z"):kind==="hourly"&&typeof t==="string"&&/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(t)?Date.parse(t+"Z"):NaN;if(!Number.isSafeInteger(at)||at>now||!(v===null||typeof v==="number"&&Number.isFinite(v)&&v>=(humidity?0:-80)&&v<=100))continue;out.set(at,{at,n:v});}
 return [...out.values()].sort((a,b)=>a.at-b.at);
}
