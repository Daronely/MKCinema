
(() => {
  const off = (() => { try { return localStorage.getItem('mkc:ls3Off') === '1'; } catch (e) { return false; } })();
  const safe = (fn) => { try { return fn(); } catch (e) { return undefined; } };
  window.MkLs3 = { on: () => !off };
  if (off) return;
  /* opening Live TV again: the page switch (style and layout of the whole page) and drawing the guide used to run as one
     long freeze; the guide now draws in the next task. Until then the guide you left is on screen (same list). */
  let inGo = 0;
  safe(() => {
    const g = window.go; if (typeof g !== 'function') return;
    window.go = function () { inGo++; try { return g.apply(this, arguments); } finally { inGo--; } };
  });
  safe(() => {
    const rg = Channels.renderGuide;
    Channels.renderGuide = function () {
      const a = arguments;
      if (inGo && S.view === 'tv' && document.querySelector('#epg #chRes .epg-row')) return new Promise((r) => setTimeout(() => r(rg.apply(this, a)), 0));
      return rg.apply(this, a);
    };
  });
})();
