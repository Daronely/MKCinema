
(()=>{'use strict';const d=document,R=d.documentElement;
/* Rollback: localStorage mkc:runOff=1. CFG mkRun = '' (off, default) or a character name. Only transform animates
   (a steps() sprite strip, on the compositor); it runs only while the film plays AND the controls are showing. */
try{if(localStorage.getItem('mkc:runOff')==='1')return}catch(e){}
/* name: [frames, frame width, frame height, cycle ms] of rn/<name>-run.webp */
const RUN={"fox":[19,176,112,792]};
const names=Object.keys(RUN);
const cfg=()=>{try{const v=(typeof CFG!=='undefined'&&CFG.mkRun)||'';return RUN[v]?v:''}catch(e){return ''}};
const save=v=>{try{if(typeof setCfg==='function')setCfg('mkRun',v);else CFG.mkRun=v}catch(e){}};
const L=s=>{try{return (typeof I18N==='object'&&I18N.t)?I18N.t(s):s}catch(e){return s}};
function el(n){const r=RUN[n];const s=d.createElement('span');s.className='mk-run';s.setAttribute('aria-hidden','true');s.dataset.n=n;
 s.style.cssText=`--rn:${r[0]};--rms:${r[3]}ms;--rw:calc(var(--rh) * ${(r[1]/r[2]).toFixed(4)})`;
 const i=new Image();i.decoding='async';i.alt='';i.draggable=false;i.src=`rn/${n}-run.webp`;i.onerror=()=>{s.remove()};s.appendChild(i);return s}
function put(k,n){if(!k)return;const o=k.querySelector(':scope>.mk-run');if(o&&o.dataset.n===n)return;if(o)o.remove();if(n)k.appendChild(el(n))}
function apply(){const n=cfg();if(n){R.dataset.mkrun=n;hook()}else if('mkrun' in R.dataset)delete R.dataset.mkrun;/*h321:runApply*/put(d.getElementById('sKnob'),n);last=-1;try{edge()}catch(e){}d.querySelectorAll('#optMenu .pt-seek .knob').forEach(k=>put(k,n))}
/* running only while the film really plays */
const v=d.getElementById('video'),pl=d.getElementById('player');
function go(){if(!pl)return;const on=!!(R.dataset.mkrun&&v&&!v.paused&&!v.ended&&v.readyState>=3);if(pl.classList.contains('mk-run-go')!==on)pl.classList.toggle('mk-run-go',on)/*h321:runGo*/}
var hooked=false;/*h321:runHook the film's events and the bar's size are watched only once a runner is picked*/
/* at the very start of a film the runner would hang off the left end of the bar (over the title badges): it slides
   onto the bar instead. Only writes while the playhead is within one runner length of the start. */
let W=0,last=-1;const sk=d.getElementById('seek');
function hook(){if(hooked)return;hooked=true;if(v)['play','playing','pause','waiting','ended','emptied','seeking','seeked','canplay'].forEach(e=>v.addEventListener(e,go));try{if(sk&&window.ResizeObserver)new ResizeObserver(()=>{W=sk.clientWidth;last=-1;edge()}).observe(sk)}catch(e){}}
if((function(){try{return typeof MkHz==='undefined'||MkHz.off('featIdle')}catch(e){return true}})())hook();/*h321:runHook2*/
function edge(){const r=d.querySelector('#sKnob>.mk-run');if(!r||!W)return;const p=(window.MkSeekPaint&&MkSeekPaint.c>0)?MkSeekPaint.c:0;
 const x=Math.max(0,Math.round(r.offsetWidth*.72-p*W));if(x===last)return;last=x;r.style.transform=x?`translateX(${x}px)`:''}
try{const M=window.MkSeekPaint;if(M&&M.cur){const c=M.cur;M.cur=function(){const r=c.apply(this,arguments);if(hooked&&(last!==0||this.c*W<200))edge();return r}/*h321:runPaint*/}}catch(e){}
/* the Runner row in Player Settings > Themes, right after Position marker */
function mark(){d.querySelectorAll('.mkr-sec [data-mkrun]').forEach(x=>{const on=x.dataset.mkrun===cfg();x.classList.toggle('on',on);x.setAttribute('aria-checked',String(on))})}
function row(p){if(!p||p.querySelector('.mkr-sec'))return;const secs=p.querySelectorAll('.pt-sec');if(secs.length<3)return;
 const n=cfg();
 const b=(val,inner,label)=>`<button type="button" role="radio" data-mkrun="${val}" aria-label="${label}" title="${label}" aria-checked="${val===n}" class="${val===n?'on':''}">${inner}</button>`;
 const h=`<div class="pl-sec pt-sec mkr-sec"><div class="pl-h"><span>${L('Runner on the progress bar')}</span></div><div class="pt-chips mkr-chips" role="radiogroup">`+
  b('',`<span class="mkr-off"></span>`,L('Off'))+names.map(x=>b(x,`<span class="mkr-av" style="background-image:url(av/${x}-128.webp)"></span>`,L(x[0].toUpperCase()+x.slice(1)))).join('')+`</div></div>`;
 secs[2].insertAdjacentHTML('afterend',h);
 p.querySelector('.mkr-sec').addEventListener('click',e=>{const t=e.target.closest('[data-mkrun]');if(!t)return;e.stopPropagation();save(t.dataset.mkrun);apply();mark()});
 apply()}
const PLk=window.PlayerLook;
if(PLk&&PLk.fill){const f=PLk.fill;PLk.fill=function(p){const r=f.apply(this,arguments);try{row(p)}catch(e){}try{apply()}catch(e){}return r}}
/* a theme Reset also takes the runner off */
d.addEventListener('click',e=>{const t=e.target&&e.target.closest&&e.target.closest('[data-ptreset]');if(t&&cfg()){save('');apply();mark()}},true);
apply();go();
try{CFG_HOOKS.push(k=>{if(k==='mkRun')apply()})}catch(e){}
window.BarRunner={apply,names};
})();
