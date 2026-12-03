import {test} from "node:test";
import assert from "node:assert/strict";
import {targetsFor,publicUrl,httpState} from "./dashboards";
test("canonical primary routes merge duplicate evidence; artifacts remain links",()=>{
 const p={id:"a",repo:"owner/app",category:"Test",name:"App",url:"https://example.com/",status:"live",partition:"public"};
 const rows=targetsFor([p],[{category:"Old",name:"Alias",url:"https://example.com",repo:"owner/app",kind:"site",note:"recovered"},{category:"Old",name:"Drive",url:"https://drive.google.com/file/d/a/view",repo:null,kind:"artifact"}]);
 assert.equal(rows.length,2);assert.equal(rows[0].note,"recovered");assert.equal(rows[1].kind,"link");
});
test("public target validation and honest status classification",()=>{
 for(const u of ["http://example.com","https://127.0.0.1","https://a.local","https://user:pw@example.com"])assert.equal(publicUrl(u),undefined);
 assert.equal(httpState(200,"https://vercel.com/login"),"locked");assert.equal(httpState(429,"https://example.com"),"none");assert.equal(httpState(200,"https://example.com"),"up");assert.equal(httpState(404,"https://example.com"),"down");
});
