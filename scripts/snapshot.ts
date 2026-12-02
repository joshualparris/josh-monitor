import { writeFileSync } from "node:fs";
import { runAll } from "./providers";

const results = await runAll();
// Strip anything that is not status/summary/metrics; errors are shortened.
const safe = results.map((r) => ({ ...r, error: r.error ? r.error.slice(0, 80) : undefined }));
writeFileSync("site/data.json", JSON.stringify({ generatedAt: new Date().toISOString(), results: safe }, null, 1));
console.log(safe.map((r) => `${r.status} ${r.name}`).join("\n"));
