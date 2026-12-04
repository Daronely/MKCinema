
'use strict';
/* 3.5.3 Clean sources and addons (the owner 2026-11-30: "a clean modern looking source list and addon list").
   Display only. Every source row (title page, episode sheet and the player's source list) is rearranged into:
     badges on one line (the person's Badges settings choose which, in which order) · the title on one line ·
     one quiet line of details (cached, size, codec, speed, peers, addon) · the play button on the right.
   Labels that only repeat what the app already handles (the link type, "VLC recommended", "not web-ready") leave the
   row; the hold / right-click menu now opens as a sheet with the full name and every detail, then the actions.
   Addons become tidy rows: logo, name and version, a short description, what the addon gives as badges, the switch.
   Rows are rearranged where they are drawn (a MutationObserver that runs before the screen paints), so the click
   handlers, the remote highlight and every older add-on to the rows keep working. */
(() => {
  const safe = (fn, d) => { try { return fn(); } catch (e) { console.warn('3.5.3 clean sources', e); return d; } };
  const IC = {
    web: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/>',
    disc: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="2.5"/>',
    svc: '<rect x="3" y="5" width="18" height="12" rx="2"/><path d="M8 21h8M10.5 9.2v4.6l4-2.3z"/>',
    tv: '<rect x="3" y="6" width="18" height="12" rx="2"/><path d="m8 2 4 4 4-4"/>',
    lang: '<path d="M11 5 6 9H3v6h3l5 4zM15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13"/>',
    more: '<circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/>',
  };
  const svg = (k, cls) => `<svg class="${cls || 'cs-ic'}" viewBox="0 0 24 24" aria-hidden="true">${IC[k]}</svg>`;
  const iconFor = (el) => {
    const c = el.classList, x = (el.textContent || '').trim();
    if (c.contains('bx-src') || c.contains('mk-rel')) return /^WEB/i.test(x) ? 'web' : /Blu|BD|Remux|DVD/i.test(x) ? 'disc' : /TV|HDTV/i.test(x) ? 'tv' : '';
    if (c.contains('bx-svc') || c.contains('mk-prov')) return 'svc';
    if (c.contains('bx-lang') || c.contains('mk-lang')) return 'lang';
    return '';
  };
  /* where each old label goes: a badge, the details line, a warning line, or nowhere */
  const kind = (el) => {
    const c = el.classList;
    if (c.contains('deb')) return 'ok';
    if (c.contains('unc')) return 'wait';
    if (c.contains('chk')) return 'warn';
    if (c.contains('vlc') || c.contains('warn') || c.contains('by')) return 'drop';
    if (c.contains('src')) return c.contains('trl') || c.contains('ext') ? 'pill' : c.contains('p2p') ? 'meta' : 'drop';
    if (c.contains('size')) return 'drop';   // codec, size and peers are already in the details line
    return 'pill';
  };
  /* an addon line only stays when it says something the badges and the details line do not */
  const SPEC = /^(gb|mb|tb|kb|avc|hevc|h|x|264|265|av1|vp9|mbps|kbps|web|dl|webrip|rip|bluray|blu|ray|remux|uhd|fhd|hd|sd|4k|8k|2160p|1080p|720p|480p|dv|hdr|hdr10|dd|ddp|dd\+|atmos|aac|ac3|eac3|dts|ma|truehd|flac|opus|10bit|bit|[0-9.]+)$/;
  const extraLine = (txt, known) => {
    const out = String(txt || '').split('\n').map((l) => l.trim()).filter(Boolean).filter((l) => {
      const words = l.toLowerCase().replace(/[\u{1F000}-\u{1FFFF}\u{2600}-\u{27BF}\u{FE0F}]/gu, ' ').split(/[^a-z0-9+.]+/).filter((w) => w && w !== '.');
      if (!words.length) return false;
      const fresh = words.filter((w) => !SPEC.test(w) && !known.includes(w));
      return fresh.length >= Math.max(1, Math.ceil(words.length * 0.35));
    });
    return out.slice(0, 1).join('');
  };
  function row(b) {
    if (b.classList.contains('mk-cs')) return;
    const m = b.querySelector('.s-main'); if (!m) return;
    b.classList.add('mk-cs');
    const tele = m.querySelector('.tele'), t1 = m.querySelector('.t1'), meta = m.querySelector('.s-meta'), t2 = m.querySelector('.t2'), best = m.querySelector('.s-best');
    const top = document.createElement('div'); top.className = 'cs-top';
    const pills = document.createElement('div'); pills.className = 'cs-pills';
    const pre = [], warn = [], late = [];
    if (tele) {
      Array.from(tele.children).forEach((el) => {
        const k = kind(el);
        if (k === 'pill') { const ic = iconFor(el); if (ic && !el.querySelector('svg')) el.insertAdjacentHTML('afterbegin', svg(ic)); if (el.classList.contains('grp')) late.push(el); else pills.appendChild(el); }
        else if (k === 'ok' || k === 'wait') { el.className = `cs-st ${k}`; pre.push(el); }
        else if (k === 'warn') warn.push(el);
        else if (k === 'meta') { el.className = 'cs-p2p'; pre.push(el); }
      });
      tele.remove();
    }
    late.forEach((el) => pills.appendChild(el));   // the release group reads last, after what the picture and sound are
    if (best) top.appendChild(best);
    top.appendChild(pills);
    m.insertBefore(top, m.firstChild);
    if (t1 && t1.parentNode === m) top.insertAdjacentElement('afterend', t1);
    // the details line: cached / P2P first (kept outside .s-meta so the app's translation still reaches them), then
    // size, codec, speed, peers and the addon
    let line = meta;
    if (pre.length) {
      line = document.createElement('div'); line.className = 'cs-meta';
      pre.forEach((el) => line.appendChild(el));
      if (meta) { meta.insertAdjacentElement('beforebegin', line); line.appendChild(meta); } else (t1 || top).insertAdjacentElement('afterend', line);
    }
    if (warn.length) { const w = document.createElement('div'); w.className = 'cs-warn'; warn.forEach((el) => { el.className = 'cs-w'; w.appendChild(el); }); (line || t1 || top).insertAdjacentElement('afterend', w); }
    if (t2 && !t2.classList.contains('s-full')) {
      const known = [t1, line, pills].map((x) => (x ? x.textContent : '')).join(' ').toLowerCase().split(/[^a-z0-9+.]+/).filter(Boolean);
      const keep = extraLine(t2.textContent, known);
      if (keep) t2.textContent = keep; else t2.remove();
    }
    if (!pills.children.length && !best) top.remove();
    const more = b.querySelector('.s-more');
    if (more) { more.innerHTML = svg('more'); }
    // the side: more, then play, together on the right
    const go = b.querySelector(':scope > .go');
    if (go || more) { const side = document.createElement('span'); side.className = 'cs-side'; if (more) side.appendChild(more); if (go) side.appendChild(go); b.appendChild(side); }
  }
  const ROWS = '.stream[data-si]:not(.mk-cs)';
  const sweep = (root) => { (root || document).querySelectorAll(ROWS).forEach((b) => safe(() => row(b))); };

  /* ---------- the hold / right-click menu: a sheet with the whole name and every detail ---------- */
  let lastRow = null;
  const remember = (e) => { const r = e.target && e.target.closest && e.target.closest('.stream[data-si]'); if (r) lastRow = r; };
  ['pointerdown', 'contextmenu', 'focusin'].forEach((t) => document.addEventListener(t, remember, true));
  const listOf = (r) => (r.closest('#srcList') && typeof P !== 'undefined' && P.ctx ? P.ctx.streams : (typeof D !== 'undefined' ? D.streams : null)) || [];
  function sheet(menu) {
    if (menu.classList.contains('cs-sheet') || !lastRow || !lastRow.isConnected) return;
    const st = listOf(lastRow)[Number(lastRow.dataset.si)]; if (!st) return;
    menu.classList.add('cs-sheet');
    const phone = matchMedia('(max-width: 760px)').matches && !document.documentElement.classList.contains('tv');
    if (phone) { menu.classList.add('cs-bottom'); menu.style.left = ''; menu.style.top = ''; }
    const h = menu.querySelector('.lp-h'); const head = document.createElement('div'); head.className = 'cs-head';
    const name = document.createElement('div'); name.className = 'cs-name';
    name.textContent = typeof prettyRelease === 'function' ? prettyRelease((st._tel && (st._tel.lines[0] || st._tel.headline)) || st.title || st.name || '') : (st.title || st.name || '');
    head.appendChild(name);
    const p = lastRow.querySelector('.cs-pills'); if (p && p.children.length) { const c = p.cloneNode(true); c.classList.add('all'); head.appendChild(c); }
    const all = [];
    const tel = st._tel || {};
    if (st._addon && !CFG.hideSrcNames) all.push(st._addon);
    (tel.lines || []).slice(1).forEach((l) => { const x = String(l).trim(); if (x) all.push(x); });
    const fn = (st.behaviorHints || {}).filename; if (fn && !all.includes(fn) && fn !== name.textContent) all.push(fn);
    if (all.length) { const d = document.createElement('div'); d.className = 'cs-lines'; d.textContent = all.slice(0, 10).join('\n'); head.appendChild(d); }
    if (h) h.replaceWith(head); else menu.insertBefore(head, menu.firstChild);
    if (phone) { const g = document.createElement('div'); g.className = 'cs-grab'; g.setAttribute('aria-hidden', 'true'); menu.insertBefore(g, menu.firstChild); return; }
    // a taller menu still fits on the screen
    const r = menu.getBoundingClientRect(), top = parseFloat(menu.style.top) || r.top;
    if (top + r.height > innerHeight - 8) menu.style.top = Math.max(8, innerHeight - r.height - 8) + 'px';
  }

  /* ---------- addons ---------- */
  const STATE = { 'built-in': 'Built-in', 'in-browser': 'Runs in MKCinema', studio: 'Studio', unreachable: 'Unreachable', 'saved copy': 'Saved copy' };
  const RES = { stream: 'Streams', catalog: 'Catalogs', meta: 'Details', subtitles: 'Subtitles', addon_catalog: 'Lists' };
  function addon(a) {
    if (a.classList.contains('mk-ca')) return;
    a.classList.add('mk-ca');
    const body = a.querySelector(':scope > div:not(.logo):not(.addon-tools)'), tools = a.querySelector(':scope > .addon-tools'); if (!body || !tools || !body.querySelector('h4')) return;
    body.classList.add('ca-body');
    const h4 = body.querySelector('h4'), tele = body.querySelector('.tele'), url = body.querySelector('.url');
    const pills = document.createElement('div'); pills.className = 'ca-pills';
    if (h4) h4.querySelectorAll('.tag-s').forEach((t, i) => {
      if (i === 0 && /^v/.test(t.textContent.trim())) { t.className = 'ca-ver'; return; }
      t.classList.add('ca-state');
      const w = STATE[t.textContent.trim()]; if (w) t.textContent = w;
      pills.appendChild(t);
    });
    if (tele) {
      const seen = new Set();
      Array.from(tele.children).forEach((t) => {
        const raw = (t.textContent || '').trim(), key = raw.split(' · ')[0];
        if (RES[key]) { if (seen.has(key)) { t.remove(); return; } seen.add(key); t.title = raw; t.textContent = RES[key]; t.className = 'ca-res'; pills.appendChild(t); return; }
        t.classList.add('ca-res'); pills.appendChild(t);
      });
      // "8 catalogs" says more than "Catalogs": one badge
      const cnt = Array.from(pills.children).find((t) => /^\d+\s/.test(t.textContent.trim()) && t.classList.contains('ca-res') && !RES[t.textContent.trim()]);
      const cat = Array.from(pills.children).find((t) => t.textContent.trim() === 'Catalogs');
      if (cnt) { const n = parseInt(cnt.textContent, 10); cnt.textContent = n === 1 ? '1 catalog' : `${n} catalogs`; }
      if (cnt && cat) { cnt.title = cat.title; cat.replaceWith(cnt); }
      tele.remove();
    }
    const sw = tools.querySelector('.switch');
    if (url) { a.title = url.textContent.trim(); url.remove(); }
    body.appendChild(pills);
    if (sw) { const s = document.createElement('div'); s.className = 'ca-sw'; s.appendChild(sw); a.appendChild(s); }
    a.appendChild(tools);
  }
  const sweepAddons = () => { const l = document.getElementById('addonList'); if (l) l.querySelectorAll('.addon:not(.mk-ca)').forEach((a) => safe(() => addon(a))); };

  /* ---------- watch: rows are rearranged in the same frame they are drawn ---------- */
  const mo = new MutationObserver((muts) => {
    let rows = false, ads = false;
    for (const m of muts) {
      const t = m.target; if (!t || t.nodeType !== 1) continue;
      if (!rows && (t.matches('.streams,#srcList,#dStreams') || t.closest('#dStreams,#srcList,.streams'))) rows = true;
      if (!ads && (t.id === 'addonList' || t.closest('#addonList'))) ads = true;
      for (const n of m.addedNodes) if (n.nodeType === 1 && n.classList.contains('lp-menu')) safe(() => sheet(n));
    }
    if (rows) sweep();
    if (ads) sweepAddons();
  });
  const start = () => { mo.observe(document.body, { childList: true, subtree: true }); sweep(); sweepAddons(); };
  if (document.body) start(); else document.addEventListener('DOMContentLoaded', start, { once: true });
  window.MkCleanSrc = { row, addon, sweep, sweepAddons, extraLine };
})();
