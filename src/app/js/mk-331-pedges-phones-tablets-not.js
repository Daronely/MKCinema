
(()=>{const sync=()=>{try{const p=document.getElementById('player');if(p)p.classList.toggle('mk-endclock',typeof PxLayout!=='undefined'&&PxLayout.endMode==='clock')}catch{}};
document.addEventListener('click',e=>{if(e.target&&e.target.closest&&e.target.closest('#pxEnd'))setTimeout(sync,0)},!0);
const go=()=>{sync();const p=document.getElementById('player');if(p)new MutationObserver(sync).observe(p,{attributes:!0,attributeFilter:['hidden']})};
document.readyState==='loading'?addEventListener('DOMContentLoaded',go):go()})();
(()=>{/* phones/tablets (not Apple): go full screen only after the black player has been drawn once, so the turn to
 sideways never shows a stale frame of the page squeezed to one side */
const u=navigator.userAgent;if(/iPhone|iPod|iPad|Macintosh/.test(u)||!matchMedia('(pointer:coarse)').matches)return;
const p=document.getElementById('player');if(!p||typeof p.requestFullscreen!=='function'||p._mkFsWait)return;p._mkFsWait=1;
const f=p.requestFullscreen;
p.requestFullscreen=function(){const me=this,a=arguments;if(document.fullscreenElement)return f.apply(me,a);
 return new Promise((y,n)=>requestAnimationFrame(()=>requestAnimationFrame(()=>{if(me.hidden)return n(new Error('closed'));
  try{const r=f.apply(me,a);r&&r.then?r.then(y,n):y()}catch(e){n(e)}})))};})();
