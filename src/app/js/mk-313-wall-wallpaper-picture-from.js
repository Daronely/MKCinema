
/* 3.13 Wallpaper. A picture from this phone or computer (or sent to the TV from a phone) behind Home and the pages.
   The picture lives only on the device that shows it (IndexedDB mkc-wall). Nothing about it is stored online: a picture
   sent from a phone travels over the realtime link sealed with a one-time key that only the QR code carries, straight
   to the screen, and the link keeps nothing. Choices (picture, dim, blur, fit) are per device and never sync.
   Never behind video or over the Home banner. Off switch: localStorage mkc:wallOff=1. */
const MkWall = {
  MAX: 12, ID: 'wallPanel',
  DIM: [['light', 'Low', 0.32], ['medium', 'Medium', 0.55], ['strong', 'High', 0.74]],
  BLUR: [['off', 'Off', 0], ['soft', 'Soft', 1], ['strong', 'Strong', 2.6]],
  FIT: [['fill', 'Fill screen'], ['whole', 'Whole picture']],
  ids: [], urls: [], cur: '',
  off() { try { return localStorage.getItem('mkc:wallOff') === '1'; } catch (e) { return false; } },
  cfg() {
    const c = Store.raw.get('wall', {}) || {}, pick = (v, l, d) => (l.some((x) => x[0] === v) ? v : d);
    return { on: typeof c.on === 'string' ? c.on : '', dim: pick(c.dim, this.DIM, 'medium'), blur: pick(c.blur, this.BLUR, 'soft'), fit: pick(c.fit, this.FIT, 'fill') };
  },
  setCfg(p) { const c = Object.assign(this.cfg(), p); Store.raw.set('wall', c); return c; },
  /* ---- the picture store (this device only) ---- */
  idb() {
    if (!this._db) this._db = new Promise((res, rej) => {
      try { const o = indexedDB.open('mkc-wall', 1); o.onupgradeneeded = () => { const d = o.result; if (!d.objectStoreNames.contains('pics')) d.createObjectStore('pics', { keyPath: 'id' }); if (!d.objectStoreNames.contains('ready')) d.createObjectStore('ready', { keyPath: 'k' }); }; o.onsuccess = () => res(o.result); o.onerror = () => rej(o.error); } catch (e) { rej(e); }
    });
    return this._db;
  },
  async req(store, mode, fn) {
    const db = await this.idb();
    return new Promise((res, rej) => { const t = db.transaction(store, mode), r = fn(t.objectStore(store)); t.oncomplete = () => res(r ? r.result : undefined); t.onerror = () => rej(t.error); t.onabort = () => rej(t.error || new Error('abort')); });
  },
  async loadIds() { try { this.ids = ((await this.req('pics', 'readonly', (s) => s.getAllKeys())) || []).map(String).sort().reverse(); } catch (e) { this.ids = []; } return this.ids; },
  get(id) { return this.req('pics', 'readonly', (s) => s.get(id)).catch(() => null); },
  /* the size this screen needs: a TV gets 1280 px (memory is tight there and the picture sits under a dim), others their own screen */
  long() {
    if (IS_TV) return 1280;
    const d = Math.min(2, window.devicePixelRatio || 1), s = Math.max(screen.width || innerWidth, screen.height || innerHeight, innerWidth, innerHeight) * d;
    return Math.max(1280, Math.min(2560, Math.round(s)));
  },
  img(blob, ms) {
    return new Promise((res, rej) => {
      const u = URL.createObjectURL(blob), im = new Image(); let done = false;
      const fin = (ok) => { if (done) return; done = true; clearTimeout(t); URL.revokeObjectURL(u); if (ok && im.naturalWidth) res(im); else rej(new Error('image')); };
      const t = setTimeout(() => fin(false), ms || 30000);
      im.onload = () => fin(true); im.onerror = () => fin(false); im.src = u;
    });
  },
  toBlob(c, q) { return new Promise((res, rej) => c.toBlob((b) => { if (b) res(b); else rej(new Error('encode')); }, 'image/jpeg', q || 0.85)); },
  async encode(blob, long, q) {
    const im = await this.img(blob), w = im.naturalWidth, h = im.naturalHeight, k = Math.min(1, (long || this.long()) / Math.max(w, h)), t = Math.min(1, 320 / Math.max(w, h));
    const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k));
    const x = c.getContext('2d'); x.fillStyle = '#000'; x.fillRect(0, 0, c.width, c.height); x.imageSmoothingQuality = 'high'; x.drawImage(im, 0, 0, c.width, c.height);
    const big = await this.toBlob(c, q || 0.85);
    c.width = Math.max(1, Math.round(w * t)); c.height = Math.max(1, Math.round(h * t)); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
    const thumb = await this.toBlob(c, 0.8); const W = Math.round(w * k), H = Math.round(h * k); c.width = c.height = 0; im.removeAttribute('src');
    return { id: `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, blob: big, thumb, w: W, h: H, at: Date.now() };
  },
  async add(blob, use) {
    await this.loadIds();
    const rec = await this.encode(blob);
    await this.req('pics', 'readwrite', (s) => s.put(rec));
    // the oldest pictures leave first once there are more than 12
    const ids = await this.loadIds();
    for (const id of ids.slice(this.MAX)) if (id !== this.cfg().on) await this.req('pics', 'readwrite', (s) => s.delete(id)).catch(() => {});
    await this.loadIds();
    if (use !== false) await this.use(rec.id);
    return rec.id;
  },
  async remove(id) {
    await this.req('pics', 'readwrite', (s) => s.delete(id)).catch(() => {});
    await this.loadIds();
    if (this.cfg().on === id) await this.use('');
  },
  /* ---- what the screen shows: the picture drawn once at screen size, blurred and framed, then kept ready ---- */
  key(c) { return `${c.on}|${c.blur}|${c.fit}|${IS_TV ? 't' : innerWidth > innerHeight ? 'w' : 'p'}|${this.long()}`; },
  async render(c) {
    const rec = await this.get(c.on); if (!rec || !rec.blob) return null;
    const im = await this.img(rec.blob), w = im.naturalWidth, h = im.naturalHeight;
    const land = IS_TV || innerWidth >= innerHeight, L = this.long(), W = land ? L : Math.round(L * Math.min(innerWidth, innerHeight) / Math.max(innerWidth, innerHeight)), H = land ? Math.round(L * 9 / 16) : L;
    const c2 = document.createElement('canvas'); c2.width = W; c2.height = H; const x = c2.getContext('2d'); x.imageSmoothingQuality = 'high';
    const cover = (img, iw, ih) => { const k = Math.max(W / iw, H / ih); x.drawImage(img, (W - iw * k) / 2, (H - ih * k) / 2, iw * k, ih * k); };
    const soft = (n) => { // an even blur with no canvas filter (old TVs lack it): halve down to 1/n, then double back up, step by step
      const steps = []; let cw = W, ch = H, src = c2;
      while (cw / 2 >= W / n && ch / 2 >= 2) { cw = Math.round(cw / 2); ch = Math.round(ch / 2); const t = document.createElement('canvas'); t.width = cw; t.height = ch; const tx = t.getContext('2d'); tx.imageSmoothingQuality = 'high'; tx.drawImage(src, 0, 0, cw, ch); steps.push(t); src = t; }
      for (let j = steps.length - 2; j >= 0; j--) { const t = steps[j], tx = t.getContext('2d'); tx.drawImage(src, 0, 0, t.width, t.height); src = t; }
      x.drawImage(src, 0, 0, W, H); steps.forEach((t) => { t.width = t.height = 0; });
    };
    const bl = (this.BLUR.find((b) => b[0] === c.blur) || [0, 0, 0])[2];
    if (c.fit === 'whole' && Math.abs(Math.log((w / h) / (W / H))) > Math.log(1.15)) {
      cover(im, w, h); soft(32); x.fillStyle = 'rgba(0,0,0,.35)'; x.fillRect(0, 0, W, H);
      const k = Math.min(W * 0.96 / w, H * 0.96 / h), dw = w * k, dh = h * k;
      if (bl) { // blur the framed picture on its own canvas, then place it
        const f = document.createElement('canvas'); f.width = Math.round(dw); f.height = Math.round(dh); const fx = f.getContext('2d'); fx.drawImage(im, 0, 0, f.width, f.height);
        let src = f; const st = []; for (let n = 2; n <= 8 * bl; n *= 2) { const a = document.createElement('canvas'); a.width = Math.max(2, Math.round(f.width / n)); a.height = Math.max(2, Math.round(f.height / n)); a.getContext('2d').drawImage(src, 0, 0, a.width, a.height); st.push(a); src = a; }
        for (let j = st.length - 2; j >= 0; j--) { st[j].getContext('2d').drawImage(src, 0, 0, st[j].width, st[j].height); src = st[j]; }
        fx.imageSmoothingQuality = 'high'; fx.drawImage(src, 0, 0, f.width, f.height); st.forEach((a) => { a.width = a.height = 0; });
        x.drawImage(f, (W - dw) / 2, (H - dh) / 2, dw, dh); f.width = f.height = 0;
      } else x.drawImage(im, (W - dw) / 2, (H - dh) / 2, dw, dh);
    } else { cover(im, w, h); if (bl) soft(Math.round(8 * bl)); }
    im.removeAttribute('src');
    const out = await this.toBlob(c2, 0.86); c2.width = c2.height = 0;
    return out;
  },
  layer() {
    let el = document.getElementById('mkWall');
    if (!el) { el = document.createElement('div'); el.id = 'mkWall'; el.setAttribute('aria-hidden', 'true'); document.body.insertBefore(el, document.body.firstChild); }
    return el;
  },
  dimCss(c) { const d = (this.DIM.find((x) => x[0] === c.dim) || this.DIM[1])[2]; this.layer().style.setProperty('--wd', d); return d; },
  async apply() {
    const html = document.documentElement, c = this.cfg(), seq = (this.seq = (this.seq || 0) + 1);
    if (this.off() || !c.on) { html.classList.remove('mk-wall'); const el = document.getElementById('mkWall'); if (el) { el.style.backgroundImage = ''; } if (this.cur) { URL.revokeObjectURL(this.cur); this.cur = ''; } return false; }
    this.dimCss(c);
    try {
      const k = this.key(c);
      let r = await this.req('ready', 'readonly', (s) => s.get('now')).catch(() => null), blob = r && r.key === k && r.blob;
      if (!blob) { blob = await this.render(c); if (!blob) { this.setCfg({ on: '' }); html.classList.remove('mk-wall'); return false; } await this.req('ready', 'readwrite', (s) => s.put({ k: 'now', key: k, blob })).catch(() => {}); }
      if (seq !== this.seq) return false;
      const u = URL.createObjectURL(blob), el = this.layer();
      await new Promise((res) => { const im = new Image(); im.onload = im.onerror = () => res(); im.src = u; }); // decoded before it shows: no half-drawn frame
      if (seq !== this.seq) { URL.revokeObjectURL(u); return false; }
      el.style.backgroundImage = `url("${u}")`;
      if (this.cur) { const old = this.cur; setTimeout(() => URL.revokeObjectURL(old), 1500); }
      this.cur = u; html.classList.add('mk-wall');
      return true;
    } catch (e) { return false; }
  },
  async use(id) { this.setCfg({ on: id || '' }); try { Usage.add('feat', id ? 'wall:on' : 'wall:off'); } catch (e) { /* no counter */ } return this.apply(); },
  pick(cb) {
    const i = document.createElement('input'); i.type = 'file'; i.accept = 'image/*'; i.hidden = true;
    i.addEventListener('change', () => { const f = i.files && i.files[0]; i.remove(); if (f) cb(f); });
    document.body.appendChild(i); i.click();
  },
  okFile(f) { return f && (/^image\//.test(f.type) || /\.(jpe?g|png|webp|gif|avif|bmp|heic|heif)$/i.test(f.name || '')); },
  /* ---- the panel: Settings › Appearance › Wallpaper ---- */
  async open() {
    await this.loadIds();
    const el = X8.layer(this.ID, { label: 'Wallpaper', icon: 'image', eyebrow: 'Wallpaper' });
    const m = el.querySelector('.x8-modal'); if (m) m.classList.add('wp-modal');
    X8.onClose[this.ID] = () => this.drop();
    this.paint(); X8.open(this.ID);
    if (IS_TV) setTimeout(() => { const f = $(`#${this.ID} .wp-th.on`) || $(`#${this.ID} [data-wp]`); if (f) Nav.focus(f, true); }, 80);
  },
  drop() { this.urls.forEach((u) => URL.revokeObjectURL(u)); this.urls = []; },
  chips(k, list, cur) { return `<div class="ls-chips" role="radiogroup">${list.map((o) => `<button class="chip${o[0] === cur ? ' on' : ''}" type="button" role="radio" data-nav data-wp="${k}:${o[0]}" aria-checked="${o[0] === cur}">${esc(o[1])}</button>`).join('')}</div>`; },
  paint(focusKey) {
    const b = X8.body(this.ID); if (!b) return;
    const c = this.cfg(), mine = !!c.on && this.ids.includes(c.on), phoneOk = typeof Bus !== 'undefined' && typeof appLink === 'function' && !!appLink('x') && !!(window.crypto && crypto.subtle);
    const d = (this.DIM.find((x) => x[0] === c.dim) || this.DIM[1])[2];
    b.innerHTML = `<h2 class="x8-h">Wallpaper</h2>
      <div class="wp-wrap">
        <div class="wp-pv" style="--wd:${d}" aria-hidden="true"><div class="wp-hero"><b></b><i></i></div><div class="wp-row"><span></span><span></span><span></span><span></span><span></span><span></span></div></div>
        <div class="wp-grp"><h3>Your pictures</h3><div class="wp-grid">
          <button class="wp-th none${mine ? '' : ' on'}" type="button" data-nav data-wp="use:" aria-pressed="${!mine}">None<span class="wp-ok"><i data-lucide="check"></i></span></button>
          ${this.ids.map((id) => `<button class="wp-th${c.on === id ? ' on' : ''}" type="button" data-nav data-wp="use:${esc(id)}" data-wph="${esc(id)}" aria-label="Use this picture" aria-pressed="${c.on === id}"><span class="wp-ok"><i data-lucide="check"></i></span></button>`).join('')}
        </div></div>
        <div class="wp-acts">
          ${IS_TV ? '' : `<button class="btn ${this.ids.length ? 'btn-ghost' : 'btn-prime'} btn-sm" type="button" data-nav data-wp="add:1"${this.busy ? ' disabled' : ''}><i data-lucide="image-plus"></i>Add a picture</button>`}
          ${phoneOk && (IS_TV || !TOUCH_UI) ? `<button class="btn ${IS_TV ? 'btn-prime' : 'btn-ghost'} btn-sm" type="button" data-nav data-wp="recv:1"><i data-lucide="smartphone"></i>Send one from your phone</button>` : ''}
          ${mine ? '<button class="btn btn-ghost btn-sm" type="button" data-nav data-wp="rm:1"><i data-lucide="trash-2"></i>Remove this picture</button>' : ''}
          ${this.busy ? '<span class="wp-note" aria-live="polite">Getting it ready…</span>' : ''}
        </div>
        ${mine ? `<div class="wp-ctl">
          <div class="wp-grp"><h3>Dim</h3>${this.chips('dim', this.DIM, c.dim)}</div>
          <div class="wp-grp"><h3>Blur</h3>${this.chips('blur', this.BLUR, c.blur)}</div>
          <div class="wp-grp"><h3>Fit</h3>${this.chips('fit', this.FIT, c.fit)}</div>
        </div>` : ''}
        <p class="wp-note">${IS_TV ? 'Shows behind Home and the menus, never behind a film. Pictures stay on this TV and are never stored online.' : 'Shows behind Home and the menus, never behind a film. Pictures stay on this device and are never stored online.'}</p>
      </div>`;
    icons(); this.thumbs(c);
    b.onclick = (e) => { const t = e.target.closest('[data-wp]'); if (t && !t.disabled) this.act(t.dataset.wp); };
    const f = focusKey && $(`[data-wp="${CSS.escape(focusKey)}"]`, b);
    if (f) { if (IS_TV) Nav.focus(f, true); else f.focus({ preventScroll: true }); }
  },
  async thumbs(c) {
    this.drop();
    for (const t of $$(`#${this.ID} [data-wph]`)) {
      const rec = await this.get(t.dataset.wph); if (!rec || !t.isConnected) continue;
      const u = URL.createObjectURL(rec.thumb || rec.blob); this.urls.push(u); t.style.backgroundImage = `url("${u}")`;
      if (t.dataset.wph === c.on) { const pv = $(`#${this.ID} .wp-pv`); if (pv) pv.style.backgroundImage = `url("${u}")`; }
    }
  },
  async act(k0) {
    const i = k0.indexOf(':'), k = k0.slice(0, i), v = k0.slice(i + 1);
    if (k === 'use') { await this.use(v); this.paint(k0); return; }
    if (k === 'add') {
      this.pick(async (f) => {
        if (!this.okFile(f)) { toast('Pick a picture (JPEG, PNG or WebP)', 'err'); return; }
        this.busy = true; this.paint();
        try { const id = await this.add(f); this.busy = false; this.paint(`use:${id}`); toast('Done. This is your wallpaper now.', 'ok'); }
        catch (e) { this.busy = false; this.paint('add:1'); toast('That picture couldn’t be opened here. Try a JPEG or PNG.', 'err', 5000); }
      });
      return;
    }
    if (k === 'recv') { this.receive(); return; }
    if (k === 'rm') {
      const id = this.cfg().on;
      Gate.ask({ icon: 'trash-2', eyebrow: 'Wallpaper', title: 'Remove this picture?', yes: 'Remove', no: 'Keep', html: 'It comes off this device. The photo in your gallery stays where it is.' })
        .then(async (y) => { if (y === true) { await this.remove(id); this.paint('use:'); } });
      return;
    }
    if (k === 'dim') { this.setCfg({ dim: v }); this.dimCss(this.cfg()); this.paint(k0); return; }
    if (k === 'blur' || k === 'fit') { this.setCfg({ [k]: v }); this.paint(k0); await this.apply(); }
  },
  /* ---- a picture from a phone: this screen shows a QR code (room code + one-time key in the link's # part, which
     never reaches any server). The phone seals the picture with that key and sends it in pieces over the realtime
     link; this screen opens it, keeps it on this device and shows it. The link stores nothing. ---- */
  receive() {
    this.stopRx();
    X8.layer('wallRecv', { label: 'Send a picture from your phone', icon: 'smartphone', eyebrow: 'Wallpaper' });
    X8.onClose.wallRecv = () => this.stopRx();
    const b = X8.body('wallRecv'), code = roomCode(), key = b64url.enc(crypto.getRandomValues(new Uint8Array(16)));
    const link = this.rxLink = appLink(`wpsend=${code}.${key}`);
    let qr = ''; try { qr = QR.svg(link, { margin: 2 }); } catch (e) { qr = ''; }
    b.innerHTML = `<h3 class="x8-h">Send a picture from your phone</h3>
      <div class="dkp-wrap wp-send">${qr ? `<div class="qr-wrap">${qr}</div>` : ''}
      <div class="dkp-side"><ol><li>Scan this code with your phone camera.</li><li>Pick a picture from your phone.</li><li>Press Send. It becomes the wallpaper here.</li></ol>
      <p class="tour-note" id="wpRxMsg" role="status">Getting a code ready…</p>
      <p class="wp-note">The picture travels encrypted straight to this ${IS_TV ? 'TV' : 'screen'} and is never stored online.</p>
      <div class="actions"><button class="btn btn-ghost" type="button" data-nav data-x8close>Cancel</button></div></div></div>`;
    icons(); X8.open('wallRecv');
    if (typeof Remote !== 'undefined' && Remote.hintEl && Remote.unhint) Remote.unhint();
    if (IS_TV) setTimeout(() => { const f = $('#wallRecv [data-x8close].btn'); if (f) Nav.focus(f, true); }, 60);
    const say = (t) => { const el = $('#wpRxMsg'); if (el) el.textContent = t; };
    const parts = { of: 0, d: [] };
    let busy = false;
    const bus = this.rx = new Bus(`wp-${code}`, async (m) => {
      if (bus !== this.rx || !m || typeof m !== 'object') return;
      if (m.t === 'hello') { bus.send({ t: 'here' }); say('Phone connected. Pick a picture on your phone.'); return; }
      if (m.t === 'pc' && !busy && Number.isInteger(m.k) && Number.isInteger(m.of) && m.of > 0 && m.of <= 120 && m.k >= 0 && m.k < m.of && typeof m.d === 'string' && m.d.length <= 70000 && typeof m.iv === 'string') {
        if (parts.of !== m.of || parts.iv !== m.iv) { parts.of = m.of; parts.iv = m.iv; parts.d = []; }
        parts.d[m.k] = m.d;
        const got = parts.d.filter((x) => typeof x === 'string').length;
        say(`Getting the picture… ${Math.round(got * 100 / m.of)}%`);
        if (got < m.of) return;
        busy = true;
        try {
          const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b64url.dec(parts.iv) }, await TvLogin.aes(key), b64url.dec(parts.d.join('')));
          parts.d = []; say('Setting it as your wallpaper…');
          await this.add(new Blob([plain], { type: 'image/jpeg' }));
          bus.send({ t: 'pok' });
          try { Usage.add('feat', 'wall:phone'); } catch (e) { /* no counter */ }
          this.stopRx(); X8.close('wallRecv'); toast('Done. The picture from your phone is your wallpaper now.', 'ok', 4000);
          if ($(`#${this.ID}`) && !$(`#${this.ID}`).hidden) this.paint(`use:${this.cfg().on}`);
        } catch (e) { parts.d = []; bus.send({ t: 'pbad' }); say('That picture couldn’t be opened here. Try another one on your phone.'); }
        finally { busy = false; }
      }
    });
    bus.connect().then((ok) => { if (this.rx === bus) say(ok ? 'Waiting for your phone… The code works for 10 minutes.' : (IS_TV ? 'This TV can’t reach the internet right now. Check the connection and try again.' : 'This screen can’t reach the internet right now. Check the connection and try again.')); });
    this.rxT = setTimeout(() => { if (this.rx === bus) { this.stopRx(); say('That code expired. Close this and open it again.'); } }, 10 * 60000);
  },
  stopRx() { this.rxLink = ''; clearTimeout(this.rxT); if (this.rx) this.rx.close(); this.rx = null; },
  /* the phone, opened from the QR code: pick, see it, send. Nothing is kept on the phone. */
  join(code, key) {
    if (!/^[A-Z0-9]{6}$/.test(code) || !key || !(window.crypto && crypto.subtle)) { toast('That code is not complete. Scan it again.', 'err'); return; }
    const body = $('#castBody'); openLayer('castLayer');
    let file = null, url = '', sending = false;
    const msg = (t) => { const el = $('#wpj-msg'); if (el) el.textContent = t; };
    let pokR = null;
    const bus = new Bus(`wp-${code}`, (m) => { if (m && (m.t === 'pok' || m.t === 'pbad') && pokR) pokR(m.t); });
    const ready = bus.connect().then((ok) => { if (ok) bus.send({ t: 'hello' }); return ok; });
    const paint = () => {
      body.innerHTML = `<h2>Send a wallpaper</h2><p class="sub">Pick a picture. It goes straight to the screen that showed the code, encrypted, and is never stored online.</p>
        ${url ? `<img class="wp-ph" alt="" src="${url}">` : ''}
        <div class="actions" style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn ${url ? 'btn-ghost' : 'btn-prime'}" type="button" id="wpj-pick"><i data-lucide="image-plus"></i>${url ? 'Pick another' : 'Pick a picture'}</button>
        ${url ? '<button class="btn btn-prime" type="button" id="wpj-send"><i data-lucide="send"></i>Send</button>' : ''}</div>
        <p class="tour-note" id="wpj-msg" role="status"></p>`;
      icons();
      $('#wpj-pick').onclick = () => this.pick((f) => { if (!this.okFile(f)) { msg('Pick a picture (JPEG, PNG or WebP).'); return; } file = f; if (url) URL.revokeObjectURL(url); url = URL.createObjectURL(f); paint(); });
      const s = $('#wpj-send'); if (s) s.onclick = send;
    };
    const send = async () => {
      if (!file || sending) return; sending = true; const btn = $('#wpj-send'); if (btn) btn.disabled = true;
      try {
        msg('Getting it ready…');
        const small = await this.encode(file, 1920, 0.82);
        if (!(await ready)) throw new Error('offline');
        const iv = crypto.getRandomValues(new Uint8Array(12));
        const sealed = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await TvLogin.aes(key), await new Response(small.blob).arrayBuffer()));
        const data = b64url.enc(sealed), C = 48000, of = Math.ceil(data.length / C), ivs = b64url.enc(iv);
        if (of > 120) throw new Error('big');
        let res = null;
        for (let tries = 0; tries < 2 && !res; tries++) {
          const got = new Promise((r) => { pokR = r; setTimeout(() => r(null), 25000); });
          for (let k = 0; k < of; k++) { bus.send({ t: 'pc', k, of, iv: ivs, d: data.slice(k * C, (k + 1) * C) }); msg(`Sending… ${Math.round((k + 1) * 100 / of)}%`); await new Promise((r) => setTimeout(r, 40)); }
          res = await got;
        }
        if (res === 'pok') {
          body.innerHTML = '<h2>Wallpaper sent</h2><p class="sub">It shows on the other screen now. You can put your phone down. Nothing was kept on this phone.</p>';
          if (url) URL.revokeObjectURL(url); url = ''; file = null;
          setTimeout(() => { bus.close(); closeLayer('castLayer'); }, 4000); return;
        }
        msg(res === 'pbad' ? 'The other screen couldn’t open that picture. Try another one.' : 'No answer. Is the code still on the other screen? Try again.');
      } catch (e) { msg(String(e && e.message) === 'offline' ? 'Couldn’t connect. Check this phone’s connection and try again.' : 'That picture couldn’t be opened here. Try a JPEG or PNG.'); }
      sending = false; const b2 = $('#wpj-send'); if (b2) b2.disabled = false;
    };
    paint();
    setTimeout(() => bus.close(), 10 * 60000);
  },
  init() {
    try { if (localStorage.getItem('mkc:wallTvSpot') === '1') document.documentElement.classList.add('wall-spot'); } catch (e) { /* no storage */ }
    if (this.off()) { document.documentElement.classList.remove('mk-wall'); return; }
    if (this.cfg().on) this.apply();
    // a TV or window that turns (or a phone rotated) gets the picture redrawn for its new shape
    let t = 0, shape = innerWidth > innerHeight;
    addEventListener('resize', () => { const s = innerWidth > innerHeight; if (s === shape || IS_TV) return; shape = s; clearTimeout(t); t = setTimeout(() => { if (this.cfg().on) this.apply(); }, 600); });
  },
};
(() => {
  if (MkWall.off()) return;
  // Settings › Appearance: a Wallpaper row right under the looks
  const sec = typeof secById === 'function' && secById('appearance');
  if (sec && typeof sec.rows === 'function' && !sec.rows.wp) {
    const r0 = sec.rows;
    sec.rows = function () {
      const rows = r0.apply(this, arguments), th = rows.findIndex((r) => r && r.group === 'Theme'), i = th >= 0 && rows[th + 1] && rows[th + 1].html ? th + 2 : rows.findIndex((r) => r && r.key === 'contrast'); // right under the looks
      const row = { key: 'wallpaper', label: 'Wallpaper', help: IS_TV ? 'Your own picture behind Home and the menus. Send it from your phone with a QR code. It stays on this TV.' : 'Your own picture behind Home and the menus, with dim and blur so text stays easy to read. It stays on this device.', type: 'button', text: MkWall.cfg().on ? 'Change' : 'Choose', icon: 'image', run: () => { closeLayer('settings'); setTimeout(() => MkWall.open(), 280); } };
      rows.splice(i >= 0 ? i : 1, 0, row);
      return rows;
    };
    sec.rows.wp = 1;
  }
  // links: #wpsend=CODE.KEY (the QR code) and #wallpaper
  const h0 = Deep.handle;
  Deep.handle = function () {
    const h = location.hash;
    if (h.startsWith('#wpsend=')) { history.replaceState(null, '', location.pathname); const p = h.slice(8).split('.'); MkWall.join(String(p[0] || '').toUpperCase(), p[1]); return Promise.resolve(); }
    if (h === '#wallpaper') { history.replaceState(null, '', location.pathname); MkWall.open(); return Promise.resolve(); }
    return h0.apply(this, arguments);
  };
  const wantLink = () => location.hash.startsWith('#wpsend=') || location.hash === '#wallpaper';
  addEventListener('hashchange', () => { if (wantLink()) Deep.handle(); });
  if (wantLink()) { const t = (n) => { if ((!document.getElementById('castBody') || !(typeof S !== 'undefined' && S.booted)) && n < 40) setTimeout(() => t(n + 1), 400); else if (wantLink()) Deep.handle(); }; setTimeout(() => t(0), 600); }
  MkWall.init();
})();
