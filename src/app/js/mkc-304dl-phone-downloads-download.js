
/* 3.0.4 phone downloads: the Download list opens as its own sheet over the title page (phones) or a small window
   (computers). Before, it was put inside the title's button row: on phones it squeezed Play and ran off the right edge,
   any redraw of the title page (full details arriving, addons answering) wiped it, a tap anywhere outside closed it,
   and a tap after the sources reloaded could pick nothing. Now it survives redraws, keeps its own copy of the sources,
   shows that it is still looking, and after a tap shows the download's progress right there. TVs keep their list. */
const DlSheet = {
  el: null, ctx: null, list: [], timer: 0, recId: '', key: '',
  isOpen() { return !!(this.el && this.el.isConnected); },
  lift() {
    // other messages appear above the sheet instead of over its buttons
    const tz = $('#toasts'), d = this.el && $('.dls', this.el); if (!tz) return;
    const r = d && d.getBoundingClientRect();
    if (r && r.bottom >= innerHeight - 1 && r.height) tz.style.setProperty('bottom', `${Math.round(innerHeight - r.top + 12)}px`, 'important');
    else tz.style.removeProperty('bottom');
  },
  close() {
    const el = this.el; this.el = null; clearInterval(this.timer); this.timer = 0;
    if (!el) return;
    this.lift();
    el.classList.remove('on');
    setTimeout(() => el.remove(), 220);
    const r = this.ret; this.ret = null;
    if (r && r.isConnected && matchMedia('(pointer: fine)').matches) try { r.focus({ preventScroll: true }); } catch (e) { /* gone */ }
  },
  here() {
    let h = Offline.api ? Offline.api.here : 'this device';
    try { if (typeof DlSpace !== 'undefined' && DlSpace.can()) { const v = DlSpace.list(); if (v.length) h = DlSpace.name(DlSpace.pick(v)); } } catch (e) { /* keep */ }
    return h;
  },
  head() {
    const v = this.ctx && this.ctx.video;
    const h = $('.dl-pop-h', this.el);
    if (h) h.textContent = `Download to ${this.here()}${v ? ` · S${v.season} E${v.episode}` : ''}`;
  },
  async open(btn) {
    if (this.isOpen()) { this.close(); return; }
    const m = D.meta; if (!m) return;
    if (m.type === 'series' && !D.video) { toast('Pick an episode first, then press Download', 'info'); return; }
    this.ctx = { meta: D.meta, video: D.video }; this.recId = ''; this.key = '';
    this.ret = document.activeElement;
    const el = this.el = document.createElement('div');
    el.id = 'dlSheet';
    el.innerHTML = `<div class="dls-bg" data-dlsx></div><div class="dls" role="dialog" aria-modal="true" aria-label="Download"><div class="dls-grab" aria-hidden="true"></div>`
      + `<div class="dls-top"><div class="dl-pop-h"></div><button class="ibtn" type="button" data-nav data-dlsx aria-label="Close"><i data-lucide="x"></i></button></div>`
      + `<div class="dls-body"><div class="dls-wait"><i data-lucide="loader"></i><span>Searching…</span></div></div></div>`;
    document.body.appendChild(el); this.head(); icons();
    $$('[data-dlsx]', el).forEach((b) => b.addEventListener('click', (e) => { e.stopPropagation(); this.close(); }));
    requestAnimationFrame(() => requestAnimationFrame(() => el.classList.add('on')));
    // close when the title page closes, changes title or episode, or the player opens
    this.timer = setInterval(() => {
      if (!this.isOpen()) { clearInterval(this.timer); return; }
      if ($('#detail').hidden || D.meta !== this.ctx.meta || (!this.recId && D.video !== this.ctx.video) || !$('#player').hidden) this.close();
      else if (this.recId) this.paintProg();
      this.lift();
    }, 600);
    // the sources: wait for the ones already loading instead of starting over (that emptied the list under the finger)
    const t0 = Date.now();
    while (this.el === el && D.status && D.status.pending && Date.now() - t0 < 20000) await new Promise((r) => setTimeout(r, 300));
    if (this.el !== el) return;
    if (!D.streams.length && !(D.status && D.status.pending)) { try { await loadDetailStreams(); } catch (e) { /* listed below */ } }
    if (this.el !== el || D.meta !== this.ctx.meta) return;
    this.list = D.streams.filter((s) => Offline.canGet(s) && AudioPref.ok(s))
      .sort((a, b) => ((a._tel.cached === false) - (b._tel.cached === false)) || ((b._tel.score || 0) - (a._tel.score || 0))).slice(0, 6);
    this.paintList();
  },
  paintList(msg) {
    const el = this.el; if (!el) return;
    const body = $('.dls-body', el);
    let vols = [], vol = null;
    try { if (typeof DlSpace !== 'undefined' && DlSpace.can()) { vols = DlSpace.list(); vol = vols.length ? DlSpace.pick(vols) : null; } } catch (e) { vols = []; }
    const where = vol ? `<div class="dlx-where">${vols.length > 1
      ? `<small>Save to</small><div class="dlx-vols">${vols.map((v) => `<button type="button" class="chip${v.vol === vol.vol ? ' on' : ''}" data-nav data-dlvol="${v.vol}"><i data-lucide="${v.removable ? 'save' : 'smartphone'}"></i>${esc(DlSpace.name(v).replace(/^this /, 'This '))} <span class="tnum">${fmtBytes(v.free)} free</span></button>`).join('')}</div>`
      : `<small><i data-lucide="smartphone"></i>${fmtBytes(vol.free)} free on ${esc(DlSpace.name(vol))}</small>`}</div>` : '';
    body.innerHTML = where + (msg ? `<div class="dls-msg" role="alert">${esc(msg)}</div>` : '')
      + `<div class="list-pop dl-pop dls-list">${this.list.map((s, i) => { const t = s._tel || {}; const bytes = t.sizeBytes || 0;
        return `<button type="button" data-nav data-dlsi="${i}"${vol && !DlSpace.fits(bytes, vol) ? ' class="dlx-no"' : ''}><i data-lucide="download"></i><span><b>${esc([t.res || 'Video', t.size].filter(Boolean).join(' · '))}</b><small>${esc([t.debrid ? (DEBRID[t.debrid] || {}).label : '', t.cached === false ? 'not cached yet' : '', t.codec, s._addon].filter(Boolean).join(' · '))}</small>${vol ? DlSpace.badge(bytes, vol) : ''}</span></button>`; }).join('')
      || '<div class="dl-none">No source for this one can be saved. Downloads need a debrid service or a direct link. Torrents without debrid and live streams can’t be downloaded.</div>'}</div>`;
    this.head(); icons();
    $$('[data-dlvol]', body).forEach((b) => b.addEventListener('click', () => { DlSpace.vol = Number(b.dataset.dlvol); setCfg('dlVol', DlSpace.vol); this.paintList(); }));
    $$('[data-dlsi]', body).forEach((b) => b.addEventListener('click', () => this.pick(b)));
    if (matchMedia('(pointer: fine)').matches) { const f = $('[data-dlsi]', body); if (f) f.focus({ preventScroll: true }); }
  },
  async pick(b) {
    const el = this.el; const list = b.closest('.dls-list');
    if (!el || list.classList.contains('busy')) return;
    const s = this.list[Number(b.dataset.dlsi)]; if (!s) return;
    list.classList.add('busy'); b.setAttribute('aria-busy', 'true');
    const ic = $('svg', b); if (ic) { ic.outerHTML = '<i data-lucide="loader"></i>'; icons(); }
    const sm = $('small', b); if (sm) sm.textContent = 'Getting the download link…';
    const ctx = this.ctx; let key = '';
    try { key = Offline.recMeta(ctx, s).key; } catch (e) { key = ''; }
    // this sheet shows what happens (link, progress or why it did not start), so its messages don't pop up over it
    let why = ''; const t0 = toast;
    toast = function (m, kind) { if (kind === 'err') why = String(m || ''); };
    try { await Offline.get(ctx, s); } catch (e) { why = why || String((e && e.message) || e || ''); } finally { toast = t0; }
    if (this.el !== el) return;
    const rec = key && Offline.recs.find((r) => r.meta && r.meta.key === key && r.state !== 'failed');
    if (!rec) { this.paintList(why || 'The download could not start'); return; }
    this.recId = String(rec.id); this.key = key;
    this.paintProg(true);
  },
  paintProg(first) {
    const el = this.el; if (!el) return;
    const r = Offline.recs.find((x) => String(x.id) === this.recId);
    if (!r) return;
    const body = $('.dls-body', el);
    const f = r.state === 'done' ? 1 : r.size > 0 ? clamp(r.got / r.size, 0, 1) : 0;
    const m = r.meta || {};
    if (first || !$('.dls-prog', body)) {
      body.innerHTML = `<div class="dls-prog" role="status"><b>${esc(m.name || 'Download')}${m.season != null ? ` · S${m.season} E${m.episode}` : ''}</b><div class="dl-bar"><i></i></div><small></small></div>`
        + `<div class="dls-act"><button class="btn btn-ghost btn-sm" type="button" data-nav data-dlslib><i data-lucide="download"></i>Downloads</button><button class="btn btn-prime btn-sm" type="button" data-nav data-dlsx>Done</button></div>`;
      icons();
      $('[data-dlsx]', body).addEventListener('click', () => this.close());
      $('[data-dlslib]', body).addEventListener('click', () => { this.close(); if (!$('#detail').hidden) closeLayer('detail'); Library.st.tab = 'downloads'; go('library'); });
      if (matchMedia('(pointer: fine)').matches) { const d = $('[data-dlsx]', body); if (d) d.focus({ preventScroll: true }); }
    }
    const bar = $('.dl-bar', body); bar.classList.toggle('bad', r.state === 'failed'); bar.classList.toggle('seen', r.state === 'done');
    $('.dl-bar i', body).style.transform = `scaleX(${f.toFixed(4)})`;
    $('.dls-prog small', body).textContent = Offline.status(r);
  },
  init() {
    if (IS_TV) return;
    const menu = Offline.menu;
    Offline.menu = function (btn) { return Offline.api ? DlSheet.open(btn) : menu.apply(this, arguments); };
    // a download that has not received anything yet said "Downloading 0% ·  of 95 MB" (here and in Library › Downloads)
    const st = Offline.status.bind(Offline);
    Offline.status = (r) => (r && r.state === 'running' && !r.rec && !(r.got > 0) ? 'Waiting to start' : st(r));
    const b0 = back;
    back = function () { if (DlSheet.isOpen()) { DlSheet.close(); return; } return b0.apply(this, arguments); };
    addEventListener('keydown', (e) => { if (e.key === 'Escape' && DlSheet.isOpen()) { e.stopPropagation(); e.preventDefault(); DlSheet.close(); } }, true);
  },
};
DlSheet.init();
