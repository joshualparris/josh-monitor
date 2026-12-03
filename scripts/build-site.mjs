// Bundle the complete module graph into the HTML so mixed CDN/browser cache revisions cannot break imports.
import {readFileSync,writeFileSync,mkdtempSync,rmSync} from "node:fs";
import {execFileSync} from "node:child_process";
import {resolve,join} from "node:path";
const site=resolve("site"),file=join(site,"index.html"),html=readFileSync(file,"utf8");
const match=html.match(/<script type="module">([\s\S]*?)<\/script>/);
if(!match||!match[1].includes('from "./monitor-contract.mjs"'))throw Error("Expected unbundled module entry");
const tmp=mkdtempSync(join(site,".bundle-"));
try{
 const entry=join(tmp,"entry.mjs"),out=join(tmp,"app.js");
 // Original imports are relative to site/, not the temporary directory.
 writeFileSync(entry,match[1].replace(/from "\.\//g,'from "../'));
 execFileSync("npx",["--yes","esbuild@0.25.12",entry,"--bundle","--format=iife","--platform=browser","--target=es2022","--outfile="+out],{stdio:"inherit"});
 const bundle=readFileSync(out,"utf8").replace(/<\/script/gi,"<\\/script");
 const revision=process.env.GITHUB_SHA||"local";
 if(!/^(?:[a-f0-9]{40}|local)$/.test(revision))throw Error("Invalid build revision");
 const final=html.replace(match[0],()=>'<script type="module">\n'+bundle+'\n</script>').replace("</head>",'<meta name="monitor-build" content="'+revision+'"></head>');
 writeFileSync(file,final);
 console.log("Self-contained dashboard bundle built: "+revision);
}finally{rmSync(tmp,{recursive:true,force:true});}
