
/* 3.20.2 TV boxes: the "Layout saved · Undo · Keep" bar after Layout Studio › Save sits outside the page, so on a TV
   Home took the highlight back 0.3 s later and the remote could never reach Undo or Keep (Reddit 12-05).
   On TVs the bar now holds the remote until it is answered: Left/Right walk Undo/Keep, OK answers, Back = Keep.
   Rollback: localStorage mkc:tvBoxOff=1. */
(() => {
  'use strict';
  if (window.MkTvBox || typeof IS_TV === 'undefined' || !IS_TV) return;
  try { if (localStorage.getItem('mkc:tvBoxOff') === '1') return; } catch (e) {}
  const SEL = '#lsUndo';
  const live = () => { const b = document.querySelector(SEL); return b && b.isConnected && !b.classList.contains('out') ? b : null; };
  const first = (b) => b.querySelector('[data-lsu="keep"]') || b.querySelector('button');
  const B = window.MkTvBox = { until: 0,
    grab(b) { const k = first(b); if (k && !b.contains(document.activeElement)) { try { Nav.focus(k, true); } catch (e) { k.focus(); } } } };
  if (window.Nav && typeof Nav.root === 'function') { const r0 = Nav.root; Nav.root = function () { return live() || r0.apply(this, arguments); }; }
  // Home's own refocus after the studio closes lands later than the bar: win it back for 1.5 s
  document.addEventListener('focusin', (e) => { const b = live(); if (b && !b.contains(e.target) && Date.now() < B.until) setTimeout(() => B.grab(b), 0); }, true);
  // Back answers Keep instead of leaving the page; any other key outside the bar is pulled back in
  window.addEventListener('keydown', (e) => {
    const b = live(); if (!b) return;
    const back = ['Escape', 'Backspace', 'GoBack', 'BrowserBack', 'XF86Back'].includes(e.key) || [4, 8, 27, 461, 10009].includes(e.keyCode);
    if (back) { e.preventDefault(); e.stopImmediatePropagation(); const k = first(b); if (k) k.click(); return; }
    if (!b.contains(document.activeElement)) { e.preventDefault(); e.stopImmediatePropagation(); B.grab(b); }
  }, true);
  new MutationObserver(() => { const b = live(); if (b && !b._mkHold) { b._mkHold = 1; B.until = Date.now() + 1500; B.grab(b); setTimeout(() => B.grab(b), 350); setTimeout(() => B.grab(b), 900); } })
    .observe(document.body, { childList: true });
})();
