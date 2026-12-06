
/* 3.20.1 YouTube polish (silent, web only). Rollback: localStorage mkc:ytFixOff=1. Each fix falls back to the old way if it fails. */
(function () {
  'use strict';
  try { if (localStorage.getItem('mkc:ytFixOff') === '1') return; } catch (e) { /* storage blocked: the fixes stay on */ }
  document.documentElement.classList.add('mk-ytfix');
  var ok = function (f, d) { try { return f(); } catch (e) { return d; } };
  var q = function (s, r) { return (r || document).querySelector(s); };
  var isTv = function () { return ok(function () { return !!IS_TV; }, false); };
  var fresh = window.__mkFresh === true;
  var HUB = window.MkYouTubeHub || {}, W = HUB.W, YH = HUB.YH, F = window.MkCreatorsFind, A = window.MkCreatorsAsk;

  /* 1. Home rows that arrive late go straight to the place Home's order gives them, and the "Add YouTube, Twitch and more"
        row has a place in that order (right under the streaming apps row), so it no longer jumps while rows load. */
  try {
    var RANK = 3.05;
    var sf = function () { return ok(function () { return /^series/.test((Layout.get() || {}).focus || ''); }, false); };
    if (typeof SimpleHome === 'object' && typeof SimpleHome.rank === 'function') {
      var rk0 = SimpleHome.rank;
      SimpleHome.rank = function (sec) { if (sec && sec.classList && sec.classList.contains('yh-addrow')) return RANK; return rk0.apply(this, arguments); };
      var low = function (rows) {
        var a = null, s = sf();
        Array.prototype.forEach.call(rows.children, function (el) { if (!el.classList.contains('yh-addrow') && ok(function () { return SimpleHome.rank(el, s); }, 20) <= RANK) a = el; });
        return a;
      };
      if (F && typeof F.anchor === 'function') {
        var an0 = F.anchor;
        F.anchor = function (rows) { return low(rows) || an0.apply(this, arguments); };
        F.place = function (el, rows) {
          if (ok(function () { return Arrange.get().order.indexOf('creators-add') >= 0; }, false)) return;
          var a = low(rows);
          if (a) { if (a !== el && a.nextElementSibling !== el) a.after(el); } else if (rows.firstElementChild !== el) rows.insertBefore(el, rows.firstElementChild);
        };
      }
      var moRows = null, mo = null;
      var watchRows = function () {
        var rows = q('#homeRows'); if (!rows || rows === moRows) return; moRows = rows; if (mo) mo.disconnect();
        mo = new MutationObserver(function (recs) {
          if (ok(function () { return S.view; }, '') !== 'home') return;
          var hit = recs.some(function (r) { return Array.prototype.some.call(r.addedNodes, function (n) { return n.nodeType === 1 && n.matches('section.yh-addrow, section.yh-row, section[data-rk="tg"]'); }); });
          if (!hit) return;
          ok(function () { SimpleHome.order(); }); mo.takeRecords();
        });
        mo.observe(rows, { childList: true });
      };
      watchRows(); setInterval(watchRows, 2000);
    }
  } catch (e) { /* rows keep the old placing */ }

  /* 2. A brand-new device gets the YouTube, Twitch and Kick question in its short start screens, right before the last
        one. The "walkthrough seen" mark the quiet first open sets does not count as "set up before this question existed". */
  try {
    var ssWant = function () { return ok(function () { return localStorage.getItem('mkc:ssWant') === '1' && !localStorage.getItem('mkc:ssDone'); }, false); };
    if (A && typeof TOUR !== 'undefined' && typeof window.renderTour === 'function' && ssWant()) {
      if (ok(function () { return localStorage.getItem('mk:easyFresh') === '1' && localStorage.getItem('mkc:ytFixCr') !== '1'; }, false)) {
        ok(function () { localStorage.setItem('mkc:ytFixCr', '1'); Store.set(A.KEY, false); });
      }
      var step = TOUR.filter(function (s) { return s.id === 'creators'; })[0] || { id: 'creators', html: function () { return A.html(); }, after: function () { A.bind(q('#tourBody .yh-ask')); } };
      var rt0 = window.renderTour;
      window.renderTour = function () {
        try {
          var ids = TOUR.map(function (s) { return s.id; });
          if (ssWant() && ids.indexOf('mode') >= 0 && ids.indexOf('creators') < 0 && !A.solo) { var at = ids.indexOf('ready'); TOUR.splice(at < 0 ? TOUR.length : at, 0, step); }
        } catch (e) { /* the start screens stay as they were */ }
        return rt0.apply(this, arguments);
      };
    }
  } catch (e) { /* no question in the start screens */ }

  /* 3. A brand-new device does not see "What's new" (it has nothing to compare with). */
  try {
    if (fresh) {
      ok(function () { if (!Store.raw.get('seenVer', '')) Store.raw.set('seenVer', APP_VERSION); });
      var wn = function () { ok(function () { if (typeof WhatsNew === 'undefined' || WhatsNew._yf) return; WhatsNew._yf = true; var o = WhatsNew.open; WhatsNew.open = function () { if (fresh) return; return o.apply(this, arguments); }; }); };
      wn(); addEventListener('mkc:lazy', wn); addEventListener('load', wn);
    }
  } catch (e) { /* What's new as before */ }

  /* 6. When YouTube's player never answers (YouTube unreachable after its script loaded), say so after 10 s with a link,
        instead of an empty frame. */
  try {
    var ready = typeof WeakSet === 'function' ? new WeakSet() : null, wrapped = false;
    var wrapYT = function () {
      if (wrapped || !ready || !window.YT || typeof YT.Player !== 'function') return;
      wrapped = true; var P = YT.Player;
      var NP = function (el, o) {
        try {
          var ev = (o && o.events) || {}, r0 = ev.onReady;
          o.events = Object.assign({}, ev, { onReady: function (e) { ok(function () { ready.add(e.target); var m = q('#trMsg'); if (m && m.querySelector('[data-ytfix]') && TR.yt === e.target) trMsg(''); }); if (r0) return r0.apply(this, arguments); } });
        } catch (e) { /* events as given */ }
        return new P(el, o);
      };
      NP.prototype = P.prototype; YT.Player = NP;
    };
    var ot0 = openTrailer;
    openTrailer = function (id) {
      wrapYT();
      var r = ot0.apply(this, arguments), n = 0, pl = null, t0 = 0;
      var t = setInterval(function () {
        n++;
        if (TR.id !== id || q('#trailer').hidden || n > 600) { clearInterval(t); return; }
        wrapYT();
        if (!pl) { if (TR.yt) { pl = TR.yt; t0 = Date.now(); } return; }
        if (TR.yt !== pl) { clearInterval(t); return; }
        if (Date.now() - t0 < 10000) return;
        clearInterval(t);
        var isReady = ready && wrapped ? ready.has(pl) : typeof pl.getPlayerState === 'function';
        var m = q('#trMsg');
        if (!isReady && m && m.hidden) trMsg('<p data-ytfix>YouTube is not answering right now.</p><a class="btn btn-ghost" href="https://www.youtube.com/watch?v=' + esc(id) + '" target="_blank" rel="noopener"><i data-lucide="external-link"></i>Open on YouTube</a>');
      }, 250);
      return r;
    };
  } catch (e) { /* no watchdog */ }

  /* 4. Closing a YouTube video on the YouTube page keeps your place: the same card and the same scroll, not the top. */
  try {
    if (W && YH && typeof W.close === 'function' && typeof YH.render === 'function') {
      var last = null, pend = null;
      document.addEventListener('click', function (e) {
        var c = e.target && e.target.closest && e.target.closest('#yhBody [data-yhv]'); if (!c) return;
        var g = c.closest('.yh-grid'); last = { k: c.getAttribute('data-yhv'), g: g ? g.id : '', y: window.scrollY };
      }, true);
      var wc0 = W.close;
      W.close = function (silent) {
        try { if (!silent && YH.page && S.view === 'yth' && last) pend = { k: last.k, g: last.g, y: last.y, id: W.i ? W.i.yt : '' }; } catch (e) { pend = null; }
        return wc0.apply(this, arguments);
      };
      var rd0 = YH.render;
      YH.render = function () {
        var p = rd0.apply(this, arguments), want = pend; pend = null;
        if (want) Promise.resolve(p).then(function () {
          ok(function () {
            if (S.view !== 'yth' || !q('#trailer').hidden) return;
            var grid = want.g ? document.getElementById(want.g) : null, el = null;
            if (want.id) el = [].slice.call(document.querySelectorAll('#yhBody [data-yhv]')).filter(function (b) { var i = b.querySelector('img'); return i && i.src.indexOf('/vi/' + want.id + '/') >= 0 && (!grid || grid.contains(b)); })[0] || null;
            if (!el && grid) el = grid.querySelector('[data-yhv="' + want.k + '"]');
            window.scrollTo(0, want.y);
            if (!el) return;
            if (isTv() && typeof Nav !== 'undefined') Nav.focus(el, true); else el.focus({ preventScroll: true });
            var r = el.getBoundingClientRect(); if (r.top < 0 || r.bottom > innerHeight) el.scrollIntoView({ block: 'center' });
          });
        });
        return p;
      };
    }
  } catch (e) { /* the page redraws at the top as before */ }

  /* 5. Back on a channel or playlist page goes to All channels (phones: history, TVs: the remote's Back), and leaving the
        YouTube page forgets the channel, so YouTube opens on All channels next time. */
  try {
    if (YH) {
      var allCh = function () {
        YH.ch = '';
        var p = YH.render(); window.scrollTo(0, 0);
        Promise.resolve(p).then(function () { ok(function () { var f = q('#yhBody [data-yhch=""]'); if (f && isTv() && typeof Nav !== 'undefined') Nav.focus(f, true); }); });
      };
      var inCh = function () { return ok(function () { return S.view === 'yth' && !!YH.ch && q('#trailer').hidden; }, false); };
      var g0 = go;
      go = function (view) { try { if (view !== 'yth' && S.view === 'yth') YH.ch = ''; } catch (e) { /* keeps the channel */ } return g0.apply(this, arguments); };
      if (typeof BackNav === 'object' && typeof BackNav.prevScreen === 'function') {
        var ps0 = BackNav.prevScreen;
        BackNav.prevScreen = function () { if (inCh()) { allCh(); return true; } return ps0.apply(this, arguments); };
      }
      // TVs: with nothing open, the remote's Back goes Home (back() or the first menu item); on a channel page it means All channels
      var calm = function () {
        return ok(function () {
          if (typeof ExitAsk !== 'undefined' && ExitAsk.busy) return !ExitAsk.el && !ExitAsk.busy();
          return q('#player').hidden && !document.body.classList.contains('layer-open') && !document.documentElement.classList.contains('ezb-menu-open');
        }, false);
      };
      var bk0 = back;
      back = function () { if (isTv() && inCh() && calm()) { allCh(); return; } return bk0.apply(this, arguments); };
      document.addEventListener('click', function (e) {
        if (!isTv() || !inCh()) return;
        var h = q('#tabs .tab'); if (!h || e.target !== h) return;
        var a = document.activeElement; if (a && a !== document.body && !q('#view-yth').contains(a)) return;
        e.preventDefault(); e.stopImmediatePropagation(); allCh();
      }, true);
    }
  } catch (e) { /* Back as before */ }

  /* 8. Search for a service name ("twitch", "kick", "youtube", "telegram") puts its "Add … to your Home" command first;
        on TVs, "Add to Home" for Twitch or Kick scrolls Live TV to the Live streams it opens. */
  try {
    var SVC = /^(youtube|twitch|kick|telegram)$/;
    var pr0 = palRender;
    palRender = function () {
      try {
        var t = String((PAL && PAL.q) || (q('#palInput') || {}).value || '').trim().toLowerCase();
        if (SVC.test(t) && Array.isArray(PAL.items)) {
          var re = new RegExp('^(Add ' + t + ' to your Home|' + t + '\\b)', 'i');
          var add = new RegExp('^Add ' + t + ' to your Home', 'i');
          var top = PAL.items.filter(function (it) { return it.group === 'Commands' && re.test(it.label || ''); });
          top = top.filter(function (it) { return add.test(it.label); }).concat(top.filter(function (it) { return !add.test(it.label); }));
          if (top.length && PAL.items.indexOf(top[0]) > 0) {
            var sel = PAL.items[PAL.sel];
            PAL.items = top.concat(PAL.items.filter(function (it) { return top.indexOf(it) < 0; }));
            PAL.items.forEach(function (it, i) { it.i = i; });
            PAL.sel = sel && sel.i !== undefined && PAL.sel > 0 ? PAL.items.indexOf(sel) : 0;
          }
        }
      } catch (e) { /* the order as composed */ }
      return pr0.apply(this, arguments);
    };
  } catch (e) { /* search order as before */ }
  try {
    if (F && typeof F.goTo === 'function') {
      var gt0 = F.goTo;
      F.goTo = function (k) {
        var r = gt0.apply(this, arguments);
        if (isTv() && (k === 'stTwitch' || k === 'stKick')) {
          var n = 0, t = setInterval(function () {
            n++;
            var b = q('#lhHub [data-sttab]');
            var on = b && (b.classList.contains('on') || b.getAttribute('aria-selected') === 'true' || b.getAttribute('aria-pressed') === 'true');
            if (on || n > 50) {
              clearInterval(t);
              if (b) setTimeout(function () { ok(function () { var sec = b.closest('.lh-sw') || b; var y = sec.getBoundingClientRect().top + window.scrollY - 16; window.scrollTo(0, Math.max(0, y)); }); }, 350);
            }
          }, 150);
        }
        return r;
      };
    }
  } catch (e) { /* Live TV as before */ }

  /* 10. Watch party guest: when the host's video comes back after the guest closed it, it opens at the host's spot, and the
         chat says "The host opened …" only once per video. */
  try {
    var said = '', tries10 = 0;
    var hookParty = function () {
      var YP = window.MkYouTubeParty;
      if (!YP || typeof YP.take !== 'function' || !W || typeof Party === 'undefined') { if (++tries10 < 80) setTimeout(hookParty, 750); return; }
      if (YP._yf) return; YP._yf = true;
      var tk0 = YP.take;
      YP.take = function (m, from) {
        var valid = false, was = false;
        try {
          valid = !!(m && !m.off && from === Party.hostId && /^[\w-]{11}$/.test(String(m.v || '')) && typeof m.pos === 'number' && isFinite(m.pos));
          if (m && m.off && from === Party.hostId) said = '';
          if (valid) {
            was = !!(W.i && W.i.yt === m.v && !q('#trailer').hidden);
            // already announced: the original then sees a known video and adds no second line
            if (said === m.v && (!YP.lead || YP.lead.v !== m.v)) YP.lead = { v: m.v, pos: m.pos, on: !!m.on, rate: m.rate || 1, at: m.at, got: Date.now() };
          }
        } catch (e) { valid = false; }
        var r = tk0.apply(this, arguments);
        try {
          if (valid && !ok(function () { return Seats.kids(); }, false)) {
            said = String(m.v);
            // opening the video closes the old one first, which dropped the lead: keep it, and follow the host from the start
            if (!YP.lead) YP.lead = { v: m.v, pos: m.pos, on: !!m.on, rate: m.rate || 1, at: m.at, got: Date.now() };
            if (!was && W.i && W.i.yt === m.v) { W.seeked = true; setTimeout(function () { ok(function () { W.marks(); }); }, 2000); clearTimeout(YP.syncT); YP.sync(0);
              var k = 0, fast = setInterval(function () { k++; var y = ok(function () { return W.yt(); }, null); if (y && y.seekTo && y.getCurrentTime) { clearInterval(fast); ok(function () { YP.sync(0); }); } else if (k > 200) clearInterval(fast); }, 50); }
          }
        } catch (e) { /* the next host message corrects the spot */ }
        return r;
      };
    };
    hookParty();
  } catch (e) { /* party as before */ }
})();
