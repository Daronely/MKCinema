
/* ---------------- 3.4.2 Private DNS (Android / Android TV / Fire TV app 1.17.20+, Windows 1.6.5+, Mac 1.3.3+) ----------------
   Settings › Streams & addons › Private DNS. The app looks up the addresses of addons, services and video hosts over
   an encrypted DNS-over-HTTPS connection (Cloudflare, Quad9, Google or the person's own address) instead of the
   network's DNS; the page, the player and the app's own requests all follow it (see the native PrivateDns / doh code).
   If the service can't be reached the app falls back to the network's DNS. Off until the person picks a service.
   Browsers, iPhone/iPad and Samsung/LG TVs can't do this for a web page, so the rows only appear in the apps.
   The choice lives in the app on that device (not synced): it is a property of the network the device is on.
   Android applies a change at once; Windows and Mac apply it after a restart, which is offered. */
const MkDns = {
  st: null,
  NAMES: { cloudflare: 'Cloudflare', quad9: 'Quad9', google: 'Google' },
  droid() { try { return !!(window.MKAndroid && typeof MKAndroid.dnsGet === 'function'); } catch (e) { return false; } },
  desk() { try { return !!(window.MKDesktop && MKDesktop.dns); } catch (e) { return false; } },
  can() { return (this.droid() || this.desk()) && !(this.st && this.st.supported === false); },
  async load() {
    try {
      if (this.droid()) this.st = JSON.parse(MKAndroid.dnsGet() || '{}');
      else if (this.desk()) this.st = await MKDesktop.dns.get();
    } catch (e) { /* older app: no rows */ }
    return this.st;
  },
  name(s) { s = s || this.st || {}; return this.NAMES[s.mode] || (s.url ? String(s.url).replace(/^https:\/\//, '').split(/[/:]/)[0] : ''); },
  redraw() { if (typeof renderSettings === 'function' && $('#settings') && !$('#settings').hidden) try { renderSettings(); } catch (e) { /* ignore */ } },
  async save(c) {
    try {
      let r;
      if (this.droid()) { r = MKAndroid.dnsSet(JSON.stringify(c)); if (/^error:/.test(r)) throw new Error(r.replace(/^error:\s*/, '')); r = JSON.parse(r); }
      else r = await MKDesktop.dns.set(c);
      this.st = r;
    } catch (e) {
      toast(/https:\/\//.test(String(e && e.message)) ? 'Type a DNS-over-HTTPS address starting with https://' : 'Couldn’t save Private DNS. Try again.', 'err', 4200);
      return false;
    }
    this.redraw();
    if (this.desk()) { if (this.st && this.st.restart) this.offerRestart(); }
    else toast(c.mode === 'off' ? 'Private DNS is off' : `Private DNS on: ${this.name(c)}`, 'ok', 2800);
    return true;
  },
  pick(v) {
    if (v === 'custom') {
      const st = this.st || {};
      if (st.mode === 'custom' && st.url) return;
      this.st = { ...st, mode: 'custom' }; // saved once the address is typed
      this.redraw();
      toast('Type your DNS-over-HTTPS address below', 'info', 3200);
      return;
    }
    this.save({ mode: v });
  },
  async offerRestart() {
    const ok = await Gate.ask({ icon: 'rotate-ccw', eyebrow: 'Private DNS', title: 'Restart MKCinema to use it?',
      html: 'This computer’s app starts using your choice after a restart. It takes a few seconds.', yes: 'Restart now', no: 'Later', timeout: 30000 });
    if (ok) { try { await MKDesktop.dns.restart(); } catch (e) { toast('Close and open MKCinema to use Private DNS.', 'info', 5000); } }
  },
  async check(btn) {
    const st = this.st || {};
    if (btn && btn.disabled) return; if (btn) btn.disabled = true;
    toast('Checking Private DNS…', 'info', 9000, 'dnscheck');
    // 3.10.5: the Android check holds the page until the DNS service answers, so let the message paint first
    await new Promise((z) => requestAnimationFrame(() => setTimeout(z, 60)));
    let r = {};
    try {
      try { r = this.droid() ? JSON.parse(MKAndroid.dnsTest('') || '{}') : await MKDesktop.dns.test(); } catch (e) { r = {}; }
      const n = r.name || this.name(st);
      if (r.ok) toast(`Private DNS works: ${n} answered in ${Math.max(1, Math.round(r.ms || 0))} ms`, 'ok', 4200, 'dnscheck');
      else toast(`Couldn’t reach ${n}. MKCinema uses your network’s DNS until it can.`, 'err', 5200, 'dnscheck');
      if (!r.ok) try { Health.add('note:dns_check_fail', 5); } catch (x) { /* no counts */ } // 3.10.5: a failing check was invisible
    } finally { if (btn) btn.disabled = false; }
  },
  rows() {
    if (!this.can()) return [];
    if (!this.st && this.droid()) { try { this.st = JSON.parse(MKAndroid.dnsGet() || '{}'); } catch (e) { this.st = {}; } }
    const s = this.st || { mode: 'off' }, mode = s.mode || 'off';
    // grouped under "Private DNS" by SetTidy.PLAN.streams (no group row here: it would pull in the rows that follow)
    const r = [{ key: 'privDns', label: 'Private DNS', help: 'The app and its player look up addons, services and video hosts over an encrypted connection (DNS over HTTPS) instead of your internet provider’s DNS. Your provider can’t read or change those lookups, and it helps when its DNS is slow or can’t find a service. If the service can’t be reached, your network’s DNS is used, so nothing stops. It is not a VPN.',
        type: 'select', options: [['off', 'Off (your network’s DNS)'], ['cloudflare', 'Cloudflare'], ['quad9', 'Quad9'], ['google', 'Google'], ['custom', 'Your own address']], get: () => mode, set: (v) => this.pick(v) }];
    if (mode === 'custom') r.push({ key: 'privDnsUrl', label: 'DNS-over-HTTPS address', help: 'The address your DNS service gives for DNS over HTTPS, such as https://dns.example/dns-query', type: 'text', get: () => s.url || '', set: (v) => { if (v) this.save({ mode: 'custom', url: v }); } });
    if (mode !== 'off' && (mode !== 'custom' || s.url)) r.push({ key: 'privDnsCheck', label: 'Check Private DNS', help: 'Asks the DNS service for one address and says how long it took.', type: 'button', text: 'Check', icon: 'shield-check', run: (b) => this.check(b) });
    if (this.desk() && s.restart) r.push({ key: 'privDnsRestart', label: 'Restart to apply', help: 'MKCinema on this computer starts using your choice after a restart.', type: 'button', text: 'Restart now', icon: 'rotate-ccw', run: () => this.offerRestart() });
    return r;
  },
  init() { if (this.desk()) this.load(); },
};
window.MkDns = MkDns;
MkDns.init();
