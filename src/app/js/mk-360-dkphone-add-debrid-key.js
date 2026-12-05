
/* 3.6.0 Add a debrid key from a phone. The TV (or computer) shows a QR code with a room code and a one-time key, as
   "Add a playlist from your phone" does. The phone picks the service, signs in there (AllDebrid: its own PIN sign-in,
   which hands back the key) or pastes the key, and sends it encrypted with that one-time key (AES-GCM). The TV checks
   the key with the service and keeps it like a key typed in Settings › Debrid. The key is never in the link, never
   stored on the phone and never counted or logged: the room only ever carries sealed bytes. */
const DebridPhone = {
  bus: null, code: '', key: '', t: 0,
  ok() { return typeof Bus !== 'undefined' && typeof appLink === 'function' && !!appLink('x') && !!(window.crypto && crypto.subtle) && typeof Vault !== 'undefined'; },
  svcs() { return Object.keys(DEBRID).sort((a, b) => DEBRID[a].label.localeCompare(DEBRID[b].label)); },
  page(k) { return `https://${String(DEBRID[k].help || '').split(' ')[0]}`; },
  // phones show the key boxes; this is for screens where typing a key is slow
  where() { return IS_TV || !(typeof TOUCH_UI !== 'undefined' && TOUCH_UI && Math.min(innerWidth, innerHeight) < 600); },
  /* Settings › Debrid: first row */
  row() {
    if (!this.where()) return '';
    return `<div class="set-row" id="dk-phone"><div><b>Add your key with your phone</b><small>Scan a code, sign in to your debrid service on your phone and the key arrives here. No typing on this screen.</small></div><div class="set-ctl"><button class="btn ${IS_TV ? 'btn-prime' : 'btn-ghost'} btn-sm" type="button" data-nav data-dkphone><i data-lucide="smartphone"></i>Use my phone</button></div></div>`;
  },
  /* the screen that gets the key */
  open() {
    this.stop();
    try { Usage.add('feat', 'dkphone_open'); } catch (e) { /* no counter */ }
    X8.layer('dkPhone', { label: 'Add your key with your phone', icon: 'zap', eyebrow: 'Debrid' });
    X8.onClose.dkPhone = () => this.stop();
    const b = X8.body('dkPhone');
    if (!this.ok()) { b.innerHTML = '<h3 class="x8-h">Add your key with your phone</h3><p class="sub">This needs MKCinema opened from its web address, such as app.mkcinema.app.</p>'; X8.open('dkPhone'); return; }
    this.code = roomCode(); this.key = b64url.enc(crypto.getRandomValues(new Uint8Array(16)));
    const link = appLink(`dkey=${this.code}.${this.key}`);
    b.innerHTML = `<h3 class="x8-h">Add your key with your phone</h3>
      <div class="dkp-wrap"><div class="qr-wrap">${QR.svg(link, { margin: 2 })}</div>
      <div class="dkp-side"><ol><li>Scan this code with your phone camera.</li><li>Pick your debrid service and sign in there, or paste your key.</li><li>Press Send. The key is checked and saved here.</li></ol>
      <p class="tour-note" id="dkpMsg" role="status">Getting a code ready…</p>
      <div class="actions"><button class="btn btn-ghost" type="button" data-nav data-x8close>Cancel</button></div></div></div>`;
    icons(); X8.open('dkPhone');
    const bus = this.bus = new Bus(`dk-${this.code}`, (m) => this.onMsg(m, bus));
    bus.connect().then((ok) => { if (this.bus === bus) this.say(ok ? 'Waiting for your phone… The code works for 10 minutes.' : 'Could not reach the link service. Check the connection and try again.'); });
    this.t = setTimeout(() => { if (this.bus === bus) { this.stop(); this.say('That code expired. Close this and open it again.'); } }, 10 * 60000);
  },
  say(t) { const el = $('#dkpMsg'); if (el) el.textContent = t; },
  stop() { clearTimeout(this.t); if (this.bus) this.bus.close(); this.bus = null; },
  async onMsg(m, bus) {
    if (bus !== this.bus) return;
    if (m.t === 'hello') { this.say('Phone connected. Finish on your phone.'); try { Usage.add('feat', 'dkphone_hello'); } catch (e) { /* no counter */ } return; }
    if (m.t !== 'key' || this.busy) return;
    this.busy = true;
    let k = '', old = '', stg = 'dec'; /* 3.20.1 mk3201dk */
    try {
      const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b64url.dec(m.iv) }, await TvLogin.aes(this.key), b64url.dec(m.data));
      stg = 'json'; const x = JSON.parse(new TextDecoder().decode(plain)); let v = String(x.key || '').trim();
      try { if (localStorage.getItem('mkc:dkClean0') !== '1') v = v.replace(/[\s\u00ad\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff]+/g, ''); } catch (e) { /* keep */ }
      k = String(x.svc || '');
      stg = !DEBRID[k] ? 'svc' : 'fmt'; if (!DEBRID[k] || !/^[\x21-\x7e]{8,400}$/.test(v)) throw new Error('bad'); stg = 'save';
      const d = DEBRID[k]; old = Vault.cfg()[k] || '';
      this.say(`Checking your ${d.label} key…`);
      Vault.save(k, v);
      let who = '';
      try { who = await Vault.test(k); }
      catch (e) {
        Vault.save(k, old);
        const net = /timed out|relay|network|failed to fetch|load failed|HTTP 5/i.test(String(e && e.message || e));
        try { Usage.add('feat', `dkphone_fail:${net ? 'net' : 'key'}`); } catch (er) { /* no counter */ }
        bus.send({ t: 'fail', msg: net ? `Could not reach ${d.label} to check the key. Try again in a moment.` : `${d.label} did not accept this key. Copy the whole key again, with nothing before or after it.` });
        this.say(net ? `Could not reach ${d.label}. Try again on your phone.` : `${d.label} did not accept that key. Try again on your phone.`); return;
      }
      stg = 'after'; bus.send({ t: 'done', who: String(who || '').slice(0, 120) });
      try { Usage.add('feat', 'dkphone_ok'); } catch (e) { /* no counter */ }
      this.stop(); X8.close('dkPhone');
      const addon = (() => { try { return typeof StreamsNudge !== 'undefined' ? StreamsNudge.own() : true; } catch (e) { return true; } })();
      toast(addon ? `${d.label} connected. Torrent results now play.` : `${d.label} connected. Now add a stream addon so there is something to play.`, 'ok', 5000);
      this.refresh();
    } catch (e) { try { Usage.add('feat', 'dkphone_fail:read'); if (localStorage.getItem('mkc:countOnceOff') !== '1') Usage.add('feat', `dkphone_fail:read:${stg}`); } catch (er) { /* no counter */ } bus.send({ t: 'fail', msg: 'This screen could not read that. Scan the code again.' }); }
    finally { this.busy = false; }
  },
  refresh() {
    try { const s = $('#settings'); if (s && !s.hidden && typeof renderSettingsBody === 'function') renderSettingsBody(); } catch (e) { /* settings closed */ }
  },

  /* ---- the phone, opened from the QR code ---- */
  join(code, key) {
    if (!/^[A-Z0-9]{6}$/.test(code) || !key) { toast('That code is not complete. Scan it again.', 'err'); return; }
    try { Usage.add('feat', 'dkphone_join'); } catch (e) { /* no counter */ }
    const body = $('#castBody'); openLayer('castLayer');
    let svc = '', sent = 0, pin = null;
    const msg = (t) => { const el = $('#dkp-msg'); if (el) el.textContent = t; };
    const amsg = (t) => { const el = $('#dkp-amsg') || $('#dkp-msg'); if (el) el.textContent = t; };
    const stopPin = () => { if (pin) { clearInterval(pin.iv); pin = null; } };
    const fin = (t) => { stopPin(); body.innerHTML = `<h2>Key sent</h2><p class="sub">${esc(t)}</p><p class="sub">You can put your phone down. Nothing was kept on this phone.</p>`; setTimeout(() => { bus.close(); closeLayer('castLayer'); }, 4000); };
    const bus = new Bus(`dk-${code}`, (m) => {
      if (m.t === 'done') { sent = 0; try { toast('Key sent', 'ok'); } catch (e) { /* toast gone */ } fin(m.who ? `Connected: ${String(m.who).slice(0, 120)}` : 'Connected.'); }
      else if (m.t === 'fail') { sent = 0; const s = $('#dkp-send'); if (s) s.disabled = false; msg(m.msg || 'The other screen could not read that. Scan the code again.'); }
    });
    const ready = bus.connect().then((ok) => { bus.send({ t: 'hello' }); return ok; });
    const send = async (v) => {
      v = String(v || '').trim();
      if (!svc) { msg('Pick your debrid service first.'); return; }
      if (!v) { msg(`Paste your ${DEBRID[svc].label} key first.`); return; }
      const btn = $('#dkp-send'); if (btn) btn.disabled = true; msg('Sending…');
      try {
        if (!(await ready)) throw new Error('offline');
        const iv = crypto.getRandomValues(new Uint8Array(12));
        const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await TvLogin.aes(key), new TextEncoder().encode(JSON.stringify({ svc, key: v })));
        bus.send({ t: 'key', iv: b64url.enc(iv), data: b64url.enc(new Uint8Array(data)) });
        msg('Sent. Checking the key…');
        const mine = ++sent;
        setTimeout(() => { if (sent === mine) { sent = 0; const s = $('#dkp-send'); if (s) s.disabled = false; msg('No answer yet. Is the code still on the other screen? Try again.'); } }, 30000);
      } catch (er) { if (btn) btn.disabled = false; msg('Could not reach the other screen. Check this phone’s connection and try again.'); }
    };
    /* AllDebrid's own PIN sign-in: approve on alldebrid.com and it hands back the key, nothing to copy */
    const adPin = async () => {
      stopPin(); const go = $('#dkp-ad');
      const tab = window.open('about:blank', '_blank'); // opened on the tap itself, so phone browsers allow it
      try {
        if (go) go.disabled = true; amsg('Asking AllDebrid for a sign-in code…');
        const r = await Vault.call('https://api.alldebrid.com/v4/pin/get?agent=mkcinema'), d = r.data || {};
        if (!d.pin || !d.check || !/^https:\/\/alldebrid\.com\//.test(d.user_url || '')) throw new Error('no code');
        if (tab) tab.location.href = d.user_url; else window.open(d.user_url, '_blank');
        amsg(`Sign in on the AllDebrid page and confirm code ${d.pin}. Then come back here.`);
        const until = Date.now() + Math.min(600, Number(d.expires_in) || 600) * 1000;
        pin = { iv: setInterval(async () => {
          if (!pin || pin.busy) return;
          if (Date.now() > until) { stopPin(); if (go) go.disabled = false; amsg('That AllDebrid code expired. Press Sign in with AllDebrid again.'); return; }
          pin.busy = true;
          try { const c = await Vault.call(`https://api.alldebrid.com/v4/pin/check?agent=mkcinema&check=${encodeURIComponent(d.check)}&pin=${encodeURIComponent(d.pin)}`), x = c.data || {};
            if (x.activated && x.apikey) { const k = x.apikey; stopPin(); amsg('Signed in. Sending the key…'); await send(k); return; } }
          catch (e) { /* not yet, or a blip: ask again */ }
          if (pin) pin.busy = false;
        }, 3000) };
      } catch (e) { try { tab && tab.close(); } catch (er) { /* closed */ } if (go) go.disabled = false; amsg('AllDebrid did not answer. Paste your key below instead.'); }
    };
    const paint = () => {
      const d = svc && DEBRID[svc];
      body.innerHTML = `<h2>Add a debrid key</h2><p class="sub">The key goes straight to the screen that showed the code, encrypted. Nothing is kept on this phone.</p>
        <b class="dkp-or" style="display:block">Your service</b>
        <div class="segc dkp-svc" role="radiogroup" aria-label="Debrid service">${this.svcs().map((k) => `<button type="button" role="radio" aria-checked="${svc === k}" data-dkps="${k}" class="${svc === k ? 'on' : ''}" translate="no">${esc(DEBRID[k].label)}</button>`).join('')}</div>
        ${!d ? '<p class="tour-note" id="dkp-msg" role="status"></p>' : `
        ${svc === 'ad' ? `<div class="dkp-step"><button class="btn btn-prime" type="button" id="dkp-ad"><i data-lucide="log-in"></i>Sign in with AllDebrid</button><p class="tour-note" id="dkp-amsg" role="status"></p></div><p class="dkp-or">Or paste your key</p>` : ''}
        <div class="dkp-step"><b>1. Copy your key</b><div class="inrow"><a class="btn btn-ghost btn-sm" href="${esc(this.page(svc))}" target="_blank" rel="noopener"><i data-lucide="external-link"></i>Open ${esc(d.label)} key page</a></div><small class="gs-note">Sign in there if asked, then copy the API key.</small></div>
        <form id="dkpForm" autocomplete="off" class="dkp-step"><b>2. Paste it and send</b><div class="inrow"><input class="inp mono" id="dkp-key" type="password" spellcheck="false" autocapitalize="off" autocomplete="off" placeholder="API key" aria-label="${esc(d.label)} API key">${navigator.clipboard && navigator.clipboard.readText ? '<button class="btn btn-ghost btn-sm" type="button" id="dkp-paste"><i data-lucide="clipboard-paste"></i>Paste key</button>' : ''}</div>
          <p class="tour-note" id="dkp-msg" role="status"></p>
          <div class="actions"><button class="btn ${svc === 'ad' ? 'btn-ghost' : 'btn-prime'}" type="submit" id="dkp-send"><i data-lucide="send"></i>Send</button></div></form>`}`;
      icons();
      $$('[data-dkps]', body).forEach((b) => b.addEventListener('click', () => { stopPin(); svc = b.dataset.dkps; paint(); }));
      const ad = $('#dkp-ad'); if (ad) ad.addEventListener('click', adPin);
      const p = $('#dkp-paste'); if (p) p.addEventListener('click', async () => { try { const t = await navigator.clipboard.readText(); $('#dkp-key').value = String(t || '').trim(); } catch (e) { msg('Press and hold the box, then Paste.'); } });
      const f = $('#dkpForm'); if (f) f.addEventListener('submit', (e) => { e.preventDefault(); send($('#dkp-key').value); });
    };
    paint();
    setTimeout(() => { stopPin(); bus.close(); }, 10 * 60000);
  },
};
(() => {
  // the QR link: #dkey=CODE.KEY (other links keep their own handling)
  const h0 = Deep.handle;
  Deep.handle = function () {
    if (location.hash.startsWith('#dkey=')) { const h = location.hash.slice(6); history.replaceState(null, '', location.pathname); const [code, key] = h.split('.'); DebridPhone.join(String(code || '').toUpperCase(), key); return Promise.resolve(); }
    return h0.apply(this, arguments);
  };
  addEventListener('hashchange', () => { if (location.hash.startsWith('#dkey=')) Deep.handle(); });
  if (location.hash.startsWith('#dkey=')) { const t = (n) => { if ((!document.getElementById('castBody') || !(typeof S !== 'undefined' && S.booted)) && n < 40) setTimeout(() => t(n + 1), 400); else if (location.hash.startsWith('#dkey=')) Deep.handle(); }; setTimeout(() => t(0), 600); }
  // every "Use my phone" button
  document.addEventListener('click', (e) => { const b = e.target.closest('[data-dkphone]'); if (!b) return; e.preventDefault(); DebridPhone.open(); });
  // Get started guide, debrid step: on a TV the phone way comes first and typing is the fallback; elsewhere it is offered after the paste box
  for (const G of [typeof Guide240 !== 'undefined' ? Guide240 : null, typeof Guide !== 'undefined' ? Guide : null]) {
    if (!G || typeof G.debridStep !== 'function' || G.debridStep.dk) continue;
    const g0 = G.debridStep;
    G.debridStep = function () {
      const html = g0.apply(this, arguments);
      if (!DebridPhone.where()) return html;
      const btn = `<div class="inrow"><button class="btn ${IS_TV ? 'btn-prime' : 'btn-ghost'} btn-sm" type="button" data-nav data-dkphone><i data-lucide="smartphone"></i>Add with my phone</button></div>`;
      if (!IS_TV) { const k = html.indexOf('<div class="inrow"><button class="btn btn-ghost btn-sm" type="button" id="gsNoDebrid"'), add = `<p class="dkp-or">Or use your phone</p>${btn}`; return k < 0 ? html + add : html.slice(0, k) + add + html.slice(k); }
      const i = html.indexOf('<ol class="gs-list">'), j = html.indexOf('</ol>');
      return i < 0 || j < 0 ? btn + html : `${html.slice(0, i)}${btn}<small class="gs-note">Scan a code and sign in to your service on your phone. No typing on the TV.</small><p class="dkp-or">Or type it here</p>${html.slice(i)}`;
    };
    G.debridStep.dk = 1;
  }
})();
