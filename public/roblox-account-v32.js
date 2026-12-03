(()=>{'use strict';
const $=s=>document.querySelector(s),panel=$('#robloxPanel');if(!panel)return;
const status=$('#robloxStatus'),start=$('#robloxStart'),form=$('#robloxForm'),link=$('#robloxLink'),identity=$('#robloxIdentity');let csrf='',starting=false;
const say=s=>status.textContent=s;
async function api(path,body){const r=await fetch('/api/'+path,{method:body?'POST':'GET',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json','X-FAD-Request':'1','X-CSRF-Token':csrf},...(body?{body:JSON.stringify(body)}:{})});let j;try{j=await r.json()}catch{throw Error('서버 응답 형식 오류 ('+r.status+'). 배포 상태를 확인하세요.');}if(!r.ok)throw Error(j.error||'요청 실패 ('+r.status+')');return j;}
const errors={cookie_missing:'인증 쿠키가 전달되지 않았습니다. 같은 브라우저에서 다시 인증하고 쿠키 차단 설정을 확인하세요.',session_expired:'인증 세션이 만료되었거나 저장되지 않았습니다. 다시 인증하세요.',state_mismatch:'인증 요청이 일치하지 않습니다. 다른 탭을 닫고 처음부터 다시 인증하세요.',processing:'인증 처리 중이거나 이미 사용된 요청입니다. 잠시 후 이 페이지를 새로고침하세요.',not_member:'지정 그룹에서 해당 계정의 가입을 확인하지 못했습니다. 그룹 소속 및 그룹 조회 설정을 확인하세요.',cancelled:'Roblox 인증이 취소되었습니다.',denied:'Roblox 인증 또는 그룹 가입 확인이 거절되었습니다.',unavailable:'Roblox 인증 또는 그룹 조회에 실패했습니다.'};
function explain(code){if(errors[code])return errors[code];if(code.startsWith('token_'))return 'Roblox 토큰 발급 단계에서 실패했습니다. OAuth Client ID/Secret 및 Redirect URL을 확인하세요.';if(code.startsWith('userinfo_'))return 'Roblox 사용자 정보 조회에 실패했습니다. openid 및 profile 권한을 확인하세요.';if(code.startsWith('group_'))return '그룹 조회 API 호출에 실패했습니다. API 키의 그룹 읽기 권한 및 유효성을 확인하세요.';if(code.startsWith('config_'))return '서버 인증 설정이 완료되지 않았습니다.';return '인증 세션 저장 또는 서버 처리에 실패했습니다.';}
async function load(){const params=new URLSearchParams(location.search),err=params.get('error'),returned=params.get('result')==='verified';if(err)say(explain(err)+' [오류 코드: '+err+']');else if(returned)say('Roblox 인증 결과 확인 중…');
 const state=await api('auth/roblox/status');if(state.mode!=='ready'){say('Roblox 인증 설정이 완료되지 않았습니다. 관리자에게 문의하세요.');return;}
 start.hidden=false;const proof=await api('auth/roblox/proof');const s=await api('session');csrf=s.csrf||'';
 if(proof.verified){start.hidden=true;identity.textContent='인증된 Roblox 사용자 이름: '+proof.username;if(proof.picture){const img=$('#robloxAvatar');img.src=proof.picture;img.hidden=false;}
 if(proof.mode==='register'&&!s.user){form.hidden=false;form.elements.username.value=proof.username;say('그룹 가입 확인 완료. 사이트 전용 비밀번호를 설정하세요.');}
 else if(proof.mode==='link'&&s.user){link.hidden=false;say('기존 계정 '+s.user+'에 연동합니다. 기존 권한은 유지됩니다.');}
 else say('이미 로그인 중입니다. 내 계정 메뉴에서 연동하거나 로그아웃 후 새로 가입하세요.');}
 else if(s.user){start.hidden=true;say(s.roblox_username?'이미 연동되었습니다: '+s.roblox_username:'이미 로그인 중입니다. 내 계정 메뉴에서 연동하거나 로그아웃 후 신규 가입하세요.');}
 else if(returned)say('인증 완료 응답을 받았지만 가입 증명을 확인할 수 없습니다. 같은 브라우저에서 다시 인증하세요. [오류 코드: proof_missing]');
 else if(!err)say('공식 Roblox 페이지에서 본인 인증을 진행하세요.');}
start.addEventListener('click',async e=>{e.preventDefault();if(starting)return;starting=true;start.setAttribute('aria-disabled','true');say('인증 세션 생성 중…');try{const r=await api('auth/roblox/start',{});const target=new URL(r.url);if(target.origin!=='https://apis.roblox.com'||target.pathname!=='/oauth/v1/authorize')throw Error('인증 주소가 올바르지 않습니다.');location.assign(target.href);}catch(e){say(e.message);starting=false;start.removeAttribute('aria-disabled');}});
form.addEventListener('submit',async e=>{e.preventDefault();const b=form.querySelector('button');b.disabled=true;try{const p=form.elements.password.value;if(p!==form.elements.confirm.value)throw Error('비밀번호가 일치하지 않습니다.');if(!form.elements.agree.checked)throw Error('이용약관과 개인정보 처리방침을 확인하세요.');await api('register',{password:p});form.reset();form.hidden=true;say('회원가입 완료. 업무 시스템에서 로그인하세요.');$('#robloxBack').textContent='로그인하기';}catch(e){say(e.message)}finally{b.disabled=false}});
link.addEventListener('click',async()=>{link.disabled=true;try{await api('auth/roblox/link',{});link.hidden=true;say('계정 연동 완료. 기존 아이디와 권한은 유지됩니다.');}catch(e){say(e.message)}finally{link.disabled=false}});
load().catch(e=>say('인증 상태 확인 실패: '+e.message));})();
