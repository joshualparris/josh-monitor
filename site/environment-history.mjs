import {validateSeries} from "./monitor-contract.mjs";
export const definitions=[
 ["ivi-ads","dubbo_ivi","Online job advertisements · three-month moving average","count","monthly"],
 ["ivi-index","dubbo_ivi","Internet Vacancy Index · May 2010 = 100","index","monthly"],
 ["rfs-monitor-statewide","fire_incidents","NSW RFS major-incident feed · latest Monitor snapshot per day, statewide","count","daily"],
 ["rfs-monitor-narromine","fire_incidents","NSW RFS major-incident feed · latest Monitor snapshot per day, Narromine LGA","count","daily"],
 ["rfs-statewide","fire_incidents","NSW RFS major-incident feed · archived statewide snapshots","count","daily"],
 ["rfs-narromine","fire_incidents","NSW RFS major-incident feed · archived Narromine LGA snapshots","count","daily"],
 ["aq-hour","aqi","CAMS US AQI · hourly model estimate","AQI","hourly"],
 ["pm25-hour","aqi","CAMS PM2.5 · hourly model estimate","µg/m³","hourly"],
 ["pm10-hour","aqi","CAMS PM10 · hourly model estimate","µg/m³","hourly"],
 ["aq-day","aqi","CAMS US AQI · daily mean of model values","AQI","daily"],
 ["pm25-day","aqi","CAMS PM2.5 · daily mean of model values","µg/m³","daily"],
 ["pm10-day","aqi","CAMS PM10 · daily mean of model values","µg/m³","daily"],
 ["burrendong-long-volume","burrendong_pct","Burrendong · monthly mean of available BOM daily volumes","ML","monthly"],
 ["windamere-long-volume","windamere_pct","Windamere · monthly mean of available BOM daily volumes","ML","monthly"],
 ["burrendong-volume","burrendong_pct","Burrendong · BOM daily mean storage volume","ML","daily"],
 ["windamere-volume","windamere_pct","Windamere · BOM daily mean storage volume","ML","daily"],
 ["burrendong-month","burrendong_pct","Burrendong · WaterNSW monthly accessible storage","% full","monthly"],
 ["windamere-month","windamere_pct","Windamere · WaterNSW monthly accessible storage","% full","monthly"]
];
const observedDefinitions = [
 ["dubbo-pm25", "dubbo_air", "NSW Air Quality · Dubbo observed PM2.5", "µg/m³"],
 ["dubbo-pm10", "dubbo_air", "NSW Air Quality · Dubbo observed PM10", "µg/m³"],
 ["dubbo-tmin", "dubbo_temp", "NOAA GHCN-Daily · Dubbo Airport observed minimum temperature", "°C"],
 ["dubbo-tmax", "dubbo_temp", "NOAA GHCN-Daily · Dubbo Airport observed maximum temperature", "°C"],
 ["dubbo-rain", "dubbo_rain", "NOAA GHCN-Daily · Dubbo Airport observed rainfall", "mm"]
];
for (const [id, key, label, unit] of observedDefinitions) {
 definitions.push([id, key, label + " · daily", unit, "daily"]);
 definitions.push([id + "-month", key, label + " · monthly mean of available days", unit, "monthly"]);
}
export function environmentSeries(a,key){return definitions.filter(d=>d[1]===key).flatMap(([id,,label,unit,kind])=>{const s=validateSeries({label,unit,kind,points:a?.series?.[id]??[]},1);return s?[s]:[];});}
const weatherSource = {
 name:"NOAA NCEI Global Historical Climatology Network Daily",
 url:"https://www.ncei.noaa.gov/products/land-based-station/global-historical-climatology-network-daily",
 note:"Dubbo Airport station ASN00065070. Monthly points average available daily observations and give the sample count. Rainfall monthly means are millimetres per observed day."
};
export const sourceInfo={
 dubbo_ivi:{name:"Jobs and Skills Australia · Regional Internet Vacancy Index",url:"https://www.jobsandskills.gov.au/data/internet-vacancy-index",note:"Dubbo & Western NSW IVI region, all occupations. The published regional total is a three-month moving average. The index rebases that average to May 2010 = 100. © Commonwealth of Australia, CC BY 4.0."},
 dubbo_air:{name:"NSW Government Climate and Atmospheric Science Branch",url:"https://www.airquality.nsw.gov.au/data-licence-statement",note:"Dubbo DustWatch site 9830, indicative hourly observations in AEST. Daily means require at least 18 distinct hourly readings. Monthly means average available days. Recent data may be provisional. NSW Crown Copyright, CC BY 4.0."},
 dubbo_temp:weatherSource,
 dubbo_rain:weatherSource,
 aqi:{name:"Copernicus Atmosphere Monitoring Service (CAMS) via Open-Meteo",url:"https://open-meteo.com/en/docs/air-quality-api",note:"CAMS global model estimates (approximately 45 km grid), not a local monitoring-station measurement. Daily AQI is the mean of model values, not an official daily AQI rating."},
 burrendong_pct:{name:"BOM Water Data Online via publicdata.au; WaterNSW WaterInsights",url:"https://mdbwip.bom.gov.au/macquarie-castlereagh",note:"BOM daily volumes and older monthly means of available daily volumes (ML; provisional values may be included), CC BY 3.0 AU via publicdata.au. WaterNSW monthly accessible percentage is a different measure; select Month or Year. Values above full supply are possible."},
 windamere_pct:{name:"BOM Water Data Online via publicdata.au; WaterNSW WaterInsights",url:"https://mdbwip.bom.gov.au/macquarie-castlereagh",note:"BOM daily volumes and older monthly means of available daily volumes (ML; provisional values may be included), CC BY 3.0 AU via publicdata.au. WaterNSW monthly accessible percentage is a different measure; select Month or Year."},
 fire_incidents:{name:"NSW RFS major incidents via beyondtracks archive; Monitor samples",url:"https://github.com/beyondtracks/nsw-rfs-majorincidents-archive",note:"Each archived point counts incidents listed in the last captured feed snapshot for that Sydney day. Narromine uses the feed’s council area. Missing days have no sample. The archive ends in March 2020. NSW RFS feed data © State of NSW (NSW Rural Fire Service), CC BY 4.0."},
 jobs:{name:"Adzuna current search; Jobs and Skills Australia historical IVI",url:"https://www.jobsandskills.gov.au/data/internet-vacancy-index",note:"Adzuna live 50 km search counts are not available as verified historical daily counts. The separate JSA history card displays the regional three-month moving average and index."}
};
export const noteForCard=c=>sourceInfo[({"air":"aqi","waternsw":"burrendong_pct","fire":"fire_incidents","adzuna":"jobs"})[c.id]??c.id?.replace(/^history-/,"")];
