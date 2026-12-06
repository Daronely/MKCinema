
/* 3.19.1 YouTube watch party: the host's YouTube video plays for everyone in the party, with play, pause, seek and speed
   in step (the video call, voice, chat and reactions are the party's own). Hooks only from outside the 3.19 YouTube hub
   (window.MkYouTubeHub.W); apply after 3.19.1-youtube-extras. Party line {t:'ytp', v, n, src, pos, on, rate, at} from the
   host only. A guest's Skip sponsors waits while the host leads (the host's skips arrive as seeks). Rollback mkc:ypOff=1 */
(function () {
  'use strict';
  var D = document;
  var offV = null, off = function () { if (offV === null) { try { offV = localStorage.getItem('mkc:ypOff') === '1'; } catch (e) { offV = false; } } return offV; }; /* h321:ypOffOnce read once, not twice a second */
  var ok = function (f, d) { try { return f(); } catch (e) { return d; } };
  var kid = function () { return ok(function () { return typeof Seats !== 'undefined' && Seats.kids(); }, false); };
  var $1 = function (s, r) { return (r || D).querySelector(s); };
  var start = function () {
    var H = window.MkYouTubeHub, W = H && H.W;
    if (off() || !W || typeof Party === 'undefined' || Party.__yp) return !!(W && typeof Party !== 'undefined');
    Party.__yp = 1;
    var YP = {
      lead: null, last: null, beatT: 0, seen: 0,
      on: function () { return !off() && !!Party.code; },
      host: function () { return YP.on() && Party.isHost(); },
      open: function () { var t = $1('#trailer'); return !!(W.i && t && !t.hidden); },
      y: function () { return ok(function () { return W.yt(); }, null); },
      st: function () { var y = YP.y(); if (!y || !y.getCurrentTime) return null; var s = ok(function () { return y.getPlayerState(); }, -1); return { pos: ok(function () { return y.getCurrentTime() || 0; }, 0), on: s === 1 || s === 3, rate: ok(function () { return y.getPlaybackRate ? y.getPlaybackRate() || 1 : W.speed || 1; }, 1) }; },
      // host: tell the room what is playing and where
      tell: function (why) {
        if (!YP.host() || !Party.peers.size) return;
        if (!YP.open()) { if (YP.told) { YP.told = false; Party.send({ t: 'ytp', off: 1 }); } return; }
        var s = YP.st() || { pos: 0, on: true, rate: 1 }, i = W.i;
        YP.told = true; YP.last = { v: i.yt, pos: s.pos, on: s.on, rate: s.rate, at: Date.now() };
        Party.send({ t: 'ytp', v: String(i.yt), n: String(i.t || '').slice(0, 140), src: String(i.src || '').slice(0, 80), pos: s.pos, on: s.on, rate: s.rate, at: Date.now(), why: why || '' });
      },
      // host: notice play, pause, seek (incl. sponsor skips) and speed by watching the player twice a second
      watch: function () {
        if (!YP.host() || !YP.open() || !Party.peers.size) return;
        var s = YP.st(), l = YP.last; if (!s) return;
        if (!l || l.v !== W.i.yt) return YP.tell('media');
        var want = l.pos + (l.on ? (Date.now() - l.at) / 1000 * l.rate : 0);
        if (s.on !== l.on || Math.abs(s.rate - l.rate) > 0.01 || Math.abs(s.pos - want) > 1.5) return YP.tell('ev');
        if (Date.now() - l.at > 5000) YP.tell('beat');
      },
      // guest: follow the host
      take: function (m, from) {
        if (from !== Party.hostId) return;
        // 3.20.1: a kids seat never gets a YouTube video pushed to it by a party
        if (kid()) { if (!m.off && !YP.kidTold) { YP.kidTold = true; Party.sysLine('The host is watching a YouTube video. Kids seats don\u2019t show YouTube.'); } return; }
        if (m.off) { if (YP.open() && YP.lead) { YP.lead = null; Party.sysLine('The host closed the YouTube video'); } return; }
        var n = function (x) { return typeof x === 'number' && isFinite(x); };
        if (!/^[\w-]{11}$/.test(String(m.v || '')) || !n(m.pos) || m.pos < 0 || m.pos > 172800 || !n(m.at) || (m.rate != null && (!n(m.rate) || m.rate < 0.25 || m.rate > 2))) return;
        var first = !YP.lead || YP.lead.v !== m.v;
        YP.lead = { v: m.v, pos: m.pos, on: !!m.on, rate: m.rate || 1, at: m.at, got: Date.now() };
        if (!YP.open() || W.i.yt !== m.v) {
          ok(function () { if (!$1('#player').hidden && typeof closePlayer === 'function') closePlayer(); });
          ok(function () { var S = window.MkStreamers; if (S && S.Player.isOpen()) S.Player.close(); });
          W.open({ yt: m.v, t: String(m.n || 'YouTube').slice(0, 140), src: String(m.src || '').slice(0, 80) }, []);
          if (first) Party.sysLine('The host opened ' + String(m.n || 'a YouTube video').slice(0, 140));
        }
        clearTimeout(YP.syncT); YP.sync(0);
      },
      sync: function (n) {
        var L = YP.lead, y = YP.y(); if (!L || !YP.on()) return;
        if (!y || !y.seekTo || !y.getCurrentTime || !YP.open() || W.i.yt !== L.v) { if (n < 40) YP.syncT = setTimeout(function () { YP.sync(n + 1); }, 250); return; }
        // the host's clock to ours (pings measure the gap), then where the host is now
        var off2 = ok(function () { return Party.offsets.get(Party.hostId) || 0; }, 0), now = Date.now() + off2;
        var want = L.pos + (L.on ? Math.max(0, now - L.at) / 1000 * L.rate : 0), cur = ok(function () { return y.getCurrentTime() || 0; }, 0);
        if (Math.abs(cur - want) > 1.2) ok(function () { y.seekTo(want, true); });
        ok(function () { if (y.setPlaybackRate && Math.abs((y.getPlaybackRate ? y.getPlaybackRate() : 1) - L.rate) > 0.01) y.setPlaybackRate(L.rate); });
        var s = ok(function () { return y.getPlayerState(); }, -1);
        if (L.on && s !== 1 && s !== 3) ok(function () { y.playVideo(); }); else if (!L.on && s === 1) ok(function () { y.pauseVideo(); });
      },
    };
    // party lines
    var om = Party.onMsg;
    Party.onMsg = function (m) {
      if (!off() && m && m.t === 'ytp' && m._from && m._from !== this.me.id) { var p = this.peers.get(m._from); if (p) p.seen = Date.now(); YP.take(m, m._from); return; }
      var r = om.apply(this, arguments);
      if (!off() && m && m._from && m._from !== this.me.id) {
        if (m.t === 'hello' && this.isHost() && YP.open()) setTimeout(function () { YP.last = null; YP.tell('welcome'); }, 700);
        // the host went to a film or a live stream: the YouTube video closes here
        if ((m.t === 'state' || m.t === 'goto' || m.t === 'stream') && m._from === this.hostId && YP.lead && YP.open() && !m.off) { YP.lead = null; ok(function () { if (localStorage.getItem('mkc:ypFreeOff') !== '1' && typeof closeTrailer === 'function') closeTrailer(); else W.close(); }); /* 3.20.1: closeTrailer also destroys YouTube's player (rollback mkc:ypFreeOff=1) */ }
      }
      return r;
    };
    // while the host is on YouTube no film position goes out (it would pull everyone off the video)
    var bs = Party.broadcastState;
    Party.broadcastState = function () { if (!off() && YP.open() && this.isHost()) return; return bs.apply(this, arguments); };
    // a guest following the host does not skip sponsors alone (the host's skips arrive as seeks)
    if (typeof W.step === 'function') { var sp = W.step; W.step = function () { var g = YP.on() && !Party.isHost() && YP.lead && typeof CFG !== 'undefined' && CFG.ytSkip; if (g) CFG.ytSkip = false; try { return sp.apply(this, arguments); } finally { if (g) CFG.ytSkip = true; } }; }
    // host opens or closes a video
    var wo = W.open; W.open = function () { var r = wo.apply(this, arguments); if (YP.host()) { YP.last = null; setTimeout(function () { YP.tell('media'); }, 900); } return r; };
    var wc = W.close; W.close = function () { var lead = YP.lead; YP.lead = null; var r = wc.apply(this, arguments); if (YP.host()) setTimeout(function () { YP.tell('close'); }, 50); return r; };
    // a party started or joined while a video is on
    var jn = Party.join; Party.join = function () { var pr = jn.apply(this, arguments); Promise.resolve(pr).then(function () { if (YP.open()) setTimeout(function () { YP.last = null; YP.tell('media'); }, 900); }); return pr; };
    var ypT = function () { if (YP.on()) { YP.watch(); if (YP.lead && !Party.isHost() && YP.open() && Date.now() - (YP.lead.chk || 0) > 4000) { YP.lead.chk = Date.now(); YP.sync(40); } } };
    if (typeof MkHz === 'undefined' || MkHz.off('featIdle')) setInterval(ypT, 500); else MkHz.poll(ypT, 500, function () { return YP.on(); }); /* h321:ypTick only during a party */
    // a Watch party button in the YouTube player's bar (opens the party panel)
    var bar = function () {
      var full = $1('#trailer #trFull'); if (!full || $1('#ypParty') || !W.i) return;
      var b = D.createElement('button'); b.type = 'button'; b.id = 'ypParty'; b.className = full.className; b.setAttribute('data-nav', ''); b.setAttribute('aria-label', 'Watch party'); b.title = 'Watch party';
      b.innerHTML = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg><span class="yp-n"></span>';
      b.onclick = function () { YP.dock(!YP.docked()); };
      full.parentNode.insertBefore(b, full); YP.badge();
    };
    // the party panel sits beside the video in the side column (never over the video), and goes back on close
    YP.lent = null;
    YP.docked = function () { return !!$1('#trailer .yp-dock'); };
    YP.dock = function (on) {
      var box = $1('#trailer .tr-box.yh-on'), side = box && $1('.yh-side', box), cur = $1('#trailer .yp-dock'), b = $1('#partyDrawerBody');
      if (!on || !box || !side) {
        if (cur) { if (YP.lent && b) ok(function () { YP.lent.p.insertBefore(b, YP.lent.n && YP.lent.n.parentNode === YP.lent.p ? YP.lent.n : null); }); YP.lent = null; cur.remove(); }
        if (side) side.hidden = false; var pb = $1('#ypParty'); if (pb) pb.setAttribute('aria-pressed', 'false');
        if (!on || !box) return;
        if (!side) { ok(function () { openLayer('partyLayer'); Party.render(); }); return; }
      }
      if (cur || !b) { if (!b) ok(function () { openLayer('partyLayer'); Party.render(); }); return; }
      var d = D.createElement('div'); d.className = 'yp-dock';
      d.innerHTML = '<div class="yp-dh"><b>Watch party</b><button type="button" class="yp-dx" data-nav aria-label="Close"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12"/></svg></button></div><div class="yp-db"></div>';
      side.parentNode.insertBefore(d, side.nextSibling); side.hidden = true;
      YP.lent = { p: b.parentNode, n: b.nextSibling }; $1('.yp-db', d).appendChild(b);
      $1('.yp-dx', d).onclick = function () { YP.dock(false); };
      var pb2 = $1('#ypParty'); if (pb2) pb2.setAttribute('aria-pressed', 'true');
      ok(function () { Party.render(); });
    };
    // the video closes: the panel goes home first
    var wc2 = W.close; W.close = function () { YP.dock(false); return wc2.apply(this, arguments); };
    YP.badge = function () { var n = $1('#ypParty .yp-n'); if (n) n.textContent = Party.code ? String(Party.peers.size + 1) : ''; };
    var rd = W.dress; if (typeof rd === 'function') W.dress = function () { var r = rd.apply(this, arguments); ok(bar); return r; };
    var ypB = function () { if (!off()) { ok(bar); ok(YP.badge); } };
    if (typeof MkHz === 'undefined' || MkHz.off('featIdle')) setInterval(ypB, 1500); else { MkHz.ev(ypB); MkHz.poll(ypB, 1500, function () { return !off() && !!W.i && !!Party.code; }); } /* h321:ypBar */
    window.MkYouTubeParty = YP;
    return true;
  };
  var tries = 0, again = function () { if (start() || ++tries > 60) return; setTimeout(again, 500); };
  again(); window.addEventListener('mkc:lazy', function () { start(); }); addEventListener('mkc:lazy', function () { start(); }); /* h321:ypLazy the loader fires it on window */
})();
