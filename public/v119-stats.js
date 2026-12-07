/* V1.1.9 — shared public/internal statistics, no additional data disclosure. */
(()=>{'use strict';
const E=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const count=v=>Math.max(0,Number(v)||0).toLocaleString();
const ranks={general:['장성급 장교','General officers'],field:['영관급 장교','Field officers'],company:['위관급 장교','Company officers'],warrant:['준사관','Warrant officers'],master:['원사','Sergeants major'],nco:['부사관','NCOs'],soldier:['병사','Enlisted'],civilian:['군무원','Military Civil Servant'],other:['기타 직급','Other']};
const pref=new WeakMap();
window.katc119Stats=(host,data,unitCode='',internal=false)=>{
 const english=document.documentElement.lang==='en',T=(ko,en)=>document.body.classList.contains('katc-fad')&&typeof t==='function'?t(ko):(english?en:ko);
 const rows=Array.isArray(data.units)?data.units:[],by=new Map(rows.map(u=>[u.id,u]));
 const under=(u,id)=>{const seen=new Set();while(u&&!seen.has(u.id)){if(u.id===id)return true;seen.add(u.id);u=by.get(u.parent);}return false;};
 const initial=rows.find(u=>u.code===unitCode),scope=initial?rows.filter(u=>under(u,initial.id)):rows;
 const p=pref.get(host)||{tab:'summary',unit:initial?.id||'',q:''};pref.set(host,p);if(p.unit&&!scope.some(x=>x.id===p.unit))p.unit=initial?.id||'';
 const tabs={summary:['종합 현황','Overview'],rank:['계급별 현황','By rank'],unit:['부대별 현황','By unit'],concurrent:['겸직 현황','Concurrent assignments']};
 const grid=(arr)=>`<div class="v118-grid">${arr.map(([label,val])=>`<div><small>${E(label)}</small><strong>${count(val)}</strong></div>`).join('')}</div>`;
 const depth=(u)=>{let d=0;const seen=new Set();while(u.parent&&by.has(u.parent)&&!seen.has(u.id)&&u.id!==initial?.id){seen.add(u.id);d++;u=by.get(u.parent);}return d;};
 const trail=u=>{let out=[T(u.name,u.name)],seen=new Set();while(u.parent&&by.has(u.parent)&&!seen.has(u.id)){seen.add(u.id);u=by.get(u.parent);out.unshift(T(u.name,u.name));}return out.join(' / ');};
 const ordered=[...scope].sort((a,b)=>trail(a).localeCompare(trail(b),'ko'));
 const options=(!initial?`<option value="">${T('전군 전체','All units')}</option>`:'')+ordered.map(u=>`<option value="${E(u.id)}" ${u.id===p.unit?'selected':''}>${E('　'.repeat(Math.min(depth(u),4))+T(u.name,u.name))}</option>`).join('');
 function draw(){const selected=by.get(p.unit),d=selected||data,sub=selected?ordered.filter(u=>under(u,selected.id)&&u.id!==selected.id):ordered;
 host.innerHTML=`<h2>${E(initial?T(initial.name,initial.name):T('전군','All KATC'))} · ${T('등록 인원 현황','Registered personnel')}</h2><p class="muted">${T('KATC 인사 시트 기준 · 기밀 제외 · 중복 제거','KATC roster only · classified roles excluded · deduplicated')}</p><div class="v119-tabs" role="group" aria-label="${T('통계 종류','Statistics category')}">${Object.entries(tabs).map(([id,l])=>`<button type="button" data-stat-tab="${id}" aria-pressed="${p.tab===id}">${E(T(...l))}</button>`).join('')}</div><label class="v119-unit-choice">${T('부대 선택','Select unit')}<select data-stat-unit>${options}</select></label><div data-stat-body></div>`;
 const body=host.querySelector('[data-stat-body]');const b=d.buckets||{}, military=Number(d.total||0)-Number(b.civilian||0)-Number(b.other||0);
 const table=(list,concurrent=false)=>`<div class="v118-table"><table><thead><tr><th>${T('부대','Unit')}</th>${concurrent?`<th>${T('겸직 인원','Concurrent members')}</th>`:`<th>${T('직속 인원','Direct personnel')}</th><th>${T('예하 포함','Including subunits')}</th>`}</tr></thead><tbody>${list.map(u=>`<tr><td><button type="button" class="v119-unit-link" data-stat-open="${E(u.id)}">${E(T(u.name,u.name))}</button></td>${concurrent?`<td>${count(u.concurrent)}</td>`:`<td>${count(u.direct)}</td><td>${count(u.total)}</td>`}</tr>`).join('')||`<tr><td colspan="${concurrent?2:3}">${T('해당 부대가 없습니다.','No matching units.')}</td></tr>`}</tbody></table></div>`;
 const summary=()=>grid([[T('전체 가입 인원','Total members'),d.total],[T('군인','Military personnel'),military],[T('군무원','Military Civil Servant'),b.civilian],[T('기타 직급','Other'),b.other],[T('겸직 인원','Concurrent members'),d.concurrent],...(selected?[[T('직속 인원','Direct personnel'),selected.direct]]:[])]);
 function drawTable(){const q=p.q.toLowerCase();const list=sub.filter(u=>trail(u).toLowerCase().includes(q));body.querySelector('[data-stat-table]').innerHTML=table(list,p.tab==='concurrent');}
 if(p.tab==='summary')body.innerHTML=summary();
 if(p.tab==='rank')body.innerHTML=grid(Object.entries(ranks).map(([k,l])=>[T(...l),b[k]]))+`<details><summary>${T('군무원 직급별 현황','Military Civil Servant by grade')}</summary>${grid(Array.from({length:9},(_,i)=>[T((i+1)+'급 군무원','Grade '+(i+1)+' Military Civil Servant'),d.civilian_grades?.[(i+1)+'급군무원']]))}</details>`;
 if(p.tab==='unit'||p.tab==='concurrent'){body.innerHTML=summary()+`<label class="v119-unit-choice">${T('부대 검색','Search unit')}<input type="search" data-stat-search value="${E(p.q)}"></label><div data-stat-table></div><p class="muted">${T('예하 포함 수는 상급 부대와 중복됩니다. 겸직은 전체 가입 인원에 중복 합산하지 않습니다.','Inclusive totals overlap. Concurrent members are not added to the deduplicated total.')}</p>`;drawTable();body.querySelector('[data-stat-search]').oninput=e=>{p.q=e.target.value;drawTable();};}
 host.querySelector('[data-stat-unit]').onchange=e=>{p.unit=e.target.value;p.q='';draw();};host.querySelectorAll('[data-stat-tab]').forEach(b=>b.onclick=()=>{p.tab=b.dataset.statTab;p.q='';draw();});body.onclick=e=>{const b=e.target.closest('[data-stat-open]');if(b){p.unit=b.dataset.statOpen;p.q='';draw();}};
 }
 draw();
};})();
