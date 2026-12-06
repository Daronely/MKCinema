
/* 3.20.2 Lighter official players (the owner 12-05).
   1. Twitch's own player commands: the sound moves between Split Screen screens and Twitch streams switch in the
      Live streams player WITHOUT reloading the player. These are the same messages Twitch's official embed script sends
      to its player (namespace twitch-embed-player-proxy). Kick's player has no such commands, so a Kick screen that
      gets or loses the sound still reloads (live, so nothing is lost but a second or two).
   2. Controls beside the picture, never over it: Twitch play/pause, sound and volume in the Live streams side panel;
      a volume slider in the YouTube bar on computers. TV remote play/pause works on Twitch streams.
   3. TVs keep one official player at a time (trailer, YouTube video, Twitch/Kick stream, Split Screen stream): opening
      one closes the others. Closing a player points its frame at about:blank before removing it, so the service's page
      and its video memory go at once. Low-memory TVs (and any device with 1 GB or less) skip warming up YouTube's
      script on title pages: it loads when a trailer is pressed.
   4. Skip sponsors in YouTube videos is ON by default and skips sponsors, intros, outros and subscribe/like reminders
      with the player's own seekTo, a short notice in the bar (never over the picture) with Undo. Only the first 4
      characters of a hash of the video id go to SponsorBlock. Split Screen YouTube screens skip too (not as a party guest).
   Rollback: localStorage mkc:slOff=1. */
(function () {
  'use strict';
  try { if (localStorage.getItem('mkc:slOff') === '1') return; } catch (e) { /* storage off */ }
  var D = document;
  var ok = function (f, d) { try { return f(); } catch (e) { return d; } };
  var $1 = function (s, r) { return (r || D).querySelector(s); };
  var $all = function (s, r) { return Array.prototype.slice.call((r || D).querySelectorAll(s)); };
  var h = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); };
  var TVM = ok(function () { return !!IS_TV; }, false);
  var MEM = ok(function () { return Number(navigator.deviceMemory) || 0; }, 0);
  // the title page warm-up of YouTube's script is skipped here (see patch.py)
  window.MkLowMem = (TVM && (!MEM || MEM <= 2)) || (MEM > 0 && MEM <= 1);
  var ICO = {
    play: '<path d="m6 3 14 9-14 9z"/>', pause: '<rect x="14" y="4" width="4" height="16" rx="1"/><rect x="6" y="4" width="4" height="16" rx="1"/>',
    vol: '<path d="M11 4.7a.7.7 0 0 0-1.2-.5L6.4 7.6A1.4 1.4 0 0 1 5.4 8H3a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h2.4a1.4 1.4 0 0 1 1 .4l3.4 3.4a.7.7 0 0 0 1.2-.5z"/><path d="M16 9a5 5 0 0 1 0 6"/><path d="M19.4 18.4a9 9 0 0 0 0-12.7"/>',
    mute: '<path d="M11 4.7a.7.7 0 0 0-1.2-.5L6.4 7.6A1.4 1.4 0 0 1 5.4 8H3a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h2.4a1.4 1.4 0 0 1 1 .4l3.4 3.4a.7.7 0 0 0 1.2-.5z"/><path d="m22 9-6 6"/><path d="m16 9 6 6"/>',
  };
  var svg = function (d) { return '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + d + '</svg>'; };

  /* ================= 1. Twitch player commands ================= */
  // state is kept per frame element in a WeakMap: holding a closed player's window would keep its whole page alive
  // on TVs (there the player runs in MKCinema's own process)
  var TW = {
    NS: 'twitch-embed-player-proxy', ORIGIN: 'https://player.twitch.tv',
    st: typeof WeakMap === 'function' ? new WeakMap() : null, subs: [],
    frames: function () { return $all('#stLayer .stp-v iframe, #smOver iframe'); },
    get: function (f) { return (f && this.st && this.st.get(f)) || null; },
    cmd: function (f, n, p) { var w = f && ok(function () { return f.contentWindow; }, null); if (!w) return false; ok(function () { w.postMessage({ eventName: n, params: p, namespace: TW.NS }, TW.ORIGIN); }); return true; },
    // eventName numbers from Twitch's embed script: Pause 2, Play 3, SetChannel 5, SetMuted 10, SetVolume 11
    pause: function (f) { return this.cmd(f, 2, null); }, play: function (f) { return this.cmd(f, 3, null); },
    channel: function (f, c) { return this.cmd(f, 5, String(c)); },
    mute: function (f, m) { return this.cmd(f, 10, !!m); }, vol: function (f, v) { return this.cmd(f, 11, Math.max(0, Math.min(1, Number(v) || 0))); },
    playing: function (s) { return !!s && (s.playback === 'Playing' || s.playback === 'Buffering'); },
    init: function () {
      if (!this.st) return;
      window.addEventListener('message', function (e) {
        if (e.origin !== TW.ORIGIN) return; var d = e.data;
        if (!d || d.namespace !== TW.NS || d.eventName !== 'UPDATE_STATE' || !d.params) return;
        var f = TW.frames().find(function (x) { return ok(function () { return x.contentWindow === e.source; }, false); }); if (!f) return;
        var s = Object.assign({}, TW.st.get(f) || {}, d.params, { at: Date.now() }); TW.st.set(f, s);
        TW.subs.forEach(function (fn) { ok(function () { fn(f, s); }); });
      });
    },
  };
  TW.init();

  // a frame about to go: blank it first so the service's page, its video and its decoder are let go at once
  var blank = function (f) { if (!f) return; ok(function () { f.src = 'about:blank'; }); ok(function () { f.removeAttribute('src'); }); };

  /* ================= 3. One official player at a time on TVs ================= */
  var ST = function () { return window.MkStreamers && window.MkStreamers.Player; };
  var SPX = function () { return typeof Split !== 'undefined' ? Split : null; };
  var one = function (keep) {
    if (!TVM) return;
    if (keep !== 'tr') ok(function () { if (TR.yt || !$1('#trailer').hidden) closeTrailer(); });
    if (keep !== 'st') ok(function () { var p = ST(); if (p && p.isOpen()) p.close(); });
    if (keep !== 'sp') ok(function () { var s = SPX(); if (s && s.el && !s.el.hidden && s.slots.some(function (t) { return t && t.emb && t.box; })) X8.close('splitLayer'); });
    ok(function () { if (typeof Premiere !== 'undefined' && Premiere.stopTrailer) Premiere.stopTrailer(); });
  };
  if (typeof openTrailer === 'function') {
    var ot = openTrailer;
    openTrailer = function () { one('tr'); return ot.apply(this, arguments); };
  }

  /* ================= 2. YouTube bar: volume (computers), skip notice in the bar ================= */
  var trBar = function () { return $1('#trBar'); };
  var addVol = function () {
    var bar = trBar(), m = $1('#trMute'); if (!bar || !m || $1('#slVol', bar)) return;
    m.insertAdjacentHTML('afterend', '<input type="range" class="sl-vol" id="slVol" min="0" max="100" step="5" value="100" aria-label="Volume">');
    var r = $1('#slVol');
    r.addEventListener('input', function () { var y = ok(function () { return TR.yt; }, null); if (!y || !y.setVolume) return; var v = Number(r.value) || 0; ok(function () { y.setVolume(v); if (v > 0 && y.isMuted && y.isMuted()) y.unMute(); if (!v) y.mute(); }); r.style.setProperty('--v', v + '%'); });
  };
  if (typeof trSync === 'function') {
    var ts = trSync;
    trSync = function () {
      var out = ts.apply(this, arguments);
      ok(function () { var r = $1('#slVol'), y = TR.yt; if (!r || !y || !y.getVolume || D.activeElement === r) return; var v = y.isMuted && y.isMuted() ? 0 : Math.round(y.getVolume()); if (String(v) !== r.value) { r.value = v; r.style.setProperty('--v', v + '%'); } });
      return out;
    };
  }
  addVol();

  /* ================= 4. Skip sponsors ================= */
  var CATS = ['sponsor', 'intro', 'outro', 'interaction'];
  var NOTE = { sponsor: 'Sponsor skipped', intro: 'Intro skipped', outro: 'Outro skipped', interaction: 'Reminder skipped' };
  var sbFix = function () {
    var H = window.MkYouTubeHub; if (!H || !H.Sponsor || !H.W || H.Sponsor.__sl) return !!(H && H.Sponsor && H.Sponsor.__sl);
    var Sp = H.Sponsor, W = H.W; Sp.__sl = 1; Sp.mem = new Map();
    // on by default: new people get it from the defaults, everyone else once with this update
    ok(function () { if (typeof CFG_DEFAULTS === 'object') CFG_DEFAULTS.ytSkip = true; });
    ok(function () { if (localStorage.getItem('mkc:sbOn1') !== '1') { localStorage.setItem('mkc:sbOn1', '1'); if (CFG.ytSkip !== true) setCfg('ytSkip', true); } });
    Sp.segs = function (id) {
      if (!CFG.ytSkip || !id) return Promise.resolve([]);
      if (this.mem.has(id)) return this.mem.get(id);
      var p = crypto.subtle.digest('SHA-256', new TextEncoder().encode(id)).then(function (buf) {
        var hx = Array.prototype.map.call(new Uint8Array(buf), function (b) { return ('0' + b.toString(16)).slice(-2); }).join('');
        var c = new AbortController(), t = setTimeout(function () { c.abort(); }, 6000);
        return fetch('https://sponsor.ajay.app/api/skipSegments/' + hx.slice(0, 4) + '?categories=' + encodeURIComponent(JSON.stringify(CATS)), { credentials: 'omit', referrerPolicy: 'no-referrer', signal: c.signal })
          .finally(function () { clearTimeout(t); });
      }).then(function (r) { return r.ok ? r.json() : []; }).then(function (j) {
        var v = (Array.isArray(j) ? j : []).find(function (x) { return x && x.videoID === id; });
        return v && Array.isArray(v.segments) ? v.segments.filter(function (s) { return s && Array.isArray(s.segment) && (!s.actionType || s.actionType === 'skip'); })
          .map(function (s) { return { a: Number(s.segment[0]), b: Number(s.segment[1]), c: CATS.indexOf(s.category) >= 0 ? s.category : 'sponsor' }; })
          .filter(function (s) { return s.b - s.a >= 1; }) : [];
      }).catch(function () { return []; });
      this.mem.set(id, p); return p;
    };
    // the notice sits in the bar under the picture: nothing is drawn over YouTube's player
    W.note = function (s) {
      var bar = trBar(); if (!bar) return; var n = $1('.sl-skip', bar);
      $all('.yh-skip').forEach(function (x) { x.remove(); });
      if (!n) { n = D.createElement('button'); n.type = 'button'; n.className = 'sl-skip'; n.setAttribute('data-nav', ''); bar.appendChild(n); }
      n.innerHTML = '<span>' + h(NOTE[s.c] || NOTE.sponsor) + '</span><b>' + h('Undo') + '</b>'; n.hidden = false;
      var self = this;
      n.onclick = function () { var y = self.yt(); self.undoTo = s.a; if (y && y.seekTo) y.seekTo(s.a, true); n.hidden = true; };
      clearTimeout(this.nT); this.nT = setTimeout(function () { n.hidden = true; }, 3500);
      ok(function () { Usage.add('yh', 'sb:' + (s.c || 'sponsor')); });
    };
    return true;
  };

  /* ================= Live streams player (Twitch/Kick) ================= */
  var stFix = function () {
    var P = ST(); if (!P || P.__sl) return !!(P && P.__sl);
    P.__sl = 1;
    var frame = function () { return $1('#stLayer .stp-v iframe'); };
    var oo = P.open;
    P.open = function () { one('st'); return oo.apply(this, arguments); };
    var oc = P.close;
    P.close = function () { if (this.isOpen()) { blank(frame()); blank($1('#stLayer .stp-chat')); } return oc.apply(this, arguments); };
    // Twitch to Twitch: the same player changes channel (no new page, no new player, no second ad load)
    var osw = P.swap;
    P.swap = function (x) {
      var f = frame(), cur = this.cur, Pa = window.MkStreamers.Party;
      if (!x || !cur || x.s !== 'tw' || cur.s !== 'tw' || !f || !TW.get(f)) return osw.apply(this, arguments);
      this.cur = x; TW.channel(f, x.id); ok(function () { f.title = 'Twitch'; });
      ok(function () { Pa.tell(); }); ok(function () { Pa.note(); });
      this.foc = Math.max(0, this.list.findIndex(function (y) { return y.s === x.s && y.id === x.id; })); this.drawSide();
      // if Twitch did not take the channel within 6 s, load it the usual way
      var self = this; setTimeout(function () { var s = TW.get(f); if (self.cur === x && f.isConnected && s && String(s.channelName || '').toLowerCase() !== String(x.id).toLowerCase()) f.src = self.src(x); }, 6000);
    };
    // play/pause, sound and volume beside the picture (Twitch only: Kick's player takes no commands)
    var ods = P.drawSide;
    P.drawSide = function () {
      var r = ods.apply(this, arguments);
      ok(function () {
        var side = $1('#stLayer .stp-side'), acts = side && $1('.stp-acts', side), i = P.cur; if (!acts || !i || i.s !== 'tw') return;
        acts.insertAdjacentHTML('afterend', '<div class="sl-ctl" role="group" aria-label="' + h('Player') + '"><button type="button" class="ibtn" data-nav data-slc="p" aria-label="' + h('Pause') + '">' + svg(ICO.pause) + '</button><button type="button" class="ibtn" data-nav data-slc="m" aria-label="' + h('Mute') + '">' + svg(ICO.vol) + '</button>' + (TVM ? '' : '<input type="range" class="sl-vol" data-slc="v" min="0" max="100" step="5" value="50" aria-label="' + h('Volume') + '">') + '</div>');
        var c = $1('.sl-ctl', side);
        $1('[data-slc="p"]', c).addEventListener('click', function () { var f = frame(), s = TW.get(f); if (TW.playing(s)) TW.pause(f); else TW.play(f); });
        $1('[data-slc="m"]', c).addEventListener('click', function () { var f = frame(), s = TW.get(f) || {}; TW.mute(f, !s.muted); if (s.muted && !s.volume) TW.vol(f, 0.5); });
        var v = $1('[data-slc="v"]', c); if (v) v.addEventListener('input', function () { var f = frame(), n = Number(v.value) / 100; TW.vol(f, n); TW.mute(f, n === 0); v.style.setProperty('--v', v.value + '%'); });
        paintCtl();
      });
      return r;
    };
    var paintCtl = function () {
      var c = $1('#stLayer .sl-ctl'), f = frame(); if (!c || !f) return; var s = TW.get(f); if (!s) return;
      var p = $1('[data-slc="p"]', c), m = $1('[data-slc="m"]', c), v = $1('[data-slc="v"]', c), pl = TW.playing(s);
      if (p.dataset.on !== String(pl)) { p.dataset.on = String(pl); p.innerHTML = svg(pl ? ICO.pause : ICO.play); p.setAttribute('aria-label', pl ? 'Pause' : 'Play'); }
      if (m.dataset.on !== String(!!s.muted)) { m.dataset.on = String(!!s.muted); m.innerHTML = svg(s.muted ? ICO.mute : ICO.vol); m.setAttribute('aria-label', s.muted ? 'Unmute' : 'Mute'); }
      if (v && D.activeElement !== v) { var n = s.muted ? 0 : Math.round((Number(s.volume) || 0) * 100); if (String(n) !== v.value) { v.value = n; v.style.setProperty('--v', n + '%'); } }
    };
    TW.subs.push(function (f) { if (f === frame()) paintCtl(); });
    // TV remote play/pause keys reach the Twitch player without stepping into it
    D.addEventListener('keydown', function (e) {
      if (!P.isOpen() || !P.cur || P.cur.s !== 'tw') return;
      var k = e.key, c = e.keyCode, f = frame(); if (!f) return;
      if (k === 'MediaPlayPause' || c === 179 || c === 85) { e.preventDefault(); if (TW.playing(TW.get(f))) TW.pause(f); else TW.play(f); }
      else if (k === 'MediaPlay' || c === 126) { e.preventDefault(); TW.play(f); }
      else if (k === 'MediaPause' || c === 127) { e.preventDefault(); TW.pause(f); }
    }, true);
    return true;
  };

  /* ================= Split Screen streams ================= */
  var smFix = function () {
    var X = window.MkSplitMix, S = SPX(); if (!X || !X.M || !S || X.M.__sl) return !!(X && X.M && X.M.__sl);
    var M = X.M; M.__sl = 1;
    var om = M.mute;
    // Twitch: the sound moves with the player's own SetMuted (no reload). Kick has no commands: reload, as before.
    M.mute = function (t) {
      if (!t || t.emb !== 'tw') return om.apply(this, arguments);
      var want = !!(S.started && S.slots.indexOf(t) === S.focus), f = t.box && $1('iframe', t.box);
      if (!f || !f.getAttribute('src') || !TW.get(f)) return om.apply(this, arguments);
      if (t.snd === want) return; t.snd = want;
      TW.mute(f, !want); if (want) { var s = TW.get(f); if (s && !(Number(s.volume) > 0)) TW.vol(f, 1); }
      ok(function () { Usage.add('sm', 'tw_snd_cmd'); });
      setTimeout(function () { if (!t.box || t.snd !== want) return; var s2 = TW.get(f); if (s2 && !!s2.muted === !want) return; ok(function () { Usage.add('sm', 'tw_snd_reload'); }); f.src = M.src(t); }, 2000);
    };
    var ok2 = M.kill;
    M.kill = function (t) { if (t && t.box) blank($1('iframe', t.box)); return ok2.apply(this, arguments); };
    var mk = M.make;
    M.make = function (t) { if (t && !t.box) one('sp'); return mk.apply(this, arguments); };
    // YouTube screens skip sponsors too (a party guest follows the host instead)
    setInterval(function () {
      if (!CFG.ytSkip || !S.started || !S.el || S.el.hidden) return;
      var H = window.MkYouTubeHub; if (!H || !H.Sponsor) return;
      if (ok(function () { return Party.code && !Party.isHost(); }, false)) return;
      S.slots.forEach(function (t) {
        if (!t || t.emb !== 'yt' || !t.yp || !t.ypOk) return;
        if (!t.sbP) { t.sbP = H.Sponsor.segs(t.eid).then(function (g) { t.sb = g; }); return; }
        var y = t.yp, st = ok(function () { return y.getPlayerState(); }, -1); if (st !== 1 || !t.sb || !t.sb.length) return;
        var at = ok(function () { return y.getCurrentTime(); }, 0), g = t.sb.find(function (x) { return at >= x.a && at < x.b - 0.6; });
        if (g && t.sbDone !== g.a) { t.sbDone = g.a; ok(function () { y.seekTo(g.b, true); }); ok(function () { toast(NOTE[g.c] || NOTE.sponsor, 'info', 2200, 'slsb'); }); }
      });
    }, 1000);
    return true;
  };

  /* ================= Settings › Playback: the YouTube switch lives there too ================= */
  var setFix = function () {
    var pb = ok(function () { return secById('playback'); }, null); if (!pb || pb.__sl) return !!(pb && pb.__sl);
    pb.__sl = 1; var rows = pb.rows;
    pb.rows = function () {
      var r = typeof rows === 'function' ? rows.apply(this, arguments) : rows;
      if (CFG.ytHub !== true) return r;
      return r.concat([{ group: 'YouTube' }, { key: 'ytSkip', label: 'Skip sponsors in YouTube videos', help: 'Skips sponsors, intros, outros and subscribe reminders, using the community’s SponsorBlock list. A short notice with Undo shows each time.', type: 'toggle' }]);
    };
    return true;
  };

  // the other patches set themselves up as the app starts (some after Home is on screen): wait for each
  var n = 0, all = function () {
    var a = sbFix(), b = stFix(), c = smFix(), d = setFix();
    if (!(a && b && c && d) && ++n < 120) setTimeout(all, 500);
  };
  all();
  window.MkStreamLite = { TW: TW, one: one, blank: blank };
})();
