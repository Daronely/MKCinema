/* 3.20.2 start-mix-polish (silent, web only): the TV key-first screen, Mix episodes and Play in order at the end of a
   title, the Watched sheet, Keep Home fresh and the Top 10 row, the Library play buttons. Rollback: localStorage mkc:smpFixOff=1. */
(function () {
  var off = false;
  try { off = localStorage.getItem('mkc:smpFixOff') === '1'; } catch (e) { /* storage blocked: stay on */ }
  if (off) { try { var cs = document.getElementById('mk-3202-smp-css'); if (cs) cs.parentNode.removeChild(cs); } catch (e) { /* none */ } return; }
  var tv = typeof IS_TV !== 'undefined' && IS_TV;
  var byId = function (id) { return document.getElementById(id); };
  var shown = function (id) { var e = byId(id); return !!(e && !e.hidden); };
  var nfocus = function (el) { try { Nav.focus(el, true); } catch (e) { try { el.focus(); } catch (x) { /* none */ } } };

  // 1. TV: the "Use my phone" panel opened from the start screens shows above them, not hidden behind.
  try {
    if (typeof DebridPhone === 'object' && DebridPhone.open && !DebridPhone._smp) {
      DebridPhone._smp = 1;
      var dpo = DebridPhone.open;
      DebridPhone.open = function () {
        var r = dpo.apply(this, arguments);
        try { var el = byId('dkPhone'); if (el) el.classList.toggle('mk-smp-top', shown('tour')); } catch (e) { /* stays as it was */ }
        return r;
      };
    }
  } catch (e) { /* old behaviour */ }

  // 2. Mix episodes and Play in order: the film-end close leaves a mix alone, and the next-title countdown stops when the player closes.
  var playerGone = function (ctx) { return shown('player') === false || typeof P === 'undefined' || P.ctx !== ctx; };
  var countdown = function (o) {
    // o: { ctx, icon, title, sub, stop, go(), stopped() } -- the same card as before, with a guard that cancels it
    var box = document.createElement('div'); box.className = 'mk-qnext glass-solid'; var n = 8, done = false;
    box.innerHTML = '<span class="eyebrow"><i data-lucide="' + o.icon + '"></i>' + esc(o.title) + '</span><b>' + esc(o.sub) + '</b><div class="x8-acts"><button class="btn btn-prime btn-sm" type="button" data-nav data-q="go"><i data-lucide="play"></i>Play now <span class="tnum">' + n + '</span></button><button class="btn btn-ghost btn-sm" type="button" data-nav data-q="stop">' + esc(o.stop) + '</button></div>';
    $('#stage').appendChild(box); icons(); if (tv || Nav.kb) Nav.focus(box.querySelector('[data-q="go"]'), true);
    var end = function () { if (done) return; done = true; clearInterval(t); clearInterval(g); video.removeEventListener('play', end); if (box.parentNode) box.parentNode.removeChild(box); };
    var t = setInterval(function () { if (playerGone(o.ctx)) { end(); return; } n--; var s = box.querySelector('.tnum'); if (s) s.textContent = n; if (n <= 0) { end(); o.go(); } }, 1000);
    var g = setInterval(function () { if (playerGone(o.ctx) || !box.isConnected) end(); }, 200);
    box.addEventListener('click', function (e) { var b = e.target.closest('[data-q]'); if (!b) return; e.stopPropagation(); end(); if (b.dataset.q === 'go') o.go(); else o.stopped(); });
    video.addEventListener('play', end);
  };
  var mixOn = function (ctx) { try { return !!(window.MkMix && ctx && ctx.video && MkMix.on(ctx.meta, ctx.video)); } catch (e) { return false; } };
  try {
    if (window.MkMix && !MkMix._smp) {
      MkMix._smp = 1;
      MkMix.ended = function () {
        var M = this, ctx = P.ctx; if (!ctx || !M.on(ctx.meta, ctx.video) || (typeof Party !== 'undefined' && Party.code)) return;
        var q = M.cur(); if (!q) return;
        countdown({ ctx: ctx, icon: 'shuffle', title: 'Next in your mix: ' + q.name, sub: 'A random episode', stop: 'Stop the mix',
          go: function () { M.play(); }, stopped: function () { Store.raw.set(M.KEY, null); closePlayer(); toast('Mix stopped', 'info', 2400, 'mkmix'); } });
      };
    }
  } catch (e) { /* old behaviour */ }
  var hookQ = function () {
    try {
      if (!window.MkQueue || !MkQueue.takes || MkQueue._smp) return;
      var Q = MkQueue; Q._smp = 1;
      var tk = Q.takes;
      // the 2.96.7 film end asks takes(): a mix plays its next episode itself, so its end is not a film end
      Q.takes = function (ctx) { return tk.apply(this, arguments) || mixOn(ctx); };
      Q.ended = function () {
        var ctx = P.ctx; if (!tk.call(Q, ctx) || (ctx.video && nextVideo(ctx.meta, ctx.video)) || (typeof Party !== 'undefined' && Party.code)) return;
        var q = Q.cur(); q.i++; q.at = Date.now(); Q.save(q);
        if (q.i >= q.items.length) { toast('That was the last one in ' + q.name, 'info', 4200, 'mkq'); Store.raw.set('mkQueue', null); return; }
        var nx = q.items[q.i];
        countdown({ ctx: ctx, icon: 'list-video', title: 'Next in ' + q.name, sub: nx.name || '', stop: 'Stop',
          go: function () { Q.play(); }, stopped: function () { closePlayer(); toast('Stopped. The list carries on from here next time.', 'info', 3600, 'mkq'); } });
      };
      // Library: Play in order, Shuffle and Mix episodes stay together as one group
      var qh = Q.html;
      Q.html = function () { var h = qh.apply(this, arguments); return h ? '<span class="mk-qgrp">' + h + '</span>' : h; };
    } catch (e) { /* old behaviour */ }
  };
  if (window.MkQueue) hookQ(); else addEventListener('mkc:lazy', hookQ);

  // 3. TV key-first: after picking a service, focus goes to the key box (Use my phone only when the screen first shows).
  // 4. TV key-first: Right from the key box (cursor at the end) goes to Connect.
  try {
    var KS = window.MkKeyStep;
    if (KS && KS.after && !KS._smp) {
      KS._smp = 1;
      var picked = 0, ka = KS.after;
      document.addEventListener('click', function (e) { if (e.target && e.target.closest && e.target.closest('#tourBody [data-kf]')) picked = Date.now(); }, true);
      KS.after = function () {
        var r = ka.apply(this, arguments), p = picked && Date.now() - picked < 2000; picked = 0;
        if (p && tv) setTimeout(function () { var i = byId('kfKey'); if (i && i.isConnected) nfocus(i); }, 140);
        return r;
      };
    }
    if (tv) addEventListener('keydown', function (e) {
      if (e.key !== 'ArrowRight') return;
      var a = document.activeElement; if (!a || a.id !== 'kfKey') return;
      var go = byId('kfGo'); if (!go) return;
      var v = a.value || '', atEnd = true;
      try { if (a.selectionStart != null) atEnd = a.selectionStart >= v.length && a.selectionEnd >= v.length; } catch (x) { /* end */ }
      if (!atEnd) return;
      e.preventDefault(); e.stopImmediatePropagation(); nfocus(go);
    }, true);
  } catch (e) { /* old behaviour */ }

  // 5. Watched > Mark a season or the series: the page redraws, so focus goes back to the Watched chip and the page stays where it was.
  try {
    if (window.MkSeen && MkSeen.set && !MkSeen._smp) {
      MkSeen._smp = 1;
      var marked = null, ss = MkSeen.set, keyAt = 0;
      addEventListener('keydown', function () { keyAt = Date.now(); }, true);
      MkSeen.set = function () { var d = byId('detail'); marked = { at: Date.now(), top: d ? d.scrollTop : 0, k: keyAt }; return ss.apply(this, arguments); };
      var fix = function () {
        if (!marked || Date.now() - marked.at > 1500 || !shown('detail') || shown('seenLayer')) return;
        if (keyAt !== marked.k && Date.now() - keyAt < 1200 && keyAt > marked.at + 50) { marked = null; return; }   // the viewer moved on
        var d = byId('detail'), c = byId('dSeen');
        if (d && Math.abs(d.scrollTop - marked.top) > 2) d.scrollTop = marked.top;
        if (c && (tv || Nav.kb) && document.activeElement !== c) { try { c.focus({ preventScroll: true }); } catch (x) { /* none */ } nfocus(c); if (d) d.scrollTop = marked.top; }
      };
      if (typeof renderDetail === 'function') {
        var rd = renderDetail;
        renderDetail = function () {
          var r = rd.apply(this, arguments);
          if (marked && Date.now() - marked.at < 1500) { fix(); [0, 60, 200, 450].forEach(function (ms) { setTimeout(fix, ms); }); }
          return r;
        };
      }
    }
  } catch (e) { /* old behaviour */ }

  // 6. Keep Home fresh hides saved titles from other rows, but never from the ranked Top 10 (its ranks stay 1 to 10).
  try {
    if (typeof cardHTML === 'function' && !cardHTML._smp) {
      var ch = cardHTML;
      cardHTML = function () {
        var h = ch.apply(this, arguments);
        return typeof h === 'string' ? h.replace(/^(\s*<div class="card) mk-fresh-out([^"]*")/, '$1$2 data-mkfo="1"') : h;
      };
      cardHTML._smp = 1;
    }
  } catch (e) { /* old behaviour */ }
})();
