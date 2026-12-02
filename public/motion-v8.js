// Presentation-only helpers. No session snapshots, cached private DOM, or delayed requests.
(()=>{'use strict';
const reduce=()=>matchMedia('(prefers-reduced-motion: reduce)').matches;
function enter(el){if(!el||el.hidden||reduce())return;el.classList.remove('katc-enter');void el.offsetWidth;el.classList.add('katc-enter');}
function start(){
 const body=document.body;
 const targets=body.classList.contains('katc-internal')?['content','publicContent','message']:body.classList.contains('katc-portal')?['unitCards','unitDetail','postList','galleryList','medalList','honorList']:[];
 for(const id of targets){const el=document.getElementById(id);if(!el)continue;
   // Animate replacements only, not every incremental update; never hold old sensitive content.
   new MutationObserver(records=>{if(id==='content'&&el.querySelector(':scope > .katc-loading')){el.classList.remove('katc-enter');return;}
     if(id==='content'&&!records.some(r=>r.removedNodes.length))return;
     if(el.childNodes.length)enter(el);
   }).observe(el,{childList:true});
 }
 if(body.classList.contains('katc-internal')){
   const ws=document.getElementById('workspace'),login=document.getElementById('login');
   for(const el of [ws,login])new MutationObserver(()=>{if(!el.hidden)enter(el)}).observe(el,{attributes:true,attributeFilter:['hidden']});
   // Only animate newly populated local panels, without cloning form data.
   const detailIds=new Set(['personForm','people','ticketDetail','cardDetail','galleryRows','petitionRows','postRows','docRows']);
   new MutationObserver(records=>{for(const r of records)if(r.addedNodes.length&&r.target.nodeType===1&&detailIds.has(r.target.id))enter(r.target);}).observe(document.getElementById('content'),{subtree:true,childList:true});
   const menu=document.getElementById('menu');
   menu.addEventListener('click',e=>{const b=e.target.closest('button[data-page]');if(!b||b.hidden||!matchMedia('(max-width:760px)').matches)return;document.getElementById('content').scrollIntoView({block:'start',behavior:reduce()?'instant':'smooth'});});
 }
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start,{once:true});else start();
})();
