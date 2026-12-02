import { writeFileSync } from "node:fs";
import { webcrypto as c } from "node:crypto";
import { execFileSync } from "node:child_process";
import { runAll, rotated } from "./providers";

const all = await runAll();
const short = (r: (typeof all)[number]) => ({ ...r, error: r.error ? r.error.slice(0, 80) : undefined });
const priv = all.filter((r) => ["Fleet", "Code", "Hosting", "Personal"].includes(r.group)).map(short);
const pub = all.filter((r) => !["Fleet", "Code", "Hosting", "Personal"].includes(r.group)).map(short);
writeFileSync("site/data.json", JSON.stringify({ generatedAt: new Date().toISOString(), results: pub }, null, 1));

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
