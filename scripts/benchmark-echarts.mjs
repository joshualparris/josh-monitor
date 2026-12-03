import {chromium} from "playwright";
import {readFileSync,writeFileSync} from "node:fs";
import {gzipSync} from "node:zlib";
const fixture={label:"Synthetic hourly temperature",unit:"°C",kind:"hourly",points:Array.from({length:720},(_,i)=>({at:Date.UTC(2026,0,1)+i*3600000,n:i%17===0?null:20+Math.sin(i/10)}))};
const b=await chromium.launch({headless:true});
try{
 const page=await b.newPage();
 await page.setContent('<div id="chart" style="width:600px;height:240px"></div>');
 const native=readFileSync("native.js","utf8"),echarts=readFileSync("prototype.js","utf8");
 await page.addScriptTag({content:native});await page.addScriptTag({content:echarts});
 const measures=await page.evaluate(s=>{const el=document.getElementById("chart"),times={native:[],echarts:[]};for(let i=0;i<7;i++){let t=performance.now();el.innerHTML=Native.drawSeries(s);el.getBoundingClientRect();times.native.push(performance.now()-t);el.replaceChildren();t=performance.now();const c=Trial.renderPrototype(el,s);el.getBoundingClientRect();times.echarts.push(performance.now()-t);c.dispose();el.replaceChildren();}return times;},fixture);
 const median=a=>a.sort((x,y)=>x-y)[Math.floor(a.length/2)];
 const result={fixture:"720 synthetic hourly points; native includes accessible table; ECharts includes SVG, line, bar, zoom, tooltip, ARIA",native:{gzipBytes:gzipSync(native).length,medianMs:median(measures.native)},echarts:{gzipBytes:gzipSync(echarts).length,medianMs:median(measures.echarts)},decision:"Keep native pending comparable accessibility, min/max and performance parity."};
 writeFileSync("benchmark.json",JSON.stringify(result,null,2));console.log(JSON.stringify(result,null,2));
}finally{await b.close();}
