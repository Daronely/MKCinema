
/* 3.10.2 #1: live channels show LIVE, not a short ticking timeline */
(() => {
  const d = document;
  const fix = () => { const t = d.getElementById('rxTime'), b = d.getElementById('pLive'); if (t && b && b.parentNode !== t) t.prepend(b); };
  const pl = d.getElementById('player');
  if (pl) { new MutationObserver(() => { if (!pl.hidden) setTimeout(fix, 0); else d.documentElement.classList.remove('mk-live-flat'); }).observe(pl, { attributes: true, attributeFilter: ['hidden'] }); if (!pl.hidden) setTimeout(fix, 0); }
  try {
    if (typeof PxLayout !== 'undefined' && PxLayout.paint && typeof LiveDvr !== 'undefined') {
      const o = PxLayout.paint;
      PxLayout.paint = function () { const r = o.apply(this, arguments); try { const lv = LiveDvr.live(); d.documentElement.classList.toggle('mk-live-flat', lv && !LiveDvr.win()); if (lv) { fix(); const e = d.getElementById('pxEnd'); if (e && e.textContent !== 'LIVE') e.textContent = 'LIVE'; } } catch (e) { /* keep */ } return r; };
    }
  } catch (e) { /* older build */ }
})();
