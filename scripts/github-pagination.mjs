// Follow actual GitHub Link cursors, never synthesize pagination URLs.
export function nextPage(link,current){
 const next=String(link??"").split(/,\s*(?=<)/).find(x=>/;\s*rel="next"/.test(x));if(!next)return null;
 const raw=next.match(/<([^>]+)>/)?.[1];if(!raw)throw Error("Malformed next link");
 const u=new URL(raw),c=new URL(current);if(u.origin!=="https://api.github.com"||u.pathname!==c.pathname||u.username||u.password||u.hash)throw Error("Unexpected GitHub pagination target");return u.href;
}
export async function paginated(fetchPage,initial,{maxPages=100}={}){
 let url=initial,pages=0,items=[],seen=new Set(),complete=false,error=null;
 while(url&&pages<maxPages){if(seen.has(url)){error="pagination loop";break;}seen.add(url);
  try{const r=await fetchPage(url);if(!r?.res?.ok||!Array.isArray(r.body)){error="HTTP "+(r?.res?.status??"unavailable");break;}items.push(...r.body);pages++;url=nextPage(r.res.headers.get("link"),url);if(!url){complete=true;break;}}catch{error="request or pagination failed";break;}
 }
 return {items,pages,complete,error:error??(complete?null:"page safety limit reached")};
}
export async function boundedMap(items,limit,fn){const out=new Array(items.length);let cursor=0;await Promise.all(Array.from({length:Math.min(limit,items.length)},async()=>{while(cursor<items.length){const i=cursor++;out[i]=await fn(items[i]);}}));return out;}
