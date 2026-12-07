
(() => {
  'use strict';
  if (window.CardShapes) return;
  let off = false; try { off = localStorage.getItem('mkc:shapesOff') === '1'; } catch (e) {}
  const LIST = [['poster', 'Poster'], ['landscape', 'Landscape'], ['wide', 'Wide'], ['card', 'Card']];
  const OK = LIST.map((x) => x[0]);
  const ICON = { poster: 'rectangle-vertical', landscape: 'rectangle-horizontal', wide: 'gallery-horizontal', card: 'panel-top' };
  const CS = window.CardShapes = {
    LIST,
    all() { return OK.includes(CFG.cardShape) ? CFG.cardShape : 'poster'; },
    rows() { const r = CFG.rowShapes; return r && typeof r === 'object' && !Array.isArray(r) ? r : {}; },
    key(sec) { try { return sec.dataset.arrK || (window.Arrange ? Arrange.key(sec) : '') || ''; } catch (e) { return ''; } },
    of(sec) { const k = this.key(sec), r = this.rows(); return k && OK.includes(r[k]) ? r[k] : this.all(); },
    /* a row of plain posters only: Top 10 numbers, Continue watching, folders, logo tiles keep their shape */
    fits(sec) { if (!sec || !sec.matches || !sec.matches('section.row')) return false; const c = sec.querySelector('.rail>.card'); return !!c && !c.matches('.t10c,.ax-sq,.mk-fold,.bm,.fd-card') && (!c.classList.contains('wide') || c.classList.contains('shp')); },
    card(c, shape) {
      if (c.classList.contains('shp') || c.classList.contains('wide') || !c.dataset.id || c.matches('.t10c,.ax-sq')) return;
      const m = (typeof S !== 'undefined' && S.metas.get(c.dataset.id)) || { id: c.dataset.id };
      const bg = (typeof metaBg === 'function' && metaBg(m)) || '';
      c.classList.add('wide', 'shp');
      const im = c.querySelector('.l0 img');
      if (im && bg) {
        im.dataset.shpPoster = im.getAttribute('data-lsrc') || im.getAttribute('src') || '';
        im.setAttribute('data-wide', '1'); im.removeAttribute('data-alt');
        if (im.hasAttribute('data-lsrc')) im.setAttribute('data-lsrc', bg); else if (!(window.WideFit && WideFit.take(im, bg))) im.setAttribute('src', bg);
      }
      if (shape === 'card' && !c.querySelector(':scope>.card-sub')) {
        const s = document.createElement('div'); s.className = 'card-sub';
        const line = [typeof yearOf === 'function' ? yearOf(m) : '', ((m.genres || m.genre || [])[0]) || ''].filter(Boolean).join(' · ');
        s.innerHTML = `<b>${esc(m.name || c.getAttribute('aria-label') || '')}</b>${esc(line)}`; c.appendChild(s);
      }
    },
    undo(c) {
      if (!c.classList.contains('shp')) return;
      c.classList.remove('wide', 'shp'); const im = c.querySelector('.l0 img');
      if (im && im.dataset.shpPoster) { if (im.hasAttribute('data-lsrc') && /^data:/.test(im.getAttribute('src') || '')) im.setAttribute('data-lsrc', im.dataset.shpPoster); else im.setAttribute('src', im.dataset.shpPoster); im.removeAttribute('data-wide'); delete im.dataset.shpPoster; }
      const s = c.querySelector(':scope>.card-sub'); if (s && !c.matches('body.ci-below *')) s.remove();
    },
    row(sec) {
      if (!this.fits(sec)) return;
      const shape = off ? 'poster' : this.of(sec);
      OK.forEach((k) => sec.classList.toggle(`shp-${k}`, k === shape && k !== 'poster'));
      const cards = sec.querySelectorAll('.rail>.card');
      if (shape === 'poster') cards.forEach((c) => this.undo(c));
      else cards.forEach((c) => { if (c.classList.contains('shp') && (shape === 'card') !== !!c.querySelector(':scope>.card-sub')) this.undo(c); this.card(c, shape); });
    },
    all2() { document.querySelectorAll('#homeRows section.row, #view-movies section.row, #view-series section.row').forEach((s) => this.row(s)); },
    q: new Set(), t: 0,
    later(sec) { this.q.add(sec); if (this.t) return; this.t = 1; Promise.resolve().then(() => { this.t = 0; const l = [...this.q]; this.q.clear(); l.forEach((s) => s.isConnected && this.row(s)); }); },
    watch() {
      const mo = new MutationObserver((ms) => {
        if (off || (this.all() === 'poster' && !Object.keys(this.rows()).length)) return;
        for (const m of ms) for (const n of m.addedNodes) {
          if (n.nodeType !== 1) continue;
          const sec = n.matches('section.row') ? n : n.closest && n.closest('section.row');
          if (sec) this.later(sec); else if (n.querySelectorAll) n.querySelectorAll('section.row').forEach((s) => this.later(s));
        }
      });
      const go = () => { const h = document.querySelector('#app') || document.body; mo.observe(h, { childList: true, subtree: true }); this.all2(); };
      if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', go, { once: true }); else go();
    },
  };
  CS.watch();
  /* ---- Layout Studio: "Card shape" for all rows, and a shape button on each row ---- */
  const hook = () => {
    const LS = window.LayStudio || (typeof LayStudio !== 'undefined' ? LayStudio : null); if (!LS || LS._shp) return !!LS; LS._shp = 1;
    const cur0 = LS.current, clean0 = LS.clean, apply0 = LS.apply, rows0 = LS.rowsHtml, act0 = LS.act, render0 = LS.render;
    LS.current = function () { const r = cur0.apply(this, arguments); r.shape = CS.all(); r.rshape = { ...CS.rows() }; return r; };
    LS.clean = function (r) {
      const o = clean0.apply(this, arguments), c = cur0.call(this); r = r && typeof r === 'object' ? r : {};
      o.shape = OK.includes(r.shape) ? r.shape : CS.all();
      const rs = {}; if (r.rshape && typeof r.rshape === 'object') Object.keys(r.rshape).slice(0, 150).forEach((k) => { if (typeof k === 'string' && k.length <= 160 && OK.includes(r.rshape[k])) rs[k] = r.rshape[k]; });
      o.rshape = r.rshape ? rs : { ...CS.rows() }; void c; return o;
    };
    LS.apply = function (r) {
      const prev = apply0.apply(this, arguments);
      prev.shape = CS.all(); prev.rshape = { ...CS.rows() };
      if (r && OK.includes(r.shape)) { CFG.cardShape = r.shape; CFG.rowShapes = r.rshape || {}; saveCfg(); if (typeof Account !== 'undefined' && Account.schedule) Account.schedule(); CS.all2(); }
      return prev;
    };
    LS.rowsHtml = function () {
      const h = rows0.apply(this, arguments), d = this.draft; if (!d) return h;
      let i = -1;
      return h.replace(/<button class="ibtn" type="button" data-nav data-lsk="up:/g, (m) => {
        i++; const x = this.rows[i]; if (!x) return m;
        const sec = [...document.querySelectorAll('#homeRows section.row')].find((r) => r.dataset.arrK === x.k);
        if (!sec || !CS.fits(sec)) return m;   // Top 10, Continue watching, logo rows keep their own shape
        const own = d.rshape && d.rshape[x.k], v = own || d.shape || 'poster', lbl = (LIST.find((y) => y[0] === v) || LIST[0])[1];
        return `<button class="chip ls-shp${own ? ' on' : ''}" type="button" data-nav data-lsk="rshape:${i}" aria-label="Card shape: ${esc(lbl)}" title="Card shape"><i data-lucide="${ICON[v]}"></i>${esc(lbl)}</button>` + m;
      });
    };
    LS.act = function (lsk) {
      const i = lsk.indexOf(':'), k = lsk.slice(0, i), v = lsk.slice(i + 1), d = this.draft;
      if (d && k === 'shape' && OK.includes(v)) { d.shape = v; this.refresh(lsk); return; }
      if (d && k === 'rshape') {
        const x = this.rows[+v]; if (!x) return; d.rshape = { ...(d.rshape || {}) };
        const cur = d.rshape[x.k] || d.shape || 'poster', nx = OK[(OK.indexOf(cur) + 1) % OK.length];
        if (nx === (d.shape || 'poster')) delete d.rshape[x.k]; else d.rshape[x.k] = nx;
        this.refresh(lsk); return;
      }
      return act0.apply(this, arguments);
    };
    LS.render = function () {
      const r = render0.apply(this, arguments), b = X8.body(this.ID), d = this.draft;
      if (b && d && !b.querySelector('[data-shp-grp]')) {
        const after = [...b.querySelectorAll('.ls-grp')].find((g) => g.querySelector('[data-lsk^="cards:"]'));
        if (after) {
          after.insertAdjacentHTML('afterend', `<div class="ls-grp" data-shp-grp><h3>Card shape</h3>${this.chips('shape', LIST, d.shape || 'poster')}</div>`);
          if (typeof icons === 'function') icons();
        }
      }
      return r;
    };
    // the studio may already be open (its code loads on first use): give the open draft a shape and draw again
    if (LS.draft && !LS.draft.shape) { LS.draft.shape = CS.all(); LS.draft.rshape = { ...CS.rows() }; try { LS.saved = JSON.stringify({ ...JSON.parse(LS.saved || '{}'), shape: LS.draft.shape, rshape: LS.draft.rshape }); } catch (e) {} try { if (document.querySelector('#' + LS.ID) && !document.querySelector('#' + LS.ID).hidden) LS.render(); } catch (e) {} }
    return true;
  };
  // Layout Studio's code arrives on first use (lz/): check cheaply until it is there
  if (!hook()) { const t = setInterval(() => { if (hook()) clearInterval(t); }, 400); }
})();
