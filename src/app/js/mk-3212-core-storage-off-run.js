
(function () {
  try { if (localStorage.getItem('mkc:coreFixOff') === '1') return; } catch (e) { /* storage off: run the fixes */ }
  var $1 = function (s) { return document.querySelector(s); };
  try { document.documentElement.classList.add('mk-cfx'); } catch (e) { /* CSS fix stays off */ }

  /* Fix 2 (TV): Right from the Settings section list goes to the section's first control, links included; a section
     with nothing to press keeps the focus on the list instead of sending it to the Close button. */
  /* Fix 4 (TV): Right on the last Calendar toolbar button, or on the Explore pick's buttons, goes to the nearest thing
     to its right (a day, a card) instead of doing nothing. */
  try {
    if (typeof IS_TV !== 'undefined' && IS_TV && typeof Nav !== 'undefined' && Nav.move) {
      var mv = Nav.move;
      var EDGE = '#calView [data-calv], #calRange button, #dxpOpen, #dxpAwards, #dxpSwipe';
      var shown = function (el) { var r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 && !el.closest('[hidden]'); };
      Nav.move = function (dir, fast) {
        var a = document.activeElement;
        try {
          var root = Nav.root();
          if (dir === 'right' && root && root.id === 'settings' && a && a !== document.body) {
            var nav = $1('#setNav'), body = $1('#setBody');
            if (nav && body && nav.contains(a)) {
              var m = Nav.mem.get(body);
              if (!(m && m.isConnected && body.contains(m) && shown(m))) {
                var list = Nav.items(body);
                if (list.length) { Nav.focus(list[0], fast); return; }
                return;
              }
            }
          }
          if (dir === 'right' && root && root.id === 'app' && a && a.matches && a.matches(EDGE)) {
            var r0 = mv.apply(this, arguments);
            if (document.activeElement !== a) return r0;
            var ar = a.getBoundingClientRect(), ay = ar.top + ar.height / 2, best = null, bs = Infinity, all = Nav.items(root);
            for (var i = 0; i < all.length; i++) {
              var el = all[i]; if (el === a || el.closest('.dock-wrap, #mtabs, #ezbMenu')) continue;
              var b = el.getBoundingClientRect(); if (b.left < ar.right - 4) continue;
              var sc = (b.left + b.width / 2 - (ar.left + ar.width / 2)) + Math.abs(b.top + b.height / 2 - ay) * 2.6;
              if (sc < bs) { bs = sc; best = el; }
            }
            // into a row of posters: the poster last used there, else its first one on screen (as Down does)
            var rail = best && best.closest('.rail');
            if (rail) {
              var last = rail._navLast, cards = [].slice.call(rail.children).filter(function (c) { return c.matches('[data-nav]') && shown(c) && c.getBoundingClientRect().left >= 0; });
              best = last && last.isConnected && rail.contains(last) && shown(last) ? last : cards[0] || best;
            }
            if (best) Nav.focus(best, fast);
            return r0;
          }
        } catch (e) { /* fall back to the usual move */ }
        return mv.apply(this, arguments);
      };
    }
  } catch (e) { /* remote moves as before */ }

  /* Fix 3 (all devices): Back from a title opened from the search results brings the search back, with the same words
     and that title picked, instead of closing the search with it. The X on the title still closes everything. */
  try {
    if (typeof palRun !== 'function' || typeof back !== 'function' || typeof PAL === 'undefined') return;
    var mark = null, inBack = false, keep = null;
    var det = $1('#detail'), pal = $1('#palette');
    if (!det || !pal) return;
    var pr = palRun;
    palRun = function (i) {
      try {
        var it = PAL.items[i];
        mark = it && (it.kind === 'title' || it.kind === 'top') && it.m ? { q: $1('#palInput').value, ask: !!PAL.ask, id: it.m.id, at: Date.now(), seen: !det.hidden } : null;
      } catch (e) { mark = null; }
      return pr.apply(this, arguments);
    };
    // the title must really have opened (soon after the pick); closing it any other way forgets the search
    new MutationObserver(function () {
      if (!mark) return;
      if (!det.hidden) { if (Date.now() - mark.at < 15000) mark.seen = true; }
      else if (mark.seen && !inBack) mark = null;
    }).observe(det, { attributes: true, attributeFilter: ['hidden'] });
    var others = ['player', 'trailer', 'tour', 'stremioImport', 'epSheet', 'askLayer', 'tastePick', 'settings', 'addons', 'castLayer', 'partyLayer'];
    var row = function () { return keep ? $1('#palRes [data-pi="' + PAL.sel + '"]') : null; };
    // while the results come back in, keep the picked title selected (and focused on a TV)
    var pRender = palRender;
    palRender = function () {
      if (keep) { try { var k = -1; for (var j = 0; j < PAL.items.length; j++) if (PAL.items[j].m && PAL.items[j].m.id === keep.id) { k = j; break; } if (k >= 0) PAL.sel = k; } catch (e) { /* plain render */ } }
      var r = pRender.apply(this, arguments);
      if (keep && IS_TV) { try { var el = row(); if (el && !pal.hidden) Nav.focus(el, true); } catch (e) { /* focus stays */ } }
      return r;
    };
    var stop = function () { keep = null; };
    // the hold also ends when the search closes or its words change
    new MutationObserver(function () { if (pal.hidden) stop(); }).observe(pal, { attributes: true, attributeFilter: ['hidden'] });
    try { $1('#palInput').addEventListener('input', stop); } catch (e) { /* timer still ends it */ }
    var reopen = function (m) {
      openLayer('palette'); PAL.ask = m.ask;
      var inp = $1('#palInput'); inp.value = m.q;
      keep = { id: m.id };
      renderPalette(m.q);
      if (!IS_TV && !TOUCH_UI) setTimeout(function () { if (!pal.hidden) inp.focus({ preventScroll: true }); }, 30);
      setTimeout(stop, 8000);
      // the viewer's next key or tap ends the hold on the selection
      setTimeout(function () {
        var end = function () { stop(); removeEventListener('keydown', end, true); removeEventListener('pointerdown', end, true); };
        addEventListener('keydown', end, true); addEventListener('pointerdown', end, true);
      }, 0);
    };
    var b0 = back;
    back = function () {
      var m = mark, was = !det.hidden, r;
      inBack = true;
      try { r = b0.apply(this, arguments); } finally { inBack = false; }
      try {
        if (m && m === mark && m.seen && was && det.hidden && pal.hidden && !others.some(function (id) { var e = document.getElementById(id); return e && !e.hidden; })) { mark = null; reopen(m); }
        else if (was && det.hidden) mark = null;
      } catch (e) { /* Back stays as it was */ }
      return r;
    };
  } catch (e) { /* search Back as before */ }
})();
