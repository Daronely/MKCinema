/* 3.12.2 Dolby Vision on the Android app's built-in player. Profile 5 "DV" copies (most web releases) have no HDR10
   picture underneath, and the Android player cannot rebuild their colors, so they show green and purple. On the Android
   app such copies now rank below every other copy, and when the player reports profile 5 (app 1.19.2+) while another
   copy of the film exists, it moves to that copy at the same second. Rollback: localStorage mkc:dvnOff=1
   3.22 dv7: Dolby Vision profile 7 (UHD Blu-ray remuxes) on an Android TV that shows Dolby Vision (app 1.20+,
   MKAndroid.dvCaps). The MKCinema Player (mpv) can only show its HDR10 picture, so when it reports profile 7 the film
   moves at the same second to the TV player screen with ExoPlayer, which shows it as Dolby Vision (profile 8.1 where
   the TV has no profile 7 decoder). Watch parties and Split Screen keep the MKCinema Player. Rollback: mkc:dv7Off=1 */
(function () {
  try { if (localStorage.getItem('mkc:dvnOff') === '1') return; } catch (e) { /* storage blocked */ }
  if (typeof Telemetry !== 'object' || typeof MkNative !== 'object' || typeof DvBase !== 'object' || typeof Failover !== 'object') return;
  const droid = () => { try { const b = MkNative.bridge(); return !!(b && b.droid && CFG.nativePlayer === true); } catch (e) { return false; } };
  const feat = (k) => { try { if (typeof Usage === 'object' && Usage && Usage.feat) Usage.feat(k); } catch (e) { /* ignore */ } };
  const parse = Telemetry.parse.bind(Telemetry);
  Telemetry.parse = function (s) {
    const t = parse(s);
    try {
      if (t && t.hdr === 'Dolby Vision') {
        const bh = (s && s.behaviorHints) || {};
        const T = [s.name, s.title, s.description, bh.filename].filter(Boolean).join('\n');
        if (!DvBase.layer(T)) { t.dvOnly = true; if (droid()) t.score -= 150; }
      }
    } catch (e) { /* keep the plain score */ }
    return t;
  };
  let caps;
  const dvCaps = () => {
    if (caps !== undefined) return caps;
    caps = null;
    try { if (window.MKAndroid && typeof MKAndroid.dvCaps === 'function') caps = JSON.parse(MKAndroid.dvCaps()); } catch (e) { caps = null; }
    return caps;
  };
  const dv7 = (n, self) => {
    if (!n || n.dvp !== 7 || !self.active || !IS_TV || !self.embed || (n.gen && self.gen && n.gen !== self.gen)) return;
    const s = self.cur; if (!s || s._mkDv7) return; s._mkDv7 = true;
    try { if (localStorage.getItem('mkc:dv7Off') === '1') return; } catch (e) { /* storage blocked */ }
    const c = dvCaps(); if (!c || !c.screen || !(c.p7 || c.p8)) return;   // this TV shows HDR10 either way
    if (typeof P !== 'object' || P.stream !== s || !P.ctx || !droid()) return;
    if (typeof Party === 'object' && Party && Party.code) return;            // watch parties keep the MKCinema Player
    if (typeof Split === 'object' && Split && Split.el && !Split.el.hidden) return;
    if (typeof TvPlayer !== 'object' || !TvPlayer.on() || typeof playStream !== 'function') return;
    const at = Number(self.st.t) || P.startAt || 0;
    s._mkFell = true; s._mkDvExo = true;
    feat('dv7:exo');
    try { MKLog.add('play', 'Dolby Vision profile 7: moving to the TV player screen at ' + Math.round(at) + ' s'); } catch (e) { /* ignore */ }
    try { MkNative.stop(); } catch (e) { /* ignore */ }
    setTimeout(() => { if (P.stream === s && P.ctx) { try { playStream(P.ctx, s, { startAt: at }); } catch (e) { /* ignore */ } } }, 60);
  };
  const ev = MkNative.ev.bind(MkNative);
  MkNative.ev = function (n) {
    ev(n);
    try { dv7(n, this); } catch (e) { /* keep playing here */ }
    try {
      if (!n || n.dvp !== 5 || !this.active || (n.gen && this.gen && n.gen !== this.gen)) return;
      const s = this.cur; if (!s || s._mkDv5) return; s._mkDv5 = true;
      feat('dv5:native');
      if (typeof P !== 'object' || P.stream !== s || !droid()) return;
      const c = Failover.candidates(s)[0];
      if (!c || !c._tel || c._tel.dvOnly) { feat('dv5:kept'); return; }   // no other kind of copy: this one keeps playing
      const at = Number(this.st.t) || P.startAt || 0;
      if (Failover.next(s, 'Dolby Vision profile 5', at)) feat('dv5:moved');
    } catch (e) { /* ignore */ }
  };
})();
