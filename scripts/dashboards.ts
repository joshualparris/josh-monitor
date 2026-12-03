/* Dashboard of dashboards: every dashboard/app Josh has built, with a live check and a link.
   Entry: [category, name, website url | null, repo "owner/name" | null, link-only url | null]
   - website url is fetched (up / locked / down); repo is looked up on GitHub (last push, archived, missing);
   - link-only is shown as a link but not probed (e.g. a folder inside a repo already probed). */
type E = [string, string, string | null, string | null, string | null];
const GH = "https://github.com/";
const P = "Parris-Tech-Services/", J = "joshualparris/";
const E_: E[] = [
  ["Personal & life", "JoshHub (Living OS)", null, P + "JoshHub", null],
  ["Personal & life", "JoshHub (original)", null, J + "JoshHub", null],
  ["Personal & life", "JoshHub Local", null, P + "JoshHub-Local", null],
  ["Personal & life", "Josh.AI Personal Intelligence Dashboard", "https://josh-dashboard-black.vercel.app/app/dashboard.html", P + "JoshDashboard", null],
  ["Personal & life", "JoshDashboard 2", null, J + "JoshDashboard2", null],
  ["Personal & life", "JoshDashboard 3 (code-quality audit)", null, P + "JoshDashboard3", null],
  ["Personal & life", "JoshDashboard 4 (security & plugins)", null, J + "JoshDashboard4", null],
  ["Personal & life", "LifeHub Dashboard", null, P + "lifehubdashboard", null],
  ["Personal & life", "LifeHub (original, now an RPG)", null, P + "LifeHub", null],
  ["Personal & life", "Parris Life Dashboard", null, P + "Parris-Life-Dashboard", null],
  ["Personal & life", "JoshHub Apps catalogue", "https://josh-hub-96no.vercel.app/apps", null, null],
  ["Personal & life", "JoshMemory Deployments", "https://joshualparris.github.io/JoshMemory/deployments.html", J + "JoshMemory", null],
  ["Data & productivity", "Trace (Personal Analytics Studio)", null, P + "Trace", null],
  ["Data & productivity", "JoshPlatform", null, P + "JoshPlatform", null],
  ["Data & productivity", "Waypoint", null, P + "Waypoint", null],
  ["Data & productivity", "ClearCore", null, P + "ClearCore", null],
  ["Data & productivity", "Realms Atlas", null, J + "realms-atlas", null],
  ["Data & productivity", "MSPQuest / JoshHub", null, P + "MSPQuest-JoshHub", null],
  ["Data & productivity", "JoshProfile (original dashboard, succeeded by Trace)", "https://josh-dashboard-black.vercel.app/app/dashboard.html", P + "JoshDashboard", null],
  ["Data & productivity", "Trace Personal History (Vercel project)", "https://trace-personal-history.vercel.app/", P + "Trace", null],
  ["Data & productivity", "ChatGPT History Browser (local Streamlit + SQLite)", null, P + "ChatGPT-History-Browser", null],
  ["Data & productivity", "Josh's Drive Map v5 (canonical)", null, null, "https://drive.google.com/file/d/1my1rUiVf678-5d8fLk02o9xGxll8gnTH/view"],
  ["Data & productivity", "Josh's Drive Map v3", null, null, "https://drive.google.com/file/d/10L--84tA0z_cFy3JumtZkewO6468vNpY/view"],
  ["Data & productivity", "Josh HTML Website Archive (master index)", null, null, "https://drive.google.com/file/d/1Ibm0bpjNvg3Vb3WhGcR_35hdOwpfgfIg/view"],
  ["Data & productivity", "Google Chat Operational Archive (HTML)", null, null, "https://drive.google.com/file/d/1iKiM5Vwq2gPTgO0pzO8wEl-W9iQR6nFH/view"],
  ["Health & wellbeing", "HealthLens", "https://health-lens-rust.vercel.app/", P + "HealthLens", null],
  ["Health & wellbeing", "JoshHealth", null, P + "JoshHealth", null],
  ["Health & wellbeing", "Earlier Sleep", "https://earlier-sleep.vercel.app/", P + "JoshHealth", null],
  ["Health & wellbeing", "Compline Sleep", "https://compline-sleep.vercel.app/", null, null],
  ["Health & wellbeing", "Inkbird Bedroom Climate", "https://parris-tech-services.github.io/DadlanControlCentre/live/inkbird/", P + "DadlanControlCentre", null],
  ["Health & wellbeing", "JoshHealth HRV Dashboard", null, null, GH + P + "JoshHealth/blob/main/src/components/HrvDashboard.jsx"],
  ["Health & wellbeing", "JoshHealth Supabase Dashboard", null, null, GH + P + "JoshHealth/blob/main/src/components/SupabaseDashboard.jsx"],
  ["Health & wellbeing", "Health Data Manager", null, P + "Health-Data-Manager", null],
  ["Health & wellbeing", "Sleepy", null, J + "Sleepy", null],
  ["Health & wellbeing", "HeartCalm", null, P + "HeartCalm", null],
  ["Health & wellbeing", "Gentle Movement", null, P + "GentleMovement", null],
  ["Health & wellbeing", "Cold & Flu App", null, P + "ColdFluApp", null],
  ["Health & wellbeing", "FaithHub", null, P + "FaithHub", null],
  ["Health & wellbeing", "HealthLens 60-day dashboard (private HTML)", null, null, null],
  ["Health & wellbeing", "Health Connect Deep Analysis (HTML)", null, null, "https://drive.google.com/file/d/1MiXFCDJY-dOb5Y8xuIGyG8Ct4j2RtOjy/view"],
  ["Finance & household", "Parris Family Financial Dashboard", "https://parris-finance-insights-private.vercel.app/", null, null],
  ["Finance & household", "Parris Budget App", "https://parris-budget-app-delta.vercel.app/dashboard", P + "ParrisBudgetApp", null],
  ["Finance & household", "Financial Archive", "https://parris-budget-app-delta.vercel.app/finance-archive", null, null],
  ["Finance & household", "Parris Dubbo Mover (+ property comparison)", null, P + "pdm-parris-dubbo-mover", null],
  ["Finance & household", "UPA Financial Atlas", "https://upa-financial-atlas.vercel.app/", null, null],
  ["IT, infrastructure & AI", "DadLAN Control Centre", null, P + "DadlanControlCentre", null],
  ["IT, infrastructure & AI", "ForgeGrid Coordinator", null, P + "ForgeGrid", null],
  ["IT, infrastructure & AI", "ForgeGrid Compute Monitor", null, null, GH + P + "ForgeGrid/tree/main/scripts/compute-monitor"],
  ["IT, infrastructure & AI", "AutoPatch Cloud", "https://autopatch-cloud-enrolment.parris-neathaustralia.workers.dev/dashboard", null, null],
  ["IT, infrastructure & AI", "AutoPatch AI", null, null, GH + J + "JoshDashboard4/tree/main/security/autopatch-ai"],
  ["IT, infrastructure & AI", "AntiSlop Quality Dashboard", null, P + "AntiSlop", null],
  ["IT, infrastructure & AI", "Plugin Mission Control", "https://plugin-mission-control.vercel.app/", J + "JoshDashboard4", null],
  ["IT, infrastructure & AI", "Josh Monitor (this page)", "https://joshualparris.github.io/josh-monitor/", J + "josh-monitor", null],
  ["IT, infrastructure & AI", "FurMark GPU History", null, P + "furmark-history", null],
  ["IT, infrastructure & AI", "LLM Accountability GUI", null, P + "LLMAccountability", null],
  ["IT, infrastructure & AI", "DadLAN Local Qwen (local only)", null, null, null],
  ["Business & education", "AssetFlow E-waste Dashboard", "https://dubbo-ewaste-app.vercel.app/dashboard", J + "DubboEwaste", null],
  ["Business & education", "Repair Cafe Volunteer Hub", "https://dubbo-ewaste-app.vercel.app/repair-cafe-volunteers/", null, null],
  ["Business & education", "Repair Cafe Contacts", "https://dubbo-ewaste-app.vercel.app/repair-cafe-volunteers/contacts", null, null],
  ["Business & education", "AvancePD Dashboard", null, P + "AvancePD", null],
  ["Business & education", "DCS Companion", null, P + "DCSCompanion", null],
  ["Business & education", "DCS Professional Development", null, P + "DCSProfessionalDevelopment", null],
  ["Business & education", "DCS Prep Hub", "https://dcs-prep.vercel.app/", null, null],
  ["Business & education", "KaseyaFieldOps", null, P + "KaseyaFieldOps", null],
  ["Business & education", "WorkPlanner", null, P + "WorkPlanner", null],
  ["Business & education", "WorkApp", null, P + "WorkApp", null],
  ["Health & wellbeing", "Costochondritis, Gluten, Dairy & Pain Flares (research site)", null, null, null],
  ["Health & wellbeing", "Daily Management Plan", null, null, null],
  ["Health & wellbeing", "Diet & Chest-Wall Pain Evidence Review", null, null, null],
  ["Health & wellbeing", "Integrated Daily Treatment Map", null, null, null],
  ["Gaming & creative", "ElodinDeepLore Canon Dossier", null, null, null],
  ["Gaming & creative", "ElodinDeepLore Corrected Landing Page", null, null, null],
  ["Gaming & creative", "Royal Court Crawler Ledger", null, null, null],
  ["Data & productivity", "Trace JoshProfile snapshot (trace.profile.v1 JSON)", null, null, null],
  ["IT, infrastructure & AI", "DadLAN Subnet Lab (Render static)", "https://dadlan-subnet-lab.onrender.com", P + "DadlanControlCentre", null],
  ["Personal & life", "JoshHub backup (Render, free web service)", null, null, "https://joshhub-backup.onrender.com"],
  ["Business & education", "AssetFlow backup (Render, free web service)", null, null, "https://assetflow-backup.onrender.com"],
  ["Finance & household", "Parris Dubbo Mover app (Render, free web service)", null, null, "https://parrisdubbomoverapp-main.onrender.com"],
  ["Gaming & creative", "JoshRS Bot Fleet Dashboard", null, P + "JoshRS", null],
  ["Gaming & creative", "Repository Town Driving Dashboard", "https://parris-tech-services.github.io/Repository-town/", J + "JoshMemory", null],
  ["Gaming & creative", "Campaign Copilot", null, P + "campaign-copilot", null],
  ["Gaming & creative", "Republic of Parristan Administration", "https://republic-of-parristan-gazette.joshualparris.chatgpt.site/administration", null, null],
  ["Gaming & creative", "Parristan Intranet", "https://parristan-intranet.joshualparris.chatgpt.site/", null, null],
  ["Gaming & creative", "Alfie's D&D / Three-Layer RPG continuity", "https://3layers-puce.vercel.app/", P + "alfie", null],
];

// Private repos whose "homepage" setting points at a Pages address that does not exist (Pages needs a paid plan for private repos).
const NO_SITE = new Set([P + "JoshHub-Local", P + "Parris-Life-Dashboard", J + "realms-atlas", J + "Sleepy"]);

// Evidence notes (checked 2026-12-03). Shown in front of the live-check text.
const NOTES: Record<string, string> = {
  "JoshHub backup (Render, free web service)": "Render service joshhub-backup (not suspended); free tier sleeps when idle, so not probed",
  "AssetFlow backup (Render, free web service)": "Render service assetflow-backup; free tier sleeps when idle, so not probed",
  "Parris Dubbo Mover app (Render, free web service)": "Render service ParrisDubboMoverApp-Main; free tier sleeps when idle, so not probed",
  "DadLAN Subnet Lab (Render static)": "Render static site dadlan-subnet-lab",
  "Costochondritis, Gluten, Dairy & Pain Flares (research site)": "2026-06-28, recovered from the 2026-06-29 HTML archive (all 10 sites decoded, sha256 verified), local copy in the private recovery zip; not browser-tested; sha256 bb31f22a",
  "Daily Management Plan": "2026-06-29, recovered from the 2026-06-29 HTML archive (all 10 sites decoded, sha256 verified), local copy in the private recovery zip; not browser-tested; sha256 dd06ef48",
  "Diet & Chest-Wall Pain Evidence Review": "2026-06-29, recovered from the 2026-06-29 HTML archive (all 10 sites decoded, sha256 verified), local copy in the private recovery zip; not browser-tested; sha256 212ff7b5",
  "Integrated Daily Treatment Map": "2026-06-29, recovered from the 2026-06-29 HTML archive (all 10 sites decoded, sha256 verified), local copy in the private recovery zip; not browser-tested; sha256 c541420a",
  "ElodinDeepLore Canon Dossier": "2026-04-14, recovered from the 2026-06-29 HTML archive (all 10 sites decoded, sha256 verified), local copy in the private recovery zip; not browser-tested; sha256 061afdef",
  "ElodinDeepLore Corrected Landing Page": "2026-06-29, recovered from the 2026-06-29 HTML archive (all 10 sites decoded, sha256 verified), local copy in the private recovery zip; not browser-tested; sha256 2a588305",
  "Royal Court Crawler Ledger": "2026-06-18, recovered from the 2026-06-29 HTML archive (all 10 sites decoded, sha256 verified), local copy in the private recovery zip; not browser-tested; sha256 a86393de",
  "Trace JoshProfile snapshot (trace.profile.v1 JSON)": "historical aggregate snapshot, 28 KB, sha256 70b235c1; local copy in recovery zip; not live data",
  "Earlier Sleep": "Vercel project earlier-sleep, READY, public",
  "Compline Sleep": "Vercel project compline-sleep, READY, public",
  "Plugin Mission Control": "Vercel project plugin-mission-control; behind Vercel login",
  "JoshProfile (original dashboard, succeeded by Trace)": "successor: Trace (docs/JOSHPROFILE_TRACE_UNIFICATION.md); original app/dashboard.html + data.json",
  "Trace Personal History (Vercel project)": "Vercel project trace-personal-history; behind Vercel login",
  "ChatGPT History Browser (local Streamlit + SQLite)": "private repo, local-first tool, no hosted site",
  "Josh's Drive Map v5 (canonical)": "original recovered: Drive file (work account), sign-in needed",
  "Josh's Drive Map v3": "original recovered: Drive file (work account)",
  "Josh HTML Website Archive (master index)": "7.6 MB in Drive (work account); QA_PATCHED_V2 copy recovered from ChatGPT Library into the private recovery zip; 10 embedded sites listed in this registry",
  "Google Chat Operational Archive (HTML)": "original recovered: Drive file (work account) and archive copy, sha256 6dff9482",
  "Health Connect Deep Analysis (HTML)": "Drive file health_connect_interactive_analysis.html (5.4 MB)",
  "HealthLens 60-day dashboard (private HTML)": "original recovered 2026-12-03 (4.94 MB, 2026-11-13 report, sha256 fa7fffbc); local copy in the private recovery zip, contains personal health data, not published",
  "DadLAN Local Qwen (local only)": "source recovered: ForgeGrid internal/ui/dashboard/llm/index.html, last at commit 3011b2b (2026-09-17) on branch feature/qwen-assistant-v2; not on main; needs the ForgeGrid coordinator running (authenticated, local)",
};

/** Repos the curated dashboard list tracks; used to measure drift against the canonical JoshHub registry. */
export const MONITOR_REPOS = (): string[] => E_.map((e) => e[3]).filter((r): r is string => !!r);

export type DashRow = { cat: string; name: string; url?: string; repoUrl?: string; live: "up" | "locked" | "down" | "repo" | "missing" | "none"; note: string; ms?: number };

async function site(url: string) {
  const t = Date.now();
  try {
    const r = await fetch(url, { redirect: "follow", signal: AbortSignal.timeout(9000), headers: { "user-agent": "josh-monitor/1.0" } });
    const ms = Date.now() - t;
    if (r.status < 400) return { live: "up" as const, note: `up (${r.status}, ${ms} ms)`, ms };
    if (r.status === 401 || r.status === 403) return { live: "locked" as const, note: `up but locked (${r.status})`, ms };
    return { live: "down" as const, note: `down (HTTP ${r.status})`, ms };
  } catch (e: any) { return { live: "down" as const, note: `unreachable (${String(e?.name ?? e).slice(0, 24)})` }; }
}

async function repo(full: string) {
  const token = process.env.MONITOR_GH_TOKEN;
  try {
    const r = await fetch(`https://api.github.com/repos/${full}`, { headers: { accept: "application/vnd.github+json", ...(token ? { authorization: `Bearer ${token}` } : {}) }, signal: AbortSignal.timeout(9000) });
    if (r.status === 404) return { live: "missing" as const, note: "repo not found or not accessible" };
    if (!r.ok) return { live: "down" as const, note: `GitHub HTTP ${r.status}` };
    const j: any = await r.json();
    const days = Math.floor((Date.now() - new Date(j.pushed_at).getTime()) / 864e5);
    const age = days < 1 ? "today" : days < 60 ? `${days} d ago` : `${Math.round(days / 30)} mo ago`;
    const pages = j.has_pages ? `https://${full.split("/")[0].toLowerCase()}.github.io/${full.split("/")[1]}/` : undefined;
    return { live: "repo" as const, home: (j.homepage as string) || undefined, pages, note: `${j.archived ? "archived, " : ""}${j.private ? "private, " : ""}last push ${age}${j.open_issues_count ? `, ${j.open_issues_count} open` : ""}`, days, archived: !!j.archived };
  } catch { return { live: "down" as const, note: "GitHub unreachable" }; }
}

export async function probeDashboards(): Promise<{ rows: DashRow[]; summary: string }> {
  const rows: DashRow[] = await Promise.all(E_.map(async ([cat, name, url, rp, link]) => {
    const g: any = rp ? await repo(rp) : null;
    const repoUrl = rp ? GH + rp : undefined;
    // The live site: explicit URL, else the repo's homepage, else its GitHub Pages address.
    const siteUrl = url ?? (rp && NO_SITE.has(rp) ? null : g?.home ?? g?.pages) ?? null;
    if (siteUrl) {
      const st = await site(siteUrl);
      return { cat, name, url: siteUrl, repoUrl, live: st.live, note: (NOTES[name] ? NOTES[name] + "; " : "") + st.note + (g ? "; " + g.note : ""), ms: (st as any).ms };
    }
    if (g) return { cat, name, url: repoUrl, repoUrl, live: g.live, note: (NOTES[name] ? NOTES[name] + "; " : "") + (g.live === "repo" ? (NO_SITE.has(rp!) ? "private repo, no live site yet; " : "no live site found, repo only; ") + g.note : g.note) };
    return { cat, name, url: link ?? undefined, live: "none" as const, note: NOTES[name] ?? (link ? "link only (inside another repo)" : "no link yet (historical or local)") };
  }));
  const c = (f: (r: DashRow) => boolean) => rows.filter(f).length;
  const sites = c((r) => r.live === "up" || r.live === "locked");
  const bad = c((r) => r.live === "down" || r.live === "missing");
  const repoOnly = c((r) => r.live === "repo");
  return { rows, summary: `${rows.length} dashboards · ${sites} live sites · ${repoOnly} repo only · ${bad} down or missing · ${c((r) => r.live === "none")} local copy or no hosted link` };
}
