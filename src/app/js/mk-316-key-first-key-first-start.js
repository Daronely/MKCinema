
/* 3.16 Key-first start. The first-start screens (Welcome, Home screen, Ready) get one more: "Have a debrid account?".
   Pick the service, paste the key (on a TV: "Use my phone", the 3.6.0 QR), and it is checked with the service right
   there. A refused key is never kept. Once it works, what is already in the account fills Home (3.12 Your cloud),
   and signing in carries the key to every other device. No service is picked for the person, and nothing is added
   that finds sources: no key = press Next. */
(() => {
  const safe = (fn, d) => { try { return fn(); } catch (e) { return d; } };
  const q = (s, r) => (r || document).querySelector(s);
  const count = (k) => safe(() => Usage.feat && Usage.feat(k));
  const svcs = () => Object.keys(DEBRID).sort((a, b) => DEBRID[a].label.localeCompare(DEBRID[b].label));
  let pick = '';
  const done = () => safe(() => Vault.service(), null);
  const synced = () => safe(() => !!(Account.user && CFG.syncKeys !== false), false);
  const okLine = () => `✓ ${esc(Vault.label(done()))} connected. What is already in your account shows on Home in a moment. ${synced() ? 'Your key syncs to your account, so every device you sign in on has it too.' : 'Sign in later (Settings › Account) and every device you sign in on gets it too.'}`;
  const STEP = {
    id: 'key',
    html: () => {
      const has = done();
      const phone = safe(() => typeof DebridPhone !== 'undefined' && IS_TV && DebridPhone.ok(), false);
      return `<div class="tw-sec kf-sec"><span class="tw-kicker">Your sources</span><h2 class="tw-h">Have a debrid account?</h2>
        <p class="kf-lede">Add your key once. Films and shows already in your account play from their title pages, and every device you sign in on gets it too.</p>
        ${phone ? `<div class="kf-row"><button type="button" class="btn btn-prime" data-nav id="kfPhone"><i data-lucide="smartphone"></i>Use my phone</button></div><span class="kf-or">Or type it here</span>` : ''}
        <div class="segc" role="radiogroup" aria-label="Debrid service">${svcs().map((k) => `<button type="button" data-nav data-kf="${k}" translate="no" role="radio" class="${pick === k ? 'on' : ''}" aria-checked="${pick === k}">${esc(DEBRID[k].label)}</button>`).join('')}</div>
        <div class="kf-row"><input class="inp mono" type="password" id="kfKey" placeholder="${pick ? `Paste your ${esc(DEBRID[pick].label)} API key` : 'API key'}" autocomplete="off" spellcheck="false" aria-label="Debrid API key"><button type="button" class="btn ${phone ? 'btn-ghost' : 'btn-prime'}" data-nav id="kfGo"><i data-lucide="plug-zap"></i>Connect</button></div>
        <small class="kf-st${has ? ' ok' : ''}" id="kfSt" role="status">${has ? okLine() : pick ? `Your key is at <a href="https://${esc(DEBRID[pick].help.split(' ')[0])}" target="_blank" rel="noopener">${esc(DEBRID[pick].help)}</a>.` : ''}</small>
        <p class="ss-note">No debrid account? Press Next. Addons, your own files and media servers work too.</p></div>`;
    },
    after: () => {
      const root = q('#tourBody'); if (!root) return;
      root.querySelectorAll('[data-kf]').forEach((b) => { b.onclick = () => { pick = b.dataset.kf; safe(() => renderTour()); setTimeout(() => { const i = q('#kfKey'); if (i && !IS_TV) i.focus(); }, 60); }; });
      const inp = q('#kfKey', root);
      if (inp) { inp.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') q('#kfGo').click(); }); if (typeof TvType !== 'undefined' && IS_TV) safe(() => TvType.guard(inp)); }
      const go = q('#kfGo', root);
      if (go) go.onclick = async () => {
        const st = q('#kfSt'), v = (q('#kfKey') || {}).value ? q('#kfKey').value.trim() : '';
        if (!pick) { toast('Pick your debrid service first', 'err'); const f = q('[data-kf]', root); if (f && IS_TV) safe(() => Nav.focus(f, true)); return; }
        if (!v) { toast(`Paste your ${DEBRID[pick].label} API key first`, 'err'); return; }
        const old = Vault.cfg()[pick] || ''; const k = pick;
        go.disabled = true; st.classList.remove('ok'); st.textContent = `Checking the key with ${DEBRID[k].label}…`;
        Vault.save(k, v);
        try {
          await Vault.test(k); count('keyfirst:ok');
          st.classList.add('ok'); st.innerHTML = okLine();
          if (window.MkCloudSrc) safe(() => MkCloudSrc.refresh(true));
          setTimeout(() => { const n = q('#tourNext'); if (n && IS_TV) safe(() => Nav.focus(n, true)); }, 80);
        } catch (e) {
          Vault.save(k, old); count('keyfirst:refused');   // a refused key is never kept
          st.textContent = `✗ ${DEBRID[k].label} did not accept it (${e.message}). Check that you copied the whole key.`;
        } finally { go.disabled = false; }
      };
      const ph = q('#kfPhone', root);
      if (ph) ph.onclick = () => { count('keyfirst:phone'); DebridPhone.open(); };
      setTimeout(() => {
        const f = q('#kfPhone', root) || q('[data-kf].on', root) || q('[data-kf]', root);
        if (f && f.isConnected && IS_TV) safe(() => Nav.focus(f, true));
      }, 140);
    },
  };
  window.MkKeyStep = STEP;
  // the key arrived from the phone (its window closes, focus comes back here): show it
  addEventListener('focusin', () => { const st = q('#kfSt'); if (st && done() && !st.classList.contains('ok')) { st.classList.add('ok'); st.innerHTML = okLine(); } }, true);
  try { if (typeof Tour240 !== 'undefined' && Tour240.CHAPTER) Tour240.CHAPTER.key = 'Your sources'; } catch (e) { /* no label */ }
})();
