
/* 3.8.1: in the Android app a film's sound can't stay off when nobody is listening on a phone */
(() => {
  if (!window.MKAndroid || typeof video === 'undefined') return;
  let userMute = false, seen = null, fixed = '';
  /* a phone or tablet speaker can't play a receiver bitstream (Dolby/DTS passthrough), even if HDMI is reported:
     only TVs send it, so a saved "Sound to a receiver" choice can never silence a phone */
  const tv = typeof IS_TV !== 'undefined' && IS_TV;
  if (!tv && typeof AudioRx !== 'undefined') {
    try { AudioRx.open = function () { return {}; }; } catch (e) {}
    const noPass = () => { try { if (window.MkNative && MkNative.active && MkNative.bridge()) MkNative.cmd('spdif', '').catch(() => {}); } catch (e) {} };
    video.addEventListener('playing', noPass);
    /* the native player reports its output format: a "spdif-..." format on a phone or tablet means Dolby/DTS is being
       sent as a bitstream the speaker can't play (silence). Turn passthrough off and reopen the sound track. */
    setInterval(() => {
      try {
        if (!(window.MkNative && MkNative.active && MkNative.bridge())) return;
        const st = MkNative.st || {}, f = String(st.aout || '');
        if (/spdif/i.test(f) && !MkNative._unspdif) {
          MkNative._unspdif = true; fixed = 'spdif';
          MkNative.cmd('spdif', '').then(() => { const a = (st.tracks || []).find((t) => t.type === 'audio' && t.selected); return MkNative.cmd('aid', a ? String(a.id) : 'auto'); }).catch(() => {});
          setTimeout(() => { MkNative._unspdif = false; }, 8000);
        }
      } catch (e) {}
    }, 2000);
  }
  try { const b = document.getElementById('pMute'); b && b.addEventListener('click', () => { userMute = !video.muted; }, true); } catch (e) {}
  addEventListener('keydown', (e) => { if (e.key === 'm' || e.key === 'M') setTimeout(() => { userMute = video.muted; }, 0); }, true);
  const listening = () => { try { return typeof PxListen !== 'undefined' && PxListen.count() > 0; } catch (e) { return false; } };
  const heal = () => {
    try {
      if (listening()) return;
      const f = [];
      if (typeof PxListen !== 'undefined' && PxListen.mutedByUs) { video.muted = !!PxListen.mutedByUs.m && userMute; PxListen.mutedByUs = null; f.push('lsn'); }
      if (typeof PxBoost !== 'undefined' && PxBoost.out && typeof DSP !== 'undefined' && DSP.ctx && PxBoost.out.gain.value < 0.01) { PxBoost.out.gain.setTargetAtTime(1, DSP.ctx.currentTime, 0.05); f.push('gain'); }
      if (video.muted && !userMute) { video.muted = false; f.push('mute'); }
      if (!(video.volume > 0)) { video.volume = 1; f.push('vol'); }
      if (typeof DSP !== 'undefined' && DSP.ctx && DSP.ctx.state !== 'running') { DSP.ctx.resume().catch(() => {}); f.push('ctx'); }
      if (f.length) fixed = f.join('-');
    } catch (e) {}
  };
  video.addEventListener('playing', () => { heal(); setTimeout(heal, 1500); });
  setInterval(() => {
    try {
      if (!P || !P.stream || video.paused || !(video.currentTime > 15) || seen === P.stream) return;
      seen = P.stream;
      const nat = !!(window.MkNative && MkNative.active), dec = 'webkitAudioDecodedByteCount' in video ? (video.webkitAudioDecodedByteCount > 0 ? 'ok' : '0') : 'na';
      const g = typeof DSP !== 'undefined' && DSP.attached && DSP.ctx ? DSP.ctx.state : 'direct';
      const out = typeof PxBoost !== 'undefined' && PxBoost.out ? (PxBoost.out.gain.value < 0.01 ? '0' : '1') : '-';
      const ns = nat ? (MkNative.st || {}) : {}, tg = (x) => String(x == null ? '-' : x).replace(/[^a-z0-9.-]/gi, '').slice(0, 14) || '-';
      Health.add(`diag:snd:${nat ? 'n' : 'w'}:${tg(nat ? ns['audio-codec-name'] : '').toLowerCase()}:ao-${tg(ns.aout)}:ch-${tg(ns.channels)}:m${video.muted ? 1 : 0}:v${video.volume > 0 ? 1 : 0}:d${dec}:o${out}:l${listening() ? 1 : 0}:${fixed || '-'}`); // 3.9.2: codec, shorter
      fixed = '';
    } catch (e) {}
  }, 5000);
})();
