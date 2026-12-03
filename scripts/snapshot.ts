import { writeFileSync } from "node:fs";
import { webcrypto as c } from "node:crypto";
import { execFileSync } from "node:child_process";
import { runAll, rotated } from "./providers";
import { probeDashboards } from "./dashboards";

const all = await runAll();
const short = (r: (typeof all)[number]) => ({ ...r, error: r.error ? r.error.slice(0, 80) : undefined });
// Cards pulled by hand through the browser or chat (snapshots), kept in a repo secret, shown in the private panel.
let extra: any[] = [];
try { extra = JSON.parse(process.env.MONITOR_EXTRA_JSON || "{}").cards ?? []; } catch { console.warn("MONITOR_EXTRA_JSON invalid"); }
// Cards computed daily from the Drive health zip take priority over hand-made ones with the same id.
let auto: any[] = [];
try { auto = JSON.parse(process.env.MONITOR_AUTO_JSON || "{}").cards ?? []; } catch { console.warn("MONITOR_AUTO_JSON invalid"); }
const autoIds = new Set(auto.map((c: any) => c.id));
extra = [...auto, ...extra.filter((c: any) => !autoIds.has(c.id))];
const priv = [...extra, ...all.filter((r) => ["Fleet", "Code", "Hosting", "Personal"].includes(r.group)).map(short)];
const dash = await probeDashboards().catch(e => {console.warn("Canonical dashboard probes unavailable: "+String(e?.message??"unknown").slice(0,100));return null;});
priv.push({id:"dashboards",group:"Dashboards",name:"Canonical estate monitoring",status:dash?"ok":"warn",summary:dash?.summary??"Canonical registry unavailable; no current results.",metrics:[],ms:0,generatedAt:dash?.generatedAt??new Date().toISOString(),dash:dash?.rows??[]} as any);
if(dash)console.log(dash.summary);
const pub = all.filter((r) => !["Fleet", "Code", "Hosting", "Personal"].includes(r.group)).map(short);
writeFileSync("site/data.json", JSON.stringify({ generatedAt: new Date().toISOString(), results: pub }, null, 1));

// Rolling history of the public numeric readings (one point per hour, last ~60 days).
try {
  const prev = await fetch("https://joshualparris.github.io/josh-monitor/history.json", { cache: "no-store" }).then((r) => (r.ok ? r.json() : { points: [] })).catch(() => ({ points: [] }));
  const points: any[] = Array.isArray(prev.points) ? prev.points : [];
  const last = points[points.length - 1];
  if (!last || Date.now() - new Date(last.t).getTime() > 55 * 60_000) {
    const num = (v: unknown) => { const n = parseFloat(String(v).replace(/[^0-9.\-]/g, "")); return Number.isFinite(n) ? n : null; };
    const pick = (id: string, label: string) => num(pub.find((r) => r.id === id)?.metrics.find((m) => m.label === label)?.value);
    points.push({
      t: new Date().toISOString(),
      temp_c: pick("weather", "Temperature"), humidity: pick("weather", "Humidity"), aqi: pick("air", "US AQI"),
      burrendong_pct: pick("waternsw", "Burrendong"), windamere_pct: pick("waternsw", "Windamere"),
      openrouter_left: pick("openrouter", "Remaining"), fire_incidents: pick("fire", "Major incidents in NSW"),
    });
  }
  writeFileSync("site/history.json", JSON.stringify({ points: points.slice(-1500) }));
} catch (e) { console.warn("history not updated"); }

const pass = process.env.MONITOR_PASSCODE;
if (!pass) throw new Error("MONITOR_PASSCODE not set");
const salt = c.getRandomValues(new Uint8Array(16)), iv = c.getRandomValues(new Uint8Array(12));
const km = await c.subtle.importKey("raw", new TextEncoder().encode(pass), "PBKDF2", false, ["deriveKey"]);
const key = await c.subtle.deriveKey({ name: "PBKDF2", salt, iterations: 600000, hash: "SHA-256" }, km, { name: "AES-GCM", length: 256 }, false, ["encrypt"]);
const ct = new Uint8Array(await c.subtle.encrypt({ name: "AES-GCM", iv }, key, new TextEncoder().encode(JSON.stringify(priv))));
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
