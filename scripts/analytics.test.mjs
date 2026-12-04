import {test} from "node:test";
import assert from "node:assert/strict";
import {coverage,rangeAvailable,sliceRange,gapCount,nearestPoint,capturedSeries,wrapSeries,dailyClimate,sleepDistribution,estateLatency} from "../site/analytics.mjs";
import {validateSeries} from "../site/monitor-contract.mjs";
import {mergeSeries} from "../site/history-nav.mjs";
const t=Date.UTC(2026,10,1),h=3600000;
const s={label:"Temperature",unit:"°C",kind:"hourly",points:[{at:t,n:20,lo:19,hi:21,samples:4},{at:t+h,n:21,lo:20,hi:22,samples:5},{at:t+3*h,n:22,lo:21,hi:23,samples:3}]};
test("coverage and disabled unavailable periods",()=>{assert.equal(coverage(s).count,3);assert.equal(rangeAvailable(s,86400000),false);assert.equal(sliceRange(s,"90d"),null);assert.equal(sliceRange(s,"custom",t+h,t+3*h).points.length,2);assert.equal(gapCount(s),1);assert.equal(nearestPoint(s,t+2.8*h).n,22);});
test("aggregate bounds and retained sample counts",()=>{assert.equal(validateSeries({...s,points:[{at:t,n:20,lo:22,hi:23},{at:t+h,n:21}]}),null);assert.deepEqual(mergeSeries({metrics:[{series:s}]},{metrics:[]})[0].points,s.points);});
test("captured readings retain observation scope and do not coerce strings",()=>{const card={historyCaptures:[{at:t,metrics:[{label:"Inbox",value:0}]},{at:t+h,metrics:[{label:"Inbox",value:"4"}]},{at:t+2*h,metrics:[{label:"Inbox",value:7}]}]};assert.deepEqual(capturedSeries(card,"Inbox","count").points.map(p=>p.n),[0,7]);});
test("escaped models and accessible inspection",()=>{const html=wrapSeries({...s,label:"<script>"},()=>"<svg/>");assert.match(html,/data-chart-point/);assert.match(html,/disabled/);assert.doesNotMatch(html,/<script>/);});

test("daily climate uses weighted measured bins, true extrema and sample totals",()=>{const d=dailyClimate({...s,points:[...s.points,{at:t+24*h,n:24,lo:23,hi:25,samples:2}]});assert.equal(d.points[0].n,251/12);assert.equal(d.points[0].samples,12);assert.equal(d.points[0].lo,19);assert.equal(d.points[1].hi,25);});
test("sleep distribution uses only actual daily source values",()=>{const d=sleepDistribution({label:"Fitbit sleep",unit:"h",kind:"daily",points:[5,6,6.9,7,8,9,10,null].map((n,i)=>({at:t+i*24*h,n}))});assert.deepEqual(d.parts.map(p=>p.value),[1,2,3,1]);assert.equal(d.total,7);});
test("latency deduplicates responding URLs and excludes outages",()=>{assert.deepEqual(estateLatency([{url:"https://a.example",live:"up",ms:100},{url:"https://a.example/",live:"up",ms:100},{url:"https://b.example",live:"locked",ms:300},{url:"https://c.example",live:"down",ms:900}]),{median:200,count:2});});

import {recordQuarterHour,captureCoverage,publicHistorySeries} from "../site/monitor-contract.mjs";
import {regularCoverage} from "../site/analytics.mjs";
import {drawSeries} from "../site/cards.mjs";
test("quarter-hour capture preserves real times and deduplicates slots",()=>{const q=900000,at=t+10*q;const row=(time,n)=>({t:new Date(time).toISOString(),temp_c:n});let r=recordQuarterHour([],row(at,20),at);r=recordQuarterHour(r,row(at+1000,21),at+1000);assert.equal(r.length,1);r=recordQuarterHour(r,row(at+q,22),at+q);r=recordQuarterHour(r,row(at+3*q,24),at+3*q);assert.equal(r.length,3);assert.equal(captureCoverage(r,"temp_c",at+4*q).recorded,3);const [s]=publicHistorySeries(r,"temp_c","°C","Outdoor temperature",at+4*q);assert.equal(s.cadenceMs,q);assert.equal(gapCount(s),1);assert.deepEqual(regularCoverage(s),{recorded:3,expected:4,percent:75});});
test("chart display modes preserve missing samples and render dashed guides separately",()=>{const q=900000,model={label:"Monitor samples",unit:"°C",kind:"sampled",cadenceMs:q,points:[{at:t,n:20},{at:t+q,n:21},{at:t+2*q,n:null},{at:t+3*q,n:23}]};const html=drawSeries(model);assert.match(html,/class="chart-gap-bridge"/);assert.match(html,/stroke-dasharray="4 4"/);assert.match(html,/class="chart-all-points"/);assert.match(html,/Missing/);assert.equal(model.points[2].n,null);assert.equal(regularCoverage(model).percent,75);});
