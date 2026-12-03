/* Read-only source evidence audit. Never download source contents or emit private paths in logs.
   Every accessible branch is enumerated; identical branch commits share a tree scan.
   Explicitly record rate-limit, request budget and truncated-tree gaps. */
import { writeFileSync, readFileSync, existsSync } from "node:fs";
import { webcrypto as crypto } from "node:crypto";
import { loadCanonicalRegistry } from "./dashboards";

const token = process.env.MONITOR_GH_TOKEN;
const pass = process.env.MONITOR_PASSCODE;
if (!token || !pass) throw new Error("Audit requires existing monitor token and encryption passcode");
const { projects, revision } = await loadCanonicalRegistry();
const repos = [...new Set(projects.map(p => p.repo))];
const budget = 3000;
let requests = 0, limited = false;
type Branch = { name: string; commit: { sha: string } };
type Tree = { truncated?: boolean; tree?: {path:string;type:string}[] };
type RepoReport = { repo: string; branchListingComplete:boolean; branches:number; trees:number; truncated:number; failed:number; findings: {branches:string[];sha:string;paths:string[]}[]; scanned?: {sha:string;paths:string[]}[]; errors:string[] };
// Resume from the last encrypted audit, without re-reading completed repositories.
const previousFile = "previous/dashboard-source-audit.enc.json";
let prior = new Map<string,RepoReport>();
let previousAttempts = 0;
if (existsSync(previousFile)) {
  const envelope = JSON.parse(readFileSync(previousFile,"utf8"));
  const salt = Buffer.from(envelope.salt,"base64"), iv = Buffer.from(envelope.iv,"base64");
  const material = await crypto.subtle.importKey("raw",new TextEncoder().encode(pass),"PBKDF2",false,["deriveKey"]);
  const key = await crypto.subtle.deriveKey({name:"PBKDF2",salt,iterations:600000,hash:"SHA-256"},material,{name:"AES-GCM",length:256},false,["decrypt"]);
  const decrypted = await crypto.subtle.decrypt({name:"AES-GCM",iv},key,Buffer.from(envelope.data,"base64"));
  const old = JSON.parse(new TextDecoder().decode(decrypted));
  if (!Array.isArray(old.reports) || old.reports.some((r:any)=>typeof r.repo!=="string" || !Array.isArray(r.findings) || !Array.isArray(r.errors))) throw new Error("Invalid previous audit");
  const same = old.reports.length===repos.length && old.reports.every((r:any)=>repos.includes(r.repo));
  if (same) {
    prior = new Map(old.reports.map((r:RepoReport)=>[r.repo,r]));
    previousAttempts=Number(old.summary?.attempt??1);
  }
}
async function get(path:string) {
  if (limited || requests>=budget) throw new Error("Audit rate/budget limit");
  requests++;
  const r = await fetch("https://api.github.com/repos/"+path,{headers:{authorization:"Bearer "+token,accept:"application/vnd.github+json"},redirect:"error",signal:AbortSignal.timeout(20000)});
  if(Number(r.headers.get("x-ratelimit-remaining")??9999)<150 || r.status===429 || (r.status===403 && r.headers.has("retry-after"))) limited=true;
  if(!r.ok)throw new Error("HTTP "+r.status);
  const text=await r.text();
  if(text.length>25000000)throw new Error("Tree response exceeds audit size bound");
  return JSON.parse(text);
}
const sourceFile=(path:string)=>/\.(?:tsx?|jsx?|html?|py|kt|vue|svelte|ps1|swift|dart|go|rs|cs)$/i.test(path)&&/(?:dash.?board|mission.?control|control.?cent(?:re|er)|analytics|monitor|overview|status.?page|instrument.?panel)/i.test(path)&&!/(^|\/)(node_modules|vendor|\.git|dist|build|coverage|\.next|venv|__pycache__)(\/|$)|(?:\.test|\.spec)\./i.test(path);
const reports:RepoReport[]=new Array(repos.length);let cursor=0;
async function scan(repo:string):Promise<RepoReport>{
  const previous=prior.get(repo);
  if (previous && (previousAttempts>=4 || (previous.branchListingComplete && previous.failed===0 && previous.truncated===0) || previous.errors.some(e=>e==="Branch list: HTTP 404"))) return previous;
  if (limited && previous) return previous;
  const out:RepoReport={repo,branchListingComplete:false,branches:0,trees:0,truncated:0,failed:0,findings:[],scanned:[],errors:[]};
  const cached = new Map((previous?.scanned??(previous?.truncated===0?previous.findings:[])??[]).map(f=>[f.sha,f.paths]));
  const refs=new Map<string,string[]>();
  try {
    for(let page=1;page<=30;page++){
      const rows:Branch[]=await get(repo+"/branches?per_page=100&page="+page);
      if(!Array.isArray(rows))throw new Error("Invalid branch response");
      for(const b of rows){if(!/^[a-f0-9]{40}$/.test(b?.commit?.sha)||typeof b.name!=="string")throw new Error("Invalid branch reference");out.branches++;const names=refs.get(b.commit.sha)??[];names.push(b.name);refs.set(b.commit.sha,names);}
      if(rows.length<100){out.branchListingComplete=true;break;}
    }
    if(!out.branchListingComplete)out.errors.push("Branch pagination bound reached");
  }catch(e:any){out.errors.push("Branch list: "+String(e.message).slice(0,80));}
  for(const [sha,names] of refs){
    try{
      let paths=cached.get(sha);
      if(paths){out.trees++;out.scanned!.push({sha,paths});}
      else {
        const tree:Tree=await get(repo+"/git/trees/"+sha+"?recursive=1");
        if(!Array.isArray(tree.tree))throw new Error("Invalid tree");
        out.trees++;if(tree.truncated)out.truncated++;
        paths=tree.tree.filter(x=>x.type==="blob"&&sourceFile(x.path)).map(x=>x.path);
        if(!tree.truncated)out.scanned!.push({sha,paths});
      }
      if(paths.length)out.findings.push({branches:names,sha,paths});
    }catch(e:any){out.failed++;if(out.errors.length<12)out.errors.push("Tree: "+String(e.message).slice(0,80));}
  }
  if(previous && !out.branchListingComplete && out.trees < previous.trees) return previous;
  return out;
}
await Promise.all(Array.from({length:6},async()=>{for(;;){const i=cursor++;if(i>=repos.length)return;reports[i]=await scan(repos[i]);}}));
const summary={attempt:Math.min(4,previousAttempts+1),repositoriesFullyScanned:reports.filter(x=>x.branchListingComplete&&x.failed===0&&x.truncated===0).length,registryRevision:revision,generatedAt:new Date().toISOString(),registryProjects:projects.length,uniqueRepositories:repos.length,branchListingsComplete:reports.filter(x=>x.branchListingComplete).length,branchesEnumerated:reports.reduce((n,x)=>n+x.branches,0),distinctTreesRead:reports.reduce((n,x)=>n+x.trees,0),truncatedTrees:reports.reduce((n,x)=>n+x.truncated,0),failedTrees:reports.reduce((n,x)=>n+x.failed,0),repositoriesWithCandidates:reports.filter(x=>x.findings.length>0).length,candidatePathOccurrences:reports.reduce((n,x)=>n+x.findings.reduce((m,f)=>m+f.paths.length,0),0),requestCount:requests,budget,rateOrBudgetLimited:limited||requests>=budget};
const salt=crypto.getRandomValues(new Uint8Array(16)),iv=crypto.getRandomValues(new Uint8Array(12));
const material=await crypto.subtle.importKey("raw",new TextEncoder().encode(pass),"PBKDF2",false,["deriveKey"]);
const key=await crypto.subtle.deriveKey({name:"PBKDF2",salt,iterations:600000,hash:"SHA-256"},material,{name:"AES-GCM",length:256},false,["encrypt"]);
const encrypted=await crypto.subtle.encrypt({name:"AES-GCM",iv},key,new TextEncoder().encode(JSON.stringify({summary,reports})));
const b64=(data:Uint8Array)=>Buffer.from(data).toString("base64");
writeFileSync("dashboard-source-audit.enc.json",JSON.stringify({salt:b64(salt),iv:b64(iv),data:b64(new Uint8Array(encrypted))}));
writeFileSync("dashboard-source-audit-summary.json",JSON.stringify(summary,null,2));
console.log(JSON.stringify(summary));
