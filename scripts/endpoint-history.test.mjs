import {test} from "node:test";
import assert from "node:assert/strict";
import {endpointHistory,endpointSeries} from "../site/endpoint-history.mjs";
const t=Date.UTC(2026,11,3,4),url="https://example.com/";
test("actual endpoint observations retained without inferred availability or outage latency",()=>{const old={generatedAt:new Date(t-3600000).toISOString(),dash:[{url,live:"locked",note:"locked (HTTP 403)",ms:120}]};const now={generatedAt:new Date(t).toISOString(),dash:[{url,live:"down",note:"Unreachable or timeout",ms:250},{url:"https://other.example/",live:"none",note:"Historical/local source; not an HTTP probe"}]};const h=endpointHistory(now,old,t);assert.equal(h.length,1);assert.deepEqual(h[0].points.map(p=>[p.state,p.ms]),[["locked",120],["down",null]]);assert.equal(endpointSeries(h[0]),null);});
test("never retain credential-bearing query URLs",()=>{assert.equal(endpointHistory({generatedAt:new Date(t).toISOString(),dash:[{url:"https://example.com/?token=test",live:"up",note:"up (HTTP 200)",ms:42}]},null,t).length,0);});
