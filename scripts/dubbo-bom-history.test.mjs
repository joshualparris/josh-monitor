import {test} from "node:test";
import assert from "node:assert/strict";
import {mergeBomArchive,updateBomArchive} from "./dubbo-bom-history.mjs";
const now = Date.parse("2026-12-04T00:00:00Z"), h = 3600000;
const station = (points,id="bom-95719") => ({id,operator:"Bureau of Meteorology",category:"Weather",series:[{parameter:"Temperature",unit:"°C",points}]});
test("retains older measured readings, deduplicates and rejects invalid/private/future data",()=>{
  const previous=mergeBomArchive(null,{stations:[station([[now-100*h,20],[now-2*h,21],[now-40*24*h,7]])]},now);
  const result=mergeBomArchive(previous,{stations:[station([[now-2*h,22],[now-h,23],[now+h,99],[now-3*h,null]]),station([[now-h,24]],"private-inkbird")]},now);
  assert.deepEqual(result.stations,[{id:"bom-95719",series:[{parameter:"Temperature",unit:"°C",points:[[now-100*h,20],[now-2*h,22],[now-h,23]]}]}]);
});
test("an upstream failure preserves valid prior readings",async()=>{
  const previous=mergeBomArchive(null,{stations:[station([[now-h,20]])]},now);
  assert.deepEqual(await updateBomArchive(previous,now,async()=>{throw Error("offline")}),previous);
});
