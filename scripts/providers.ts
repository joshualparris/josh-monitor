/**
 * Server-only monitoring probes. Each probe reads its credential from the
 * environment (never from the client), makes one or two cheap read-only calls
 * and returns a normalised result. Secrets never leave this module.
 */

import {paginated,boundedMap} from "./github-pagination.mjs";
import {MONITOR_REPOS} from "./dashboards";
import {getFitbitFeed} from "./fitbit-feed";

export type Status = "ok" | "warn" | "down" | "unconfigured";

export interface Metric {
  label: string;
  value: string | number;
  /** optional 0-100 for a progress bar */
  pct?: number;
  numeric?: number;
  series?: {label:string;unit:string;kind:string;points:{at:number;n:number|null;lo?:number;hi?:number;samples?:number}[]};
  parts?: {label:string;value:number}[];
}

export interface ProbeResult {
  id: string;
  name: string;
  group: "Fleet" | "Code" | "Hosting" | "Health" | "Personal" | "AI" | "Voice" | "Maps" | "Edge" | "Environment";
  status: Status;
  summary: string;
  metrics: Metric[];
  ms: number;
  error?: string;
  state?: string;
  observedAt?: string;
  collectedAt?: string;
  sourcePublishedAt?: string;
  freshForMs?: number;
  fleetEvidence?: {id:string;name:string;state:string}[];
  securityIssues?: {repo:string;number:number;severity:string;packageName:string;createdAt:string;url:string}[];
}

const TIMEOUT_MS = 12_000;

async function getJson(url: string, init: RequestInit = {}) {
  const res = await fetch(url, { ...init, cache: "no-store", signal: AbortSignal.timeout(TIMEOUT_MS) });
  const text = await res.text();
  let body: unknown = null;
  try {
    body = JSON.parse(text);
  } catch {
    body = text;
  }
  return { res, body: body as Record<string, any> };
}

type Meta = Pick<ProbeResult, "id" | "name" | "group">;

async function run(meta: Meta, envNames: string[], fn: () => Promise<Omit<ProbeResult, keyof Meta | "ms">>): Promise<ProbeResult> {
  const t0 = Date.now();
  if (envNames.some((n) => !process.env[n])) {
    return { ...meta, status: "unconfigured", summary: `Set ${envNames.join(", ")}`, metrics: [], ms: 0 };
  }
  try {
    const out = await fn();
    return { ...meta, ...out, collectedAt: new Date().toISOString(), ms: Date.now() - t0 };
  } catch (e) {
    const err = e instanceof Error ? e.message : String(e);
    return { ...meta, status: "down", summary: "Unreachable", metrics: [], error: err, ms: Date.now() - t0 };
  }
}

const bad = (status: number, what: string) => ({
  status: "down" as const,
  summary: `${what}: HTTP ${status}`,
  metrics: [] as Metric[],
});

/* ---------------- Fleet ---------------- */

export function action1() {
  return run({ id: "action1", name: "Action1 (patching)", group: "Fleet" }, ["ACTION1_CLIENT_ID", "ACTION1_CLIENT_SECRET"], async () => {
    const base = process.env.ACTION1_BASE || "https://app.au.action1.com/api/3.0";
    const tok = await getJson(`${base}/oauth2/token`, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        client_id: process.env.ACTION1_CLIENT_ID!,
        client_secret: process.env.ACTION1_CLIENT_SECRET!,
      }),
    });
    const token = tok.body?.access_token;
    if (!token) return bad(tok.res.status, "Token");
    const headers = { authorization: `Bearer ${token}` };
    const orgs = await getJson(`${base}/organizations`, { headers });
    const orgId = orgs.body?.items?.[0]?.id;
    if (!orgId) return bad(orgs.res.status, "Organizations");
    const [eps, vuln] = await Promise.all([
      getJson(`${base}/endpoints/managed/${orgId}?limit=500`, { headers }),
      getJson(`${base}/vulnerabilities/${orgId}?limit=200`, { headers }).catch(() => null),
    ]);
    if(!eps.res.ok||!Array.isArray(eps.body?.items))return bad(eps.res.status,"Managed endpoints");
    const items: any[] = eps.body.items;
    const total = items.length;
    const online = items.filter((e) => String(e.status ?? "").toLowerCase() === "connected").length;
    const reboot = items.filter((e) => String(e.reboot_required ?? "").toLowerCase() === "yes").length;
    const needsUpdates = items.filter((e) => /missing|pending|available/i.test(String(e.update_status ?? ""))).length;
    const seenMs = (e: any) => { const m = String(e.last_seen ?? "").match(/(\d{4})-(\d\d)-(\d\d)_(\d\d)-(\d\d)-(\d\d)/); return m ? Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6]) : 0; };
    const stale7 = items.filter((e) => seenMs(e)>0&&Date.now() - seenMs(e) > 7 * 864e5).length;
    const onlineNames = items.filter((e) => String(e.status ?? "").toLowerCase() === "connected").map((e) => e.name).join(", ");
    const endpointMetrics: Metric[] = items.slice(0, 50).filter(e=>typeof e.name==="string" && e.name.length>0).map(e=>{
      const lastSeen=seenMs(e);
      const state=String(e.status??"unknown").slice(0,40);
      const parts=[state];
      if(lastSeen>0)parts.push("last seen "+new Date(lastSeen).toISOString());
      if(String(e.reboot_required??"").toLowerCase()==="yes")parts.push("reboot required");
      if(typeof e.update_status==="string"&&e.update_status.trim())parts.push("updates: "+e.update_status.slice(0,80));
      return {label:e.name.slice(0,150),value:parts.join(" · ")};
    });
    const vulns: any[] = vuln?.res.ok ? vuln.body?.items ?? [] : [];
    const critical = vulns.filter((v) => Number(v.cvss_score) >= 9).length;
    const kev = vulns.filter((v) => String(v.cisa_kev).toLowerCase() === "yes").length;
    const metrics: Metric[] = [
      { label: "Endpoints", value: total },
      { label: "Online", value: `${online}/${total}`, pct: total ? (online / total) * 100 : 0 },
      {label:"Connected endpoints",value:online}, {label:"Disconnected endpoints",value:items.filter(e=>String(e.status??"").toLowerCase()==="disconnected").length},{label:"Unknown or other endpoint state",value:items.filter(e=>!["connected","disconnected"].includes(String(e.status??"").toLowerCase())).length},
      { label: "Reboot required", value: reboot },
      { label: "Endpoints needing updates", value: needsUpdates },
      { label: "Not seen for 7+ days", value: stale7 },
      { label: "Online now", value: onlineNames || "none" },
    ];
    if (vuln?.res.ok) {
      const n = Number(vuln.body?.total_items ?? vulns.length);
      metrics.push({ label: "Known CVEs", value: n }, { label: "Critical (CVSS 9+)", value: critical }, { label: "CISA KEV", value: kev });
    }
    if(eps.res.ok)metrics.push(...endpointMetrics);
    const status: Status = !eps.res.ok ? "down" : critical > 0 || kev > 0 || needsUpdates > 0 ? "warn" : "ok";
    return { status, summary: `${orgs.body.items[0].name}: ${online}/${total} endpoints online`, metrics, fleetEvidence:items.flatMap(e=>typeof e.id==="string"&&typeof e.name==="string"?[{id:e.id.slice(0,180),name:e.name.slice(0,180),state:["connected","disconnected"].includes(String(e.status).toLowerCase())?String(e.status).toLowerCase():"unknown"}]:[]) };
  });
}

/* ---------------- Environment ---------------- */

export function weather() {
  return run({ id: "weather", name: "Narromine weather", group: "Environment" }, [], async () => {
    const { res, body } = await getJson(
      "https://api.open-meteo.com/v1/forecast?latitude=-32.2336&longitude=148.2408&current=temperature_2m,apparent_temperature,relative_humidity_2m,precipitation,wind_speed_10m,uv_index&daily=temperature_2m_max,temperature_2m_min&timezone=Australia%2FSydney&forecast_days=1"
    );
    if (!res.ok) return bad(res.status, "Open-Meteo");
    const c = body.current;
    const max = body.daily?.temperature_2m_max?.[0];
    const hot = c.apparent_temperature >= 35 || (max ?? 0) >= 38;
    return {
      status: hot ? "warn" : "ok",
      summary: `${c.temperature_2m}°C (feels ${c.apparent_temperature}°C)`,
      metrics: [
        { label: "Temperature", value: `${c.temperature_2m}°C`, numeric: c.temperature_2m },
        { label: "Feels like", value: `${c.apparent_temperature}°C` },
        { label: "Today high / low", value: `${max}° / ${body.daily?.temperature_2m_min?.[0]}°` },
        { label: "Humidity", value: `${c.relative_humidity_2m}%`, numeric: c.relative_humidity_2m, pct: c.relative_humidity_2m },
        { label: "UV index", value: c.uv_index },
        { label: "Wind", value: `${c.wind_speed_10m} km/h` },
      ],
    };
  });
}

const DAMS: Array<[string, string]> = [
  ["421078", "Burrendong"],
  ["421148", "Windamere"],
  ["412010", "Wyangala"],
];

// WaterNSW allows ~5 calls/min and a token lasts ~12h, so cache the token and the dam readings.
let wnswToken: { value: string; exp: number } | null = null;
let wnswCache: { at: number; result: Omit<ProbeResult, keyof Meta | "ms"> } | null = null;
const WNSW_TTL_MS = 10 * 60_000;

export function waterNsw() {
  return run({ id: "waternsw", name: "WaterNSW dams (Macquarie)", group: "Environment" }, ["WATERNSW_API_KEY", "WATERNSW_API_SECRET"], async () => {
    if (wnswCache && Date.now() - wnswCache.at < WNSW_TTL_MS) return wnswCache.result;
    const key = process.env.WATERNSW_API_KEY!;
    const basic = Buffer.from(`${key}:${process.env.WATERNSW_API_SECRET}`).toString("base64");
    const base = "https://api.onegov.nsw.gov.au";
    if (!wnswToken || wnswToken.exp < Date.now()) {
      const tok = await getJson(`${base}/oauth/client_credential/accesstoken?grant_type=client_credentials`, {
        headers: { authorization: `Basic ${basic}`, accept: "application/json" },
      });
      if (!tok.body?.access_token) return bad(tok.res.status, "Token");
      wnswToken = { value: tok.body.access_token, exp: Date.now() + 11 * 3600_000 };
    }
    const headers = { authorization: `Bearer ${wnswToken.value}`, apikey: key, accept: "application/json" };
    const rows = await Promise.all(
      DAMS.map(async ([id, name]) => {
        const r = await getJson(`${base}/waternsw-waterinsights/v1/dams/${id}/resources/latest`, { headers });
        const rec = r.body?.dams?.[0]?.resources?.[0];
        return { name, pct: rec?.percentage_full as number | undefined, ok: r.res.ok };
      })
    );
    const metrics = rows.map((r) => ({
      label: r.name,
      value: r.pct != null ? `${r.pct.toFixed(1)}%` : "n/a",
      pct: r.pct, numeric: r.pct,
    }));
    const okCount = rows.filter((r) => r.ok).length;
    const low = rows.some((r) => r.pct != null && r.pct < 30);
    const result = {
      status: (okCount === 0 ? "down" : low ? "warn" : "ok") as Status,
      summary: rows[0].pct != null ? `${rows[0].name} ${rows[0].pct.toFixed(1)}% full` : "No data (rate limited? retries in 10 min)",
      metrics,
    };
    if (okCount === rows.length) wnswCache = { at: Date.now(), result };
    return result;
  });
}

// Reuse the existing read-only WaterNSW token, never log credentials or URLs with secrets.
export async function waterMonthly(station:string,from:string,to:string){
 if(!wnswToken||!process.env.WATERNSW_API_KEY)return null;
 const u=new URL("https://api.onegov.nsw.gov.au/waternsw-waterinsights/v1/dams/"+station+"/resources");
 u.searchParams.set("from",from);u.searchParams.set("to",to);
 const r=await getJson(u.href,{headers:{authorization:"Bearer "+wnswToken.value,apikey:process.env.WATERNSW_API_KEY,accept:"application/json"}});
 return r.res.ok?r.body:null;
}
/* ---------------- AI ---------------- */

export function openRouter() {
  return run({ id: "openrouter", name: "OpenRouter", group: "AI" }, ["OPENROUTER_API_KEY"], async () => {
    const headers = { authorization: `Bearer ${process.env.OPENROUTER_API_KEY}` };
    const { res, body } = await getJson("https://openrouter.ai/api/v1/credits", { headers });
    if (!res.ok) return bad(res.status, "Credits");
    const total = Number(body.data.total_credits), used = Number(body.data.total_usage);
    const left = total - used;
    return {
      status: left <= 0 ? "down" : left < 1 ? "warn" : "ok",
      summary: `US$${left.toFixed(2)} credit left`,
      metrics: [
        { label: "Credits", value: `$${total.toFixed(2)}` },
        { label: "Used", value: `${used.toFixed(2)}`, pct: total ? (used / total) * 100 : 0 },
        ...(Number.isFinite(used)?[{label:"API credits used (US$)",value:used}]:[]),
        { label: "Remaining", value: `${left.toFixed(2)}`, numeric: left },
      ],
    };
  });
}

export function deepSeek() {
  return run({ id: "deepseek", name: "DeepSeek", group: "AI" }, ["DEEPSEEK_API_KEY"], async () => {
    const { res, body } = await getJson("https://api.deepseek.com/user/balance", {
      headers: { authorization: `Bearer ${process.env.DEEPSEEK_API_KEY}` },
    });
    if (!res.ok) return bad(res.status, "Balance");
    const b = body.balance_infos?.[0];
    const bal = Number(b?.total_balance ?? 0);
    const available = Boolean(body.is_available);
    return {
      status: available ? "ok" : "warn",
      summary: available ? `${b?.currency} ${bal.toFixed(2)}` : `Top up needed (balance ${b?.currency} ${bal.toFixed(2)})`,
      metrics: [
        { label: "Balance", value: `${b?.currency ?? ""} ${bal.toFixed(2)}` },
        { label: "Can serve requests", value: available ? "yes" : "no" },
      ],
    };
  });
}

export function groqPool() {
  return run({ id: "groq", name: "Groq key pool", group: "AI" }, ["GROQ_API_KEYS"], async () => {
    const keys = groqKeys();
    const rows = await Promise.all(
      keys.map(async (k, i) => {
        try {
          const r = await fetch("https://api.groq.com/openai/v1/models", {
            headers: { authorization: `Bearer ${k}` },
            cache: "no-store",
            signal: AbortSignal.timeout(TIMEOUT_MS),
          });
          return { i: i + 1, ok: r.ok, code: r.status };
        } catch {
          return { i: i + 1, ok: false, code: 0 };
        }
      })
    );
    const live = rows.filter((r) => r.ok).length;
    return {
      status: live === 0 ? "down" : live < keys.length ? "warn" : "ok",
      summary: `${live}/${keys.length} keys valid`,
      metrics: [
        { label: "Valid keys", value: `${live}/${keys.length}`, pct: keys.length ? (live / keys.length) * 100 : 0 },
        ...rows.filter((r) => !r.ok).map((r) => ({ label: `Key #${r.i}`, value: `HTTP ${r.code}` })),
      ],
    };
  });
}

/** Parse the comma/newline separated pool of Groq keys. */
export function groqKeys(): string[] {
  return (process.env.GROQ_API_KEYS || "")
    .split(/[\s,]+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

/* ---------------- Voice ---------------- */

export function elevenLabs() {
  return run({ id: "elevenlabs", name: "ElevenLabs", group: "Voice" }, ["ELEVENLABS_API_KEY"], async () => {
    const { res, body } = await getJson("https://api.elevenlabs.io/v1/user/subscription", {
      headers: { "xi-api-key": process.env.ELEVENLABS_API_KEY! },
    });
    if (!res.ok) return bad(res.status, "Subscription");
    const used = Number(body.character_count), limit = Number(body.character_limit);
    const pct = limit ? (used / limit) * 100 : 0;
    return {
      status: pct >= 95 ? "down" : pct >= 80 ? "warn" : "ok",
      summary: `${used.toLocaleString()} / ${limit.toLocaleString()} characters (${body.tier})`,
      metrics: [
        { label: "Characters used", value: `${used.toLocaleString()} / ${limit.toLocaleString()}`, pct },
        { label: "Tier", value: body.tier },
        { label: "Voice slots", value: body.voice_slots_used ?? 0 },
      ],
    };
  });
}

export function cartesia() {
  return run({ id: "cartesia", name: "Cartesia", group: "Voice" }, ["CARTESIA_API_KEY"], async () => {
    const { res, body } = await getJson("https://api.cartesia.ai/voices?limit=1", {
      headers: { "X-API-Key": process.env.CARTESIA_API_KEY!, "Cartesia-Version": "2025-04-16" },
    });
    if (!res.ok) return bad(res.status, "Voices");
    return {
      status: "ok",
      summary: "Key valid",
      metrics: [{ label: "API", value: "reachable" }, { label: "Voices endpoint", value: "200" }],
    };
  });
}

/* ---------------- Maps ---------------- */

const NARROMINE = { lat: -32.2336, lng: 148.2408 };

export function streetView() {
  return run({ id: "streetview", name: "Google Street View", group: "Maps" }, ["GOOGLE_STREETVIEW_API_KEY"], async () => {
    const { body } = await getJson(
      `https://maps.googleapis.com/maps/api/streetview/metadata?location=${NARROMINE.lat},${NARROMINE.lng}&key=${process.env.GOOGLE_STREETVIEW_API_KEY}`
    );
    if (body.status === "OK") {
      return { status: "ok", summary: `Imagery ${body.date ?? ""}`.trim(), metrics: [{ label: "Narromine pano", value: body.pano_id ?? "found" }] };
    }
    const billing = /billing/i.test(String(body.error_message ?? ""));
    return {
      status: "warn",
      summary: billing ? "Billing not enabled on the Google Cloud project" : `Status ${body.status}`,
      metrics: [{ label: "Response", value: body.status }],
    };
  });
}

export function mapillary() {
  return run({ id: "mapillary", name: "Mapillary", group: "Maps" }, ["MAPILLARY_ACCESS_TOKEN"], async () => {
    const { res, body } = await getJson(
      "https://graph.mapillary.com/images?fields=id&bbox=148.23,-32.24,148.25,-32.23&limit=50",
      { headers: { authorization: `OAuth ${process.env.MAPILLARY_ACCESS_TOKEN}` } }
    );
    if (!res.ok) return bad(res.status, body?.error?.message ?? "Images");
    const n = body.data?.length ?? 0;
    return { status: "ok", summary: `${n}${n === 50 ? "+" : ""} images in Narromine centre`, metrics: [{ label: "Images (sample bbox)", value: n }] };
  });
}

/* ---------------- Edge ---------------- */

export function cloudflare() {
  return run({ id: "cloudflare", name: "Cloudflare", group: "Edge" }, ["CLOUDFLARE_API_TOKEN"], async () => {
    const headers = { authorization: `Bearer ${process.env.CLOUDFLARE_API_TOKEN}` };
    const v = await getJson("https://api.cloudflare.com/client/v4/user/tokens/verify", { headers });
    if (!v.body?.success) return bad(v.res.status, "Token");
    const [zones, accounts] = await Promise.all([
      getJson("https://api.cloudflare.com/client/v4/zones?per_page=50", { headers }).catch(() => null),
      getJson("https://api.cloudflare.com/client/v4/accounts?per_page=5", { headers }).catch(() => null),
    ]);
    const metrics: Metric[] = [{ label: "Token", value: v.body.result?.status }];
    if (zones?.res.ok && Array.isArray(zones.body.result)) {
      const list=zones.body.result;
      metrics.push({label:"Zones",value:list.length});
      if(list.some((z:any)=>typeof z.status==="string")){
        metrics.push({label:"Active zones",value:list.filter((z:any)=>z.status==="active").length});
        metrics.push({label:"Other zone states",value:list.filter((z:any)=>typeof z.status==="string"&&z.status!=="active").length});
      }
    }
    if (accounts?.res.ok) metrics.push({ label: "Accounts", value: accounts.body.result?.length ?? 0 });
    return { status: v.body.result?.status === "active" ? "ok" : "warn", summary: "Token active", metrics };
  });
}


/* ---------------- Fire, air, health pipeline ---------------- */

export function bushfire() {
  return run({ id: "fire", name: "NSW fire (Narromine)", group: "Environment" }, [], async () => {
    const [inc, fdr] = await Promise.all([
      getJson("https://www.rfs.nsw.gov.au/feeds/majorIncidents.json"),
      fetch("https://www.rfs.nsw.gov.au/feeds/fdrToban.xml", { cache: "no-store", signal: AbortSignal.timeout(TIMEOUT_MS) }).then((r) => r.text()),
    ]);
    if(!inc.res.ok||!Array.isArray(inc.body?.features))return bad(inc.res.status,"RFS incident feed");
    const feats: any[] = inc.body.features;
    const councils = feats.map(f => typeof f?.properties?.description === "string"
      ? /COUNCIL AREA:\s*([^<]*)/i.exec(f.properties.description)?.[1].trim().toLowerCase()
      : undefined);
    const localCount = councils.every(Boolean) ? councils.filter(c => c === "narromine").length : null;
    const hav = (la: number, lo: number) => { const r = Math.PI / 180, dLa = (la - NARROMINE.lat) * r, dLo = (lo - NARROMINE.lng) * r; const a = Math.sin(dLa / 2) ** 2 + Math.cos(NARROMINE.lat * r) * Math.cos(la * r) * Math.sin(dLo / 2) ** 2; return 12742 * Math.asin(Math.sqrt(a)); };
    const pts = (g: any): [number, number] | null => { const c = g?.type === "Point" ? g.coordinates : g?.geometries?.find((x: any) => x.type === "Point")?.coordinates; return c ? [c[1], c[0]] : null; };
    const dists = feats.map((f) => { const p = pts(f.geometry); return p ? hav(p[0], p[1]) : Infinity; });
    const near = Math.min(...dists, Infinity);
    const district = fdr.split("<District>").find((d) => /Narromine/.test(d)) ?? "";
    const tag = (n: string) => district.match(new RegExp(`<${n}>([^<]*)</${n}>`))?.[1] ?? "n/a";
    const today = tag("DangerLevelToday"), ban = tag("FireBanToday");
    const severe = /SEVERE|EXTREME|CATASTROPHIC/i.test(today) || /yes/i.test(ban);
    const nearby = near < 100;
    return {
      status: (severe || nearby ? "warn" : "ok") as Status,
      summary: `Fire danger ${today}${/yes/i.test(ban) ? ", total fire ban" : ""}`,
      metrics: [
        { label: "Fire danger today", value: today },
        { label: "Tomorrow", value: tag("DangerLevelTomorrow") },
        { label: "Total fire ban today", value: ban },
        { label: "Major incidents in NSW", value: feats.length },
        ...(localCount === null ? [] : [{ label: "Major incidents in Narromine LGA", value: localCount }]),
        { label: "Nearest incident", value: Number.isFinite(near) ? `${Math.round(near)} km` : "n/a" },
      ],
    };
  });
}

export function airQuality() {
  return run({ id: "air", name: "Narromine air quality", group: "Environment" }, [], async () => {
    const { res, body } = await getJson(`https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${NARROMINE.lat}&longitude=${NARROMINE.lng}&current=us_aqi,pm2_5,pm10,dust`);
    if (!res.ok) return bad(res.status, "Open-Meteo AQ");
    const c = body.current;
    const aqi = Number(c.us_aqi);
    return {
      status: (aqi > 100 ? "warn" : "ok") as Status,
      summary: `US AQI ${aqi} (${aqi <= 50 ? "good" : aqi <= 100 ? "moderate" : "unhealthy"})`,
      metrics: [{ label: "US AQI", value: aqi, pct: Math.min(100, aqi / 3) }, { label: "PM2.5", value: `${c.pm2_5} µg/m³` }, { label: "PM10", value: `${c.pm10} µg/m³` }, { label: "Dust", value: `${c.dust} µg/m³` }],
    };
  });
}

export function healthPipeline() {
  return run({ id: "healthfeed", name: "Fitbit sync pipeline", group: "Health" }, [], async () => {
    const feed=await getFitbitFeed();if(!feed)return {status:"warn" as Status,state:"unavailable",summary:"Fitbit source unavailable",metrics:[]};const {body,mode}=feed;
    const ageH = (Date.now() - new Date(body.published_at_utc).getTime()) / 36e5;
    if(!Number.isFinite(ageH)||ageH< -0.1)return {status:"warn" as Status,state:"unknown",summary:"Feed publication timestamp unavailable",metrics:[]};
    const days: any[] = body.days ?? [];
    const lastSleep = [...days].reverse().find((d) => d.sleep_minutes != null);
    const errs = Object.keys(body.errors ?? {}).length;
    return {
      status: (ageH > 24 ? "down" : ageH > 6 ? "warn" : "ok") as Status,
      state: ageH>6?"stale":"ok",sourcePublishedAt:body.published_at_utc,
      summary: ageH > 6 ? `Stale: last sync ${ageH.toFixed(0)} h ago (reconnect Google?)` : `Synced ${ageH.toFixed(1)} h ago`,
      metrics: [
        {label:"Source publishing mode",value:mode==="private"?"Authenticated private feed":"Legacy public source · migration pending"},
        { label: "Feed age", value: `${ageH.toFixed(1)} h` },
        { label: "Days in feed", value: days.length },
        { label: "Last sleep recorded", value: lastSleep?.date ?? "none" },
        { label: "Metrics Google refused", value: errs },
      ],
    };
  });
}

/* ---------------- GitHub / Vercel ---------------- */

export function github() {
  return run({ id: "github", name: "GitHub CI & alerts", group: "Code" }, ["MONITOR_GH_TOKEN"], async () => {
    const h = { authorization: `Bearer ${process.env.MONITOR_GH_TOKEN}`, accept: "application/vnd.github+json" };
    const repoNames=await MONITOR_REPOS();
    const canonical=new Set(repoNames.map(x=>x.toLowerCase()));
    const repos=await paginated(url=>getJson(url,{headers:h}),"https://api.github.com/user/repos?per_page=100&affiliation=owner,organization_member,collaborator&sort=pushed");
    const visible=new Map(repos.items.filter(r=>typeof r.full_name==="string"&&canonical.has(r.full_name.toLowerCase())).map(r=>[r.full_name.toLowerCase(),r]));
    const list=[...visible.values()].filter(r=>!r.archived);
    const missing=canonical.size-visible.size;
    const rows=await boundedMap(list,6,async r=>{
      const [run,al]=await Promise.all([
        getJson(`https://api.github.com/repos/${r.full_name}/actions/runs?per_page=1&branch=${encodeURIComponent(r.default_branch)}&status=completed`,{headers:h}).catch(()=>null),
        paginated(url=>getJson(url,{headers:h}),`https://api.github.com/repos/${r.full_name}/dependabot/alerts?state=open&per_page=100`)
      ]);
      const last=run?.body?.workflow_runs?.[0];
      const alerts=[...new Map(al.items.filter(a=>Number.isSafeInteger(a.number)).map(a=>[a.number,a])).values()];
      const complete=al.complete,more=!al.complete;
      const issues=alerts.filter(a=>Number.isSafeInteger(a.number)&&a.number>0&&["critical","high","medium","low"].includes(a.security_advisory?.severity)&&Number.isFinite(Date.parse(a.created_at))).map(a=>({repo:r.full_name as string,number:a.number,severity:a.security_advisory.severity,packageName:String(a.dependency?.package?.name??"Not reported").slice(0,120),createdAt:a.created_at,url:`https://github.com/${r.full_name}/security/dependabot/${a.number}`}));
      return { name:r.full_name as string, failing:last?.conclusion==="failure"&&Date.now()-new Date(last.created_at).getTime()<14*864e5, alertCoverage:al.pages>0, ciCoverage:run?.res.ok===true&&Array.isArray(run.body?.workflow_runs), truncated:!complete||more,issues, crit:alerts.filter(a=>a.security_advisory?.severity==="critical").length,high:alerts.filter(a=>a.security_advisory?.severity==="high").length,medium:alerts.filter(a=>a.security_advisory?.severity==="medium").length,low:alerts.filter(a=>a.security_advisory?.severity==="low").length };
    });
    const failing = rows.filter((r) => r.failing);
    const crit=rows.reduce((n,r)=>n+r.crit,0),high=rows.reduce((n,r)=>n+r.high,0),covered=rows.filter(r=>r.alertCoverage).length,ciCovered=rows.filter(r=>r.ciCoverage).length,partial=!repos.complete||missing>0||covered<rows.length||ciCovered<rows.length||rows.some(r=>r.truncated);
    return {
      status: (failing.length || crit || partial ? "warn" : "ok") as Status,
      summary: `${failing.length} observed failing CI · ${covered?crit+" critical / "+high+" high alerts":"alerts unavailable"} · ${covered}/${rows.length} checked repos returned alerts${partial?" (partial scope)":""} · ${canonical.size} canonical repositories · ${missing} not returned by token`,
      securityIssues:rows.flatMap(r=>r.issues).sort((a,b)=>["critical","high","medium","low"].indexOf(a.severity)-["critical","high","medium","low"].indexOf(b.severity)).slice(0,1000),
      metrics: [
        { label: "Repos checked", value: rows.length },
        {label:"Canonical repos",value:canonical.size},{label:"Canonical repos not returned",value:missing},{label:"Archived repos (excluded)",value:visible.size-list.length},{label:"Repository pagination complete",value:repos.complete?"Yes":"No"},{label:"Repos with complete alert pagination",value:rows.filter(r=>!r.truncated).length},{label:"Individual alert records omitted by display cap",value:Math.max(0,rows.flatMap(r=>r.issues).length-1000)},
        { label: "Open issues & pull requests (checked repos)", value: list.reduce((n,r)=>n+(Number.isFinite(r.open_issues_count)?r.open_issues_count:0),0) },
        { label: "Checked repos pushed in last 7 days", value: list.filter(r=>Number.isFinite(Date.parse(r.pushed_at))&&Date.now()-Date.parse(r.pushed_at)<=7*864e5).length },
        { label: "Checked private repos", value: list.filter(r=>r.private===true).length },
        { label: "Failing CI (default branch)", value: failing.length ? failing.slice(0, 6).map((r) => r.name.split("/")[1]).join(", ") : "none" },
        {label:"Repos with alert response",value:covered}, {label:"Repos with CI response",value:ciCovered}, {label:"Alert responses incomplete / capped",value:rows.filter(r=>r.truncated).length},
        ...(covered?[{label:"Critical Dependabot alerts",value:crit},{label:"High Dependabot alerts",value:high},{label:"Medium Dependabot alerts",value:rows.reduce((n,r)=>n+r.medium,0)},{label:"Low Dependabot alerts",value:rows.reduce((n,r)=>n+r.low,0)}]:[]),
        ...rows.filter(r=>r.alertCoverage&&(r.crit||r.high||r.medium||r.low)).map(r=>({label:"Security · "+r.name,value:`${r.crit} critical · ${r.high} high · ${r.medium} medium · ${r.low} low${r.truncated?" · capped":""}`})),
      ],
    };
  });
}

export function vercel() {
  return run({ id: "vercel", name: "Vercel deployments", group: "Hosting" }, ["MONITOR_VERCEL_TOKEN"], async () => {
    const h = { authorization: `Bearer ${process.env.MONITOR_VERCEL_TOKEN}` };
    const team = process.env.MONITOR_VERCEL_TEAM ? `&teamId=${process.env.MONITOR_VERCEL_TEAM}` : "";
    const { res, body } = await getJson(`https://api.vercel.com/v9/projects?limit=100${team}`, { headers: h });
    if (!res.ok) return bad(res.status, "Projects");
    // Parked on purpose (paused, or blocked by the daily deploy limit): not shown as problems.
    const IGNORE = new Set((process.env.MONITOR_VERCEL_IGNORE ?? "ewaste,josh-hub,joshhub,josh-hub-96no").split(",").map((x) => x.trim()));
    const projects: any[] = (body.projects ?? []).filter((p: any) => !IGNORE.has(p.name) && !p.paused);
    const prod = projects.map((p) => ({ name: p.name as string, state: p.targets?.production?.readyState as string | undefined, paused: Boolean(p.paused) }));
    const failing = prod.filter((p) => p.state === "ERROR");
    const blocked = prod.filter((p) => p.state === "BLOCKED");
    return {
      status: (failing.length ? "warn" : "ok") as Status,
      summary: `${projects.length} monitored projects · ${failing.length} failing prod · ${blocked.length} blocked`,
      fleetEvidence:(Array.isArray(body.projects)?body.projects:[]).flatMap((p:any)=>typeof p.id==="string"&&typeof p.name==="string"?[{id:p.id.slice(0,180),name:p.name.slice(0,180),state:p.paused===true?"paused":({READY:"ready",ERROR:"error",BLOCKED:"blocked"} as Record<string,string>)[p.targets?.production?.readyState]??"unknown"}]:[]),
      metrics: [
        { label: "Projects", value: projects.length },
        { label: "Live (READY)", value: prod.filter((p) => p.state === "READY").length },
        { label: "Failed / cancelled", value: failing.length ? failing.slice(0, 6).map((p) => p.name).join(", ") : "none" },
        { label: "Blocked / queued", value: blocked.length ? blocked.slice(0, 6).map((p) => p.name).join(", ") : "none" },
        { label: "Paused (all returned projects)", value: (body.projects??[]).filter((p:any)=>p.paused===true).length },
        { label: "Production state unknown (monitored projects)", value: prod.filter(p=>!p.state).length },
        { label: "Returned projects before exclusions", value: (body.projects??[]).length },
      ],
    };
  });
}

/* ---------------- Personal (private panel): Strava, Withings ---------------- */

export function strava() {
  return run({ id: "strava", name: "Strava (last 7 days)", group: "Personal" }, ["STRAVA_CLIENT_ID", "STRAVA_CLIENT_SECRET", "STRAVA_REFRESH_TOKEN"], async () => {
    const tok = await getJson("https://www.strava.com/oauth/token", {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ client_id: process.env.STRAVA_CLIENT_ID!, client_secret: process.env.STRAVA_CLIENT_SECRET!, grant_type: "refresh_token", refresh_token: process.env.STRAVA_REFRESH_TOKEN! }),
    });
    if (!tok.body?.access_token) return bad(tok.res.status, "Token");
    const after = Math.floor(Date.now() / 1000) - 7 * 86400;
    const { res, body } = await getJson(`https://www.strava.com/api/v3/athlete/activities?after=${after}&per_page=100`, { headers: { authorization: `Bearer ${tok.body.access_token}` } });
    if (!res.ok) return bad(res.status, "Activities");
    const acts: any[] = Array.isArray(body) ? (body as any) : [];
    const km = acts.reduce((n, a) => n + (a.distance ?? 0), 0) / 1000;
    const mins = acts.reduce((n, a) => n + (a.moving_time ?? 0), 0) / 60;
    return { status: "ok" as Status, summary: `${acts.length} activities, ${km.toFixed(1)} km`, metrics: [{ label: "Activities", value: acts.length }, { label: "Distance", value: `${km.toFixed(1)} km` }, { label: "Moving time", value: `${Math.round(mins)} min` }] };
  });
}

export const rotated: Record<string, string> = {};

export function withings() {
  return run({ id: "withings", name: "Withings sleep mat", group: "Personal" }, ["WITHINGS_CLIENT_ID", "WITHINGS_CLIENT_SECRET", "WITHINGS_REFRESH_TOKEN"], async () => {
    const tok = await getJson("https://wbsapi.withings.net/v2/oauth2", {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ action: "requesttoken", client_id: process.env.WITHINGS_CLIENT_ID!, client_secret: process.env.WITHINGS_CLIENT_SECRET!, grant_type: "refresh_token", refresh_token: process.env.WITHINGS_REFRESH_TOKEN! }),
    });
    const access = tok.body?.body?.access_token;
    const nextRefresh = tok.body?.body?.refresh_token;
    if (nextRefresh && nextRefresh !== process.env.WITHINGS_REFRESH_TOKEN) rotated.WITHINGS_REFRESH_TOKEN = nextRefresh;
    if (!access) return bad(tok.res.status, `Token (status ${tok.body?.status})`);
    const ymd = (d: Date) => d.toISOString().slice(0, 10);
    const { res, body } = await getJson("https://wbsapi.withings.net/v2/sleep", {
      method: "POST",
      headers: { authorization: `Bearer ${access}`, "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ action: "getsummary", startdateymd: ymd(new Date(Date.now() - 14 * 864e5)), enddateymd: ymd(new Date()), data_fields: "total_sleep_time,sleep_score,hr_average,hr_min,rr_average,breathing_disturbances_intensity,durationtosleep,wakeupcount" }),
    });
    if (!res.ok || body.status !== 0) return bad(res.status, `Sleep (status ${body.status}${body.status === 403 || body.status === 401 ? ", scope?" : ""})`);
    const raw: any[] = [...(body.body?.series ?? [])];
    if (!raw.length) return { status: "warn" as Status, summary: "Mat has not synced in 14 days", metrics: [{ label: "Last night", value: "no data" }] };
    // Withings logs one record per sleep segment, so add the segments up for each night.
    const nights = new Map<string, { total: number; segs: number; best: any }>();
    for (const r of raw) {
      const n = nights.get(r.date) ?? { total: 0, segs: 0, best: null };
      const t = r.data?.total_sleep_time;
      if(typeof r.date!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(r.date)||typeof t!=="number"||!Number.isFinite(t)||t<0||t>86400)continue;
      n.total += t; n.segs += 1;
      if (!n.best || t > (n.best.data?.total_sleep_time ?? 0)) n.best = r;
      nights.set(r.date, n);
    }
    const dates = [...nights.keys()].sort();
    if(!dates.length)return {status:"warn" as Status,summary:"No valid sleep-mat measurement",metrics:[]};
    const series = dates.map((dte) => ({ date: dte, data: { ...(nights.get(dte)!.best.data ?? {}), total_sleep_time: nights.get(dte)!.total }, segs: nights.get(dte)!.segs }));
    const last: any = series[series.length - 1];
    const d = last.data ?? {};
    const hm = (sec?: number) => (sec == null ? "n/a" : `${Math.floor(sec / 3600)}h ${String(Math.round((sec % 3600) / 60)).padStart(2, "0")}m`);
    const avg = (f: string) => { const v = series.map((x) => x.data?.[f]).filter((n) => typeof n === "number"); return v.length ? v.reduce((p, n) => p + n, 0) / v.length : undefined; };
    const stale = Date.now() - new Date(last.date + "T12:00:00Z").getTime() > 3 * 864e5;
    return {
      status: (stale ? "warn" : "ok") as Status,
      summary: `Mat: ${hm(d.total_sleep_time)} on ${last.date}${stale ? " (not synced recently)" : ""}`,
      metrics: [
        { label: `Last night (${last.date})`, value: hm(d.total_sleep_time) },
        { label: "Sleep score", value: d.sleep_score ?? "n/a" },
        { label: "Heart rate avg / min", value: d.hr_average != null ? `${Math.round(d.hr_average)} / ${Math.round(d.hr_min)} bpm` : "n/a" },
        { label: "Breathing rate", value: d.rr_average != null ? `${d.rr_average.toFixed(1)} /min` : "n/a" },
        { label: "Breathing disturbances", value: d.breathing_disturbances_intensity ?? "n/a" },
        { label: "Time to fall asleep", value: d.durationtosleep != null ? `${Math.round(d.durationtosleep / 60)} min` : "n/a" },
        { label: "14-night avg sleep", value: hm(avg("total_sleep_time")) },
        { label: "Nights in last 14 days", value: series.length },
        {label:"Sleep mat nightly duration",value:series.length+" recorded dates",series:{label:"Withings sleep mat · nightly duration",unit:"h",kind:"daily",points:series.map(x=>({at:Date.parse(x.date+"T00:00:00Z"),n:x.data.total_sleep_time<=86400?x.data.total_sleep_time/3600:null}))}},
        { label: "Sleep segments last night", value: last.segs },
      ],
    };
  });
}

export function spotify() {
  return run({ id: "spotify", name: "Spotify (listening)", group: "Personal" }, ["SPOTIFY_CLIENT_ID", "SPOTIFY_CLIENT_SECRET", "SPOTIFY_REFRESH_TOKEN"], async () => {
    const basic = Buffer.from(`${process.env.SPOTIFY_CLIENT_ID}:${process.env.SPOTIFY_CLIENT_SECRET}`).toString("base64");
    const tok = await getJson("https://accounts.spotify.com/api/token", {
      method: "POST",
      headers: { authorization: `Basic ${basic}`, "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ grant_type: "refresh_token", refresh_token: process.env.SPOTIFY_REFRESH_TOKEN! }),
    });
    const access = tok.body?.access_token;
    if (tok.body?.refresh_token && tok.body.refresh_token !== process.env.SPOTIFY_REFRESH_TOKEN) rotated.SPOTIFY_REFRESH_TOKEN = tok.body.refresh_token;
    if (!access) return bad(tok.res.status, "Token");
    const h = { authorization: `Bearer ${access}` };
    const [recent, top] = await Promise.all([
      getJson("https://api.spotify.com/v1/me/player/recently-played?limit=50", { headers: h }),
      getJson("https://api.spotify.com/v1/me/top/artists?limit=3&time_range=short_term", { headers: h }),
    ]);
    if (recent.res.status === 403 && /premium/i.test(JSON.stringify(recent.body))) return { status: "warn" as Status, summary: "Connected, but Spotify needs Premium on the account for developer apps", metrics: [{ label: "Credentials", value: "valid" }, { label: "Blocked by", value: "Spotify Premium requirement" }] };
    if (!recent.res.ok) return bad(recent.res.status, "Recently played");
    const items: any[] = (recent.body as any).items ?? [];
    const dayAgo = Date.now() - 864e5;
    const last24 = items.filter((i) => new Date(i.played_at).getTime() > dayAgo).length;
    const last = items[0];
    const artists = ((top.body as any)?.items ?? []).map((a: any) => a.name).join(", ");
    return {
      status: "ok" as Status,
      summary: `${last24} tracks in the last 24 h`,
      metrics: [
        { label: "Tracks (last 24 h)", value: last24 },
        { label: "Last played", value: last ? `${last.track.name} – ${last.track.artists[0]?.name}` : "none" },
        { label: "Top artists (4 weeks)", value: artists || "n/a" },
      ],
    };
  });
}


/* ---------------- Money (private panel): PocketSmith ---------------- */

export function pocketSmith() {
  return run({ id: "pocketsmith", name: "Money (PocketSmith)", group: "Personal" }, ["POCKETSMITH_API_KEY"], async () => {
    const h = { "X-Developer-Key": process.env.POCKETSMITH_API_KEY!, accept: "application/json" };
    const base = "https://api.pocketsmith.com/v2";
    const me = await getJson(`${base}/me`, { headers: h });
    if (!me.res.ok || !me.body?.id) return bad(me.res.status, "Account");
    const uid = me.body.id;
    const ymd = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: "Australia/Sydney" }).format(d);
    const today = ymd(new Date());
    const [y, m, day] = today.split("-").map(Number);
    const monthStart = `${today.slice(0, 7)}-01`;
    const prev = new Date(Date.UTC(y, m - 2, 1));
    const prevStart = prev.toISOString().slice(0, 10);
    const prevDays = new Date(Date.UTC(y, m - 1, 0)).getUTCDate();
    const prevSamePoint = `${prevStart.slice(0, 7)}-${String(Math.min(day, prevDays)).padStart(2, "0")}`;

    const accts = await getJson(`${base}/users/${uid}/transaction_accounts`, { headers: h });
    if (!accts.res.ok) return bad(accts.res.status, "Accounts");
    const accounts: any[] = Array.isArray(accts.body) ? (accts.body as any) : [];

    // Every transaction from the start of last month, following PocketSmith's page links.
    const txs: any[] = [];
    let url: string | null = `${base}/users/${uid}/transactions?start_date=${prevStart}&end_date=${today}`;
    for (let i = 0; url && i < 25; i++) {
      const r = await fetch(url, { headers: h, cache: "no-store", signal: AbortSignal.timeout(TIMEOUT_MS) });
      if (!r.ok) return bad(r.status, "Transactions");
      const page = await r.json();
      if (Array.isArray(page)) txs.push(...page);
      url = /<([^>]+)>;\s*rel="next"/.exec(r.headers.get("link") ?? "")?.[1] ?? null;
    }

    const real = txs.filter((t) => !t.is_transfer && typeof t.amount === "number");
    const spend = (from: string, to: string) => real.filter((t) => t.date >= from && t.date <= to && t.amount < 0).reduce((n, t) => n - t.amount, 0);
    const income = (from: string, to: string) => real.filter((t) => t.date >= from && t.date <= to && t.amount > 0).reduce((n, t) => n + t.amount, 0);
    const spentNow = spend(monthStart, today);
    const spentPrev = spend(prevStart, prevSamePoint);
    const cats = new Map<string, number>();
    for (const t of real) if (t.date >= monthStart && t.amount < 0) {
      const c = t.category?.title ?? "Uncategorised";
      cats.set(c, (cats.get(c) ?? 0) - t.amount);
    }
    const top = [...cats.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3);
    const aud = (n: number) => `$${Math.round(n).toLocaleString("en-AU")}`;

    const latestTx = txs.map((t) => t.date).sort().pop();
    const balDates = accounts.map((a) => a.current_balance_date).filter(Boolean).sort();
    const staleDays = latestTx ? Math.floor((Date.parse(today) - Date.parse(latestTx)) / 864e5) : Infinity;
    const stale = staleDays > 7;
    const diff = spentPrev > 0 ? Math.round(((spentNow - spentPrev) / spentPrev) * 100) : null;

    return {
      status: (stale ? "warn" : "ok") as Status,
      summary: stale
        ? `No transactions for ${Number.isFinite(staleDays) ? staleDays + " days" : "this period"} - import a CSV or check bank feeds`
        : `${aud(spentNow)} spent this month${diff == null ? "" : ` (${diff >= 0 ? "+" : ""}${diff}% vs same point last month)`}`,
      metrics: [
        { label: "Spent this month", value: aud(spentNow) },
        { label: `Same point last month (to day ${day})`, value: aud(spentPrev) },
        { label: "Income this month", value: aud(income(monthStart, today)) },
        ...top.map(([c, v]) => ({ label: `Top: ${c}`, value: aud(v) })),
        ...accounts.slice(0, 5).map((a) => ({ label: a.name ?? "Account", value: typeof a.current_balance === "number" ? aud(a.current_balance) : "n/a" })),
        { label: "Latest transaction", value: latestTx ?? "none" },
        { label: "Oldest balance date", value: balDates[0] ?? "n/a" },
      ],
    };
  });
}

/* ---------------- Late-night activity (bedtime proxy), private ---------------- */

export function nightActivity() {
  return run({ id: "nightwork", name: "Late-night coding (bedtime proxy)", group: "Personal" }, ["MONITOR_GH_TOKEN"], async () => {
    const h = { authorization: `Bearer ${process.env.MONITOR_GH_TOKEN}`, accept: "application/vnd.github+json" };
    const me = await getJson("https://api.github.com/user", { headers: h });
    const login = (me.body as any)?.login;
    if (!login) return bad(me.res.status, "User");
    const pages = await Promise.all([1, 2, 3].map((n) => getJson(`https://api.github.com/users/${login}/events?per_page=100&page=${n}`, { headers: h })));
    const events: any[] = pages.flatMap((p) => (Array.isArray(p.body) ? (p.body as any) : [])).filter((e) => e.type === "PushEvent");
    const fmt = new Intl.DateTimeFormat("en-AU", { timeZone: "Australia/Sydney", hour: "numeric", minute: "2-digit", hour12: false, day: "2-digit", month: "2-digit", year: "numeric" });
    const parts = (iso: string) => Object.fromEntries(fmt.formatToParts(new Date(iso)).map((x) => [x.type, x.value]));
    const rows = events.map((e) => { const q = parts(e.created_at); return { day: `${q.year}-${q.month}-${q.day}`, hour: Number(q.hour) % 24, min: Number(q.minute), at: e.created_at as string }; });
    const cutoff = Date.now() - 14 * 864e5;
    const recent = rows.filter((r) => new Date(r.at).getTime() > cutoff);
    const late = recent.filter((r) => r.hour >= 22 || r.hour < 4);
    const byDay = new Map<string, number>();
    for (const r of recent) { const mins = (r.hour < 4 ? r.hour + 24 : r.hour) * 60 + r.min; if (r.hour >= 12 || r.hour < 4) byDay.set(r.day, Math.max(byDay.get(r.day) ?? 0, mins)); }
    const lastNights = [...byDay.entries()].sort().slice(-5).map(([d, m]) => `${d.slice(5)} ${String(Math.floor(m / 60) % 24).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`);
    const pct = recent.length ? Math.round((late.length / recent.length) * 100) : 0;
    return {
      status: "ok" as Status,
      summary: `${pct}% of pushes after 10pm (last 14 days, ${recent.length} pushes)`,
      metrics: [
        { label: "Pushes after 10pm (14 d)", value: `${pct}%`, pct },
        { label: "Latest push each evening", value: lastNights.join(" · ") || "no data" },
        { label: "Pushes analysed", value: recent.length },
        { label: "Distinct days with pushes (14 d)", value: new Set(recent.map(r=>r.day)).size },
        { label: "Distinct clock hours with pushes (not hours worked)", value: new Set(recent.map(r=>r.day+":"+r.hour)).size },
      ],
    };
  });
}

/* ---------------- Local job market (Adzuna), cached ~24 h to stay inside the free 1,500 calls/month ---------------- */

export function adzuna() {
  return run({ id: "adzuna", name: "Dubbo job market (Adzuna)", group: "Environment" }, ["ADZUNA_APP_ID", "ADZUNA_APP_KEY"], async () => {
    const prev = await getJson("https://joshualparris.github.io/josh-monitor/data.json");
    const old = ((prev.body as any)?.results ?? []).find((r: any) => r.id === "adzuna" && r.status === "ok");
    const at = old?.metrics?.find((m: any) => m.label === "Updated")?.value;
    if (old && at && Date.now() - new Date(String(at)).getTime() < 23 * 3600e3) return { status: "ok" as Status, summary: old.summary, metrics: old.metrics };
    const base = `https://api.adzuna.com/v1/api/jobs/au/search/1?app_id=${process.env.ADZUNA_APP_ID}&app_key=${process.env.ADZUNA_APP_KEY}&results_per_page=1`;
    const [dubbo, it, au] = await Promise.all([getJson(`${base}&where=Dubbo&distance=50`), getJson(`${base}&where=Dubbo&distance=50&category=it-jobs`), getJson(base)]);
    if (!dubbo.res.ok) return bad(dubbo.res.status, "Adzuna");
    const d: any = dubbo.body, i: any = it.body, a: any = au.body;
    const k = (n?: number) => (n == null ? "n/a" : `$${Math.round(n / 1000)}k`);
    return {
      status: "ok" as Status,
      summary: `${d.count} jobs advertised within 50 km of Dubbo`,
      metrics: [
        { label: "Jobs within 50 km of Dubbo", value: d.count },
        { label: "Average advertised salary (Dubbo area)", value: k(d.mean) },
        { label: "IT jobs near Dubbo", value: i?.count ?? "n/a" },
        { label: "Jobs advertised Australia-wide", value: a?.count ?? "n/a" },
        { label: "Updated", value: new Date().toISOString() },
      ],
    };
  });
}

/** Cards that need a paid plan or are on hold. Probe code is kept; remove an id from here to bring it back. */


export async function runAll(): Promise<ProbeResult[]> {
  return await runAllProbes();
}

const disabledProbe=(id:string,name:string,group:ProbeResult["group"]):Promise<ProbeResult>=>Promise.resolve({id,name,group,status:"unconfigured",state:"disabled",summary:"Monitoring intentionally disabled",metrics:[],ms:0});

async function runAllProbes(): Promise<ProbeResult[]> {
  const [cards, feeds, ...rest] = await Promise.all([
    import("./profile_cards").then((m) => m.profileCards()),
    import("./repo_feeds").then((m) => m.repoFeeds()),
    import("./inkbird").then(m=>m.inkbird()),
    action1(), github(), vercel(), disabledProbe("strava","Strava (last 7 days)","Personal"), withings(), disabledProbe("spotify","Spotify (listening)","Personal"), pocketSmith(), nightActivity(), adzuna(), healthPipeline(), bushfire(), airQuality(), weather(), waterNsw(), openRouter(), disabledProbe("deepseek","DeepSeek","AI"), groqPool(),
    elevenLabs(), cartesia(), disabledProbe("streetview","Google Street View","Maps"), mapillary(), cloudflare(),
  ]);
  return [...cards, ...feeds, ...rest];
}
