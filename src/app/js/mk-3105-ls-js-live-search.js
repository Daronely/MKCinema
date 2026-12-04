/* 3.10.5 live-search */
(() => {
  const off = (() => { try { return localStorage.getItem('mkc:lsOff') === '1'; } catch (e) { return false; } })();
  const safe = (fn) => { try { return fn(); } catch (e) { return undefined; } };
  const cnt = (k, max) => safe(() => Health.add(k, max));
  const slug = (v) => String(v || 'unknown').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 28) || 'unknown';
  /* the guide: what the remote or the finger was on, kept across a redraw of the rows */
  const CLS = [['.ch-tune', '.ch-tune'], ['.ch-rec', '.ch-rec'], ['.ch-more', '.ch-more'], ['.ch-fav', '.ch-fav:not(.ch-rec):not(.ch-more)'], ['.epg-prog', '.epg-prog']];
  const rowsOf = (epg) => epg.querySelectorAll('#chRes .epg-grid > .epg-row');
  window.MkLs = {
    on: () => !off,
    grab(epg) {
      const sc = epg.querySelector('#chRes .epg-scroll'), a = document.activeElement, k = { sl: sc ? sc.scrollLeft : null };
      const row = a && a.closest && a.closest('#chRes .epg-grid > .epg-row');
      if (row) {
        const c = CLS.find(([m]) => a.matches(m)); k.cls = c ? c[1] : null;
        k.rowi = [...rowsOf(epg)].indexOf(row);
        if (k.cls === '.epg-prog') k.pi = [...row.querySelectorAll('.epg-prog')].indexOf(a);
        k.nav = a.classList.contains('nav-focus');
      }
      return k;
    },
    put(epg, k) {
      if (!k || !k.cls || !(k.rowi >= 0)) return;
      const row = rowsOf(epg)[k.rowi]; if (!row) return;
      const el = (k.cls === '.epg-prog' ? row.querySelectorAll('.epg-prog')[Math.max(0, k.pi)] : row.querySelector(k.cls)) || row.querySelector('.ch-tune');
      if (!el) return;
      if (IS_TV || k.nav) Nav.focus(el, true); else el.focus({ preventScroll: true });
    },
  };
  if (off) return;
  safe(() => { Channels.bgGuide = function () { this._bg = Date.now(); return this.renderGuide(); }; });

  /* the guide: a programme cut by the channel column moves its words past the column (no sticky: hundreds of sticky
     boxes made scrolling slow), shortened to the room left */
  let fitT = 0; const cut = new Set();
  const fit = () => {
    fitT = 0; const sc = document.querySelector('#epg .epg-scroll'); if (!sc || !sc.isConnected) { cut.clear(); return; }
    const L = sc.getBoundingClientRect().left + 220, w = new Map();
    for (const row of sc.querySelectorAll('.epg-grid > .epg-row')) {
      for (const pr of row.getElementsByClassName('epg-prog')) { const r = pr.getBoundingClientRect(); if (r.right <= L) continue; if (r.left < L) w.set(pr, Math.min(Math.round(L - r.left) + 10, Math.max(10, Math.round(r.width) - 40))); break; }
    }
    for (const pr of cut) if (!w.has(pr)) { pr.style.paddingLeft = ''; cut.delete(pr); }
    for (const [pr, v] of w) { if (pr.style.paddingLeft !== `${v}px`) pr.style.paddingLeft = `${v}px`; cut.add(pr); }
  };
  const refit = () => { if (!fitT) fitT = requestAnimationFrame(fit); };
  document.addEventListener('scroll', (e) => { const t = e.target; if (t && t.classList && t.classList.contains('epg-scroll')) refit(); }, { capture: true, passive: true });
  addEventListener('resize', refit, { passive: true });
  safe(() => { const rg = Channels.renderGuide; Channels.renderGuide = async function () { const r = await rg.apply(this, arguments); refit(); return r; }; });

  /* TV remote in the guide: Up and Down go to the row above or below straight away (no measuring of the whole page) */
  const step = (dir) => {
    const a = document.activeElement; if (!a || !a.closest || S.view !== 'tv') return null;
    const row = a.closest('#epg .epg-grid > .epg-row'); if (!row || Nav.root().id !== 'app') return null;
    let sib = row; do { sib = dir === 'down' ? sib.nextElementSibling : sib.previousElementSibling; } while (sib && !sib.classList.contains('epg-row'));
    if (!sib) return null;
    if (!a.matches('.epg-prog')) { const c = CLS.find(([m]) => a.matches(m)); const t = c && sib.querySelector(c[1]); return t && t.getClientRects().length ? t : null; }
    const r = a.getBoundingClientRect(), cell = row.querySelector('.epg-ch'), left = Math.max(r.left, cell ? cell.getBoundingClientRect().right : 0), cx = (left + Math.min(r.right, innerWidth)) / 2;
    let best = null, bd = Infinity;
    for (const p of sib.querySelectorAll('.epg-prog')) { const q = p.getBoundingClientRect(); if (!q.width) continue; const d = cx < q.left ? q.left - cx : cx > q.right ? cx - q.right : 0; if (d < bd) { bd = d; best = p; } }
    return best;
  };
  safe(() => {
    const mv = Nav.move;
    Nav.move = function (dir, fast) {
      if (IS_TV && (dir === 'up' || dir === 'down')) { const t = safe(() => step(dir)); if (t) { this.focus(t, fast); return; } }
      return mv.apply(this, arguments);
    };
  });

  /* Search: channels from your own playlists (the search box always said "channels") */
  const chMatch = (c, t) => {
    if (c._pn == null) { const n = normTitle(c.name); c._pn = n; c._pb = n.replace(/^[a-z]{2,3} /, ''); }
    if (c._pn === t || c._pb === t) return 100;
    if (c._pb.startsWith(t) || c._pn.startsWith(t)) return 85;
    if (` ${c._pn}`.includes(` ${t}`)) return 65;
    const ws = t.split(' '); return ws.length > 1 && ws.every((w) => c._pn.includes(w)) ? 35 : 0;
  };
  safe(() => {
    const pc = palCompose;
    palCompose = function (q, titles, pending) {
      const r0 = palRender; palRender = () => {};
      try { pc.apply(this, arguments); } finally { palRender = r0; }
      safe(() => {
        const t = normTitle(q); if (t.length < 2 || typeof Channels === 'undefined' || !Channels.all) return;
        const all = Channels.all(); if (!all || !all.length) return;
        const hits = []; for (const c of all) { const sc = chMatch(c, t); if (sc) hits.push([sc, c]); }
        if (!hits.length) return;
        hits.sort((a, b) => b[0] - a[0] || String(a[1].name).localeCompare(String(b[1].name)));
        const qq = String(q).trim();
        const rows = hits.slice(0, 6).map(([, c]) => ({ kind: 'row', group: 'Your channels', label: c.name, sub: c.group || '', icon: 'radio-tower', run: () => { rememberSearch(qq); Channels.tune(c); } }));
        const at = PAL.items.findIndex((it) => it.group === 'Addons' || it.group === 'Commands' || it.group === 'Recent' || it.group === 'Popular now' || it.group === 'Jump to');
        PAL.items.splice(at < 0 ? PAL.items.length : at, 0, ...rows);
        PAL.items = PAL.items.map((it, i) => ({ ...it, i }));
        PAL.sel = Math.min(PAL.sel, Math.max(0, PAL.items.length - 1));
      });
      palRender();
      // a search that finds nothing at all, counted once it has stood still for a moment
      safe(() => {
        clearTimeout(palCompose.t); const tq = String(q).trim();
        if (pending || tq.length < 2 || PAL.items.some((it) => it.kind === 'top' || it.kind === 'title' || it.group === 'Your channels')) return;
        palCompose.t = setTimeout(() => { if (PAL.q === tq && !document.getElementById('palette').hidden) cnt('note:search_none', 20); }, 2500);
      });
    };
  });

  /* a live channel that would not play was only shown on screen: count it once, with the reason, and say it in the
     channel's own words (no "pick another source" or outside-player buttons: a channel has one source and plays here) */
  const seen = new WeakSet();
  const liveFail = (stream, reason) => safe(() => {
    if (document.getElementById('player').hidden || !P.ctx || !P.ctx.meta || !P.ctx.meta._iptv) return;
    const k = stream || P.ctx; if (seen.has(k)) return; seen.add(k);
    cnt(`err:live_fail:${slug(reason)}`, 20);
  });
  safe(() => {
    const pf = playbackFailed;
    playbackFailed = function (stream, reason) { if (P.stream === stream) liveFail(stream, reason); return pf.apply(this, arguments); };
  });
  safe(() => {
    const gu = Preflight.giveUp;
    Preflight.giveUp = function (stream, reason) {
      const ch = safe(() => !document.getElementById('player').hidden && P.ctx && P.ctx.meta && P.ctx.meta._iptv);
      liveFail(stream, reason);
      const r = gu.apply(this, arguments);
      if (ch) safe(() => {
        const m = document.getElementById('pMsg'), h = m && !m.hidden && m.querySelector('h3'); if (!h) return;
        h.textContent = 'This channel would not start';
        const p = m.querySelector('p'); if (p) p.textContent = 'Your TV service did not send this channel just now. It may be off air, or your account may be busy on another screen. Try again in a moment, or pick another channel.';
        const acts = m.querySelector('.actions'); if (!acts) return;
        [...acts.children].forEach((b) => { if (b.id !== 'pfRetry') b.remove(); else b.classList.replace('btn-ghost', 'btn-prime'); });
        acts.insertAdjacentHTML('beforeend', '<button class="btn btn-ghost" type="button" id="lsChans"><i data-lucide="list-video"></i>Channels</button>');
        document.getElementById('lsChans').onclick = () => back();
        icons(); if (IS_TV) { const f = document.getElementById('pfRetry'); if (f) Nav.focus(f, true); }
      });
      return r;
    };
  });
})();
