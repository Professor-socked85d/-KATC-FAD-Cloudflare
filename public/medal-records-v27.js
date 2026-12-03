'use strict';
window.KATCMedals=(()=>{
 const types=[['taegeuk','태극무공훈장','무공훈장 1등급',['kil2tv']],['eulji','을지무공훈장','무공훈장 2등급',['Leoking0424','kil2tv']],['chungmu','충무무공훈장','무공훈장 3등급',['aiwjse7wu','kil2tv']],['hwarang','화랑무공훈장','무공훈장 4등급',['kil2tv']],['inheon','인헌무공훈장','무공훈장 5등급',['yourfacejeondoohwan','donidoni0624','kil2tv']],['science','과학기술훈장','등급 미기재',['kil2tv']]];
 const marker='KATC_MEDAL_V27';
 const nickOK=s=>typeof s==='string'&&/^[A-Za-z0-9_.-]{1,80}$/.test(s);
 const dateOK=s=>s===''||(typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s);
 const valid=x=>x&&types.some(t=>t[0]===x.medal)&&nickOK(x.nickname)&&dateOK(x.date)&&typeof x.reason==='string'&&x.reason.length<=1000;
 function parse(r){if(r.category!=='honor'||r.unit_id!=null||r.visibility==='internal')return null;try{const x=JSON.parse(r.body);return x.marker===marker&&valid(x)?{medal:x.medal,nickname:x.nickname,date:x.date,reason:x.reason,id:r.id,version:r.version}:null}catch{return null}}
 const key=x=>x.medal+'|'+x.nickname.toLowerCase();
 const legacy=()=>types.flatMap(t=>t[3].map(nickname=>({medal:t[0],nickname,date:'',reason:'',legacy:true})));
 function merge(posts){const m=new Map(legacy().map(x=>[key(x),x]));for(const p of [...posts].reverse()){const x=parse(p);if(x)m.set(key(x),x)}return [...m.values()]}
 function payload(x,r){if(!valid(x))throw Error('훈장 종류, 커뮤니티 닉네임, 수훈일 또는 공적 내용을 확인하세요.');return {unit_id:'',category:'honor',visibility:'public',title:types.find(t=>t[0]===x.medal)[1]+' · '+x.nickname,body:JSON.stringify({marker,medal:x.medal,nickname:x.nickname,date:x.date,reason:x.reason}),...(r?{id:r.id,version:r.version}:{})}}
 return {types,parse,key,legacy,merge,payload,valid};
})();
