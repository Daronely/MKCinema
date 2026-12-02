
/* 3.7.3: browser page zoom can make 100vw narrower than the page; size the Home banner from the real page width */
(() => {
  const de = document.documentElement;
  const fit = () => {
    try {
      const pr = document.createElement('div');
      pr.style.cssText = 'position:absolute;left:0;top:0;width:100vw;height:0;visibility:hidden;pointer-events:none';
      document.body.appendChild(pr); const vw = pr.getBoundingClientRect().width; pr.remove();
      const pw = de.clientWidth;
      if (pw > 0 && Math.abs(vw - pw) > 1) { de.style.setProperty('--mk-vw', pw + 'px'); de.classList.add('mk-vwfix'); }
      else { de.classList.remove('mk-vwfix'); de.style.removeProperty('--mk-vw'); }
    } catch (e) {}
  };
  let t = 0; const later = () => { clearTimeout(t); t = setTimeout(fit, 150); };
  if (document.body) fit(); else addEventListener('DOMContentLoaded', fit, { once: true });
  addEventListener('load', fit, { once: true }); addEventListener('resize', later); addEventListener('orientationchange', later);
  window.MkVwFix = { fit };
})();
