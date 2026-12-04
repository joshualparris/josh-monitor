import {test} from "node:test";
import assert from "node:assert/strict";
import {metricExplanation,isEstateScore} from "../site/metric-glossary.mjs";
import {metricLabel} from "../site/metric-help.mjs";
test("estate scores have source-specific explanations and unknown formula",()=>{assert.match(metricExplanation("jd2-estate","Dominance score"),/exact formula is not documented/);assert.equal(isEstateScore("jd2-estate","Dominance score"),true);assert.equal(isEstateScore("other","Dominance score"),false);assert.match(metricExplanation("other","Dominance score"),/no verified metric definition/);});
test("common readings and honest fallback",()=>{assert.match(metricExplanation("inkbird","Humidity"),/Relative humidity/);assert.match(metricExplanation("fitbit","HRV"),/milliseconds/);assert.match(metricExplanation("other","Custom widget"),/no verified metric definition/);});
test("tooltip label escaped and referenced by unique accessible id",()=>{const a=metricLabel("unknown","<script>"),b=metricLabel("unknown","<script>");assert.doesNotMatch(a,/<script>/);assert.match(a,/aria-describedby="metric-help-\d+"/);assert.match(a,/role="tooltip"/);assert.notEqual(a,b);});
