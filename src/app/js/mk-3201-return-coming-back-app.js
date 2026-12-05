
/* 3.20.1 coming back to the app: Android parks (freezes) the app while it is away, so every timer that fell due meanwhile
   fires in the first frame back. The Home banner then cross-faded to the next film the instant the app was reopened.
   Now the banner that was showing stays a full turn after the app comes back. Rollback: localStorage mkc:retOff=1. */
(function () {
  var off = false; try { off = localStorage.getItem('mkc:retOff') === '1'; } catch (e) { off = false; }
  if (off) { document.documentElement.classList.add('mk-ret-off'); return; }
  // time spent away is not idle time: on TVs and computers the screensaver opened about 5 s after coming back to the app
  // whenever the app had been away longer than the screensaver delay (1.5 min by default). It now counts from the return.
  var idle = function () { try { if (typeof Saver !== 'undefined' && !Saver.isOpen) Saver.last = Date.now(); } catch (e) {} };
  document.addEventListener('resume', idle, true);
  document.addEventListener('visibilitychange', function () { if (!document.hidden) idle(); }, true);
  window.addEventListener('pageshow', idle, true);
  var back = function () {
    try {
      if (typeof S === 'undefined' || !S.hero || S.hero.length < 2 || typeof nextHero !== 'function' || window.MK_LITE) return;
      clearTimeout(S.heroTimer); S.heroAway = false;
      S.heroTimer = setTimeout(function () { nextHero(); }, (typeof IS_TV !== 'undefined' && IS_TV) ? 14000 : 9000);
    } catch (e) { /* the banner moves on as before */ }
  };
  // the very first thing that runs after a return: Chromium's resume (after a freeze) or the page becoming visible
  document.addEventListener('resume', back, true);
  document.addEventListener('visibilitychange', function () { if (!document.hidden) back(); }, true);
})();
