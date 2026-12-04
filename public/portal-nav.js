(()=>{'use strict';
const h=document.querySelector('#k9-header');if(!h)return;
const nav=h.querySelector('#k9-nav'),toggle=h.querySelector('#k9-toggle'),tabs=[...h.querySelectorAll('.k9-tab')];
const menus=tabs.map(t=>document.getElementById(t.getAttribute('aria-controls')));if(!nav||!toggle||menus.some(m=>!m))return;
const desktop=matchMedia('(min-width:901px)'),reduce=matchMedia('(prefers-reduced-motion: reduce)');
let selected=-1,mobileOpen=false,timer=0,mobileTimer=0;
const transition=()=>reduce.matches?0:280;
function size(){if(!desktop.matches||selected<0)return;const top=nav.getBoundingClientRect().bottom;const max=Math.max(120,window.innerHeight-top-12);nav.style.setProperty('--k115-max',max+'px');const natural=Math.max(...menus.map(m=>{const old=m.style.height;m.style.height='auto';const v=m.scrollHeight;m.style.height=old;return v}));nav.style.setProperty('--k115-height',Math.min(max,Math.max(70,natural+2))+'px');}
function apply(immediate=false){clearTimeout(timer);const open=selected>=0;nav.classList.toggle('k33-expanded',open&&desktop.matches);nav.classList.remove('k115-closing');
 if(desktop.matches){
  if(open){menus.forEach(m=>{m.hidden=false;m.inert=false});size();nav.classList.add('k115-expanded');}
  else if(nav.classList.contains('k115-expanded')){menus.forEach(m=>m.inert=true);nav.classList.remove('k115-expanded');nav.classList.add('k115-closing');const hide=()=>{nav.classList.remove('k115-closing');menus.forEach(m=>m.hidden=true)};if(immediate||reduce.matches)hide();else timer=setTimeout(hide,transition());}
  else {menus.forEach(m=>{m.hidden=true;m.inert=true})}
 } else {nav.classList.remove('k115-expanded');menus.forEach((m,i)=>{const show=open&&i===selected&&mobileOpen;m.hidden=!show;m.inert=!show});}
 tabs.forEach((t,i)=>{const shown=open&&(desktop.matches||i===selected&&mobileOpen);t.setAttribute('aria-expanded',String(shown));t.classList.toggle('k33-selected',i===selected)});
}
function close(immediate=false){selected=-1;apply(immediate)}
function setMobile(on,immediate=false){clearTimeout(mobileTimer);mobileOpen=on;toggle.setAttribute('aria-expanded',String(on));if(on){nav.classList.add('k9-open');requestAnimationFrame(()=>{if(mobileOpen)nav.classList.add('k115-mobile-visible')});}else{nav.classList.remove('k115-mobile-visible');close(immediate);const hide=()=>nav.classList.remove('k9-open');if(immediate||reduce.matches)hide();else mobileTimer=setTimeout(hide,transition());}}
tabs.forEach((t,i)=>t.addEventListener('click',()=>{selected=selected===i?-1:i;apply()}));
toggle.addEventListener('click',()=>setMobile(!mobileOpen));
h.addEventListener('click',e=>{if(e.target.closest('a')){close();setMobile(false)}});
document.addEventListener('pointerdown',e=>{if(!h.contains(e.target)){close();if(mobileOpen)setMobile(false)}});
document.addEventListener('keydown',e=>{if(e.key==='Escape'){const i=selected;if(mobileOpen){setMobile(false);toggle.focus()}else{close();if(i>=0)tabs[i].focus()}}});
desktop.addEventListener('change',()=>{setMobile(false,true);close(true)});window.addEventListener('resize',size);window.addEventListener('scroll',size,{passive:true});document.addEventListener('katc:languagechange',()=>requestAnimationFrame(size));
function active(){const current=location.pathname+location.hash;document.querySelectorAll('.k9-fad-tabs a').forEach(a=>a.classList.toggle('k9-active',a.hash===(location.hash||'#about')));tabs.forEach((t,i)=>t.classList.toggle('k9-active',[...menus[i].querySelectorAll('a')].some(a=>a.pathname+a.hash===current)||(location.pathname==='/fad.html'&&menus[i].querySelector('a[href*="fad.html"]'))))}
window.addEventListener('hashchange',()=>{active();close();if(mobileOpen)setMobile(false)});active();apply(true);
})();
