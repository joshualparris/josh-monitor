import { readFileSync, writeFileSync } from "node:fs";
import { webcrypto as c } from "node:crypto";
import { execFileSync } from "node:child_process";
import { runAll, rotated } from "./providers";
import { probeDashboards } from "./dashboards";
import {publicIds,uniqueCards,chartNumber} from "../site/monitor-contract.mjs";
import { DubboFeedError, fetchDubboAirQuality, mergeDubboHistory, withDubboHealth, type DubboSeries } from "./dubbo-air-quality";
import {fitbitCards} from "../site/presentation.mjs";
import {archiveCards, sydneyDate} from "../site/history-nav.mjs";
import {calendarSchedule} from "../site/calendar-schedule.mjs";
import {updateWeatherArchive} from "./weather-history.mjs";
import {updateBomArchive} from "./dubbo-bom-history.mjs";
import {mergeMonthlyVolume, monthlyVolume, updateEnvironmentArchive} from "./environment-history.mjs";
import {updateIviArchive} from "./ivi-history.mjs";
import {updateObservedArchive} from "./observed-history.mjs";
import {waterMonthly} from "./providers";
import {gunzipSync} from "node:zlib";

const all = await runAll();
let dubboRows: DubboSeries[] = [];
let dubboState: "LIVE" | "STALE" | "OFFLINE" | "SCHEMA_CHANGED" = "OFFLINE";
try {
  dubboRows = await fetchDubboAirQuality();
  const latest = dubboRows.flatMap((series) => series.points.map((point) => Date.parse(point.t)))
    .filter(Number.isFinite).sort((a, b) => b - a)[0];
  dubboState = latest === undefined ? "OFFLINE" : Date.now() - latest > 3 * 60 * 60 * 1000 ? "STALE" : "LIVE";
} catch (error) {
  dubboState = error instanceof DubboFeedError ? error.state : "OFFLINE";
}
const dubboLatestAt = dubboRows.flatMap((series) => series.points.map((point) => point.t)).sort().at(-1);
const dubboMetrics = dubboRows.flatMap((series) => {
  const point = series.points.at(-1);
  return point ? [{ label: series.parameter, value: point.v, numeric: point.v }] : [];
});
all.push({
  id: "dubbo-air", name: "Dubbo NSW air quality", group: "Environment",
  status: dubboState === "LIVE" ? "ok" : dubboState === "STALE" ? "warn" : "down",
  state: dubboState === "LIVE" ? "ok" : dubboState === "STALE" ? "stale" : "unavailable",
  summary: dubboState === "LIVE" ? "Verified Dubbo station observations" : dubboState === "STALE" ? "Last Dubbo observations are stale" : dubboState === "SCHEMA_CHANGED" ? "NSW air data schema changed" : "No current Dubbo air observations",
  metrics: [...dubboMetrics, { label: "Source", value: "NSW Air Quality · site 9830" }],
  ms: 0, observedAt: dubboLatestAt, freshForMs: 3 * 60 * 60 * 1000,
});
// Never publish exception strings: upstream errors may contain credential-bearing URLs.
const short = (r: (typeof all)[number]) => {const {error,...safe}=r;return safe;};
// Cards pulled by hand through the browser or chat (snapshots), kept in a repo secret, shown in the private panel.
let extra: any[] = [];
try { extra = JSON.parse(process.env.MONITOR_EXTRA_JSON || "{}").cards ?? []; } catch { console.warn("MONITOR_EXTRA_JSON invalid"); }
// Cards computed daily from the Drive health zip take priority over hand-made ones with the same id.
let auto: any[] = [];
try { auto = JSON.parse(process.env.MONITOR_AUTO_JSON?.startsWith("gzip:")?gunzipSync(Buffer.from(process.env.MONITOR_AUTO_JSON.slice(5),"base64"),{maxOutputLength:4000000}).toString("utf8"):process.env.MONITOR_AUTO_JSON||"{}").cards ?? []; } catch { console.warn("MONITOR_AUTO_JSON invalid"); }
if(process.env.MONITOR_AUTO_JSON?.startsWith("gzip:")&&auto.some((r:any)=>Array.isArray(r.historySeries)&&r.historySeries.length))console.log("Compressed measured-history import accepted.");
const autoIds = new Set(auto.map((c: any) => c.id));
extra = [...auto, ...extra.filter((c: any) => !autoIds.has(c.id))];

// Owner-only aggregate connector readings, refreshed separately via connected accounts.
// Dedicated private branch is not deployed; only the existing AES-GCM snapshot contains these cards.
// Never include message contents, calendar titles, account identifiers, or credentials.
async function connectedAccountCards(): Promise<any[]> {
  const token = process.env.MONITOR_GH_TOKEN;
  let sources:Record<string,any>={};
  try {
    if(token){
      const res=await fetch("https://api.github.com/repos/Parris-Tech-Services/JoshHub/contents/monitor-data/connector-metrics.json?ref=monitor-connector-data",{headers:{authorization:"Bearer "+token,accept:"application/vnd.github.raw+json"},redirect:"error",signal:AbortSignal.timeout(12000)});
      if(res.ok){const body=await res.text();if(body.length<=20000){const data=JSON.parse(body);if(data.schemaVersion===1&&data.sources&&typeof data.sources==="object")sources=data.sources;}}
    }
  }catch{console.warn("Connected account aggregate feed unavailable");}
  const cards:any[]=[];
  const add=(id:string,name:string,group:string,keys:[string,string][])=>{
    const s=sources[id],observedAt=typeof s?.observedAt==="string"?s.observedAt:undefined,age=Date.now()-Date.parse(observedAt??"");
    const valid=Number.isFinite(age)&&age>=-300000;
    const metrics=valid?keys.flatMap(([key,label])=>typeof s[key]==="number"&&Number.isFinite(s[key])&&s[key]>=0?[{label,value:s[key]}]:[]):[];
    const state=!metrics.length?"unavailable":age>10800000?"stale":age>5400000?"delayed":"ok";
    cards.push({id:"connector-"+id,name,group,status:state==="ok"?"ok":"warn",state,summary:state==="ok"?"Verified connected-account reading":state==="unavailable"?"No verified aggregate available; check the connected-account sync.":state==="stale"?"Last verified aggregate; refresh overdue.":"Aggregate refresh delayed.",metrics:[...metrics,{label:"Source",value:"Connected account · hourly aggregate"}],ms:0,observedAt:valid?observedAt:undefined,freshForMs:5400000,collectedAt:new Date().toISOString()});
  };
    add("calendar","Google Calendar (personal)","Personal",[["calendarCount","Accessible calendars"],["ownedCount","Owned calendars"],["primaryEventsNext7Days","Primary calendar events · next 7 days"],["timedBusyHoursNext7Days","Scheduled hours · next 7 days (includes sleep)"]]);
    const schedule=calendarSchedule(sources.calendar);if(schedule){const card=cards.find(c=>c.id==="connector-calendar");if(card)Object.assign(card,schedule);}
    add("gmail","Gmail (primary personal)","Personal",[["inboxMessages","Inbox messages"],["inboxUnread","Unread inbox"],["allUnread","Unread across mailbox"]]);
    add("supabase","Supabase database estate","Hosting",[["projects","Projects"],["activeHealthy","Active healthy"],["inactive","Inactive"]]);
    add("railway","Railway project inventory","Hosting",[["projects","Accessible projects"]]);
    add("outlook","Outlook personal inboxes","Personal",[["accounts","Accounts successfully checked"],["inboxItems","Inbox items (excludes subfolders)"],["unreadInboxItems","Unread inbox items"]]);
    add("drive","Google Drive (My Drive root)","Personal",[["rootItems","Direct root items"],["rootFolders","Direct root folders"],["rootModified7d","Root items modified in last 7 days"]]);
    add("render","Render service estate","Hosting",[["services","Services"],["suspended","Suspended"],["notSuspended","Not suspended (not an uptime test)"],["staticSites","Static sites"],["webServices","Web services"]]);
    add("tasks","ChatGPT scheduled tasks","Personal",[["active","Enabled tasks"],["upcoming","Enabled tasks with a next run"]]);
    add("elevenagents","ElevenLabs voice agents (owned)","Personal",[["agents","Owned agents"],["calls7d","Calls in last 7 days"]]);
    add("gmailTopics","Gmail activity (subject matches, 30 days)","Personal",[["receipts30d","Receipt, invoice or order-confirmation messages"],["delivery30d","Tracking, shipment or delivery messages"],["subscriptions30d","Subscription or renewal messages"]]);
    add("railwayDeployments","Railway services and recent deployments","Hosting",[["services","Services"],["environments","Environments"],["recentDeployments","Recent deployment records (up to 20)"],["recentSuccessful","Successful in returned deployment records"],["recentFailedOrCrashed","Failed or crashed in returned records"]]);
    add("healthSync","HealthLens database and sync freshness","Personal",[["dailyRows","Daily summary rows"],["climateRows","Climate rows (HealthLens)"],["reportRows","Private report rows"],["importRows","Health sync import rows"],["climateAgeHours","Climate age at reading (hours)"],["reportAgeHours","Report age at reading (hours)"]]);
    return cards;
}

const priv = [...extra, ...all.filter((r) => !publicIds.has(r.id)).map(short)];

// CI evidence is separate from device patch posture or code-quality scores.
async function systemWorkflowCards(): Promise<any[]> {
  const token = process.env.MONITOR_GH_TOKEN;
  if (!token) return [];
  const sources = [
    {id:"antislop-workflows",name:"AntiSlop verification workflows",repo:"Parris-Tech-Services/AntiSlop"},
    {id:"autopatch-workflows",name:"AutoPatch build and security workflows",repo:"Parris-Tech-Services/autopatch-windows"}
  ];
  const results = await Promise.all(sources.map(async source => {
    try {
      const response=await fetch("https://api.github.com/repos/"+source.repo+"/actions/runs?per_page=20&status=completed",{
        headers:{authorization:"Bearer "+token,accept:"application/vnd.github+json"},redirect:"error",signal:AbortSignal.timeout(12000)
      });
      if(!response.ok)return null;
      const body=await response.json();
      if(!Array.isArray(body.workflow_runs))return null;
      const seen=new Set<string>();
      const rows=body.workflow_runs.filter((run:any)=>{
        if(typeof run.name!=="string"||typeof run.conclusion!=="string"||!Number.isFinite(Date.parse(run.created_at))||seen.has(run.name))return false;
        seen.add(run.name);return true;
      }).slice(0,10);
      if(!rows.length)return null;
      const failures=rows.filter((run:any)=>["failure","timed_out","action_required"].includes(run.conclusion)).length;
      return {id:source.id,name:source.name,group:"Code",status:failures?"warn":"ok",summary:"Latest completed run per workflow (not device health or quality score)",metrics:[
        {label:"Latest workflow records",value:rows.length},
        {label:"Successful",value:rows.filter((run:any)=>run.conclusion==="success").length},
        {label:"Failed or timed out / action required",value:failures},
        ...rows.map((run:any)=>({label:run.name.slice(0,100),value:run.conclusion+" · "+run.created_at}))
      ],ms:0,generatedAt:new Date().toISOString()};
    }catch{return null;}
  }));
  return results.filter(Boolean);
}

// Local owner-operated collector is independent of the hourly cloud account writer.
// Keep valid last observations when stale; missing values are not zero.
async function localSystemCards(): Promise<any[]> {
 const token=process.env.MONITOR_GH_TOKEN;
 if(!token)return [];
 try {
  const response=await fetch("https://api.github.com/repos/Parris-Tech-Services/JoshHub/contents/monitor-data/local-system-metrics.json?ref=monitor-connector-data",{headers:{authorization:"Bearer "+token,accept:"application/vnd.github.raw+json"},redirect:"error",signal:AbortSignal.timeout(12000)});
  if(!response.ok)return [];
  const body=await response.text();if(body.length>10000)return [];
  const data=JSON.parse(body);if(data.schemaVersion!==1||!data.sources)return [];
  const cards:any[]=[];
  const add=(id:string,name:string,keys:[string,string][])=>{
   const row=data.sources[id];
   if(!row||typeof row.observedAt!=="string")return;
   const age=Date.now()-Date.parse(row.observedAt);
   if(!Number.isFinite(age)||age < -60000)return;
   if(!keys.every(([key])=>typeof row[key]==="number"&&Number.isFinite(row[key])&&row[key]>=0))return;
   cards.push({id:"local-"+id,name,group:"Fleet",status:age>1800000?"warn":"ok",state:age>1800000?"stale":undefined,summary:"Local read-only observation; not permission to execute jobs or patches",observedAt:row.observedAt,freshForMs:1800000,collectedAt:new Date().toISOString(),generatedAt:row.observedAt,metrics:[...keys.map(([key,label])=>({label,value:row[key]})),{label:"Observed",value:row.observedAt}],ms:0});
  };
  add("forgegrid","ForgeGrid coordinator (local)",[["totalWorkers","Workers"],["onlineWorkers","Online"],["offlineWorkers","Offline"],["unknownWorkers","Unknown"]]);
  add("autopatch","AutoPatch local checks",[["checks","Checks"],["pass","Passed"],["fail","Failed"],["unknown","Unknown"]]);
  for(const card of cards){
   const m=card.metrics;
   if(card.id==="local-autopatch"&&m[2].value>0||card.id==="local-forgegrid"&&m[1].value===0)card.status="warn";
  }
  return cards;
 }catch{return [];}
}
const localCards=await localSystemCards();
priv.push(...localCards);
console.log("Local system source IDs: "+(localCards.map(x=>x.id).join(", ")||"none (missing or expired)"));

const connectedCards = await connectedAccountCards();
priv.push(...connectedCards);
priv.push({id:"connector-coverage",name:"Connected source coverage",group:"Personal",status:connectedCards.every(c=>c.state==="ok")?"ok":"warn",summary:"Aggregate source freshness · not proof of historical completeness",metrics:[{label:"Configured aggregate sources",value:connectedCards.length},{label:"Fresh sources",value:connectedCards.filter(c=>c.state==="ok").length},{label:"Delayed sources",value:connectedCards.filter(c=>c.state==="delayed").length},{label:"Stale sources",value:connectedCards.filter(c=>c.state==="stale").length},{label:"Unavailable sources",value:connectedCards.filter(c=>c.state==="unavailable").length},...connectedCards.map(c=>({label:c.name,value:c.state+" · "+(c.observedAt??"no verified observation")}))],ms:0,collectedAt:new Date().toISOString()} as any);
const workflowCards = await systemWorkflowCards();
priv.push(...workflowCards);
console.log("System workflow source IDs: "+(workflowCards.map(r=>r.id).join(", ")||"none"));
// Include successful provider counters in the encrypted JoshHub view too.
// Josh Monitor continues displaying these existing public-service counters in their original groups.
priv.push(...all.filter(r=>["cloudflare","elevenlabs"].includes(r.id) && (r.status==="ok"||r.status==="warn") && r.metrics.length>0).map(short));
console.log("Private connector source IDs: "+(connectedCards.map(r=>r.id).join(", ")||"none (missing or expired)"));
const dash = await probeDashboards().catch(e => {console.warn("Canonical dashboard probes unavailable: "+String(e?.message??"unknown").slice(0,100));return null;});
priv.push({id:"dashboards",group:"Dashboards",name:"Canonical estate monitoring",status:dash?"ok":"warn",state:dash?"ok":"unavailable",summary:dash?.summary??"Canonical registry unavailable; no current results.",metrics:[],ms:0,generatedAt:dash?.generatedAt??new Date().toISOString(),dash:dash?.rows??[],checks:dash?.checks,attentionTargets:dash?.attentionTargets} as any);
if(dash)console.log(dash.summary);
// Existing upstream feed is fetched only in the snapshot job; health metrics are encrypted.
let fitbitData:any=null;
try{const r=await fetch("https://raw.githubusercontent.com/Parris-Tech-Services/DadlanControlCentre/data/fitbit/latest.json",{cache:"no-store",redirect:"error",signal:AbortSignal.timeout(12000)});if(r.ok){const body=await r.text();if(body.length<=2000000)fitbitData=JSON.parse(body);}}catch{console.warn("Fitbit aggregate unavailable");}
priv.push(...fitbitCards(fitbitData));
const publishedAt=new Date().toISOString();
// Preserve history from the last successfully published same-scope snapshot.
// A failed read/decrypt aborts publication rather than silently erasing the archive.
const pass=process.env.MONITOR_PASSCODE;
if(!pass)throw Error("MONITOR_PASSCODE not set");
const previousUrl="https://joshualparris.github.io/josh-monitor/";
async function previousFile(name:string){
 const r=await fetch(previousUrl+name+"?archive="+Date.now(),{cache:"no-store",redirect:"error",signal:AbortSignal.timeout(20000)});
 if(!r.ok)throw Error("Previous monitor snapshot unavailable; history preserved by keeping prior deployment.");
 const body=await r.text();if(body.length>40_000_000)throw Error("Previous monitor snapshot exceeds archive safety limit");
 return JSON.parse(body);
}
const [oldPublic,oldEncrypted]=await Promise.all([previousFile("data.json"),previousFile("private.json")]);
if(!Array.isArray(oldPublic.results)||typeof oldEncrypted.data!=="string")throw Error("Previous snapshot invalid");
const oldMaterial=await c.subtle.importKey("raw",new TextEncoder().encode(pass),"PBKDF2",false,["deriveKey"]);
const oldKey=await c.subtle.deriveKey({name:"PBKDF2",salt:Buffer.from(oldEncrypted.salt,"base64"),iterations:600000,hash:"SHA-256"},oldMaterial,{name:"AES-GCM",length:256},false,["decrypt"]);
const oldPrivate=JSON.parse(new TextDecoder().decode(await c.subtle.decrypt({name:"AES-GCM",iv:Buffer.from(oldEncrypted.iv,"base64")},oldKey,Buffer.from(oldEncrypted.data,"base64"))));
if(!Array.isArray(oldPrivate))throw Error("Previous private snapshot invalid");
const pub=archiveCards(uniqueCards(all.filter(r=>publicIds.has(r.id)).map(short)).map(r=>({...r,publishedAt})),oldPublic.results.filter((r:any)=>publicIds.has(r.id)),Date.parse(publishedAt));
const privateCards=archiveCards(uniqueCards(priv).map(r=>{const {error,...safe}=r;return {...safe,publishedAt};}),oldPrivate.filter((r:any)=>!publicIds.has(r.id)),Date.parse(publishedAt));
console.log("Historical archive retained for "+pub.length+" public and "+privateCards.length+" encrypted cards.");
writeFileSync("site/data.json",JSON.stringify({generatedAt:publishedAt,results:pub},null,1));

// Rolling history of the public numeric readings (one point per hour, last ~60 days).
try {
  const prev = await previousFile("history.json");
  if (!Array.isArray(prev.points)) throw Error("Previous public history is invalid");
  const keys=["temp_c","humidity","aqi","burrendong_pct","windamere_pct","fire_incidents"];
  const points: any[] = Array.isArray(prev.points) ? prev.points.filter(p=>p&&typeof p.t==="string"&&Number.isFinite(Date.parse(p.t))).map(p=>Object.fromEntries([["t",p.t],...keys.map(k=>[k,typeof p[k]==="number"&&Number.isFinite(p[k])?p[k]:null])])) : [];
  const last = points[points.length - 1];
  if (!last || Date.now() - new Date(last.t).getTime() > 55 * 60_000) {
    const pick=(id:string,label:string)=>{const r=pub.find(r=>r.id===id);return r&&(r.status==="ok"||r.status==="warn")?chartNumber(r.metrics.find(m=>m.label===label)):null;};
    points.push({
      t: new Date().toISOString(),
      temp_c: pick("weather", "Temperature"), humidity: pick("weather", "Humidity"), aqi: pick("air", "US AQI"),
      burrendong_pct: pick("waternsw", "Burrendong"), windamere_pct: pick("waternsw", "Windamere"),
      fire_incidents: pick("fire", "Major incidents in NSW"),
    });
  }
  const observedSeed = JSON.parse(readFileSync(new URL("./dubbo-observations.json", import.meta.url), "utf8"));
  const [weatherArchive,environmentArchive,observedArchive,iviArchive,bomHistory]=await Promise.all([
    updateWeatherArchive(prev.weatherArchive),
    updateEnvironmentArchive(prev.environmentArchive,Date.now(),undefined,waterMonthly),
    updateObservedArchive(prev.observedArchive, observedSeed),
    updateIviArchive(prev.iviArchive),
    updateBomArchive(prev.bomHistory)
  ]);
  const fireArchive = JSON.parse(readFileSync(new URL("./rfs-archive.json", import.meta.url), "utf8"));
  for (const area of ["statewide", "narromine"] as const) {
    environmentArchive.series["rfs-" + area] = fireArchive.snapshots.map(
      (row: {day: string; statewide: number; narromine: number | null}) =>
        ({at: Date.parse(row.day + "T00:00:00Z"), n: row[area]})
    );
  }
  const fire = pub.find(card => card.id === "fire");
  if (fire && (fire.status === "ok" || fire.status === "warn") && typeof fire.collectedAt === "string") {
    const observed = Date.parse(fire.collectedAt);
    if (Number.isFinite(observed)) {
      const at = Date.parse(sydneyDate(observed) + "T00:00:00Z");
      for (const [area, label] of [["statewide", "Major incidents in NSW"], ["narromine", "Major incidents in Narromine LGA"]]) {
        const count = chartNumber(fire.metrics.find(metric => metric.label === label));
        if (count === null) continue;
        const key = "rfs-monitor-" + area;
        const days = new Map((environmentArchive.series[key] ?? []).map(point => [point.at, point]));
        days.set(at, {at, n: count});
        environmentArchive.series[key] = [...days.values()].sort((a, b) => a.at - b.at).slice(-1830);
      }
    }
  }
  const damArchive = JSON.parse(readFileSync(new URL("./bom-storage-archive.json", import.meta.url), "utf8"));
  for (const dam of ["burrendong", "windamere"] as const) {
    const key = dam + "-long-volume";
    environmentArchive.series[key] = mergeMonthlyVolume(
      damArchive.series[dam], environmentArchive.series[key] ?? [],
      monthlyVolume(environmentArchive.series[dam + "-volume"] ?? [], Date.now())
    );
  }
  writeFileSync("site/history.json", JSON.stringify({ points: points.slice(-1500),weatherArchive,environmentArchive,observedArchive,iviArchive,bomHistory }));
  writeFileSync("site/dubbo-bom-history.json", JSON.stringify(bomHistory));
  console.log("Public regional BOM archive: "+bomHistory.stations.length+" stations.");
  console.log("Environmental archive coverage: "+Object.entries(environmentArchive.series).map(([k,v])=>k+"="+v.length).join(", "));
  console.log("Public weather history: daily archive "+(weatherArchive.series["daily-mean"]?.length??0)+" days; recent hourly "+(weatherArchive.series["recent-hour-temp"]?.length??0)+" points.");
} catch (e) { throw new Error("Public history could not be carried forward; keeping the previous deployment", { cause: e }); }

// Store public Dubbo station 9830 particulate observations only; household Inkbird data stays private.
try {
  const previous = await fetch("https://joshualparris.github.io/josh-monitor/dubbo-history.json", {
    cache: "no-store", redirect: "error", signal: AbortSignal.timeout(12000),
  }).then((response) => response.ok ? response.json() : null).catch(() => null);
  let history = mergeDubboHistory(previous, []);
  let state = dubboState;
  try {
    history = mergeDubboHistory(previous, dubboRows);
  } catch (error) {
    state = error instanceof DubboFeedError ? error.state : dubboState;
  }
  history = withDubboHealth(history, state);
  writeFileSync("site/dubbo-history.json", JSON.stringify(history));
  console.log(`Dubbo public air history ${state.toLowerCase()}: ${history.series.reduce((n, series) => n + series.points.length, 0)} retained observations`);
} catch {
  console.warn("Dubbo public air history unchanged; source unavailable");
}

const salt = c.getRandomValues(new Uint8Array(16)), iv = c.getRandomValues(new Uint8Array(12));
const km = await c.subtle.importKey("raw", new TextEncoder().encode(pass), "PBKDF2", false, ["deriveKey"]);
const key = await c.subtle.deriveKey({ name: "PBKDF2", salt, iterations: 600000, hash: "SHA-256" }, km, { name: "AES-GCM", length: 256 }, false, ["encrypt"]);
const ct = new Uint8Array(await c.subtle.encrypt({ name: "AES-GCM", iv }, key, new TextEncoder().encode(JSON.stringify(privateCards))));
const b = (u: Uint8Array) => Buffer.from(u).toString("base64");
writeFileSync("site/private.json", JSON.stringify({ salt: b(salt), iv: b(iv), data: b(ct) }));
console.log(all.map((r) => `${r.status} ${r.name}`).join("\n"));

// Withings rotates refresh tokens: persist the new one so the next run still works.
for (const [name, value] of Object.entries(rotated)) {
  if (!process.env.MONITOR_GH_TOKEN || !process.env.GITHUB_REPOSITORY) { console.warn(`rotated ${name} not saved (no token)`); continue; }
  try {
    execFileSync("gh", ["secret", "set", name, "--repo", process.env.GITHUB_REPOSITORY], { input: value, env: { ...process.env, GH_TOKEN: process.env.MONITOR_GH_TOKEN } });
    console.log(`saved rotated ${name}`);
  } catch (e) { console.warn(`could not save rotated ${name}`); }
}
