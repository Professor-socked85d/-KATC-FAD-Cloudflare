(()=>{'use strict';
const shapes={
'‹':'<path d="m15 6-6 6 6 6"/>','›':'<path d="m9 6 6 6-6 6"/>','⌄':'<path d="m6 9 6 6 6-6"/>','⌕':'<circle cx="10.8" cy="10.8" r="6.2"/><path d="m15.4 15.4 4.3 4.3"/>','☰':'<path d="M4 6h16M4 12h16M4 18h16"/>','×':'<path d="m6 6 12 12M18 6 6 18"/>','+':'<path d="M12 5v14M5 12h14"/>','＋':'<path d="M12 5v14M5 12h14"/>','→':'<path d="M4 12h15m-6-6 6 6-6 6"/>','↗':'<path d="M7 17 17 7M7 7h10v10"/>','↑':'<path d="M12 20V4m-6 6 6-6 6 6"/>','◈':'<path d="m12 3 9 9-9 9-9-9Z"/><circle cx="12" cy="12" r="3"/>','▤':'<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M8 8h8M8 12h8M8 16h5"/>','▧':'<rect x="4" y="4" width="16" height="16" rx="2"/><path d="m4 15 5-5 6 6 5-5"/>','✦':'<path d="m12 2 2.8 7.2L22 12l-7.2 2.8L12 22l-2.8-7.2L2 12l7.2-2.8Z"/>'};
const photoCache=new Map();
function loadPhoto(img){if(img.dataset.photoReady)return;img.dataset.photoReady='1';const url=img.dataset.photo;if(!url)return;
 if(!photoCache.has(url)){photoCache.set(url,new Promise(resolve=>{const p=new Image();p.referrerPolicy='no-referrer';p.onload=()=>resolve(true);p.onerror=()=>resolve(false);p.src=url;}));}
 photoCache.get(url).then(ok=>{if(ok&&img.isConnected){img.referrerPolicy='no-referrer';img.src=url;}});}
function decorate(root){if(!root||root.nodeType!==1)return;const sel='button,span[aria-hidden="true"],span.nav-chevron,.entry small,.more,.symbol,.qicon,.feature-arrow,.side a span';
 const items=[...(root.matches(sel)?[root]:[]),...root.querySelectorAll(sel)];for(const el of items){if(el.hasAttribute('data-i18n')||el.children.length)continue;const key=el.textContent.trim();if(!shapes[key])continue;el.innerHTML='<svg class="ui-icon" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">'+shapes[key]+'</svg>';}
 const imgs=[...(root.matches('img[data-photo]')?[root]:[]),...root.querySelectorAll('img[data-photo]')];imgs.forEach(loadPhoto);
}
const start=()=>{decorate(document.body);new MutationObserver(records=>{for(const r of records)for(const n of r.addedNodes)if(n.nodeType===1)decorate(n);}).observe(document.body,{childList:true,subtree:true});};if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start,{once:true});else start();
})();