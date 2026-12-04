
/* 3.3.2: Play on a title with nothing to play opens a clear panel (why, and Add streams) instead of a 4-second toast
   about handing off to an outside player. */
(()=>{const MSG='No browser-playable stream yet. Pick a source to hand off to an external player.';
if(typeof toast!=='function'||typeof smartPlayDetail!=='function'||document.getElementById('noSrc'))return;
document.body.insertAdjacentHTML('beforeend','<div id="noSrc" class="layer-ov" hidden><div class="modal glass-solid ns-modal" role="dialog" aria-labelledby="nsTitle"><button class="ibtn panel-close" data-nsx type="button" aria-label="Close" data-nav><i data-lucide="x"></i></button><span class="eyebrow"><i data-lucide="puzzle"></i><span id="nsEye"></span></span><h2 id="nsTitle"></h2><p class="sub" id="nsSub"></p><div class="ns-act" id="nsAct"></div></div></div>');
const L=document.getElementById('noSrc');
const own=()=>{try{return typeof StreamsNudge!=='undefined'?StreamsNudge.own():engine.addons.some(a=>!a.error&&(a.manifest.resources||[]).some(r=>(r.name||r)==='stream'))}catch(e){return true}};
const B=(id,ic,t,prime)=>`<button class="btn ${prime?'btn-prime':'btn-ghost'}" type="button" data-nav data-ns="${id}"><i data-lucide="${ic}"></i>${t}</button>`;
const close=()=>{if(!L.hidden)closeLayer('noSrc')};
function show(){const n=(typeof D!=='undefined'&&D.streams||[]).filter(x=>!(x&&(x.ytId||x._tel&&x._tel.isTrailer))).length,o=own();
 document.getElementById('nsEye').textContent=(typeof D!=='undefined'&&D.meta&&D.meta.name)||'';
 let t,s,a;
 if(!o&&typeof Vault!=='undefined'&&Vault.service()){/* 3.12 cloud */t='Not in your cloud';s='This title is not in your debrid account. What is in it plays from its title page. To play any title, add a stream addon.';a=B('cloud','cloud','Open your cloud',1)+B('add','plus','Add streams')+B('x','','Not now')}
 else if(!o){t='Add your streams';s='MKCinema has no films of its own. Add a stream addon and every title can play. It takes about a minute.';a=B('add','plus','Add streams',1)+B('guide','compass','Get started guide')+B('x','','Not now')}
 else if(!n){t='Nothing to watch yet';s='Your stream addons found no sources for this title. Try again in a moment, or add another stream addon.';a=B('again','rotate-cw','Try again',1)+B('add','plus','Add streams')+B('x','','Not now')}
 else{t='Nothing to watch yet';s='Sources were found, but none of them works here. Add another stream addon, or connect a debrid service in Settings.';/* 3.6.0 dkphone */const dv=typeof Vault!=='undefined'&&!Vault.service(),tor=dv&&(D.streams||[]).some(x=>x&&x.infoHash);a=(tor?B('debrid','zap','Connect debrid',1)+B('add','plus','Add streams'):B('add','plus','Add streams',1)+(dv?B('debrid','zap','Connect debrid'):''))+B('x','','Not now')}
 document.getElementById('nsTitle').textContent=t;document.getElementById('nsSub').textContent=s;document.getElementById('nsAct').innerHTML=a.replace(/<i data-lucide=""><\/i>/g,'');
 openLayer('noSrc');if(typeof icons==='function')icons();
 const f=L.querySelector('.btn-prime');setTimeout(()=>{try{if(typeof IS_TV!=='undefined'&&IS_TV&&typeof Nav!=='undefined'&&Nav.focus)Nav.focus(f,true);else if(!(typeof TOUCH_UI!=='undefined'&&TOUCH_UI))f.focus({preventScroll:true})}catch(e){}},60);
 try{Usage.feat&&Usage.feat('nosrc:'+(!o?'noaddon':!n?'none':'unplayable'))}catch(e){}}
L.addEventListener('click',e=>{const b=e.target.closest('[data-ns],[data-nsx]');if(!b){if(e.target===L)close();return}const k=b.dataset.ns||'x';close();
 if(k==='add')setTimeout(()=>document.getElementById('openAddons').click(),60);
 else if(k==='guide')setTimeout(()=>openSettings('start'),60);
 else if(k==='cloud')setTimeout(()=>MyCloud.open(),60); /* 3.12 cloud */
 else if(k==='debrid')setTimeout(()=>{if(typeof DebridPhone!=='undefined'&&IS_TV)DebridPhone.open();else openSettings('debrid')},60);
 else if(k==='again'){D.streams=[];D.status=null;smartPlayDetail()}});
const t0=toast;toast=function(m){if(m===MSG&&typeof D!=='undefined'&&!document.getElementById('detail').hidden){show();return}return t0.apply(this,arguments)};
const b0=back;back=function(){if(!L.hidden){close();try{const p=document.getElementById('dSmart');if(p&&typeof IS_TV!=='undefined'&&IS_TV&&Nav.focus)Nav.focus(p,true)}catch(e){}return}return b0.apply(this,arguments)};
})();
