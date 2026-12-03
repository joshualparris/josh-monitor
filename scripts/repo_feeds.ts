/* Feeds read from files committed in Josh's private repos (read with MONITOR_GH_TOKEN).
   Every card states provenance (repo/path), when the file was last committed, and how many days old it is.
   These are files in git, i.e. snapshots written by other jobs: they turn amber when older than their limit,
   so an old reading is never shown as a current one. Private panel only. */
import type { ProbeResult, Metric, Status } from "./providers";

const tok = () => process.env.MONITOR_GH_TOKEN;
const H = (raw: boolean) => ({ authorization: `Bearer ${tok()}`, accept: raw ? "application/vnd.github.raw+json" : "application/vnd.github+json" });
const api = "https://api.github.com/repos/";

async function raw(repo: string, path: string): Promise<string> {
  const r = await fetch(`${api}${repo}/contents/${path}`, { headers: H(true), signal: AbortSignal.timeout(20000) });
  if (!r.ok) throw new Error(`HTTP ${r.status} ${repo}/${path}`);
  return r.text();
}
async function committed(repo: string, path: string): Promise<{ date: string; days: number }> {
  const r = await fetch(`${api}${repo}/commits?path=${encodeURIComponent(path)}&per_page=1`, { headers: H(false), signal: AbortSignal.timeout(15000) });
  const j: any = await r.json();
  const iso: string = j?.[0]?.commit?.committer?.date;
  if (!iso) throw new Error("no commit date");
  return { date: iso.slice(0, 10), days: Math.floor((Date.now() - new Date(iso).getTime()) / 864e5) };
}
function csv(text: string): Record<string, string>[] {
  const rows: string[][] = []; let f = "", row: string[] = [], q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; }
    else if (c === '"') q = true;
    else if (c === ",") { row.push(f); f = ""; }
    else if (c === "\n" || c === "\r") { if (c === "\r" && text[i + 1] === "\n") i++; row.push(f); f = ""; if (row.length > 1 || row[0] !== "") rows.push(row); row = []; }
    else f += c;
  }
  if (f || row.length) { row.push(f); rows.push(row); }
  const [h, ...b] = rows;
  return b.map((r) => Object.fromEntries(h.map((k, i) => [k, r[i] ?? ""])));
}
const money = (x: number) => (x < 0 ? "-$" : "$") + Math.abs(Math.round(x)).toLocaleString("en-AU");
const age = (d: { date: string; days: number }) => `${d.date} (${d.days} d old)`;

async function feed(id: string, name: string, limitDays: number, src: string, fn: () => Promise<{ summary: string; metrics: Metric[]; when: { date: string; days: number }; stale?: boolean }>): Promise<ProbeResult> {
  const t = Date.now();
  if (!tok()) return { id, name, group: "Personal", status: "unconfigured", summary: "Set MONITOR_GH_TOKEN", metrics: [], ms: 0 };
  try {
    const o = await fn();
    const stale = o.when.days > limitDays;
    const status: Status = stale ? "warn" : "ok";
    return {
      id, name, group: "Personal", status, state:stale?"stale":"ok",sourcePublishedAt:o.when.date.length===10?o.when.date+"T00:00:00Z":o.when.date,collectedAt:new Date().toISOString(), ms: Date.now() - t,
      summary: `${o.summary}${stale ? ` - data is ${o.when.days} days old (limit ${limitDays})` : ""}`,
      metrics: [...o.metrics, { label: "Data last committed", value: age(o.when) }, { label: "Provenance", value: src }, { label: "Connection", value: "connected (read from private repo)" }],
    };
  } catch (e: any) { return { id, name, group: "Personal", status: "down", summary: "Unreachable", metrics: [{ label: "Provenance", value: src }], error: String(e?.message ?? e), ms: Date.now() - t }; }
}

export async function repoFeeds(): Promise<ProbeResult[]> {
  const FIN = "Parris-Tech-Services/ParrisBudgetApp", FP = "docs/finance/2026-11-08";
  const finance = feed("feed-finance", "Household budget vs actual (snapshot)", 45, `${FIN}/${FP}`, async () => {
    const [m, when] = await Promise.all([raw(FIN, `${FP}/monthly-spending.csv`).then(csv), committed(FIN, FP)]);
    const above = m.filter((r) => Number(r.variance_aud) > 0).length;
    const dated = (field:string) => [...new Map(m.filter(r=>/^\d{4}-(0[1-9]|1[0-2])$/.test(r.month)&&r[field]?.trim()!==""&&Number.isFinite(Number(r[field]))).map(r=>[r.month,{at:Date.parse(r.month+"-01T00:00:00Z"),n:Number(r[field])}])).values()].sort((a,b)=>a.at-b.at);
    const tot = m.reduce((a, r) => a + Number(r.variance_aud || 0), 0), lastM = m[m.length - 1];
    return {
      when, summary: `${m.length} months: ${above} above budget, net ${money(tot)} vs benchmark (historical snapshot, not live bank data)`,
      metrics: [
        ...([["Monthly actual outflows","recorded_outflows_aud"],["Monthly budget benchmark","budget_benchmark_aud"],["Monthly variance","variance_aud"]] as const).map(([label,key])=>({label,value:"Historical monthly snapshot",series:{label,unit:"AUD",kind:"monthly",points:dated(key)}})),
        { label: "Months covered", value: `${m[0].month} to ${lastM.month}` },
        { label: "Months above budget benchmark", value: `${above} of ${m.length}`, pct: Math.round((above / m.length) * 100) },
        { label: "Net variance (sum)", value: money(tot) },
        { label: `Latest month (${lastM.month}) recorded`, value: `${money(Number(lastM.recorded_outflows_aud))} vs ${money(Number(lastM.budget_benchmark_aud))}` },
        { label: "Latest assessment", value: lastM.assessment },
      ],
    };
  });

  const GPU = "Parris-Tech-Services/furmark-history";
  const gpu = feed("feed-gpu", "GPU resale & benchmarks (furmark-history)", 30, `${GPU}/data`, async () => {
    const [runs, grades, insp, when] = await Promise.all([
      raw(GPU, "data/verified_furmark_runs.json").then(JSON.parse), raw(GPU, "data/resale_grades_2026-11-16.csv").then(csv),
      raw(GPU, "data/physical_inspections.json").then(JSON.parse), committed(GPU, "data"),
    ]);
    const nRuns = Array.isArray(runs) ? runs.length : Array.isArray(runs?.runs) ? runs.runs.length : Object.keys(runs ?? {}).length;
    return {
      when, summary: `${nRuns} verified FurMark runs, ${grades.length} cards graded for resale, inspections updated ${insp.updated ?? "?"}`,
      metrics: [
        { label: "Verified FurMark runs", value: nRuns },
        { label: "Cards graded (latest sheet 2026-11-16)", value: grades.length },
        { label: "Physical inspections updated", value: String(insp.updated ?? "unknown") },
        { label: "Inspected cards", value: Object.keys(insp.cards ?? {}).length },
      ],
    };
  });

  const RS = "Parris-Tech-Services/JoshRS", RSP = "content-factory/generated/agent-queue-state.json";
  const bot = feed("feed-botqueue", "JoshRS bot work queue", 7, `${RS}/${RSP}`, async () => {
    const [q, when] = await Promise.all([raw(RS, RSP).then(JSON.parse), committed(RS, RSP)]);
    const pct = Math.round((q.cursor / q.pool_size) * 100);
    return { when, summary: `queue cursor ${q.cursor} of ${q.pool_size} (${pct}%)`, metrics: [{ label: "Cursor position", value: q.cursor }, { label: "Pool size", value: q.pool_size }, { label: "Progress", value: `${pct}%`, pct }] };
  });

  const JM = "joshualparris/JoshMemory", JMP = "docs/JOSHMEMORY_OPEN_TASK_REGISTER.csv";
  const tasks = feed("feed-tasks", "JoshMemory open tasks", 30, `${JM}/${JMP}`, async () => {
    const [t, when] = await Promise.all([raw(JM, JMP).then(csv), committed(JM, JMP)]);
    const by = (k: string) => t.reduce<Record<string, number>>((a, r) => ((a[r[k]] = (a[r[k]] ?? 0) + 1), a), {});
    const pr = by("priority"), st = by("state");
    const topState = Object.entries(st).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k, v]) => `${k} ${v}`).join(", ");
    return {
      when, summary: `${t.length} registered tasks, ${pr.P0 ?? 0} at P0, ${pr.P1 ?? 0} at P1`,
      metrics: [
        { label: "Tasks in register", value: t.length },
        { label: "P0", value: pr.P0 ?? 0 }, { label: "P1", value: pr.P1 ?? 0 }, { label: "P2", value: pr.P2 ?? 0 },
        { label: "Top states", value: topState },
        {label:"Task states (register)",value:t.length,parts:Object.entries(st).map(([label,value])=>({label:label||"Unspecified",value}))},
      ],
    };
  });

  // Canonical registry: JoshHub owns the single project register (public part published by JoshMemory, private overlay in JoshHub).
  const registry = feed("feed-registry", "JoshHub canonical registry vs Josh Monitor", 14, "JoshMemory project-registry.json + JoshHub src/data/project-registry-private.json", async () => {
    const JH = "Parris-Tech-Services/JoshHub", PV = "src/data/project-registry-private.json";
    const [pub, priv, when, { MONITOR_REPOS }] = await Promise.all([
      fetch("https://joshualparris.github.io/JoshMemory/project-registry.json", { signal: AbortSignal.timeout(20000) }).then((r) => { if (!r.ok) throw new Error(`HTTP ${r.status} public registry`); return r.json() as Promise<any>; }),
      raw(JH, PV).then(JSON.parse), committed(JH, PV), import("./dashboards"),
    ]);
    const all: any[] = [...pub.projects, ...priv.projects];
    const count = (st: string) => all.filter((p) => p.status === st).length;
    const mon = new Set((await MONITOR_REPOS()).map((r) => r.toLowerCase()));
    const covers = (p: any) => mon.has(String(p.repo).toLowerCase()) || (p.alsoRepos ?? []).some((a: string) => mon.has(a.toLowerCase()));
    const liveish = all.filter((p) => p.status === "live" || p.status === "protected");
    const covered = liveish.filter(covers).length;
    const canon = new Set(all.flatMap((p) => [String(p.repo).toLowerCase(), ...(p.alsoRepos ?? []).map((a: string) => a.toLowerCase())]));
    const notCanon = [...mon].filter((r) => !canon.has(r)).length;
    const gen = String(priv.generatedAt ?? pub.generatedAt ?? when.date);
    const days = Math.floor((Date.now() - new Date(gen).getTime()) / 864e5);
    return {
      when: { date: gen, days },
      summary: `${all.length} projects in the canonical register: ${count("live")} live, ${count("protected")} protected, ${count("private")} private, ${count("stale")} stale; monitor tracks ${covered} of ${liveish.length} live sites`,
      metrics: [
        { label: "Canonical register size", value: all.length, parts:[{label:"Live",value:count("live")},{label:"Protected",value:count("protected")},{label:"Private",value:count("private")},{label:"No site",value:count("none")},{label:"Stale",value:count("stale")}] },
        { label: "Live / protected", value: `${count("live")} / ${count("protected")}` },
        { label: "Private / none / stale", value: `${count("private")} / ${count("none")} / ${count("stale")}` },
        { label: "Live sites in canonical probe scope", value: `${covered} of ${liveish.length}`, pct: Math.round((covered / liveish.length) * 100) },
        { label: "Monitor repos missing from register", value: notCanon },
        { label: "Rule", value: "JoshHub owns the register and historical route evidence; Josh Monitor measures its records" },
      ],
    };
  });

  return Promise.all([finance, gpu, bot, tasks, registry]);
}
