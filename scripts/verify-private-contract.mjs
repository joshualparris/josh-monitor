// Checks the generated snapshot inside CI; never print private readings or passcode.
import {readFileSync} from "node:fs";import {webcrypto as c} from "node:crypto";import {publicIds} from "../site/monitor-contract.mjs";
const fail=()=>{throw Error("Private/public snapshot contract failed (no payload logged)");};
try{
 const enc=JSON.parse(readFileSync("site/private.json","utf8")),pub=JSON.parse(readFileSync("site/data.json","utf8"));
 if(!Array.isArray(pub.results)||pub.results.some(r=>!publicIds.has(r.id)||r.fleetHistory||r.fleetEvidence||r.securityIssues||r.endpointHistory))fail();
 if(!process.env.MONITOR_PASSCODE||!enc.data)fail();
 const b=v=>Buffer.from(v,"base64"),km=await c.subtle.importKey("raw",Buffer.from(process.env.MONITOR_PASSCODE),"PBKDF2",false,["deriveKey"]);
 const key=await c.subtle.deriveKey({name:"PBKDF2",salt:b(enc.salt),iterations:600000,hash:"SHA-256"},km,{name:"AES-GCM",length:256},false,["decrypt"]);
 const rows=JSON.parse(new TextDecoder().decode(await c.subtle.decrypt({name:"AES-GCM",iv:b(enc.iv)},key,b(enc.data))));
 if(!Array.isArray(rows)||rows.some(r=>publicIds.has(r.id)))fail();
 const coverage=rows.find(r=>r.id==="connector-coverage");
 if(!coverage||!Array.isArray(coverage.metrics))fail();
 const calendar=rows.find(r=>r.id==="connector-calendar");if(calendar?.dailyScheduled&&(!Array.isArray(calendar.dailyScheduled)||calendar.dailyScheduled.length!==7))fail();
 console.log("Snapshot partition, authenticated decryption and aggregate coverage contract verified. No private values logged.");
}catch{fail();}
