
(() => {
  const de = document.documentElement; let t = 0, on = false;
  // TVs and touch screens have no hovering pointer: the class would only restyle the whole page twice per scroll
  if (de.classList.contains('tv') || !matchMedia('(hover:hover)').matches) return;
  // 3.21 fast screens: the class goes on the page being scrolled (#app or the open panel) instead of <html>, so the many
  // <html> class watchers no longer run twice per scroll burst. Off: mkc:sclCardsOff=1
  const sclOld = (function(){try{return localStorage.getItem("mkc:fastScreensOff")==="1"||localStorage.getItem("mkc:sclCardsOff")==="1"}catch(e){return false}})(); if (sclOld) de.classList.add('mk-scl-old');
  let host = null;
  const end = () => { t = 0; on = false; if (sclOld) de.classList.remove('mk-scrolling'); else if (host) { host.classList.remove('mk-scrolling'); host = null; } };
  const poke = (e) => {
    if (sclOld) { if (!on) { on = true; de.classList.add('mk-scrolling'); } }
    else { const tg = e && e.target, h = (tg && tg.closest && tg.closest('.layer-ov')) || document.getElementById('app') || de;
      if (h !== host) { if (host) host.classList.remove('mk-scrolling'); host = h; h.classList.add('mk-scrolling'); } on = true; }
    clearTimeout(t); t = setTimeout(end, 180);
  };
  addEventListener('scroll', poke, { capture: true, passive: true });
  addEventListener('wheel', poke, { capture: true, passive: true });
})();
