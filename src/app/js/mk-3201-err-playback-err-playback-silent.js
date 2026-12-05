
'use strict';
/* 3.20.1 err-playback (silent): honest playback problem counts and no needless wait before the Android app's player.
   1) Android app (phone, tablet, Chromebook, TV on the MKCinema player): the MKCinema Player plays every film unless
      switched off, but "Sourcing a working copy" still opened up to five copies in hidden web players first (up to 9 s,
      judged by what the web player decodes) and scouted backups the same way while the film played. For its films the
      pick now only asks whether each host answers (3 at a time, 3.5 s at most; a dead or silent host is skipped), and
      the web-player checks stay off. After a fall back to the web player on this device, everything is as before.
      Off: mkc:nativeCheckOff=1
   2) err:video_error only when no copy of the film showed a picture before the player closed (or within 90 s); an error
      that the automatic switch got past is note:video_error_healed. Off: mkc:veHonestOff=1
   3) A film handed to the Android player (TV player, phone player) after a try in the page player no longer counts as
      a person leaving while waiting (err:play_left_waiting) when the player closes later. Off: mkc:handoffLeftOff=1
   4) Outside causes become notes: YouTube refusing an embedded trailer (150/101/100) and the YouTube-app fallback
      (to_app / no_app) are note:trailer:*, a film whose sound this browser can't decode (fix offered) is note:silent:*.
      Off: mkc:errNotesOff=1 */
(function () {
  if (typeof Health === 'undefined' || typeof video === 'undefined') return;
  var flag = function (k) { try { return localStorage.getItem('mkc:' + k) === '1'; } catch (e) { return false; } };
  var $1 = function (q) { return document.querySelector(q); };
  var keyOf = function (c) { try { return c && c.meta ? (c.video ? c.video.id : c.meta.id) : ''; } catch (e) { return ''; } };

  /* ---------- 1) the MKCinema Player's films: a quick link check instead of web-player checks ---------- */
  if (!flag('nativeCheckOff') && typeof Preflight !== 'undefined' && typeof MkNative !== 'undefined' && window.MkSourcing && typeof playStream === 'function') {
    var Sx = window.MkSourcing, inPick = false;
    var nativeTakes = function () {
      try {
        if (typeof PartyGuest !== 'undefined' && PartyGuest.relaying && PartyGuest.relaying()) return false;
        var b = MkNative.bridge();
        return !!(b && b.droid && MkNative.ok && CFG.nativePlayer !== false && !MkNative.bad);
      } catch (e) { return false; }
    };
    // the web-player checks (backups scouted while a film plays, the 5 s switch, the picture rule) can't judge what the
    // MKCinema Player plays: off for its films. Only the start of a press asks, so the pick below still runs.
    var pfOn = Preflight.on;
    Preflight.on = function () { if (!inPick && nativeTakes()) return false; return pfOn.apply(this, arguments); };
    var ps0 = playStream;
    playStream = function () { inPick = true; try { return ps0.apply(this, arguments); } finally { inPick = false; } };
    try { window.playStream = playStream; } catch (e) { /* same binding */ }
    // does the host answer? 'bad' only for a real 4xx/5xx answer, 'slow' for none in 3 s; anything else may play
    var linkPeek = function (url) {
      return new Promise(function (res) {
        var over = false, ctl = null;
        try { ctl = new AbortController(); } catch (e) { ctl = null; }
        var fin = function (st) { if (over) return; over = true; clearTimeout(tm); res(st); };
        var tm = setTimeout(function () { try { if (ctl) ctl.abort(); } catch (e) { /* gone */ } fin('slow'); }, 3000);
        try {
          fetch(url, { headers: { Range: 'bytes=0-1' }, cache: 'no-store', signal: ctl ? ctl.signal : undefined }).then(function (r) {
            try { if (r.body) r.body.cancel(); } catch (e) { /* closed */ }
            fin(r.status >= 400 ? 'bad' : 'ok');
          }, function () { fin('ok'); });
        } catch (e) { fin('ok'); }
      });
    };
    var pr0 = Sx.probe, ch0 = Sx.choose;
    Sx.probe = function (s) {
      if (!nativeTakes()) return pr0.apply(this, arguments);
      var url = ''; try { url = Preflight.src(s); } catch (e) { url = ''; }
      return url ? linkPeek(url) : Promise.resolve('unknown');
    };
    Sx.choose = function () {
      if (!nativeTakes()) return ch0.apply(this, arguments);
      var cap = Sx.CAP, pool = Sx.POOL; Sx.CAP = 3500; Sx.POOL = 3;
      try { return ch0.apply(this, arguments); } finally { Sx.CAP = cap; Sx.POOL = pool; }
    };
  }

  var a0 = Health.add;
  var add = function (k, max) { try { return a0.call(Health, k, max); } catch (e) { return undefined; } };

  /* ---------- 2) err:video_error waits to see whether another copy shows a picture ---------- */
  var veOn = !flag('veHonestOff'), pend = null;
  var settle = function (healed) {
    var p = pend; if (!p) return; pend = null;
    if (healed) add('note:video_error_healed', 10); else add('err:video_error', p.max);
  };
  var look = function () {
    var p = pend; if (!p) return;
    var x = Health.play, pl = $1('#player'), same = keyOf(P.ctx) === p.key;
    if (same && pl && !pl.hidden && x && x.started && (x !== p.play || !p.wasStarted)) return settle(true);
    if (!pl || pl.hidden || !same || Date.now() - p.at > 90000) return settle(false);
  };
  if (veOn) {
    setInterval(look, 1000);
    video.addEventListener('timeupdate', function () { if (pend) look(); });
    addEventListener('pagehide', function () { settle(false); });
  }

  /* ---------- 4) outside causes as notes ---------- */
  var notesOn = !flag('errNotesOff');
  var NOTE = /^err:(trailer:(150|101|100|to_app|no_app)|silent:.*)$/;

  Health.add = function (k, max) {
    if (veOn && k === 'err:video_error') {
      if (!pend) pend = { at: Date.now(), max: max, key: keyOf(P.ctx), play: Health.play, wasStarted: !!(Health.play && Health.play.started) };
      return undefined;
    }
    if (notesOn && typeof k === 'string' && NOTE.test(k)) return a0.call(this, k.replace(/^err:/, 'note:'), max);
    return a0.apply(this, arguments);
  };

  /* ---------- 3) a film handed to the Android player is not a person who left ---------- */
  if (!flag('handoffLeftOff') && typeof TvPlayer !== 'undefined') {
    setInterval(function () {
      try {
        var x = Health.play; if (!x || x.done || x.started) return;
        var c = TvPlayer.cur;
        if (c && c.stream && c.stream === P.stream && !(typeof MkNative !== 'undefined' && MkNative.active)) { x.done = true; add('note:play_handoff', 10); }
      } catch (e) { /* counts as before */ }
    }, 1000);
  }
})();
