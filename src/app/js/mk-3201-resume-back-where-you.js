
/* 3.20.1 back where you were. Android can drop the page while MKCinema is in the background, or end the app for
   memory; the page used to start over on Home. A small note of the screen (section, its scroll, the open title with
   its season, the Settings section, the Live TV list) is kept in mkc:resumeAt when the page is hidden, and every 30 s.
   A start within 10 minutes of it (30 with the app's ?rebuilt=1) reopens that screen under the boot cover. No typed
   text, account data or stream address is kept; a film that was playing comes back as its title page, on Play.
   Rollback: localStorage mkc:resumeOff=1 */
(function () {
  'use strict';
  var K = 'mkc:resumeAt', R = window.MkResume || null, busy = !!R;
  var VIEWS = ['home', 'movie', 'series', 'tv', 'library', 'studio', 'calendar', 'anime', 'sports', 'music', 'browse', 'explore'];
  var off = function () { try { return localStorage.getItem('mkc:resumeOff') === '1'; } catch (e) { return true; } };
  var hid = function (id) { var e = document.getElementById(id); return !e || e.hidden; };
  var okId = function (x) { return typeof x === 'string' && /^[\w:.%+-]{1,160}$/.test(x); };
  var pic = function (u) { return typeof u === 'string' && /^https:\/\//.test(u) && u.length < 600 ? u : undefined; };
  var tv = function () { return typeof IS_TV !== 'undefined' && IS_TV; };

  function note() {
    if (typeof S === 'undefined' || !S.booted || window.__mkHelper) return null;
    var de = document.documentElement; if (de.classList.contains('seat-gate') || de.classList.contains('booting')) return null;
    var r = { v: 1, t: Date.now(), seat: '', view: S.view, y: Math.round(window.pageYOffset || 0) };
    try { r.seat = localStorage.getItem('mkc:seat') || ''; } catch (e) { /* none */ }
    if (VIEWS.indexOf(r.view) < 0) { r.view = 'home'; r.y = 0; }
    var m = null, playing = !hid('player');
    if (playing) { if (typeof P !== 'undefined' && P.ctx && P.ctx.meta && (P.ctx.meta.type === 'movie' || P.ctx.meta.type === 'series')) m = P.ctx.meta; }
    else if (!hid('detail') && typeof D !== 'undefined' && D.meta) m = D.meta;
    if (m && okId(m.id) && okId(m.type)) {
      var t = { id: m.id, type: m.type, name: typeof m.name === 'string' ? m.name.slice(0, 200) : undefined, poster: pic(m.poster), background: pic(m.background), logo: pic(m.logo) };
      if (playing) t.play = 1;
      else {
        var el = document.getElementById('detail'); t.sy = el ? Math.round(el.scrollTop) : 0;
        if (m.type === 'series' && D.season != null && isFinite(D.season)) t.season = Number(D.season);
        try { if (!hid('epSheet') && D.video) { var vid = videoIdFor(D.meta, D.video); if (okId(vid)) t.ep = vid; } } catch (e) { /* season only */ }
      }
      r.title = t;
    } else if (!playing && !hid('settings') && typeof setSection === 'string' && okId(setSection)) {
      r.set = { sec: setSection, list: typeof setPhoneHome !== 'undefined' && setPhoneHome ? 1 : 0 };
    }
    if (r.view === 'tv' && typeof S.tvFilter === 'string' && /^iptv:[\w.-]{1,80}$/.test(S.tvFilter)) r.tv = S.tvFilter;
    return r;
  }
  function save() {
    if (busy) return;
    try { if (off()) { localStorage.removeItem(K); return; } var r = note(); if (r) localStorage.setItem(K, JSON.stringify(r)); } catch (e) { /* storage full or off */ }
  }
  document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'hidden') save(); });
  addEventListener('pagehide', save);
  setInterval(function () { if (document.visibilityState === 'visible') save(); }, 30000);
  window.MkResumeSave = save;

  if (!R) return;
  var touched = false;
  ['keydown', 'pointerdown', 'touchstart', 'wheel'].forEach(function (k) { addEventListener(k, function () { touched = true; }, { capture: true, passive: true, once: true }); });
  function finish(ok) { R.state = ok ? 'ready' : 'fail'; busy = false; }
  // the section's own rows load a moment later: scroll back as they arrive, until the person moves
  function scrollBack(y, then) {
    var t0 = Date.now();
    (function step() {
      if (touched || S.view !== R.view) return then && then();
      window.scrollTo(0, y);
      if (Math.abs((window.pageYOffset || 0) - y) < 4 || Date.now() - t0 > 4000) return then && then();
      setTimeout(step, 150);
    })();
  }
  function settle() { if (tv() && typeof Nav !== 'undefined') try { Nav.settle(); } catch (e) { /* focus stays */ } }
  function title(t) {
    var meta = null, wait = new Promise(function (res) { setTimeout(function () { res(null); }, 8000); });
    return Promise.race([Promise.resolve().then(function () { return engine.fetchMeta(t.type, t.id); }), wait]).then(function (m) { meta = m; }, function () { meta = null; }).then(function () {
      if (!meta || typeof meta !== 'object' || touched || !hid('detail') || !hid('player')) return false;
      var seed = { id: t.id, type: t.type }; ['name', 'poster', 'background', 'logo'].forEach(function (k) { if (t[k]) seed[k] = t[k]; });
      for (var k in meta) if (Object.prototype.hasOwnProperty.call(meta, k)) seed[k] = meta[k];
      seed.id = t.id; seed.type = meta.type || t.type;
      // openDetail asks for the same details again: answer once from here (no second wait, no error card)
      var fm = engine.fetchMeta, used = false;
      var mine = function (ty, id) { if (!used && id === t.id) { used = true; return Promise.resolve(meta); } return fm.apply(this, arguments); };
      engine.fetchMeta = mine; setTimeout(function () { if (engine.fetchMeta === mine) engine.fetchMeta = fm; }, 3000);
      var p; try { p = openDetail(seed, t.ep ? { videoId: t.ep } : {}); } catch (e) { p = null; }
      if (used && engine.fetchMeta === mine) engine.fetchMeta = fm;
      if (hid('detail')) return false;
      return Promise.resolve(p).then(function () {
        if (engine.fetchMeta === mine) engine.fetchMeta = fm;
        if (hid('detail') || !D.meta || D.meta.id !== t.id) return true;
        try { if (t.season != null && !t.ep && D.meta.type === 'series' && Number(D.season) !== t.season && seasonsOf(D.meta).some(function (x) { return Number(x[0]) === t.season; })) Seasons.pick(t.season); } catch (e) { /* first season */ }
        var el = document.getElementById('detail');
        if (tv() || t.play) {
          var go = function () { var b = document.getElementById('dSmart'); if (b && !touched && !hid('detail') && hid('epSheet')) { try { Nav.focus(b, true); } catch (e) { b.focus(); } } };
          if (tv()) { go(); setTimeout(go, 400); setTimeout(go, 1300); } else if (el) el.scrollTop = 0;
        } else if (t.sy > 0 && el) {
          var t0 = Date.now(); (function sy() { if (touched || hid('detail')) return; el.scrollTop = t.sy; if (Math.abs(el.scrollTop - t.sy) > 4 && Date.now() - t0 < 3000) setTimeout(sy, 150); })();
        }
        return true;
      }, function () { return !hid('detail'); });
    });
  }
  function run() {
    var r = R, t0 = Date.now();
    // no walkthrough step opens by itself on this start (one the person asks for still opens)
    var ot = window.openTour;
    if (typeof ot === 'function') { var quiet = function () { if (!touched && Date.now() - t0 < 120000) return; return ot.apply(this, arguments); }; quiet._ds = ot._ds; window.openTour = quiet; }
    try {
      if (r.view === 'tv' && r.tv) S.tvFilter = r.tv;
      if (r.view && r.view !== S.view && VIEWS.indexOf(r.view) >= 0) go(r.view);
      else if (r.view === 'tv' && S.view === 'tv' && r.tv && typeof renderTV === 'function') renderTV();
    } catch (e) { /* stays where boot put it */ }
    if (r.y > 0 && S.view === r.view) scrollBack(r.y, r.title || r.set ? null : settle);
    if (r.title && okId(r.title.id)) {
      title(r.title).then(function (ok) { finish(true); if (!ok) settle(); }, function () { finish(true); });
      // the title page is on screen (with what was kept) as soon as openDetail draws it: the cover can go
      var iv = setInterval(function () { if (!hid('detail') || R.state !== 'wait') { clearInterval(iv); if (R.state === 'wait') R.state = 'ready'; } }, 50);
      return;
    }
    if (r.set && typeof openSettings === 'function') {
      try {
        var lock = window.MkSetLock && MkSetLock.on() && typeof SEAT !== 'undefined' && (SEAT || '') !== '';
        var known = typeof SECTIONS !== 'undefined' && SECTIONS.some(function (x) { return x.id === r.set.sec; });
        if (!lock && known && hid('settings')) { if (r.set.list && typeof SET_PHONE !== 'undefined' && SET_PHONE.matches) openSettings(); else openSettings(r.set.sec); }
      } catch (e) { /* Home */ }
    }
    finish(true);
  }
  var n = 0, iv = setInterval(function () {
    n++;
    var ready = typeof S !== 'undefined' && S.booted && document.readyState !== 'loading' && !document.documentElement.classList.contains('seat-gate');
    if (!ready && n < 400) return;
    clearInterval(iv);
    if (!ready || off()) { finish(false); return; }
    run();
  }, 50);
})();
