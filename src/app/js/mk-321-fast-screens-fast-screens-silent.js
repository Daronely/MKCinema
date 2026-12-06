
/* 3.21 fast screens (silent). Master rollback: localStorage mkc:fastScreensOff=1 */
(function () {
  var off = function (k) { try { return localStorage.getItem('mkc:fastScreensOff') === '1' || localStorage.getItem('mkc:' + k + 'Off') === '1'; } catch (e) { return false; } };
  /* prune (TVs, phones, tablets): a closed title page kept its whole page (about 860 elements, 120 cards) hidden, and the next opening restyled
     and laid it out once more before replacing it. A moment after the page closes only its backdrop and logo are kept
     (the next opening of the same title reuses them, so its picture never blanks). Fewer elements kept in memory too.
     Off: mkc:detailPruneOff=1 */
  try {
    var det = document.getElementById('detail'), pn = document.getElementById('detailPanel');
    var small = (typeof IS_TV !== 'undefined' && IS_TV) || (typeof TOUCH_UI !== 'undefined' && TOUCH_UI);   /* TVs and phones (README (a)) */
    if (small && !off('detailPrune') && det && pn && window.MutationObserver) {
      var t = 0;
      var prune = function () {
        t = 0;
        if (!det.hidden || det.classList.contains('leaving') || !pn.firstElementChild) return;
        var keep = pn.querySelectorAll('.d-hero > img.bg, .d-hero .hero-logo'), hero = document.createElement('div');
        hero.className = 'd-hero';
        for (var i = 0; i < keep.length; i++) hero.appendChild(keep[i]);
        pn.textContent = ''; pn.appendChild(hero);
        try { delete pn.dataset.mkFor; } catch (e) { /* fine */ }
        pn.style.minHeight = '';
      };
      new MutationObserver(function () {
        if (det.hidden) { if (!t) t = setTimeout(function () { if (window.requestIdleCallback) requestIdleCallback(prune, { timeout: 2000 }); else prune(); }, 1200); }
        else if (t) { clearTimeout(t); t = 0; }
      }).observe(det, { attributes: true, attributeFilter: ['hidden'] });
    }
  } catch (e) { /* the page works without it */ }
  /* animIo: computers and phones: Home rows out of view (300 px margin) pause their tile animations (network, brand and
     universe tiles, top-10 numbers); about 155 endless animations ran on a computer's Home, also far off screen, and
     every style pass had to advance them. Off: mkc:animIoOff=1 */
  try {
    var de = document.documentElement;
    if (!off('animIo') && window.IntersectionObserver && !de.classList.contains('tv')) {
      var st = document.createElement('style'); st.id = 'mk-321-anim-io';
      st.textContent = '.mk-ao .net-tile::before,.mk-ao .net-tile .net-logo,.mk-ao .net-tile .net-shade,.mk-ao .uni-card img.uni-logo,.mk-ao .t10n::after,.mk-ao .t10n .t10g,.mk-ao .br-tile .br-float>*{animation-play-state:paused!important}';
      document.head.appendChild(st);
      var io = new IntersectionObserver(function (es) {
        for (var i = 0; i < es.length; i++) { var c = es[i].target.classList, away = !es[i].isIntersecting; if (c.contains('mk-ao') !== away) { if (away) c.add('mk-ao'); else c.remove('mk-ao'); } }
      }, { rootMargin: '300px 0px' });
      var seen = new WeakSet();
      var scan = function () { var h = document.getElementById('homeRows'); if (!h) return; for (var k = h.firstElementChild; k; k = k.nextElementSibling) if (!seen.has(k)) { seen.add(k); io.observe(k); } };
      var drop = function (rs) { for (var i = 0; i < rs.length; i++) for (var j = 0; j < rs[i].removedNodes.length; j++) { var n = rs[i].removedNodes[j]; if (n.nodeType === 1 && seen.has(n)) { seen.delete(n); io.unobserve(n); } } scan(); };
      var start = function () { scan(); var h = document.getElementById('homeRows'); if (h) new MutationObserver(drop).observe(h, { childList: true }); };
      if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, { once: true }); else start();
    }
  } catch (e) { /* the page works without it */ }
})();
