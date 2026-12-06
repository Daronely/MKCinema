
/* 3.20.1 the Equalizer you can hear (rollback on one device: localStorage mkc:eqFixOff=1).
   Measured on pink noise through the real sound paths (browser Web Audio graph, mpv with the app's exact filter chain):
   1) The presets were mostly a volume drop: the head-room taken for boosts (0.6 x the biggest boost) was larger than the
      boosts a phone speaker can play, so "More bass" measured 3 dB QUIETER over 300 Hz - 12 kHz and "More treble" moved
      the 8 kHz band by under 1 dB. Presets now sit where speakers and headphones play them, and the browser takes only
      0.3 x head-room with a limiter last (the apps' own head-room is set in the apps).
   2) Android app: once the "sound never started" repair had needed a fix for a sound format (most often AAC), it put the
      Equalizer back to flat on every film in that format, while the menu still showed the preset. A remembered repair
      no longer flattens it; the Equalizer is put on and the sound is checked, and only if the sound then stops is the
      Equalizer switched off for that format, said once, and shown as unavailable.
   3) Browser player: a preset picked in an earlier visit did nothing until it was picked again. Films from hosts that
      allow it now load readable, so the Equalizer starts with the film (the route a film takes never changes for it).
   4) Where it cannot change the sound (sound sent to a receiver untouched, or a format it stopped), the menu says so
      instead of showing controls that do nothing. */
(function eqFix() {
  var off = false; try { off = localStorage.getItem('mkc:eqFixOff') === '1'; } catch (e) { off = false; }
  // the built app loads the Equalizer (Enh) a moment after start (lz/ files): wait for it instead of giving up
  if (!off && typeof Enh === 'undefined' && window.MkLz && !MkLz.done) { addEventListener('mkc:lazy', eqFix, { once: true }); return; }
  if (off || typeof Enh !== 'object' || !Enh || !Enh.EQ) return;
  var E = Enh, HR = 0.3;
  E.EQ.bass = [4, 6, 7, 5, 2, 0, 0, 0, 0, 0];
  E.EQ.voices = [-4, -4, -2, 0, 2, 4, 6, 5, 2, 0];
  E.EQ.treble = [0, 0, 0, 0, 0, 0, 2, 5, 7, 7];
  E.EQ.music = [4, 3, 2, 0, -1, 0, 1, 3, 4, 3];
  E.EQ.cinema = [5, 4, 2, 0, -1, -1, 0, 2, 4, 4];
  var nat = function () { try { return !!(window.MkNative && MkNative.active); } catch (e) { return false; } };
  /* ---- browser: smaller head-room, a limiter last ---- */
  var wire0 = E.wire;
  E.wire = function (ctx, from, to, n) {
    var lim = null;
    try { lim = ctx.createDynamicsCompressor(); lim.threshold.value = 0; lim.knee.value = 0; lim.ratio.value = 1; lim.attack.value = 0.001; lim.release.value = 0.08; lim.connect(to); } catch (e) { lim = null; }
    wire0.call(this, ctx, from, lim || to, n);
    if (lim && n && n.eqf) n.eqf.lim = lim;
  };
  E.apply = function (t) {
    var n = typeof DSP !== 'undefined' && DSP.n, ctx = typeof DSP !== 'undefined' && DSP.ctx; if (!n || !n.eqf || !ctx) return;
    if (t == null) t = ctx.currentTime;
    var g = this.gains(), top = Math.max.apply(null, [0].concat(g)), k = 0.06, on = g.some(function (v) { return v !== 0; });
    n.eqf.b.forEach(function (x, i) { x.gain.cancelScheduledValues(t); x.gain.setTargetAtTime(g[i], t, k); });
    n.eqf.pre.gain.cancelScheduledValues(t); n.eqf.pre.gain.setTargetAtTime(Math.pow(10, (-HR * top) / 20), t, k);
    var l = n.eqf.lim; if (l) { l.threshold.setValueAtTime(on ? -1 : 0, t); l.ratio.setValueAtTime(on ? 20 : 1, t); }
  };
  /* ---- browser: a saved preset starts with the film ---- */
  if (typeof DSP === 'object' && typeof SoundModes === 'object') {
    var forcing = false, auto = function () { try { return !nat() && E.eqOn(); } catch (e) { return false; } };
    var wants = DSP.wants.bind(DSP), prep = DSP.prepare.bind(DSP);
    DSP.wants = function () { return wants() || forcing; };
    DSP.prepare = async function (s) {
      await prep(s);
      if (s._cors != null || !auto() || s._local || !s.url) return;
      forcing = true; try { await prep(s); } finally { forcing = false; }
      var bh = s.behaviorHints || {};
      if (s._cors === 'none' || (s._cors === 'proxy' && !(bh.proxyHeaders || CFG.alwaysProxy))) s._cors = null;
    };
    // the press that starts a film lets the sound engine start (browsers need a press for that)
    var wake = function () { if (auto() && !(DSP.ctx && DSP.ctx.state === 'running')) { try { SoundModes.wake(); } catch (e) { /* stays off */ } } };
    ['pointerup', 'keydown'].forEach(function (ev) { addEventListener(ev, wake, true); });
  }
  /* ---- Android/Windows app player ---- */
  var LS = function (k, v) { try { if (v === undefined) return localStorage.getItem(k); if (v) localStorage.setItem(k, v); else localStorage.removeItem(k); } catch (e) { return null; } };
  var st = function () { try { return (window.MkNative && MkNative.st) || {}; } catch (e) { return {}; } };
  var codec = function () { return String(st()['audio-codec-name'] || '').replace(/[^a-z0-9.-]/gi, '').toLowerCase().slice(0, 14); };
  var live = function () { var s = st(); return Number(s.channels) > 0 || !!s.aout; };
  var bad = function () { var c = codec(); return !!(c && LS('mkc:eqbad:' + c) === '1'); };
  var spdif = function () { try { return typeof AudioRx === 'object' && /^spdif/i.test(AudioRx.said || ''); } catch (e) { return false; } };
  var chk = 0;
  /* called by the remembered sound repair (mk-383-native-sound): true = leave the Equalizer on */
  window.MkEqKeep = function () {
    try {
      if (!nat() || !E.eqOn() || bad()) return false;
      clearTimeout(chk);
      setTimeout(function () { try { MkNative.cmd('aeq', JSON.stringify({ g: E.gains() })).catch(function () {}); } catch (e) { /* */ } }, 150);
      chk = setTimeout(function () {
        if (!nat() || live()) return;
        var c = codec(); if (c) LS('mkc:eqbad:' + c, '1');
        try { MkNative.cmd('aeq', JSON.stringify({ g: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0] })).catch(function () {}); MkNative.cmd('aid', 'no').then(function () { setTimeout(function () { MkNative.cmd('aid', String(st().aid || 'auto')).catch(function () {}); }, 250); }, function () {}); } catch (e) { /* */ }
        try { toast('The equalizer stopped this film’s sound on this device, so it is off for this sound format.', 'info', 5200, 'eqst'); } catch (e) { /* */ }
        try { Usage.add('feat', 'diag:eq_bad:' + (c || '-')); } catch (e) { /* counts are optional */ }
      }, 3800);
      return true;
    } catch (e) { return false; }
  };
  /* the menu never shows controls that can't change the sound */
  var html0 = E.eqHtml;
  E.eqHtml = function () {
    var h = html0.apply(this, arguments); if (!h || !nat()) return h;
    var why = spdif() ? 'Your receiver gets this film’s sound untouched, so the equalizer is off.' : bad() ? 'The equalizer can’t run on this sound format on this device.' : '';
    return why ? '<div class="snd-h">Equalizer</div><div class="eq-box"><p class="px-note eq-note">' + esc(why) + '</p></div>' : h;
  };
  try { var ns = E.nativeSound; E.nativeSound = function () { if (spdif() || bad()) return; return ns.apply(this, arguments); }; } catch (e) { /* */ }
})();
