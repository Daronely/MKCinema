/* Feature journeys for tools/journey-check.mjs: every feature reachable from the command bar, title pages, the player
   panel and Settings, one by one, on a phone, a computer and a TV remote, with the same generic checks as the main
   journeys plus: noop (the feature did nothing visible) and blank (it opened an empty page).

   The command sweep is long, so a normal run covers a quarter of the commands, chosen by the hour (UTC 0-5, 6-11,
   12-17, 18-23), which covers every command once a day with the 6-hourly bug hunt. JC_PART=all runs every command;
   JC_PART=2/4 picks a part; JC_CMDS=<regex> runs only matching commands.

   Journeys: commands, settingsall (every switch, choice and slider in Settings, flipped and put back), playerall (every
   player button, every row of each player tab, the keys, hold for 2x, X-Ray), titleall (every button on a film and a
   series page), pagesall (every button on Library, Live TV, Discover, Explore, Movies, Series, Anime, Music, Calendar,
   Sports), and features: the 6-hourly rotation (a quarter of the commands plus one of the four sweeps, by the same
   UTC hour), so the bug hunt covers every feature once a day. JC_PART=all with --journeys=features runs everything. */

// commands that leave the app, send something to a server or change the device's state for good: opened, never sent
export const CMD_SKIP = /^(Install MKCinema as an app)$/;
// commands that only switch something on or off (no page or panel opens): checked for errors and a visible answer only
export const CMD_TOGGLE = /^(Toggle curved IMAX wall|Toggle sound|Effects: (High|Balanced|Low)|Cel look on or off|Sensory-friendly on or off|Live TV: go back to the last channel|Check for updates|Copy my setup code)$/;

export function featureJourneys({ report, homeTo, openSeed, setJourney }) {
  const part = (() => {
    const p = process.env.JC_PART || '';
    if (p === 'all') return null;
    const m = p.match(/^(\d)\/(\d)$/); if (m) return [Number(m[1]) - 1, Number(m[2])];
    return [Math.floor(new Date().getUTCHours() / 6), 4];
  })();
  const only = process.env.JC_CMDS ? new RegExp(process.env.JC_CMDS, 'i') : null;

  // what a person can see now: the open view, panels, menus, toasts; used to tell "something happened"
  const seen = (r) => r.ev(() => {
    const top = __jc.top();
    const t = document.getElementById(top) || document.body;
    const txt = (t.innerText || '').replace(/\s+/g, ' ').trim();
    const toasts = [...document.querySelectorAll('#toasts > *, .toast')].filter((e) => e.getClientRects().length && __jc.op(e) > .3).map((e) => e.textContent.trim().slice(0, 80));
    const pics = t.querySelectorAll('img, video, canvas, svg').length;
    return { view: window.S && S.view, panels: __jc.panels().join(','), floating: __jc.floating().join(','), top, len: txt.length, head: txt.slice(0, 120), toasts, pics,
      layers: __jc.layers().map((l) => l.id).join(','), cls: document.documentElement.className + '|' + document.body.className,
      ls: (() => { let h = 0; try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (/usage|health|lastSeen|^mkc:t[A-Z]|session/i.test(k)) continue; const v = k + localStorage.getItem(k); for (let j = 0; j < v.length; j++) h = (h * 31 + v.charCodeAt(j)) | 0; } } catch (e) { /* none */ } return h; })(),
      page: location.pathname, menu: document.documentElement.classList.contains('ezb-menu-open'), url: location.hash, hud: !!document.querySelector('#player:not([hidden])') };
  });

  async function runCommand(r, label) {
    // the way a person runs it: open the command bar (Search), type, pick the line
    if (r.tv) await r.ev(() => openPalette());
    else if (!(await r.press('#openPalette, #mkPillSearch, [data-act="search"], button[aria-label="Search"]'))) await r.ev(() => openPalette());
    await r.p.waitForTimeout(700);
    await r.ev(() => { const i = document.getElementById('palInput'); if (i) { i.value = ''; i.focus(); } });
    await r.p.keyboard.type(label.slice(0, 40), { delay: 8 });
    await r.p.waitForTimeout(900);
    const pi = await r.ev((l) => { const it = PAL.items.find((x) => x.kind === 'row' && x.group === 'Commands' && x.label === l); return it ? it.i : -1; }, label);
    if (pi < 0) { const d = await r.ev(() => ({ v: (document.getElementById('palInput') || {}).value, act: `${document.activeElement.id}/${document.activeElement.className}`, n: PAL.items.length, pal: !document.getElementById('palette').hidden, top: __jc.top() })); return `error: the command bar did not list it ${JSON.stringify(d)}`; }
    if (r.tv) {
      // the remote: Down through the list to the line, then OK
      const n = await r.ev(() => PAL.sel);
      for (let k = n; k < pi && k < n + 60; k++) { await r.key('ArrowDown'); await r.p.waitForTimeout(60); }
      const sel = await r.ev(() => PAL.sel);
      if (sel !== pi) await r.ev((i) => { PAL.sel = i; palRender(); }, pi);
      await r.ev(() => document.getElementById('palInput').focus());
      await r.key('Enter');
      return true;
    }
    return r.press(`#palRes [data-pi="${pi}"]`);
  }

  async function commands(r) {
    let list = await r.ev(() => COMMANDS.map((c) => c.label));
    list = list.filter((l) => !CMD_SKIP.test(l) && (!only || only.test(l)));
    if (part && !only) list = list.filter((_, i) => i % part[1] === part[0]);
    for (const label of list) {
      // a command that opened another page (the phone remote, a guide) leaves the app: come back to it
      if (!(await r.ev(() => typeof openPalette === 'function').catch(() => false))) {
        await r.p.goto(r.p.url().replace(/[^/]*([?#].*)?$/, ''), { waitUntil: 'domcontentloaded' }).catch(() => {});
        await r.p.waitForFunction(() => typeof openPalette === 'function' && document.querySelector('#homeRows .card, #view-home .rail .card'), null, { timeout: 40000 }).catch(() => {});
        await r.p.waitForTimeout(2500); await r.dismiss();
      }
      await homeTo(r);
      await r.ev(() => { try { if (typeof closePalette === 'function') closePalette(); } catch (e) { /* closed */ } });
      const before = await seen(r);
      const step = `cmd: ${label}`.slice(0, 60);
      const st = await r.step(step, () => runCommand(r, label), { settle: 2200, watch: 2200 });
      if (!st) continue;
      const after = await seen(r);
      const changed = ['view', 'panels', 'floating', 'layers', 'menu', 'url', 'hud', 'head', 'cls', 'ls', 'page'].some((k) => before[k] !== after[k]) || after.toasts.length > 0;
      if (!changed) report(step, 'FAIL', 'noop', `nothing visible happened (top layer ${after.top})`);
      else if (!CMD_TOGGLE.test(label) && after.top !== 'app' && after.len < 25 && after.pics < 2) report(step, 'FAIL', 'blank', `${after.top} opened with almost nothing on it: "${after.head}"`);
      if (CMD_TOGGLE.test(label)) { // switch it back
        if (/^(Toggle|Cel look|Sensory)/.test(label)) await runCommand(r, label).catch(() => {});
        await r.p.waitForTimeout(900);
        continue;
      }
      await r.remoteSweep(step);
      if (after.page !== before.page) { report(step, 'PASS', '', `opened ${after.page}`); continue; }
      const open = after.panels || after.floating || after.menu || after.hud || (after.top && after.top !== 'app');
      if (open) {
        await r.backStep(`${step} (back)`.slice(0, 70));
        // Back must leave nothing of it on screen (layers the main check does not know by name, such as Find addons)
        let left = await seen(r);
        // phone Settings has two levels: a command that opens a section lands inside it (with "< Settings" at the top),
        // so the first Back goes up to the Settings list and the second closes Settings. Both must work.
        if (r.D.input === 'tap' && !r.tv && left.top === 'settings' && after.top === 'settings') {
          await r.backStep(`${step} (back 2)`.slice(0, 70));
          left = await seen(r);
        }
        if (left.top !== before.top && left.top !== 'app' && left.top === after.top) {
          report(`${step} (back)`.slice(0, 70), 'FAIL', 'back', `${r.tv ? 'Back' : r.D.input === 'tap' ? 'Back' : 'Escape'} left ${left.top} open`);
          await r.ev(() => { try { document.activeElement.blur(); back(); } catch (e) { /* none */ } }); await r.p.waitForTimeout(800);
        }
      }
    }
  }

  /* Settings: every switch and choice in every section, flipped and put back. Checks: no error, the setting answers
     (the switch moves or the choice is saved), the page does not jump away, and on a TV the remote can reach it. */
  async function openSettings(r) {
    await homeTo(r);
    if (await r.press('#ezbMenuB, #mkPillMenu, #ezbMenuP')) { await r.p.waitForTimeout(900); if (await r.press('#ezbMenu [data-mk="#openSettings"], #ezbMenu [data-mk="settings"]')) { await r.p.waitForTimeout(1500); return true; } }
    await r.ev(() => openSettings()); await r.p.waitForTimeout(1500); return true;
  }
  async function settingsAll(r) {
    if (!(await openSettings(r))) return report('open settings', 'SKIP', '', 'Settings did not open');
    const secs = await r.ev(() => [...document.querySelectorAll('#settings [data-sec]')].map((e) => e.dataset.sec));
    const onlySec = process.env.JC_SECS ? new RegExp(process.env.JC_SECS) : null;
    for (const sec of secs) {
      if (onlySec && !onlySec.test(sec)) continue;
      if (!(await r.ev(() => typeof openPalette === 'function').catch(() => false))) { await r.p.goto(r.p.url().replace(/#.*$/, '')).catch(() => {}); await r.p.waitForTimeout(9000); await r.dismiss(); }
      if (!(await r.ev(() => { const s = document.getElementById('settings'); return s && !s.hidden; }))) await openSettings(r);
      const opened = await r.step(`settings: ${sec}`, () => r.press(`#settings [data-sec="${sec}"]`), { settle: 900, watch: 900 });
      if (!opened) continue;
      // the controls of this section: switches and drop-down choices (buttons can sign out, delete or send, so they are left alone)
      const n = await r.ev(() => { window.__jcVal = (e) => e.classList.contains('segc') ? (e.querySelector('button.on') || {}).dataset?.v : e.tagName === 'SELECT' || e.type === 'range' ? e.value : e.type === 'checkbox' ? e.checked : e.getAttribute('aria-checked'); window.__jcCtl = [...document.querySelectorAll('#settings .switch[role=switch], #settings .segc, #settings select, #settings input[type=checkbox], #settings input.rng')].filter((e) => e.getClientRects().length && !e.closest('nav') && !e.disabled);
        return window.__jcCtl.length; });
      for (let i = 0; i < n; i++) {
        const info = await r.ev((i) => { const e = window.__jcCtl[i]; if (!e || !e.isConnected) return null; const row = e.closest('label, .set-row, .row, .field, .opt, li') || e.parentElement;
          return { k: e.id, lab: (row.innerText || e.getAttribute('aria-label') || e.name || e.id || '').replace(/\s+/g, ' ').trim().slice(0, 50), tag: e.tagName, tag: e.classList.contains('segc') ? 'SEG' : e.classList.contains('rng') ? 'RANGE' : e.tagName, val: window.__jcVal(e), opts: e.tagName === 'SELECT' ? [...e.options].map((o) => o.value) : e.classList.contains('segc') ? [...e.querySelectorAll('button')].map((b) => b.dataset.v) : null }; }, i);
        if (!info) continue;
        if (/\b(sign out|delete|erase|reset|kids?|pin|lock)\b|^(app |interface )?language|snappy|interface size|text size|torrent|private dns/i.test(info.lab)) { report(`set ${sec}: ${info.lab}`.slice(0, 70), 'SKIP', '', 'left alone on purpose (changes the device for the rest of the run)'); continue; }
        await r.ev(() => { __jc.errs.length = 0; }); r.pageErrs.length = 0;
        const ls0 = await r.ev(() => JSON.stringify(localStorage).length + '|' + Object.keys(localStorage).length);
        const flip = async () => {
          if (info.tag === 'RANGE') { await r.ev((i) => { const e = window.__jcCtl[i]; const st = Number(e.step) || 1; e.value = Number(e.value) + st <= Number(e.max) ? Number(e.value) + st : Number(e.value) - st; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); }, i); return true; }
          if (info.tag === 'SEG') { const nv = info.opts.find((v) => v !== info.val); if (nv == null) return false;
            const h = await r.p.evaluateHandle(([i, v]) => { const b = [...window.__jcCtl[i].querySelectorAll('button')].find((x) => x.dataset.v === v); b.scrollIntoView({ block: 'center' }); return b; }, [i, nv]);
            const el = h.asElement(); if (r.tv) { await el.evaluate((b) => { if (typeof Nav !== 'undefined') Nav.focus(b, true); else b.focus(); }); await r.p.waitForTimeout(150); await r.key('Enter'); return true; }
            const bb = await el.boundingBox(); if (!bb) return false; if (r.D.input === 'tap') await r.p.touchscreen.tap(bb.x + bb.width / 2, bb.y + bb.height / 2); else await r.p.mouse.click(bb.x + bb.width / 2, bb.y + bb.height / 2); return true; }
          if (info.tag === 'SELECT') { const nv = info.opts.find((v) => v !== info.val); if (nv == null) return false;
            await r.ev(([i, v]) => { const e = window.__jcCtl[i]; e.value = v; e.dispatchEvent(new Event('change', { bubbles: true })); e.dispatchEvent(new Event('input', { bubbles: true })); }, [i, nv]); return true; }
          if (r.tv) { await r.ev((i) => { const e = window.__jcCtl[i]; e.scrollIntoView({ block: 'center' }); const t = e.closest('label') || e; if (typeof Nav !== 'undefined') Nav.focus(Nav.items(Nav.root()).includes(t) ? t : e, true); else e.focus(); }, i); await r.p.waitForTimeout(150); await r.key('Enter'); return true; }
          const h = await r.p.evaluateHandle((i) => { const e = window.__jcCtl[i]; e.scrollIntoView({ block: 'center' }); const l = e.closest('label'); const vis = (x) => x && x.getBoundingClientRect().width > 4; return vis(e) ? e : (vis(l) ? l : e.parentElement); }, i);
          const b = await h.asElement().boundingBox(); if (!b) return false;
          if (r.D.input === 'tap') await r.p.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2); else await r.p.mouse.click(b.x + b.width / 2, b.y + b.height / 2);
          return true;
        };
        const ok = await flip();
        await r.p.waitForTimeout(500);
        const st = await r.ev((i) => { const e = window.__jcCtl[i]; return { con: !!(e && e.isConnected), val: e ? window.__jcVal(e) : null, open: !document.getElementById('settings').hidden, dlg: __jc.floating().filter((f) => !/settings/i.test(f)) }; }, i).catch(() => ({ con: false, gone: true }));
        const ls1 = await r.ev(() => JSON.stringify(localStorage).length + '|' + Object.keys(localStorage).length).catch(() => ls0);
        const errs = [...r.pageErrs, ...(await r.ev(() => __jc.errs.splice(0)).catch(() => []))];
        const label = `set ${sec}: ${info.lab}`.slice(0, 70) + (info.k ? ` [${info.k}]` : '');
        if (!ok) report(label, 'SKIP', '', 'could not reach the control');
        else if (errs.length) report(label, 'FAIL', 'errors', [...new Set(errs)].slice(0, 2).join(' | '));
        else if (st.gone) report(label, 'FAIL', 'errors', 'the page went away after changing it');
        else if (!st.open) report(label, 'FAIL', 'return', 'Settings closed by itself after changing it');
        else if (st.con && String(st.val) === String(info.val) && ls0 === ls1 && !st.dlg.length) report(label, 'FAIL', 'noop', `${r.tv ? 'OK on the remote' : 'pressing it'} did not change it (still ${info.val})`);
        else report(label, 'PASS', '', '');
        // put it back (a dialog it opened is closed first)
        if (st.dlg && st.dlg.length) { await r.back(); await r.p.waitForTimeout(500); }
        if (st.con && String(st.val) !== String(info.val)) {
          if (info.tag === 'SELECT' || info.tag === 'RANGE') await r.ev(([i, v]) => { const e = window.__jcCtl[i]; e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); }, [i, info.val]).catch(() => {});
          else if (info.tag === 'SEG') await r.ev(([i, v]) => { const b = [...window.__jcCtl[i].querySelectorAll('button')].find((x) => x.dataset.v === v); if (b) b.click(); }, [i, info.val]).catch(() => {});
          else await r.ev((i) => { const e = window.__jcCtl[i]; (e.closest('label') || e).click(); }, i).catch(() => {});
          await r.p.waitForTimeout(300);
        }
        // a redraw can replace the controls: find them again
        if (!st.con) await r.ev(() => { window.__jcCtl = [...document.querySelectorAll('#settings .switch[role=switch], #settings .segc, #settings select, #settings input[type=checkbox], #settings input.rng')].filter((e) => e.getClientRects().length && !e.closest('nav') && !e.disabled); });
      }
      await r.remoteSweep(`settings ${sec}`);
      if (r.dev === 'phone') await r.back();
    }
    await r.backStep('leave settings', { expectPanel: 'settings' });
  }

  /* The player: start the test film, then every button on the watch screen, every line of every tab of the
     settings panel, and the keyboard tools. */
  async function startPlay(r, id = 'tt0111161', type = 'movie') {
    await homeTo(r);
    if (!(await openSeed(r, id, type))) { if (process.env.JC_DEBUG) console.log('seed failed'); return false; }
    await r.p.waitForTimeout(1200);
    if (!(await r.press('#jcRow [data-card]'))) { if (process.env.JC_DEBUG) console.log('no card'); return false; }
    await r.p.waitForFunction(() => [...document.querySelectorAll('#detail .stream[data-si], #detail [data-src]')].some((b) => /Test 1080p/i.test(b.textContent)), null, { timeout: 20000 }).catch(() => {});
    await r.p.waitForFunction(() => { const b = document.getElementById('dSmart'); return b && b.getClientRects().length && __jc.op(b) > .9; }, null, { timeout: 15000 }).catch(() => {});
    const ok = await r.ev(() => { const b = [...document.querySelectorAll('#detail .stream[data-si], #detail [data-src]')].find((x) => /Test 1080p/i.test(x.textContent) && x.getClientRects().length); if (!b) return false; b.setAttribute('data-jc-src', '1'); return true; });
    if (!(await r.press(ok ? '[data-jc-src]' : '#dSmart'))) { if (process.env.JC_DEBUG) console.log('no play button', ok, await r.ev(() => [...document.querySelectorAll('#detail button, #detail [data-si]')].filter((b) => b.getClientRects().length).map((b) => `${b.id}|${b.className}|${b.textContent.trim().slice(0, 30)}`).slice(0, 40).join('\n'))); return false; }
    await r.p.waitForFunction(() => { const v = document.getElementById('video'); return v && v.currentTime > 1; }, null, { timeout: 30000 }).catch(() => {});
    // the test film is 3 minutes long and a resume lands near its end: start each run from the top
    await r.ev(() => { const v = document.getElementById('video'); if (v && v.currentTime > 30) v.currentTime = 2; }).catch(() => {});
    await r.p.waitForTimeout(800);
    const res = await r.ev(() => { const v = document.getElementById('video'); return { ok: !!(v && v.currentTime > 1), t: v && v.currentTime, src: v && v.currentSrc, player: !document.getElementById('player').hidden, toasts: [...document.querySelectorAll('.toast')].map((x) => x.textContent.trim()).join('|').slice(0, 200), vids: [...document.querySelectorAll('video')].map((x) => `${x.id || x.className}:${x.currentTime.toFixed(1)}:${(x.currentSrc || '').slice(0, 40)}`).join(' ') }; });
    if (process.env.JC_DEBUG) console.log('startPlay', ok, JSON.stringify(res));
    return res.ok;
  }
  const wake = async (r) => { if (r.tv) { await r.key('ArrowUp'); } else { await r.p.mouse.move(300, 300, { steps: 3 }); await r.p.mouse.move(420, 380, { steps: 3 }); } await r.ev(() => { try { wakeHud(); } catch (e) { /* none */ } }); await r.p.waitForTimeout(900); };
  const pstate = (r) => r.ev(() => { const v = document.getElementById('video'); const vis = (id) => { const e = document.getElementById(id); return !!(e && !e.hidden && e.getClientRects().length && __jc.op(e) > .3); };
    return { t: v ? v.currentTime : -1, paused: v ? v.paused : null, rate: v ? v.playbackRate : 0, vol: v ? v.volume : 0, muted: v ? v.muted : null, open: ['optMenu', 'subMenu', 'dspPop', 'srcDrawer', 'partyDrawer', 'txDrawer', 'xray', 'castLayer', 'splitLayer', 'pxStats', 'pxKeys'].filter(vis),
      floating: __jc.floating().join(','), pcls: (document.getElementById('player') || {}).className || '', html: document.documentElement.className, toasts: [...document.querySelectorAll('#toasts > *, .toast')].filter((e) => e.getClientRects().length).map((e) => e.textContent.trim().slice(0, 60)), player: vis('player'), fs: !!document.fullscreenElement, pip: !!document.pictureInPictureElement }; });
  const closeAll = async (r) => { for (let i = 0; i < 3; i++) { await r.p.waitForTimeout(700); const s = await pstate(r); if (!s.open.length || !s.player) break; await r.back(); await r.p.waitForTimeout(900); } };

  async function playerAll(r) {
    if (!(await startPlay(r))) return report('play the test film', 'SKIP', '', 'the test film did not start');
    report('play the test film', 'PASS', '', '');
    if (process.env.JC_PROBE) {
      await wake(r);
      const v0 = await r.ev(() => ({ t: video.currentTime, p: video.paused }));
      await r.p.keyboard.press('.'); await r.p.waitForTimeout(700);
      console.log('frame key', JSON.stringify(v0), JSON.stringify(await r.ev(() => ({ t: video.currentTime, p: video.paused, act: document.activeElement.id + '/' + document.activeElement.tagName, toasts: [...document.querySelectorAll('#toasts *')].map((x) => x.textContent).join('|').slice(0, 100) }))));
      await r.ev(() => video.play());
      const box = await r.ev(() => { const v = document.getElementById('video').getBoundingClientRect(); return { x: v.left + v.width * .5, y: v.top + v.height * .4 }; });
      await r.p.mouse.move(box.x, box.y); await r.p.waitForTimeout(300);
      const hit = await r.ev(([x, y]) => { const e = document.elementFromPoint(x, y); return e.id + '.' + e.className; }, [box.x, box.y]);
      await r.p.mouse.down(); const rates = []; for (let i = 0; i < 8; i++) { await r.p.waitForTimeout(250); rates.push(await r.ev(() => video.playbackRate)); } await r.p.mouse.up();
      console.log('hold', hit, rates.join(','), await r.ev(() => video.playbackRate), await r.ev(() => String(CFG.hold2x ?? CFG.holdFast ?? Object.keys(CFG).filter((k) => /hold/i.test(k)).map((k) => k + '=' + CFG[k]))));
      return;
    }
    const BTN = ['pSubs', 'pDsp', 'pOpts', 'pSrcBtn', 'pSplit', 'pParty', 'pCast', 'pAmb', 'pMini', 'pPip', 'pFull', 'pMute', 'pBack', 'pFwd', 'pPlay', 'pLock'];
    for (const id of BTN) {
      const vis = await r.ev((id) => { const e = document.getElementById(id); return !!(e && !e.hidden); }, id);
      if (!vis) { report(`player button ${id}`, 'SKIP', '', 'not on this device'); continue; }
      await closeAll(r); await wake(r);
      const b = await pstate(r);
      const label = `player: ${await r.ev((id) => document.getElementById(id).getAttribute('aria-label'), id)}`;
      const st = await r.step(label, async () => { await wake(r); return r.press(`#${id}`); }, { settle: 1200, watch: 1400, video: true });
      if (!st) continue;
      const a = await pstate(r);
      const changed = JSON.stringify([b.open, b.floating, b.pcls, b.html, b.paused, b.muted, b.fs, b.pip, b.player]) !== JSON.stringify([a.open, a.floating, a.pcls, a.html, a.paused, a.muted, a.fs, a.pip, a.player]) || Math.abs(a.t - b.t) > 5 || a.toasts.length;
      if (!changed) report(label, 'FAIL', 'noop', 'pressing it did nothing visible');
      // undo what it did
      if (id === 'pLock') { await r.ev(() => { try { document.getElementById('pLock').click(); } catch (e) { /* none */ } }); await r.ev(() => { const u = document.querySelector('#pUnlock, .unlock, [data-unlock]'); if (u) u.click(); }); }
      if (id === 'pPlay' && a.paused) await r.key(' ');
      if (id === 'pMute' && a.muted) await r.ev(() => { document.getElementById('pMute').click(); });
      if (id === 'pFull' && a.fs) await r.ev(() => document.exitFullscreen().catch(() => {}));
      if (id === 'pPip' && a.pip) await r.ev(() => document.exitPictureInPicture().catch(() => {}));
      if (id === 'pMini') {
        const mini = await r.ev(() => { const m = document.getElementById('miniPlay'); const v = m && m.querySelector('video'); return !!(m && m.getClientRects().length && v && !v.paused); });
        report(`${label} (plays in the corner)`, mini ? 'PASS' : 'FAIL', mini ? '' : 'noop', mini ? '' : 'no playing mini player in the corner');
        if (mini) { await r.press('#miniPlay [data-mpfull]'); await r.p.waitForTimeout(1200);
          const back = await r.ev(() => !document.getElementById('player').hidden && !document.getElementById('video').paused);
          report(`${label} (back to full size)`, back ? 'PASS' : 'FAIL', back ? '' : 'return', back ? '' : `Back to full size did not bring the playing film back ${JSON.stringify(await r.ev(() => ({ player: !document.getElementById('player').hidden, vids: [...document.querySelectorAll('video')].filter((v) => v.currentSrc).map((v) => `${v.id}<${v.parentElement.id || v.parentElement.className}>:${v.currentTime.toFixed(1)}:${v.paused ? 'paused' : 'playing'}`), mini: !!document.getElementById('miniPlay') })))}`); }
        continue;
      }
      if (a.open.length && !a.fs) await r.backStep(`${label} (back)`);
      if (!(await r.ev(() => !document.getElementById('player').hidden))) { report(label, 'FAIL', 'return', 'the player closed'); if (!(await startPlay(r))) return; }
    }
    // the settings panel: every tab, every line
    await closeAll(r); await wake(r);
    if (!(await r.press('#pOpts'))) return;
    await r.p.waitForTimeout(900);
    // the simple Quick card first: its "all settings" link opens the tabs
    await r.ev(() => { try { if (window.RxSimple) RxSimple.full(); } catch (e) { /* none */ } });
    const tabs = await r.ev(() => PxMenu.TABS.map((t) => t[0]));
    for (const tab of tabs) {
      await r.ev((t) => { if (document.getElementById('optMenu').hidden) PxMenu.open(t); else { PxMenu.tab = t; renderOptMenu(); } }, tab);
      await r.p.waitForTimeout(700);
      const rows = await r.ev(() => [...document.querySelectorAll('#optMenu button, #optMenu select, #optMenu input')].filter((e) => e.getClientRects().length && !e.closest('[role=tablist], .px-tabs, .tabs')).map((e, i) => { e.setAttribute('data-jc-r', i); return (e.getAttribute('aria-label') || e.closest('.om-row, .row, label, li')?.innerText || e.textContent || e.title || e.id).replace(/\s+/g, ' ').trim().slice(0, 48); }));
      for (let i = 0; i < rows.length; i++) {
        const lab = rows[i];
        if (!lab || /^(close|back|×)$/i.test(lab) || /lock/i.test(lab)) continue;
        if (!(await r.ev(() => !document.getElementById('player').hidden))) { if (!(await startPlay(r))) return; }
        if (await r.ev(() => document.getElementById('optMenu').hidden)) { await wake(r); await r.ev((t) => PxMenu.open(t), tab); await r.p.waitForTimeout(600);
          await r.ev(() => [...document.querySelectorAll('#optMenu button, #optMenu select, #optMenu input')].filter((e) => e.getClientRects().length && !e.closest('[role=tablist], .px-tabs, .tabs')).forEach((e, i) => e.setAttribute('data-jc-r', i))); }
        const el = await r.ev((i) => { const e = document.querySelector(`#optMenu [data-jc-r="${i}"]`); return e ? e.tagName : null; }, i);
        if (!el) continue;
        await r.ev(() => { __jc.errs.length = 0; }); r.pageErrs.length = 0;
        const b = await pstate(r); const m0 = await r.ev(() => document.getElementById('optMenu').innerText.length + '|' + document.getElementById('optMenu').innerHTML.length);
        if (el === 'SELECT') await r.ev((i) => { const e = document.querySelector(`#optMenu [data-jc-r="${i}"]`); e.selectedIndex = (e.selectedIndex + 1) % e.options.length; e.dispatchEvent(new Event('change', { bubbles: true })); }, i);
        else if (el === 'INPUT') await r.ev((i) => { const e = document.querySelector(`#optMenu [data-jc-r="${i}"]`); if (e.type === 'range') { e.value = Number(e.value) + (Number(e.step) || 1) * (Number(e.value) < Number(e.max) ? 1 : -1); e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); } else e.click(); }, i);
        else if (!(await r.press(`#optMenu [data-jc-r="${i}"]`))) continue;
        await r.p.waitForTimeout(700);
        const a = await pstate(r); const m1 = await r.ev(() => { const m = document.getElementById('optMenu'); return m.innerText.length + '|' + m.innerHTML.length; });
        const errs = [...r.pageErrs, ...(await r.ev(() => __jc.errs.splice(0)))];
        const label = `player ${tab}: ${lab}`.slice(0, 70);
        const changed = m0 !== m1 || JSON.stringify(b) !== JSON.stringify(a);
        if (errs.length) report(label, 'FAIL', 'errors', [...new Set(errs)].slice(0, 2).join(' | '));
        else if (!changed) report(label, 'FAIL', 'noop', 'pressing it did nothing visible');
        else report(label, 'PASS', '', '');
        // a line that opened another panel or paused the film: back to the tab
        if (a.paused && !b.paused) await r.ev(() => { const v = document.getElementById('video'); v.play().catch(() => {}); });
        if (a.open.some((x) => x !== 'optMenu') || a.floating) { await r.back(); await r.p.waitForTimeout(500); }
        await r.ev(() => { const v = document.getElementById('video'); if (v) { v.playbackRate = 1; v.loop = false; } try { if (typeof P !== 'undefined') { P.ab = null; } } catch (e) { /* none */ } });
        await r.ev((t) => { const m = document.getElementById('optMenu'); if (m.hidden) PxMenu.open(t); else if (PxMenu.tab !== t) { PxMenu.tab = t; renderOptMenu(); } [...document.querySelectorAll('#optMenu button, #optMenu select, #optMenu input')].filter((e) => e.getClientRects().length && !e.closest('[role=tablist], .px-tabs, .tabs')).forEach((e, i) => e.setAttribute('data-jc-r', i)); }, tab).catch(() => {});
      }
      if (r.tv) await r.remoteSweep(`player ${tab}`);
    }
    await closeAll(r);
    // keyboard tools (computers): stats, shortcut sheet, quick jump ring, bookmark, frame step, hold for 2x
    if (!r.tv && r.D.input !== 'tap') {
      for (const [k, what] of [['i', 'playback stats'], ['?', 'shortcut sheet'], ['c', 'audio and subtitles'], ['s', 'sources'], ['a', 'sound tab'], ['.', 'next frame'], ['f', 'full screen']]) {
        const b = await pstate(r);
        const st = await r.step(`player key ${k} (${what})`, async () => { await wake(r); await r.p.keyboard.press(k); return true; }, { settle: 900, watch: 900, video: true });
        if (!st) continue;
        const a = await pstate(r);
        if (JSON.stringify([b.open, b.floating, b.pcls, b.fs, b.paused]) === JSON.stringify([a.open, a.floating, a.pcls, a.fs, a.paused]) && !a.toasts.length && !(k === '.' && Math.abs(a.t - b.t) > 0.01 && Math.abs(a.t - b.t) < 0.5)) report(`player key ${k} (${what})`, 'FAIL', 'noop', 'the key did nothing visible');
        if (a.fs) await r.ev(() => document.exitFullscreen().catch(() => {}));
        if (k === 'i' || k === '?' || k === 'r') { await r.p.keyboard.press(k === '?' ? '?' : k); await r.p.waitForTimeout(400); } await closeAll(r);
        if (!(await r.ev(() => !document.getElementById('player').hidden))) { report(`player key ${k} (${what})`, 'FAIL', 'return', `the player closed ${JSON.stringify(a)}`); if (!(await startPlay(r))) return; }
      }
      // hold the mouse on the picture: 2x while held
      const box = await r.ev(() => { const v = document.getElementById('video').getBoundingClientRect(); return { x: v.left + v.width * .5, y: v.top + v.height * .4 }; });
      await closeAll(r); await r.ev(() => { const v = document.getElementById('video'); v.playbackRate = 1; return v.play().catch(() => {}); }); await r.p.waitForTimeout(600);
      await r.p.mouse.move(box.x, box.y); await r.p.mouse.down(); await r.p.waitForTimeout(1500);
      const held = await r.ev(() => document.getElementById('video').playbackRate); await r.p.mouse.up(); await r.p.waitForTimeout(500);
      const after = await r.ev(() => document.getElementById('video').playbackRate);
      report('player: hold the mouse for 2x speed', held >= 2 && after === 1 ? 'PASS' : 'FAIL', held >= 2 && after === 1 ? '' : 'noop', held >= 2 && after === 1 ? '' : `speed while held ${held}, after ${after}`);
    }
    // pause: X-Ray (off by default: Settings › Playback › X-Ray when paused)
    await r.ev(() => setCfg('xray', true));
    await wake(r); await r.ev(() => { document.getElementById('video').pause(); }); await r.p.waitForTimeout(3500);
    const xr = await r.ev(() => { const x = document.getElementById('xray'); return !!(x && !x.hidden && x.getClientRects().length); });
    report('player: X-Ray on pause', xr ? 'PASS' : 'FAIL', xr ? '' : 'noop', xr ? '' : 'pausing did not show X-Ray (cast) on the paused screen');
    await r.key(' ');
    await r.backStep('leave player', { expectPanel: 'player' });
  }

  /* Every button on a page, one by one: it must answer (open, switch, move or say something), raise no error, and
     Back must return to the page. Cards and source rows are left to the other journeys. */
  const DANGER = /sign out|log ?out|delete|remove|erase|reset|forget|uninstall|report|send|block|clear|unlink|disconnect|donate|ko-fi|support|install|download|record/i;
  async function buttonSweep(r, name, open, scope) {
    if (!(await open())) return report(`${name}: open`, 'SKIP', '', 'could not open it');
    await r.p.waitForTimeout(1500);
    const mark = () => r.ev((sc) => { const root = document.querySelector(sc); if (!root) return [];
      // a select cannot be pressed headless and a chip that is already chosen does nothing by design: both left out
      return [...root.querySelectorAll('button, [role=button], a[href^="#"]')].filter((e) => { const b = e.getBoundingClientRect(); return b.width > 4 && b.height > 4 && __jc.op(e) > .3 && !(e.classList.contains('chip') && e.classList.contains('on')) && e.getAttribute('aria-pressed') !== 'true' && e.getAttribute('aria-selected') !== 'true' && !(e.getAttribute('role') === 'radio' && e.getAttribute('aria-checked') === 'true') && !e.closest('[data-card], .card, .stream, [data-si], [data-src], .rail, .ep, [data-ep], .row-h, .chips-scroll, nav'); })
        .map((e, i) => { e.setAttribute('data-jc-b', i); return (e.getAttribute('aria-label') || e.title || e.textContent || e.value || '').replace(/\s+/g, ' ').trim().slice(0, 40); }); }, scope);
    const labels = await mark();
    const done = new Set();
    for (let i = 0; i < labels.length && i < 40; i++) {
      const lab = labels[i]; if (!lab || done.has(lab) || DANGER.test(lab) || /^(close|back|×|✕)$/i.test(lab)) continue; done.add(lab);
      if (!(await r.ev((sc) => !!document.querySelector(sc) && document.querySelector(sc).getClientRects().length > 0, scope))) { if (!(await open())) break; await r.p.waitForTimeout(1200); }
      const cur = await mark(); const j = cur.indexOf(lab); if (j < 0) continue;
      const b = await seen(r);
      const inner0 = await r.ev((sc) => { const e = document.querySelector(sc); return e ? e.innerHTML.length : 0; }, scope);
      const step = `${name}: ${lab}`.slice(0, 66);
      const st = await r.step(step, () => r.press(`${scope} [data-jc-b="${j}"]`), { settle: 1100, watch: 900 });
      if (!st) continue;
      const a = await seen(r);
      const changed = ['view', 'panels', 'floating', 'layers', 'menu', 'url', 'hud', 'head', 'cls', 'ls', 'page', 'top'].some((k) => b[k] !== a[k]) || a.toasts.length;
      const inner = await r.ev((sc) => { const e = document.querySelector(sc); return e ? e.innerHTML.length : 0; }, scope);
      if (!changed && inner === inner0) report(step, 'FAIL', 'noop', 'pressing it did nothing visible');
      if (a.page !== b.page) { await r.p.goBack().catch(() => {}); await r.p.waitForTimeout(3000); continue; }
      if (a.top !== b.top || a.floating !== b.floating || a.hud !== b.hud) {
        await r.backStep(`${step} (back)`.slice(0, 70));
        const left = await seen(r);
        if (left.top !== b.top && left.top === a.top) { report(`${step} (back)`.slice(0, 70), 'FAIL', 'back', `Back left ${left.top} open`); await r.ev(() => { try { document.activeElement.blur(); back(); } catch (e) { /* none */ } }); await r.p.waitForTimeout(700); }
      }
    }
    await r.remoteSweep(name);
  }
  async function titleAll(r) {
    for (const [id, type, nm] of [['tt0111161', 'movie', 'film page'], ['tt0903747', 'series', 'series page']]) {
      const open = async () => { await homeTo(r); if (!(await openSeed(r, id, type))) return false; await r.p.waitForTimeout(1000); if (!(await r.press('#jcRow [data-card]'))) return false; await r.p.waitForTimeout(3500); return true; };
      await buttonSweep(r, nm, open, '#detail');
      await r.ev(() => { try { back(); } catch (e) { /* none */ } });
    }
  }
  async function pagesAll(r) {
    const onlyPage = process.env.JC_PAGES ? new RegExp(process.env.JC_PAGES) : null; // JC_PAGES=discover|explore runs only those pages
    for (const v of ['library', 'tv', 'discover', 'explore', 'movie', 'series', 'anime', 'music', 'calendar', 'sports']) {
      if (onlyPage && !onlyPage.test(v)) continue;
      const open = async () => { await homeTo(r); const ok = await r.ev((v) => { try { go(v); return true; } catch (e) { return false; } }, v); await r.p.waitForTimeout(2500); return ok; };
      if (!(await open())) { report(`page ${v}: open`, 'SKIP', '', 'could not open it'); continue; }
      const scope = await r.ev(() => { const e = [document.getElementById(`view-${S.view}`), ...document.querySelectorAll('[id^="view-"]')].find((x) => x && !x.hidden && x.getClientRects().length); return e ? `#${e.id}` : null; });
      if (!scope) { report(`page ${v}: open`, 'SKIP', '', 'no page shown'); continue; }
      await buttonSweep(r, `page ${v}`, open, scope);
    }
  }

  async function features(r) {
    const sweeps = [settingsAll, playerAll, titleAll, pagesAll];
    await commands(r);
    for (const [i, f] of sweeps.entries()) if (!part || i === part[0] % sweeps.length) { await homeTo(r); await f(r); }
  }
  return { commands, settingsall: settingsAll, playerall: playerAll, titleall: titleAll, pagesall: pagesAll, features };
}
