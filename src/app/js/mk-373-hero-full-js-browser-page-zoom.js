
/* 3.7.3: browser page zoom can make 100vw narrower than the page; size the Home banner from the real page width */
(() => {
  const de = document.documentElement;
  const fit = () => {
    try {
      const pr = document.createElement('div');
      pr.style.cssText = 'position:absolute;left:0;top:0;width:100vw;height:0;visibility:hidden;pointer-events:none';
      document.body.appendChild(pr); const vw = pr.getBoundingClientRect().width; pr.remove();
      /* innerWidth is the page's real layout width (412 on the Owner's phone); under Chrome page zoom both 100vw and
         html.clientWidth shrink (330), so clientWidth can't be the reference. Desktop: 100vw == innerWidth (both count the scrollbar). */
      const pw = Math.round(innerWidth);
      window.MkVwFix.last = { vw: Math.round(vw), iw: pw, cw: de.clientWidth };
      if (pw > 0 && Math.abs(vw - pw) > 1) { de.style.setProperty('--mk-vw', pw + 'px'); de.classList.add('mk-vwfix'); }
      else { de.classList.remove('mk-vwfix'); de.style.removeProperty('--mk-vw'); }
    } catch (e) {}
  };
  window.MkVwFix = { fit, last: null };
  let t = 0; const later = () => { clearTimeout(t); t = setTimeout(fit, 150); };
  if (document.body) fit(); else addEventListener('DOMContentLoaded', fit, { once: true });
  addEventListener('load', fit, { once: true }); addEventListener('resize', later); addEventListener('orientationchange', later);
  if (/[?&]heroinfo\b/.test(location.search) || location.hash === '#heroinfo') setTimeout(() => { try { const d = [...document.querySelectorAll('pre')].pop(); const l = window.MkVwFix.last || {}; if (d) d.textContent += `\nvwfix vw ${l.vw} iw ${l.iw} cw ${l.cw} on ${de.classList.contains('mk-vwfix') ? 1 : 0}`; } catch (e) {} }, 8600);
})();
