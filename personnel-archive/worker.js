// Scheduled-only job. No externally accessible maintenance endpoint.
const enc=new TextEncoder();
async function rpc(env,fn,body={}){
 const origin=String(env.SUPABASE_URL||'').replace(/\/$/,'');
 if(!/^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(origin)||!env.SUPABASE_SERVICE_ROLE_KEY)throw Error('Archive configuration missing');
 const k=env.SUPABASE_SERVICE_ROLE_KEY,r=await fetch(origin+'/rest/v1/rpc/'+fn,{method:'POST',redirect:'manual',headers:{apikey:k,Authorization:'Bearer '+k,'Content-Type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(20000)});
 if(!r.ok)throw Error('Archive RPC '+fn+' HTTP '+r.status);return r.json();
}
export async function pack(snapshot){
 if(typeof snapshot!=='string')throw Error('Invalid archive snapshot');
 const raw=enc.encode(snapshot);
 if(raw.length>5000000)throw Error('Archive batch exceeds 5 MB; no deletion');
 const bytes=new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer());
 const decoded=new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
 if(raw.length!==decoded.length||raw.some((v,i)=>v!==decoded[i]))throw Error('Archive gzip verification failed');
 const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),x=>x.toString(16).padStart(2,'0')).join('');
 let binary='';for(let i=0;i<bytes.length;i+=8192)binary+=String.fromCharCode(...bytes.subarray(i,i+8192));
 return {p_snapshot:snapshot,p_gzip:btoa(binary),p_hash:hash};
}
async function prepare(env){
 const batch=await rpc(env,'katc_v11922_archive_prepare');
 if(!batch||typeof batch.snapshot!=='string'||!Number.isInteger(batch.count)||batch.count<0||batch.count>20)throw Error('Invalid archive batch');
 if(enc.encode(batch.snapshot).length>5000000)throw Error('Archive batch exceeds 5 MB; no deletion');
 const rows=JSON.parse(batch.snapshot);if(!Array.isArray(rows)||rows.length!==batch.count)throw Error('Invalid archive snapshot count');
 return batch;
}
export async function archive(env){let count=0;for(let i=0;i<20;i++){
 const batch=await prepare(env);if(!batch.count)break;
 const n=await rpc(env,'katc_v11922_archive_commit',await pack(batch.snapshot));if(n===0)break;if(n!==batch.count)throw Error('Archive count mismatch');count+=n;
 }console.log('Personnel log archive count:',count);return count;
}
export async function scheduledJob(env){if(env.ARCHIVE_ENABLED!=='true'){const batch=await prepare(env);if(batch.count)await pack(batch.snapshot);console.log('Personnel archive dry run, eligible batch size:',batch.count);return 0;}return archive(env);}
export default {async scheduled(_event,env,ctx){ctx.waitUntil(scheduledJob(env));},fetch(){return new Response('Not found',{status:404});}};
