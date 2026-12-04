import {chromium} from "playwright";
import assert from "node:assert/strict";
const revision=process.env.GITHUB_SHA;
assert.match(revision,/^[a-f0-9]{40}$/);
const browser=await chromium.launch({headless:true});
try{
 const page=await browser.newPage({viewport:{width:1280,height:900}});
 let errors=[],moduleRequests=0;
 page.on("pageerror",e=>errors.push(e.message));
 page.on("request",r=>{if(new URL(r.url()).pathname.endsWith(".mjs"))moduleRequests++;});
 const url="https://joshualparris.github.io/josh-monitor/";
 let loaded=false;
 for(let i=0;i<12;i++){
  errors=[];moduleRequests=0;
  try{
   const res=await page.goto(url+"?verify="+revision+"-"+i,{waitUntil:"domcontentloaded",timeout:15000});
   if(res?.ok()&&await page.locator('meta[name="monitor-build"]').getAttribute("content",{timeout:2000})===revision){loaded=true;break;}
  }catch{}
  await page.waitForTimeout(4000);
 }
 assert.ok(loaded,"Published HTML must match this deployment revision");
 await page.waitForFunction(()=>document.documentElement.dataset.monitorStarted==="true",{},{timeout:20000});
 await page.locator("#section-nav button").first().waitFor();
 await page.waitForFunction(()=>document.getElementById("refresh")&&!document.getElementById("refresh").disabled&&!document.getElementById("refresh-status").textContent.includes("Loading sources"),{},{timeout:25000});
 assert.ok(await page.locator("#section-nav button").count()>=7);
 assert.ok(await page.locator('[data-card-id="weather"]').count(),"Real public weather card must render");
 assert.equal(await page.locator("#overview-content .skeleton").count(),0);
 assert.equal(await page.getByLabel("Monitor passcode").count(),1);
 const weather=page.locator('[data-card-id="history-temp_c"]');await weather.waitFor();await page.locator("#history-period").selectOption("day");await page.locator("#history-prev").click();assert.ok(await weather.locator(".card-history").isVisible());assert.match(await weather.locator(".card-history").innerText(),/recent weather-model estimate|ERA5 hourly estimate/);await page.locator("#history-period").selectOption("year");await page.locator("#history-prev").click();assert.match(await weather.locator(".card-history").innerText(),/ERA5 daily/);await page.locator("#history-latest").click();assert.ok(await weather.locator(".card-live").isVisible());
 await page.locator("#chart-settings summary").click();
 for(const mode of ["connected","points","gaps"]){await page.locator("#chart-mode").selectOption(mode);assert.equal(await page.evaluate(()=>document.documentElement.dataset.chartMode),mode);assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem("monitor-ui-v1")).chartMode),mode);}
 await page.locator("#chart-settings summary").click();
 await page.evaluate(()=>document.body.dispatchEvent(new PointerEvent("pointerout",{bubbles:true})));
 assert.match(await weather.textContent(),/Monitor capture coverage/);

 {const card=page.locator('[data-card-id="history-fire_incidents"]');await card.locator(".analytical-chart").first().scrollIntoViewIfNeeded();assert.match(await card.textContent(), /archived Narromine LGA snapshots/);}
 {const card=page.locator('[data-card-id="history-burrendong_pct"]');await card.locator(".analytical-chart").first().scrollIntoViewIfNeeded();assert.match(await card.textContent(), /monthly mean of available BOM daily volumes/);}
 {const card=page.locator('[data-card-id="history-windamere_pct"]');await card.locator(".analytical-chart").first().scrollIntoViewIfNeeded();assert.match(await card.textContent(), /monthly mean of available BOM daily volumes/);}
 for (const [key, pattern] of [["dubbo_air", /Dubbo observed PM2.5/], ["dubbo_temp", /Dubbo Airport observed maximum temperature/], ["dubbo_rain", /Dubbo Airport observed rainfall/]]) {
  const card = page.locator('[data-card-id="history-' + key + '"]');
  for (const chart of await card.locator(".analytical-chart").all()) await chart.scrollIntoViewIfNeeded();
  assert.match(await card.textContent(), pattern);
 }
 const jobs = page.locator('[data-card-id="history-dubbo_ivi"]');
 for (const chart of await jobs.locator(".analytical-chart").all()) await chart.scrollIntoViewIfNeeded();
 assert.match(await jobs.textContent(), /three-month moving average/);
 assert.match(await jobs.textContent(), /May 2010 = 100/);
 assert.equal(moduleRequests,0,"Published page must not fetch independently cached JS modules");
 assert.equal(errors.length,0,"Published page has JavaScript errors: "+JSON.stringify(errors));
 console.log("Hosted browser verified exact revision, real public cards, navigation, private lock and zero independent module requests.");
}finally{await browser.close();}
