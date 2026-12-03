'use strict';
async function renderMedalRecipients(c,seq){
 const M=window.KATCMedals;
 const rows=await run('post_list');if(seq!==sequence)return;
 const managed=rows.map(M.parse).filter(Boolean), merged=M.merge(rows);
 c.innerHTML=`<h2>훈장 수훈자 관리</h2><p class="muted">KATC 가상 커뮤니티 수훈자 명부입니다. 저장하면 공개 홈페이지의 해당 훈장 명단에 표시됩니다. 실제 개인정보는 입력하지 마세요.</p><p><a href="/#honors" target="_blank" rel="noopener">공개 수훈자 명부 보기</a></p><div id="medalEditor"></div><label>훈장별 조회<select id="medalFilter">${opts(M.types.map(t=>({id:t[0],name:t[1]})),'전체')}</select></label><div id="medalRows"></div>`;
 const can=Boolean(model.organization);
 function edit(r){if(!can)return;$('#medalEditor').innerHTML=`<form id="medalForm"><h3>${r?'수훈자 수정':'수훈자 추가'}</h3><label>훈장 종류<select name="medal" required>${opts(M.types.map(t=>({id:t[0],name:t[1]})),'선택')}</select></label><label>수훈자 닉네임<input name="nickname" required maxlength="80" pattern="[A-Za-z0-9_.\\-]+" value="${esc(r?.nickname||'')}"></label><label>수훈일 (선택)<input name="date" type="date" value="${esc(r?.date||'')}"></label><label>공적 및 수훈 사유 (선택, 공개)<textarea name="reason" maxlength="1000">${esc(r?.reason||'')}</textarea></label><button type="submit">${r?'수정 저장':'수훈자 등록'}</button>${r?' <button type="button" id="medalCancel">취소</button>':''}</form>`;
 const f=$('#medalForm');f.elements.medal.value=r?.medal||'';
 if(r)$('#medalCancel').onclick=()=>edit();
 handle(f,async v=>{const x={medal:v.medal,nickname:v.nickname.trim(),date:v.date||'',reason:v.reason.trim()};const payload=M.payload(x,r);const latest=await run('post_list');if(M.merge(latest).some(y=>M.key(y)===M.key(x)&&(!r||y.id!==r.id)))throw Error('이미 해당 훈장에 등록된 수훈자입니다.');await run('post_save',payload);await render('medal-recipients')});
 }
 function list(){const k=$('#medalFilter').value;$('#medalRows').innerHTML=M.types.filter(t=>!k||t[0]===k).map(t=>{const people=merged.filter(x=>x.medal===t[0]);return `<article class="entry"><h3>${esc(t[1])} · ${people.length}명</h3>${people.map(x=>`<div class="v27-recipient"><strong>${esc(x.nickname)}</strong>${x.date?` · ${esc(x.date)}`:''}${x.reason?`<p>${esc(x.reason)}</p>`:''}${x.legacy?'<small class="muted"> · 기존 기록</small>':can?` <button type="button" data-medal-edit="${esc(x.id)}">수정</button> <button type="button" class="danger" data-medal-archive="${esc(x.id)}">보관</button>`:''}</div>`).join('')||'<p class="muted">등록된 수훈자 없음</p>'}</article>`}).join('')}
 if(can)edit();else $('#medalEditor').textContent='수훈자 등록 및 수정은 Admin과 육군 수뇌부만 가능합니다.';
 list();$('#medalFilter').onchange=list;
 $('#medalRows').onclick=async e=>{if(!can)return;const a=e.target.closest('[data-medal-edit]'),b=e.target.closest('[data-medal-archive]');if(a){const r=managed.find(x=>x.id===a.dataset.medalEdit);if(r)edit(r)}if(b){const r=managed.find(x=>x.id===b.dataset.medalArchive);if(!r||!confirm('이 수훈 기록을 보관하시겠습니까? 공개 명단에서 제외됩니다.'))return;b.disabled=true;try{await run('post_archive',{id:r.id,version:r.version,unit_id:''});await render('medal-recipients')}catch(err){msg(err.message);b.disabled=false}}};
}
