// Cloudflare Pages server-only API. Legacy Supabase anon and service_role keys are required.
const APP='fad';
const enc=new TextEncoder();
const hex=a=>Array.from(new Uint8Array(a),x=>x.toString(16).padStart(2,'0')).join('');
const random=()=>hex(crypto.getRandomValues(new Uint8Array(32)));
const sha=async s=>hex(await crypto.subtle.digest('SHA-256',enc.encode(s)));
const eq=(a,b)=>typeof a==='string'&&typeof b==='string'&&a.length===b.length&&[...a].reduce((n,c,i)=>n|(c.charCodeAt(0)^b.charCodeAt(i)),0)===0;
const cookieName='__Host-portal-session';
const cookie=(v,age=28800)=>`${cookieName}=${v}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${age}`;
const baseHeaders={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','X-Frame-Options':'DENY'};
const reply=(v,status=200,headers={})=>new Response(JSON.stringify(v),{status,headers:{...baseHeaders,'Content-Type':'application/json; charset=utf-8',...headers}});
function fail(status,message){throw Object.assign(new Error(message),{status})}
const validName=n=>typeof n==='string'&&/^[a-z0-9_.-]{3,80}$/.test(n);
const validPassword=p=>typeof p==='string'&&p.length>=8&&p.length<=512;
const email=n=>n+'@accounts.example.com';
const str=(v,max=3000)=>String(v??'').trim().slice(0,max);
const q=encodeURIComponent;
const roles=['외무부장','외무차장','외무비서관'];
const fields={public_leadership:'name',allies:'code name relation status date discord group agreement tours notes country',agreements:'title name url discord group note',hall:'role name term note',gallery:'title date url note',history:'title date url note',tours:'title date status note'};
const required={public_leadership:[],allies:['code','name','relation','status'],agreements:['title','name','url'],hall:['role','name'],gallery:['title','url'],history:['title'],tours:['title']};
const fileTypes={'pdf':'application/pdf','docx':'application/vnd.openxmlformats-officedocument.wordprocessingml.document','png':'image/png','jpg':'image/jpeg','jpeg':'image/jpeg','txt':'text/plain'};
export async function onRequest({request,env}){
 const url=new URL(request.url),path=url.pathname.replace(/^\/api\//,'').replace(/\/$/,''),post=request.method==='POST';
 if(!env.SUPABASE_URL||!env.SUPABASE_ANON_KEY||!env.SUPABASE_SERVICE_ROLE_KEY)return reply({error:'서버 환경변수가 설정되지 않았습니다.'},503);
 const base=env.SUPABASE_URL.replace(/\/$/,'');
 if(!/^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(base))return reply({error:'SUPABASE_URL 설정 오류'},503);
 const key=env.SUPABASE_SERVICE_ROLE_KEY,anon=env.SUPABASE_ANON_KEY;
 async function remote(p,{method='GET',body,headers={},auth=key,raw=false}={}){
  const isRaw=body instanceof ArrayBuffer||body instanceof Blob;
  const res=await fetch(base+p,{method,headers:{apikey:auth,Authorization:'Bearer '+auth,...(body!==undefined?{'Content-Type':isRaw?'application/octet-stream':'application/json'}:{}),...headers},...(body!==undefined?{body:isRaw?body:JSON.stringify(body)}:{})});
  if(!res.ok){if(p.startsWith('/auth/v1/token'))fail(res.status===429?429:401,res.status===429?'로그인 시도 횟수를 초과했습니다.':'아이디 또는 비밀번호가 올바르지 않습니다.');console.warn('Upstream',res.status,p.split('?')[0]);fail(res.status===409?409:503,res.status===409?'이미 존재하는 항목입니다.':'저장소 연결에 실패했습니다. 설정을 확인하세요.');}
  if(raw)return res;const t=await res.text();return t?JSON.parse(t):null;
 }
 async function dispatch(actor,action,payload){return rpc('katc_dispatch',{actor,action,payload})}
 async function rpc(fn,body){const res=await fetch(base+'/rest/v1/rpc/'+fn,{method:'POST',headers:{apikey:key,Authorization:'Bearer '+key,'Content-Type':'application/json'},body:JSON.stringify(body)});if(!res.ok){let e={};try{e=await res.json()}catch{};fail(e.code==='42501'?403:e.code==='40001'||e.code==='23505'?409:['22023','22P02','23502','23503','23514','22007'].includes(e.code)?400:503,e.message==='personnel mutation limit'?'5분당 인사 변경 횟수 제한에 도달했습니다.':e.message==='personnel frozen'?'긴급 인사 수정 잠금이 적용되어 있습니다.':e.code==='42501'?'접근 권한이 없습니다.':e.code==='40001'?'다른 관리자가 수정했습니다. 다시 조회하세요.':'요청을 처리하지 못했습니다. 입력값과 서버 설정을 확인하세요.')}return res.json()}
 function jpeg(b){const bytes=Uint8Array.from(atob(b),c=>c.charCodeAt(0));return new Response(bytes,{headers:{...baseHeaders,'Content-Type':'image/jpeg','Content-Security-Policy':"default-src 'none'",'Cross-Origin-Resource-Policy':'same-origin'}})}
 const db=(table,query='',opts={})=>remote('/rest/v1/'+table+(query?'?'+query:''),opts);
 const add=(table,body)=>db(table,'',{method:'POST',body,headers:{Prefer:'return=representation'}});
 const patch=(table,query,body)=>db(table,query,{method:'PATCH',body,headers:{Prefer:'return=representation'}});
 const remove=(table,query)=>db(table,query,{method:'DELETE'});
 const audit=(actor,action,target='')=>add('portal_audit',{actor,action,target});
 const profile=async name=>(await db('portal_profiles','username=eq.'+q(name)+'&limit=1'))[0];
 const token=request.headers.get('Cookie')?.split(';').map(x=>x.trim()).find(x=>x.startsWith(cookieName+'='))?.split('=')[1]||'';
 async function session(skipMembership=false){if(!/^[0-9a-f]{64}$/.test(token))return null;const h=await sha(token);const s=(await db('portal_sessions','token=eq.'+h+'&expires=gt.'+q(new Date().toISOString())+'&limit=1'))[0];if(!s)return null;const p=(await db('portal_profiles','id=eq.'+q(s.user_id)+'&enabled=eq.true&limit=1'))[0];if(p&&!skipMembership)await checkLinked(p);return p?{...p,csrf:s.csrf,token:h,owner:p.username==='admin'&&p.role==='owner'}:null}
 const authRequired=async()=>{const s=await session(path==='logout');if(!s||post&&!eq(request.headers.get('X-CSRF-Token'),s.csrf))fail(403,'인증 또는 접근 권한이 필요합니다.');return s};
 const loginInfo=async s=>s?{user:s.username,owner:s.username==='admin'&&s.role==='owner',role:s.role,clearance:s.clearance,csrf:s.csrf,roblox_username:s.roblox_username||null,roblox_picture:s.roblox_picture||null,fad_edit:await remote('/rest/v1/rpc/katc_dispatch',{method:'POST',body:{actor:s.id,action:'fad_check',payload:{}}})}:{user:null};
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
 async function checkLinked(p,force=false){if(!p.roblox_user_id||p.role==='owner')return;if(!force&&p.roblox_checked_at&&Date.now()-Date.parse(p.roblox_checked_at)<300000)return;await verifyMember(p.roblox_user_id);await patch('portal_profiles','id=eq.'+q(p.id),{roblox_checked_at:new Date().toISOString()});}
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
  step='token';const t=await robloxJSON('https://apis.roblox.com/oauth/v1/token',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({grant_type:'authorization_code',client_id:env.ROBLOX_CLIENT_ID,client_secret:env.ROBLOX_CLIENT_SECRET,redirect_uri:env.ROBLOX_REDIRECT_URI,code:url.searchParams.get('code'),code_verifier:f.verifier})},'token');if(typeof t.access_token!=='string'||!t.access_token)authError('token_response');
  step='userinfo';const u=await robloxJSON('https://apis.roblox.com/oauth/v1/userinfo',{headers:{Authorization:'Bearer '+t.access_token}},'userinfo');const id=String(u.sub??''),name=String(u.preferred_username??'');if(!/^[1-9][0-9]{0,19}$/.test(id)||! /^(?=.{3,20}$)[A-Za-z0-9_]+$/.test(name))authError('userinfo_response');
  step='group';await verifyMember(id);const picture=typeof u.picture==='string'&&/^https:\/\/[a-z0-9.-]+\.rbxcdn\.com\//i.test(u.picture)?u.picture.slice(0,1000):null;
  step='save';const rows=await patch('portal_roblox_flows',query+'&stage=eq.processing',{stage:'verified',roblox_user_id:id,roblox_username:name,roblox_picture:picture,verifier:'',state:'',expires:new Date(Date.now()+600000).toISOString()});if(!rows?.length)authError('save_failed');
  return flowRedirect(accountPage+'?result=verified',flowCookie(flowRaw));
 }catch(e){const reason=e.authCode||step+'_failed';console.warn('Roblox callback',reason);if(claimed&&query)await remove('portal_roblox_flows',query+'&stage=eq.processing').catch(()=>{});return flowRedirect(accountPage+'?error='+q(reason),claimed?flowCookie('',0):undefined);}}
 async function consumeProof(mode,actor=null){requireRoblox();const f=await activeFlow();if(!f||f.stage!=='verified'||f.mode!==mode||f.actor!==actor)fail(403,'Roblox 인증을 먼저 완료하세요.');await verifyMember(f.roblox_user_id);const query=await flowQuery();const rows=await db('portal_roblox_flows',query+'&stage=eq.verified',{method:'DELETE',headers:{Prefer:'return=representation'}});if(!rows?.length)fail(409,'이미 사용된 인증입니다. 다시 인증하세요.');return f;}
 const robloxFields=f=>({roblox_user_id:f.roblox_user_id,roblox_username:f.roblox_username,roblox_picture:f.roblox_picture,roblox_checked_at:new Date().toISOString()});

 const owner=s=>{if(!s.owner)fail(403,'최고관리자 권한이 필요합니다.')};
 const revoke=id=>remove('portal_sessions','user_id=eq.'+q(id));
 async function accounts(){return {accounts:(await db('portal_profiles','select=username,enabled,role,clearance&order=username.asc'))}}
 async function content(){const c=(await db('portal_content','id=eq.1&limit=1'))[0];if(!c)fail(503,'초기 데이터베이스 설정이 필요합니다.');const d=c.data;const safe={};for(const k of Object.keys(fields)){safe[k]=Array.isArray(d[k])?d[k]:[]}safe.public_leadership=roles.map(role=>({role,name:str(safe.public_leadership.find(x=>x.role===role)?.name,80)}));safe.updated=str(d.updated,30);safe.version=c.version;return safe}
 let authenticatedActor=null,requestedAction='';
 try{
  if(!['GET','POST'].includes(request.method))fail(405,'허용되지 않은 요청입니다.');
  if(post&&(request.headers.get('Origin')!==url.origin||request.headers.get('X-FAD-Request')!=='1'))fail(403,'허용되지 않은 요청입니다.');
  const upload=path==='documents/upload';let body={};
  if(post&&!upload){if(!request.headers.get('Content-Type')?.startsWith('application/json'))fail(400,'잘못된 요청 형식입니다.');const raw=await request.text();if(raw.length>(path==='intranet'?1500000:65536))fail(413,'요청 크기 제한을 초과했습니다.');try{body=JSON.parse(raw)}catch{fail(400,'잘못된 요청입니다.')}if(!body||typeof body!=='object'||Array.isArray(body))fail(400,'잘못된 요청입니다.');}
  if(path==='auth/roblox/status'&&!post)return reply({mode:ready?'ready':configured?'pending':'legacy',revision:'1.1',auth_revision:'33.2'});
  if(path==='auth/roblox/start'){const r=await beginRoblox('register');return post?reply({url:r.url},200,{'Set-Cookie':r.cookie}):flowRedirect(r.url,r.cookie);}
  if(path==='auth/roblox/callback'&&!post)return callbackRoblox();
  if(path==='auth/roblox/proof'&&!post){const f=await activeFlow();if(!f||f.stage!=='verified')return reply({verified:false});if(f.mode==='link'){const a=await session();if(!a||a.id!==f.actor)fail(403,'기존 계정으로 로그인한 뒤 다시 연동하세요.');}return reply({verified:true,mode:f.mode,username:f.roblox_username,picture:f.roblox_picture});}
  if(path==='auth/roblox/link-start'&&post){const a=await authRequired();if(a.role==='owner')fail(403,'최고관리자 복구 계정은 별도로 유지됩니다.');if(a.roblox_user_id)fail(409,'이미 Roblox 계정이 연동되어 있습니다.');const r=await beginRoblox('link',a.id);return reply({url:r.url},200,{'Set-Cookie':r.cookie});}
  if(path==='auth/roblox/link'&&post){const a=await authRequired();if(a.role==='owner'||a.roblox_user_id)fail(403,'연동할 수 없는 계정입니다.');const f=await consumeProof('link',a.id);if((await db('portal_profiles','roblox_user_id=eq.'+q(f.roblox_user_id)+'&limit=1')).length)fail(409,'이미 다른 계정에 연동된 Roblox 계정입니다.');const rows=await patch('portal_profiles','id=eq.'+q(a.id)+'&roblox_user_id=is.null',robloxFields(f));if(!rows?.length)fail(409,'이미 연동되었습니다.');await audit(a.username,'roblox_link').catch(()=>{});return reply({ok:true},200,{'Set-Cookie':flowCookie('',0)});}
  if(path==='health'&&!post)return reply({ok:true});
  if(path==='data'&&!post&&APP==='fad')return reply(await content());
  if(path==='intranet-public'&&!post)return reply(await remote('/rest/v1/rpc/katc_public',{method:'POST',body:{}}));
  if(path==='session'&&!post)return reply(await loginInfo(await session()));
  if(path==='login'&&post){const name=str(body.username,80).toLowerCase();if(!validName(name)||typeof body.password!=='string'||body.password.length>512)fail(401,'아이디 또는 비밀번호가 올바르지 않습니다.');
   const allowed=await remote('/rest/v1/rpc/portal_login_attempt',{method:'POST',body:{p_key:await sha((request.headers.get('CF-Connecting-IP')||'unknown')+'|'+name)}});if(!allowed){await audit(name,'login_rate_limited').catch(()=>{});fail(429,'로그인 시도 횟수를 초과했습니다.');}
   let a;try{a=await remote('/auth/v1/token?grant_type=password',{method:'POST',auth:anon,body:{email:email(name),password:body.password}})}catch(e){if(e.status===401||e.status===429)await audit(name,'login_failed').catch(()=>{});throw e}const p=await profile(name);if(!p||!p.enabled||p.id!==a.user?.id)fail(403,'활성 계정이 아닙니다.');await checkLinked(p,true);const raw=random(),csrf=random();await remove('portal_sessions','expires=lt.'+q(new Date().toISOString()));await add('portal_sessions',{token:await sha(raw),user_id:p.id,csrf,expires:new Date(Date.now()+28800000).toISOString()});await audit(name,'login');return reply(await loginInfo({...p,csrf}),200,{'Set-Cookie':cookie(raw)});
  }
  if(path==='register'&&post){
   let f=null,a=null; if(configured){requireRoblox();a=await activeFlow();if(!a||a.stage!=='verified'||a.mode!=='register')fail(403,'Roblox 본인 인증 후 가입하세요.');} const name=configured?String(a.roblox_username||'').toLowerCase():str(body.username,80).toLowerCase();if(!validName(name)||name==='admin'||!validPassword(body.password))fail(400,'아이디는 영문·숫자 등 3자 이상, 비밀번호는 8자 이상이어야 합니다.');
   const allowed=await remote('/rest/v1/rpc/portal_login_attempt',{method:'POST',body:{p_key:await sha('register|'+(request.headers.get('CF-Connecting-IP')||'unknown'))}});if(!allowed)fail(429,'가입 시도 횟수를 초과했습니다.');
   if(await profile(name))fail(409,'이미 사용 중인 아이디입니다. 기존 계정으로 로그인하여 연동하세요.');
   if(configured){f=await consumeProof('register');if((await db('portal_profiles','roblox_user_id=eq.'+q(f.roblox_user_id)+'&limit=1')).length)fail(409,'이미 가입한 Roblox 계정입니다.');}
   const user=await remote('/auth/v1/admin/users',{method:'POST',body:{email:email(name),password:body.password,email_confirm:true}});const id=user.id||user.user?.id;if(!id)fail(503,'계정 생성에 실패했습니다.');
   try{await add('portal_profiles',{id,username:name,role:'member',clearance:1,enabled:true,...(f?robloxFields(f):{})})}catch(e){await remote('/auth/v1/admin/users/'+id,{method:'DELETE'}).catch(()=>{});throw e}
   await audit(name,'register').catch(()=>{});return reply({ok:true},201,f?{'Set-Cookie':flowCookie('',0)}:{});
  }
  if(!post&&/^gallery\/[0-9a-f-]{36}$/.test(path)){
   const b=await remote('/rest/v1/rpc/katc_public_image',{method:'POST',body:{photo_id:path.split('/')[1]}});if(!b)fail(404,'사진을 찾을 수 없습니다.');return jpeg(b);
  }
  if(path==='public-services'&&request.method==='GET'){const kind=url.searchParams.get('kind');if(!['law','calendar'].includes(kind))fail(400,'잘못된 요청입니다.');return reply({rows:await rpc('katc_public_services_v116',{p_kind:kind})});}
  const s=await authRequired();authenticatedActor=s.username;requestedAction=typeof body.action==='string'?body.action.slice(0,60).replace(/[^a-z_]/g,''): '';
  if(!post&&/^gallery-private\/[0-9a-f-]{36}$/.test(path)){
   const r=await dispatch(s.id,'gallery_image_private',{id:path.split('/')[1]});return jpeg(r.image);
  }
  if(path==='law-history'&&post){if(!/^[0-9a-f-]{36}$/i.test(body.id||''))fail(400,'잘못된 요청입니다.');return reply({rows:await rpc('katc_law_history_v116',{actor:s.id,p_id:body.id})});}
  if(path==='service-management'&&post){if(!['publish','calendar_edit'].includes(body.action)||!body.payload||typeof body.payload!=='object'||Array.isArray(body.payload))fail(400,'잘못된 요청입니다.');return reply({result:await rpc('katc_manage_services_v116',{actor:s.id,action:body.action,payload:body.payload})});}
  if(path==='operations'&&post){
   const actions=['list','quota_list','quota_save','card_list','card_detail','card_link','audit_list','security_set','restore_person','important_list','important_mark','important_read','notifications','notification_read','dashboard','create','review','vote','revise','archive'];
   if(!actions.includes(body.action)||!body.payload||typeof body.payload!=='object'||Array.isArray(body.payload))fail(400,'잘못된 요청입니다.');
   return reply({result:await rpc('katc_v7_dispatch',{actor:s.id,action:body.action,payload:body.payload})});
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
   return reply({result:await dispatch(s.id,body.action,body.payload)});
  }
  if(path==='logout'&&post){await remove('portal_sessions','token=eq.'+s.token);await audit(s.username,'logout');return reply({ok:true},200,{'Set-Cookie':cookie('',0)})}
  if(path==='password'&&post){if(!validPassword(body.password)||typeof body.current!=='string'||body.current.length>512)fail(400,'새 비밀번호는 8자 이상이어야 합니다.');await remote('/auth/v1/token?grant_type=password',{method:'POST',auth:anon,body:{email:email(s.username),password:body.current}});await remote('/auth/v1/admin/users/'+s.id,{method:'PUT',body:{password:body.password}});await revoke(s.id);await audit(s.username,'change password');return reply({ok:true},200,{'Set-Cookie':cookie('',0)})}
  if(path==='accounts'){
   const access=await dispatch(s.id,'overview',{});if(!s.owner&&!access.account_manage)fail(403,'계정 관리 권한이 필요합니다.');if(!post){const a=await accounts();return reply({accounts:s.owner?a.accounts:a.accounts.filter(p=>p.role!=='owner'&&p.username!=='admin')});}const name=str(body.username,80).toLowerCase(),action=body.action;if(!validName(name)||name==='admin')fail(400,'유효한 아이디를 입력하세요. admin 계정은 보호됩니다.');const p=await profile(name);
   const role=APP==='fad'?'member':body.role==='manager'?'manager':'member';const clearance=APP==='fad'?1:Number(body.clearance||1);if(!Number.isInteger(clearance)||clearance<1||clearance>3)fail(400,'보안 등급을 확인하세요.');
   if(action==='create'){if(p)fail(409,'이미 존재하는 아이디입니다.');if(!validPassword(body.password))fail(400,'새 비밀번호는 8자 이상이어야 합니다.');const u=await remote('/auth/v1/admin/users',{method:'POST',body:{email:email(name),password:body.password,email_confirm:true}});const id=u.id||u.user?.id;try{await add('portal_profiles',{id,username:name,role,clearance,enabled:true})}catch(e){if(id)await remote('/auth/v1/admin/users/'+id,{method:'DELETE'}).catch(()=>{});throw e}}
   else{if(!p||p.role==='owner')fail(404,'계정을 찾을 수 없습니다.');if(action==='reset'){if(!validPassword(body.password))fail(400,'새 비밀번호는 8자 이상이어야 합니다.');await remote('/auth/v1/admin/users/'+p.id,{method:'PUT',body:{password:body.password}})}else if(action==='disable'||action==='enable')await patch('portal_profiles','id=eq.'+p.id,{enabled:action==='enable'});else if(action==='permissions'&&APP==='nis')await patch('portal_profiles','id=eq.'+p.id,{role,clearance});else if(action==='delete'){await patch('portal_profiles','id=eq.'+p.id,{enabled:false});await revoke(p.id);}else fail(400,'잘못된 요청입니다.');await revoke(p.id)}
   await audit(s.username,'account '+action,name);const a=await accounts();return reply({accounts:s.owner?a.accounts:a.accounts.filter(p=>p.role!=='owner'&&p.username!=='admin')});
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
   if(upload&&post){if(!canWrite)fail(403,'등록 권한이 필요합니다.');if(Number(request.headers.get('Content-Length')||0)>11000000)fail(413,'10MB 이하의 파일만 등록할 수 있습니다.');const form=await request.formData();const file=form.get('file'),title=str(form.get('title'),200),description=str(form.get('description'),2000),level=Number(form.get('level'));if(!title||!Number.isInteger(level)||level<1||level>max||!(file instanceof File)||file.size<1||file.size>10485760)fail(400,'제목, 파일 및 보안 등급을 확인하세요.');const ext=file.name.split('.').pop().toLowerCase(),mime=fileTypes[ext];if(!mime)fail(400,'지원하지 않는 파일 형식입니다.');const id=crypto.randomUUID(),object_path=id+'.'+ext;const bytes=await file.arrayBuffer();await remote('/storage/v1/object/portal-private/'+object_path,{method:'POST',body:bytes,headers:{'Content-Type':mime,'x-upsert':'false'}});try{await add('portal_documents',{id,title,description,level,filename:str(file.name,200),mime,size:file.size,object_path,created_by:s.username})}catch(e){await remote('/storage/v1/object/portal-private',{method:'DELETE',body:{prefixes:[object_path]}}).catch(()=>{});throw e}await audit(s.username,'upload document',id);return reply({ok:true})}
   if(path.startsWith('documents/')){const id=path.split('/')[1];if(!/^[0-9a-f-]{36}$/.test(id))fail(404,'문서를 찾을 수 없습니다.');const doc=(await db('portal_documents','id=eq.'+id+'&level=lte.'+max+'&limit=1'))[0];if(!doc)fail(404,'문서를 찾을 수 없거나 열람 권한이 없습니다.');if(!post&&path===`documents/${id}/download`){const result=await remote('/storage/v1/object/authenticated/portal-private/'+q(doc.object_path),{raw:true});await audit(s.username,'download document',id);return new Response(result.body,{headers:{...baseHeaders,'Content-Type':'application/octet-stream','Content-Disposition':"attachment; filename*=UTF-8''"+encodeURIComponent(doc.filename).replace(/['()*]/g,c=>'%'+c.charCodeAt(0).toString(16))}})}
    if(post&&path===`documents/${id}/edit`){if(!canWrite)fail(403,'수정 권한이 필요합니다.');const title=str(body.title,200),level=Number(body.level);if(!title||!Number.isInteger(level)||level<1||level>max)fail(400,'제목과 등급을 확인하세요.');await patch('portal_documents','id=eq.'+id,{title,description:str(body.description,2000),level});await audit(s.username,'edit document',id);return reply({ok:true})}
    if(post&&path===`documents/${id}/delete`){if(!canWrite)fail(403,'삭제 권한이 필요합니다.');await remote('/storage/v1/object/portal-private',{method:'DELETE',body:{prefixes:[doc.object_path]}});await remove('portal_documents','id=eq.'+id);await audit(s.username,'delete document',id);return reply({ok:true})}
   }
  }
  fail(404,'페이지를 찾을 수 없습니다.');
 }catch(e){if(authenticatedActor&&post&&[403,409].includes(e.status)&&['intranet','operations','petitions'].includes(path))await audit(authenticatedActor,'request_denied',path+':'+requestedAction).catch(()=>{});if(!e.status)console.error('Portal API failed',e.name);return reply({error:e.status?e.message:'일시적인 서버 오류입니다.'},e.status||500)}
}
