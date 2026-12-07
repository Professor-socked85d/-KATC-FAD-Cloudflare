// Only a public configuration flag is requested; no secret or user lookup.
(()=>{'use strict';const form=document.getElementById('loginForm'),row=form?.querySelector('[data-admin-otp]');if(!row)return;const input=row.querySelector('input'),name=form.elements.username;let enabled=false;
function sync(){const show=enabled&&name.value.trim().toLowerCase()==='admin';row.hidden=!show;input.disabled=!show;if(!show)input.value='';}
name.addEventListener('input',sync);name.addEventListener('change',sync);form.addEventListener('reset',()=>queueMicrotask(sync));window.addEventListener('katc:mfa-required',()=>{enabled=true;sync();if(!row.hidden)input.focus();});sync();
fetch('/api/auth/mfa-status',{cache:'no-store',credentials:'same-origin'}).then(r=>{if(!r.ok)throw Error();return r.json()}).then(d=>{enabled=d.enabled===true;sync()}).catch(()=>{});
})();
