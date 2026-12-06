
/* 3.20.1 menu polish: side menu picks that open a sheet keep the highlight in the sheet; More lists only what you can open
   here; small layout fixes. Rollback on one device: localStorage mkc:menuFixOff=1. */
(function () {
  'use strict';
  var off = false; try { off = localStorage.getItem('mkc:menuFixOff') === '1'; } catch (e) { off = false; }
  if (off) { document.documentElement.classList.add('mk-menufix-off'); return; }
  var de = document.documentElement;
  function q(s, r) { return (r || document).querySelector(s); }
  function kids() { try { if (typeof Seats !== 'undefined' && Seats.kids && Seats.kids()) return true; } catch (e) { /* no seats */ } return de.classList.contains('kids-seat'); }
  function view() { try { return (typeof S !== 'undefined' && S && S.view) || ''; } catch (e) { return ''; } }
  function layerOpen() { return !!(document.body && document.body.classList.contains('layer-open')); }
  // places a kids seat never gets (the creators-find README: never in a kids seat; Studio and Live TV are hidden there too)
  var NOKIDS = ['yth', 'tgv', 'crAdd', 'studio', 'tv'], NOKIDS_TOOLS = ['openFriends'];

  // More / phone Menu > Explore: only places that are switched on and allowed for this seat
  function fixItems() {
    if (typeof MKEasy === 'undefined' || !MKEasy || MKEasy._mk3201) return !!(typeof MKEasy !== 'undefined' && MKEasy && MKEasy._mk3201);
    var items = MKEasy.items; if (typeof items !== 'function') return false;
    MKEasy._mk3201 = true;
    MKEasy.items = function () {
      var it = items.apply(this, arguments);
      try {
        if (it && it.places) {
          var k = kids(), shown = [];
          // the side menu's More leaves out what its main list already shows
          try { if (window.MKRail && MKRail._mkExtra) shown = MKRail.tabs().map(function (t) { return t.dataset.view; }); } catch (e) { shown = []; }
          // Social Hub is hidden in a kids seat (html.kids-seat #openFriends), so the menus leave it out too
          if (k && it.tools) it.tools = it.tools.filter(function (b) { return NOKIDS_TOOLS.indexOf(b.id) < 0; });
          it.places = it.places.filter(function (t) {
            var v = t.dataset.view;
            if (t.hidden) return false;
            if (k && NOKIDS.indexOf(v) >= 0) return false;
            return shown.indexOf(v) < 0;
          });
        }
      } catch (e) { /* keep the full list */ }
      return it;
    };
    return true;
  }

  function fixRail() {
    var R = window.MKRail; if (!R || R._mk3201) return !!(R && R._mk3201);
    if (typeof R.toPage !== 'function' || typeof R.act !== 'function' || typeof R.extra !== 'function') return false;
    R._mk3201 = true;
    // More: computed with the main list in mind
    var extra = R.extra;
    R.extra = function () { this._mkExtra = true; try { return extra.apply(this, arguments); } finally { this._mkExtra = false; } };

    // which row was picked, and from which list, so Back from what it opened can return to it
    var act = R.act;
    R.act = function (b) {
      try { this._mkPick = { k: b.getAttribute('data-k'), more: !!this.more, view: view() }; } catch (e) { this._mkPick = null; }
      return act.apply(this, arguments);
    };

    // TV: a pick that opened a sheet or panel (YouTube, Twitch, Kick; Social Hub; Watch from a link; Settings ...) kept
    // the highlight on the page behind it, so the next OK opened a film. Now the menu only closes; the sheet keeps it.
    R.toPage = function () {
      var self = this, pick = this._mkPick; this.from = null;
      setTimeout(function () {
        var n = self.nav, a = document.activeElement, app = q('#app');
        var away = a && a !== document.body && n && !n.contains(a) && !(app && app.contains(a));
        if (n && (layerOpen() || away)) {
          // (a sheet can take the highlight before it marks the page as covered)
          if (pick) { pick.at = Date.now(); self._mkRet = pick; }
          // close without rebuilding More, so the row is still there when the sheet closes
          n.classList.remove('open'); if (self.scrim) self.scrim.classList.remove('open'); mark();
          if (n.contains(document.activeElement) && !layerOpen()) self.close();
          return;
        }
        // everything else: the old path (the section's first item, as 3.15.2 did)
        self._mkRet = null;
        try { scrollTo(0, 0); } catch (e) { /* stays */ }
        try {
          Nav.mem.delete(app);
          var best = self.first();
          if (best) Nav.focus(best, true); else { if (n && n.contains(document.activeElement)) document.activeElement.blur(); Nav.settle(); }
        } catch (e) { try { Nav.settle(); } catch (x) { /* the page settles by itself */ } }
        self.close();
      }, 250);
    };

    // Back from a sheet opened from the menu: the highlight returns to the row that opened it (as Search and Account do)
    var was = layerOpen();
    function ret() {
      var r = R._mkRet; R._mkRet = null; if (!r || R.mode !== 'tv' || !R.nav) return;
      setTimeout(function () {
        try {
          var a = document.activeElement, n = R.nav;
          var d = q('#detail'), pl = q('#player');
          // a pick inside the sheet (a section, a film, another sheet) wins
          if (layerOpen() || (d && !d.hidden) || (pl && !pl.hidden) || view() !== r.view) { if (R.more) { R.more = false; R.build(true); } return; }
          if (a && n.contains(a) && a.getAttribute('data-k') === r.k) return;
          if (!!R.more !== r.more) { R.more = r.more; R.build(true); }
          var b = q('.mks-i[data-k="' + r.k + '"]', n) || q('[data-k="more"]', n);
          if (b) { R.focus(b); try { b.scrollIntoView({ block: 'nearest' }); } catch (e) { /* old WebView */ } }
        } catch (e) { /* the page keeps the highlight */ }
      }, 80);
    }
    if (window.MutationObserver && document.body) new MutationObserver(function () {
      var now = layerOpen();
      if (!was && now && R._mkRet && Date.now() - R._mkRet.at > 3000) R._mkRet = null; // a later sheet, not the menu's
      if (was && !now) ret(); was = now;
    }).observe(document.body, { attributes: true, attributeFilter: ['class'] });
    // when the menu closes some other way with the More list still showing, go back to the main list
    var close = R.close;
    R.close = function () { var r = close.apply(this, arguments); mark(); return r; };
    var open = R.open;
    R.open = function () { var r = open.apply(this, arguments); mark(); return r; };
    try { R.build(true); } catch (e) { /* next change rebuilds */ }
    return true;
  }
  // TV: a class on <html> while the menu is open (old WebViews have no :has())
  function mark() { try { de.classList.toggle('mk-mks-open', !!(window.MKRail && MKRail.nav && MKRail.nav.classList.contains('open'))); } catch (e) { /* no class */ } }

  // computer: a fade at the bottom of the menu list while more items sit below
  function fade() {
    try {
      var l = q('#mkSide .mks-list'); if (!l || !de.classList.contains('mks-pc')) return;
      l.classList.toggle('mk-more-below', l.scrollHeight - l.clientHeight - l.scrollTop > 4);
    } catch (e) { /* no fade */ }
  }
  function fadeHook() {
    var n = q('#mkSide'); if (!n || n._mk3201) return;
    n._mk3201 = true;
    n.addEventListener('scroll', fade, true);
    addEventListener('resize', function () { setTimeout(fade, 200); });
    if (window.MutationObserver) new MutationObserver(function () { setTimeout(fade, 0); }).observe(n, { childList: true });
    fade();
  }

  var tries = 0;
  function start() {
    var a = false, b = false;
    try { a = fixItems(); } catch (e) { a = true; }
    try { b = fixRail(); } catch (e) { b = true; }
    try { fadeHook(); } catch (e) { /* no fade */ }
    if ((!a || !b || !q('#mkSide')) && ++tries < 40) setTimeout(start, 500);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { setTimeout(start, 50); }); else setTimeout(start, 50);
})();
