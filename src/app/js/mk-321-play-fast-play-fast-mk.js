
'use strict';
/* ---------------- 3.21 play fast (mk-321-play-fast) ----------------
   Press Play -> picture faster, and the first sound of a several-language file is your audio language everywhere.
   Off on a device: localStorage mkc:playFastOff=1 (all of it, the engine's parts too), or one part:
   mkc:pfDirectOff (the player opens the file's direct address), mkc:pfQuarterOff (the in-player check plays its muted
   moment at quarter speed, no seek back), mkc:pfPressOff (no layout read inside the Play press), mkc:pfBgOff (no
   background layout work while a film covers the page), mkc:pfHangOff (a first copy that never answers gives way after
   2.5 s), mkc:pfScoutOff (backup copies are checked after the film plays), mkc:pfLangOff (the film waits for its sound
   tracks to be read before it plays, then starts in your language: TVs in a web browser, files this browser plays
   itself), mkc:pfParOff (an MKV this browser plays itself, by its name H.264 + AAC/Opus, opens in the film's own
   player at once while the engine reads its tracks, instead of after that read). */
(() => {
  const g = (k) => { try { return localStorage.getItem(k) === '1'; } catch (e) { return false; } };
  const off = g('mkc:playFastOff'), on = (k) => !off && !g(k);
  const F = { off, direct: on('mkc:pfDirectOff'), quarter: on('mkc:pfQuarterOff'), press: on('mkc:pfPressOff'), bg: on('mkc:pfBgOff'), hang: on('mkc:pfHangOff'), scout: on('mkc:pfScoutOff'), lang: on('mkc:pfLangOff'), par: on('mkc:pfParOff') };
  const pl = () => document.getElementById('player');
  const open = () => { const p = pl(); return !!(p && !p.hidden); };
  const log = (m) => { try { MKLog.add('info', m); } catch (e) { /* no log */ } };
  /* background layout work (phone pill, Miko's place, chip rows, pickers, side menu) waits while a film covers the page,
     then runs once when it closes, spread over a few frames so the close stays smooth */
  const pend = new Set();
  F.held = (fn) => { if (!F.bg || !open()) return false; pend.add(fn); return true; };
  window.__mkPF = F;
  if (off) return;
  try { const p = pl(); if (p) new MutationObserver(() => { if (p.hidden && pend.size) { const l = [...pend]; pend.clear(); l.forEach((f, i) => setTimeout(() => requestAnimationFrame(() => { try { f(); } catch (e) { /* next */ } }), 40 + i * 34)); } }).observe(p, { attributes: true, attributeFilter: ['hidden'] }); } catch (e) { /* none */ }

  /* a direct address that fails is not used again: the next try goes through the add-on's own link */
  try { video.addEventListener('error', () => { try { const s = P.stream; if (s && s._fin && video.currentSrc === s._fin) s._fin = ''; } catch (e) { /* none */ } }, true); } catch (e) { /* none */ }

  const Sx = window.MkSourcing;
  /* the sourcing check: a first pick whose host has not answered at all after 2.5 s gives way to a lower copy that already
     passed its check; the copies the check read but did not choose stop downloading at once */
  if (Sx && typeof Sx.choose === 'function') {
    const ch = Sx.choose;
    Sx.choose = function (ctx, first) {
      const run = ch.apply(this, arguments);
      let tm = 0;
      const alt = !F.hang ? new Promise(() => {}) : new Promise((res) => {
        const tick = () => {
          try {
            if (!first || first._hdr || !first._peekT0 || Date.now() - first._peekT0 < 2500) { tm = setTimeout(tick, 250); return; }
            let list = []; const keep = P.ctx; P.ctx = ctx;
            try { list = Failover.candidates(first); } catch (e) { list = []; } finally { P.ctx = keep; }
            const ok = list.find((x) => x !== first && Sx.ok(x));
            if (ok) { log('sourcing: the first pick has not answered in 2.5 s, starting a checked copy'); try { Health.add('pf:hang_pass', 5); } catch (e) { /* no counts */ } res(ok); return; }
          } catch (e) { /* keep waiting */ }
          tm = setTimeout(tick, 250);
        };
        tm = setTimeout(tick, first && first._peekT0 ? Math.max(0, 2500 - (Date.now() - first._peekT0)) : 2500);
      });
      return Promise.race([run, alt]).then((r) => { clearTimeout(tm); try { if (window.MkEngine && MkEngine.unpark) MkEngine.unpark(r); } catch (e) { /* none */ } return r; });
    };
  }
  /* the background check of backup copies waits until the film plays (it shared the line with the start) */
  if (F.scout && typeof Preflight === 'object' && Preflight && typeof Preflight.scout === 'function') {
    const sc = Preflight.scout;
    Preflight.scout = function (st) {
      const self = this, args = arguments;
      if (!video.paused && video.readyState >= 3) return sc.apply(self, args);
      let d = false;
      const go = () => { if (d) return; d = true; video.removeEventListener('playing', go); clearTimeout(t); setTimeout(() => { try { if (P.stream === st && open()) sc.apply(self, args); } catch (e) { /* none */ } }, 1200); };
      const t = setTimeout(go, 10000);
      video.addEventListener('playing', go);
      return undefined;
    };
  }
  /* the Back-check signature (about 15 selector queries every 400 ms) is reused while a film plays with the controls hidden */
  if (F.bg && typeof Health === 'object' && Health && typeof Health.sig === 'function') {
    const sg = Health.sig; let last = null, at = 0;
    Health.sig = function () {
      try { const h = document.getElementById('hud'); if (last && open() && !video.paused && h && h.classList.contains('idle') && Date.now() - at < 5000) return last; } catch (e) { /* fresh */ }
      last = sg.apply(this, arguments); at = Date.now(); return last;
    };
  }

  /* ---------- the first sound is your audio language (web TV) ----------
     A TV running MKCinema in its web browser starts films in the browser's own player, which always plays the file's FIRST
     sound track; the language fix then restarted the film in the engine about a second after it began (the dub was
     heard first). Now the film waits (loading screen) until the engine has read the file's track list, which runs while
     the player opens the file: when the first track is your language (or the file has no track in it) the film plays as
     before; otherwise it starts in the engine on your language's track and the first track is never heard. A file whose
     tracks cannot be read within 6 s plays as before. */
  const G = { cur: null };
  const chromeFirst = () => !('audioTracks' in HTMLMediaElement.prototype);
  const webTv = () => { try { return typeof IS_TV !== 'undefined' && IS_TV && !window.MKAndroid && !window.MKDesktop; } catch (e) { return false; } };
  const userPicked = (s) => !!(s && (s._audio != null || s._audioTry || s._mkAudUser || s._engAudio != null));
  G.wants = (s) => {
    const E = window.MkEngine;
    if (!F.lang || !E || !E.ok || !E.canPeek || !s || !s.url || s._local || s._blob || P.hls || /^blob:/i.test(s.url) || /\.m3u8(\?|#|$)/i.test(s.url)) return false;
    if (!chromeFirst() || (E.active && E.stream === s) || userPicked(s)) return false;
    const w = window.MkAudioWant ? MkAudioWant() : ''; if (!w || !window.MkAudioMatch) return false;
    if (!(webTv() || s._pfNat || (window.MkAudioMulti && MkAudioMulti(s)))) return false;
    try { return !!E.canPeek(s); } catch (e) { return false; }
  };
  // the engine worker that read the tracks is not needed once the browser's own player plays the file (no 20 s wait)
  const dropHeld = (s) => { try { const E = window.MkEngine, k = E && E.held && E.held.get(s); if (k) { clearTimeout(k.t); E.held.delete(s); k.w.terminate(); } } catch (e) { /* gone */ } };
  const release = (g, why) => {
    if (G.cur !== g || !g.held) return;
    g.held = false; clearTimeout(g.t); if (why) log(`audio: ${why}`);
    setTimeout(() => { if (!(window.MkEngine && MkEngine.active && MkEngine.stream === g.s)) dropHeld(g.s); }, 0);
    if (g.paused && P.stream === g.s && open() && video.paused && !(window.MkEngine && MkEngine.active)) video.play().catch(() => { try { wakeHud(true); } catch (e) { /* none */ } });
  };
  const hold = () => {
    const g = G.cur; if (!g || !g.held || P.stream !== g.s || video.muted || video.paused) return;
    const E = window.MkEngine; if (E && E.active && E.stream === g.s) return; // the engine plays it: already your language
    g.paused = true; try { video.pause(); } catch (e) { /* none */ }
  };
  video.addEventListener('play', hold); video.addEventListener('playing', hold); video.addEventListener('volumechange', hold);
  G.arm = (s, startAt) => {
    if (!G.wants(s)) return;
    const prev = G.cur; if (prev && prev.held) { prev.held = false; clearTimeout(prev.t); }
    const g = G.cur = { s, held: true, paused: false, t: 0 };
    g.t = setTimeout(() => release(g, 'the sound tracks could not be read in time, playing the file as it is'), 6000);
    const E = window.MkEngine;
    Promise.resolve().then(() => E.peek(s)).then((info) => {
      if (G.cur !== g || !g.held) return;
      if (P.stream !== s || !open()) { release(g); return; }
      const a = info && Array.isArray(info.audio) ? info.audio.filter((x) => !x.enc) : [];
      if (a.length < 2) { s._pp4Lang = true; release(g); return; }
      const w = MkAudioWant(), is = (x) => MkAudioMatch(x.lang, x.name, w);
      if (is(a[0])) { s._pp4Lang = true; release(g); return; }
      const ok = a.filter((x) => is(x) && E.audioMode(x) !== 'none'), t = ok.find((x) => x.def) || ok[0];
      if (!t || !E.base) { s._pp4Lang = true; release(g); return; }
      // the in-player check (several copies) finishes its muted moment first; then the engine starts on your track
      const t0 = Date.now();
      const go = () => {
        if (G.cur !== g || !g.held || P.stream !== s || !open()) return;
        if (Loader.hold && Date.now() - t0 < 9000) { setTimeout(go, 100); return; }
        const prevA = s._engAudio; s._engAudio = t.i; s._engForce = true; s._mkAud = true; s._pp4Lang = true;
        const at = startAt != null ? startAt : (P.mkWant || 0);
        Promise.resolve().then(() => E.start(s, at, E.base, true)).catch(() => false).then((took) => {
          s._engForce = false;
          if (took) { g.held = false; clearTimeout(g.t); log(`audio: started on track ${t.i + 1} (your audio language), the first track was never played`); try { Health.add('pf:tv_lang_first', 5); } catch (e) { /* no counts */ } return; }
          s._engAudio = prevA; release(g, 'the engine could not take this file, playing it as it is');
        });
      };
      g.dec = true; go();
    }).catch(() => release(g));
  };
  G.wait = (s) => new Promise((res) => { const g = G.cur; if (!g || g.s !== s || !g.held) { res(); return; } const t0 = Date.now(); const k = () => { if (G.cur !== g || !g.held || g.dec || Date.now() - t0 > 7000) res(); else setTimeout(k, 50); }; k(); });
  const lu = loadUrl;
  loadUrl = function (stream, startAt) {
    const r = lu.apply(this, arguments);
    try { if (stream && typeof stream === 'object' && !stream._local) { G.arm(stream, startAt); if (stream._pfNat === 1) stream._pfNat = 2; } } catch (e) { /* plays as before */ }
    return r;
  };
  window.MkLangGate = G;

  /* ---------- an MKV this browser plays itself opens at once in the film's own player ----------
     Before, every MKV first pick was read by the engine (tracks, codecs) and only then opened by the player: two reads one
     after the other. A file whose name says H.264 + AAC (or Opus) in one language, on a computer or phone whose browser
     plays MKV, now opens in the player at once with the 3.11 in-player check (picture + a muted moment of sound), while
     the engine reads its track list beside it; the sound starts only when that list confirms your language (above). The
     next copy is checked meanwhile, so a copy that fails costs no extra wait. Anything else, and every later start of the
     same copy, goes through the engine as before. */
  const UA = navigator.userAgent, chromeMkv = /Chrome\/|Edg\//.test(UA) && !/CriOS|EdgiOS/.test(UA) && !(window.MKSafari && MKSafari.on);
  const natLikely = (s) => {
    const bh = s.behaviorHints || {}, t = s._tel || {}, T = [s.name, s.title, s.description, bh.filename].filter(Boolean).join(' ').toLowerCase();
    if (!(t.mkv || /\.mkv(\?|#|$)/i.test(s.url) || /\.mkv$/i.test(bh.filename || ''))) return false;
    if (!/(?:^|[^a-z])(aac|opus)/.test(T)) return false;
    if (/truehd|\bdts|atmos|e-?ac-?3|\bddp|\bac-?3\b|dd[\s.+]?[257][\s.]?[01]|flac|\bpcm/.test(T)) return false;
    if (/x265|h\.?265|hevc|10.?bit|hdr|dolby.?vision|\bdv\b|\bav1\b|2160p|\b4k\b|\buhd\b|xvid|divx|mpeg-?2|vc-?1|\b3d\b/.test(T)) return false;
    if (/multi|dual|\bdub/.test(T) || (window.MkAudioMulti && MkAudioMulti(s))) return false;
    return true;
  };
  const hookE = () => { const E = window.MkEngine; if (!E || E._pfNatW) return; E._pfNatW = 1; const w = E.wants; E.wants = function (s) { if (s && s._pfNat === 1) return false; return w.apply(this, arguments); }; };
  const natPar = (s) => {
    if (!F.par || !F.lang || webTv() || (typeof IS_TV !== 'undefined' && IS_TV) || !chromeMkv || !s || !s.url || s._local || /\.m3u8(\?|#|$)/i.test(s.url)) return false;
    const bh = s.behaviorHints || {};
    if (g('mkc:playStartOff') || g('mkc:playParOff') || CFG.earlyPlay === false || P.force || bh.notWebReady || bh.proxyHeaders || CFG.alwaysProxy) return false;
    if (window.MkNative && MkNative.wants(s)) return false;
    const E = window.MkEngine; if (!E || !E.ok || !E.canPeek || !E.canPeek(s) || !E.wants(s) || (E.reason && E.reason.get(s))) return false;
    if (!window.MkAudioWant || !MkAudioWant() || !chromeFirst()) return false;
    return natLikely(s);
  };
  if (Sx && typeof Sx.par === 'function' && typeof Sx.hold === 'function') {
    const p0 = Sx.par, h0 = Sx.hold;
    Sx.par = function (s) {
      if (p0.apply(this, arguments)) return true;
      try { if (natPar(s)) { hookE(); s._pfNat = 1; try { MkEngine.peek(s); } catch (e) { /* the gate reads it */ } return true; } } catch (e) { /* as before */ }
      return false;
    };
    Sx.hold = function (s) {
      const h = h0.apply(this, arguments);
      if (!s || !h || typeof h.check !== 'function') return h;
      const c0 = h.check;
      // any copy checked in the player (TV, MP4): its sound starts only once the language gate has decided
      if (!s._pfNat) { h.check = function () { return c0.apply(this, arguments).then((st) => (st === 'ok' ? G.wait(s).then(() => st) : st)); }; return h; }
      h.check = function (live) {
        // the next copy is checked beside this one, so a failure here moves on at once
        try { const nx = Failover.candidates(s).find((x) => x !== s && x.url && Preflight.src(x)); if (nx) Sx.probe(nx); } catch (e) { /* checked after */ }
        // a host that has not answered at all after 2.5 s (the engine's read beside it got no headers) gives way to a copy
        // that already passed its check, as the sourcing check does
        let over = false;
        const hang = !F.hang ? null : new Promise((res) => {
          const t0 = s._peekT0 || Date.now();
          const tick = () => {
            if (over || s._hdr || video.readyState >= 1 || P.stream !== s) return;
            if (Date.now() - t0 >= 2500) { let alt = null; try { alt = Failover.candidates(s).find((x) => x !== s && Sx.ok(x)); } catch (e) { /* none */ } if (alt) { log('sourcing: the first pick has not answered in 2.5 s, moving to a checked copy'); try { Health.add('pf:hang_pass', 5); } catch (e) { /* no counts */ } try { Sx.res.set(s, { st: 'slow', at: Date.now(), why: 'no answer in 2.5 s', p: null }); } catch (e) { /* none */ } res('slow'); return; } }
            setTimeout(tick, 250);
          };
          setTimeout(tick, 250);
        });
        const run = c0.apply(this, arguments).then((st) => {
          if (st !== 'ok') {
            // the browser could not play a file the engine could read: the engine judges this copy again (it converts what the browser can't play)
            try { const r = Sx.res.get(s); if (r && /sound|decode|picture|format/.test(r.why || '') && MkEngine.peeked && MkEngine.peeked.has(s)) { Sx.res.delete(s); if (Preflight.res) Preflight.res.delete(s); } } catch (e) { /* none */ }
            return st;
          }
          return G.wait(s).then(() => st);
        });
        return (hang ? Promise.race([run, hang]) : run).then((st) => { over = true; return st; });
      };
      return h;
    };
  }
})();
