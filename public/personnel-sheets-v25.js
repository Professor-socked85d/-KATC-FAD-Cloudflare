'use strict';
const sheetNorm=v=>String(v??'').replace(/\s+/g,'').toLowerCase();
const sheetClassified=(unit,name)=>!!unit&&(/^fad(?:-|$)/.test(unit.code))&&(/대사$/.test(sheetNorm(name))||['ambassador','chiefambassador','seniorambassador'].includes(sheetNorm(name)));
const sheetRetired=new Set(['swc','swc-7','swc-31','swc-31-1','mp-hq','mp-special-1']);
function sheetRows(unit,people,positions){
 const slots=KATC_SHEET_SLOTS.filter(s=>s.code===unit.code).sort((a,b)=>a.order-b.order), used=new Set(), covered=new Set(), result=[];
 const local=positions.filter(p=>p.unit_id===unit.id&&p.active!==false);
 people=people.filter(x=>!sheetClassified(unit,x.position_name)&&!positions.some(y=>y.id===x.position_id&&sheetClassified(unit,y.name)));
 const eligible=people.filter(p=>['active','leave'].includes(p.status));
 for(const s of slots){
  const aliases=new Set(s.aliases.map(sheetNorm).concat(sheetNorm(s.title))), matches=p=>aliases.has(sheetNorm(p.name??p.position_name));
  const localOptions=local.filter(matches);const options=localOptions.length?localOptions:positions.filter(p=>p.active!==false&&matches(p));
  if(sheetClassified(unit,s.title)){options.forEach(p=>covered.add(p.id));result.push({unit_id:unit.id,kind:'classified',nickname:'',rank_name:'',position_name:s.title,position_id:'',status:'classified'});continue;}
  const chosen=options.find(p=>p.name===s.title)|| (options.length===1?options[0]:null);
  localOptions.forEach(p=>covered.add(p.id));
  const found=eligible.filter(p=>!used.has(p)&& (matches(p)||options.some(o=>p.position_id===o.id)));
  if(found.length){for(const p of found){used.add(p);result.push({...p,kind:'person',expected:s.rank,rankReference:!!s.rankReference,slotTitle:s.title,conflict:!s.multiple&&found.length>1});}continue}
  if(s.omitDraft&&!options.length)continue;
  result.push({unit_id:unit.id,kind:'vacant',nickname:'',rank_name:s.rank,rankReference:!!s.rankReference,position_name:s.title,position_id:chosen?.id||'',status:'vacant',missingPosition:!chosen,multiple:s.multiple});
 }
 for(const p of people){if(!used.has(p))result.push({...p,kind:'person'});}
 for(const p of local){if(!sheetClassified(unit,p.name)&&!covered.has(p.id)&&!eligible.some(r=>r.position_id===p.id||sheetNorm(r.position_name)===sheetNorm(p.name)))result.push({unit_id:unit.id,kind:'vacant',nickname:'',rank_name:'',position_name:p.name,position_id:p.id,status:'vacant'});}
 return result;
}
async function renderPersonnelSheets(c,seq){
 const units=model.units.filter(u=>u.personnel_read&&u.active!==false&&!sheetRetired.has(u.code)), writable=model.units.filter(u=>u.personnel&&u.active!==false&&!sheetRetired.has(u.code)), canWrite=id=>writable.some(u=>u.id===id);
 const byId=new Map(model.units.map(u=>[u.id,u]));
 function groupOf(u){let x=u,seen=new Set();while(x.parent_id&&byId.has(x.parent_id)&&!seen.has(x.id)){seen.add(x.id);x=byId.get(x.parent_id);}return x;}
 const groups=[...new Map(units.map(u=>{const g=groupOf(u);return [g.id,g]})).values()].sort((a,b)=>(unitOrder.indexOf(a.code)<0?999:unitOrder.indexOf(a.code))-(unitOrder.indexOf(b.code)<0?999:unitOrder.indexOf(b.code))||a.name.localeCompare(b.name,'ko'));
 const label=u=>pathName(u), sheetState={...states,vacant:'공석',classified:'기밀 사항',available:'미배치 · 인원 등록 가능',unconfirmed:'직책 확인 필요'};
 const preferred=groups.find(g=>g.code==='hq')||groups[0];
 c.innerHTML=`<div class="v25-heading"><div><h2>인사행정 · 부대별 인사 시트</h2><p class="muted">현재 인사편제와 자동 연동합니다. 공석은 별도 인원으로 등록하지 않습니다. 인사 변동은 결재 승인 후 반영됩니다.</p></div><a href="#v7-order">인사보고 · 결재함 →</a></div><div class="sheet-tools v25-tools"><label>보직별 시트<select id="sheetGroup">${opts(groups,'권한 내 전체 보직')}</select></label><label>부서별 시트<select id="unitSelect"></select></label><label>검색<input id="sheetSearch" placeholder="닉네임·계급·직책·소속"></label><label>계급<select id="rankFilter"><option value="">전체</option></select></label><label>직책<select id="positionFilter"><option value="">전체</option></select></label><label>상태<select id="stateFilter">${opts(named(sheetState),'전체')}</select></label><button id="refresh">새로고침</button><button id="newPerson" ${writable.length?'':'hidden'}>인원 등록</button></div><div id="personForm"></div><div id="people"></div>`;
 let sheets=[],visibleRows=[],sort='',direction=1,loadId=0;
 const selectedGroup=()=>$('#sheetGroup').value;
 const groupUnits=()=>units.filter(u=>!selectedGroup()||groupOf(u).id===selectedGroup());
 function resetUnit(){const us=groupUnits();$('#unitSelect').innerHTML=opts(us.map(u=>({...u,name:label(u)})), '보직 전체 부서');}
 if(preferred)$('#sheetGroup').value=preferred.id;resetUnit();
 const filterList=(el,values)=>{const old=el.value;el.innerHTML='<option value="">전체</option>'+[...new Set(values.filter(Boolean))].sort((a,b)=>a.localeCompare(b,'ko')).map(v=>`<option value="${esc(v)}">${esc(v)}</option>`).join('');el.value=old;};
 function draw(){
  const q=$('#sheetSearch').value.trim().toLowerCase(),rank=$('#rankFilter').value,pos=$('#positionFilter').value,st=$('#stateFilter').value;
  const hasFilter=!!(q||rank||pos||st);visibleRows=[];
  const all=sheets.flatMap(s=>s.rows),isPerson=r=>r.kind==='person';
  const counts=`<div class="v25-stats"><span>시트 <b>${sheets.length}</b></span><span>현원 <b>${all.filter(r=>isPerson(r)&&['active','leave'].includes(r.status)).length}</b></span><span>공석 <b>${all.filter(r=>r.kind==='vacant').length}</b></span><span>직책 확인 필요 <b>${all.filter(r=>r.kind==='unconfirmed').length}</b></span></div>`;
  const heads=[['nickname','닉네임'],['rank_name','계급 / 직급'],['position_name','직책'],['status','상태']];
  const cards=sheets.map(s=>{const rows=s.rows.filter(r=>(!q||[r.nickname,r.rank_name,r.position_name,r.slotTitle,label(s.unit)].join(' ').toLowerCase().includes(q))&&(!rank||r.rank_name===rank)&&(!pos||r.position_name===pos)&&(!st||r.status===st));
   if(sort)rows.sort((a,b)=>String(a[sort]||'').localeCompare(String(b[sort]||''),'ko',{numeric:true})*direction);
   if(hasFilter&&!rows.length&&!s.error)return '';
   const body=rows.map((r,i)=>{const idx=visibleRows.push(r)-1,person=isPerson(r),state=sheetState[r.status]||r.status||'미확인';return `<tr class="v25-${esc(r.kind)}"><td>${i+1}</td><td>${esc(person?r.nickname:r.kind==='classified'?'기밀 사항':r.kind==='vacant'?'공석':'—')}</td><td>${esc(r.rank_name||'—')}${!person&&r.rankReference&&r.rank_name?' (참고)':''}${person&&r.expected&&r.rank_name!==r.expected?`<small class="v25-expected">${r.rankReference?'편제 참고':'지정'}: ${esc(r.expected)}</small>`:''}</td><td>${esc(r.position_name||'미지정')}${r.conflict?'<small class="v25-expected">중복 배치 확인 필요</small>':''}${r.missingPosition?'<small class="v25-expected">직책 등록 필요</small>':''}</td><td>${esc(state)}</td><td>${r.kind==='classified'?'<span class="muted">등록 제한</span>':canWrite(r.unit_id)?person&&r.id?`<button data-edit="${idx}">수정</button> <button data-history="${idx}">이력</button>`:!person&&r.position_id?`<button data-assign="${idx}">배치 보고</button>`:'<span class="muted">—</span>':'<span class="muted">읽기 전용</span>'}</td></tr>`;}).join('');
   return `<section class="v25-sheet"><div class="v25-sheet-title"><div><small>${esc(label(s.unit))}</small><h3>${esc(s.unit.name)} 인사 시트</h3></div>${canWrite(s.unit.id)?`<button data-new="${esc(s.unit.id)}">인원 등록</button>`:''}</div>${s.error?`<p class="v25-error">조회 실패 · ${esc(s.error)}. 공석 여부를 판단하지 않습니다.</p>`:`<div class="table-wrap sheet-scroll"><table class="person-sheet"><thead><tr><th>번호</th>${heads.map(([k,n])=>`<th><button class="sheet-sort" data-sort="${k}">${n}${sort===k?(direction===1?' ↑':' ↓'):''}</button></th>`).join('')}<th>관리</th></tr></thead><tbody>${body||'<tr><td colspan="6">등록된 인원·직책이 없습니다. 인원 및 직책 자료를 확인해 주세요.</td></tr>'}</tbody></table></div>`}</section>`;}).join('');
  $('#people').innerHTML=counts+(cards||'<p>조건에 해당하는 시트가 없습니다.</p>');
 }
 async function load(){const selected=$('#unitSelect').value,mine=++loadId,scope=groupUnits().filter(u=>!selected||u.id===selected);$('#people').textContent='시트 조회 중…';sheets=[];const result=[];for(let i=0;i<scope.length;i+=3){const batch=await Promise.all(scope.slice(i,i+3).map(async unit=>{try{const [people,positions]=await Promise.all([run('personnel_list',{unit_id:unit.id}),run('positions_list',{unit_id:unit.id})]);if(!Array.isArray(people)||!Array.isArray(positions))throw Error('잘못된 조회 응답');return {unit,rows:sheetRows(unit,people.map(p=>({...p,unit_id:unit.id})),positions)};}catch(e){return {unit,rows:[],error:e.message}}}));if(seq!==sequence||mine!==loadId)return;result.push(...batch)}if(seq!==sequence||mine!==loadId)return;sheets=result;const rows=sheets.flatMap(s=>s.rows);filterList($('#rankFilter'),rows.map(r=>r.rank_name));filterList($('#positionFilter'),rows.map(r=>r.position_name));draw();}
 async function edit(r={}){if(r.kind==='classified')return;if(r.unit_id&&!canWrite(r.unit_id))return;if(!writable.length)return;const selected=$('#unitSelect').value,defaultUnit=groupUnits().find(u=>canWrite(u.id))?.id||writable[0].id;
  const assignment=r.kind&&r.kind!=='person';const presetRank=assignment&&(/~|–|〜/.test(r.rank_name||''))?'':r.rank_name;
  $('#personForm').innerHTML=`<form id="personEdit"><h3>${r.id?'인원 수정':assignment?'공석·직책 배치 보고':'인원 등록'}</h3><label>소속<select name="unit_id">${opts(scoped(writable))}</select></label><label>커뮤니티 닉네임<input name="nickname" maxlength="100" required value="${esc(assignment?'':r.nickname)}"></label><label>계급<input name="rank_name" list="v118RankList" maxlength="100" value="${esc(presetRank)}">${v118Datalist()}</label><label>직책<select name="position_id" required></select></label><label>상태<select name="status">${opts(named(states))}</select></label><label>인사 변동 사유<textarea name="reason" minlength="3" maxlength="1000" required></textarea></label>${model.admin?'<label><input type="checkbox" name="direct" value="true"> Admin 직접 적용 (예외)</label>':''}<button>인사보고 제출</button><button type="button" id="cancelPerson">취소</button></form>`;
  const f=$('#personEdit');f.elements.unit_id.value=r.unit_id||(canWrite(selected)?selected:defaultUnit);f.elements.status.value=assignment?'active':r.status||'active';$('#cancelPerson').onclick=()=>$('#personForm').innerHTML='';
  const positions=async()=>{const id=f.elements.unit_id.value;const list=(await run('positions_list',{unit_id:id})).filter(x=>!sheetClassified(byId.get(id),x.name));if(!f.isConnected||f.elements.unit_id.value!==id)return;f.elements.position_id.innerHTML=opts(list.map(x=>({...x,name:x.category+' · '+x.name})),'직책 선택');if(id===r.unit_id){const target=list.find(x=>x.id===r.position_id)||list.find(x=>x.name===r.position_name);if(target)f.elements.position_id.value=target.id;}};
  f.elements.unit_id.onchange=()=>positions().catch(e=>msg(e.message));await positions();if(!f.isConnected)return;handle(f,async v=>{const out=await run('personnel_save',{...v,...(r.id?{id:r.id,version:r.version}:{})});if(seq===sequence){$('#personForm').innerHTML='';if(out.state==='pending')location.hash='v7-order';else await load();}});f.scrollIntoView({block:'nearest'});
 }
 $('#people').onclick=e=>{const b=e.target.closest('[data-sort],[data-edit],[data-history],[data-assign],[data-new]');if(!b)return;if(b.dataset.sort){direction=sort===b.dataset.sort?-direction:1;sort=b.dataset.sort;draw();return;}if(b.dataset.new){edit({unit_id:b.dataset.new}).catch(e=>msg(e.message));return;}const r=visibleRows[+(b.dataset.edit??b.dataset.history??b.dataset.assign)];if(!r||!canWrite(r.unit_id))return;if(b.dataset.assign!==undefined&&r.kind!=='person'&&r.position_id||b.dataset.edit!==undefined&&r.id)edit(r).catch(e=>msg(e.message));else if(b.dataset.history!==undefined&&r.id)run('personnel_history',{id:r.id}).then(a=>{if(seq===sequence)$('#personForm').innerHTML='<h3>인사 변경 이력</h3>'+a.map(x=>`<article class="entry"><small>${esc(x.created_at)} · ${esc(x.actor_name)}</small><p>${esc(x.old_record?.rank_name||'')} ${esc(x.old_record?.position_name||'')} → ${esc(x.new_record?.rank_name||'')} ${esc(x.new_record?.position_name||'')}</p></article>`).join('');}).catch(e=>msg(e.message));};
 $('#sheetGroup').onchange=()=>{resetUnit();$('#personForm').innerHTML='';load()};$('#unitSelect').onchange=()=>{$('#personForm').innerHTML='';load()};$('#refresh').onclick=load;$('#newPerson').onclick=()=>edit().catch(e=>msg(e.message));$('#sheetSearch').oninput=draw;for(const id of ['rankFilter','positionFilter','stateFilter'])$('#'+id).onchange=draw;await load();
}
