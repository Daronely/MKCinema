
/* 3.8.4: the player's Settings panel stays still when a choice is picked. Each choice redraws the menu; the open tab's
   scroll spot and the focused button are put back in the same frame, before anything is painted. */
(() => {
  const d = document, m = () => d.getElementById('optMenu');
  const mem = new Map();          // tab key -> [scroll element, scrollTop]
  let foc = null;                 // the last focused button in the panel, as its data-* attributes
  const tv = () => typeof IS_TV !== 'undefined' && IS_TV;
  const keyOf = (el) => el.classList.contains('rs-body') ? 'quick' : 'p:' + (el.dataset.pane || '');
  const shown = (e) => [...e.querySelectorAll('.px-pane,.rs-body')].find((x) => !x.hidden && x.getClientRects().length);
  const sig = (el) => { const a = {}; for (const k in el.dataset) if (!/^(tt|h)$/.test(k)) a[k] = el.dataset[k]; return Object.keys(a).length ? a : null; };
  const find = (e, a) => [...e.querySelectorAll('button,input,[tabindex]')].find((x) => Object.keys(a).every((k) => x.dataset[k] === a[k]));
  function fixToasts() {
    const e = m(), h = d.documentElement;
    if (!e || e.hidden || d.getElementById('player').hidden) { h.classList.remove('mk-tst-left'); return; }
    const r = e.getBoundingClientRect();
    if (r.left > 260 && r.width < innerWidth * 0.7) { h.style.setProperty('--mk-tst-cx', Math.round(r.left / 2) + 'px'); h.classList.add('mk-tst-left'); }
    else h.classList.remove('mk-tst-left');
  }
  function restore() {
    const e = m(); if (!e || e.hidden) return;
    const pane = shown(e);
    if (pane) {
      const k = keyOf(pane), was = mem.get(k);
      // only a list that was rebuilt is put back (a list still being scrolled by a finger is left alone)
      if (was && was[0] !== pane && was[0] && !was[0].isConnected) { pane.scrollTop = was[1]; mem.set(k, [pane, pane.scrollTop]); }
    }
    const a = d.activeElement;
    if (foc && (!a || a === d.body || !a.isConnected)) {
      const n = find(e, foc);
      if (n) { if (tv() && typeof Nav !== 'undefined' && Nav.focus) { try { Nav.focus(n, true); } catch (x) { n.focus({ preventScroll: true }); } } else n.focus({ preventScroll: true }); }
    }
  }
  function hook() {
    const e = m(); if (!e) return;
    e.addEventListener('scroll', (ev) => { const t = ev.target; if (t && t.classList && (t.classList.contains('px-pane') || t.classList.contains('rs-body'))) mem.set(keyOf(t), [t, t.scrollTop]); }, true);
    // a different tab or a fresh open starts at the top, as before
    e.addEventListener('click', (ev) => { const t = ev.target.closest && ev.target.closest('[data-pxtab],[data-rstab]'); if (t) { mem.clear(); foc = null; } }, true);
    // remote / keyboard focus only: a tap never leaves a highlighted button behind
    d.addEventListener('focusin', (ev) => {
      const t = ev.target, ok = t && e.contains(t) && !t.matches('[data-pxtab],[data-rstab]');
      let kb = tv(); try { kb = kb || t.matches(':focus-visible'); } catch (x) { /* old WebView */ }
      foc = ok && kb ? sig(t) : null;
    });
    new MutationObserver(() => { if (e.hidden) { mem.clear(); foc = null; } fixToasts(); }).observe(e, { attributes: true, attributeFilter: ['hidden', 'class', 'style'] });
    new MutationObserver(() => { restore(); fixToasts(); }).observe(e, { childList: true, subtree: true });
    const pl = d.getElementById('player'); if (pl) new MutationObserver(fixToasts).observe(pl, { attributes: true, attributeFilter: ['hidden'] });
    addEventListener('resize', fixToasts);
  }
  d.readyState === 'loading' ? d.addEventListener('DOMContentLoaded', hook) : hook();
})();
