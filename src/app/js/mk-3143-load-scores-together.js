
(function () {
  'use strict';
  var flag = function (k) { try { return localStorage.getItem(k) === '1'; } catch (e) { return false; } };
  var de = document.documentElement;
  // page classes are added only once the page has been read: a class change on <html> in the same moment the
  // start-up rule (html.mk-parsing ... content-visibility:hidden) is lifted left Chromium showing a blank page
  var mark = function (c) {
    var go = function () { setTimeout(function () { de.classList.add(c); }, 0); };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', go); else go();
  };
  var later = []; // showHero additions, installed once as the outermost wrapper

  /* ---------- A. scores together ---------- */
  (function () {
    if (flag('mkc:ratePopOff') || typeof RateBadges !== 'object' || !RateBadges || typeof Premiere !== 'object' || !Premiere || typeof Premiere.scores !== 'function') return;
    var RB = RateBadges, KEY = 'mkc:rb1', TTL = 3 * 864e5, MAX = 400, disk = null, mem = {}, saveT = 0;
    var idOf = function (m) { var id = String((m && (m.imdb_id || m.id)) || '').split(':')[0]; return /^tt\d+$/.test(id) ? id + ':' + (m.type || '') : null; };
    var sig = function () { // which keys asked: an answer from before a key was added is not used
      var K = {}, t = '', k = '';
      try { K = Keys.get() || {}; } catch (e) { K = {}; }
      try { t = TMDB.key() ? 't' : ''; } catch (e) { t = ''; }
      try { k = Trakt.cfg().clientId ? 'k' : ''; } catch (e) { k = ''; }
      return (K.mdblist ? 'm' : '') + (K.omdb ? 'o' : '') + t + k;
    };
    var load = function () {
      if (disk) return disk; disk = {};
      try { var o = JSON.parse(localStorage.getItem(KEY) || '{}'), now = Date.now(); for (var k in o) if (o[k] && now - o[k][0] < TTL) disk[k] = o[k]; } catch (e) { /* none yet */ }
      return disk;
    };
    var save = function () {
      clearTimeout(saveT);
      saveT = setTimeout(function () {
        try { var ks = Object.keys(disk); ks.sort(function (a, b) { return disk[a][0] - disk[b][0]; }); while (ks.length > MAX) delete disk[ks.shift()]; localStorage.setItem(KEY, JSON.stringify(disk)); } catch (e) { /* storage full or off */ }
      }, 1500);
    };
    // the scores for a title right now, without waiting: an object, or null when they are not known yet
    RB.peek = function (m) {
      if (!this.on()) return {};
      var k = idOf(m); if (!k) return {};
      if (mem[k]) return mem[k];
      var d = load()[k]; return d && d[2] === sig() ? d[1] : null;
    };
    var get0 = RB.get;
    RB.get = function (m) {
      var k = this.on() && idOf(m);
      if (k && !this.cache.has(k)) { var d = load()[k]; if (d && d[2] === sig()) { mem[k] = d[1]; this.cache.set(k, Promise.resolve(d[1])); } }
      var had = k && this.cache.has(k), self = this, p = get0.apply(this, arguments);
      if (k && !had) {
        var s0 = sig();
        p.then(function (o) { if (!o || !self.cache.has(k)) return; mem[k] = o; load()[k] = [Date.now(), o, s0]; save(); }, function () { /* asked again next time */ });
      }
      return p;
    };
    var span = function (k, v) { var n = k === 'imdb' ? 'IMDb' : RB.NAME[k]; return '<span class="pv-rate" title="' + esc(n) + '"><img src="rate/' + k + '.svg" alt="' + esc(n) + '">' + esc(String(v)) + '</span>'; };
    var sc0 = Premiere.scores;
    Premiere.scores = function (m, box) {
      if (!box || !m) return sc0.apply(this, arguments);
      var o = null; try { o = RB.peek(m); } catch (e) { o = null; }
      if (o) { // known: everything in one go
        box._sc = (box._sc || 0) + 1; box.classList.remove('mk-rt-hold'); box.classList.remove('mk-rt-late');
        var out = []; if (m.imdbRating) out.push(span('imdb', m.imdbRating));
        RB.ORDER.forEach(function (k) { if (o[k]) out.push(span(k, o[k])); });
        box.innerHTML = out.join('');
        return Promise.resolve();
      }
      // not known yet: the line waits (at most 0.9 s) and fades in whole; anything later than that fades in on its own
      box.classList.remove('mk-rt-late'); box.classList.add('mk-rt-hold');
      var r = sc0.apply(this, arguments), tok = box._sc;
      var late = function () {
        if (box._sc !== tok) return;
        for (var i = 0; i < box.children.length; i++) box.children[i].setAttribute('data-rt-old', '');
        box.classList.add('mk-rt-late'); box.classList.remove('mk-rt-hold');
      };
      var t = setTimeout(late, document.documentElement.classList.contains('mk-ph') ? 2500 : 900);
      var done = function () { if (box._sc !== tok) return; clearTimeout(t); box.classList.remove('mk-rt-hold'); };
      Promise.resolve(r).then(done, done);
      return r;
    };
    // the next two banner titles are asked while this one shows
    later.push(function () {
      setTimeout(function () {
        try {
          if (!RB.on() || !S.hero || S.hero.length < 2) return;
          for (var d = 1; d <= 2; d++) { var x = S.hero[(S.heroIdx + d) % S.hero.length]; if (x && RB.peek(x) === null) RB.get(x).catch(function () {}); }
        } catch (e) { /* optional */ }
      }, 1200);
    });
    mark('mk-rt');
  })();

  /* ---------- B. the banner is never black ---------- */
  (function () {
    if (flag('mkc:heroLoOff') || typeof metaBg !== 'function' || !document.getElementById('heroBg')) return;
    var small = function (u) {
      u = String(u || '');
      if (/image\.tmdb\.org\/t\/p\//.test(u)) return u.replace(/\/t\/p\/[a-z0-9]+\//, '/t/p/w300/');
      if (/images\.metahub\.space\/background\//.test(u)) return u.replace(/\/background\/[a-z]+\//, '/background/small/').replace('//images.metahub.space/', '//live.metahub.space/');
      return '';
    };
    // pictures fetched ahead: url -> 1 ready, 2 loading
    var ready = {}, nReady = 0;
    var pre = function (u) {
      if (!u || /^data:/.test(u) || ready[u]) return;
      if (nReady > 60) { ready = {}; nReady = 0; }
      ready[u] = 2; nReady++;
      var im = new Image(), ok = function () { ready[u] = 1; };
      im.decoding = 'async'; try { im.referrerPolicy = 'no-referrer'; } catch (e) { /* old */ }
      im.onload = function () { if (im.decode) im.decode().then(ok, ok); else ok(); };
      im.onerror = ok; // a picture that fails must not hold the banner
      im.src = u;
    };
    var smalls = {}, smallN = []; // the next banners' small copies, held so they stay ready
    var cover = function () {
      var bg = document.getElementById('heroBg'), img = bg && bg.lastElementChild;
      if (!img || img.tagName !== 'IMG' || img.classList.contains('mk-hlo')) return;
      var u = img.currentSrc || img.src || ''; if (img.complete && img.naturalWidth) { ready[u] = 1; return; }
      var lo = small(u); if (!lo) return;
      img.classList.add('mk-hlo');
      var sharp = false, off = function () { sharp = true; ready[u] = 1; img.style.backgroundImage = ''; img.classList.remove('mk-hlo'); };
      var pos = function () { try { img.style.backgroundPosition = getComputedStyle(img).objectPosition || 'center top'; } catch (e) { /* default */ } };
      // fetched first in line as a plain picture request, the same kind the CSS background makes, so it is downloaded
      // once (a CORS request, as the framing code makes, is kept apart by the browser and would be fetched again)
      var sm = new Image(); sm.decoding = 'async'; try { sm.referrerPolicy = 'no-referrer'; sm.fetchPriority = 'high'; } catch (e) { /* old */ }
      sm.onload = function () { if (sharp || !img.isConnected) return; img.style.backgroundImage = 'url("' + lo.replace(/["\\]/g, '') + '")'; pos(); requestAnimationFrame(pos); };
      sm.src = lo;
      img.addEventListener('load', function () { if (img.decode) img.decode().then(off, off); else off(); }, { once: true }); // a sharp picture that fails keeps the small one
    };
    later.push(function () {
      cover();
      // the next picture is fetched while this one shows (not with Data Saver on)
      var nx1 = function () {
        try {
          var c = navigator.connection; if (c && c.saveData) return;
          if (!S.hero || S.hero.length < 2) return;
          var x = S.hero[(S.heroIdx + 1) % S.hero.length], u = x && metaBg(x), lo = small(u);
          // its small copy first (kept, so the next banner has it at once even if the sharp one is still on its way)
          if (lo && !smalls[lo]) { var sm = new Image(); sm.decoding = 'async'; try { sm.referrerPolicy = 'no-referrer'; } catch (e) { /* old */ } sm.src = lo; smalls[lo] = sm; smallN.push(lo); if (smallN.length > 6) delete smalls[smallN.shift()]; }
          pre(u);
        } catch (e) { /* optional */ }
      };
      /*mk-321-fb*/ if (window.MkRow1 && !MkRow1.ok('nextPicLate')) MkRow1.then(function () { setTimeout(nx1, 300); }); else setTimeout(nx1, 1500);
    });
    // moving on by itself waits until the next picture is in (at most 6 s more); a swipe or a click never waits
    if (typeof nextHero === 'function') {
      var nh0 = nextHero, since = 0;
      nextHero = function () {
        try {
          var b = document.body.classList, n = S.hero ? S.hero.length : 0;
          if (n > 1 && !S.heroAway && S.view === 'home' && !document.hidden && CFG.banner !== 'off' && !b.contains('layer-open') && !b.contains('saver-on') && scrollY <= innerHeight) {
            var x = S.hero[(S.heroIdx + 1) % n], u = x && metaBg(x);
            if (u && !/^data:/.test(u) && ready[u] !== 1) {
              if (!since) since = Date.now();
              if (Date.now() - since < 6000) { pre(u); clearTimeout(S.heroTimer); S.heroTimer = setTimeout(nextHero, 400); return; }
            }
          }
        } catch (e) { /* move on as before */ }
        since = 0;
        return nh0.apply(this, arguments);
      };
    }
    mark('mk-hlo');
    try { cover(); } catch (e) { /* banner not drawn yet */ }
  })();

  // Guard: Chromium can keep a part of the page hidden by the start-up rule after that rule is gone (seen in tests as a
  // fully black Home). Once the page is read, anything still hidden without a reason is drawn again.
  (function () {
    var fix = function () {
      if (de.classList.contains('mk-parsing') || de.classList.contains('mk-pl-cover')) return;
      var k = document.body ? document.body.children : [];
      for (var i = 0; i < k.length; i++) {
        var e = k[i]; if (e.tagName === 'SCRIPT' || e.tagName === 'STYLE') continue;
        var cv = ''; try { cv = getComputedStyle(e).contentVisibility; } catch (x) { cv = ''; }
        if (cv !== 'hidden') continue;
        e.style.contentVisibility = 'visible'; void e.offsetHeight; e.style.contentVisibility = '';
        /*mk-3146-unstick*/ var still = ''; try { still = getComputedStyle(e).contentVisibility; } catch (x) { still = ''; }
        var reOff = false; try { reOff = localStorage.getItem('mkc:cvReattachOff') === '1'; } catch (x) { reOff = false; }
        if (still === 'hidden' && !reOff && e.parentNode) {
          // the browser froze this element's style: out of the page and straight back in makes it work it out again
          var ae = document.activeElement, nx = e.nextSibling, pa = e.parentNode;
          pa.removeChild(e); pa.insertBefore(e, nx);
          try { if (ae && ae !== document.body && ae.isConnected && document.activeElement !== ae) ae.focus({ preventScroll: true }); } catch (x) { /* focus stays */ }
          window.__mkCvRe = (window.__mkCvRe || 0) + 1;
          try { if (typeof Usage === 'object' && Usage.add) Usage.add('feat', 'diag:cv_reattach'); } catch (x) { /* counts are optional */ }
        }
        window.__mkCvFix = (window.__mkCvFix || 0) + 1;
        try { if (typeof Usage === 'object' && Usage.add) Usage.add('feat', 'diag:cv_stuck'); } catch (x) { /* counts are optional */ }
      }
    };
    var run = function () { [0, 400, 1500, 4000, 8000, 15000].forEach(function (t) { setTimeout(function () { requestAnimationFrame(fix); }, t); }); };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', run); else run();
  })();

  if (later.length && typeof showHero === 'function') {
    var sh = showHero;
    showHero = function () {
      var r = sh.apply(this, arguments);
      for (var i = 0; i < later.length; i++) { try { later[i](); } catch (e) { /* optional */ } }
      return r;
    };
  }
})();
