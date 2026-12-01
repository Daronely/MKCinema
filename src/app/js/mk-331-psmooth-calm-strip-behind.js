(()=>{
const tv=()=>document.documentElement.classList.contains('tv');
/* the calm strip behind the status bar shows once a full-screen page is scrolled */
const sb=(box,on)=>{if(box&&box.classList.contains('mk-sb')!==on)box.classList.toggle('mk-sb',on);};
document.addEventListener('scroll',(e)=>{const t=e.target;if(!t||t.nodeType!==1||tv())return;
  if(t.id==='detail')sb(t,t.scrollTop>24);
  else if(t.id==='setNav'||t.id==='setBody')sb(t.closest('.modal'),t.scrollTop>8);},{capture:true,passive:true});
/* Settings close button: on phones it lines up with the heading ("Settings", or the back button on a section page) */
const place=()=>{const m=document.querySelector('#settings .modal'),x=m&&m.querySelector('.panel-close');if(!x||tv()||document.getElementById('settings').hidden)return;
  if(innerWidth>760){x.style.top='';return;}
  const sec=m.classList.contains('m-sec'),a=sec?document.getElementById('setBack'):document.getElementById('setTitle');if(!a)return;
  const sc=sec?document.getElementById('setBody'):document.getElementById('setNav'),mr=m.getBoundingClientRect(),ar=a.getBoundingClientRect();if(!ar.height)return;
  let stk=false;for(let e=a;e&&e!==sc;e=e.parentElement)if(getComputedStyle(e).position==='sticky'){stk=true;break;}/* 3.5.4 sticky bar: no scroll offset */const top=Math.round(ar.top-mr.top+(sc&&!stk?sc.scrollTop:0)+(ar.height-x.offsetHeight)/2);if(top>0)x.style.top=top+'px';};
let pT=0;const later=()=>{cancelAnimationFrame(pT);pT=requestAnimationFrame(place);};
const st=document.getElementById('settings');
if(st){new MutationObserver(later).observe(st,{attributes:true,attributeFilter:['hidden','class'],subtree:true,childList:true});addEventListener('resize',later,{passive:true});
  const m=st.querySelector('.modal');if(m)new MutationObserver(later).observe(m,{attributes:true,attributeFilter:['class']});}
/* closing Settings on a phone: give the slide down its full time */
if(typeof closeLayer==='function'){const cl=closeLayer;closeLayer=function(id){const r=cl.apply(this,arguments);try{if(id==='settings'&&!tv()&&innerWidth<=760){const t=document.getElementById('settings');if(t&&t.classList.contains('leaving')){clearTimeout(t._leaveT);t._leaveT=setTimeout(()=>t.classList.remove('leaving'),360);}}}catch(e){}return r;};}
/* Home banner (not TVs): the score and stream lines are added in the same step the banner is drawn, not a moment later */
const hero=document.getElementById('hero');
if(hero&&typeof Premiere==='object'){let busy=false;new MutationObserver(()=>{if(busy||tv())return;try{if(!Premiere.on()||!document.getElementById('heroMeta')||document.getElementById('pvHeroRates'))return;busy=true;const meta=document.getElementById('heroMeta');if(S.hero&&S.hero[S.heroIdx])Premiere.heroExtras();if(!document.getElementById('pvHeroRates')){meta.insertAdjacentHTML('afterend','<div class="pv-rates" id="pvHeroRates"></div><div class="pv-tech" id="pvHeroTech"></div>');const slot=hero.querySelector('.hero-desc-slot')||document.getElementById('heroDesc');if(slot&&!document.getElementById('pvHeroCast'))slot.insertAdjacentHTML('afterend','<div class="pv-cast" id="pvHeroCast"></div>');}}catch(e){}finally{busy=false;}}).observe(hero,{childList:true,subtree:true});}
/* long-press menus: grow out of the finger, dim the page behind */
let fx=0,fy=0,down=false,armed=true;document.addEventListener('pointerdown',(e)=>{fx=e.clientX;fy=e.clientY;down=true;armed=true;},{capture:true,passive:true});
['pointerup','pointercancel'].forEach((t)=>document.addEventListener(t,()=>{down=false;},{capture:true,passive:true}));
/* lifting the finger that opened the menu must not choose the item that landed under it (it started "Open in…" by itself) */
document.addEventListener('click',(e)=>{if(!armed&&e.target&&e.target.closest&&e.target.closest('.lp-menu,.cw-menu')){e.preventDefault();e.stopImmediatePropagation();armed=true;}},true);
const safeTop=()=>{const d=document.createElement('div');d.style.cssText='position:fixed;top:0;visibility:hidden;padding-top:env(safe-area-inset-top,0px)';document.body.appendChild(d);const v=parseFloat(getComputedStyle(d).paddingTop)||0;d.remove();return v;};
let shade=null,watched=null;const shadeOn=(on)=>{if(on&&!shade){shade=document.createElement('div');shade.id='mkLpShade';document.body.appendChild(shade);requestAnimationFrame(()=>shade&&shade.classList.add('on'));}
  else if(!on&&shade){const s=shade;shade=null;s.classList.remove('on');setTimeout(()=>s.remove(),240);}};
const mo=new MutationObserver(()=>{if(watched&&!watched.classList.contains('on'))shadeOn(false);});
new MutationObserver(()=>{const menu=document.querySelector('body > .lp-menu.on, body > .lp-menu:not(.on):last-of-type, body > .cw-menu');
  if(!menu||!menu.isConnected){shadeOn(false);watched=null;mo.disconnect();return;}
  if(menu!==watched&&!tv()){watched=menu;mo.disconnect();mo.observe(menu,{attributes:true,attributeFilter:['class']});
    if(down)armed=false;
    /* keep it clear of the finger and of the clock and battery */
    const R=()=>({top:menu.offsetTop,left:menu.offsetLeft,width:menu.offsetWidth,height:menu.offsetHeight,bottom:menu.offsetTop+menu.offsetHeight});let r=R();const st=safeTop()+8;if(down&&r.bottom>fy-28&&r.top<fy){const up=Math.max(st,fy-28-r.height);if(up+r.height<=fy-16||up===st){menu.style.top=up+'px';}}if(r.top<st){menu.style.top=st+'px';}r=R();const ox=Math.max(0,Math.min(r.width,(fx||r.left+r.width/2)-r.left)),oy=Math.max(0,Math.min(r.height,(fy||r.top)-r.top));menu.style.transformOrigin=ox+'px '+oy+'px';shadeOn(true);}
}).observe(document.body,{childList:true});
})();