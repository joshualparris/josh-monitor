/* JoshHub registry is the only project catalogue. This service measures it and publishes only encrypted results. */
import { isIP } from "node:net";
const GH = "https://github.com/";
const HUB = "Parris-Tech-Services/JoshHub";
type Project = { id: string; repo: string; category: string; name: string; url: string; status: string; partition: string; sensitive?: boolean; isPrivate?: boolean };
type Historical = { category: string; name: string; url: string | null; repo: string | null; kind: string; projectId?: string; note?: string };
type Target = { cat: string; name: string; url?: string; repo?: string; projectId?: string; kind: "site" | "repo" | "link"; note?: string };
export function publicUrl(value: unknown): string | undefined {
  if (typeof value !== "string" || value.length > 2048) return;
  try {
    const u = new URL(value);
    if (u.protocol !== "https:" || u.username || u.password || u.port || isIP(u.hostname.replace(/^\[|\]$/g,"")) || !u.hostname.includes(".") || /(?:^|\.)(localhost|local|internal|invalid|test)$/.test(u.hostname)) return;
    u.hash = "";
    return u.href;
  } catch { return; }
}
const urlKey = (value: string) => value.replace(/\/$/, "");
const validRepo = (value: unknown): value is string => typeof value === "string" && /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(value);
async function json(path: string, raw = false) {
  const token = process.env.MONITOR_GH_TOKEN;
  if (!token) throw new Error("Canonical registry token unavailable");
  const r = await fetch("https://api.github.com/repos/" + path, { headers: { authorization: "Bearer " + token, accept: raw ? "application/vnd.github.raw+json" : "application/vnd.github+json" }, redirect: "error", signal: AbortSignal.timeout(20000) });
  if (!r.ok) throw new Error("Canonical registry GitHub HTTP " + r.status);
  const body = await r.text();
  if (body.length > 3000000) throw new Error("Canonical registry response too large");
  return JSON.parse(body);
}
let cached: Promise<{projects: Project[]; history: Historical[]; revision: string}> | undefined;
export function loadCanonicalRegistry() {
  if (!cached) cached = (async () => {
    const head = await json(HUB + "/git/ref/heads/main");
    const revision = head?.object?.sha;
    if (!/^[a-f0-9]{40}$/.test(revision)) throw new Error("Invalid registry revision");
    const raw = (file: string) => json(HUB + "/contents/src/data/" + file + "?ref=" + revision, true);
    const [pub, priv, h] = await Promise.all([raw("project-registry-public.json"),raw("project-registry-private.json"),raw("dashboard-historical-targets.json")]);
    const checked = (v: any, partition: string): Project[] => {
      if (v?.schemaVersion !== "1" || !Array.isArray(v.projects) || v.projects.length > 1000) throw new Error("Invalid registry partition");
      for (const p of v.projects) if (!validRepo(p.repo) || typeof p.id !== "string" || typeof p.name !== "string" || typeof p.category !== "string" || typeof p.url !== "string" || p.partition !== partition || (partition === "public" && (p.sensitive || p.isPrivate))) throw new Error("Invalid project record");
      return v.projects;
    };
    const projects = [...checked(pub,"public"),...checked(priv,"private")];
    if (!projects.length || new Set(projects.map(p=>p.id)).size !== projects.length || h?.schemaVersion !== "1" || !Array.isArray(h.targets) || h.targets.length > 500) throw new Error("Invalid registry or evidence");
    for (const x of h.targets) if (typeof x.name !== "string" || typeof x.category !== "string" || !["site","source","artifact","link"].includes(x.kind) || (x.url !== null && typeof x.url !== "string") || (x.repo !== null && !validRepo(x.repo))) throw new Error("Invalid historical evidence");
    return { projects, history: h.targets as Historical[], revision };
  })();
  return cached;
}
export const MONITOR_REPOS = async (): Promise<string[]> => (await loadCanonicalRegistry()).projects.map(p=>p.repo);
export function targetsFor(projects: Project[], history: Historical[]): Target[] {
  const result: Target[] = projects.map(p=>({cat:"Estate · "+p.category,name:p.name,url:publicUrl(p.url),repo:p.repo,projectId:p.id,kind:publicUrl(p.url)?"site":"repo"}));
  const byRepo = new Map(projects.map(p=>[p.repo.toLowerCase(),p.id]));
  for (const h of history) {
    const projectId = h.projectId ?? (h.repo ? byRepo.get(h.repo.toLowerCase()) : undefined);
    const url = publicUrl(h.url);
    const match = projectId && url && h.kind==="site" ? result.find(t=>t.projectId===projectId && t.url && urlKey(t.url)===urlKey(url)) : undefined;
    if (match) { if(h.note) match.note=[match.note,h.note].filter(Boolean).join("; ").slice(0,1500); continue; }
    result.push({cat:h.category,name:h.name,url,repo:h.repo??undefined,projectId,kind:h.kind==="site"&&url?"site":"link",note:h.note});
  }
  return result;
}
export function httpState(status: number, final: string): "up"|"locked"|"none"|"down" {
  const u = new URL(final);
  if (status===401 || status===403 || u.hostname==="accounts.google.com" || /\/login(?:\/|$)|\/sign-?in(?:\/|$)|\/sso-api(?:\/|$)/i.test(u.pathname)) return "locked";
  if (status===429) return "none";
  return status>=200 && status<300?"up":"down";
}
async function limited<T,R>(items:T[], limit:number, fn:(x:T)=>Promise<R>):Promise<R[]> {
  const out:R[]=new Array(items.length); let cursor=0;
  await Promise.all(Array.from({length:Math.min(items.length,limit)},async()=>{for(;;){const i=cursor++;if(i>=items.length)return;out[i]=await fn(items[i]);}}));
  return out;
}
export type DashRow = { cat: string; name: string; url?: string; repoUrl?: string; live: "up" | "locked" | "down" | "repo" | "missing" | "none"; note: string; ms?: number; projectId?: string };

async function site(initial: string) {
  const t=Date.now(), signal=AbortSignal.timeout(12000);
  try {
    let url=initial;
    for(let i=0;i<5;i++){
      const r=await fetch(url,{redirect:"manual",signal,headers:{"user-agent":"josh-monitor/2.0"}});
      await r.body?.cancel().catch(()=>{});
      const loc=r.headers.get("location");
      if(r.status>=300&&r.status<400&&loc){const next=publicUrl(new URL(loc,url).href);if(!next)return {live:"none" as const,note:"Redirect not eligible for public probe"};url=next;continue;}
      const live=httpState(r.status,url);
      return {live,note:live==="none"?"Rate limited; unverified (HTTP 429)":live+" (HTTP "+r.status+")",ms:Date.now()-t};
    }
    return {live:"none" as const,note:"Redirect limit reached"};
  }catch(e:any){return {live:"down" as const,note:"Unreachable or timeout ("+String(e?.name??"error").slice(0,24)+")"};}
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

export async function probeDashboards(): Promise<{ rows: DashRow[]; summary: string; generatedAt: string; checks:{total:number;reachable:number;protected:number;failed:number;unknown:number}; attentionTargets:{url:string;state:"failed"|"unknown";reason:string}[] }> {
  const {projects,history,revision}=await loadCanonicalRegistry();
  const targets=targetsFor(projects,history);
  const urls=[...new Map(targets.filter(x=>x.kind==="site"&&x.url).map(x=>[urlKey(x.url!),x.url!])).values()];
  const repos=[...new Set(targets.filter(x=>x.kind==="repo"&&x.repo).map(x=>x.repo!))];
  const [webResults,repoResults]=await Promise.all([limited(urls,8,site),limited(repos,5,repo)]);
  const byUrl=new Map(urls.map((url,i)=>[urlKey(url),webResults[i]])),byRepo=new Map(repos.map((name,i)=>[name,repoResults[i]]));
  const rows:DashRow[]=targets.map(x=>{
    const p=x.kind==="site"&&x.url?byUrl.get(urlKey(x.url)):x.kind==="repo"&&x.repo?byRepo.get(x.repo):undefined;
    return {cat:x.cat,name:x.name,projectId:x.projectId,url:x.url,repoUrl:x.repo?GH+x.repo:undefined,live:p?.live??"none",note:[x.note,p?.note??"Historical/local source; not an HTTP probe"].filter(Boolean).join("; ").slice(0,1950),ms:p&&"ms" in p?p.ms:undefined};
  });
  const n=(state:string)=>webResults.filter(r=>r.live===state).length;
  const summary=projects.length+" canonical projects · "+urls.length+" unique HTTP targets · "+n("up")+" reachable · "+n("locked")+" protected · "+n("down")+" failed · "+n("none")+" unverified · "+history.length+" historical observations · registry "+revision.slice(0,7);
  return {rows,summary,generatedAt:new Date().toISOString(),checks:{total:urls.length,reachable:n("up"),protected:n("locked"),failed:n("down"),unknown:n("none")},attentionTargets:urls.flatMap((url,i)=>{const r=webResults[i];return r.live==="down"||r.live==="none"?[{url,state:r.live==="down"?"failed" as const:"unknown" as const,reason:r.note}]:[]})};
}
