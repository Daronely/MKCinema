
/* 3.13.3 addon tools: on every addon you added, Refresh (reads its manifest again now, for new catalogs or settings
   after reconfiguring) and Change address (swap in a new install link, e.g. after reconfiguring an addon, keeping
   its place in the list and whether it is on). Rollback: localStorage mkc:atOff=1. */
(function () {
  try { if (localStorage.getItem('mkc:atOff') === '1') return; } catch (e) { /* storage blocked: stay on */ }
  if (typeof renderAddons !== 'function' || typeof engine === 'undefined') return;
  const busy = new Set();
  async function refresh(base, btn) {
    if (busy.has(base)) return; busy.add(base); if (btn) btn.classList.add('at-spin');
    const a = engine.addons.find((x) => x.baseUrl === base); const before = a && JSON.stringify(a.manifest);
    try {
      const n = await engine.install(base, { builtin: !!(a && a.builtin), silent: true });
      engine.clearCache(); engine.emit('addons');
      toast(before === JSON.stringify(n.manifest) ? `${n.manifest.name} is up to date` : `${n.manifest.name} refreshed`, 'ok');
      try { Usage.add('feat', 'addon:refresh'); } catch (e) { /* counts off */ }
    } catch (e) {
      toast(`Could not refresh: ${await addonWhy(e, base)}`, 'err', 9000);
    } finally { busy.delete(base); if (btn && btn.isConnected) btn.classList.remove('at-spin'); }
  }
  async function change(old, input, row) {
    let base = ''; try { base = StremioEngine.normalize(input); } catch (e) { /* checked below */ }
    let host = ''; try { host = new URL(base).hostname; } catch (e) { /* not a link */ }
    if (!base || /\s/.test(String(input).trim()) || !/^https?:\/\//i.test(base) || !(host.includes('.') || host === 'localhost')) { toast('That is not an addon link. It usually ends in manifest.json.', 'err'); return; }
    if (base === old) { refresh(old); return; }
    if (engine.addons.some((x) => x.baseUrl === base)) { toast('That addon is already in your list', 'info'); return; }
    const i = engine.addons.findIndex((x) => x.baseUrl === old); const a = engine.addons[i]; if (!a) return;
    const save = row && row.querySelector('[data-atsave]'); if (save) save.disabled = true;
    try {
      const n = await engine.install(base, { enabled: a.enabled !== false, position: i, silent: true });
      engine.remove(old);   // clears cached answers and redraws
      toast(`${n.manifest.name} now uses its new address`, 'ok');
      try { Usage.add('feat', 'addon:readdress'); } catch (e) { /* counts off */ }
    } catch (e) {
      if (save && save.isConnected) save.disabled = false;
      toast(`Could not use that address: ${await addonWhy(e, base)}`, 'err', 9000);
    }
  }
  function editor(card, base) {
    const was = card.querySelector('.at-edit'); if (was) { was.remove(); card.classList.remove('at-editing'); return; }
    const f = document.createElement('form'); f.className = 'at-edit';
    f.innerHTML = `<input type="url" inputmode="url" autocomplete="off" spellcheck="false" aria-label="New addon address" placeholder="https://…/manifest.json" data-nav><button class="btn btn-prime btn-sm" type="submit" data-nav data-atsave><i data-lucide="check"></i>Save</button><button class="btn btn-ghost btn-sm" type="button" data-nav data-atno>Cancel</button><small>Paste the addon's new install link. It keeps its place in the list.</small>`;
    card.appendChild(f); card.classList.add('at-editing');
    const inp = f.querySelector('input'); inp.value = `${base}/manifest.json`;
    f.onsubmit = (e) => { e.preventDefault(); change(base, inp.value.trim(), f); };
    // Enter in the box saves (the app's own key handling can stop the form from seeing it)
    inp.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.isComposing && !inp.readOnly) { e.preventDefault(); e.stopPropagation(); change(base, inp.value.trim(), f); } });
    f.querySelector('[data-atno]').onclick = () => { f.remove(); card.classList.remove('at-editing'); const b = card.querySelector('[data-atedit]'); if (b) { if (IS_TV && typeof Nav !== 'undefined') Nav.focus(b, true); else b.focus(); } };
    icons();
    if (IS_TV && typeof Nav !== 'undefined') Nav.focus(inp, true); else { inp.focus(); try { inp.select(); } catch (e) { /* no select */ } }
  }
  function draw() {
    const cards = $$('#addonList > .addon');
    engine.addons.forEach((a, i) => {
      const card = cards[i]; if (!card || a.virtual) return;
      const tools = card.querySelector('.addon-tools'); if (!tools || tools.querySelector('[data-atref]')) return;
      const before = tools.querySelector('[data-rm]') || tools.querySelector('.switch');
      const mk = (attr, icon, label) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'ibtn'; b.setAttribute(attr, a.baseUrl); b.setAttribute('aria-label', label); b.title = label; b.innerHTML = `<i data-lucide="${icon}"></i>`; tools.insertBefore(b, before); return b; };
      if (!(a.error || a.stale)) mk('data-atref', 'rotate-cw', 'Refresh').onclick = (e) => refresh(a.baseUrl, e.currentTarget);
      if (!a.builtin) mk('data-atedit', 'pencil', 'Change address').onclick = () => editor(card, a.baseUrl);
    });
    icons();
  }
  const ra = renderAddons;
  renderAddons = function () { const r = ra.apply(this, arguments); try { draw(); } catch (e) { /* the list still works */ } return r; };
  window.MkAddonTools = { refresh, change };
})();
