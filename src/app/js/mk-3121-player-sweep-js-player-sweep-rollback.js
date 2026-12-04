
'use strict';
/* 3.12.1 player sweep. Rollback on a device: localStorage mkc:pp4Off=1 */
(() => {
  let off = false; try { off = localStorage.getItem('mkc:pp4Off') === '1'; } catch (e) { /* private mode */ }
  if (off) { document.documentElement.classList.add('mk-pp4off'); return; }
  /* 0) Words: of two patterns that fit a text, the longer (more exact) one wins. "Ends at 6:08" used to match "Ends {0}"
     first (it came earlier in the file), so German showed "Endet at 6:08" and Arabic "ينتهي at". */
  try {
    if (typeof I18N !== 'undefined' && typeof I18N.loadPats === 'function') {
      const sortP = () => { const P = I18N.pats; if (!P) return; [P.head, P.tail].forEach((M) => M.forEach((L) => L.sort((a, b) => b[0].source.length - a[0].source.length))); };
      const lp = I18N.loadPats;
      I18N.loadPats = function () { const r = lp.apply(this, arguments); try { sortP(); } catch (e) { /* first match as before */ } return r; };
      sortP();
    }
  } catch (e) { /* words as before */ }
  /* 1) TVs that run MKCinema in their web browser (Samsung, LG, a TV browser) could not change the language inside a
     several-language file: the Audio panel said it "can't be changed here". The MKCinema engine now reads the file's
     sound tracks there too and switches in place when you pick one. Films still start the light way (the browser plays
     the file itself); the engine only takes over after you pick another language. The Android TV app is unchanged
     (its own player switches). */
  const webTv = () => { try { return typeof IS_TV !== 'undefined' && IS_TV && !window.MKAndroid && !window.MKDesktop; } catch (e) { return false; } };
  const tvEngine = () => {
  const E = window.MkEngine;
  if (E && E.ok && webTv() && !E._pp4) {
    E._pp4 = true;
    const peek = E.canPeek, wants = E.wants.bind(E);
    E.canPeek = (s) => {
      if (CFG.engine === false || !s || s._local || !s.url || s._audioTry || s.ytId) return false;
      const bh = s.behaviorHints || {};
      if (bh.proxyHeaders || !/^https?:/i.test(s.url) || /\.m3u8(\?|#|$)/i.test(s.url)) return false;
      try { if (typeof Hosts !== 'undefined' && Hosts.blocked(s.url)) return false; } catch (e) { /* no host list */ }
      return true;
    };
    // a language you picked keeps playing through the engine (next start, a retry after a stall)
    E.wants = function (s) {
      if (!s || !s.url || CFG.engine === false || s._engNo || !(s._engForce || s._engAudio != null)) return wants(s);
      const bh = s.behaviorHints || {};
      if (bh.proxyHeaders || CFG.alwaysProxy || s._cors === 'proxy' || s._audioTry || /\.m3u8(\?|$)/i.test(s.url) || !/^https?:/i.test(s.url)) return false;
      return true;
    };
    void peek;
    /* the file starts in your audio language when it has it (the browser alone always plays the first track) */
    video.addEventListener('playing', () => {
      const s = P.stream; if (!s || s._pp4Lang || E.active || s._mkAudUser || s._audio != null || !E.canPeek(s)) return;
      s._pp4Lang = true;
      setTimeout(async () => {
        try {
          if (P.stream !== s || $('#player').hidden || E.active || s._mkAudUser) return;
          const w = window.MkAudioWant ? MkAudioWant() : ''; if (!w || !window.MkAudioMatch) return;
          const st = await AudioLang.probe(s);
          if (!st || st.via !== 'file' || !Array.isArray(st.tracks) || st.tracks.length < 2 || P.stream !== s || s._mkAudUser) return;
          const cur = st.tracks.find((t) => t.i === st.cur);
          if (cur && MkAudioMatch(cur.lang, cur.name, w)) return;
          const t = st.tracks.find((x) => !x.bad && MkAudioMatch(x.lang, x.name, w)); if (!t) return;
          try { Health.add('pp4:tv_lang', 5); } catch (e) { /* no counts */ }
          AudioLang.pick(t.i);
        } catch (e) { /* the first track keeps playing */ }
      }, 900);
    });
  }
  };

  /* 2) Wi-Fi or mobile data dropping in the middle of a film used to end it: the reconnect fired while there was no
     connection, the reload failed as "format not supported", then every other source was tried (all failing the same
     way) and "None of the sources would start" showed at 0:00. Nothing came back when the connection did.
     Now, when a film that was playing fails, MKCinema first checks the connection. If it is down, the film waits
     (a card says so) and picks up at the same second, on the same source, as soon as the connection is back. Up to
     30 minutes. A real failure with the connection up is handled as before (next source, then the message). */
  const Net = {
    hold: null, busy: new WeakSet(),
    at(s) { return (s && s._pp4At) || 0; },
    async ping(s) {
      if (navigator.onLine === false) return false;
      const t = (p, ms) => Promise.race([p, new Promise((_, r) => setTimeout(() => r(new Error('timeout')), ms))]);
      const own = t(fetch(`version.json?pp4=${Date.now()}`, { cache: 'no-store' }).then((r) => !!r), 6000).catch(() => false);
      const host = t(fetch(s.url, { method: 'HEAD', mode: 'no-cors', cache: 'no-store' }).then(() => true), 6000).catch(() => false);
      const r = await Promise.all([own, host]);
      return r[0] || r[1];
    },
    card(on, s) {
      let el = document.getElementById('pp4Net');
      document.documentElement.classList.toggle('mk-pp4-hold', !!on);
      if (!on) { if (el) el.hidden = true; return; }
      if (!el) {
        el = document.createElement('div'); el.id = 'pp4Net'; el.className = 'pp4-net'; el.setAttribute('role', 'status');
        (document.getElementById('stage') || document.getElementById('player')).appendChild(el);
      }
      const t = this.at(s), mm = typeof fmtTime === 'function' ? fmtTime(t) : `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
      el.innerHTML = `<i data-lucide="wifi-off"></i><div><b>${esc('No connection')}</b><small>${esc(`The film continues from ${mm} once the connection is back.`)}</small></div>`;
      el.hidden = false; try { icons(); } catch (e) { /* icons later */ }
    },
    /* true: the connection is down and the film now waits for it */
    async check(s, reason) {
      if (!s || !s.url || s._local || P.stream !== s || $('#player').hidden || !(this.at(s) > 3)) return false;
      if (await this.ping(s)) return false;
      if (P.stream !== s || $('#player').hidden) return true;
      this.wait(s, reason); return true;
    },
    wait(s, reason) {
      if (this.hold && this.hold.s === s) return;
      this.stop();
      const h = this.hold = { s, t0: Date.now(), timer: 0 };
      try { Loader.hide(); } catch (e) { /* no loader */ }
      try { clearTimeout(Failover.t); clearTimeout(Failover.stallT); clearTimeout(Failover.healT); } catch (e) { /* no failover */ }
      try { video.pause(); } catch (e) { /* nothing loaded */ }
      try { MKLog.add('play', `connection lost at ${Math.round(this.at(s))} s (${reason || 'stopped'}); waiting for it`); } catch (e) { /* no log */ }
      try { Health.add('pp4:net_hold', 10); } catch (e) { /* no counts */ }
      this.card(true, s);
      const tick = async () => {
        if (this.hold !== h) return;
        if (P.stream !== s || $('#player').hidden) { this.stop(); return; }
        if (Date.now() - h.t0 > 30 * 60e3) { this.stop(); try { Health.add('pp4:net_gave_up', 5); } catch (e) { /* no counts */ } this.fall(s, 'this device has been offline for 30 minutes'); return; }
        if (await this.ping(s)) { this.back(s); return; }
        h.timer = setTimeout(tick, 3000);
      };
      h.on = () => { clearTimeout(h.timer); h.timer = setTimeout(tick, 300); };
      addEventListener('online', h.on);
      h.timer = setTimeout(tick, 2500);
    },
    stop() { const h = this.hold; if (!h) return; clearTimeout(h.timer); if (h.on) removeEventListener('online', h.on); this.hold = null; this.card(false); },
    back(s) {
      const t = this.at(s); this.stop();
      try { MKLog.add('play', `connection back: same source again at ${Math.round(t)} s`); } catch (e) { /* no log */ }
      try { Health.add('pp4:net_back', 10); } catch (e) { /* no counts */ }
      s._mkHeal = null; s._pp4Back = Date.now();
      if (s._pp4Eng) s._engNo = false; // the engine stopped because the connection did, not because of the file
      try { Failover.tried.delete(s); } catch (e) { /* no failover */ }
      P.force = true;
      playStream(P.ctx, s, { startAt: t > 5 ? t : undefined });
    },
    fall(s, reason) { this.busy.add(s); try { pf(s, reason); } finally { this.busy.delete(s); } },
  };
  // the last second that really played, so a lost connection resumes there (a reload can reset the clock to 0)
  video.addEventListener('timeupdate', () => {
    try { const s = P.stream; if (!s || video.paused || video.readyState < 3) return; const t = typeof pNow === 'function' ? pNow() : video.currentTime; if (t > 0) s._pp4At = t; s._pp4Eng = !!(window.MkEngine && MkEngine.active && MkEngine.stream === s); } catch (e) { /* nothing playing */ }
  });
  // a seek you made counts as where you are, even before it plays
  video.addEventListener('seeking', () => {
    try { const s = P.stream; if (!s || !(s._pp4At > 0) || (Net.hold && Net.hold.s === s)) return; const t = typeof pNow === 'function' ? pNow() : video.currentTime; if (t > 0) s._pp4At = t; } catch (e) { /* nothing playing */ }
  });
  const pf = playbackFailed;
  playbackFailed = function (stream, reason) {
    if (Net.busy.has(stream) || !stream || P.stream !== stream || !(Net.at(stream) > 3)) return pf.apply(this, arguments);
    if (Net.hold && Net.hold.s === stream) return;
    const args = arguments, self = this;
    Net.busy.add(stream);
    Net.check(stream, reason).then((held) => { Net.busy.delete(stream); if (!held) Net.fall(stream, reason); }, () => { Net.busy.delete(stream); Net.fall(stream, reason); });
    void args; void self;
  };
  if (typeof Failover !== 'undefined') {
    const nx = Failover.next.bind(Failover);
    Failover.next = function (failed, reason, at) {
      if (!failed || Net.busy.has(failed) || P.stream !== failed || !(Net.at(failed) > 3)) return nx(failed, reason, at);
      if (Net.hold && Net.hold.s === failed) return true;
      Net.busy.add(failed);
      Net.check(failed, reason).then((held) => {
        if (held) { Net.busy.delete(failed); return; }
        let moved = false; try { moved = nx(failed, reason, at); } catch (e) { moved = false; }
        Net.busy.delete(failed);
        if (!moved && P.stream === failed && !$('#player').hidden) Net.fall(failed, reason);
      }, () => { Net.busy.delete(failed); });
      return true;
    };
  }
  if (typeof teardown === 'function') { const td = teardown; teardown = function () { Net.stop(); return td.apply(this, arguments); }; }
  window.MkNetHold = Net;

  /* 3) TV remote: Back on the Sources list, the Episodes list or "Share and other screens" closed it but left the
     remote on nothing, so the next Back closed the film (Back should first hide the controls). The highlight now goes
     back to the button that opened it. */
  if (typeof IS_TV !== 'undefined' && IS_TV) {
    let lastHud = null;
    const hud = document.getElementById('hud'), player = document.getElementById('player');
    if (hud) hud.addEventListener('focusin', (e) => { if (e.target && e.target.matches && e.target.matches('button, [data-nav]')) lastHud = e.target; });
    const lost = () => { const a = document.activeElement; return !a || a === document.body || a === document.documentElement || !a.getClientRects().length || !(player.contains(a) || (a.closest && a.closest('#castLayer, #partyLayer') && !a.closest('[hidden]'))); };
    const giveBack = () => setTimeout(() => {
      try {
        if (!player || player.hidden || !lastHud || !lastHud.isConnected || !lastHud.getClientRects().length || !lost()) return;
        if (typeof Nav !== 'undefined' && typeof Nav.focus === 'function') Nav.focus(lastHud); else lastHud.focus();
        if (typeof wakeHud === 'function') wakeHud();
        try { Health.add('pp4:tv_refocus', 5); } catch (e) { /* no counts */ }
      } catch (e) { /* the remote finds its own way */ }
    }, 60);
    if (typeof closeDrawers === 'function') { const cd = closeDrawers; closeDrawers = function () { const r = cd.apply(this, arguments); giveBack(); return r; }; }
    const dp = document.getElementById('dspPop'); // the Share and other screens menu
    if (dp) new MutationObserver(() => { if (dp.hidden) giveBack(); }).observe(dp, { attributes: true, attributeFilter: ['hidden'] });
    if (typeof closeLayer === 'function') { const cl = closeLayer; closeLayer = function (id) { const r = cl.apply(this, arguments); if (id === 'castLayer' || id === 'partyLayer') giveBack(); return r; }; }
  }

  /* 4) While "Skip intro" / "Watch intro" showed, OK (Enter) on any player button ran Skip instead: on a TV, OK on
     Audio & subtitles, Settings, Share or Sources jumped the film back to the start of the intro. OK on a button now
     presses that button; OK with nothing highlighted still skips. */
  if (typeof Skip !== 'undefined' && typeof Skip.visible === 'function') {
    let mine = false;
    addEventListener('keydown', (e) => {
      if (e.key !== 'Enter') return;
      const a = document.activeElement, pl = document.getElementById('player');
      if (!a || a === document.body || !pl || pl.hidden || !pl.contains(a) || a.closest('#skipBtn')) return;
      if (!a.matches('button, a, input, select, [data-nav], [role="button"], [tabindex]')) return;
      mine = true; setTimeout(() => { mine = false; }, 0);
    }, true);
    const sv = Skip.visible.bind(Skip);
    Skip.visible = function () { return mine ? false : sv(); };
  }

  /* 5) Next episode with no playable source: the "Next in 0 s" card stayed on screen for good (its buttons did
     nothing). It now closes; the message says why. */
  if (typeof playEpisode === 'function') {
    const pe = playEpisode;
    playEpisode = async function (v) {
      const was = P.ctx && P.ctx.video;
      const r = await pe.apply(this, arguments);
      try {
        const box = document.getElementById('upNext');
        if (box && !box.hidden && P.ctx && P.ctx.video === was && P.ctx.video !== v) { box.hidden = true; box.classList.remove('countdown'); P.upNextDismissed = true; try { Health.add('pp4:next_none', 5); } catch (e) { /* no counts */ } }
      } catch (e) { /* card as before */ }
      return r;
    };
  }
  /* 6) Leaving a film: messages raised during the film ("English subtitles on, from the file", audio notes) stayed
     over the title page after Back. They fade out with the player now (error messages stay: they may say why it
     closed). TVs skip 2.95.7's picture fade, so the screen cut to black for a moment and then snapped to the page:
     outside Snappy mode a black cover now fades into the page instead (opacity only). */
  if (typeof toast === 'function' && typeof closePlayer === 'function') {
    const t0 = toast;
    toast = function (msg, kind) {
      const r = t0.apply(this, arguments);
      try { const pl = document.getElementById('player'), box = document.getElementById('toasts');
        if (pl && !pl.hidden && kind !== 'err' && box && box.lastElementChild) box.lastElementChild.dataset.pp4pl = '1'; } catch (e) { /* plain message */ }
      return r;
    };
    const cp = closePlayer;
    closePlayer = function () {
      const de = document.documentElement, still = de.classList.contains('lite') || (window.CFG && CFG.reduceMotion) || matchMedia('(prefers-reduced-motion: reduce)').matches;
      try {
        document.querySelectorAll('#toasts > [data-pp4pl]').forEach((el) => {
          if (still) { el.remove(); return; }
          el.style.transition = 'opacity .3s ease'; el.style.opacity = '0'; setTimeout(() => el.remove(), 320);
        });
      } catch (e) { /* messages time out as before */ }
      try {
        const pl = document.getElementById('player');
        // TVs start in Snappy mode automatically (no CSS transitions), so this one layer fades with the Web Animations
        // API; only a Snappy mode the viewer turned on, or reduced motion, keeps the plain cut
        const calm = (window.CFG && CFG.reduceMotion) || window.MK_LITE === 'on' || matchMedia('(prefers-reduced-motion: reduce)').matches;
        if (IS_TV && !calm && pl && !pl.hidden && !document.getElementById('mkTurnCover') && document.body.animate) {
          const old = document.getElementById('mkPp4Fade'); if (old) old.remove();
          const c = document.createElement('div'); c.id = 'mkPp4Fade'; c.setAttribute('aria-hidden', 'true'); document.body.appendChild(c);
          const a = c.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 400, easing: 'ease-in', fill: 'forwards' });
          a.onfinish = () => c.remove(); setTimeout(() => c.remove(), 900);
        }
      } catch (e) { /* plain cut */ }
      return cp.apply(this, arguments);
    };
  }
  /* 7) TV: the "Use your phone as a remote" card stayed over the film's loading screen for up to a second (its watcher
     looks every 400 ms, then waits 700 ms for a fade that Snappy mode does not run). It now goes the moment the
     player opens, and without a fade it leaves at once. */
  if (IS_TV && typeof Remote !== 'undefined' && Remote.unhint) {
    const uh = Remote.unhint.bind(Remote);
    Remote.unhint = function () {
      const el = this.hintEl; const r = uh();
      try { if (el && document.documentElement.classList.contains('lite')) el.remove(); } catch (e) { /* removed later as before */ }
      return r;
    };
    try {
      const pl = document.getElementById('player');
      if (pl) new MutationObserver(() => { if (!pl.hidden && Remote.hintEl) Remote.unhint(); }).observe(pl, { attributes: true, attributeFilter: ['hidden'] });
    } catch (e) { /* the watcher still clears it */ }
  }
  /* 8) "Starting <film>…" stayed over the first seconds of the picture; it leaves once the picture plays. */
  try {
    const v = document.getElementById('video');
    if (v) v.addEventListener('playing', () => {
      document.querySelectorAll('#toasts > [data-key="qs"]').forEach((el) => {
        if (document.documentElement.classList.contains('lite')) { el.remove(); return; }
        el.style.transition = 'opacity .3s ease'; el.style.opacity = '0'; setTimeout(() => el.remove(), 320);
      });
    });
  } catch (e) { /* it times out as before */ }
  // engine/mkv-engine.js loads deferred, after this script
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', tvEngine); else tvEngine();
})();
