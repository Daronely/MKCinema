
/* 3.20.1 live party polish (silent, web only): streams, watch party, Telegram, runner and 120 Hz fixes.
   Rollback: localStorage mkc:lpFixOff=1. Every fix wraps the app's own objects and falls back to the old behaviour on error. */
(function () {
  'use strict';
  try { if (localStorage.getItem('mkc:lpFixOff') === '1') { document.documentElement.classList.add('mk-lpoff'); return; } } catch (e) { /* storage off: run */ }
  var D = document, $1 = function (s, r) { return (r || D).querySelector(s); };
  var TV = (function () { try { return !!IS_TV; } catch (e) { return false; } })();
  var ok = function (f, d) { try { return f(); } catch (e) { return d; } };
  var shown = function (id) { var e = D.getElementById(id); return !!(e && !e.hidden); };
  // run fn once the global named by test() exists (some parts load later, on first use)
  var when = function (test, fn) { var n = 0; var t = function () { if (ok(test, false)) { ok(fn); return; } if (++n < 2400) setTimeout(t, 750); }; t(); };

  /* 1. The phone remote's Back closes a live stream or Peak Cinema's message box on the TV, like the TV remote does,
        instead of switching the page under it to Home. */
  ok(function () {
    if (typeof Remote === 'undefined' || !Remote.layerOpen || Remote.__lp) return; Remote.__lp = 1;
    var lo = Remote.layerOpen;
    Remote.layerOpen = function () {
      if (lo.apply(this, arguments)) return true;
      return ok(function () { return shown('stLayer') || (typeof Peak !== 'undefined' && !!Peak.on && shown('player') === false); }, false);
    };
  });

  /* 2. Phone: the live stream player follows the phone when it turns (portrait: video above the list; landscape: side by side). */
  when(function () { return window.MkStreamers && MkStreamers.Player; }, function () {
    if (TV) return; var Pl = MkStreamers.Player, Q = '(orientation: portrait) and (max-width: 820px)';
    var fit = function () { ok(function () { var el = D.getElementById('stLayer'); if (!el || el.hidden) return; el.classList.toggle('stp-ph', matchMedia(Q).matches); }); };
    var mq = ok(function () { return matchMedia(Q); }, null);
    if (mq) { if (mq.addEventListener) mq.addEventListener('change', fit); else if (mq.addListener) mq.addListener(fit); }
    addEventListener('resize', fit); addEventListener('orientationchange', function () { setTimeout(fit, 120); });
    var op = Pl.open; Pl.open = function () { var r = op.apply(this, arguments); fit(); return r; };
  });

  /* 3. TV guest joining a film party: the highlight stays in the open party panel (not on the screen's Party button
        hidden under it), and goes to that Party button once the panel closes. */
  ok(function () {
    if (!TV || typeof Nav === 'undefined' || Nav.__lp3) return; Nav.__lp3 = 1;
    var nf = Nav.focus;
    Nav.focus = function (el) {
      if (el && el.id === 'pgParty' && shown('partyLayer')) {
        setTimeout(function () { ok(function () { var pl = D.getElementById('partyLayer'); if (pl && !pl.hidden && !pl.contains(D.activeElement)) Nav.restore(true); }); }, 0);
        return;
      }
      return nf.apply(this, arguments);
    };
    // the guest screen covers the whole page: the remote moves inside it, not on the Home page hidden under it
    var r0 = Nav.root;
    Nav.root = function () { var r = r0.apply(this, arguments); var g = D.getElementById('pgScreen'); return g && !g.hidden && r && r.id === 'app' ? g : r; };
    var pl = D.getElementById('partyLayer'); if (!pl || !('MutationObserver' in window)) return;
    var toPg = function () { ok(function () { var s = D.getElementById('pgScreen'), b = D.getElementById('pgParty'); if (!s || s.hidden || !b || shown('partyLayer') || s.contains(D.activeElement)) return; if (shown('castLayer') || !Remote.layerOpen || Remote.layerOpen()) return; nf.call(Nav, b, true); }); };
    new MutationObserver(function () { if (pl.hidden) { ok(function () { var s = D.getElementById('pgScreen'), b = D.getElementById('pgParty'); if (s && !s.hidden && b && Nav.mem) Nav.mem.set(s, b); }); setTimeout(toPg, 200); setTimeout(toPg, 900); } }).observe(pl, { attributes: true, attributeFilter: ['hidden'] });
  });

  /* 4. TV: after OK on a Live streams card the highlight goes into the stream's list, not back onto the card under it. */
  ok(function () {
    if (!TV || typeof Nav === 'undefined' || Nav.__lp4) return; Nav.__lp4 = 1;
    var r0 = Nav.root;
    Nav.root = function () { var r = r0.apply(this, arguments); var s = D.getElementById('stLayer'); return s && !s.hidden && r && r.id === 'app' ? s : r; };
    when(function () { return window.MkStreamers && MkStreamers.Player; }, function () {
      var Pl = MkStreamers.Player, fl = Pl.focusList;
      Pl.focusList = function () {
        var r = fl.apply(this, arguments);
        setTimeout(function () { ok(function () { var s = D.getElementById('stLayer'); if (!s || s.hidden) return; Array.prototype.slice.call(D.querySelectorAll('.nav-focus')).forEach(function (x) { if (!s.contains(x)) x.classList.remove('nav-focus'); }); }); }, 0);
        return r;
      };
    });
  });

  /* 6, 7, 10. Telegram */
  when(function () { return window.MkTelegram && MkTelegram.TG && MkTelegram.Row; }, function () {
    var TGo = MkTelegram.TG, Row = MkTelegram.Row;
    // 6. the "From your Telegram" Home row goes straight to its place in the Home order, so it never jumps while you scroll to it
    ok(function () {
      var p0 = Row.paint;
      Row.paint = function () {
        var r = p0.apply(this, arguments);
        Promise.resolve(r).then(function () { ok(function () { if (D.querySelector('#homeRows > section[data-rk="tg"]') && typeof SimpleHome !== 'undefined' && SimpleHome.tidy) SimpleHome.tidy(); }); }, function () {});
        return r;
      };
    });
    // 7. Back inside "Choose chats" returns to the videos; leaving Telegram closes the chat list, so it opens on the videos next time
    ok(function () {
      var unhold = function () { var e = D.getElementById('remote'); if (e && e.getAttribute('data-mklp') === 'tg') { e.removeAttribute('id'); e.removeAttribute('data-mklp'); } };
      var pk = TGo.picker;
      TGo.picker = function (box) {
        var r = pk.apply(this, arguments);
        // the TV app hands Back to the page only while an element with id "remote" shows
        ok(function () { var w = box && box.querySelector('.tg-pick'); if (TV && w && !D.getElementById('remote')) { w.id = 'remote'; w.setAttribute('data-mklp', 'tg'); } });
        return r;
      };
      var inPicker = function () { return ok(function () { return S.view === 'tgv' && TGo.picking && !!D.querySelector('#view-tgv .tg-pick') && !(Remote.layerOpen && Remote.layerOpen()) && !shown('player'); }, false); };
      var b0 = back;
      back = function () {
        if (inPicker()) {
          unhold(); TGo.picking = false; TGo.ch = '';
          Promise.resolve(TGo.render()).then(function () { if (!TV || typeof Nav === 'undefined') return; var f = D.querySelector('#view-tgv [data-tggo="pick"]') || D.querySelector('#view-tgv [data-tgch]'); if (f) Nav.focus(f, true); });
          return;
        }
        return b0.apply(this, arguments);
      };
      var g0 = go;
      go = function (view) {
        var was = ok(function () { return S.view; }, ''); var r = g0.apply(this, arguments);
        ok(function () { if (was === 'tgv' && S.view !== 'tgv') { TGo.picking = false; TGo.ch = ''; unhold(); } });
        return r;
      };
    });
    // 10. closing a Telegram video refreshes Keep watching and the progress bars on the Telegram page
    ok(function () {
      if (typeof closePlayer !== 'function') return;
      var cp = closePlayer;
      closePlayer = function () {
        var tg = ok(function () { return !!(P.stream && P.stream._tg); }, false);
        if (tg) ok(function () { MkTelegram.Play.tick(); });
        var r = cp.apply(this, arguments);
        if (tg) setTimeout(function () { ok(function () {
          if (S.view !== 'tgv' || TGo.picking || shown('player')) return;
          var a = D.activeElement, lbl = a && a.getAttribute && a.getAttribute('data-tgv') !== null ? a.getAttribute('aria-label') : null, inKeep = !!(a && a.closest && a.closest('#tgKeepG'));
          Promise.resolve(TGo.render()).then(function () { if (!lbl || !TV || typeof Nav === 'undefined') return;
            var l = Array.prototype.slice.call(D.querySelectorAll('#view-tgv ' + (inKeep ? '#tgKeepG' : '#tgGrid') + ' [data-tgv]'));
            var f = l.filter(function (x) { return x.getAttribute('aria-label') === lbl; })[0]; if (f) Nav.focus(f, true); });
        }); }, 250);
        return r;
      };
    });
  });

  /* 8. The runner's tail clears the quality badge row: the badges sit just above the runner while it shows (computer and TV). */
  ok(function () {
    if (ok(function () { return matchMedia('(max-width: 600px), (max-height: 500px)').matches; }, false) && !TV) return;
    var R = D.documentElement;
    var lift = function () { ok(function () {
      if (!R.hasAttribute('data-mkrun') || !shown('player')) return;
      var run = $1('#sKnob .mk-run'), bd = Array.prototype.slice.call(D.querySelectorAll('#player .mk-pbdg .pb')).filter(function (x) { return x.getClientRects().length; })[0]; if (!run || !bd) return;
      R.style.setProperty('--mklp-lift', '0px');
      var a = run.getBoundingClientRect(), b = bd.getBoundingClientRect(); if (!a.height || !b.height) return;
      var over = b.bottom - a.top + 4; // the badge row reaches into the runner's height (it meets the runner at the start of every film)
      if (over > 0 && b.top < a.bottom) R.style.setProperty('--mklp-lift', Math.min(40, Math.ceil(over)) + 'px');
    }); };
    var v = D.getElementById('video'); if (v) { v.addEventListener('playing', function () { setTimeout(lift, 300); setTimeout(lift, 1500); }); v.addEventListener('seeked', lift); }
    addEventListener('resize', function () { setTimeout(lift, 200); });
    if ('MutationObserver' in window) new MutationObserver(function () { setTimeout(lift, 50); }).observe(R, { attributes: true, attributeFilter: ['data-mkrun'] });
    // the chips match the Theme rows above them (measured once the Themes panel is open)
    var chips = function () { ok(function () {
      var sec = $1('#optMenu .mkr-sec'); if (!sec) return; var ref = null;
      Array.prototype.slice.call(D.querySelectorAll('#optMenu .pt-sec:not(.mkr-sec) .pt-chips button')).some(function (b) { var h = b.getBoundingClientRect().height; if (h > 0) { ref = h; return true; } return false; });
      if (ref) R.style.setProperty('--mklp-chip', Math.round(ref) + 'px');
    }); };
    var om = D.getElementById('optMenu');
    if (om && 'MutationObserver' in window) new MutationObserver(function () { if (!om.hidden && $1('.mkr-sec', om)) chips(); }).observe(om, { childList: true, subtree: true, attributes: true, attributeFilter: ['hidden'] });
  });

  /* 9. 120 Hz phones: (a) a pause right after a film starts no longer stops the frame rate from ever being measured;
        (b) "Match the film's frame rate" shows only on phones with a 90 Hz or faster screen, with that screen's rate. */
  ok(function () {
    if (typeof TvBridge === 'undefined' || TvBridge.__lp) return; TvBridge.__lp = 1;
    TvBridge.measure = function () {
      var self = this;
      if (!(this.has('fps') || this.phone()) || CFG.matchRate === false || !video.requestVideoFrameCallback || this.measured === P.stream || this._lpm === P.stream) return;
      var s0 = P.stream, t = []; this._lpm = s0;
      var n = function (x, md) {
        if (P.stream !== s0) { self._lpm = null; return; }
        t.push(md.mediaTime);
        if (t.length < 48 && !video.paused) { video.requestVideoFrameCallback(n); return; }
        self._lpm = null;
        var a = t.slice(1).map(function (o, c) { return o - t[c]; }).filter(function (o) { return o > 0.005 && o < 0.1; }).sort(function (o, c) { return o - c; });
        if (a.length < 12) return; // too few frames (paused early): measured again at the next start
        self.measured = s0;
        var i = 1 / a[Math.floor(a.length / 2)], r = self.RATES.reduce(function (o, c) { return Math.abs(c - i) < Math.abs(o - i) ? c : o; });
        if (Math.abs(r - i) / r < 0.03) { try { MKAndroid.fps(r); } catch (e) { /* old app */ } }
      };
      video.requestVideoFrameCallback(n);
    };
  });
  ok(function () {
    if (TV || typeof SECTIONS === 'undefined') return;
    var sec = SECTIONS.find(function (s) { return s.id === 'playback'; }); if (!sec || typeof sec.rows !== 'function' || sec.__lp) return; sec.__lp = 1;
    var r0 = sec.rows;
    sec.rows = function () {
      var l = r0.apply(this, arguments);
      return ok(function () {
        if (!l.some(function (x) { return x && x.key === 'matchRate'; })) return l;
        var inf = ok(function () { return TvBridge.phone() ? SmoothHz.info() : null; }, null), max = inf && inf.max >= 90 ? Math.round(inf.max) : 0;
        if (!max) return l.filter(function (x) { return !(x && x.key === 'matchRate'); });
        var hz = Math.floor(max / 24) * 24;
        return l.map(function (x) { if (!x || x.key !== 'matchRate') return x; var y = Object.assign({}, x); y.help = 'While a film plays, the screen runs at a whole multiple of its frame rate (' + hz + ' Hz for most films on this ' + max + ' Hz screen), so camera movement stays smooth.'; return y; });
      }, l);
    };
  });
})();
