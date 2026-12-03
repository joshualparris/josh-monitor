// Synthetic prototype, never included in the deployed dashboard.
import {init,use} from "echarts/core";
import {LineChart,BarChart} from "echarts/charts";
import {GridComponent,TooltipComponent,DataZoomComponent,AriaComponent} from "echarts/components";
import {SVGRenderer} from "echarts/renderers";
use([LineChart,BarChart,GridComponent,TooltipComponent,DataZoomComponent,AriaComponent,SVGRenderer]);
export function renderPrototype(el,s){
 const c=init(el,null,{renderer:"svg",width:600,height:240});
 const data=[];const gap={hourly:3600000,daily:86400000,monthly:32*86400000,sampled:5400000}[s.kind];
 s.points.forEach((p,i)=>{if(i&&p.at-s.points[i-1].at>gap)data.push([s.points[i-1].at+1,null]);data.push([p.at,p.n]);});
 c.setOption({animation:false,aria:{enabled:true},tooltip:{trigger:"axis"},grid:{left:65,right:15,top:10,bottom:50},xAxis:{type:"time"},yAxis:{type:"value",name:s.unit,scale:true},dataZoom:[{type:"inside"},{type:"slider"}],series:[{name:s.label,type:s.unit==="steps"||s.unit==="h"?"bar":"line",connectNulls:false,data}]});
 return c;
}
