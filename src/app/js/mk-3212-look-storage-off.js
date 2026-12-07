
(function () {
  'use strict';
  var off = false; try { off = localStorage.getItem('mkc:lfOff') === '1'; } catch (e) { /* storage off */ }
  if (off) { document.documentElement.classList.add('mk-lfoff'); return; }
  var count = function (k) { try { if (typeof Health !== 'undefined' && Health.add) Health.add(k); } catch (e) { /* optional */ } };

  /* 1. Pictures that fade in (data-fadein) wait for their load event. Home rows built off the page (parked rows, rebuilt
     rows) can finish loading a cached picture before they are on the page, so the event never reaches the page and the
     picture stays invisible: TV universe logos were the clearest case. A picture that arrives on the page already loaded
     is shown here; one that already failed gets the same fallback as the page's error handler. */
  var q = [], raf = 0, ic = false, hit = false;
  var fix = function (im) {
    if (!im.isConnected || im.classList.contains('in') || !im.complete) return;
    var src = im.getAttribute('src') || '';
    if (!src || im.hasAttribute('data-lsrc') || /^data:image\/gif/.test(src)) return;
    if (im.naturalWidth > 0) { im.classList.add('in'); hit = true; return; }
    var g = im.getAttribute('data-gone'), p = im.parentNode; if (g === null || !p) return;
    if (g === 'label') { p.textContent = p.getAttribute('aria-label') || ''; return; }
    if (g === 'logo' && p.classList) p.classList.remove('has-logo');
    im.remove();
  };
  var run = function () {
    raf = 0; var l = q; q = []; hit = false; for (var i = 0; i < l.length; i++) fix(l[i]);
    if (hit) count('lf:fadein_rescued'); // once per batch, so Pulse shows how often it happens
    // a row rebuilt off the page (Choose what shows, parked rows) also lost its icons: icons() only draws what is on the page
    if (ic) { ic = false; try { if (typeof icons === 'function' && document.querySelector('i[data-lucide]')) icons(); } catch (e) { /* icons are cosmetic */ } }
  };
  var add = function (n) {
    if (n.nodeType !== 1) return;
    if (n.tagName === 'IMG') { if (n.hasAttribute('data-fadein')) q.push(n); return; }
    if (n.tagName === 'I' && n.hasAttribute('data-lucide')) { ic = true; return; }
    if (!n.firstElementChild) return;
    if (!ic && n.querySelector('i[data-lucide]')) ic = true;
    var ims = n.querySelectorAll('img[data-fadein]:not(.in)'); for (var i = 0; i < ims.length; i++) q.push(ims[i]);
  };
  new MutationObserver(function (ms) {
    for (var i = 0; i < ms.length; i++) { var a = ms[i].addedNodes; for (var j = 0; j < a.length; j++) add(a[j]); }
    if ((q.length || ic) && !raf) raf = requestAnimationFrame(run);
  }).observe(document.documentElement, { childList: true, subtree: true });
  // once more when the app comes back (Android can park the page while pictures arrive)
  document.addEventListener('visibilitychange', function () { if (document.hidden) return; add(document.body); if (q.length && !raf) raf = requestAnimationFrame(run); });

  /* 2. The player called a film "LIVE" and hid its progress bar while it was still loading: the live check counted a
     not-yet-known length (NaN) as live. Live now means a live HLS playlist or a length that is truly endless, and a
     film the engine knows the length of is never live. */
  try {
    if (typeof LiveDvr !== 'undefined' && LiveDvr.live) {
      LiveDvr.live = function () {
        if (!P.stream || document.getElementById('player').hidden) return false;
        try {
          var h = P.hls, l = h && h.levels && h.levels[Math.max(0, h.currentLevel)];
          if (l && l.details && l.details.live) return true;
          if (P.remux && P.remux.duration > 0) return false;
          return video.duration === Infinity && video.readyState >= 1;
        } catch (e) { return false; }
      };
      // a film that started as "LIVE" gets its bar and length back as soon as the length is known
      var heal = function () {
        try {
          if (LiveDvr.live()) return;
          document.documentElement.classList.remove('mk-live-flat');
          var b = document.getElementById('pLive'); if (b && !b.hidden) b.hidden = true;
          var e = document.getElementById('pxEnd'); if (e && e.textContent === 'LIVE') { e.textContent = '--:--'; count('lf:live_healed'); }
          if (typeof PxLayout !== 'undefined' && PxLayout.paint) PxLayout.paint();
        } catch (e2) { /* keep */ }
      };
      ['loadstart', 'loadedmetadata', 'durationchange', 'emptied'].forEach(function (k) { video.addEventListener(k, heal); });
    }
  } catch (e) { /* older build */ }

  /* 3. The player's film name is cut with overflow hidden (one line, or two lines on phones), which also cut its glow
     and shadow into a hard-edged box. When the whole name fits, nothing needs cutting, so the glow shows freely. */
  try {
    var t = document.getElementById('pTitle');
    if (t) {
      var mo = null;
      var fit = function () {
        t.classList.remove('mk-lf-free');
        // a few px of height is glyph overhang (line-height 1.12), not a cut line; a cut line is a whole line taller
        var free = !!(t.clientHeight && t.clientWidth && t.scrollHeight <= t.clientHeight + 6 && t.scrollWidth <= t.clientWidth + 1);
        // 3.23: a two-line clamped name can report no overflow while lines 3 and 4 hide under the clamp; freeing it
        // then showed all four lines over the middle buttons. Count the lines the words really take.
        if (free && t.classList.contains('mk-hf-wrap')) {
          try { var g = document.createRange(); g.selectNodeContents(t); var rs = g.getClientRects(), tops = {}, n = 0; for (var i = 0; i < rs.length; i++) { if (rs[i].width > 1) { var k = Math.round(rs[i].top / 4); if (!tops[k]) { tops[k] = 1; n++; } } } if (n > 2) free = false; } catch (e3) { /* keep */ }
        }
        if (free) t.classList.add('mk-lf-free');
        if (mo) mo.takeRecords(); // our own class change must not wake the observer again
      };
      var ft = 0, soon = function () { cancelAnimationFrame(ft); ft = requestAnimationFrame(fit); };
      mo = new MutationObserver(soon);
      mo.observe(t, { childList: true, characterData: true, subtree: true, attributes: true, attributeFilter: ['class', 'style'] });
      addEventListener('resize', soon);
      var pl = document.getElementById('player'); if (pl) new MutationObserver(soon).observe(pl, { attributes: true, attributeFilter: ['hidden'] });
    }
  } catch (e) { /* keep */ }
})();
