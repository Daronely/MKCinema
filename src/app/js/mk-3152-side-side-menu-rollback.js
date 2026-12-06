
/* 3.15.2 side menu (rollback on one device: localStorage mkc:sideOff=1).
   TVs: an icon rail on the left; Left from the page opens it with names, OK picks, Right or Back returns to the page.
   Computers (mouse, window 1000 px or wider): a pinned sidebar that can shrink to icons (remembered in mkc:sideMini).
   Phones, tablets and touch screens keep the top bar and bottom bar. Every item clicks the app's own button, so what it
   does never changes; sections follow the top bar's buttons (hidden ones, Kids seats, names in every language). */
(function () {
  'use strict';
  if (window.MKRail) return;
  var de = document.documentElement, LS = window.localStorage;
  function q(s, r) { return (r || document).querySelector(s); }
  function qa(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function get(k) { try { return LS.getItem(k); } catch (e) { return null; } }
  function set(k, v) { try { if (v == null) LS.removeItem(k); else LS.setItem(k, v); } catch (e) { /* private mode */ } }
  function isTV() { try { return !!IS_TV; } catch (e) { return de.classList.contains('tv'); } }
  function touch() { try { return !!TOUCH_UI; } catch (e) { return !!(window.matchMedia && matchMedia('(pointer:coarse)').matches); } }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function ic(n) { return '<i data-lucide="' + n + '" aria-hidden="true"></i>'; }
  function paint() { try { icons(); } catch (e) { try { lucide.createIcons(); } catch (e2) { /* markers stay until icons load */ } } }
  function iconOf(el) { var i = el && el.querySelector('[data-lucide]'); return (i && i.getAttribute('data-lucide')) || 'circle'; }
  function textOf(el) { return ((el.querySelector('.lbl') || {}).textContent || el.getAttribute('aria-label') || el.textContent || el.title || '').replace(/\s+/g, ' ').trim(); }
  function tr(s) { try { return (typeof I18N === 'object' && I18N.t) ? (I18N.t(s) || s) : s; } catch (e) { return s; } }
  var KEEP = ['home', 'movie', 'series', 'anime', 'tv', 'music', 'library'];

  var M = window.MKRail = {
    mode: '', nav: null, scrim: null, more: false, from: null, sig: '',
    want: function () {
      if (get('mkc:sideOff') === '1') return '';
      if (isTV()) return 'tv';
      if (!touch() && innerWidth >= 1000 && !de.classList.contains('mk-pill') && !de.classList.contains('mk-pad')) return 'pc';
      return '';
    },
    apply: function () {
      var w = this.want(), app = q('#app'); if (!app || !q('#tabs')) return;
      if (w === this.mode) { if (w) this.sync(); return; }
      this.mode = w;
      de.classList.toggle('mks-on', !!w); de.classList.toggle('mks-tv', w === 'tv'); de.classList.toggle('mks-pc', w === 'pc');
      de.classList.toggle('mks-mini', w === 'pc' && get('mkc:sideMini') === '1');
      if (!w) { this.close(true); return; }
      if (!this.nav) this.make(app);
      this.build(true);
      try { if (window.MKEasy && MKEasy.close) MKEasy.close(); } catch (e) { /* menu already shut */ }
    },
    make: function (app) {
      var n = this.nav = document.createElement('nav'); n.id = 'mkSide'; n.setAttribute('aria-label', 'Main');
      app.appendChild(n);
      var s = this.scrim = document.createElement('div'); s.id = 'mkSideScrim'; s.setAttribute('aria-hidden', 'true');
      app.appendChild(s);
      var self = this;
      n.addEventListener('click', function (e) { var b = e.target.closest && e.target.closest('[data-k]'); if (b && n.contains(b)) { e.stopPropagation(); self.act(b); } });
      n.addEventListener('focusin', function (e) {
        if (self.mode !== 'tv') return;
        var r = e.relatedTarget; if (r && !n.contains(r) && r !== document.body) self.from = r;
        self.open();
      });
      n.addEventListener('focusout', function () { if (self.mode !== 'tv') return; setTimeout(function () { var a = document.activeElement; if (!a || !n.contains(a)) self.close(); }, 0); });
    },
    // the section buttons, read from the top bar each time it changes
    tabs: function () {
      return qa('#tabs .tab').filter(function (t) {
        if (KEEP.indexOf(t.dataset.view) < 0 || t.hidden) return false;
        try { return getComputedStyle(t).display !== 'none'; } catch (e) { return true; }
      });
    },
    row: function (k, icon, label, extra, cls) {
      return '<button type="button" class="mks-i' + (cls ? ' ' + cls : '') + '" data-nav data-k="' + esc(k) + '" title="' + esc(label) + '">' + icon + '<span class="mks-l">' + esc(label) + '</span>' + (extra || '') + '</button>';
    },
    me: function () {
      var seat = null, many = false, av = '', name = 'Account';
      try { many = Seats.list().length > 0; seat = Seats.cur(); } catch (e) { /* no seats */ }
      try { if (many && seat) { av = Seats.avatar(seat); name = seat.name || name; } } catch (e) { av = ''; }
      if (!av) { var a = q('#openAccount'); av = a ? a.innerHTML : ic('circle-user-round'); }
      return '<button type="button" class="mks-i mks-me" data-nav data-k="me" title="' + esc(many ? name : 'Account') + '"><span class="mks-av">' + av + '</span><span class="mks-l"><span>' + esc(many ? name : 'Account') + '</span>' + (many ? '<small>Account</small>' : '') + '</span>' + (this.mode === 'pc' ? ic('chevron-right').replace('<i ', '<i class="mks-chev" ') : '') + '</button>';
    },
    main: function () {
      var self = this, h = '', it = {}, tv = this.mode === 'tv';
      try { it = MKEasy.items(); } catch (e) { it = {}; }
      this.tabs().forEach(function (t) { h += self.row('view:' + t.dataset.view, ic(iconOf(t)), textOf(t), '', t.classList.contains('on') ? 'on' : ''); });
      var tools = it.tools || [], first = tv ? ['openAddons'] : ['openFriends', 'openAddons', 'openFile', 'openLink'];
      var top = tools.filter(function (b) { return first.indexOf(b.id) >= 0; }).sort(function (a, b) { return first.indexOf(a.id) - first.indexOf(b.id); });
      h += '<div class="mks-sep" aria-hidden="true"></div>';
      if (!tv) h += '<div class="mks-h">Together</div>';
      if (it.party) h += this.row('#openParty', ic('users'), textOf(it.party) || 'Watch party');
      var social = top.filter(function (b) { return b.id === 'openFriends'; });
      social.forEach(function (b) { h += self.row('#' + b.id, ic(iconOf(b)), textOf(b)); });
      if (!tv) h += '<div class="mks-h">Tools</div>';
      top.filter(function (b) { return b.id !== 'openFriends'; }).forEach(function (b) { h += self.row('#' + b.id, ic(iconOf(b)), textOf(b)); });
      h += this.row('more', ic('ellipsis'), 'More');
      this._first = first;
      return h;
    },
    extra: function () {
      var self = this, it = {}, h = '';
      try { it = MKEasy.items(); } catch (e) { it = {}; }
      var first = this._first || [];
      h += this.row('back', ic('chevron-left'), 'More', '', 'mks-back');
      (it.tools || []).forEach(function (b) { if (first.indexOf(b.id) < 0) h += self.row('#' + b.id, ic(iconOf(b)), textOf(b)); });
      if ((it.places || []).length) { h += '<div class="mks-h">Explore</div>'; it.places.forEach(function (t) { h += self.row('view:' + t.dataset.view, ic(iconOf(t)), textOf(t), '', t.classList.contains('on') ? 'on' : ''); }); }
      h += '<div class="mks-sep" aria-hidden="true"></div>';
      if (it.mute) { var off = /off|x|mute/i.test(iconOf(it.mute)); h += this.row('#muteBtn', ic(off ? 'volume-x' : 'volume-2'), 'Sound', '<span class="mks-st">' + (off ? 'Off' : 'On') + '</span>'); }
      var due = false; try { due = typeof Updates !== 'undefined' && Updates.due(); } catch (e) { due = false; }
      h += this.row('updates', ic('refresh-cw'), 'Updates', due ? '<span class="mks-st new">New</span>' : '');
      h += this.row('tour', ic('map'), 'Take the tour');
      return h;
    },
    build: function (force) {
      var n = this.nav; if (!n || !this.mode) return;
      var sig = this.mode + '|' + (de.classList.contains('mks-mini') ? 1 : 0) + '|' + this.tabs().map(function (t) { return t.dataset.view + textOf(t); }).join(',') + '|' + (q('#openAccount') ? q('#openAccount').innerHTML.length : 0);
      if (!force && sig === this.sig) { this.mark(); return; }
      this.sig = sig;
      var had = n.contains(document.activeElement) ? document.activeElement.getAttribute('data-k') : null;
      var pc = this.mode === 'pc', brand = q('.dock .brand svg');
      var top = pc ? '<div class="mks-top"><span class="mks-logo" translate="no">' + (brand ? brand.outerHTML : '') + '<b>MKCINEMA</b></span><button type="button" class="mks-tog" data-k="mini" aria-label="Side menu" title="Side menu">' + ic('panel-left') + '</button></div>' : '';
      var search = this.row('search', ic('search'), 'Search', pc ? '<kbd class="mks-st" translate="no">/</kbd>' : '', pc ? 'mks-search' : '');
      var settings = this.row('#openSettings', ic('settings-2'), 'Settings');
      n.innerHTML = (pc ? '' : '<div class="mks-pan"></div>') + '<div class="mks-col">' + top + (pc ? '' : this.me()) +
        (pc ? search : '') + '<div class="mks-list">' + (pc || this.more ? '' : search) + (this.more ? this.extra() : this.main()) + '</div>' +
        '<div class="mks-foot">' + settings + (pc ? this.me() : '') + '</div></div>';
      paint();
      if (had) { var b = q('[data-k="' + had + '"]', n) || q('.mks-list .mks-i', n); if (b) this.focus(b); }
    },
    // only the "you are here" mark changes when a section opens
    mark: function () {
      if (!this.nav) return;
      var on = q('#tabs .tab.on'), v = on ? 'view:' + on.dataset.view : '';
      qa('.mks-i[data-k^="view:"]', this.nav).forEach(function (b) { b.classList.toggle('on', b.getAttribute('data-k') === v); });
    },
    sync: function () { if (window.__mkPF && __mkPF.held(this._pfSync || (this._pfSync = this.sync.bind(this)))) return; this.build(false); }, // mk-321-play-fast
    focus: function (b) { try { if (window.Nav && Nav.focus) Nav.focus(b, true); else b.focus(); } catch (e) { b.focus(); } },
    active: function () { return q('.mks-list .mks-i.on', this.nav) || q('.mks-list .mks-i[data-k^="view:"]', this.nav) || q('.mks-i', this.nav); },
    open: function () {
      if (!this.nav || this.nav.classList.contains('open')) return;
      this.nav.classList.add('open'); this.scrim.classList.add('open');
    },
    close: function (drop) {
      if (!this.nav) return;
      this.nav.classList.remove('open'); if (this.scrim) this.scrim.classList.remove('open');
      if (this.more) { this.more = false; this.build(true); }
      if (drop) this.from = null;
    },
    // TV: into the menu (on the section you are in) and back out to where you were
    enter: function () { var b = this.active(); if (b) this.focus(b); },
    leave: function () {
      var f = this.from; this.from = null; this.close();
      if (f && f.isConnected && !f.closest('[hidden]') && q('#app').contains(f)) { this.focus(f); return; }
      try { var app = q('#app'); if (Nav.mem.get(app) && this.nav.contains(Nav.mem.get(app))) Nav.mem.delete(app); Nav.restore(true); } catch (e) { /* nothing to go back to */ }
    },
    // TV, a section picked: the menu closes and the remote lands at the top of that section (its banner's Play button,
    // else the first thing at the top left), as the top bar did when you pressed Down from it
    // the page's first item: the banner's Play button, else the top-left item on screen
    first: function () {
      var app = q('#app'), n = this.nav, hp = q('#heroPlay'), best = null, bs = Infinity;
      if (hp && hp.getClientRects().length && !hp.closest('[hidden]') && hp.getBoundingClientRect().top < innerHeight) return hp;
      Nav.items(app).forEach(function (el) {
        if (n.contains(el) || el.closest('.dock-wrap')) return;
        var r = Nav.rects.get(el) || el.getBoundingClientRect(); if (r.bottom <= 0 || r.top >= innerHeight) return;
        var sc = Math.round(r.top / 24) * 100000 + r.left; if (sc < bs) { bs = sc; best = el; }
      });
      Nav.rects.clear();
      return best;
    },
    toPage: function () {
      var self = this; this.from = null;
      setTimeout(function () {
        var app = q('#app'), n = self.nav;
        try { scrollTo(0, 0); } catch (e) { /* stays */ }
        try {
          Nav.mem.delete(app);
          var best = self.first();
          if (best) Nav.focus(best, true); else { if (n.contains(document.activeElement)) document.activeElement.blur(); Nav.settle(); }
        } catch (e) { try { Nav.settle(); } catch (x) { /* the page settles by itself */ } }
        self.close();
      }, 250);
    },
    act: function (b) {
      var k = b.getAttribute('data-k'), tv = this.mode === 'tv';
      if (k === 'more' || k === 'back') { this.more = k === 'more'; this.build(true); var f = this.more ? q('.mks-list .mks-i:not(.mks-back)', this.nav) : q('[data-k="more"]', this.nav); if (f && (tv || Nav.kb)) this.focus(f); return; }
      if (k === 'mini') { var mini = !de.classList.contains('mks-mini'); de.classList.toggle('mks-mini', mini); set('mkc:sideMini', mini ? '1' : null); this.build(true); return; }
      if (k === 'me') { try { if (Seats.list().length) { Seats.pick({ force: true }); return; } } catch (e) { /* no seats */ } var a = q('#openAccount'); if (a) a.click(); return; }
      if (k === 'search') { var s = q('#openPalette'); if (s) s.click(); return; }
      if (k === 'tour') { try { openTour(0); } catch (e) { /* walkthrough missing */ } return; }
      if (k === 'updates') { try { openSettings('updates'); } catch (e) { /* settings missing */ } return; }
      if (k.indexOf('view:') === 0) {
        var t = q('#tabs .tab[data-view="' + k.slice(5) + '"]'); if (t) t.click(); else try { go(k.slice(5)); } catch (e) { /* view gone */ }
        this.mark(); if (this.more) { this.more = false; this.build(true); }
        if (tv) this.toPage();
        return;
      }
      var o = q(k); if (o) o.click();
      if (k === '#muteBtn') { var self = this; setTimeout(function () { self.build(true); }, 80); return; }
      if (tv) this.toPage();
    },
    init: function () {
      var self = this;
      this.apply();
      var t = 0; addEventListener('resize', function () { clearTimeout(t); t = setTimeout(function () { self.apply(); }, 150); });
      var tabs = q('#tabs');
      if (tabs && window.MutationObserver) {
        var pend = false;
        new MutationObserver(function () { if (pend || !self.mode) return; pend = true; requestAnimationFrame(function () { pend = false; self.sync(); }); })
          .observe(tabs, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'hidden', 'style'] });
      }
      // the phone bars and tablets switch classes on <html> after start; follow them
      if (window.MutationObserver) { var cls = de.className; new MutationObserver(function () { if (de.className === cls) return; cls = de.className; var w = self.want(); if (w !== self.mode) self.apply(); }).observe(de, { attributes: true, attributeFilter: ['class'] }); }
      // the account button changes when someone signs in or picks a seat
      var acct = q('#openAccount');
      if (acct && window.MutationObserver) new MutationObserver(function () { if (self.mode) self.sync(); }).observe(acct, { childList: true, subtree: true });
      this.hook();
    },
    // remote and keyboard: Left from the page's left edge opens the menu on the section you are in; Up and Down stay in
    // it; Right and Back go back to the page. Up and Down on the page never jump into the menu.
    hook: function () {
      var self = this;
      if (!window.Nav || Nav._mks) return; Nav._mks = true;
      var items = Nav.items, move = Nav.move;
      // the page's own moves never land in the menu: it opens with Left at the page's edge (or the Menu key)
      Nav.items = function (root) {
        var l = items.apply(this, arguments), n = self.nav, a = document.activeElement;
        if (n && self.mode && (self.skip || !(a && n.contains(a)))) l = l.filter(function (el) { return !n.contains(el); });
        return l;
      };
      // the hidden top bar never takes the highlight (old code returns there after Search, Back or Up)
      var nfocus = Nav.focus;
      Nav.focus = function (el, fast) {
        if (self.mode && el && el.closest && el.closest('.dock-wrap')) {
          var a = document.activeElement;
          el = a && a !== document.body && !a.closest('.dock-wrap') && a.getClientRects().length ? a : self.first();
          if (!el) return;
        }
        return nfocus.call(this, el, fast);
      };
      Nav.move = function (dir, fast) {
        if (!self.mode || !self.nav) return move.apply(this, arguments);
        var a = document.activeElement, n = self.nav;
        if (a && n.contains(a)) {
          if (dir === 'up' || dir === 'down') {
            var l = qa('.mks-i', n).filter(function (b) { return b.getClientRects().length; }), i = l.indexOf(a), x = l[i + (dir === 'down' ? 1 : -1)];
            if (x) { self.focus(x); try { x.scrollIntoView({ block: 'nearest' }); } catch (e) { /* old WebView */ } } return;
          }
          if (dir === 'right') { self.leave(); return; }
          if (dir === 'left' && self.more) { self.act(q('[data-k="back"]', n) || a); return; }
          return;
        }
        var app = q('#app'), page = a && a !== document.body && Nav.root() === app && app.contains(a);
        // the banner's Play button used Left for the previous banner; with the menu on the left it opens the menu
        // (the banner's own arrows still turn it)
        if (page && dir === 'left' && a.id === 'heroPlay') { self.from = a; self.enter(); return; }
        self.skip = dir !== 'left';
        try { move.apply(this, arguments); } finally { self.skip = false; }
        var b = document.activeElement;
        if (dir === 'left' && page && (b === a || (b && n.contains(b)))) { self.from = a; self.enter(); return; }
        // Up from the top of the page used to reach the top bar, which the side menu replaces: stay put
        // (the hidden bar's tab can't take focus, so check where the highlight was drawn too)
        var hl = dir === 'up' && page ? q('.dock-wrap .nav-focus') : null;
        if (dir === 'up' && page && b && (hl || (b !== a && b.closest && b.closest('.dock-wrap')))) {
          if (hl) hl.classList.remove('nav-focus');
          self.focus(b.closest && b.closest('.dock-wrap') ? a : b); try { scrollTo({ top: 0, behavior: 'smooth' }); } catch (e) { scrollTo(0, 0); }
        }
      };
      try {
        var prev = back;
        back = function () {
          if (self.mode && self.nav) {
            var a = document.activeElement;
            if (a && self.nav.contains(a)) { if (self.more) { self.act(q('[data-k="back"]', self.nav)); return; } self.leave(); return; }
          }
          return prev.apply(this, arguments);
        };
      } catch (e) { /* Back keeps its old path */ }
      // TV remote Menu button (the app sends "o"): open or close the side menu instead of the old floating menu
      addEventListener('keydown', function (e) {
        if (self.mode !== 'tv' || e.key !== 'o' || e.isTrusted || e.defaultPrevented) return;
        try { if (!q('#player').hidden || document.body.classList.contains('layer-open')) return; } catch (x) { return; }
        e.preventDefault(); e.stopImmediatePropagation();
        var a = document.activeElement; if (a && self.nav.contains(a)) self.leave(); else { self.from = a && a !== document.body ? a : null; self.enter(); }
      }, true);
    },
  };
  function start() { try { M.init(); } catch (e) { try { console.warn('Side menu:', e); } catch (x) { /* quiet */ } } }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { setTimeout(start, 0); }); else setTimeout(start, 0);
})();
