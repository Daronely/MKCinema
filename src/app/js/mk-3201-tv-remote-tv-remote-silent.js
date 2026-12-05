/* 3.20.1 TV remote (silent, TV only). ES5 for old TV browsers.
   A. A button that turns itself off while it works (Install in Find addons, Connect, sign-in steps) used to throw the
      highlight away: the browser takes focus off a disabled button, nothing was highlighted, and the next press only
      brought the highlight back (err:tv_no_focus:addonDir:btn-ghost:blur). On a TV the highlighted button now stays
      highlighted and simply ignores OK until it is done; anything else that is disabled is disabled as before.
      Rollback: localStorage mkc:tvBusyOff=1
   B. Quick presses while the TV is busy (3.10.5 queue): a press that waited more than 1.5 s threw the whole queue away,
      so a press made during a freeze never moved anything. Now the first waiting press still runs (one step, after the
      freeze); the rest of the burst is let go as before (3 at most, so a burst never overshoots). Counts per freeze, not
      per press: note:tv_key_burst (presses had to wait), note:tv_key_lost + note:tv_key_lost:<where>:<how long> (some
      presses of that burst were let go). The per-press note:tv_key_waited / note:tv_key_dropped stop.
      Rollback: localStorage mkc:tvKeyQOff=1 */
(function () {
  'use strict';
  var tv = false; try { tv = !!IS_TV; } catch (e) { return; }
  if (!tv || window.__mk3201tv) return; window.__mk3201tv = 1;
  function off(k) { try { return localStorage.getItem(k) === '1'; } catch (e) { return false; } }
  function H(k, m) { try { Health.add(k, m); } catch (e) { /* no counts */ } }
  function playerOpen() { var p = document.getElementById('player'); return !!(p && !p.hidden); }

  /* ---- A. busy buttons keep the highlight ---- */
  if (!off('mkc:tvBusyOff')) (function () {
    var P = window.HTMLButtonElement && HTMLButtonElement.prototype, d = P && Object.getOwnPropertyDescriptor(P, 'disabled');
    if (!d || !d.get || !d.set || !d.configurable) return;
    function clear(b) { b.removeAttribute('data-mk-busy'); b.removeAttribute('aria-disabled'); }
    Object.defineProperty(P, 'disabled', {
      configurable: true, enumerable: d.enumerable,
      get: function () { return d.get.call(this) || this.hasAttribute('data-mk-busy'); },
      set: function (v) {
        if (v && this === document.activeElement && this.isConnected && !playerOpen()) { this.setAttribute('data-mk-busy', ''); this.setAttribute('aria-disabled', 'true'); return; }
        if (!v && this.hasAttribute('data-mk-busy')) clear(this);
        d.set.call(this, v);
      }
    });
    // OK (or a click) on a busy button does nothing, as on a disabled one
    document.addEventListener('click', function (e) { var t = e.target, b = t && t.closest && t.closest('button[data-mk-busy]'); if (b) { e.preventDefault(); e.stopImmediatePropagation(); } }, true);
    // moved away while still busy: it becomes a plain disabled button, as the page asked
    document.addEventListener('focusout', function (e) { var t = e.target; if (t && t.tagName === 'BUTTON' && t.hasAttribute('data-mk-busy')) { clear(t); d.set.call(t, true); } }, true);
  })();

  /* ---- B. the remote's waiting presses ---- */
  if (!off('mkc:tvKeyQOff')) (function () {
    if (typeof Nav === 'undefined' || !Nav.later || !Nav.after || !Nav.q) return; // needs 3.10.5's queue
    var burst = null;
    function where() {
      var w = 'app';
      try { var r = Nav.root(); w = r.id || 'app'; if (w === 'app' && window.S && S.view) w = S.view; } catch (e) { /* keep */ }
      if (performance.now() < 20000) w = 'start:' + w; // the first 20 s after the app opened
      return String(w).replace(/[^A-Za-z0-9_:-]/g, '').slice(0, 24);
    }
    function end() {
      var b = burst; burst = null; if (!b || !b.lost) return;
      var ms = performance.now() - b.at;
      H('note:tv_key_lost', 20); H('note:tv_key_lost:' + b.where + ':' + (ms < 1000 ? 'lt1s' : ms < 2000 ? '1-2s' : ms < 4000 ? '2-4s' : '4s+'), 20);
    }
    Nav.later = function (dir) {
      try { if (Pad.last === dir && performance.now() - Pad.at < 160) return; } catch (e) { /* no pad */ }
      if (!burst) { burst = { at: performance.now(), lost: 0, where: where() }; H('note:tv_key_burst', 20); }
      if (this.q.length >= 3) { burst.lost++; return; } // a burst faster than the TV draws: 3 wait at most
      var r = null; try { r = this.root(); } catch (e) { return; }
      this.q.push({ d: dir, at: performance.now(), r: r, pl: !playerOpen() });
    };
    Nav.after = function () {
      var self = this, x = this.q.shift(); if (!x) { end(); return; }
      var r = null; try { r = this.root(); } catch (e) { /* none */ }
      if (r !== x.r || !playerOpen() !== x.pl) { this.q.length = 0; end(); return; } // a panel opened or closed meanwhile: not meant for it
      if (performance.now() - x.at > 1500) { if (burst) burst.lost += this.q.length; this.q.length = 0; } // after a long freeze: this one step, not the rest
      this.keyDir = x.d; this.keyAt = performance.now();
      try { this.kbOn(); this.move(x.d, false); } catch (e) { this.q.length = 0; end(); return; }
      this.drawing = true; requestAnimationFrame(function () { setTimeout(function () { self.drawing = false; self.after(); }, 0); });
    };
  })();
})();
