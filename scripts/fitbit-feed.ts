// Same owner-only reader for both health pipeline and encrypted health charts.
const repo="Parris-Tech-Services/JoshHub",path="monitor-data/fitbit-latest.json?ref=monitor-connector-data",legacy="https://raw.githubusercontent.com/Parris-Tech-Services/DadlanControlCentre/data/fitbit/latest.json";
let cached:Promise<{body:any;mode:"private"|"legacy-public"}|null>|undefined;
export function getFitbitFeed(){return cached??=(async()=>{
 const token=process.env.MONITOR_GH_TOKEN;if(!token)return null;
 const opts={cache:"no-store" as const,redirect:"error" as const,signal:AbortSignal.timeout(12000)};
 const headers={authorization:"Bearer "+token,accept:"application/vnd.github+json"};
 try{
  const meta=await fetch("https://api.github.com/repos/"+repo,{...opts,headers});if(!meta.ok)return null;
  const r=await meta.json();if(r.private!==true||r.visibility!=="private")return null;
  const privateResponse=await fetch("https://api.github.com/repos/"+repo+"/contents/"+path,{...opts,headers:{...headers,accept:"application/vnd.github.raw+json"}});
  const mode=privateResponse.ok?"private":"legacy-public";
  // A missing migration file is the only legacy fallback; never fallback on auth, network or malformed private data.
  if(!privateResponse.ok&&privateResponse.status!==404)return null;
  const response=privateResponse.ok?privateResponse:await fetch(legacy,opts);
  if(!response.ok)return null;const text=await response.text();if(text.length>2000000)return null;
  const body=JSON.parse(text);if(body.schema!==1||!Array.isArray(body.days)||!Number.isFinite(Date.parse(body.published_at_utc)))return null;
  return {body,mode};
 }catch{return null;}
 })();}
