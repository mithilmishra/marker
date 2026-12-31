/* keeps the page itself at hand, so that it still opens where nothing can reach it; with a connection it always asks for the newest one */
const C='marker-19', A=['./','base.webp','n.webp','g1.webp','g2.webp','g3.webp','g4.webp','strike.mp3','keys.mp3'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(C).then(c=>c.addAll(A)));self.skipWaiting()});
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(n=>n!==C&&!n.startsWith('film-')).map(n=>caches.delete(n)))).then(()=>self.clients.claim())));

/* hands the film out as a server would, to browsers that are clumsy with a big one in memory. The key is there only once the page has it */
const P=8<<20, PART=1<<22, un=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0)); let f=null;
const open=async(tag,id)=>{if(f&&f.tag===tag&&f.id===id)return f;const box=await caches.open('film-'+tag),o=await(await box.match('film/open')).json();if(o.id!==id)throw id;
 return f={tag,id,n:o.n,all:o.bytes-16*o.n,iv:un(o.iv),box,near:new Map,key:await crypto.subtle.importKey('raw',un(o.key),'AES-GCM',false,['decrypt'])}};
const piece=(f,n)=>{let p=f.near.get(n);if(!p){p=(async()=>{const iv=new Uint8Array(12);iv.set(f.iv);new DataView(iv.buffer).setUint32(8,n);return crypto.subtle.decrypt({name:'AES-GCM',iv},f.key,await(await f.box.match('film/'+f.id+String(n).padStart(3,'0')+'?'+f.tag)).arrayBuffer())})();p.catch(()=>f.near.delete(n))}
 f.near.delete(n);f.near.set(n,p);while(f.near.size>3)f.near.delete(f.near.keys().next().value);return p};
const rest=ms=>new Promise(r=>setTimeout(r,ms)), HEAD=16<<20, PACE=8389;       /* PACE: bytes in a thousandth of a second, 8 MB a second */
const hand=async(q,tag,id)=>{const f=await open(tag,id),h={'Content-Type':'video/mp4','Accept-Ranges':'bytes','Cache-Control':'no-store'},m=/^bytes=(\d*)-(\d*)/.exec(q.headers.get('range')||'');
 /* exactly the bytes that were asked for: a phone takes a shorter answer for a broken one. A long stretch flows: 16 MB at once, the rest several times as fast as the film needs it, so that it doesn't pile up in memory */
 const flow=(a,z)=>{let at=a;const t0=Date.now();return new ReadableStream({async pull(c){for(let w;(w=(at-a-HEAD)/PACE-(Date.now()-t0))>0;)await rest(Math.min(w,1000));const n=Math.floor(at/P),e=Math.min((n+1)*P,at+(1<<20),z+1);c.enqueue(new Uint8Array((await piece(f,n)).slice(at-n*P,e-n*P)));at=e;if(at>z)c.close()}},{highWaterMark:1})};
 if(!m||!(m[1]||m[2]))return new Response(flow(0,f.all-1),{headers:{...h,'Content-Length':String(f.all)}});
 const s=m[1]?+m[1]:Math.max(0,f.all-m[2]), e=m[1]&&m[2]?Math.min(+m[2],f.all-1):f.all-1; if(s>e)return new Response(null,{status:416,headers:{'Content-Range':'bytes */'+f.all}});
 const some=b=>new Response(b,{status:206,statusText:'Partial Content',headers:{...h,'Content-Range':'bytes '+s+'-'+e+'/'+f.all,'Content-Length':String(e+1-s)}}); if(e+1-s>PART)return some(flow(s,e));
 const n=Math.floor(s/P), z=Math.floor(e/P), b=new Uint8Array(e+1-s); b.set(new Uint8Array(await piece(f,n)).subarray(s-n*P,e+1-n*P)); if(z>n)b.set(new Uint8Array(await piece(f,z)).subarray(0,e+1-z*P),z*P-s); if((z+1)*P-e<=PART&&z+1<f.n)piece(f,z+1).catch(()=>{});
 return some(b)};

self.addEventListener('fetch',e=>{const u=new URL(e.request.url),w=/\/film\/play-(\w+)-(\w+)\.mp4$/.exec(u.pathname);if(e.request.method!=='GET'||u.origin!==location.origin)return;
 if(w)return e.respondWith(hand(e.request,w[1],w[2]).catch(()=>Response.error()));if(u.pathname.includes('/film/'))return;
 e.respondWith((e.request.mode==='navigate'?fetch(e.request.url,{cache:'no-cache'}):fetch(e.request,{cache:'no-cache'})).then(r=>{if(r.ok){const k=r.clone();caches.open(C).then(c=>c.put(e.request,k))}return r}).catch(()=>caches.match(e.request,{ignoreSearch:true}).then(r=>r||Response.error())))});
