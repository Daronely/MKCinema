
(()=>{'use strict';const d=document,R=d.documentElement;
/* 3.12.4 player themes. A theme sets four parts of the player (progress line, playhead, button shape, lettering) and a
   colour; "Mix your own" changes any one part. CFG: ptTheme, ptLine, ptHead, ptShape, ptType ('' = the theme's own).
   Rollback: localStorage mkc:ptOff=1 brings back the 2.97 Colours tab and the Classic player. */
try{if(localStorage.getItem('mkc:ptOff')==='1')return}catch(e){}
/* theme names are names, like look names: never translated (translate="no") */
const TH=[['classic','Classic','smooth','dot','round','clean','champagne'],['shard','Shard','jag','shard','cut','slant','crimson'],
 ['pulse','Pulse','bars','ring','neon','glow','magenta'],['reel','Reel','film','frame','soft','serif','gold'],
 ['circuit','Circuit','steps','node','soft','mono','lime'],['monolith','Monolith','blocks','bar','block','heavy','pearl'],
 ['comet','Comet','hair','comet','round','clean','plasma'],['tide','Tide','wave','ring','round','clean','cyan']];
const PARTS={ptLine:['smooth','jag','wave','bars','film','steps','blocks','hair','beads'],ptHead:['dot','shard','ring','frame','node','bar','comet'],
 ptShape:['round','soft','cut','neon','block'],ptType:['clean','slant','glow','mono','serif','heavy']};
const ATTR={ptLine:'ptl',ptHead:'pth',ptShape:'pts',ptType:'ptt'};
const IDX={ptLine:2,ptHead:3,ptShape:4,ptType:5};
const NAMES={ptLine:{smooth:'Smooth line',jag:'Jagged line',wave:'Wave line',bars:'Bar-graph line',film:'Film strip',steps:'Stepped line',blocks:'Block line',hair:'Thin line',beads:'Beaded line'},
 ptHead:{dot:'Dot marker',shard:'Shard marker',ring:'Ring marker',frame:'Frame marker',node:'Square marker',bar:'Bar marker',comet:'Comet marker'},
 ptShape:{round:'Round buttons',soft:'Rounded square buttons',cut:'Cut-corner buttons',neon:'Neon buttons',block:'Solid square buttons'},
 ptType:{clean:'Clean text',slant:'Slanted text',glow:'Glowing text',mono:'Monospace text',serif:'Serif text',heavy:'Heavy text'}};
/* the 2.97 colours plus eight more; each has a partner colour for gradients */
const ACC=[['champagne','#d8c29a','#b0874f'],['pearl','#f2f0ea','#9fb0c4'],['ice','#8fd3ff','#7b86ff'],['rose','#ff8fb1','#c38bff'],['ember','#ff8a4c','#ff4f6d'],['jade','#5fe0a8','#2fbfd8'],['violet','#b69cff','#6f9bff'],['gold','#ffd24a','#ff9533'],
 ['crimson','#ff4d5e','#b3125f'],['coral','#ff7a6b','#ffb36b'],['lime','#c6ff4a','#3fd18a'],['mint','#9ff5d0','#5ec8ff'],['cyan','#3ff0ff','#3a8bff'],['plasma','#9d7bff','#ff5ec4'],['magenta','#ff4fd8','#7a5cff'],['silver','#c9d1d9','#7d8a99']];
const BASE8=8;
const cfg=(k,v)=>{try{return (typeof CFG!=='undefined'&&CFG[k])||v}catch(e){return v}};
const save=(k,v)=>{try{if(typeof setCfg==='function')setCfg(k,v);else CFG[k]=v}catch(e){}};
const theme=()=>TH.find(t=>t[0]===cfg('ptTheme','classic'))||TH[0];
const part=k=>{const v=cfg(k,'');return PARTS[k].indexOf(v)>=0?v:theme()[IDX[k]]};
const isTV=()=>{try{return (typeof IS_TV!=='undefined'&&IS_TV)||R.classList.contains('tv')}catch(e){return false}};
const low=()=>{try{return R.classList.contains('lite')||(typeof CFG!=='undefined'&&CFG.quality==='low')}catch(e){return false}};
const hex=h=>/^#[0-9a-f]{6}$/i.test(h||'');
const rgb=h=>{const n=parseInt(h.slice(1),16);return `${n>>16&255},${n>>8&255},${n&255}`};
/* partner colour for your own colour: the same colour turned 40 degrees round the wheel */
function partner(h){const n=parseInt(h.slice(1),16);let r=(n>>16&255)/255,g=(n>>8&255)/255,b=(n&255)/255;const mx=Math.max(r,g,b),mn=Math.min(r,g,b),l=(mx+mn)/2;let H=0,S=0;
 if(mx!==mn){const dd=mx-mn;S=l>.5?dd/(2-mx-mn):dd/(mx+mn);H=mx===r?(g-b)/dd+(g<b?6:0):mx===g?(b-r)/dd+2:(r-g)/dd+4;H/=6}
 H=(H+40/360)%1;const q=l<.5?l*(1+S):l+S-l*S,p=2*l-q;const f=t=>{t=(t+1)%1;return t<1/6?p+(q-p)*6*t:t<1/2?q:t<2/3?p+(q-p)*(2/3-t)*6:p};
 return '#'+[f(H+1/3),f(H),f(H-1/3)].map(x=>('0'+Math.round(x*255).toString(16)).slice(-2)).join('')}
function colour(){const k=cfg('pxAccent','champagne');if(hex(k))return [k,k,partner(k)];return ACC.find(a=>a[0]===k)}
let busy=false;
function apply(){if(busy)return;busy=true;try{
 Object.keys(ATTR).forEach(k=>{const v=part(k),def=TH[0][IDX[k]];if(v===def)delete R.dataset[ATTR[k]];else R.dataset[ATTR[k]]=v});
 R.classList.toggle('pt-low',low()||isTV());
 /* the 2.97 script knows only its 8 colours; the others (and your own) are set here, after it */
 const c=colour();if(c&&(hex(c[0])||ACC.indexOf(c)>=BASE8)){R.style.setProperty('--pc-acc',c[1]);R.style.setProperty('--pc-acc-rgb',rgb(c[1]));R.style.setProperty('--pc-acc-2',c[2]);R.style.setProperty('--pc-acc2-rgb',rgb(c[2]))}
 const ld=d.getElementById('pLoad');if(ld&&!ld.querySelector('.pt-ld'))ld.insertAdjacentHTML('beforeend','<div class="pt-ld" aria-hidden="true"><b></b><i></i></div>');
}finally{busy=false}}
const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const L=s=>{try{return (typeof I18N==='object'&&I18N.t)?I18N.t(s):s}catch(e){return s}};
const sw=(l,h,c)=>`<span class="pt-sw" data-l="${l}" data-h="${h}" style="--c:${c}"><b></b><i></i></span>`;
function html(){const t=theme(),c=colour()||ACC[0],tv=isTV(),forcedGlass=tv||low();
 const ttl=(typeof P!=='undefined'&&P.ctx&&P.ctx.meta&&P.ctx.meta.name)||'MKCinema';
 let h=`<div class="pt-prev" aria-hidden="true"><span class="pt-pv-ttl" id="ptPvTtl" translate="no">${esc(ttl)}</span><div class="pt-pv-row"><span class="rx-cap"><span class="ibtn"><i data-lucide="captions"></i></span><span class="ibtn"><i data-lucide="layers"></i></span><span class="ibtn"><i data-lucide="sliders-horizontal"></i></span></span><span class="rx-cap rx-time" translate="no"><span class="px-t">1:36:12</span><span class="rx-sl">/</span><span class="px-t">2:22:01</span></span></div><div class="pt-seek"><div class="trk"><div class="buf"></div><div class="cur"></div></div><div class="knob"></div></div></div>`;
 h+=`<div class="pl-sec pt-sec"><div class="pl-h"><span>Theme</span></div><div class="pt-grid" role="radiogroup">`+TH.map(x=>{const a=ACC.find(y=>y[0]===x[6])||ACC[0];return `<button type="button" role="radio" data-ptheme="${x[0]}" aria-checked="${x===t}" class="${x===t?'on':''}">${sw(x[2],x[3],a[1])}<span class="pt-nm" translate="no">${x[1]}</span></button>`}).join('')+`</div></div>`;
 const row=(k,label,inner)=>`<div class="pl-sec pt-sec"><div class="pl-h"><span>${label}</span></div><div class="pt-chips" role="radiogroup">`+PARTS[k].map(v=>`<button type="button" role="radio" data-ptpart="${k}" data-v="${v}" aria-label="${esc(L(NAMES[k][v]))}" title="${esc(L(NAMES[k][v]))}" aria-checked="${v===part(k)}" class="${v===part(k)?'on':''}">${inner(v)}</button>`).join('')+`</div></div>`;
 h+=row('ptLine','Progress line',v=>sw(v,'none',c[1]));
 h+=row('ptHead','Position marker',v=>sw('none',v,c[1]));
 h+=row('ptShape','Button shape',v=>`<span class="pt-shp" data-s="${v}"></span>`);
 h+=row('ptType','Text style',v=>`<span class="pt-typ" data-t="${v}" translate="no">1:36</span>`);
 const k=cfg('pxAccent','champagne');
 h+=`<div class="pl-sec pt-sec"><div class="pl-h"><span>Highlight colour</span></div><div class="pl-sw pt-more" role="radiogroup">`+ACC.map(([key,hx])=>`<button type="button" role="radio" data-pcacc="${key}" aria-label="${key}" title="${key}" aria-checked="${key===k}" class="${key===k?'on':''}" style="--c:${hx}"></button>`).join('')+
  (tv?'':`<button type="button" class="pt-own${hex(k)?' on':''}" aria-label="${esc(L('Your own colour'))}" title="${esc(L('Your own colour'))}" style="--c:${hex(k)?k:'#888'}"><input type="color" value="${hex(k)?k:c[1]}" tabindex="-1" aria-hidden="true"></button>`)+`</div></div>`;
 if(!forcedGlass){const g=cfg('pxGlass','frosted');h+=`<div class="pl-sec pt-sec"><div class="pl-h"><span>Panel look</span></div><div class="rs-chips">`+[['clear','See-through'],['frosted','Frosted glass'],['solid','Solid']].map(([x,l])=>`<button type="button" data-pcglass="${x}" class="${x===g?'on':''}">${l}</button>`).join('')+`</div></div>`}
 h+=`<button type="button" class="pt-reset" data-ptreset>Reset</button>`;
 return h}
function mark(p){
 p.querySelectorAll('[data-ptheme]').forEach(x=>{const on=x.dataset.ptheme===theme()[0];x.classList.toggle('on',on);x.setAttribute('aria-checked',String(on))});
 p.querySelectorAll('[data-ptpart]').forEach(x=>{const on=x.dataset.v===part(x.dataset.ptpart);x.classList.toggle('on',on);x.setAttribute('aria-checked',String(on))});
 const k=cfg('pxAccent','champagne'),c=colour()||ACC[0];
 p.querySelectorAll('[data-pcacc]').forEach(x=>{const on=x.dataset.pcacc===k;x.classList.toggle('on',on);x.setAttribute('aria-checked',String(on))});
 const own=p.querySelector('.pt-own');if(own){own.classList.toggle('on',hex(k));if(hex(k))own.style.setProperty('--c',k)}
 p.querySelectorAll('.pt-chips .pt-sw').forEach(x=>x.style.setProperty('--c',c[1]));
 p.querySelectorAll('[data-pcglass]').forEach(x=>x.classList.toggle('on',x.dataset.pcglass===cfg('pxGlass','frosted')))}
function fill(p){if(!p)return;p.innerHTML=html();keys();
 p.onclick=e=>{const b=e.target.closest('button');if(!b||!p.contains(b))return;
  if(b.dataset.ptheme){const t=TH.find(x=>x[0]===b.dataset.ptheme);Object.keys(ATTR).forEach(k=>{if(cfg(k,''))save(k,'')});save('pxAccent',t[6]);save('ptTheme',t[0])}
  else if(b.dataset.ptpart)save(b.dataset.ptpart,b.dataset.v);
  else if(b.dataset.pcacc)save('pxAccent',b.dataset.pcacc);
  else if(b.dataset.pcglass)save('pxGlass',b.dataset.pcglass);
  else if(b.hasAttribute('data-ptreset')){Object.keys(ATTR).forEach(k=>{if(cfg(k,''))save(k,'')});save('pxAccent','champagne');save('ptTheme','classic')}
  else if(b.classList.contains('pt-own')){const i=b.querySelector('input');if(i&&e.target!==i)i.click();return}
  else return;
  e.stopPropagation();apply();mark(p)};
 const i=p.querySelector('.pt-own input');if(i){i.addEventListener('input',()=>{if(hex(i.value)){save('pxAccent',i.value.toLowerCase());apply();mark(p)}});i.addEventListener('click',e=>e.stopPropagation())}}
/* TV remote / arrow keys: Left and Right walk one choice at a time inside a row of choices and stop at its ends, so the
   highlight never jumps to a far corner of the panel (Up and Down are left to the usual remote moves) */
function keys(){const m=d.getElementById('optMenu');if(!m||m._ptKeys)return;m._ptKeys=1;
 m.addEventListener('keydown',e=>{if(e.key!=='ArrowLeft'&&e.key!=='ArrowRight')return;const a=d.activeElement;if(!a||!m.contains(a))return;
  const g=a.closest('.pt-grid,.pt-chips,.pt-more');if(!g)return;let tv=false;try{tv=(typeof IS_TV!=='undefined'&&IS_TV)||(typeof Nav!=='undefined'&&Nav.kb)}catch(x){}if(!tv)return;
  const l=[...g.querySelectorAll(':scope>button')].filter(b=>b.getClientRects().length),i=l.indexOf(a),n=l[i+(e.key==='ArrowRight'?1:-1)];
  e.preventDefault();e.stopPropagation();if(n){try{Nav.focus(n,true)}catch(x){n.focus()}}try{wakeHud(true)}catch(x){}})}
/* the Colours tab becomes Themes */
try{if(typeof PxMenu==='object'){const t=PxMenu.TABS.find(x=>x[0]==='colours');if(t)t[1]='Themes'}}catch(e){}
const old=window.PlayerLook||{};
window.PlayerLook={apply(){try{old.apply&&old.apply()}catch(e){}apply()},fill};
window.PlayerThemes={apply,themes:TH.map(x=>x[0])};
apply();
d.readyState==='loading'&&d.addEventListener('DOMContentLoaded',apply);
try{CFG_HOOKS.push(k=>{if(k==='pxAccent'||k==='pxGlass'||k==='quality'||k==='ptTheme'||k in ATTR)apply()})}catch(e){}
})();

