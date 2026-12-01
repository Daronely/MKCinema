
/* 3.6.2 TV banner fit (see hero-fit.css). Measures with offsetTop/offsetHeight so the banner's fade-in movement
   never fools it; runs after each banner change, on resize, when Home switches between banner and rows, and once
   the fonts have loaded. */
(() => {
  if (typeof IS_TV === 'undefined' || !IS_TV) return;
  const hero = document.getElementById('hero');
  if (!hero) return;
  const STEPS = ['mk-hf1', 'mk-hf2', 'mk-hf3', 'mk-hf4', 'mk-hf5'];
  const GAP = 12;
  const room = () => {
    const d = document.querySelector('.dock');
    if (!d || d.hidden || d.offsetParent === null) return 8;
    const cs = getComputedStyle(d);
    if (cs.visibility === 'hidden' || Number(cs.opacity) < 0.1) return 8;
    const r = d.getBoundingClientRect();
    return r.bottom > 0 ? r.bottom + GAP : 8;
  };
  const top = (body) => {
    let y = 0, e = body;
    while (e && e !== document.body) { y += e.offsetTop; e = e.offsetParent; }
    return y - (window.scrollY || 0);
  };
  let busy = false;
  const fit = () => {
    const html = document.documentElement;
    if (busy) return;
    busy = true;
    try {
      STEPS.forEach((c) => hero.classList.remove(c));
      if (!html.classList.contains('pv-home') || html.classList.contains('pv-rows')) return;
      const body = hero.querySelector('.hero-body');
      if (!body || !body.offsetHeight) return;
      const want = room();
      for (let i = 0; i < STEPS.length && top(body) < want; i++) hero.classList.add(STEPS[i]);
    } catch (e) { /* layout only */ } finally { busy = false; }
  };
  let raf = 0;
  const soon = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(() => { raf = requestAnimationFrame(fit); }); };
  window.MkHeroFit = fit;
  if (typeof showHero === 'function') {
    const prev = showHero;
    showHero = function () { const r = prev.apply(this, arguments); soon(); setTimeout(fit, 450); return r; };
  }
  addEventListener('resize', soon);
  let was = '';
  new MutationObserver(() => {
    const c = document.documentElement.classList;
    const now = `${c.contains('pv-home')}${c.contains('pv-rows')}`;
    if (now !== was) { was = now; soon(); }
  }).observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
  hero.addEventListener('load', (e) => { if (e.target && e.target.classList && e.target.classList.contains('hero-logo')) soon(); }, true);
  try { document.fonts && document.fonts.ready.then(soon); } catch (e) { /* old TVs */ }
  soon();
})();
