
(() => {
  // the title page "..." menu never runs past the top or bottom of the screen: it gets the room there is and scrolls
  const safe = () => { const d = document.createElement('div'); d.style.cssText = 'position:fixed;visibility:hidden;padding-top:env(safe-area-inset-top,0px);padding-bottom:env(safe-area-inset-bottom,0px)'; document.body.appendChild(d); const s = getComputedStyle(d), r = [parseFloat(s.paddingTop) || 0, parseFloat(s.paddingBottom) || 0]; d.remove(); return r; };
  const side = matchMedia('(orientation:landscape) and (max-height:500px) and (pointer:coarse)');
  const fit = (m) => {
    m.style.maxHeight = ''; m.style.bottom = ''; m.classList.remove('mk-fit'); if (m.hidden) return;
    const [st, sb] = safe(), top = st + 8, bot = innerHeight - sb - 8;
    // measured without the opening scale animation: the menu grows from its bottom edge
    const box = () => { const r = m.getBoundingClientRect(); return { top: r.bottom - m.offsetHeight, bottom: r.bottom }; };
    let b = box();
    if (b.top >= top && b.bottom <= bot) return;
    // sideways phone: the menu sits beside the buttons, so it may slide down to show every item
    if (side.matches && !document.documentElement.classList.contains('tv') && b.top < top) {
      const down = Math.min(top - b.top, Math.max(0, bot - b.bottom));
      if (down > 0) { m.style.bottom = (parseFloat(getComputedStyle(m).bottom) || 0) - down + 'px'; b = box(); }
      if (b.top >= top && b.bottom <= bot) return;
    }
    const room = b.top < top ? b.bottom - top : bot - b.top; // grows up: room above its bottom edge; grows down: room below its top
    m.style.maxHeight = Math.max(120, Math.floor(room)) + 'px'; m.classList.add('mk-fit');
  };
  const watch = new MutationObserver((l) => { for (const r of l) { const m = r.target; if (m.id === 'ezbMore') fit(m); } });
  const hook = () => { const m = document.getElementById('ezbMore'); if (m && !m._mkFit) { m._mkFit = 1; watch.observe(m, { attributes: true, attributeFilter: ['hidden'] }); if (!m.hidden) fit(m); } };
  new MutationObserver(hook).observe(document.body, { childList: true, subtree: true }); hook();
  addEventListener('resize', () => { const m = document.getElementById('ezbMore'); if (m && !m.hidden) fit(m); }, { passive: true });
})();
