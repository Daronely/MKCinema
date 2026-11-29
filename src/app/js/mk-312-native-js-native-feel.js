
/* 3.1.2 native feel */
(()=>{if(window.MkFeel)return;
const D=document,H=D.documentElement,TV=typeof IS_TV!=="undefined"&&IS_TV;
const NOHOVER=matchMedia("(hover:none)").matches;
const IOS=/iP(hone|ad|od)/.test(navigator.userAgent)||(navigator.platform==="MacIntel"&&navigator.maxTouchPoints>1);
const STANDALONE=navigator.standalone===true||matchMedia("(display-mode: standalone)").matches;
const DESK=!!(window.MKDesktop||(window.chrome&&window.chrome.webview)||(!IOS&&window.webkit&&window.webkit.messageHandlers));
const vis=e=>!!(e&&!e.hidden&&e.getClientRects().length&&getComputedStyle(e).visibility!=="hidden");
const MkFeel={
 /* 1. the app's own menu only: no Back / Reload / Inspect menu in the Windows and Mac apps */
 menu(){if(!DESK)return;D.addEventListener("contextmenu",e=>{if(e.defaultPrevented)return;const t=e.target;if(t&&t.closest&&t.closest("input,textarea,select,[contenteditable],pre,code"))return;const s=getSelection&&getSelection();if(s&&String(s).trim())return;e.preventDefault()})},
 /* 2. tapped cards and buttons don't stay lit up on touch screens */
 hover(){if(!NOHOVER||TV)return;const OK=/^(transform|translate|scale|rotate|box-shadow|filter|background|background-color|background-image|background-position|background-size|border|border-color|border-top-color|border-right-color|border-bottom-color|border-left-color|outline|outline-color|outline-offset|outline-width|outline-style|color|text-decoration|text-decoration-color|text-shadow|-webkit-text-fill-color|fill|stroke|transition|transition-duration|transition-delay|transition-property|transition-timing-function|cursor)$/;
  const clean=(own,list)=>{for(let i=list.length-1;i>=0;i--){const r=list[i];if(r.type!==1){if(r.cssRules){try{clean(r,r.cssRules)}catch{}}continue}if(!r.selectorText||r.selectorText.indexOf(":hover")<0)continue;let ok=true;for(let j=0;j<r.style.length;j++)if(!OK.test(r.style[j])){ok=false;break}if(!ok)continue;const keep=r.selectorText.split(/,(?![^(]*\))/).filter(x=>x.indexOf(":hover")<0);try{keep.length?r.selectorText=keep.join(","):own.deleteRule(i)}catch{}}};
  const run=()=>{for(const sh of D.styleSheets){if(sh.ownerNode&&sh.ownerNode.dataset&&sh.ownerNode.dataset.mkHv)continue;let rs;try{rs=sh.cssRules}catch{continue}clean(sh,rs);if(sh.ownerNode&&sh.ownerNode.dataset)sh.ownerNode.dataset.mkHv="1"}};
  run();setTimeout(run,4000);setTimeout(run,15000)},
 /* 3. looping shine pauses when its row is off screen (fewer layers, smoother scrolling) */
 offs(){if(TV||!("IntersectionObserver"in window))return;const seen=new WeakSet,io=new IntersectionObserver(es=>{for(const e of es)e.target.classList.toggle("mk-off",!e.isIntersecting)},{rootMargin:"80px 0px"});
  let t=0;const scan=()=>{t=0;for(const e of D.querySelectorAll(".hero,.row,.rail")){if(seen.has(e))continue;if(!e.querySelector(".cta-ring,.btn-bolt.cta,.mk-lfx-w,.t10n"))continue;seen.add(e);io.observe(e)}};
  new MutationObserver(()=>{t||(t=setTimeout(scan,700))}).observe(D.body,{childList:true,subtree:true});scan()},
 /* 4. typing on a phone: the bottom bar steps aside for the keyboard */
 kb(){if(!NOHOVER||TV)return;const txt=e=>e&&e.matches&&e.matches("input:not([type=checkbox]):not([type=radio]):not([type=range]):not([type=button]):not([type=submit]):not([type=file]),textarea,[contenteditable]");
  D.addEventListener("focusin",e=>{if(txt(e.target))H.classList.add("mk-kb")});D.addEventListener("focusout",()=>setTimeout(()=>{if(!txt(D.activeElement))H.classList.remove("mk-kb")},60))},
 /* 5. iPhone / iPad home-screen app: swipe in from the left edge to go back */
 top(){const c=[...D.querySelectorAll(".x8-layer,.layer-ov,#detail")].filter(vis);if(!c.length)return null;let best=null,z=-1e9;for(const e of c){const v=parseInt(getComputedStyle(e).zIndex)||0;if(v>=z){z=v;best=e}}return best},
 canBack(){if(vis(D.getElementById("player")))return false;return!!this.top()},
 swipe(){if(!(IOS&&STANDALONE)||TV)return;const EDGE=22;let st=null,el=null,ui=null;
  const icon=()=>{if(ui)return ui;ui=D.createElement("div");ui.id="mkSwipe";ui.setAttribute("aria-hidden","true");ui.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="m15 18-6-6 6-6"/></svg>';D.body.appendChild(ui);return ui};
  const reset=(anim)=>{if(el){el.style.transition=anim?"transform .22s cubic-bezier(.2,.8,.2,1)":"";el.style.transform="";const e=el;setTimeout(()=>{e.style.transition="";e.style.willChange=""},260)}if(ui){ui.style.transition="opacity .18s,transform .18s";ui.style.opacity="0";ui.style.setProperty("--sx","0px");ui.classList.remove("go")}el=null;st=null};
  D.addEventListener("touchstart",e=>{if(e.touches.length!==1)return;const t=e.touches[0];if(t.clientX>EDGE||!this.canBack())return;st={x:t.clientX,y:t.clientY,t:Date.now(),on:false};},{passive:true,capture:true});
  D.addEventListener("touchmove",e=>{if(!st)return;const t=e.touches[0],dx=t.clientX-st.x,dy=t.clientY-st.y;
   if(!st.on){if(Math.abs(dy)>14&&Math.abs(dy)>Math.abs(dx)){st=null;return}if(dx<10)return;st.on=true;el=this.top();if(el){el.style.transition="none";el.style.willChange="transform"}icon().style.transition="none"}
   e.cancelable&&e.preventDefault();const w=innerWidth,x=Math.max(0,dx);if(el)el.style.transform=`translateX(${x}px)`;ui.style.opacity=String(Math.min(1,x/70));ui.style.setProperty("--sx",Math.min(84,x*.55)+"px");ui.classList.toggle("go",x>w*.28)},{passive:false,capture:true});
  const end=e=>{if(!st)return;if(!st.on){st=null;return}const t=e.changedTouches&&e.changedTouches[0],dx=t?t.clientX-st.x:0,v=dx/Math.max(1,Date.now()-st.t),w=innerWidth;
   if(dx>w*.28||(v>.5&&dx>40)){const e2=el;if(e2){e2.style.transition="transform .2s cubic-bezier(.3,.7,.2,1)";e2.style.transform=`translateX(${w}px)`}
    setTimeout(()=>{try{back()}catch{}if(e2){setTimeout(()=>{e2.style.transition="";e2.style.transform="";e2.style.willChange=""},380)}if(ui){ui.style.transition="opacity .18s";ui.style.opacity="0";ui.classList.remove("go")}},e2?170:0);el=null;st=null}else reset(true)};
  D.addEventListener("touchend",end,{capture:true});D.addEventListener("touchcancel",()=>st&&reset(true),{capture:true})},
 init(){for(const k of ["menu","hover","offs","kb","swipe"]){try{this[k]()}catch(e){}}}};
window.MkFeel=MkFeel;D.readyState==="loading"?D.addEventListener("DOMContentLoaded",()=>MkFeel.init()):MkFeel.init();})();
