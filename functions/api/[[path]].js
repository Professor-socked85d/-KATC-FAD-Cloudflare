// Cloudflare Pages server-only API. Legacy Supabase anon and service_role keys are required.
const APP='fad';
const enc=new TextEncoder();
const hex=a=>Array.from(new Uint8Array(a),x=>x.toString(16).padStart(2,'0')).join('');
const random=()=>hex(crypto.getRandomValues(new Uint8Array(32)));
const sha=async s=>hex(await crypto.subtle.digest('SHA-256',enc.encode(s)));
const eq=(a,b)=>typeof a==='string'&&typeof b==='string'&&a.length===b.length&&[...a].reduce((n,c,i)=>n|(c.charCodeAt(0)^b.charCodeAt(i)),0)===0;
const cookieName='__Host-portal-session';
const cookie=(v,age=28800)=>`${cookieName}=${v}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${age}`;
const baseHeaders={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','X-Frame-Options':'DENY','X-Permitted-Cross-Domain-Policies':'none','Permissions-Policy':'camera=(), microphone=(), geolocation=()'};
const reply=(v,status=200,headers={})=>new Response(JSON.stringify(v),{status,headers:{...baseHeaders,'Content-Type':'application/json; charset=utf-8',...headers}});
function fail(status,message){throw Object.assign(new Error(message),{status})}
async function readBoundedBody(request,maxBytes){
 const declared=Number(request.headers.get('Content-Length')||0);if(declared>maxBytes)fail(413,'요청 크기 제한을 초과했습니다.');
 if(!request.body)return new Uint8Array();const reader=request.body.getReader(),chunks=[];let total=0;
 try{while(true){const {done,value}=await reader.read();if(done)break;total+=value.byteLength;if(total>maxBytes){await reader.cancel();fail(413,'요청 크기 제한을 초과했습니다.');}chunks.push(value);}}finally{try{reader.releaseLock()}catch{}}
 const out=new Uint8Array(total);let offset=0;for(const chunk of chunks){out.set(chunk,offset);offset+=chunk.byteLength;}return out;
}
const validName=n=>typeof n==='string'&&/^[a-z0-9_.-]{3,80}$/.test(n);
const validPassword=p=>typeof p==='string'&&p.length>=8&&p.length<=512;
const email=n=>n+'@accounts.example.com';
// A fresh internal email avoids collisions with retained Supabase Auth records.
const newAuthEmail=()=>email('katc-'+random().slice(0,40));
const profileEmail=p=>p.auth_login_email||email(p.username);
const retiredName=n=>n.startsWith('deleted-');
const str=(v,max=3000)=>String(v??'').trim().slice(0,max);
const q=encodeURIComponent;
const roles=['외무부장','외무차장','외무비서관'];
const fields={public_leadership:'name',allies:'code name relation status date discord group agreement tours notes country',agreements:'title name url discord group note',hall:'role name term note',gallery:'title date url note',history:'title date url note',tours:'title date status note'};
const required={public_leadership:[],allies:['code','name','relation','status'],agreements:['title','name','url'],hall:['role','name'],gallery:['title','url'],history:['title'],tours:['title']};
const fileTypes={'pdf':'application/pdf','docx':'application/vnd.openxmlformats-officedocument.wordprocessingml.document','png':'image/png','jpg':'image/jpeg','jpeg':'image/jpeg','txt':'text/plain'};
// Optional owner TOTP (RFC 6238); secrets remain in Cloudflare Secrets.
async function totpStep(secret,code,now=Date.now()){
 if(typeof code!=='string'||!/^\d{6}$/.test(code))return null;
 const chars='ABCDEFGHIJKLMNOPQRSTUVWXYZ234567',clean=String(secret||'').replace(/[ \t=]/g,'').toUpperCase();
 if(!/^[A-Z2-7]{26,128}$/.test(clean))return null;
 let buf=0,bits=0,bytes=[];for(const c of clean){buf=(buf<<5)|chars.indexOf(c);bits+=5;if(bits>=8){bits-=8;bytes.push((buf>>bits)&255);}}
 const key=await crypto.subtle.importKey('raw',new Uint8Array(bytes),{name:'HMAC',hash:'SHA-1'},false,['sign']);
 const current=Math.floor(now/30000);for(const step of [current,current-1,current+1]){const counter=new Uint8Array(8);new DataView(counter.buffer).setBigUint64(0,BigInt(step));const mac=new Uint8Array(await crypto.subtle.sign('HMAC',key,counter));const i=mac[mac.length-1]&15;const value=(new DataView(mac.buffer).getUint32(i)&0x7fffffff)%1000000;if(eq(String(value).padStart(6,'0'),code))return step;}return null;
}
export async function onRequest({request,env}){
 const url=new URL(request.url),path=url.pathname.replace(/^\/api\//,'').replace(/\/$/,''),post=request.method==='POST';
 if(!env.SUPABASE_URL||!env.SUPABASE_ANON_KEY||!env.SUPABASE_SERVICE_ROLE_KEY)return reply({error:'서버 환경변수가 설정되지 않았습니다.'},503);
 const base=env.SUPABASE_URL.replace(/\/$/,'');
 if(!/^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(base))return reply({error:'SUPABASE_URL 설정 오류'},503);
 const key=env.SUPABASE_SERVICE_ROLE_KEY,anon=env.SUPABASE_ANON_KEY;
 async function remote(p,{method='GET',body,headers={},auth=key,raw=false}={}){
  const isRaw=body instanceof ArrayBuffer||body instanceof Blob;
  const signal=AbortSignal.timeout(isRaw?30000:12000);
  let res;try{res=await fetch(base+p,{method,redirect:'manual',headers:{apikey:auth,Authorization:'Bearer '+auth,...(body!==undefined?{'Content-Type':isRaw?'application/octet-stream':'application/json'}:{}),...headers},...(body!==undefined?{body:isRaw?body:JSON.stringify(body)}:{}),signal});}catch(e){if(signal.aborted)fail(504,'저장소 응답 시간이 초과되었습니다. 잠시 후 다시 시도하세요.');throw e;}
  if(res.status>=300&&res.status<400)fail(503,'저장소 리디렉션이 차단되었습니다.');
  if(!res.ok){if(p.startsWith('/auth/v1/token'))fail(res.status===429?429:401,res.status===429?'로그인 시도 횟수를 초과했습니다.':'아이디 또는 비밀번호가 올바르지 않습니다.');console.warn('Upstream',res.status,p.split('?')[0]);fail(res.status===409?409:503,res.status===409?'이미 존재하는 항목입니다.':'저장소 연결에 실패했습니다. 설정을 확인하세요.');}
  if(raw)return res;const t=await res.text();return t?JSON.parse(t):null;
 }
 async function dispatch(actor,action,payload){return rpc('katc_dispatch',{actor,action,payload})}
 async function rpc(fn,body){const signal=AbortSignal.timeout(12000);let res;try{res=await fetch(base+'/rest/v1/rpc/'+fn,{method:'POST',redirect:'manual',headers:{apikey:key,Authorization:'Bearer '+key,'Content-Type':'application/json'},body:JSON.stringify(body),signal});}catch(e){if(signal.aborted)fail(504,'데이터베이스 처리 시간이 초과되었습니다. 잠시 후 다시 시도하세요.');throw e;}if(res.status>=300&&res.status<400)fail(503,'데이터베이스 리디렉션이 차단되었습니다.');if(!res.ok){let e={};try{e=await res.json()}catch{};console.warn('RPC failed',fn,typeof e.code==='string'?e.code:'unknown');fail(e.code==='42501'?403:e.code==='40001'||e.code==='23505'?409:['22023','22P02','23502','23503','23514','22007'].includes(e.code)?400:503,e.message==='independent identity verification required'?'별도의 신뢰할 수 있는 Roblox 계정 확인이 필요하거나 이미 연결된 계정입니다.':e.message==='personnel mutation limit'?'5분당 인사 변경 횟수 제한에 도달했습니다.':e.message==='personnel frozen'?'긴급 인사 수정 잠금이 적용되어 있습니다.':e.code==='42501'?'접근 권한이 없습니다.':e.code==='40001'?'다른 관리자가 수정했습니다. 다시 조회하세요.':'요청을 처리하지 못했습니다. 입력값과 서버 설정을 확인하세요.')}return res.json()}
 async function enforceRate(scope,identity,limit,windowSeconds,critical=false){
  const required=env.REQUIRE_SECURITY_LIMITER==='true'||critical;
  if(!env.SECURITY_LIMITER){if(required)fail(503,'보안 요청 제한기가 연결되지 않았습니다. 관리자에게 문의하세요.');return;}
  let response;try{const id=env.SECURITY_LIMITER.idFromName(await sha(scope+'|'+identity));const stub=env.SECURITY_LIMITER.get(id);response=await stub.fetch('https://security-limiter/check',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({limit,windowSeconds}),signal:AbortSignal.timeout(3000)});}catch(e){if(required)fail(503,'보안 요청 제한기를 사용할 수 없습니다.');console.error('Rate limiter unavailable');return;}
  if(!response.ok){if(required)fail(503,'보안 요청 제한기를 사용할 수 없습니다.');console.error('Rate limiter returned',response.status);return;}
  let decision;try{decision=await response.json();if(typeof decision.allowed!=='boolean')throw Error();}catch{if(required)fail(503,'요청 제한기 오류');return;}if(!decision.allowed){const retry=Math.max(1,Number(decision.retryAfter)||1);fail(429,'요청이 너무 많습니다. '+retry+'초 후 다시 시도하세요.');}
 }
 function jpeg(b){const bytes=Uint8Array.from(atob(b),c=>c.charCodeAt(0));return new Response(bytes,{headers:{...baseHeaders,'Content-Type':'image/jpeg','Content-Security-Policy':"default-src 'none'",'Cross-Origin-Resource-Policy':'same-origin'}})}
 const db=(table,query='',opts={})=>remote('/rest/v1/'+table+(query?'?'+query:''),opts);
 const add=(table,body)=>db(table,'',{method:'POST',body,headers:{Prefer:'return=representation'}});
 const patch=(table,query,body)=>db(table,query,{method:'PATCH',body,headers:{Prefer:'return=representation'}});
 const remove=(table,query)=>db(table,query,{method:'DELETE'});
 const audit=(actor,action,target='')=>add('portal_audit',{actor,action,target});
 const profile=async name=>(await db('portal_profiles','username=eq.'+q(name)+'&limit=1'))[0];
 const token=request.headers.get('Cookie')?.split(';').map(x=>x.trim()).find(x=>x.startsWith(cookieName+'='))?.split('=')[1]||'';
 async function session(skipMembership=false){if(!/^[0-9a-f]{64}$/.test(token))return null;const h=await sha(token);const s=(await db('portal_sessions','token=eq.'+h+'&expires=gt.'+q(new Date().toISOString())+'&limit=1'))[0];if(!s)return null;const p=(await db('portal_profiles','id=eq.'+q(s.user_id)+'&enabled=eq.true&deleted_at=is.null&limit=1'))[0];if(p&&p.role==='owner'&&env.KATC_ADMIN_TOTP_SECRET&&!s.mfa_verified)return null;if(p&&!skipMembership)await checkLinked(p);return p?{...p,csrf:s.csrf,token:h,owner:p.username==='admin'&&p.role==='owner'}:null}
 const authRequired=async()=>{const s=await session(path==='logout');if(!s||post&&!eq(request.headers.get('X-CSRF-Token'),s.csrf))fail(403,'인증 또는 접근 권한이 필요합니다.');return s};
 const loginInfo=async s=>s?{user:s.username,owner:s.username==='admin'&&s.role==='owner',role:s.role,clearance:s.clearance,csrf:s.csrf,discord_linked:!!s.discord_user_id,discord_approved:!!s.discord_approved,identity_verified:s.identity_verified!==false,roblox_username:s.roblox_username||null,roblox_picture:s.roblox_picture||null,fad_edit:await remote('/rest/v1/rpc/katc_dispatch',{method:'POST',body:{actor:s.id,action:'fad_check',payload:{}}})}:{user:null};
 // Roblox OAuth and membership verification (V32). No Roblox passwords or OAuth tokens are stored.
 const oauthKeys=['ROBLOX_CLIENT_ID','ROBLOX_CLIENT_SECRET','ROBLOX_GROUP_ID','ROBLOX_REDIRECT_URI','ROBLOX_GROUP_API_KEY'];
 const configured=oauthKeys.some(k=>!!env[k]);
 const ready=oauthKeys.every(k=>!!env[k]) && String(env.ROBLOX_GROUP_ID)==='12301322' && env.ROBLOX_REDIRECT_URI===url.origin+'/api/auth/roblox/callback';
 const flowCookieName='__Host-katc-roblox';
 const flowCookie=(v,age=600)=>`${flowCookieName}=${v}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${age}`;
 const flowRaw=request.headers.get('Cookie')?.split(';').map(x=>x.trim()).find(x=>x.startsWith(flowCookieName+'='))?.slice(flowCookieName.length+1)||'';
 const flowQuery=async()=>/^[0-9a-f]{64}$/.test(flowRaw)?'token_hash=eq.'+await sha(flowRaw)+'&expires=gt.'+q(new Date().toISOString()):null;
 const activeFlow=async()=>{const query=await flowQuery();return query?(await db('portal_roblox_flows',query+'&limit=1'))[0]:null};
 const flowRedirect=(path,cookieValue)=>new Response(null,{status:303,headers:{...baseHeaders,Location:path,...(cookieValue?{'Set-Cookie':cookieValue}:{})}});
 function requireRoblox(){if(!ready)fail(503,'Roblox 인증 또는 그룹 조회 설정이 아직 완료되지 않았습니다. 관리자에게 문의하세요.');}
 function authError(code,status=503){throw Object.assign(new Error('Roblox 인증을 완료하지 못했습니다.'),{status,authCode:code});}
 async function robloxJSON(endpoint,options,stage='group'){
  const upstream=new URL(endpoint);
  if(upstream.origin!=='https://apis.roblox.com')authError(stage+'_endpoint');
  let r;const controller=new AbortController();const timer=setTimeout(()=>controller.abort(),20000);
  try{
   // Older Workers compatibility dates reject redirect:'error' before sending a request.
   // Inspect the response ourselves, never forwarding credentials to a redirect destination.
   r=await fetch(upstream.href,{...options,redirect:'manual',signal:controller.signal});
   if(r.type==='opaqueredirect'||(r.status>=300&&r.status<400)){console.warn('Roblox upstream redirect',stage,r.status);authError(stage+'_redirect');}
   if(!r.ok){console.warn('Roblox upstream HTTP',stage,r.status);authError(stage+'_'+([400,401,403,404,429].includes(r.status)?r.status:'upstream'));}
   try{return await r.json()}catch(e){if(controller.signal.aborted)authError(stage+'_timeout');authError(stage+'_response');}
  }catch(e){if(e.authCode)throw e;const kind=controller.signal.aborted||e.name==='TimeoutError'?'timeout':'network';console.warn('Roblox upstream transport',stage,kind);authError(stage+'_'+kind);}
  finally{clearTimeout(timer);}
 }
 async function isMember(id){requireRoblox();if(!/^[1-9][0-9]{0,19}$/.test(String(id)))fail(400,'Roblox 사용자 ID 오류');const endpoint=new URL('https://apis.roblox.com/cloud/v2/groups/12301322/memberships');endpoint.searchParams.set('filter',`user == 'users/${id}'`);endpoint.searchParams.set('maxPageSize','100');let count=0;while(count++<10){const r=await robloxJSON(endpoint.toString(),{headers:{'x-api-key':env.ROBLOX_GROUP_API_KEY,Accept:'application/json'}});if(!Array.isArray(r.groupMemberships)&&r.groupMemberships!==undefined)fail(503,'Roblox 그룹 응답 오류');if(r.groupMemberships?.some(m=>m.user===`users/${id}`))return true;if(!r.nextPageToken)return false;endpoint.searchParams.set('pageToken',r.nextPageToken);}fail(503,'Roblox 그룹 조회가 완료되지 않았습니다.');}
 async function verifyMember(id){if(!await isMember(id))throw Object.assign(new Error('지정된 Roblox 그룹에 가입되어 있지 않습니다. 가입 승인 후 다시 시도하세요.'),{status:403,authCode:'not_member'});}
 async function checkLinked(p,force=false){if(p.discord_user_id)return dcCheck(p,force);if(!p.roblox_user_id||p.role==='owner')return;if(!force&&p.roblox_checked_at&&Date.now()-Date.parse(p.roblox_checked_at)<300000)return;await verifyMember(p.roblox_user_id);await patch('portal_profiles','id=eq.'+q(p.id),{roblox_checked_at:new Date().toISOString()});}
 async function beginRoblox(mode,actor=null){requireRoblox();const allowed=await remote('/rest/v1/rpc/portal_login_attempt',{method:'POST',body:{p_key:await sha('roblox|'+(request.headers.get('CF-Connecting-IP')||'unknown'))}});if(!allowed)fail(429,'인증 시도 횟수를 초과했습니다.');const raw=random(),state=random(),verifier=random();const challenge=btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.digest('SHA-256',enc.encode(verifier))))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');await remove('portal_roblox_flows','expires=lt.'+q(new Date().toISOString()));await add('portal_roblox_flows',{token_hash:await sha(raw),state,verifier,mode,actor,expires:new Date(Date.now()+600000).toISOString()});const auth=new URL('https://apis.roblox.com/oauth/v1/authorize');auth.search=new URLSearchParams({client_id:env.ROBLOX_CLIENT_ID,redirect_uri:env.ROBLOX_REDIRECT_URI,response_type:'code',scope:'openid profile',state,code_challenge:challenge,code_challenge_method:'S256'});return {url:auth.toString(),cookie:flowCookie(raw)};}
 const accountPage='/roblox-account';
 async function callbackRoblox(){let claimed=false,query=null,step='config';try{
  requireRoblox();step='cookie';query=await flowQuery();if(!query)authError('cookie_missing',403);
  step='session';const f=await activeFlow();if(!f)authError('session_expired',403);
  if(f.stage==='verified')return flowRedirect(accountPage+'?result=verified',flowCookie(flowRaw));
  if(f.stage!=='pending')authError('processing',409);
  if(!eq(url.searchParams.get('state'),f.state))authError('state_mismatch',403);
  if(url.searchParams.has('error')||!url.searchParams.get('code'))authError('cancelled',400);
  step='claim';const claim=await patch('portal_roblox_flows',query+'&stage=eq.pending',{stage:'processing'});if(!claim?.length)authError('processing',409);claimed=true;
  step='token';const t=await robloxJSON('https://apis.roblox.com/oauth/v1/token',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({grant_type:'authorization_code',client_id:env.ROBLOX_CLIENT_ID,client_secret:env.ROBLOX_CLIENT_SECRET,redirect_uri:env.ROBLOX_REDIRECT_URI,code:url.searchParams.get('code'),code_verifier:f.verifier})},'token');step='token_response';if(typeof t.access_token!=='string'||!t.access_token)authError('token_response');
  step='userinfo';const u=await robloxJSON('https://apis.roblox.com/oauth/v1/userinfo',{headers:{Authorization:'Bearer '+t.access_token}},'userinfo');const id=String(u.sub??''),name=String(u.preferred_username??'');if(!/^[1-9][0-9]{0,19}$/.test(id)||! /^(?=.{3,20}$)[A-Za-z0-9_]+$/.test(name))authError('userinfo_response');
  step='group';await verifyMember(id);const picture=typeof u.picture==='string'&&/^https:\/\/[a-z0-9.-]+\.rbxcdn\.com\//i.test(u.picture)?u.picture.slice(0,1000):null;
  step='save';const rows=await patch('portal_roblox_flows',query+'&stage=eq.processing',{stage:'verified',roblox_user_id:id,roblox_username:name,roblox_picture:picture,verifier:'',state:'',expires:new Date(Date.now()+600000).toISOString()});if(!rows?.length)authError('save_failed');
  return flowRedirect(accountPage+'?result=verified',flowCookie(flowRaw));
 }catch(e){const reason=e.authCode||step+'_failed';console.warn('Roblox callback',reason);if(claimed&&query)await remove('portal_roblox_flows',query+'&stage=eq.processing').catch(()=>{});return flowRedirect(accountPage+'?error='+q(reason),claimed?flowCookie('',0):undefined);}}
 async function consumeProof(mode,actor=null){requireRoblox();const f=await activeFlow();if(!f||f.stage!=='verified'||f.mode!==mode||f.actor!==actor)fail(403,'Roblox 인증을 먼저 완료하세요.');await verifyMember(f.roblox_user_id);const query=await flowQuery();const rows=await db('portal_roblox_flows',query+'&stage=eq.verified',{method:'DELETE',headers:{Prefer:'return=representation'}});if(!rows?.length)fail(409,'이미 사용된 인증입니다. 다시 인증하세요.');return f;}
 const robloxFields=f=>({roblox_user_id:f.roblox_user_id,roblox_username:f.roblox_username,roblox_picture:f.roblox_picture,roblox_checked_at:new Date().toISOString()});

 // V1.1.8 Discord/RoDI authentication. No Roblox OAuth required for this flow.
 const discordKeys=['DISCORD_CLIENT_ID','DISCORD_CLIENT_SECRET','DISCORD_GUILD_ID','DISCORD_VERIFIED_ROLE_ID','DISCORD_REDIRECT_URI'];
 const discordReady=discordKeys.every(k=>!!env[k])&&['DISCORD_CLIENT_ID','DISCORD_GUILD_ID','DISCORD_VERIFIED_ROLE_ID'].every(k=>/^\d{17,22}$/.test(env[k]))&&env.DISCORD_REDIRECT_URI===url.origin+'/api/auth/discord/callback';
 const discordMode=env.KATC_AUTH_MODE!=='roblox'; // fail closed if missing configuration; rollback explicitly via env
 const dcName='__Host-katc-discord';
 const dcCookie=(v,age=600)=>`${dcName}=${v}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${age}`;
 const dcRaw=request.headers.get('Cookie')?.split(';').map(x=>x.trim()).find(x=>x.startsWith(dcName+'='))?.slice(dcName.length+1)||'';
 const dcQuery=async()=>/^[a-f0-9]{64}$/.test(dcRaw)?'token_hash=eq.'+await sha(dcRaw)+'&expires=gt.'+q(new Date().toISOString()):null;
 const dcFlow=async()=>{const filter=await dcQuery();return filter?(await db('katc_v118_discord_flows',filter+'&limit=1'))[0]:null;};
 const dcRequire=()=>{if(!discordReady)fail(503,'Discord 인증 설정이 완료되지 않았습니다.');};
 async function dcFetch(p,options={}){const r=await fetch('https://discord.com/api/v10/'+p,{...options,redirect:'manual',signal:AbortSignal.timeout(15000)});if(!r.ok)fail([401,403,404].includes(r.status)?403:503,'Discord 인증 또는 서버 가입 상태를 확인하지 못했습니다. 다시 인증하세요.');return r.json();}
 const bearer=t=>({headers:{Authorization:'Bearer '+t}});
 const dcFail=(code,message,status=403)=>{throw Object.assign(new Error(message),{status,dcCode:code});};
 const dcKey=async()=>crypto.subtle.importKey('raw',await crypto.subtle.digest('SHA-256',enc.encode('katc-v118-discord-token:'+env.DISCORD_CLIENT_SECRET)),{name:'AES-GCM'},false,['encrypt','decrypt']);
 async function dcSeal(t,id){const iv=crypto.getRandomValues(new Uint8Array(12));const data=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:enc.encode(id)},await dcKey(),enc.encode(t));return hex(iv)+':'+hex(data);}
 async function dcOpen(s,id){try{const [iv,data]=s.split(':').map(v=>Uint8Array.from(v.match(/../g),x=>parseInt(x,16)));return new TextDecoder().decode(await crypto.subtle.decrypt({name:'AES-GCM',iv,additionalData:enc.encode(id)},await dcKey(),data));}catch{fail(403,'Discord 재인증이 필요합니다.');}}
 async function dcMember(t){const m=await dcFetch('users/@me/guilds/'+env.DISCORD_GUILD_ID+'/member',bearer(t));if(m.pending===true)dcFail('membership_pending','Discord 서버 가입 심사가 완료되지 않았습니다.');if(!Array.isArray(m.roles)||!m.roles.includes(env.DISCORD_VERIFIED_ROLE_ID))dcFail('verified_role_missing','KATC 서버의 RoDI 인증 역할을 확인하지 못했습니다.');const match=/^(?:\[[^\[\]\r\n]{0,40}\][ \t]+)?(?:\([A-Za-z0-9][A-Za-z0-9 ._/-]{0,39}\)[ \t]+)?([A-Za-z0-9_]{3,20})$/.exec(String(m.nick||'').trim());if(!match)dcFail('nickname_format','RoDI 닉네임 형식이 아닙니다. 서버에서 재인증하세요.');return match[1];}
 async function resolveRoblox(name){const r=await fetch('https://users.roblox.com/v1/usernames/users',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({usernames:[name],excludeBannedUsers:true}),redirect:'manual',signal:AbortSignal.timeout(12000)});if(!r.ok)fail(503,'Roblox 공개 사용자 조회가 실패했습니다.');const a=(await r.json()).data?.[0];if(!a||!/^\d+$/.test(String(a.id))||a.name.toLowerCase()!==name.toLowerCase())fail(403,'닉네임에 해당하는 Roblox 사용자를 찾을 수 없습니다.');return {id:String(a.id),name:a.name};}
 async function dcBegin(mode,actor=null){dcRequire();await enforceRate('discord-start',clientIp,15,600,true);const ok=await rpc('portal_login_attempt',{p_key:await sha('discord|'+clientIp)});if(!ok)fail(429,'인증 시도 제한');const raw=random(),state=random();await remove('katc_v118_discord_flows','expires=lt.'+q(new Date().toISOString()));await add('katc_v118_discord_flows',{token_hash:await sha(raw),state,mode,actor,expires:new Date(Date.now()+600000).toISOString()});const target=new URL('https://discord.com/oauth2/authorize');target.search=new URLSearchParams({client_id:env.DISCORD_CLIENT_ID,response_type:'code',redirect_uri:env.DISCORD_REDIRECT_URI,scope:'identify guilds.members.read',state,prompt:'consent'});return {url:target.href,cookie:dcCookie(raw)};}
 const dcFields=f=>({discord_user_id:f.discord_user_id,discord_token:f.discord_token,discord_expires_at:f.discord_expires_at,discord_checked_at:new Date().toISOString(),discord_verified_name:f.roblox_username,roblox_user_id:f.roblox_user_id,roblox_username:f.roblox_username});
 async function dcCheck(p,force=false){if(!p.discord_user_id||p.role==='owner')return;dcRequire();if(!p.discord_approved)fail(403,'Discord/RoDI 계정 승인 대기 중입니다.');if(!p.discord_token||Date.parse(p.discord_expires_at)<=Date.now()+1000)fail(403,'Discord로 다시 로그인해 주세요.');if(!force&&Date.now()-Date.parse(p.discord_checked_at)<300000)return;const t=await dcOpen(p.discord_token,p.discord_user_id);const name=await dcMember(t);if(name.toLowerCase()!==String(p.discord_verified_name).toLowerCase())fail(403,'RoDI 닉네임이 변경되었습니다. 관리자에게 계정 확인을 요청하세요.');await patch('portal_profiles','id=eq.'+q(p.id),{discord_checked_at:new Date().toISOString()});}
 async function dcConsume(mode,actor=null){const f=await dcFlow();if(!f||f.stage!=='verified'||f.mode!==mode||f.actor!==actor)fail(403,'Discord 인증을 먼저 완료하세요.');const t=await dcOpen(f.discord_token,f.discord_user_id);if((await dcMember(t)).toLowerCase()!==f.roblox_username.toLowerCase())fail(403,'RoDI 닉네임 변경: 다시 인증하세요.');const rows=await db('katc_v118_discord_flows',(await dcQuery())+'&stage=eq.verified',{method:'DELETE',headers:{Prefer:'return=representation'}});if(!rows.length)fail(409,'이미 사용한 인증입니다.');return f;}
 async function dcCallback(){let claimed=false,filter,step='configuration';try{dcRequire();step='rate_limit';await enforceRate('discord-callback',clientIp,20,600,true);if(url.searchParams.get('error'))dcFail('authorization_cancelled','Discord 인증이 취소되었거나 거절되었습니다.');step='state';filter=await dcQuery();const f=await dcFlow();if(!f||f.stage!=='pending'||!eq(f.state,url.searchParams.get('state'))||!url.searchParams.get('code'))dcFail('state_invalid','인증 요청이 만료되었거나 일치하지 않습니다.');step='flow_claim';if(!(await patch('katc_v118_discord_flows',filter+'&stage=eq.pending',{stage:'processing'})).length)fail(409,'이미 처리 중입니다.');claimed=true;
 step='token_exchange';const t=await dcFetch('oauth2/token',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({grant_type:'authorization_code',code:url.searchParams.get('code'),client_id:env.DISCORD_CLIENT_ID,client_secret:env.DISCORD_CLIENT_SECRET,redirect_uri:env.DISCORD_REDIRECT_URI})});step='token_response';if(typeof t.access_token!=='string'||!t.access_token||!Number.isFinite(t.expires_in)||t.expires_in<60||!['identify','guilds.members.read'].every(k=>String(t.scope||'').split(' ').includes(k)))fail(403,'Discord 토큰 응답 오류');step='discord_identity';const me=await dcFetch('users/@me',bearer(t.access_token));if(!/^\d{17,22}$/.test(me.id||''))fail(403,'Discord 계정 오류');step='guild_member';const name=await dcMember(t.access_token);step='roblox_lookup';const rb=await resolveRoblox(name);const independent=true; // RoDI 인증 완료 역할 + 서버 닉네임 + Roblox 공개 사용자 조회를 이 서비스의 신원 확인 기준으로 신뢰합니다.
 step='proof_storage';const verified={discord_user_id:me.id,discord_token:await dcSeal(t.access_token,me.id),discord_expires_at:new Date(Date.now()+Math.min(t.expires_in,604800)*1000).toISOString(),roblox_user_id:rb.id,roblox_username:rb.name,independent,stage:'verified',state:'',expires:new Date(Date.now()+600000).toISOString()};
 if(f.mode==='login'){step='linked_account';const p=(await db('portal_profiles','discord_user_id=eq.'+q(me.id)+'&limit=1'))[0];if(!p||!p.enabled||!p.discord_approved||p.role==='owner'||String(p.identity_verified===false?p.discord_claimed_roblox_id:p.roblox_user_id)!==rb.id||p.deleted_at)fail(403,'연동된 계정이 필요합니다.');const fields=dcFields(verified),loginName=String(rb.name).toLowerCase();const collision=await profile(loginName);if(collision&&collision.id!==p.id)fail(409,'Roblox 닉네임과 같은 사이트 아이디가 이미 존재합니다. 관리자에게 기존 계정 통합을 요청하세요.');fields.username=loginName;fields.identity_verified=true;fields.discord_claimed_roblox_id=rb.id;await patch('portal_profiles','id=eq.'+q(p.id),fields);await remove('katc_v118_discord_flows',filter);const raw=random(),csrf=random();await add('portal_sessions',{token:await sha(raw),user_id:p.id,csrf,expires:new Date(Date.now()+28800000).toISOString()});await audit(loginName,'discord_login').catch(()=>{});const h=new Headers({...baseHeaders,Location:'/intranet.html'});h.append('Set-Cookie',cookie(raw));h.append('Set-Cookie',dcCookie('',0));return new Response(null,{status:303,headers:h});}
 if(!(await patch('katc_v118_discord_flows',filter+'&stage=eq.processing',verified)).length)fail(409,'인증 저장 실패');return flowRedirect('/discord-account.html?result=verified',dcCookie(dcRaw));
 }catch(e){if(claimed&&filter)await remove('katc_v118_discord_flows',filter).catch(()=>{});const reason=e.dcCode||step;console.warn('Discord OAuth failed',reason,e.status||e.name);return flowRedirect('/discord-account.html?error='+q(reason),dcCookie('',0));}}

 const owner=s=>{if(!s.owner)fail(403,'최고관리자 권한이 필요합니다.')};
 const revoke=id=>remove('portal_sessions','user_id=eq.'+q(id));
 async function accounts(actor){return {accounts:await rpc('katc_v119_accounts',{p_actor:actor})}}
 async function content(){const c=(await db('portal_content','id=eq.1&limit=1'))[0];if(!c)fail(503,'초기 데이터베이스 설정이 필요합니다.');const d=c.data;const safe={};for(const k of Object.keys(fields)){safe[k]=Array.isArray(d[k])?d[k]:[]}safe.public_leadership=roles.map(role=>({role,name:str(safe.public_leadership.find(x=>x.role===role)?.name,80)}));safe.updated=str(d.updated,30);safe.version=c.version;return safe}
 const clientIp=request.headers.get('CF-Connecting-IP')||'missing-cloudflare-ip';
 let authenticatedActor=null,requestedAction='';
 try{
  if(!['GET','POST'].includes(request.method))fail(405,'허용되지 않은 요청입니다.');
  const authSensitive=path==='login'||path==='register'||/^auth\/(?:discord|roblox)\/(?:start|callback|link-start|link)$/.test(path);
  await enforceRate('api-ip',clientIp,600,60,authSensitive);
  if(post&&(request.headers.get('Origin')!==url.origin||request.headers.get('X-FAD-Request')!=='1'))fail(403,'허용되지 않은 요청입니다.');
  const upload=path==='documents/upload';let body={};
  if(post&&!upload){if(!request.headers.get('Content-Type')?.startsWith('application/json'))fail(400,'잘못된 요청 형식입니다.');const bytes=await readBoundedBody(request,path==='intranet'?1500000:65536);let raw;try{raw=new TextDecoder('utf-8',{fatal:true}).decode(bytes)}catch{fail(400,'잘못된 문자 인코딩입니다.')}try{body=JSON.parse(raw)}catch{fail(400,'잘못된 요청입니다.')}if(!body||typeof body!=='object'||Array.isArray(body))fail(400,'잘못된 요청입니다.');}
  if(path==='auth/discord/status'&&!post)return reply({mode:discordMode?(discordReady?'ready':'pending'):'legacy',revision:'1.1.9.7.0'});
  if(path==='auth/discord/start'&&post){if(!discordMode)fail(403,'Discord 인증 비활성화');const r=await dcBegin(body.mode==='login'?'login':'register');return reply({url:r.url},200,{'Set-Cookie':r.cookie});}
  if(path==='auth/discord/callback'&&!post){if(!discordMode)fail(403,'Discord 인증 비활성화');return dcCallback();}
  if(path==='auth/discord/proof'&&!post){const f=await dcFlow();if(!f||f.stage!=='verified')return reply({verified:false});if(f.mode==='link'){const a=await session();if(!a||a.id!==f.actor)fail(403,'기존 계정으로 다시 로그인하세요.');}return reply({verified:true,mode:f.mode,username:f.roblox_username,login_id:String(f.roblox_username).toLowerCase(),independent:f.independent,provisional_username:null});}
  if(path==='auth/discord/link-start'&&post){if(!discordMode)fail(403,'Discord 인증 비활성화');const a=await authRequired();if(a.role==='owner'||a.discord_user_id)fail(403,'연동 대상이 아닙니다.');const r=await dcBegin('link',a.id);return reply({url:r.url},200,{'Set-Cookie':r.cookie});}
  if(path==='auth/discord/link'&&post){if(!discordMode)fail(403,'Discord 인증 비활성화');const a=await authRequired();await enforceRate('critical',a.id,60,60,true);await checkLinked(a,true);await enforceRate('discord-link',a.id,10,600,true);if(!await rpc('portal_login_attempt',{p_key:await sha('discord-link|'+a.id)}))fail(429,'연동 시도 제한');if(a.role==='owner'||a.discord_user_id)fail(403,'연동 대상이 아닙니다.');if(typeof body.current!=='string'||body.current.length>512)fail(400,'현재 비밀번호가 필요합니다.');await remote('/auth/v1/token?grant_type=password',{method:'POST',auth:anon,body:{email:profileEmail(a),password:body.current}});const f=await dcConsume('link',a.id);if(a.roblox_user_id&&String(a.roblox_user_id)!==f.roblox_user_id||a.username.toLowerCase()!==f.roblox_username.toLowerCase())fail(403,'기존 계정과 Roblox 계정이 일치하지 않습니다. 관리자 확인이 필요합니다.');const approved=f.independent||String(a.roblox_user_id)===f.roblox_user_id;if(!approved){await rpc('katc_v118_link_request',{p_actor:a.id,p_data:dcFields(f)});return reply({ok:true,pending:true},200,{'Set-Cookie':dcCookie('',0)});}const rows=await patch('portal_profiles','id=eq.'+q(a.id)+'&discord_user_id=is.null',{...dcFields(f),discord_approved:true});if(!rows.length)fail(409,'이미 연동되었습니다.');await audit(a.username,'discord_link').catch(()=>{});return reply({ok:true},200,{'Set-Cookie':dcCookie('',0)});}
  if(discordMode&&path.startsWith('auth/roblox/')){if(path==='auth/roblox/status'&&!post)return reply({mode:'pending',revision:'1.1.9.2.2'});fail(403,'Discord 인증을 이용하세요.');}
  if(path==='auth/roblox/status'&&!post)return reply({mode:ready?'ready':configured?'pending':'legacy',revision:'1.1',auth_revision:'33.2'});
  if(path==='auth/roblox/start'){const r=await beginRoblox('register');return post?reply({url:r.url},200,{'Set-Cookie':r.cookie}):flowRedirect(r.url,r.cookie);}
  if(path==='auth/roblox/callback'&&!post)return callbackRoblox();
  if(path==='auth/roblox/proof'&&!post){const f=await activeFlow();if(!f||f.stage!=='verified')return reply({verified:false});if(f.mode==='link'){const a=await session();if(!a||a.id!==f.actor)fail(403,'기존 계정으로 로그인한 뒤 다시 연동하세요.');}return reply({verified:true,mode:f.mode,username:f.roblox_username,picture:f.roblox_picture});}
  if(path==='auth/roblox/link-start'&&post){const a=await authRequired();if(a.role==='owner')fail(403,'최고관리자 복구 계정은 별도로 유지됩니다.');if(a.roblox_user_id)fail(409,'이미 Roblox 계정이 연동되어 있습니다.');const r=await beginRoblox('link',a.id);return reply({url:r.url},200,{'Set-Cookie':r.cookie});}
  if(path==='auth/roblox/link'&&post){const a=await authRequired();if(a.role==='owner'||a.roblox_user_id)fail(403,'연동할 수 없는 계정입니다.');const f=await consumeProof('link',a.id);if((await db('portal_profiles','roblox_user_id=eq.'+q(f.roblox_user_id)+'&limit=1')).length)fail(409,'이미 다른 계정에 연동된 Roblox 계정입니다.');const rows=await patch('portal_profiles','id=eq.'+q(a.id)+'&roblox_user_id=is.null',robloxFields(f));if(!rows?.length)fail(409,'이미 연동되었습니다.');await audit(a.username,'roblox_link').catch(()=>{});return reply({ok:true},200,{'Set-Cookie':flowCookie('',0)});}
  if(path==='health'&&!post)return reply({ok:true,revision:'1.1.9.7.0'});
  if(path==='auth/mfa-status'&&!post)return reply({enabled:!!env.KATC_ADMIN_TOTP_SECRET});
  if(path==='personnel-stats'&&!post)return reply(await rpc('katc_v118_stats',{}));
  if(path==='court-public'&&!post)return reply(await rpc('katc_v118_court_public',{}));
  if(path==='data'&&!post&&APP==='fad')return reply(await content());
  if(path==='intranet-public'&&!post)return reply(await rpc('katc_v118_public',{}));
  if(path==='session'&&!post)return reply(await loginInfo(await session()));
  if(path==='login'&&post){const name=str(body.username,80).toLowerCase();await enforceRate('login-ip',clientIp,60,600,true);await enforceRate('login',clientIp+'|'+name,10,600,true);await enforceRate('login-account',name,30,600,true);
   if(!await rpc('portal_login_attempt',{p_key:await sha('account|'+name)}))fail(429,'계정 로그인 시도 제한');if(!validName(name)||typeof body.password!=='string'||body.password.length>512)fail(401,'아이디 또는 비밀번호가 올바르지 않습니다.');
   const allowed=await remote('/rest/v1/rpc/portal_login_attempt',{method:'POST',body:{p_key:await sha((request.headers.get('CF-Connecting-IP')||'unknown')+'|'+name)}});if(!allowed){await audit(name,'login_rate_limited').catch(()=>{});fail(429,'로그인 시도 횟수를 초과했습니다.');}
   const p=await profile(name);let a;try{if(!p||!p.enabled||p.deleted_at)fail(401,'아이디 또는 비밀번호가 올바르지 않습니다.');a=await remote('/auth/v1/token?grant_type=password',{method:'POST',auth:anon,body:{email:profileEmail(p),password:body.password}})}catch(e){if(e.status===401||e.status===429){await audit(name,'login_failed').catch(()=>{});await rpc('katc_v119_login_alert',{p_name:name}).catch(()=>{});}throw e}if(!p||!p.enabled||p.deleted_at||p.id!==a.user?.id)fail(403,'활성 계정이 아닙니다.');let mfa=false;if(p.role==='owner'&&env.KATC_ADMIN_TOTP_SECRET){const step=await totpStep(env.KATC_ADMIN_TOTP_SECRET,body.otp);if(step===null||!await rpc('katc_v119_mfa_consume',{p_actor:p.id,p_step:step})){await audit(name,'mfa_failed').catch(()=>{});throw Object.assign(new Error('관리자 인증번호가 올바르지 않거나 이미 사용되었습니다.'),{status:403,mfaRequired:true});}mfa=true;}await checkLinked(p,true);const raw=random(),csrf=random();await remove('portal_sessions','expires=lt.'+q(new Date().toISOString()));await add('portal_sessions',{token:await sha(raw),user_id:p.id,csrf,mfa_verified:mfa,expires:new Date(Date.now()+28800000).toISOString()});await audit(name,'login');return reply(await loginInfo({...p,csrf}),200,{'Set-Cookie':cookie(raw)});
  }
  if(path==='register'&&post&&discordMode){
   dcRequire();await enforceRate('discord-register',clientIp,5,3600,true);const proof=await dcFlow();if(!proof||proof.stage!=='verified'||proof.mode!=='register')fail(403,'Discord 본인 인증을 먼저 완료하세요.');
   if(!validPassword(body.password)||body.agree!==true)fail(400,'비밀번호와 약관을 확인하세요.');if(!await rpc('portal_login_attempt',{p_key:await sha('register|'+clientIp)}))fail(429,'가입 시도 제한');
   const f=await dcConsume('register');const verified=true; // dcMember가 RoDI 인증 완료 역할을 확인했으므로 Roblox 닉네임을 계정 ID로 사용합니다.
   const name=verified?String(f.roblox_username).toLowerCase():'dc-'+f.discord_user_id;
   if(name==='admin'||retiredName(name)||!validName(name)||await profile(name))fail(409,'이미 사용 중인 아이디입니다. 기존 계정으로 로그인하세요.');
   if((await db('portal_profiles','discord_user_id=eq.'+q(f.discord_user_id)+'&limit=1')).length)fail(409,'이미 연결된 Discord 계정입니다.');
   if(verified&&((await db('portal_profiles','roblox_user_id=eq.'+q(f.roblox_user_id)+'&limit=1')).length||(await db('portal_profiles','discord_claimed_roblox_id=eq.'+q(f.roblox_user_id)+'&limit=1')).length))fail(409,'이미 다른 사이트 계정에 연결된 Roblox 계정입니다. 기존 계정으로 로그인하세요.');
   const authEmail=newAuthEmail();const user=await remote('/auth/v1/admin/users',{method:'POST',body:{email:authEmail,password:body.password,email_confirm:true}});const id=user.id||user.user?.id;if(!id)fail(503,'계정 생성 실패');
   const fields=dcFields(f);if(!verified){fields.roblox_user_id=null;fields.roblox_username=null;}
   try{await add('portal_profiles',{id,username:name,auth_login_email:authEmail,role:'member',clearance:1,enabled:true,...fields,discord_approved:true,identity_verified:!!verified,discord_claimed_roblox_id:f.roblox_user_id});}catch(e){await remote('/auth/v1/admin/users/'+id,{method:'DELETE'}).catch(()=>{});throw e;}
   await audit(name,'discord_register').catch(()=>{});return reply({ok:true,pending:false,username:name,identity_verified:!!verified},201,{'Set-Cookie':dcCookie('',0)});
  }
  if(path==='register'&&post){
   if(env.ENABLE_LEGACY_REGISTRATION!=='true')fail(403,'Discord 회원가입을 이용하세요.');
   await enforceRate('register',clientIp,5,3600,true);
   let f=null,a=null; if(configured){requireRoblox();a=await activeFlow();if(!a||a.stage!=='verified'||a.mode!=='register')fail(403,'Roblox 본인 인증 후 가입하세요.');} const name=configured?String(a.roblox_username||'').toLowerCase():str(body.username,80).toLowerCase();if(!validName(name)||name==='admin'||retiredName(name)||!validPassword(body.password))fail(400,'아이디는 영문·숫자 등 3자 이상, 비밀번호는 8자 이상이어야 합니다.');
   const allowed=await remote('/rest/v1/rpc/portal_login_attempt',{method:'POST',body:{p_key:await sha('register|'+(request.headers.get('CF-Connecting-IP')||'unknown'))}});if(!allowed)fail(429,'가입 시도 횟수를 초과했습니다.');
   if(await profile(name))fail(409,'이미 사용 중인 아이디입니다. 기존 계정으로 로그인하여 연동하세요.');
   if(configured){f=await consumeProof('register');if((await db('portal_profiles','roblox_user_id=eq.'+q(f.roblox_user_id)+'&limit=1')).length)fail(409,'이미 가입한 Roblox 계정입니다.');}
   const authEmail=newAuthEmail();const user=await remote('/auth/v1/admin/users',{method:'POST',body:{email:authEmail,password:body.password,email_confirm:true}});const id=user.id||user.user?.id;if(!id)fail(503,'계정 생성에 실패했습니다.');
   try{await add('portal_profiles',{id,username:name,auth_login_email:authEmail,role:'member',clearance:1,enabled:true,...(f?robloxFields(f):{})})}catch(e){await remote('/auth/v1/admin/users/'+id,{method:'DELETE'}).catch(()=>{});throw e}
   await audit(name,'register').catch(()=>{});return reply({ok:true},201,f?{'Set-Cookie':flowCookie('',0)}:{});
  }
  if(!post&&/^gallery\/[0-9a-f-]{36}$/.test(path)){
   const b=await remote('/rest/v1/rpc/katc_public_image',{method:'POST',body:{photo_id:path.split('/')[1]}});if(!b)fail(404,'사진을 찾을 수 없습니다.');return jpeg(b);
  }
  if(path==='public-services'&&request.method==='GET'){const kind=url.searchParams.get('kind');if(!['law','calendar'].includes(kind))fail(400,'잘못된 요청입니다.');const rows=await rpc('katc_public_services_v116',{p_kind:kind});if(kind==='calendar'){const court=await rpc('katc_v118_court_public',{});for(const c of court.cases||[])if(c.scheduled_at&&c.state!=='closed')rows.push({id:'court-'+c.id,title:c.case_no+' · '+c.title,kind:'calendar',state:'open',public_category:'court',unit_name:'군사법원',unit_id:'court',body:'KATC 공개 재판 및 심사 일정',starts_at:c.scheduled_at,ends_at:c.ends_at||new Date(Date.parse(c.scheduled_at)+3600000).toISOString(),created_at:c.created_at,version:1});}return reply({rows});}
  const s=await authRequired();await enforceRate('authenticated-user',s.id,180,60);authenticatedActor=s.username;requestedAction=typeof body.action==='string'?body.action.slice(0,60).replace(/[^a-z_]/g,''): '';
  // POST read routes remain usable during a limiter outage; other authenticated writes fail closed.
  const readActions={intranet:['overview','personnel_list','personnel_report_list','grant_list','post_list','ticket_list','ticket_detail','ticket_audit','ticket_staff','ticket_stats','positions_list','membership_list','gallery_list','personnel_history','doc_list'],operations:['list','quota_list','card_list','card_detail','audit_list','important_list','notifications','dashboard'],'permission-requests':['list'],'v118-management':['court_list','concurrent_list','discord_pending'],petitions:['petition_list','petition_audit']};
  const readOnly=path==='discharged'||path==='law-history'||path==='logout'||(Object.hasOwn(readActions,path)&&readActions[path].includes(body.action));
  const critical=post&&!readOnly;
  if(critical){await enforceRate('critical',s.id,60,60,true);await checkLinked(s,true);}
  if(path==='permission-requests'&&post){if(!['list','submit','review','cancel'].includes(body.action)||!body.payload||typeof body.payload!=='object'||Array.isArray(body.payload))fail(400,'잘못된 요청입니다.');return reply({result:await rpc('katc_v119_requests_rpc',{p_actor:s.id,p_action:body.action,p_data:body.payload})});}
  if(path==='personnel-log-archives'&&!post){owner(s);const before=url.searchParams.get('before');if(before&&!/^\d{1,15}$/.test(before))fail(400,'잘못된 요청입니다.');return reply({rows:await rpc('katc_v1192_archive_list',{p_actor:s.id,p_before:before?Number(before):null})});}
  if(path.startsWith('personnel-log-archives/')&&!post){owner(s);const id=path.split('/')[1];if(!/^\d{1,15}$/.test(id)||path!=='personnel-log-archives/'+id)fail(400,'잘못된 요청입니다.');await enforceRate('archive-download',s.id,20,60,true);const a=await rpc('katc_v1192_archive_download',{p_actor:s.id,p_id:Number(id)});if(!a)fail(404,'보관 파일을 찾을 수 없습니다.');
   let bytes;
   if(a.snapshot!==null&&a.snapshot!==undefined){
    if(typeof a.snapshot!=='string'||typeof a.snapshot_sha256!=='string')fail(503,'원본 보관 데이터 검증 실패');
    const raw=enc.encode(a.snapshot);if(raw.length>5000000||await sha(a.snapshot)!==a.snapshot_sha256)fail(503,'원본 보관 데이터 검증 실패');
    // Prefer the original gzip only if its hash AND decompressed bytes match the source.
    // Limit decompression to the exact source length; never trust gzip size metadata.
    const matches=async packed=>{const decoded=await readBoundedBody(new Response(new Blob([packed]).stream().pipeThrough(new DecompressionStream('gzip'))),raw.length);return decoded.length===raw.length&&raw.every((v,i)=>v===decoded[i]);};
    try{if(typeof a.data==='string'&&a.data.length<=11000000){const candidate=Uint8Array.from(atob(a.data),x=>x.charCodeAt(0));if(candidate.length>=18&&candidate[0]===31&&candidate[1]===139&&candidate[2]===8&&hex(await crypto.subtle.digest('SHA-256',candidate))===a.sha256&&await matches(candidate))bytes=candidate;}}catch{/* invalid archive: recover from the independent source below */}
    if(!bytes){bytes=new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer());if(!await matches(bytes))fail(503,'보관 파일 복원 검증 실패');}
   }else{
    if(typeof a.data!=='string'||a.data.length>11000000)fail(503,'보관 파일 검증 실패');
    try{bytes=Uint8Array.from(atob(a.data),x=>x.charCodeAt(0));}catch{fail(503,'보관 파일 검증 실패');}
    if(bytes.length<18||bytes[0]!==31||bytes[1]!==139||bytes[2]!==8||hex(await crypto.subtle.digest('SHA-256',bytes))!==a.sha256)fail(503,'보관 파일 검증 실패');
   }
   await audit(s.username,'download personnel log archive',id);return new Response(bytes,{headers:{...baseHeaders,'Content-Type':'application/gzip','Content-Disposition':`attachment; filename=katc-personnel-log-${id}.json.gz`}});
  }
  if(path==='discharged'&&post){if(!/^[0-9a-f-]{36}$/i.test(body.unit_id||''))fail(400,'잘못된 조직입니다.');return reply({rows:await rpc('katc_v119_discharged',{p_actor:s.id,p_unit:body.unit_id})});}

  if(path==='v118-management'&&post){if(!['court_list','case_save','representative_save','concurrent_list','concurrent_save','concurrent_remove','discord_pending','discord_approve','discord_reject'].includes(body.action)||!body.payload||typeof body.payload!=='object'||Array.isArray(body.payload))fail(400,'잘못된 요청입니다.');return reply({result:await rpc('katc_v118_manage',{p_actor:s.id,p_action:body.action,p_data:body.payload})});}
  if(!post&&/^gallery-private\/[0-9a-f-]{36}$/.test(path)){
   const r=await dispatch(s.id,'gallery_image_private',{id:path.split('/')[1]});return jpeg(r.image);
  }
  if(path==='law-history'&&post){if(!/^[0-9a-f-]{36}$/i.test(body.id||''))fail(400,'잘못된 요청입니다.');return reply({rows:await rpc('katc_law_history_v116',{actor:s.id,p_id:body.id})});}
  if(path==='service-management'&&post){if(!['publish','calendar_edit'].includes(body.action)||!body.payload||typeof body.payload!=='object'||Array.isArray(body.payload))fail(400,'잘못된 요청입니다.');return reply({result:await rpc('katc_manage_services_v116',{actor:s.id,action:body.action,payload:body.payload})});}
  if(path==='operations'&&post){
   const actions=['list','quota_list','quota_save','card_list','card_detail','card_link','audit_list','security_set','restore_person','important_list','important_mark','important_read','notifications','notification_read','dashboard','create','review','vote','revise','archive'];
   if(!actions.includes(body.action)||!body.payload||typeof body.payload!=='object'||Array.isArray(body.payload))fail(400,'잘못된 요청입니다.');
   if(['dashboard','notifications'].includes(body.action))await rpc('katc_v119_sync_notifications',{p_actor:s.id});
   return reply({result:body.action==='card_detail'?await rpc('katc_v1192_card_detail',{p_actor:s.id,p_data:body.payload}):await rpc('katc_v7_dispatch',{actor:s.id,action:body.action,payload:body.payload})});
  }
  if(path==='petitions'&&post){
   const actions=['petition_list','petition_create','petition_vote','petition_withdraw','petition_review','petition_audit'];
   if(!actions.includes(body.action)||!body.payload||typeof body.payload!=='object'||Array.isArray(body.payload))fail(400,'잘못된 요청입니다.');
   return reply({result:await rpc('katc_petition_dispatch',{actor:s.id,action:body.action,payload:body.payload})});
  }
  if(path==='intranet'&&post){
   const actions=['overview','personnel_list','personnel_save','personnel_archive','personnel_report_list','personnel_report_review','personnel_report_cancel','grant_list','grant_add','grant_remove','unit_save','post_list','post_save','ticket_create','ticket_list','ticket_detail','ticket_reply','ticket_note','ticket_update','ticket_archive','ticket_restore','ticket_audit','ticket_staff','ticket_stats','ticket_settings','ticket_settings_save','positions_list','position_add','membership_list','membership_add','membership_remove','gallery_list','gallery_save','gallery_archive','gallery_restore','post_archive','personnel_history','doc_list','doc_save','doc_submit','doc_review'];
   if(!actions.includes(body.action)||!body.payload||typeof body.payload!=='object'||Array.isArray(body.payload))fail(400,'잘못된 요청입니다.');
   if(body.action==='gallery_save'&&Object.hasOwn(body.payload,'image')){const b=body.payload.image;if(typeof b!=='string'||b.length>1398104||!/^[A-Za-z0-9+/]+={0,2}$/.test(b))fail(400,'사진은 JPEG 1MB 이하로 등록하세요.');try{const bytes=atob(b);if(bytes.length>1048576||!bytes.startsWith('\xff\xd8\xff')||!bytes.endsWith('\xff\xd9'))throw Error()}catch{fail(400,'유효한 JPEG 사진을 등록하세요.')}}
   return reply({result:body.action==='personnel_list'?await rpc('katc_v119_personnel_list',{p_actor:s.id,p_data:body.payload}):body.action==='personnel_history'?await rpc('katc_v1192_history',{p_actor:s.id,p_data:body.payload}):await dispatch(s.id,body.action,body.payload)});
  }
  if(path==='logout'&&post){await remove('portal_sessions','token=eq.'+s.token);await audit(s.username,'logout');return reply({ok:true},200,{'Set-Cookie':cookie('',0)})}
  if(path==='password'&&post){if(!validPassword(body.password)||typeof body.current!=='string'||body.current.length>512)fail(400,'새 비밀번호는 8자 이상이어야 합니다.');await remote('/auth/v1/token?grant_type=password',{method:'POST',auth:anon,body:{email:profileEmail(s),password:body.current}});await remote('/auth/v1/admin/users/'+s.id,{method:'PUT',body:{password:body.password}});await revoke(s.id);await audit(s.username,'change password');return reply({ok:true},200,{'Set-Cookie':cookie('',0)})}
  if(path==='accounts'){
   const access=await dispatch(s.id,'overview',{});
   if(!s.owner&&!access.account_manage)fail(403,'계정 관리 권한이 필요합니다.');
   if(!post)return reply(await accounts(s.id));
   const name=str(body.username,80).toLowerCase(),action=body.action;
   if(!validName(name)||name==='admin')fail(400,'유효한 아이디를 입력하세요. admin 계정은 보호됩니다.');
   const p=await profile(name);
   const role=APP==='fad'?'member':body.role==='manager'?'manager':'member';
   const clearance=APP==='fad'?1:Number(body.clearance||1);
   if(!Number.isInteger(clearance)||clearance<1||clearance>3)fail(400,'보안 등급을 확인하세요.');
   let auditTarget=name;
   if(action==='create'){
    owner(s);
    if(name.startsWith('dc-')||retiredName(name))fail(400,'예약된 계정 형식입니다.');
    if(p)fail(409,'이미 존재하는 아이디입니다.');
    if(!validPassword(body.password))fail(400,'새 비밀번호는 8자 이상이어야 합니다.');
    const authEmail=newAuthEmail();
    const u=await remote('/auth/v1/admin/users',{method:'POST',body:{email:authEmail,password:body.password,email_confirm:true}});
    const id=u.id||u.user?.id;
    try{await add('portal_profiles',{id,username:name,auth_login_email:authEmail,role,clearance,enabled:true})}
    catch(e){if(id)await remote('/auth/v1/admin/users/'+id,{method:'DELETE'}).catch(()=>{});throw e;}
   }else{
    if(!p||p.role==='owner'||p.deleted_at)fail(404,'계정을 찾을 수 없습니다.');
    if(action==='rename') owner(s);
    else if(!await rpc('katc_v119_account_manage',{p_actor:s.id,p_target:p.id}))fail(403,'해당 계정의 관리 권한이 없습니다.');
    if(action==='verify'){
     owner(s);
     if(body.confirmed!==true)fail(400,'계정 소유권 확인이 필요합니다.');
     await rpc('katc_v119_verify_identity',{p_actor:s.id,p_username:name});
    }else if(action==='reset'){
     owner(s);
     if(!validPassword(body.password))fail(400,'새 비밀번호는 8자 이상이어야 합니다.');
     await remote('/auth/v1/admin/users/'+p.id,{method:'PUT',body:{password:body.password}});
    }else if(action==='rename'){
     const newName=str(body.new_username,80).toLowerCase();
     if(!validName(newName)||newName==='admin'||newName.startsWith('dc-')||retiredName(newName))fail(400,'새 아이디 형식이 올바르지 않거나 예약된 아이디입니다.');
     if(newName===name)fail(400,'현재 아이디와 다른 아이디를 입력하세요.');
     const collision=await profile(newName);
     if(collision&&collision.id!==p.id)fail(409,'이미 사용 중인 아이디입니다.');
     const stableLoginEmail=p.auth_login_email||email(p.username);
     const changed=await patch('portal_profiles','id=eq.'+q(p.id)+'&username=eq.'+q(name),{username:newName,auth_login_email:stableLoginEmail});
     if(!changed.length)fail(409,'계정 아이디가 변경되지 않았습니다. 새로고침 후 다시 시도하세요.');
     auditTarget=name+' -> '+newName;
    }else if(action==='disable'||action==='enable'){
     await patch('portal_profiles','id=eq.'+p.id,{enabled:action==='enable'});
    }else if(action==='permissions'&&APP==='nis'){
     await patch('portal_profiles','id=eq.'+p.id,{role,clearance});
    }else if(action==='delete'){
     await patch('portal_profiles','id=eq.'+p.id,{enabled:false,deleted_at:new Date().toISOString(),discord_token:null,discord_checked_at:null});
    }else fail(400,'잘못된 요청입니다.');
    await revoke(p.id);
   }
   await audit(s.username,'account '+action,auditTarget);
   return reply(await accounts(s.id));
  }
  if(path==='record'&&post&&APP==='fad'){
   if(!await dispatch(s.id,'fad_check',{}))fail(403,'외무부 편집 권한이 필요합니다.');const typ=body.type,i=body.index,rec=body.record;if(!Object.hasOwn(fields,typ)||!Number.isInteger(i))fail(400,'잘못된 항목입니다.');const d=await content();if(body.version!==d.version)fail(409,'다른 관리자가 수정했습니다. 새로고침하세요.');const rows=d[typ];if(i<-1||i>=rows.length||(rec===null&&i<0)||(typ==='public_leadership'&&(i<0||rec===null)))fail(400,'잘못된 기록 번호입니다.');
   if(rec===null)rows.splice(i,1);else{if(!rec||typeof rec!=='object'||Array.isArray(rec))fail(400,'잘못된 기록입니다.');let out=Object.fromEntries(fields[typ].split(' ').map(k=>[k,str(rec[k])]));if(typ==='public_leadership')out={role:roles[i],name:str(out.name,80)};if(required[typ].some(k=>!out[k]))fail(400,'필수 항목을 입력하세요.');for(const k of ['url','discord','group','agreement'])if(out[k]){try{const u=new URL(out[k]);if(u.protocol!=='https:'||u.username||u.password)throw Error()}catch{fail(400,'유효한 HTTPS URL을 입력하세요.')}}if(typ==='allies'&&out.tours&&!/^\d+$/.test(out.tours))fail(400,'투어 횟수는 0 이상의 정수여야 합니다.');if(i===-1)rows.push(out);else rows[i]=out}
   const previous=d.version;d.version++;d.updated=new Date().toISOString().slice(0,10);return reply(await rpc('katc_fad_commit',{actor:s.id,previous,data_new:d,record_type:typ,record_index:i}));
  }
  if(APP==='nis'){
   const canWrite=['owner','manager'].includes(s.role);const max=s.owner?4:s.clearance;
   if(path==='documents'&&!post)return reply({documents:await db('portal_documents','select=id,title,description,level,filename,size,created_by,created_at&level=lte.'+max+'&order=created_at.desc')});
   if(path==='audit'&&!post){owner(s);return reply({events:await db('portal_audit','select=actor,action,target,created_at&order=id.desc&limit=200')})}
   if(upload&&post){if(!canWrite)fail(403,'등록 권한이 필요합니다.');if(Number(request.headers.get('Content-Length')||0)>11000000)fail(413,'10MB 이하의 파일만 등록할 수 있습니다.');const uploadBytes=await readBoundedBody(request,11000000);const uploadRequest=new Request(request.url,{method:'POST',headers:request.headers,body:uploadBytes});const form=await uploadRequest.formData();const file=form.get('file'),title=str(form.get('title'),200),description=str(form.get('description'),2000),level=Number(form.get('level'));if(!title||!Number.isInteger(level)||level<1||level>max||!(file instanceof File)||file.size<1||file.size>10485760)fail(400,'제목, 파일 및 보안 등급을 확인하세요.');const ext=file.name.split('.').pop().toLowerCase(),mime=fileTypes[ext];if(!mime)fail(400,'지원하지 않는 파일 형식입니다.');const id=crypto.randomUUID(),object_path=id+'.'+ext;const bytes=await file.arrayBuffer();await remote('/storage/v1/object/portal-private/'+object_path,{method:'POST',body:bytes,headers:{'Content-Type':mime,'x-upsert':'false'}});try{await add('portal_documents',{id,title,description,level,filename:str(file.name,200),mime,size:file.size,object_path,created_by:s.username})}catch(e){await remote('/storage/v1/object/portal-private',{method:'DELETE',body:{prefixes:[object_path]}}).catch(()=>{});throw e}await audit(s.username,'upload document',id);return reply({ok:true})}
   if(path.startsWith('documents/')){const id=path.split('/')[1];if(!/^[0-9a-f-]{36}$/.test(id))fail(404,'문서를 찾을 수 없습니다.');const doc=(await db('portal_documents','id=eq.'+id+'&level=lte.'+max+'&limit=1'))[0];if(!doc)fail(404,'문서를 찾을 수 없거나 열람 권한이 없습니다.');if(!post&&path===`documents/${id}/download`){const result=await remote('/storage/v1/object/authenticated/portal-private/'+q(doc.object_path),{raw:true});await audit(s.username,'download document',id);return new Response(result.body,{headers:{...baseHeaders,'Content-Type':'application/octet-stream','Content-Disposition':"attachment; filename*=UTF-8''"+encodeURIComponent(doc.filename).replace(/['()*]/g,c=>'%'+c.charCodeAt(0).toString(16))}})}
    if(post&&path===`documents/${id}/edit`){if(!canWrite)fail(403,'수정 권한이 필요합니다.');const title=str(body.title,200),level=Number(body.level);if(!title||!Number.isInteger(level)||level<1||level>max)fail(400,'제목과 등급을 확인하세요.');await patch('portal_documents','id=eq.'+id,{title,description:str(body.description,2000),level});await audit(s.username,'edit document',id);return reply({ok:true})}
    if(post&&path===`documents/${id}/delete`){if(!canWrite)fail(403,'삭제 권한이 필요합니다.');await remote('/storage/v1/object/portal-private',{method:'DELETE',body:{prefixes:[doc.object_path]}});await remove('portal_documents','id=eq.'+id);await audit(s.username,'delete document',id);return reply({ok:true})}
   }
  }
  fail(404,'페이지를 찾을 수 없습니다.');
 }catch(e){if(authenticatedActor&&post&&[403,409].includes(e.status)&&['intranet','operations','petitions'].includes(path))await audit(authenticatedActor,'request_denied',path+':'+requestedAction).catch(()=>{});if(!e.status)console.error('Portal API failed',e.name);return reply({error:e.status?e.message:'일시적인 서버 오류입니다.',...(e.mfaRequired?{code:'mfa_required'}:{})},e.status||500)}
}
