
/* 3.14.0 protected streams (web player): DASH (.mpd) streams, and ClearKey-protected DASH and HLS, play in the built-in
   player. The keys are the ones the person's own source already gives: an addon's behaviorHints.clearKeys
   ({kid: key}, hex or base64url, several allowed) or a playlist's #KODIPROP license lines (license_type clearkey +
   license_key "kid:key" / JSON keys / a ClearKey license URL; drm_legacy "org.w3.clearkey|kid:key"). The DASH player
   (shaka-player, cdnjs, checked with SRI) is fetched only when such a stream is opened. Keys are never logged or sent
   anywhere. Widevine and PlayReady are not possible in this player and say so plainly. Rollback: localStorage mkc:psOff=1. */
(function () {
  try { if (localStorage.getItem('mkc:psOff') === '1') return; } catch (e) { /* storage blocked: stay on */ }
  if (typeof loadUrl !== 'function' || typeof video === 'undefined') return;
  const count = (k) => { try { Usage.add('feat', k); } catch (e) { /* counts off */ } };
  const LIB = { src: 'https://cdnjs.cloudflare.com/ajax/libs/shaka-player/5.3.5/shaka-player.compiled.js', sri: 'sha384-132SfAmJ5SPq9cu0WicU/8cQxX59bvXOwMFdzAyJNQHwC5DyrT4y0cX4uoOmFstA', p: null };
  LIB.get = function () {
    if (window.shaka && window.shaka.Player) return Promise.resolve(window.shaka);
    return this.p || (this.p = new Promise((res, rej) => {
      const s = document.createElement('script'); s.src = this.src; s.async = true; s.integrity = this.sri; s.crossOrigin = 'anonymous';
      s.onload = () => { try { shaka.polyfill.installAll(); } catch (e) { /* older engine */ } res(window.shaka); };
      s.onerror = () => { this.p = null; s.remove(); rej(new Error('player part did not load')); };
      document.head.appendChild(s);
    }));
  };

  /* ---- keys: everything ends as 32 hex characters per kid and key ---- */
  const HEX = /^[0-9a-f]{32}$/i;
  function k16(v) {
    const s = String(v == null ? '' : v).trim(); if (!s) return '';
    const h = s.replace(/[-{}]/g, ''); if (HEX.test(h)) return h.toLowerCase();
    try {
      const b = atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4)); if (b.length !== 16) return '';
      let o = ''; for (let i = 0; i < 16; i++) o += b.charCodeAt(i).toString(16).padStart(2, '0'); return o;
    } catch (e) { return ''; }
  }
  function keysFrom(v) {
    const map = {}; let url = '';
    const put = (kid, key) => { const a = k16(kid), b = k16(key); if (a && b) map[a] = b; };
    const walk = (x) => {
      if (x == null) return;
      if (typeof x === 'string') {
        const s = x.trim(); if (!s) return;
        if (/^https?:\/\//i.test(s)) { url = s.split('|')[0]; return; }
        if (/^[{[]/.test(s)) { try { walk(JSON.parse(s)); return; } catch (e) { /* not JSON: pairs below */ } }
        s.split(/[,;\s]+/).forEach((p) => { const i = p.indexOf(':'); if (i > 0) put(p.slice(0, i), p.slice(i + 1)); });
        return;
      }
      if (Array.isArray(x)) { x.forEach((y) => (y && typeof y === 'object' && !Array.isArray(y) && ('kid' in y) ? put(y.kid, y.k != null ? y.k : y.key) : walk(y))); return; }
      if (typeof x === 'object') {
        if (Array.isArray(x.keys)) { walk(x.keys); return; }
        if ('kid' in x && ('k' in x || 'key' in x)) { put(x.kid, x.k != null ? x.k : x.key); return; }
        Object.entries(x).forEach(([a, b]) => { if (typeof b === 'string') put(a, b); });
      }
    };
    walk(v);
    return { map, url, n: Object.keys(map).length };
  }
  /* what protection a stream says it has: null (none), {ck: {map, url}} or {no: 'Widevine'} */
  const pend = new Map();   // channel address -> its playlist DRM lines, set when a channel is tuned
  function drmOf(stream) {
    if (!stream) return null;
    const bh = stream.behaviorHints || {};
    const ck = bh.clearKeys || bh.clearkeys || bh.clearKey || stream.clearKeys;
    if (ck) { const k = keysFrom(ck); if (k.n || k.url) return { ck: k }; }
    const d = stream._drm || pend.get(stream.url);
    if (d) {
      const t = String(d.type || '').toLowerCase();
      if (/clear\s*key|org\.w3\.clearkey/.test(t)) { const k = keysFrom(d.key); return k.n || k.url ? { ck: k } : { no: 'ClearKey', bad: true }; }
      if (/widevine/.test(t)) return { no: 'Widevine' };
      if (/playready/.test(t)) return { no: 'PlayReady' };
      if (t) return { no: d.type };
    }
    return null;
  }
  const isDash = (u) => /\.mpd(\?|#|$)/i.test(String(u || '')) || /[?&](format|type)=mpd\b/i.test(String(u || ''));
  const wants = (stream) => !!stream && !stream._local && !!stream.url && (isDash(stream.url) || !!(drmOf(stream) || {}).ck);

  /* ---- the player ---- */
  let cur = null, mine = null;
  const stop = () => { const p = cur; cur = null; if (p) { try { p.destroy(); } catch (e) { /* gone */ } } P.shaka = null; };
  function fail(stream, err) {
    if (P.stream !== stream) return;
    const code = Number(err && err.code) || 0, cat = Math.floor(code / 1000);
    count(`prot:fail:${code || 'load'}`);
    try { MKLog.add('error', `protected/DASH stream failed: ${code || (err && err.message) || 'unknown'}`); } catch (e) { /* no log */ }
    // a ClearKey film whose key is wrong fails as a picture that can't be read (3xxx) or as no playable version (4012)
    const keyed = !!(drmOf(stream) || {}).ck, badKey = cat === 6 || (keyed && (cat === 3 || code === 4012));
    if (window.MkProtected) MkProtected.last = code;
    const why = badKey ? ['This protected stream would not open', 'The key your source gave does not unlock it. The source may have changed its key.']
      : cat === 1 ? ['This stream did not answer', 'Its server stopped sending video. Try again, or pick another source.']
      : cat === 4 ? ['This stream could not be read', 'Its playlist is not in a form the player understands.']
      : ['This stream did not start', 'Try again, or pick another source.'];
    try { showMsg(why[0], why[1], '<button class="btn btn-ghost" type="button" data-act="sources"><i data-lucide="layers"></i>Other sources</button>'); } catch (e) { /* message box missing */ }
    try { Loader.hide(); } catch (e) { /* none */ }
  }
  async function play(stream, startAt) {
    const d = drmOf(stream);
    if (P.hls) { try { P.hls.destroy(); } catch (e) { /* ignore */ } P.hls = null; }
    stop();
    try { Failover.arm(stream); } catch (e) { /* older build */ }
    let lib; try { lib = await LIB.get(); } catch (e) { fail(stream, { message: e.message }); return; }
    if (P.stream !== stream || $('#player').hidden) return;
    if (!lib.Player.isBrowserSupported()) { fail(stream, { code: 0, message: 'not supported' }); return; }
    const player = new lib.Player(); cur = player; P.shaka = player;
    try { await player.attach(video); } catch (e) { fail(stream, e); return; }
    let pref = ''; try { pref = typeof Peak !== 'undefined' && Peak.want ? Peak.want() : ''; } catch (e) { /* none */ }
    const cfg = { preferredAudioLanguage: pref || '', streaming: { bufferingGoal: IS_TV ? 20 : 40, rebufferingGoal: 2, retryParameters: { maxAttempts: 3 } }, abr: { restrictToElementSize: !IS_TV } };
    if (d && d.ck) { cfg.drm = { clearKeys: d.ck.map, servers: d.ck.url ? { 'org.w3.clearkey': d.ck.url } : {} }; }
    player.configure(cfg);
    player.addEventListener('error', (ev) => { if (cur === player) fail(stream, ev.detail); });
    // a key for the wrong part of the film never raises an error, the picture just waits: say so after 12 s
    if (d && d.ck) {
      let kt = 0; const clr = () => { clearTimeout(kt); kt = 0; };
      const wait = () => { if (!kt) kt = setTimeout(() => { kt = 0; if (cur === player && P.stream === stream && video.readyState < 3) { try { player.destroy(); } catch (e) { /* gone */ } cur = null; P.shaka = null; fail(stream, { code: 6999 }); } }, 12000); };
      video.addEventListener('waitingforkey', wait); video.addEventListener('playing', clr);
      player.addEventListener('unloading', () => { clr(); video.removeEventListener('waitingforkey', wait); video.removeEventListener('playing', clr); });
    }
    video.addEventListener('loadedmetadata', function once() { video.removeEventListener('loadedmetadata', once); if (P.stream === stream) video.playbackRate = CFG.speed || 1; });
    count(d && d.ck ? (d.ck.url ? 'prot:clearkey:url' : 'prot:clearkey') : 'prot:dash');
    try {
      const bh = stream.behaviorHints || {}, hd = bh.proxyHeaders && bh.proxyHeaders.request;
      const src = (hd || CFG.alwaysProxy || stream._cors === 'proxy') && typeof proxify === 'function' ? proxify(stream.url, hd || {}) : stream.url;
      await player.load(src, startAt && startAt > 5 ? startAt : null);
      if (cur !== player || P.stream !== stream) return;
      video.play().catch(() => {});
      try { if (typeof addEmbeddedSubs === 'function') addEmbeddedSubs(); } catch (e) { /* subtitles menu unchanged */ }
    } catch (e) { if (cur === player) fail(stream, e); }
  }
  const lu = loadUrl;
  loadUrl = function (stream, startAt) {
    const native = window.MkNative && MkNative.wants && (() => { try { return MkNative.wants(stream); } catch (e) { return false; } })();
    if (native || !wants(stream)) { mine = null; if (cur) stop(); return lu.apply(this, arguments); }
    mine = stream; play(stream, startAt);
  };
  if (typeof teardown === 'function') { const td = teardown; teardown = function () { mine = null; stop(); return td.apply(this, arguments); }; }
  /* while this player owns the video, its own error events speak for it: the video element's bare 'error' events
     (fired as the player swaps the picture source) must not send the film to "would not play" */
  document.addEventListener('error', (e) => { if (mine && e.target === video && P.stream === mine) e.stopImmediatePropagation(); }, true);

  /* ---- sound tracks inside DASH / protected streams: listed and switched in place in the player's own Audio menu ---- */
  const auds = () => {
    const p = cur; if (!p) return [];
    try {
      if (typeof p.getAudioTracks === 'function') return p.getAudioTracks().map((t) => ({ t, lang: t.language, role: (t.roles || [])[0] || '', label: t.label || '', on: !!t.active }));
      const seen = new Map(); p.getVariantTracks().forEach((t) => { const k = `${t.language}|${(t.roles || []).join(',')}|${t.label || ''}`; if (!seen.has(k)) seen.set(k, { lang: t.language, role: (t.roles || [])[0] || '', label: t.label || '', on: false }); if (t.active) seen.get(k).on = true; });
      return [...seen.values()];
    } catch (e) { return []; }
  };
  const audName = (a, i) => { let n = a.label || ''; if (!n && a.lang && a.lang !== 'und') { try { n = langName(a.lang); } catch (e) { n = a.lang; } } if (!n) n = `Audio track ${i + 1}`; if (a.role && a.role !== 'main') n += ` (${a.role})`; return n; };
  function hookTracks() {
    if (typeof AvTracks === 'undefined' || AvTracks._ps) return; AvTracks._ps = true;
    const l0 = AvTracks.list, p0 = AvTracks.pick;
    AvTracks.list = function () { const a = cur && P.stream === mine ? auds() : []; if (a.length > 1) return { how: 'shaka', rows: a.map((x, i) => ({ i, label: audName(x, i), on: x.on })) }; return l0.apply(this, arguments); };
    AvTracks.pick = function (how, i) {
      if (how !== 'shaka') return p0.apply(this, arguments);
      const a = auds()[i]; if (!a || !cur) return;
      if (P.stream) P.stream._mkAudUser = true;
      try { if (a.t && typeof cur.selectAudioTrack === 'function') cur.selectAudioTrack(a.t); else cur.selectAudioLanguage(a.lang, a.role || undefined); toast(`Audio: ${audName(a, i)}`, 'info', 2200); count('prot:audio'); } catch (e) { /* keeps the current track */ }
      setTimeout(() => { if (!$('#subMenu').hidden) renderSubMenu(); }, 60);
    };
  }
  hookTracks(); setTimeout(hookTracks, 0);

  /* ---- subtitles inside DASH / protected streams: the player lays each one out as a track on the video, so the
     player's own Subtitles menu lists and switches them like a file's own subtitles (addEmbeddedSubs after load).
     Those <track> elements belong to the player: turning subtitles off or picking another one must not delete them. */
  if (typeof clearSubTracks === 'function') {
    const cs = clearSubTracks;
    clearSubTracks = function () {
      if (cur) document.querySelectorAll('#player video track, video track').forEach((t) => { if (t.parentNode === video && !(t.track && t.track._mkc) && !/^blob:/.test(t.src || '')) t.remove = () => {}; });
      return cs.apply(this, arguments);
    };
  }

  /* ---- playlist channels with DRM lines: ClearKey plays, others say why ---- */
  function hookChannels() {
    if (typeof Channels === 'undefined' || typeof Channels.tune !== 'function' || Channels.tune._ps) return;
    if (typeof Channels.stream === 'function' && !Channels.stream._ps) { const s0 = Channels.stream; Channels.stream = function (c) { const st = s0.apply(this, arguments); if (st && c && c.drm) st._drm = c.drm; return st; }; Channels.stream._ps = true; }
    const wrap = (t0) => {
      const t = function (c) {
        if (c && c.drm) {
          const d = drmOf({ url: c.url, _drm: c.drm });
          if (d && d.ck) { c._drmOk = true; pend.set(c.url, c.drm); if (pend.size > 50) pend.delete(pend.keys().next().value); }
          else {
            count(`prot:no:${(d && d.no) || 'unknown'}`);
            toast(d && d.bad ? `${c.name} is protected, but its playlist gives no key that can be read.` : d && d.no ? `${c.name} uses ${d.no} protection, which can't be played in MKCinema.` : `${c.name} uses protection that can't be played in MKCinema.`, 'err', 6500);
            return;
          }
        }
        return t0.apply(this, arguments);
      };
      t._ps = true; return t;
    };
    // Live TV code that loads later (after Home) wraps Channels.tune again: every later wrapper gets this check in front
    let cur0 = wrap(Channels.tune);
    try { Object.defineProperty(Channels, 'tune', { configurable: true, enumerable: true, get() { return cur0; }, set(f) { cur0 = f && f._ps ? f : wrap(f); } }); }
    catch (e) { Channels.tune = cur0; }
  }
  hookChannels(); setTimeout(hookChannels, 0); document.addEventListener('DOMContentLoaded', hookChannels, { once: true });

  window.MkProtected = { keysFrom, drmOf, wants, k16, auds, lib: LIB };
})();
