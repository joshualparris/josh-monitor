import {chromium} from "playwright";
import {webcrypto as crypto} from "node:crypto";
import assert from "node:assert/strict";
const now=Date.now(), at=new Date(now-300000).toISOString(), h=new Date(now-3600000).toISOString().slice(0,16), h2=new Date(now-7200000).toISOString().slice(0,16);
const privateCards=[{id:"edge-private",name:"Private edge",group:"Edge",status:"ok",summary:"Fixture",metrics:[]},{id:"weather",name:"Duplicate public card",group:"Environment",status:"ok",summary:"Fixture",metrics:[]},{id:"connector-test",name:"Unavailable connector",group:"Personal",status:"warn",state:"unavailable",summary:"Fixture",metrics:[]},{id:"inkbird",name:"Inkbird office climate",group:"Personal",status:"ok",observedAt:at,freshForMs:900000,summary:"Fixture",metrics:[{label:"Temperature",value:"23.4 °C"},{label:"Humidity",value:"50% RH"},{label:"Observed at (UTC)",value:at},{label:"Temperature hourly means (UTC)",value:"recorded",series:{label:"Temperature",unit:"°C",kind:"hourly",points:[{at:Date.parse(h2+"Z"),n:22.1},{at:Date.parse(h+"Z"),n:23.4}]}},{label:"Humidity hourly means (UTC)",value:"recorded",series:{label:"Humidity",unit:"% RH",kind:"hourly",points:[{at:Date.parse(h2+"Z"),n:49},{at:Date.parse(h+"Z"),n:50}]}},{label:"Provenance",value:"repository/".repeat(30)}]},{id:"feed-tasks",name:"Tasks",group:"Personal",status:"ok",summary:"Fixture",metrics:[{label:"Tasks in register",value:1000},{label:"P0",value:10},{label:"P1",value:20},{label:"P2",value:50},{label:"Provenance",value:"repository/".repeat(30)}]},{id:"dashboards",group:"Dashboards",summary:"Fixture",dash:[{cat:"Demo",name:"Example",url:"https://example.com/",live:"up",note:"Test evidence"}]}];
const pw="fixture-only",salt=crypto.getRandomValues(new Uint8Array(16)),iv=crypto.getRandomValues(new Uint8Array(12));
const material=await crypto.subtle.importKey("raw",new TextEncoder().encode(pw),"PBKDF2",false,["deriveKey"]);
const key=await crypto.subtle.deriveKey({name:"PBKDF2",salt,iterations:600000,hash:"SHA-256"},material,{name:"AES-GCM",length:256},false,["encrypt"]);
const b64=v=>Buffer.from(v).toString("base64");
let enc={salt:b64(salt),iv:b64(iv),data:b64(await crypto.subtle.encrypt({name:"AES-GCM",iv},key,new TextEncoder().encode(JSON.stringify(privateCards))))};
const browser=await chromium.launch({headless:true});
try{
 const page=await browser.newPage({viewport:{width:1280,height:900}});
 let publicRequests=0;const errors=[];page.on("pageerror",e=>errors.push(e.message));
 await page.route("**/*",route=>{const u=new URL(route.request().url());if(u.pathname.endsWith("/private.json"))return route.fulfill({json:enc});if(u.pathname.endsWith("/data.json")){publicRequests++;return route.fulfill({json:{generatedAt:at,results:[{id:"weather",name:"Weather",group:"Environment",status:"ok",summary:"Fixture",metrics:[{label:"Temperature",value:"21 °C"},{label:"Humidity",value:"50%"}]}]}});}if(u.pathname.endsWith("/history.json"))return route.fulfill({json:{points:[]}});if(u.hostname==="raw.githubusercontent.com")return route.fulfill({json:{days:[],published_at_utc:at}});if(u.hostname==="127.0.0.1")return route.continue();return route.abort();});
 await page.goto("http://127.0.0.1:38767/");
 await page.getByText("Public only · private locked",{exact:true}).waitFor();await page.waitForFunction(()=>!document.getElementById("refresh").disabled);await page.getByLabel("Monitor passcode").fill(pw);await page.getByRole("button",{name:"Unlock",exact:true}).click();
 const ink=page.locator('[data-card-id="inkbird"]');await ink.waitFor();assert.equal(await ink.locator("svg[role=img]").count(),2);assert.equal(await ink.locator(".kpi strong").count(),2);assert.equal(await ink.locator(".card-details").getAttribute("open"),null);
 assert.equal(await page.locator('[data-card-id="edge-private"]').count(),1);assert.equal(await page.locator('[data-card-id="weather"]').count(),1);assert.match(await page.locator("#overview-content").innerText(),/Unavailable connector/);assert.equal(await page.locator(".dashboard-category").getAttribute("open"),null);
 await ink.locator(".card-details summary").click();assert.ok(await ink.locator(".card-details").getAttribute("open")!==null);
 await ink.locator(".card-details summary").click();
 for(const width of [1280,768,390,320]){await page.setViewportSize({width,height:900});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),"overflow at "+width);}
 await page.getByRole("button",{name:"Refresh now"}).click();await page.waitForFunction(()=>!document.getElementById("refresh").disabled);assert.ok(publicRequests>=2);assert.equal(await ink.count(),1);
 await page.getByRole("button",{name:"Lock readings"}).click();assert.equal(await ink.count(),0);assert.doesNotMatch(await page.locator("#overview-content").innerText(),/Unavailable connector/);assert.deepEqual(errors,[]);
 console.log("Browser verified: private unlock/relock, two charts, disclosure, status and layout at 1280/768/390/320px.");
}finally{await browser.close();}
