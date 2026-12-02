
/* 3.7.1 receiver sound only over HDMI: a phone's speaker can't play Dolby/DTS bitstream (it stays silent) */
(() => {
  if (typeof AudioRx === 'undefined') return;
  const hdmi = () => { try { const c = AudioRx.caps(); return !!(c && c.hdmi); } catch (e) { return false; } };
  const ok = () => !AudioRx.droid() || hdmi();
  const open0 = AudioRx.open.bind(AudioRx);
  AudioRx.open = function () { return ok() ? open0() : {}; };
  const set0 = AudioRx.set.bind(AudioRx);
  AudioRx.set = function (k, v) {
    const r = set0(k, v);
    try { if (!ok() && window.MkNative && MkNative.active && MkNative.bridge()) MkNative.cmd('spdif', '').catch(() => {}); } catch (e) { /* */ }
    return r;
  };
  // a film already open in the phone's own player when this loads
  try { if (!ok() && window.MkNative && MkNative.active && MkNative.bridge()) MkNative.cmd('spdif', '').catch(() => {}); } catch (e) { /* */ }
})();
