/* Cards fed by the other dashboards. All go in the passcode panel (personal data).
   - Josh.AI (JoshDashboard) publishes app/data.json: a historical export, last updated 16 Apr 2026.
   - JoshDashboard2 (private repo) publishes processed/*.json summaries.
   - AvancePD exposes /api/health. */
import type { ProbeResult, Metric, Status } from "./providers";

const get = async (url: string, headers: Record<string, string> = {}) => {
  const r = await fetch(url, { headers, signal: AbortSignal.timeout(15000) });
  if (!r.ok) throw new Error(`HTTP ${r.status} for ${url.split("/").slice(2, 4).join("/")}`);
  return r.json() as Promise<any>;
};
const n = (x: number) => Number(x).toLocaleString("en-AU");
const last = <T,>(a: T[] | undefined) => (a && a.length ? a[a.length - 1] : undefined);
const top = (o: Record<string, number>) => Object.entries(o).sort((a, b) => b[1] - a[1])[0];

async function card(id: string, name: string, group: ProbeResult["group"], fn: () => Promise<{ summary: string; metrics: Metric[]; status?: Status }>): Promise<ProbeResult> {
  const t = Date.now();
  try { const o = await fn(); return { id, name, group, status: o.status ?? "ok", summary: o.summary, metrics: o.metrics, ms: Date.now() - t }; }
  catch (e: any) { return { id, name, group, status: "down", summary: "Unreachable", metrics: [], error: String(e?.message ?? e), ms: Date.now() - t }; }
}

const JOSHAI = "https://josh-dashboard-black.vercel.app/app/data.json";

export async function profileCards(): Promise<ProbeResult[]> {
  let d: any = null;
  const dataP = get(JOSHAI).then((x) => (d = x));
  const settled = await Promise.allSettled([dataP]);
  const fail = settled[0].status === "rejected" ? String((settled[0] as any).reason?.message ?? "fetch failed") : "";
  const src = "Josh.AI historical export (last updated 16 Apr 2026, not live)";

  const viewing = card("ja-viewing", "Viewing & AI use (Josh.AI)", "Personal", async () => {
    if (!d) throw new Error(fail);
    const ch = d.top_channels?.[0], tc = top(d.chatgpt_topic_counts ?? {}), cat = top(d.category_counts ?? {});
    const yt = last(d.yearly_yt), gp = last(d.chatgpt_yearly);
    return {
      summary: `${n(d.total_videos)} videos watched, ${n(d.chatgpt_total)} ChatGPT chats (${src})`,
      metrics: [
        { label: "Videos watched (all time)", value: n(d.total_videos) },
        { label: "Searches", value: n(d.total_searches) },
        { label: `YouTube ${yt?.year}`, value: n(yt?.count ?? 0) },
        { label: "Top channel", value: `${ch?.channel} (${n(ch?.count)})` },
        { label: "Top artist", value: `${d.top_artists?.[0]?.artist} (${n(d.top_artists?.[0]?.count)})` },
        { label: "Biggest category", value: `${cat?.[0]} (${n(cat?.[1])})` },
        { label: "Viewing sessions", value: `${n(d.sessions?.total)}, avg ${d.sessions?.avg_videos} videos / ${d.sessions?.avg_duration_min} min` },
        { label: "ChatGPT conversations", value: n(d.chatgpt_total) },
        { label: `ChatGPT ${gp?.year}`, value: n(gp?.count ?? 0) },
        { label: "Top ChatGPT topic", value: `${tc?.[0]} (${n(tc?.[1])})` },
        { label: "Source", value: src },
      ],
    };
  });

  const body = card("ja-body", "Fitness, weight & sleep history (Josh.AI)", "Personal", async () => {
    if (!d) throw new Error(fail);
    const w = last<{ month: string; weight: number }>(d.monthly_weight), s = last<{ year: number; avg_steps: number }>(d.yearly_avg_steps);
    const best = [...(d.sleep_by_dow ?? [])].sort((a: any, b: any) => b.avg_hours - a.avg_hours)[0];
    const under = Math.round((d.sleep_app_under6 / d.sleep_app_total) * 100), opt = Math.round((d.sleep_app_optimal / d.sleep_app_total) * 100);
    return {
      summary: `${n(d.sleep_app_total)} nights tracked, avg ${d.sleep_app_avg} h; ${n(d.total_fit_days)} fitness days (${src})`,
      metrics: [
        { label: "Nights tracked (Sleep as Android)", value: n(d.sleep_app_total) },
        { label: "Average sleep", value: `${d.sleep_app_avg} h` },
        { label: "Nights under 6 h", value: `${n(d.sleep_app_under6)} (${under}%)`, pct: under },
        { label: "Nights 7-9 h (optimal)", value: `${n(d.sleep_app_optimal)} (${opt}%)`, pct: opt },
        { label: "Nights over 9 h", value: n(d.sleep_app_over9) },
        { label: "Deep sleep share", value: `${d.sleep_deep_avg_pct}%` },
        { label: "Longest-sleeping weekday", value: best ? `${best.day} (${best.avg_hours} h)` : "-" },
        { label: "Fitness days tracked", value: n(d.total_fit_days) },
        { label: `Average steps ${s?.year}`, value: n(s?.avg_steps ?? 0) },
        { label: `Weight (${w?.month})`, value: `${w?.weight} kg` },
        {label:"Monthly weight history",value:"Historical Josh.AI export",series:{label:"Weight · Josh.AI monthly",unit:"kg",kind:"monthly",points:[...new Map((Array.isArray(d.monthly_weight)?d.monthly_weight:[]).filter((x:any)=>typeof x.month==="string"&&/^\d{4}-(0[1-9]|1[0-2])$/.test(x.month)&&typeof x.weight==="number"&&x.weight>0&&x.weight<=500).map((x:any)=>[x.month,{at:Date.parse(x.month+"-01T00:00:00Z"),n:x.weight}])).values()].sort((a:any,b:any)=>a.at-b.at) as {at:number;n:number}[]}},
        { label: "Source", value: src },
      ],
    };
  });

  const estate = card("jd2-estate", "Data estate (JoshDashboard2)", "Personal", async () => {
    const tok = process.env.MONITOR_GH_TOKEN;
    if (!tok) throw new Error("MONITOR_GH_TOKEN not set");
    const h = { authorization: `Bearer ${tok}`, accept: "application/vnd.github.raw+json" };
    const base = "https://api.github.com/repos/joshualparris/JoshDashboard2/contents/processed/";
    const [sum, health] = await Promise.all([get(base + "dashboard_summary.json", h), get(base + "source_health.json", h)]);
    const bad = (health as any[]).filter((x) => x.status !== "healthy");
    const rc = sum.recent_top_categories?.[0];
    return {
      status: bad.length ? ("warn" as Status) : ("ok" as Status),
      summary: `${n(sum.total_activity_rows)} activity rows, ${n(sum.total_documents)} documents, ${sum.source_count} sources` + (bad.length ? `; ${bad.length} source(s) partial` : ""),
      metrics: [
        { label: "Activity rows", value: n(sum.total_activity_rows) },
        { label: "Documents", value: n(sum.total_documents) },
        { label: "Data completeness", value: `${sum.data_completeness}/100`, pct: sum.data_completeness },
        { label: "Diversity score", value: `${sum.diversity_score}/100`, pct: sum.diversity_score },
        { label: "Dominance score", value: `${sum.dominance_score}/100`, pct: sum.dominance_score },
        { label: "Largest source", value: `${sum.largest_source_by_volume} (${sum.largest_source_share}%)` },
        { label: "Most active day", value: String(sum.most_active_day) },
        { label: "Recent top category", value: rc ? `${rc.category} (${Math.round(rc.share * 100)}%)` : "-" },
        { label: "Sources partial/missing", value: bad.length ? bad.map((x: any) => x.name).join(", ") : "none" },
        { label: "Missing", value: (sum.missing_sources ?? []).join(", ") || "none" },
      ],
    };
  });

  const avance = card("avancepd", "AvancePD coach API", "Hosting", async () => {
    const j = await get("https://avance-pd.vercel.app/api/health");
    return {
      status: j.ok ? ("ok" as Status) : ("down" as Status),
      summary: j.ok ? `Coach API up (${j.model})` : "Coach API reports a problem",
      metrics: [
        { label: "Service", value: String(j.service) },
        { label: "Groq key", value: j.hasGroqKey ? "present" : "missing" },
        { label: "Health reminder email", value: j.hasHealthReminderEmail ? "configured" : "not configured" },
        { label: "Model", value: String(j.model) },
      ],
    };
  });

  return Promise.all([viewing, body, estate, avance]);
}
