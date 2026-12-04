/* 3.12.2 Dolby Vision on the Android app's built-in player. Profile 5 "DV" copies (most web releases) have no HDR10
   picture underneath, and the Android player cannot rebuild their colors, so they show green and purple. On the Android
   app such copies now rank below every other copy, and when the player reports profile 5 (app 1.19.2+) while another
   copy of the film exists, it moves to that copy at the same second. Rollback: localStorage mkc:dvnOff=1 */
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
  const ev = MkNative.ev.bind(MkNative);
  MkNative.ev = function (n) {
    ev(n);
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
