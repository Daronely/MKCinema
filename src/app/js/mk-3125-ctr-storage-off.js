
(function () {
  'use strict';
  var de = document.documentElement, b = document.body;
  var old = false; try { old = localStorage.getItem('mkc:ctrHasOn') === '1'; } catch (e) { /* storage off */ }
  if (old) { // rollback: the 3.10.2 rule as it was
    var st = document.createElement('style'); st.id = 'mk-3125-ctr-old';
    st.textContent = '@media (orientation:landscape) and (max-height:560px){body:not(.mk-player-on):has(> .layer-ov.center:not([hidden])) #toasts{top:calc(4px + env(safe-area-inset-top,0px))!important;bottom:auto!important;width:min(780px,calc(100% - 32px))!important}body:not(.mk-player-on):has(> .layer-ov.center:not([hidden])) #toasts>*{padding-top:5px!important;padding-bottom:5px!important;font-size:13px!important;line-height:1.25!important}}';
    document.head.appendChild(st); return;
  }
  if (!b || !window.MutationObserver) return;
  var on = null;
  function upd() {
    var v = false, k = b.children;
    for (var i = 0; i < k.length; i++) { var e = k[i]; if (!e.hidden && e.classList.contains('layer-ov') && e.classList.contains('center')) { v = true; break; } }
    if (v !== on) { on = v; if (v) de.classList.add('mk-ctr-open'); else if (de.classList.contains('mk-ctr-open')) de.classList.remove('mk-ctr-open'); }
  }
  new MutationObserver(function (ms) {
    for (var i = 0; i < ms.length; i++) { var m = ms[i]; if (m.type === 'childList' ? m.target === b : m.target.parentNode === b) { upd(); return; } }
  }).observe(b, { childList: true, subtree: true, attributes: true, attributeFilter: ['hidden', 'class'] });
  upd();
})();
