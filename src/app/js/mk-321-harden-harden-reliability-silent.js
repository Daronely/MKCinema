
/* 3.21 harden (reliability, silent): connects the in-place edits of patches/3.21-harden (see its README).
   - feature checks wake on events (screen change, setting, party, player closed, page shown) instead of timers
   - Home: when every addon row failed, it says so with Try again (mkc:homeRescueOff=1)
   - Search again and the connection coming back clear the addon breaker (mkc:breakerOff=1)
   - two tabs: the watchlist and progress saved in one tab are picked up by the other (mkc:tabSyncOff=1)
   - parts of the app that failed to load: one quiet reload, else a message, and Live TV says so (mkc:lzHealOff=1)
   - Telegram lets go of its connection 60 s after its screens are left (mkc:tgIdleOff=1)
   - the service worker's rollback switch (mkc:swKeepOff=1)
   Every change at once: localStorage mkc:hardenOff=1. */
(function () {
  'use strict';
  if (typeof MkHz === 'undefined') return;
  var H = MkHz, D = document;
  var ok = function (f, d) { try { return f(); } catch (e) { return d; } };
  var $q = function (s, r) { return (r || D).querySelector(s); };
  var L = function (s) { return ok(function () { return typeof I18N !== 'undefined' && I18N.t ? I18N.t(s) : s; }, s) || s; };
  var h = function (s) { return ok(function () { return esc(s); }, String(s)); };
  var brkClear = function () { ok(function () { if (StremioEngine.brk) StremioEngine.brk.clear(); }); };

  /* 1. the events that wake feature checks */
  if (typeof go === 'function') { var g0 = go; go = function () { var r = g0.apply(this, arguments); H.wake(); return r; }; }
  ok(function () { CFG_HOOKS.push(function () { H.wake(); }); });
  D.addEventListener('visibilitychange', function () { if (!D.hidden) H.wake(); });
  if (typeof Party !== 'undefined') ['join', 'leave'].forEach(function (k) {
    var f = Party[k]; if (typeof f !== 'function') return;
    Party[k] = function () { var r = f.apply(this, arguments); H.wake(); Promise.resolve(r).then(function () { H.wake(); }, function () { H.wake(); }); return r; };
  });
  if (typeof closePlayer === 'function') { var cp0 = closePlayer; closePlayer = function () { var r = cp0.apply(this, arguments); setTimeout(H.wake, 0); return r; }; }
  var wrapW = function (o, keys) { if (!o || o.__h321) return; o.__h321 = 1; keys.forEach(function (k) { var f = o[k]; if (typeof f === 'function') o[k] = function () { var r = f.apply(this, arguments); setTimeout(H.wake, 0); return r; }; }); };
  var wrapFeat = function () { ok(function () { wrapW(window.MkYouTubeHub && MkYouTubeHub.W, ['open', 'close']); }); ok(function () { wrapW(window.MkStreamers && MkStreamers.Player, ['open', 'close']); }); };
  wrapFeat();

  /* 2. Home: feature rows check after each draw; a Home with every addon row failed says so (h321 H1) */
  var autoTried = false;
  var rescue = function (t0) {
    if (H.off('homeRescue')) return;
    var rows = $q('#homeRows'); if (!rows) return; var n = 0;
    var look = function () {
      if (!rows.isConnected || $q('.mk-rescue', rows)) return;
      var secs = rows.querySelectorAll('section[data-rk^="cat:"]'), wait = false;
      for (var i = 0; i < secs.length; i++) { if (secs[i].querySelector('.rail > :not(.skeleton)')) return; if (secs[i].querySelector('.rail > .skeleton')) wait = true; }
      if (wait && ++n < 30) { setTimeout(look, 2000); return; }
      if (!(StremioEngine.catFail > t0)) return; // nothing failed: no catalogs, or only empty ones
      var box = D.createElement('div'); box.className = 'empty-state mk-rescue';
      box.innerHTML = '<i data-lucide="cloud-off"></i><h3>' + h(L('Your catalogs are not answering')) + '</h3><p>' + h(L(navigator.onLine === false ? 'This device is offline. Home fills in when the connection is back.' : 'The addon servers did not answer in time. Your library, Continue watching and Search still work.')) + '</p><button class="btn btn-prime" type="button" data-nav>' + h(L('Try again')) + '</button>';
      var done = false, again = function () {
        if (done) return; done = true; removeEventListener('online', again); brkClear(); ok(function () { engine.clearCache(); });
        if (ok(function () { return S.view === 'home'; }, false)) renderHome(); else box.remove();
      };
      box.querySelector('button').addEventListener('click', again); addEventListener('online', again);
      if (!autoTried) { autoTried = true; setTimeout(function () { if (!D.hidden && box.isConnected) again(); }, 45000); }
      rows.appendChild(box); ok(function () { icons(); });
      ok(function () { Health.add('err:home_blank', 1); });
    };
    look();
  };
  if (typeof renderHome === 'function') {
    var rh = renderHome;
    renderHome = function () {
      var t0 = Date.now(), p = rh.apply(this, arguments);
      H.homeDrawn();
      if (p !== undefined) Promise.resolve(p).then(function () { H.homeDrawn(); rescue(t0); }, function () { rescue(t0); });
      return p;
    };
    ok(function () { window.renderHome = renderHome; });
  }

  /* 3. the addon breaker (h321 H5) opens again on Search again and when the connection comes back */
  if (window.MkAgain && typeof MkAgain.run === 'function') { var ar = MkAgain.run; MkAgain.run = function () { brkClear(); return ar.apply(this, arguments); }; }
  addEventListener('online', brkClear);

  /* 4. two tabs (h321 H10): a save in the other tab updates this one, so this tab's next save cannot undo it */
  if (!H.off('tabSync')) addEventListener('storage', function (e) {
    if (!e.key || (e.storageArea && e.storageArea !== localStorage)) return;
    ok(function () {
      if (e.key === Store.key('watchlist')) S.watchlist = Store.get('watchlist', []).filter(function (m) { return m && typeof m === 'object' && m.id; });
      else if (e.key === Store.key('progress')) S.progress = Store.get('progress', {});
    });
  });

  /* 5. the service worker cannot read localStorage: its rollback (h321 H3) is an empty cache it looks for */
  var idle = window.requestIdleCallback || function (f) { return setTimeout(f, 1500); };
  idle(function () {
    ok(function () {
      if (!window.caches) return;
      if (H.off('swKeep')) caches.open('mkc-swkeep-off').catch(function () {});
      else caches.has('mkc-swkeep-off').then(function (y) { if (y) return caches.delete('mkc-swkeep-off'); }).catch(function () {});
    });
  });

  /* 6. a part of the app that failed to load (lz/ file): one quiet reload from the newest copy, else a message (h321 H7) */
  var LZTV = /(?:^|\/)(?:mkc-livetv|mk-37|mk-38|mk-385|mkc-record|mkc-xtream|mkc-stalker|mk-296-sports)\./;
  var lzBad = function () { var z = window.MkLz; return z && z.done && z.failed && z.failed.length ? z.failed : null; };
  var reload = function () { var r = function () { location.reload(); }, p = ok(function () { return Updater.swFetch(4000); }, null); if (p && p.then) p.then(r, r); else r(); };
  var tvNote = function () {
    var b = lzBad(); if (!b || !b.some(function (x) { return LZTV.test(x); }) || H.off('lzHeal')) return;
    var v = $q('#view-tv'); if (!v || $q('.mk-lzmiss', v)) return;
    v.insertAdjacentHTML('afterbegin', '<div class="empty-state mk-lzmiss" role="status"><i data-lucide="cloud-off"></i><h3>' + h(L('Part of Live TV did not load')) + '</h3><p>' + h(L('Your channels still play. Reload MKCinema to get the rest back.')) + '</p><button class="btn btn-prime" type="button" data-nav>' + h(L('Reload')) + '</button></div>');
    var bt = $q('.mk-lzmiss button', v); if (bt) bt.addEventListener('click', reload); ok(function () { icons(); });
  };
  if (typeof renderTV === 'function') {
    var rtv = renderTV;
    renderTV = function () { var r = rtv.apply(this, arguments); tvNote(); if (r !== undefined) Promise.resolve(r).then(tvNote, tvNote); return r; };
  }
  var heal = function () {
    var bad = lzBad(); if (!bad || H.off('lzHeal')) return;
    if (navigator.onLine === false) { addEventListener('online', function on1() { removeEventListener('online', on1); heal(); }); return; }
    var tried = ok(function () { return sessionStorage.getItem('mkc:lzHeal') === '1'; }, true);
    var quiet = ok(function () { return D.visibilityState === 'visible' && $q('#player').hidden && S.view === 'home' && performance.now() < 120000; }, false);
    ok(function () { Health.add('err:lazy_heal', 1); });
    if (!tried && quiet) { ok(function () { sessionStorage.setItem('mkc:lzHeal', '1'); }); reload(); return; }
    if (!H.lzSaid) { H.lzSaid = 1; ok(function () { toast(L('Part of MKCinema didn’t load. Reload the app to get it back.'), 'err', 8000, 'lz-heal'); }); }
    if (ok(function () { return S.view === 'tv'; }, false)) tvNote();
  };

  /* 7. Telegram: 60 s after its screens are left (no Telegram video playing, no Telegram row on the Home in view) the
     connection closes and its memory (pictures, video parts) goes; it reconnects when Telegram is opened again (h321 F3) */
  var TGm = window.MkTelegram;
  if (TGm && TGm.T && TGm.Play && !H.off('tgIdle')) {
    var tgT = 0;
    var tgBusy = function () {
      return ok(function () { return S.view === 'tgv'; }, false) || !!TGm.Play.cur || ok(function () { return !!(P.stream && P.stream._tg); }, false)
        || ok(function () { return S.view === 'home' && !!$q('#homeRows section[data-rk="tg"]'); }, false);
    };
    var tgIdle = function () {
      tgT = 0; var T = TGm.T;
      if (!T.client || !T.me || tgBusy()) return;
      ok(function () { TGm.Row.reset(); TGm.Row.mem = null; });
      Promise.resolve(ok(function () { return T.drop(); })).catch(function () {});
    };
    H.ev(function () {
      var T = TGm.T, live = !!(T.client && T.me);
      if (!live || tgBusy()) { if (tgT) { clearTimeout(tgT); tgT = 0; } return; }
      if (!tgT) tgT = setTimeout(tgIdle, 60000);
    });
  }

  /* 8. first wake, and again when the parts loaded after Home are in */
  if (D.readyState === 'loading') D.addEventListener('DOMContentLoaded', function () { H.wake(); }); else H.wake();
  addEventListener('mkc:lazy', function () { wrapFeat(); H.wake(); setTimeout(heal, 0); });
})();
