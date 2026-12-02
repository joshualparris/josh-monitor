/**
 * Server-only monitoring probes. Each probe reads its credential from the
 * environment (never from the client), makes one or two cheap read-only calls
 * and returns a normalised result. Secrets never leave this module.
 */

export type Status = "ok" | "warn" | "down" | "unconfigured";

export interface Metric {
  label: string;
  value: string | number;
  /** optional 0-100 for a progress bar */
  pct?: number;
}

export interface ProbeResult {
  id: string;
  name: string;
  group: "Fleet" | "AI" | "Voice" | "Maps" | "Edge" | "Environment";
  status: Status;
  summary: string;
  metrics: Metric[];
  ms: number;
  error?: string;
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
    return { ...meta, ...out, ms: Date.now() - t0 };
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
    const items: any[] = eps.body?.items ?? [];
    const total = items.length;
    const online = items.filter((e) => String(e.status ?? "").toLowerCase() === "connected").length;
    const reboot = items.filter((e) => String(e.reboot_required ?? "").toLowerCase() === "yes").length;
    const needsUpdates = items.filter((e) => /missing|pending|available/i.test(String(e.update_status ?? ""))).length;
    const vulns: any[] = vuln?.res.ok ? vuln.body?.items ?? [] : [];
    const critical = vulns.filter((v) => Number(v.cvss_score) >= 9).length;
    const kev = vulns.filter((v) => String(v.cisa_kev).toLowerCase() === "yes").length;
    const metrics: Metric[] = [
      { label: "Endpoints", value: total },
      { label: "Online", value: `${online}/${total}`, pct: total ? (online / total) * 100 : 0 },
      { label: "Reboot required", value: reboot },
      { label: "Endpoints needing updates", value: needsUpdates },
    ];
    if (vuln?.res.ok) {
      const n = Number(vuln.body?.total_items ?? vulns.length);
      metrics.push({ label: "Known CVEs", value: n }, { label: "Critical (CVSS 9+)", value: critical }, { label: "CISA KEV", value: kev });
    }
    const status: Status = !eps.res.ok ? "down" : critical > 0 || kev > 0 || needsUpdates > 0 ? "warn" : "ok";
    return { status, summary: `${orgs.body.items[0].name}: ${online}/${total} endpoints online`, metrics };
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
        { label: "Temperature", value: `${c.temperature_2m}°C` },
        { label: "Feels like", value: `${c.apparent_temperature}°C` },
        { label: "Today high / low", value: `${max}° / ${body.daily?.temperature_2m_min?.[0]}°` },
        { label: "Humidity", value: `${c.relative_humidity_2m}%`, pct: c.relative_humidity_2m },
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
      pct: r.pct,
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
        { label: "Used", value: `$${used.toFixed(2)}`, pct: total ? (used / total) * 100 : 0 },
        { label: "Remaining", value: `$${left.toFixed(2)}` },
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
    if (zones?.res.ok) metrics.push({ label: "Zones", value: zones.body.result?.length ?? 0 });
    if (accounts?.res.ok) metrics.push({ label: "Accounts", value: accounts.body.result?.length ?? 0 });
    return { status: v.body.result?.status === "active" ? "ok" : "warn", summary: "Token active", metrics };
  });
}

export async function runAll(): Promise<ProbeResult[]> {
  return Promise.all([
    action1(), weather(), waterNsw(), openRouter(), deepSeek(), groqPool(),
    elevenLabs(), cartesia(), streetView(), mapillary(), cloudflare(),
  ]);
}
