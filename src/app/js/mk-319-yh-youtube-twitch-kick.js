
/* 3.19 YouTube, Twitch and Kick on your Home (the owner 2026-12-05)
   1. One question for new people, once, in the welcome walkthrough: add YouTube, Twitch and Kick to your Home?
      All three start off. The same three switches live in Settings › Home. People who set up MKCinema before this
      release are not asked.
   2. YouTube page (side menu, More on phones): the channels you follow, Keep watching and Newest, and a page for each
      channel. Videos play in YouTube's own player inside MKCinema with its logo and ads untouched, with chapters from the
      video's description, Up next from the same channel, speed, captions and, on phones and computers, a mini-player that
      keeps playing in a corner while you browse.
   3. Skip sponsors (off by default): sponsor, self-promotion and subscribe-reminder parts are skipped using the
      community's SponsorBlock list. Only the first 4 characters of a hash of the video's id are sent, never the id itself.
   4. One Home row per channel (off by default), each movable among the film and series rows with Arrange Home.
   Twitch and Kick (CFG.stTwitch / CFG.stKick) belong to the Streamers patch; this file only draws their switches.
   Rollback: localStorage mkc:yhOff=1. Nothing leaves the device except the YouTube player itself and, when Skip
   sponsors is on, the hash prefix. Where you stopped in each video stays on this device (Store.raw 'ytPos'). */
(() => {
  'use strict';
  try { if (localStorage.getItem('mkc:yhOff') === '1') return; } catch (e) { /* storage blocked */ }
  if (typeof CFG === 'undefined' || typeof SECTIONS === 'undefined' || typeof openTrailer !== 'function') return;
  // Your feeds (3.5.1) is one of the files loaded after Home is on screen (split start), so the parts that read it wait for it
  let Feeds = null, YT = null;
  const ok = (fn, d) => { try { return fn(); } catch (e) { return d; } };
  const arr = (v) => (Array.isArray(v) ? v : []);
  const timed = (url, ms, o) => { const c = new AbortController(), t = setTimeout(() => c.abort(), ms); return fetch(url, { credentials: 'omit', referrerPolicy: 'no-referrer', signal: c.signal, ...(o || {}) }).finally(() => clearTimeout(t)); };
  const YTI = '<svg class="lucide" xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2.5 17a24.12 24.12 0 0 1 0-10 2 2 0 0 1 1.4-1.4 49.56 49.56 0 0 1 16.2 0A2 2 0 0 1 21.5 7a24.12 24.12 0 0 1 0 10 2 2 0 0 1-1.4 1.4 49.55 49.55 0 0 1-16.2 0A2 2 0 0 1 2.5 17"/><path d="m10 15 5-3-5-3z"/></svg>';
  const kids = () => ok(() => typeof Seats !== 'undefined' && Seats.kids(), false);
  const DEFS = { ytHub: false, ytEach: false, ytSkip: false, ytShorts: false, stTwitch: false, stKick: false, ytLists: [] };
  if (typeof CFG_DEFAULTS === 'object') Object.keys(DEFS).forEach((k) => { if (!(k in CFG_DEFAULTS)) CFG_DEFAULTS[k] = DEFS[k]; });
  // people who already follow channels turned YouTube on themselves: keep their row
  if (!('ytHub' in CFG) || CFG.ytHub == null) CFG.ytHub = arr(CFG.ytChans).length > 0;
  Object.keys(DEFS).forEach((k) => { if (!(k in CFG) || CFG[k] == null) CFG[k] = DEFS[k]; });
  const on = () => !!CFG.ytHub && !kids();
  const ago = (t) => {
    if (!t) return ''; const s = Math.max(0, (Date.now() - t) / 1000);
    if (s < 3600) return `${Math.max(1, Math.round(s / 60))} min ago`;
    if (s < 86400) return `${Math.round(s / 3600)} h ago`;
    return new Date(t).toLocaleDateString(typeof appLocale === 'function' ? appLocale() : undefined, s > 300 * 86400 ? { month: 'short', day: 'numeric', year: 'numeric' } : { month: 'short', day: 'numeric' });
  };
  // official logos (inlined by patch.py from logos/inline-*.svg)
  const LOGO = { youtube: "<svg aria-hidden=\"true\" focusable=\"false\" viewBox=\"409.289 277.787 512 114.301\" width=\"512\" height=\"114.301\" xmlns=\"http://www.w3.org/2000/svg\"><g transform=\"matrix(5.715038, 0, 0, 5.715038, 409.288757, 277.787231)\"><g><path d=\"M27.9727 3.12324C27.6435 1.89323 26.6768 0.926623 25.4468 0.597366C23.2197 2.24288e-07 14.285 0 14.285 0C14.285 0 5.35042 2.24288e-07 3.12323 0.597366C1.89323 0.926623 0.926623 1.89323 0.597366 3.12324C2.24288e-07 5.35042 0 10 0 10C0 10 2.24288e-07 14.6496 0.597366 16.8768C0.926623 18.1068 1.89323 19.0734 3.12323 19.4026C5.35042 20 14.285 20 14.285 20C14.285 20 23.2197 20 25.4468 19.4026C26.6768 19.0734 27.6435 18.1068 27.9727 16.8768C28.5701 14.6496 28.5701 10 28.5701 10C28.5701 10 28.5677 5.35042 27.9727 3.12324Z\" fill=\"#FF0000\"/><path d=\"M11.4253 14.2854L18.8477 10.0004L11.4253 5.71533V14.2854Z\" fill=\"white\"/></g><g><g id=\"youtube-paths\" fill=\"#FFFFFF\"><path fill=\"#FFFFFF\" d=\"M34.6024 13.0036L31.3945 1.41846H34.1932L35.3174 6.6701C35.6043 7.96361 35.8136 9.06662 35.95 9.97913H36.0323C36.1264 9.32532 36.3381 8.22937 36.665 6.68892L37.8291 1.41846H40.6278L37.3799 13.0036V18.561H34.6001V13.0036H34.6024Z\"/><path fill=\"#FFFFFF\" d=\"M41.4697 18.1937C40.9053 17.8127 40.5031 17.22 40.2632 16.4157C40.0257 15.6114 39.9058 14.5437 39.9058 13.2078V11.3898C39.9058 10.0422 40.0422 8.95805 40.315 8.14196C40.5878 7.32588 41.0135 6.72851 41.592 6.35457C42.1706 5.98063 42.9302 5.79248 43.871 5.79248C44.7976 5.79248 45.5384 5.98298 46.0981 6.36398C46.6555 6.74497 47.0647 7.34234 47.3234 8.15137C47.5821 8.96275 47.7115 10.0422 47.7115 11.3898V13.2078C47.7115 14.5437 47.5845 15.6161 47.3329 16.4251C47.0812 17.2365 46.672 17.8292 46.1075 18.2031C45.5431 18.5771 44.7764 18.7652 43.8098 18.7652C42.8126 18.7675 42.0342 18.5747 41.4697 18.1937ZM44.6353 16.2323C44.7905 15.8231 44.8705 15.1575 44.8705 14.2309V10.3292C44.8705 9.43077 44.7929 8.77225 44.6353 8.35833C44.4777 7.94206 44.2026 7.7351 43.8074 7.7351C43.4265 7.7351 43.156 7.94206 43.0008 8.35833C42.8432 8.77461 42.7656 9.43077 42.7656 10.3292V14.2309C42.7656 15.1575 42.8408 15.8254 42.9914 16.2323C43.1419 16.6415 43.4123 16.8461 43.8074 16.8461C44.2026 16.8461 44.4777 16.6415 44.6353 16.2323Z\"/><path fill=\"#FFFFFF\" d=\"M56.8154 18.5634H54.6094L54.3648 17.03H54.3037C53.7039 18.1871 52.8055 18.7656 51.6061 18.7656C50.7759 18.7656 50.1621 18.4928 49.767 17.9496C49.3719 17.4039 49.1743 16.5526 49.1743 15.3955V6.03751H51.9942V15.2308C51.9942 15.7906 52.0553 16.188 52.1776 16.4256C52.2999 16.6631 52.5045 16.783 52.7914 16.783C53.036 16.783 53.2712 16.7078 53.497 16.5573C53.7228 16.4067 53.8874 16.2162 53.9979 15.9858V6.03516H56.8154V18.5634Z\"/><path fill=\"#FFFFFF\" d=\"M64.4755 3.68758H61.6768V18.5629H58.9181V3.68758H56.1194V1.42041H64.4755V3.68758Z\"/><path fill=\"#FFFFFF\" d=\"M71.2768 18.5634H69.0708L68.8262 17.03H68.7651C68.1654 18.1871 67.267 18.7656 66.0675 18.7656C65.2373 18.7656 64.6235 18.4928 64.2284 17.9496C63.8333 17.4039 63.6357 16.5526 63.6357 15.3955V6.03751H66.4556V15.2308C66.4556 15.7906 66.5167 16.188 66.639 16.4256C66.7613 16.6631 66.9659 16.783 67.2529 16.783C67.4974 16.783 67.7326 16.7078 67.9584 16.5573C68.1842 16.4067 68.3488 16.2162 68.4593 15.9858V6.03516H71.2768V18.5634Z\"/><path fill=\"#FFFFFF\" d=\"M80.609 8.0387C80.4373 7.24849 80.1621 6.67699 79.7812 6.32186C79.4002 5.96674 78.8757 5.79035 78.2078 5.79035C77.6904 5.79035 77.2059 5.93616 76.7567 6.23014C76.3075 6.52412 75.9594 6.90747 75.7148 7.38489H75.6937V0.785645H72.9773V18.5608H75.3056L75.5925 17.3755H75.6537C75.8724 17.7988 76.1993 18.1304 76.6344 18.3774C77.0695 18.622 77.554 18.7443 78.0855 18.7443C79.038 18.7443 79.7412 18.3045 80.1904 17.4272C80.6396 16.5476 80.8653 15.1765 80.8653 13.3092V11.3266C80.8653 9.92722 80.7783 8.82892 80.609 8.0387ZM78.0243 13.1492C78.0243 14.0617 77.9867 14.7767 77.9114 15.2941C77.8362 15.8115 77.7115 16.1808 77.5328 16.3971C77.3564 16.6158 77.1165 16.724 76.8178 16.724C76.585 16.724 76.371 16.6699 76.1734 16.5594C75.9759 16.4512 75.816 16.2866 75.6937 16.0702V8.96062C75.7877 8.6196 75.9524 8.34209 76.1852 8.12337C76.4157 7.90465 76.6697 7.79646 76.9401 7.79646C77.2271 7.79646 77.4481 7.90935 77.6034 8.13278C77.7609 8.35855 77.8691 8.73485 77.9303 9.26636C77.9914 9.79787 78.022 10.5528 78.022 11.5335V13.1492H78.0243Z\"/><path fill=\"#FFFFFF\" d=\"M84.8657 13.8712C84.8657 14.6755 84.8892 15.2776 84.9363 15.6798C84.9833 16.0819 85.0821 16.3736 85.2326 16.5594C85.3831 16.7428 85.6136 16.8345 85.9264 16.8345C86.3474 16.8345 86.639 16.6699 86.7942 16.343C86.9518 16.0161 87.0365 15.4705 87.0506 14.7085L89.4824 14.8519C89.4965 14.9601 89.5035 15.1106 89.5035 15.3011C89.5035 16.4582 89.186 17.3237 88.5534 17.8952C87.9208 18.4667 87.0247 18.7536 85.8676 18.7536C84.4777 18.7536 83.504 18.3185 82.9466 17.446C82.3869 16.5735 82.1094 15.2259 82.1094 13.4008V11.2136C82.1094 9.33452 82.3987 7.96105 82.9772 7.09558C83.5558 6.2301 84.5459 5.79736 85.9499 5.79736C86.9165 5.79736 87.6597 5.97375 88.1771 6.32888C88.6945 6.684 89.059 7.23433 89.2707 7.98457C89.4824 8.7348 89.5882 9.76961 89.5882 11.0913V13.2362H84.8657V13.8712ZM85.2232 7.96811C85.0797 8.14449 84.9857 8.43377 84.9363 8.83593C84.8892 9.2381 84.8657 9.84722 84.8657 10.6657V11.5641H86.9283V10.6657C86.9283 9.86133 86.9001 9.25221 86.846 8.83593C86.7919 8.41966 86.6931 8.12803 86.5496 7.95635C86.4062 7.78702 86.1851 7.7 85.8864 7.7C85.5854 7.70235 85.3643 7.79172 85.2232 7.96811Z\"/></g></g></g></svg>", twitch: "<svg aria-hidden=\"true\" focusable=\"false\" xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 1140 380\"><g id=\"Layer_2\" data-name=\"Layer 2\"><g id=\"Layer_1-2\" data-name=\"Layer 1\"><polygon fill=\"#fff\" points=\"170 170.01 100 170.01 100 190 170 190 170 270.01 60 270.01 20 230.01 20 20 100 20 100 90 170 90 170 170.01\"/><polygon fill=\"#fff\" points=\"470 270.01 230 270.01 190 230.01 190 90 270 90 270 190 290 190 290 90 370 90 370 190 390 190 390 90 470 90 470 270.01\"/><rect fill=\"#fff\" x=\"490\" y=\"90\" width=\"80\" height=\"180\"/><rect fill=\"#fff\" x=\"490\" y=\"20\" width=\"80\" height=\"50\"/><polygon fill=\"#fff\" points=\"740 170.01 670 170.01 670 190 740 190 740 270.01 630 270.01 590 230.01 590 20 670 20 670 90 740 90 740 170.01\"/><polygon fill=\"#fff\" points=\"920 170.01 840 170.01 840 190 920 190 920 270.01 800 270.01 760 230.01 760 130.01 800 90 920 90 920 170.01\"/><polygon fill=\"#fff\" points=\"1120 270.01 1040 270.01 1040 170.01 1020 170.01 1020 270.01 940 270.01 940 20 1020 20 1020 90 1080 90 1120 130.01 1120 270.01\"/><path fill=\"#9146ff\" d=\"M1090,70h-50V0H930.21L879.72,70H790l-30,30V70H690V0H470V70H160.5L110,0H0V240L140,380H280V340l40,40H590V340l40,40H760V340l40,40h250l90-90V120ZM170,170H100v20h70v80H60L20,230V20h80V90h70ZM470,270H230l-40-40V90h80V190h20V90h80V190h20V90h80Zm100,0H490V90h80Zm0-200H490V20h80ZM740,170H670v20h70v80H630l-40-40V20h80V90h70Zm180,0H840v20h80v80H800l-40-40V130l40-40H920Zm200,100h-80V170h-20V270H940V20h80V90h60l40,40Z\"/></g></g></svg>", kick: "<svg aria-hidden=\"true\" focusable=\"false\" width=\"933\" height=\"300\" viewBox=\"0 0 933 300\" fill=\"none\" xmlns=\"http://www.w3.org/2000/svg\"><g clip-path=\"url(#clip0_9790_492437)\"><g clip-path=\"url(#clip1_9790_492437)\"><path fill-rule=\"evenodd\" clip-rule=\"evenodd\" d=\"M0 0H100V66.6667H133.333V33.3333H166.667V0H266.667V100H233.333V133.333H200V166.667H233.333V200H266.667V300H166.667V266.667H133.333V233.333H100V300H0V0ZM666.667 0H766.667V66.6667H800V33.3333H833.333V0H933.333V100H900V133.333H866.667V166.667H900V200H933.333V300H833.333V266.667H800V233.333H766.667V300H666.667V0ZM300 0H400V300H300V0ZM533.333 0H466.667V33.3333H433.333V266.667H466.667V300H533.333H633.333V200H533.333V100H633.333V0H533.333Z\" fill=\"#53FC18\"/></g></g><defs><clipPath id=\"clip0_9790_492437\"><rect width=\"933\" height=\"300\" fill=\"white\"/></clipPath><clipPath id=\"clip1_9790_492437\"><rect width=\"933.333\" height=\"300\" fill=\"white\"/></clipPath></defs></svg>" };
  window.MkLogos = Object.assign(window.MkLogos || {}, LOGO);

  /* ================= 1. The one question for new people ================= */
  const Ask = {
    KEY: 'crAsked',
    ITEMS: [
      ['ytHub', 'youtube', 'YouTube', 'New videos from the channels you follow, played in YouTube’s own player.'],
      ['stTwitch', 'twitch', 'Twitch', 'The people you follow on Twitch, as soon as they go live.'],
      ['stKick', 'kick', 'Kick', 'The people you follow on Kick, as soon as they go live.'],
    ],
    KEYS: ['ytHub', 'stTwitch', 'stKick'],
    tiles() {
      return this.ITEMS.map(([k, logo, name, d]) => `<button type="button" class="yh-tile" role="switch" data-nav data-yhk="${k}" aria-checked="${!!CFG[k]}" aria-label="${esc(name)}">
        <span class="yh-logo yh-logo-${logo}" translate="no">${LOGO[logo]}</span><small>${d}</small><span class="switch${CFG[k] ? ' on' : ''}" aria-hidden="true"></span></button>`).join('');
    },
    html() {
      return `<div class="tw-sec yh-ask"><span class="tw-kicker">Your Home</span><h2 class="tw-h">Add creators to your Home?</h2>
        <div class="yh-tiles">${this.tiles()}</div><p class="pc-foot">All three stay off unless you turn them on. Change it any time in Settings › Home.</p></div>`;
    },
    set(k, v) { setCfg(k, !!v); ok(() => Account.schedule()); },
    bind(root) {
      Store.set(this.KEY, true);
      $$('[data-yhk]', root).forEach((b) => { b.onclick = () => { const v = b.getAttribute('aria-checked') !== 'true'; b.setAttribute('aria-checked', String(v)); const s = $('.switch', b); if (s) s.classList.toggle('on', v); this.set(b.dataset.yhk, v); }; });
      if (IS_TV) setTimeout(() => { const f = $('[data-yhk]', root); if (f && f.isConnected && !$('#tour').hidden && typeof Nav !== 'undefined') Nav.focus(f, true); }, 80);
    },
    init() {
      // set up before this release: never asked (the switches are in Settings › Home)
      if (Store.get('toured', false) && !Store.get(this.KEY, false)) { /*mk-321-fb*/ if (window.MkToured0 === false && window.MkLz && !MkLz.off) this.later(1200); else Store.set(this.KEY, true); }
      if (typeof TOUR === 'undefined' || TOUR.some((s) => s.id === 'creators')) return;
      const at = TOUR.findIndex((s) => s.id === 'ready');
      TOUR.splice(at < 0 ? TOUR.length : at, 0, { id: 'creators', html: () => this.html(), after: () => this.bind($('#tourBody .yh-ask')) });
      // people who skip the walkthrough before this step get the one question on its own, once
      const go0 = window.tourGo, end0 = window.endTour, render0 = window.renderTour;
      window.tourGo = (d) => (this.solo ? endTour() : go0(d));
      window.endTour = () => { const was = this.solo; this.solo = false; if (was) { closeLayer('tour'); if (S.view === 'home') ok(() => renderHome()); } else end0(); if (!Store.get(this.KEY, false)) this.later(1200); };
      window.renderTour = () => {
        render0();
        if (!this.solo) return;
        $('#tourDots').style.visibility = 'hidden'; $('#tourBack').style.visibility = 'hidden';
        const c = $('#tour .tour-count, #tour [class*="count"]'); if (c) c.style.visibility = 'hidden';
        $('#tourNext').hidden = false; $('#tourNext').innerHTML = '<i data-lucide="check"></i>Done'; icons();
      };
      $('#tourSkip').onclick = () => endTour();
    },
    solo: false,
    later(ms) {
      let n = 0;
      const wait = () => setTimeout(() => {
        if (Store.get(this.KEY, false) || kids()) return;
        const free = !(window.MKCalm ? ok(() => MKCalm.busy(), false) : false) && [...MENU_LAYERS, 'player', 'tour'].every((x) => !$(`#${x}`) || $(`#${x}`).hidden) && !$('.sup-ask');
        if (free) { const i = TOUR.findIndex((s) => s.id === 'creators'); if (i >= 0) { this.solo = true; openTour(i); } } else if (n++ < 180) wait();
      }, n ? 1000 : ms);
      wait();
    },
  };
  window.MkCreatorsAsk = Ask;

  /* ================= 1b. Easy to find (3.19.2, the owner 12-05: "too hard to find how to add Twitch, YouTube etc")
     Everything stays off by default. While none of them is on, three ways in lead to the same switches:
     a Home row with the logos (movable and hideable like any row; "Not now" hides it on this device),
     an "Add YouTube, Twitch and more" item in the side menu / phone Menu, and search words (youtube, twitch, kick, telegram).
     The sheet holds the switches and, for each one that is on, the button that goes there.
     Telegram (3.20-telegram) joins on its own when that block is in the build. */
  const Find = {
    tg: () => !!(window.MkTelegram && window.MkLogos && MkLogos.telegram),
    items() {
      const l = Ask.ITEMS.slice();
      if (this.tg()) l.push(['tgOn', 'telegram', 'Telegram', 'Videos from the Telegram chats you choose, in MKCinema’s player.']);
      return l;
    },
    logo(logo) {
      const L = window.MkLogos || LOGO;
      if (logo === 'telegram') return `<span class="yh-logo yh-logo-telegram"><span class="tg-mark" translate="no">${L.telegram}<b>Telegram</b></span></span>`;
      return `<span class="yh-logo yh-logo-${logo}" translate="no">${L[logo] || ''}</span>`;
    },
    any() { return this.items().some(([k]) => !!CFG[k]); },
    hidden: () => kids() || ok(() => Store.get('crRowOff', false), false),
    goTo(k) {
      ok(() => X8.close('yhCreators'));
      if (k === 'ytHub') { ok(() => go('yth')); return; }
      if (k === 'tgOn') { ok(() => go('tgv')); return; }
      // Twitch / Kick: Live TV, then its "Live streams" switch ([data-sttab], 3.19-streamers); a cold Live TV can take ~2.5 s
      ok(() => go('tv'));
      let n = 0; const t = setInterval(() => { n++; const b = $('#lhHub [data-sttab]') || $$('#lhHub .lh-sw button').find((x) => /live streams/i.test(x.textContent)); if (b) { clearInterval(t); b.click(); if (IS_TV && typeof Nav !== 'undefined') Nav.focus(b, true); } else if (n > 40) clearInterval(t); }, 150);
    },
    tiles() {
      return this.items().map(([k, logo, name, d]) => `<button type="button" class="yh-tile" role="switch" data-nav data-yhk="${k}" aria-checked="${!!CFG[k]}" aria-label="${esc(name)}">${this.logo(logo)}<small>${d}</small><span class="switch${CFG[k] ? ' on' : ''}" aria-hidden="true"></span></button>`).join('');
    },
    paint(body) {
      const on = this.items().filter(([k]) => CFG[k]);
      body.innerHTML = `<div class="yh-find"><h3 class="x8-h">Add YouTube, Twitch and more</h3><p class="sub">Whatever you turn on appears next to your films and series. Turn it off again here or in Settings › Home.</p>
        <div class="yh-tiles">${this.tiles()}</div>
        ${on.length ? `<div class="yh-fgo">${on.map(([k, , name]) => `<button type="button" class="btn btn-ghost btn-sm" data-nav data-yhgoto="${k}"><i data-lucide="arrow-right"></i><span>Open ${name}</span></button>`).join('')}</div>` : ''}</div>`;
      $$('[data-yhk]', body).forEach((b) => { b.onclick = () => { const k = b.dataset.yhk, v = b.getAttribute('aria-checked') !== 'true'; Ask.set(k, v); ok(() => Usage.add('yh', `find:${k}:${v ? 'on' : 'off'}`)); this.paint(body); const f = $(`[data-yhk="${k}"]`, body); if (f && IS_TV && typeof Nav !== 'undefined') Nav.focus(f, true); }; });
      $$('[data-yhgoto]', body).forEach((b) => { b.onclick = () => this.goTo(b.dataset.yhgoto); });
      icons();
    },
    open(from) {
      if (kids()) return;
      X8.layer('yhCreators', { label: 'Add YouTube, Twitch and more', icon: 'plus', eyebrow: 'Your Home' });
      this.paint(X8.body('yhCreators')); X8.open('yhCreators');
      ok(() => Usage.add('yh', `find:open:${from || 'other'}`));
      if (IS_TV) setTimeout(() => { const f = $('#yhCreators [data-yhk]'); if (f && typeof Nav !== 'undefined') Nav.focus(f, true); }, 80);
    },
    // the Home row: one logo card each, shown while none is on
    rowHtml() {
      return `<section class="row yh-addrow" data-rk="creators-add" aria-label="Add YouTube, Twitch and more"><div class="row-head"><h2 class="row-title">Add YouTube, Twitch and more</h2><button class="btn btn-ghost btn-sm yh-rowoff" type="button" data-nav data-yhrowoff>Not now</button></div>
        <div class="yh-addg">${this.items().map(([k, logo, name, d]) => `<button type="button" class="yh-addc" data-nav data-yhadd="${k}" aria-label="${esc(name)}">${this.logo(logo)}<small>${d}</small><span class="yh-addb"><i data-lucide="plus"></i>Add to Home</span></button>`).join('')}</div></section>`;
    },
    // near the top: under the streaming apps row (which keeps itself under Top 10), else under the first row;
    // once the person moves it with Arrange Home, their place wins
    anchor: (rows) => rows.querySelector(':scope > #netRow') || rows.querySelector(':scope > section.row:not(.yh-addrow)'),
    place(el, rows) {
      if (ok(() => Arrange.get().order.includes('creators-add'), false)) return;
      const a = this.anchor(rows); if (a && a !== el && a.nextElementSibling !== el) a.after(el);
    },
    row() {
      const rows = $('#homeRows'); if (!rows) return;
      const el = $('section.yh-addrow', rows);
      if (this.any() || this.hidden()) { if (el) el.remove(); return; }
      if (el) { if ($$('[data-yhadd]', el).length === this.items().length) { this.place(el, rows); return; } el.remove(); }
      const first = this.anchor(rows); if (!first) return;
      first.insertAdjacentHTML('afterend', this.rowHtml()); const sec = $('section.yh-addrow', rows);
      $$('[data-yhadd]', sec).forEach((b) => { b.onclick = () => {
        const k = b.dataset.yhadd; Ask.set(k, true); ok(() => Usage.add('yh', `find:${k}:on`));
        toast(k === 'ytHub' ? 'YouTube is on. Follow your first channel here.' : k === 'tgOn' ? 'Telegram is on. Connect your account here.' : `${k === 'stTwitch' ? 'Twitch' : 'Kick'} is on. Follow people in Live TV › Live streams.`, 'ok', 4000);
        this.goTo(k);
      }; });
      const off = $('[data-yhrowoff]', sec);
      if (off) off.onclick = () => { Store.set('crRowOff', true); ok(() => Usage.add('yh', 'find:rowoff')); const n = sec.nextElementSibling && sec.nextElementSibling.querySelector('[data-nav]'); sec.remove(); if (n && IS_TV && typeof Nav !== 'undefined') Nav.focus(n, true); toast('Hidden. You can still add them from the menu or Settings › Home.', 'info', 4000); };
      icons();
    },
    // the menu item while none is on (side menu on TVs and computers, Menu on phones)
    tab() {
      let t = $('#tabs .tab[data-view="crAdd"]');
      if (!t) {
        const tabs = $('#tabs'); if (!tabs) return;
        tabs.insertAdjacentHTML('beforeend', '<button class="tab yh-crtab" data-view="crAdd" data-nav type="button" title="YouTube, Twitch, Kick" aria-label="Add YouTube, Twitch and more"><i data-lucide="plus"></i><span class="lbl" translate="no">YouTube, Twitch, Kick</span></button>');
        t = $('#tabs .tab[data-view="crAdd"]'); t._was = null;
        t.addEventListener('click', (e) => { e.preventDefault(); e.stopImmediatePropagation(); this.open('menu'); }, true); icons();
      }
      const h = this.any() || kids(); if (t.hidden !== h) t.hidden = h; /* h321:findHidden */
      if (t._was !== h) { t._was = h; ok(() => window.MKRail && MKRail.build(true)); }
    },
    init() {
      const cmd = (n) => { if (typeof COMMANDS !== 'undefined' && !COMMANDS.some((c) => c.label === `Add ${n} to your Home`)) COMMANDS.push({ label: `Add ${n} to your Home`, icon: 'plus', run: () => this.open('search') }); };
      ['YouTube', 'Twitch', 'Kick'].forEach(cmd);
      const tgc = () => ok(() => { if (this.tg()) cmd('Telegram'); });
      setTimeout(tgc, 0); window.addEventListener('load', tgc, { once: true });
      ok(() => { if (typeof Miko !== 'undefined' && Array.isArray(Miko.VIEWS)) Miko.VIEWS.splice(1, 0, [/^(twitch|kick|creators|add youtube|add twitch|add kick|add telegram)$/, 'crAdd', 'Add YouTube, Twitch and more']); });
      const g0 = go; go = function (view) { if (view === 'crAdd') { Find.open('go'); return; } return g0.apply(this, arguments); };
      if (typeof renderHome === 'function') { const rh = renderHome; renderHome = function () { const p = rh.apply(this, arguments); Promise.resolve(p).then(() => ok(() => Find.row())); return p; }; }
      if (typeof CFG_HOOKS !== 'undefined') CFG_HOOKS.push((key) => { if (/^(ytHub|stTwitch|stKick|tgOn)$/.test(key)) { this.tab(); ok(() => this.row()); } });
      this.tab(); setTimeout(() => ok(() => this.row()), 0);
      const R = window.MKRail;
      if (R && !R._crAdd) { R._crAdd = true; const t0 = R.tabs.bind(R); R.tabs = function () { const l = t0(); const c = $('#tabs .tab[data-view="crAdd"]'); if (c && !c.hidden && !l.includes(c)) l.push(c); return l; }; ok(() => R.build(true)); }
    },
  };
  window.MkCreatorsFind = Find;
  /* ================= 2. Videos: where you stopped, Shorts, chapters ================= */
  const Pos = {
    all() { return ok(() => Store.raw.get('ytPos', {}), {}) || {}; },
    get(id) { return this.all()[id] || null; },
    save(i, t, d) {
      if (!i || !i.yt || !(d > 0)) return; const a = this.all();
      if (t > d - 25 || t < 20) delete a[i.yt]; else a[i.yt] = { t: Math.round(t), d: Math.round(d), at: Date.now(), title: i.t, ch: i.src, link: i.link || '' };
      const keep = Object.entries(a).sort((x, y) => y[1].at - x[1].at).slice(0, 40); ok(() => Store.raw.set('ytPos', Object.fromEntries(keep)));
    },
    list() { return Object.entries(this.all()).sort((x, y) => y[1].at - x[1].at).map(([yt, p]) => ({ yt, t: p.title, src: p.ch, link: p.link, at: 0, pos: p })); },
  };
  const isShort = (i) => /\/shorts\//.test(String(i && i.link || ''));
  const chapters = (desc) => {
    const out = []; String(desc || '').replace(/(?:^|\s)((?:\d{1,2}:)?\d{1,2}:\d{2})\s+[-–—:]?\s*([^\n]{2,80}?)(?=\s+(?:\d{1,2}:)?\d{1,2}:\d{2}\s|$)/g, (m, ts, name) => {
      const s = ts.split(':').map(Number).reduce((a, b) => a * 60 + b, 0); out.push({ s, name: name.trim() }); return m;
    });
    return out.length >= 3 && out[0].s === 0 && out.every((c, k) => !k || c.s > out[k - 1].s) ? out : [];
  };
  const Vids = {
    async chan(id) { const c = YT.list().find((x) => x.id === id); if (!c) return []; return Feeds.get(YT.feed(id), c.n).then((v) => v.items.filter((i) => i.yt)).catch(() => []); },
    async all() { const got = await Promise.all(YT.list().map((c) => this.chan(c.id))); return got.flat().sort((a, b) => b.at - a.at); },
    shown(list) { return CFG.ytShorts ? list : list.filter((i) => !isShort(i)); },
  };

  /* ================= 2b. Comments and full playlists (3.19.1) =================
     The yt-data function reads public YouTube data with the owner's own YouTube key, which stays on the server. When the key
     is not set up yet the function says so and Comments stays hidden; playlists then fall back to the public feed (newest 15). */
  const YD = {
    state: null, at: 0,
    url(q) { const { url: b, key } = Feeds.relay(); return b ? { u: `${b}/functions/v1/yt-data?${q}`, key } : null; },
    async ok() {
      if (this.state !== null && Date.now() - this.at < 10 * 60e3) return this.state;
      const x = this.url('ping=1'); if (!x) return false;
      try { const r = await timed(x.u, 6000); const j = await r.json(); this.state = !!(r.ok && j.key); } catch (e) { this.state = false; }
      this.at = Date.now(); return this.state;
    },
    async get(q) {
      const x = this.url(q); if (!x) throw new Error('offline');
      const r = await timed(x.u, 12000, { headers: { apikey: x.key } }); const j = await r.json().catch(() => ({}));
      if (r.status === 503 && j.setup) { this.state = false; this.at = Date.now(); }
      if (!r.ok) throw new Error(j.error || `answered ${r.status}`); return j;
    },
  };
  // playlists you follow: CFG.ytLists [{ id, n }]; added with the same box as channels (a playlist link works there too)
  const Lists = {
    MAX: 30, mem: new Map(),
    list() { return arr(CFG.ytLists).filter((l) => l && /^[\w-]{10,64}$/.test(l.id)).slice(0, this.MAX); },
    feed: (id) => `https://www.youtube.com/feeds/videos.xml?playlist_id=${id}`,
    idOf(q) { q = String(q || '').trim(); const m = /[?&]list=([\w-]{10,64})/.exec(q) || /^((?:PL|OL|UU|FL)[\w-]{10,62})$/.exec(q); return m ? m[1] : ''; },
    async add(q) {
      const id = this.idOf(q); if (!id) return null;
      if (/^(LL|WL|RD|LM)/.test(id)) throw new Error('That list belongs to your YouTube account. Use the link of a public playlist.');
      if (this.list().some((l) => l.id === id)) throw new Error('That playlist is already in your list');
      if (this.list().length >= this.MAX) throw new Error(`You can add up to ${this.MAX} playlists`);
      const v = await Feeds.get(this.feed(id), '').catch(() => null);
      if (!v || !v.items.length) throw new Error('No public playlist found at that link');
      const n = String(v.title || 'YouTube playlist').slice(0, 60);
      setCfg('ytLists', [...this.list(), { id, n }]); ok(() => Usage.add('yh', 'list_add'));
      return { id, name: n, list: true };
    },
    remove(id) { setCfg('ytLists', this.list().filter((l) => l.id !== id)); this.mem.delete(id); Feeds.mem.delete(this.feed(id)); },
    // the whole playlist in order (up to 150) with the key, else the public feed
    async items(l) {
      if (this.mem.has(l.id) && Date.now() - this.mem.get(l.id).at < 15 * 60e3) return this.mem.get(l.id).items;
      let items = [];
      if (await YD.ok()) {
        try { let p = ''; for (let n = 0; n < 3; n++) { const j = await YD.get(`a=playlist&l=${encodeURIComponent(l.id)}${p ? `&p=${encodeURIComponent(p)}` : ''}`); items.push(...arr(j.items)); p = j.next; if (!p) break; } } catch (e) { items = []; }
        items = items.map((x) => ({ pl: l.id, yt: x.yt, t: x.t, src: l.n, by: x.src, at: 0, desc: x.desc || '', link: `https://www.youtube.com/watch?v=${x.yt}&list=${l.id}` }));
      }
      if (!items.length) items = await Feeds.get(this.feed(l.id), l.n).then((v) => v.items.filter((i) => i.yt).map((i) => ({ ...i, pl: l.id, at: 0 }))).catch(() => []);
      this.mem.set(l.id, { at: Date.now(), items }); return items;
    },
  };
  // top comments of a video, 20 at a time
  const Comments = {
    async page(id, next) { return YD.get(`a=comments&v=${encodeURIComponent(id)}${next ? `&p=${encodeURIComponent(next)}` : ''}`); },
    row: (c) => `<div class="yh-cm" tabindex="0" data-nav><img class="yh-cav" src="${esc(/^https:\/\//.test(c.img) ? c.img : '')}" alt="" loading="lazy" referrerpolicy="no-referrer"><div><div class="yh-cwho"><b translate="no">${esc(c.a)}</b>${c.at ? `<span>${esc(ago(c.at))}</span>` : ''}</div><p class="yh-ct" translate="no">${esc(c.t)}</p>${c.likes ? `<small class="yh-cl"><i data-lucide="thumbs-up"></i><span class="tnum">${esc(Number(c.likes).toLocaleString(typeof appLocale === 'function' ? appLocale() : undefined))}</span></small>` : ''}</div></div>`,
  };

  /* ================= 3. Skip sponsors ================= */
  const Sponsor = {
    mem: new Map(),
    async segs(id) {
      if (!CFG.ytSkip) return [];
      if (this.mem.has(id)) return this.mem.get(id);
      const p = (async () => {
        const h = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(id)))).map((b) => b.toString(16).padStart(2, '0')).join('');
        const r = await timed(`https://sponsor.ajay.app/api/skipSegments/${h.slice(0, 4)}?categories=${encodeURIComponent('["sponsor","selfpromo","interaction"]')}`, 6000);
        if (!r.ok) return [];
        const j = await r.json(); const v = arr(j).find((x) => x && x.videoID === id);
        return v ? arr(v.segments).map((s) => ({ a: Number(s.segment[0]), b: Number(s.segment[1]) })).filter((s) => s.b - s.a >= 1) : [];
      })().catch(() => []);
      this.mem.set(id, p); return p;
    },
  };

  /* ================= 4. Watching: YouTube's own player in the trailer layer, with more around it ================= */
  const W = {
    i: null, list: [], segs: [], chaps: [], undoTo: -1, tick: 0, cc: false, mini: false, speed: 1,
    box: () => $('#trailer .tr-box'),
    open(i, list) {
      if (!i || !i.yt) return;
      if (CFG.trailerMode === 'link') { openTrailer(i.yt); return; }
      this.close(true);
      this.i = i; this.cmNext = ''; { const L = arr(list), at = L.findIndex((x) => x.yt === i.yt); this.full = L; this.list = (i.pl && at >= 0 ? [...L.slice(at + 1), ...L.slice(0, at)] : L).filter((x) => x.yt && x.yt !== i.yt).slice(0, 12); } this.chaps = chapters(i.desc); this.segs = []; this.undoTo = -1; this.cc = false; this.speed = 1; this.seeked = false;
      YD.ok().then(() => { if (this.i === i) this.dress(); }); openTrailer(i.yt).then(() => this.dress());
      Sponsor.segs(i.yt).then((s) => { if (this.i === i) { this.segs = s; this.marks(); } });
      clearInterval(this.tick); this.tick = setInterval(() => this.step(), 500);
      ok(() => Usage.add('yh', 'play'));
    },
    yt: () => (typeof TR !== 'undefined' ? TR.yt : null),
    dress() {
      const b = this.box(); if (!b || !this.i) return;
      b.classList.add('yh-on'); b.setAttribute('aria-label', this.i.t);
      let side = $('.yh-side', b); if (!side) { side = document.createElement('aside'); side.className = 'yh-side'; b.appendChild(side); }
      const tabs = [this.chaps.length ? ['ch', 'Chapters'] : null, this.list.length ? ['up', 'Up next'] : null, YD.state ? ['cm', 'Comments'] : null].filter(Boolean);
      side.innerHTML = `<h2 class="yh-st">${esc(this.i.t)}</h2><div class="yh-who"><b translate="no">${esc(this.i.by || this.i.src || '')}</b>${this.i.at ? `<span>${esc(ago(this.i.at))}</span>` : ''}</div>
        <button type="button" class="yh-sk${CFG.ytSkip ? ' on' : ''}" data-nav data-yhsk role="switch" aria-checked="${!!CFG.ytSkip}"><span>Skip sponsors</span><span class="switch${CFG.ytSkip ? ' on' : ''}" aria-hidden="true"></span></button>
        ${tabs.length > 1 ? `<div class="segc yh-seg" role="tablist">${tabs.map(([k, t], n) => `<button type="button" data-nav data-yhs="${k}" class="${n ? '' : 'on'}" aria-selected="${!n}">${t}</button>`).join('')}</div>` : tabs.length ? `<div class="yh-sub">${tabs[0][1]}</div>` : ''}
        <div class="yh-list" data-yhl="ch"${tabs[0] && tabs[0][0] === 'ch' ? '' : ' hidden'}>${this.chaps.map((c, n) => `<button type="button" class="yh-chap" data-nav data-yhc="${n}"><em class="tnum">${fmtTime(c.s)}</em><span>${esc(c.name)}</span></button>`).join('')}</div>
        <div class="yh-list" data-yhl="up"${tabs[0] && tabs[0][0] === 'up' ? '' : ' hidden'}>${this.list.map((v, n) => `<button type="button" class="yh-up" data-nav data-yhu="${n}"><span class="yh-uth"><img src="https://i.ytimg.com/vi/${esc(v.yt)}/mqdefault.jpg" alt="" loading="lazy" referrerpolicy="no-referrer"></span><span><b>${esc(v.t)}</b><small translate="no">${esc(v.by || v.src || '')}</small></span></button>`).join('')}</div>
        <div class="yh-list yh-cms" data-yhl="cm"${tabs[0] && tabs[0][0] === 'cm' ? '' : ' hidden'}></div>`;
      $$('[data-yhs]', side).forEach((t) => { t.onclick = () => { $$('[data-yhs]', side).forEach((x) => { x.classList.toggle('on', x === t); x.setAttribute('aria-selected', String(x === t)); }); $$('[data-yhl]', side).forEach((l) => { l.hidden = l.dataset.yhl !== t.dataset.yhs; }); if (t.dataset.yhs === 'cm') this.comments(); }; });
      if (tabs[0] && tabs[0][0] === 'cm') this.comments();
      const sk = $('[data-yhsk]', side); if (sk) sk.onclick = () => {
        const v = !CFG.ytSkip; setCfg('ytSkip', v); ok(() => Account.schedule()); sk.classList.toggle('on', v); sk.setAttribute('aria-checked', String(v)); const sw = $('.switch', sk); if (sw) sw.classList.toggle('on', v);
        const i = this.i; this.segs = []; this.marks(); if (v && i) Sponsor.segs(i.yt).then((g) => { if (this.i === i) { this.segs = g; this.marks(); } });
      };
      $$('[data-yhc]', side).forEach((c) => { c.onclick = () => { const y = this.yt(); const ch = this.chaps[Number(c.dataset.yhc)]; if (y && y.seekTo && ch) { y.seekTo(ch.s, true); y.playVideo(); } }; });
      $$('[data-yhu]', side).forEach((c) => { c.onclick = () => { const v = this.list[Number(c.dataset.yhu)]; const rest = [this.i, ...this.list]; if (v) this.open(v, v.pl ? this.full : rest); }; });
      // more buttons in the bar: speed, captions, mini-player (not on TVs)
      const bar = $('#trBar'); if (bar && !$('#yhSpeed', bar)) {
        const full = $('#trFull', bar);
        full.insertAdjacentHTML('beforebegin', `<button class="ibtn yh-tb tnum" id="yhSpeed" type="button" aria-label="Speed">1×</button><button class="ibtn yh-tb" id="yhCc" type="button" aria-label="Captions" aria-pressed="false">CC</button>${IS_TV ? '' : '<button class="ibtn" id="yhMini" type="button" aria-label="Picture in picture"><i data-lucide="picture-in-picture-2"></i></button>'}`);
        $('#yhSpeed').onclick = () => { const S2 = [1, 1.25, 1.5, 1.75, 2, 0.75]; this.speed = S2[(S2.indexOf(this.speed) + 1) % S2.length]; const y = this.yt(); if (y && y.setPlaybackRate) y.setPlaybackRate(this.speed); $('#yhSpeed').textContent = `${this.speed}×`; };
        $('#yhCc').onclick = () => { this.cc = !this.cc; $('#yhCc').setAttribute('aria-pressed', String(this.cc)); $('#yhCc').classList.toggle('on', this.cc); const y = this.yt(); ok(() => { if (this.cc) { y.loadModule('captions'); y.setOption('captions', 'reload', true); } else MkTrClean(y); }); };
        const m = $('#yhMini'); if (m) m.onclick = () => this.setMini(!this.mini);
        icons();
      }
      this.marks();
      const msg = $('#trMsg'); if (msg && !msg._yh) { msg._yh = true; new MutationObserver(() => { if (this.i) { const p = $('p', msg); if (p && /trailer/.test(p.textContent)) p.textContent = 'YouTube will not play this video inside other apps.'; const a = $('a', msg); if (a && /trailer/.test(a.textContent)) a.lastChild.textContent = 'Open it on YouTube'; } }).observe(msg, { childList: true, subtree: true }); }
    },
    // Comments tab: loads only when opened (each page costs the shared daily allowance one unit)
    async comments(more) {
      const i = this.i, box = $('.yh-cms'); if (!i || !box) return;
      if (!more && box.dataset.v === i.yt) return; box.dataset.v = i.yt;
      const btn = $('[data-yhcm]', box); if (btn) btn.remove();
      if (!more) box.innerHTML = '<div class="yh-load">Loading…</div>';
      try {
        const j = await Comments.page(i.yt, more ? this.cmNext : ''); if (this.i !== i) return;
        const load = $('.yh-load', box); if (load) load.remove();
        if (j.off) { box.innerHTML = '<div class="yh-load">Comments are turned off for this video.</div>'; return; }
        if (!arr(j.items).length && !more) { box.innerHTML = '<div class="yh-load">No comments yet.</div>'; return; }
        box.insertAdjacentHTML('beforeend', arr(j.items).map(Comments.row).join('')); this.cmNext = j.next || '';
        if (this.cmNext) { box.insertAdjacentHTML('beforeend', '<button type="button" class="btn btn-ghost btn-sm yh-more" data-nav data-yhcm>More comments</button>'); $('[data-yhcm]', box).onclick = () => this.comments(true); }
        icons(); ok(() => Usage.add('yh', 'comments'));
      } catch (e) { if (this.i === i) { box.dataset.v = ''; box.innerHTML = '<div class="yh-load">Comments could not load right now.</div>'; } }
    },
    // chapter edges and skipped parts on the seek bar
    marks() {
      const trk = $('#trSeek .tr-trk'), y = this.yt(); if (!trk) return;
      $$('.yh-mk', trk).forEach((x) => x.remove());
      const d = y && y.getDuration ? y.getDuration() : 0; if (!d) return;
      this.chaps.slice(1).forEach((c) => trk.insertAdjacentHTML('beforeend', `<s class="yh-mk yh-cmk" style="left:${(c.s / d * 100).toFixed(3)}%"></s>`));
      this.segs.forEach((s) => trk.insertAdjacentHTML('beforeend', `<s class="yh-mk yh-smk" style="left:${(s.a / d * 100).toFixed(3)}%;width:${((s.b - s.a) / d * 100).toFixed(3)}%"></s>`));
    },
    step() {
      const y = this.yt(); if (!this.i || $('#trailer').hidden) { if (this.i && $('#trailer').hidden) this.close(true); return; }
      if (!y || !y.getDuration) return;
      const d = y.getDuration() || 0, t = y.getCurrentTime() || 0; if (!d) return;
      if (!this.seeked) { this.seeked = true; const p = Pos.get(this.i.yt); if (p && p.t > 20 && p.t < d - 25) y.seekTo(p.t, true); this.marks(); if (this.speed !== 1) y.setPlaybackRate(this.speed); }
      const cur = this.chaps.length ? this.chaps.reduce((a, c, n) => (c.s <= t + 0.5 ? n : a), 0) : -1;
      $$('[data-yhc]').forEach((c) => c.classList.toggle('on', Number(c.dataset.yhc) === cur));
      const st = y.getPlayerState ? y.getPlayerState() : -1;
      if (st === 1) {
        const s = this.segs.find((x) => t >= x.a && t < x.b - 0.6);
        if (s && this.undoTo !== s.a) { y.seekTo(s.b, true); this.note(s); }
        if (Date.now() - (this.savedAt || 0) > 5000) { this.savedAt = Date.now(); Pos.save(this.i, t, d); }
      }
    },
    note(s) {
      const b = this.box(); if (!b) return; let n = $('.yh-skip', b);
      if (!n) { n = document.createElement('button'); n.type = 'button'; n.className = 'yh-skip'; n.setAttribute('data-nav', ''); $('#trFrame').appendChild(n); }
      n.innerHTML = '<span>Sponsor skipped</span><b>Undo</b>'; n.hidden = false;
      n.onclick = () => { const y = this.yt(); this.undoTo = s.a; if (y) y.seekTo(s.a, true); n.hidden = true; };
      clearTimeout(this.nT); this.nT = setTimeout(() => { n.hidden = true; }, 5000);
    },
    setMini(v) {
      if (IS_TV) return; this.mini = !!v; const ov = $('#trailer');
      ov.classList.toggle('yh-mini', this.mini); document.documentElement.classList.toggle('yh-mini-on', this.mini);
      // the page under a full-size video stops drawing (tr-on); with the mini-player it stays on screen
      if (this.mini) { clearTimeout(TR.hideT); document.body.classList.remove('tr-on'); } else document.body.classList.add('tr-on');
      if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
      const m = $('#yhMini'); if (m) m.setAttribute('aria-label', this.mini ? 'Full size' : 'Picture in picture');
      syncLayers();
    },
    close(silent) {
      const y = this.yt(); if (this.i && y && y.getDuration) ok(() => Pos.save(this.i, y.getCurrentTime() || 0, y.getDuration() || 0));
      clearInterval(this.tick); this.tick = 0; this.i = null;
      const b = this.box(); if (b) { b.classList.remove('yh-on'); $$('.yh-side,.yh-skip', b).forEach((x) => x.remove()); }
      $$('#yhSpeed,#yhCc,#yhMini,#ypParty').forEach((x) => x.remove()); $$('#trSeek .yh-mk').forEach((x) => x.remove());
      if (this.mini) { this.mini = false; $('#trailer').classList.remove('yh-mini'); document.documentElement.classList.remove('yh-mini-on'); }
      if (!silent && YH.page && S.view === 'yth') YH.render();
    },
    init() {
      // the existing rows and Feeds open videos here now
      const o = Feeds.open.bind(Feeds);
      Feeds.open = (i) => (i && i.yt && on() ? this.open(i, ok(() => Feeds.mem.get(YT.feed((YT.list().find((c) => c.n === i.src) || {}).id)).items, [])) : o(i));
      const ct = closeTrailer;
      closeTrailer = function (silent) { const was = W.i; const r = ct.apply(this, arguments); if (was && !silent) W.close(); return r; };
      // a mini-player leaves the page usable: no lock, the page keeps painting
      const sl = syncLayers;
      syncLayers = function () { const r = sl.apply(this, arguments); if (W.mini && !$('#trailer').hidden && ![...MENU_LAYERS, 'player'].some((x) => x !== 'trailer' && $(`#${x}`) && !$(`#${x}`).hidden)) { clearTimeout(layerT); const bc = document.body.classList; if (bc.contains('locked')) bc.remove('locked'); if (bc.contains('layer-open')) bc.remove('layer-open'); /* h321:yhMini */ } return r; };
      // captions the person turned on stay on
      const cl = MkTrClean;
      MkTrClean = function (pl) { if (W.i && W.cc) return; return cl.apply(this, arguments); };
      // Back or Escape with the mini-player open closes it, like the full one
    },
  };

  /* ================= 5. The YouTube page ================= */
  const YH = {
    page: false, ch: '',
    card(i, n, wide) {
      const p = i.pos || Pos.get(i.yt), pct = p && p.d ? Math.min(100, Math.round(p.t / p.d * 100)) : 0;
      return `<button type="button" class="yh-v" data-nav data-yhv="${n}" aria-label="${esc(i.t)}"><span class="yh-th"><img src="https://i.ytimg.com/vi/${esc(i.yt)}/${wide ? 'hqdefault' : 'mqdefault'}.jpg" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer">${pct ? `<span class="yh-bar" style="width:${pct}%"></span>` : ''}</span>
        <b class="yh-t">${esc(i.t)}</b><small class="yh-m"><span translate="no">${esc(i.by || i.src || '')}</span>${i.at ? ` · ${esc(ago(i.at))}` : ''}</small></button>`;
    },
    av: (n) => `<span class="yh-av" aria-hidden="true">${esc((String(n || '').match(/[\p{L}\p{N}]/u) || ['•'])[0].toUpperCase())}</span>`,
    async render() {
      const box = $('#yhBody'); if (!box) return;
      if (!on()) { box.innerHTML = `<div class="yh-empty"><span class="yh-logo yh-logo-youtube">${LOGO.youtube}</span><p>YouTube is off on this seat.</p><button class="btn btn-prime" type="button" data-nav data-yhgo="set"><i data-lucide="settings"></i>Settings › Home</button></div>`; this.bindEmpty(box); return; }
      const chans = YT.list(), lists = Lists.list(), tok = (this.tok = (this.tok || 0) + 1);
      if (this.ch && !chans.some((c) => c.id === this.ch) && !lists.some((l) => `pl:${l.id}` === this.ch)) this.ch = '';
      const chips = `<div class="yh-chips" role="tablist">${[['', 'All channels'], ...chans.map((c) => [c.id, c.n])].map(([id, n]) => `<button type="button" class="yh-ch${id ? '' : ' yh-all'}${this.ch === id ? ' on' : ''}" data-nav data-yhch="${esc(id)}" aria-selected="${this.ch === id}">${id ? this.av(n) : ''}<span${id ? ' translate="no"' : ''}>${esc(n)}</span></button>`).join('')}${lists.map((l) => `<button type="button" class="yh-ch yh-pl${this.ch === `pl:${l.id}` ? ' on' : ''}" data-nav data-yhch="pl:${esc(l.id)}" aria-selected="${this.ch === `pl:${l.id}`}"><i data-lucide="list-video"></i><span translate="no">${esc(l.n)}</span></button>`).join('')}<button type="button" class="yh-ch yh-add" data-nav data-yhgo="add"><i data-lucide="plus"></i><span>Follow a channel or playlist</span></button></div>`;
      const pl = lists.find((l) => `pl:${l.id}` === this.ch);
      if (pl) {
        box.innerHTML = `<div class="yh-head"><span class="yh-av yh-plav" aria-hidden="true"><i data-lucide="list-video"></i></span><h1 class="yh-h" translate="no">${esc(pl.n)}</h1><span class="yh-sp"></span><a class="btn btn-ghost btn-sm" href="https://www.youtube.com/playlist?list=${esc(pl.id)}" target="_blank" rel="noopener" data-nav${IS_TV ? ' hidden' : ''}><i data-lucide="external-link"></i>Open on YouTube</a><button class="btn btn-ghost btn-sm" type="button" data-nav data-yhgo="unf"><i data-lucide="check"></i>Following</button></div>${chips}<div class="yh-grid" id="yhGrid"><div class="yh-load">Loading…</div></div>`;
        icons(); this.bindChips(box); this.bindEmpty(box);
        const v = await Lists.items(pl); if (tok !== this.tok || S.view !== 'yth') return;
        const g = $('#yhGrid', box); g.innerHTML = v.length ? v.map((i, n) => this.card(i, n, true)).join('') : '<div class="yh-load">This playlist is empty or private.</div>';
        this.bindCards(g, v, ''); return;
      }
      if (!chans.length && !lists.length) {
        box.innerHTML = `<h1 class="yh-h">YouTube</h1><div class="yh-empty"><p>Follow a channel by its link or @name, or bring all your subscriptions from a Google Takeout file.</p><p>A playlist link works too.</p><button class="btn btn-prime" type="button" data-nav data-yhgo="add"><i data-lucide="plus"></i>Follow a channel</button></div>`;
        this.bindEmpty(box); return;
      }
      const c = chans.find((x) => x.id === this.ch);
      box.innerHTML = c
        ? `<div class="yh-head">${this.av(c.n)}<h1 class="yh-h" translate="no">${esc(c.n)}</h1><span class="yh-sp"></span><a class="btn btn-ghost btn-sm" href="https://www.youtube.com/channel/${esc(c.id)}" target="_blank" rel="noopener" data-nav${IS_TV ? ' hidden' : ''}><i data-lucide="external-link"></i>Open on YouTube</a><button class="btn btn-ghost btn-sm" type="button" data-nav data-yhgo="unf"><i data-lucide="check"></i>Following</button></div>${chips}<div class="yh-grid" id="yhGrid"><div class="yh-load">Loading…</div></div>`
        : `<h1 class="yh-h">YouTube</h1>${chips}<section class="yh-sec" id="yhKeep" hidden><h2 class="row-title">Keep watching</h2><div class="yh-grid" id="yhKeepG"></div></section><section class="yh-sec"><h2 class="row-title">Newest</h2><div class="yh-grid" id="yhGrid"><div class="yh-load">Loading…</div></div></section>`;
      icons(); this.bindChips(box);
      this.bindEmpty(box);
      const keep = c ? [] : Pos.list().filter((i) => chans.some((x) => x.n === i.src) || lists.some((x) => x.n === i.src)).slice(0, 8);
      if (keep.length) { $('#yhKeep', box).hidden = false; $('#yhKeepG', box).innerHTML = keep.map((i, n) => this.card(i, `k${n}`, true)).join(''); this.bindCards($('#yhKeepG', box), keep, 'k'); }
      const vids = Vids.shown(c ? await Vids.chan(c.id) : await Vids.all());
      if (tok !== this.tok || S.view !== 'yth') return;
      const list = vids.slice(0, c ? 30 : 48), g = $('#yhGrid', box);
      g.innerHTML = list.length ? list.map((i, n) => this.card(i, n, true)).join('') : '<div class="yh-load">No new videos right now.</div>';
      this.bindCards(g, list, '');
    },
    bindChips(box) {
      $$('[data-yhch]', box).forEach((b) => { b.onclick = () => { this.ch = b.dataset.yhch; this.render().then(() => { const f = $(`[data-yhch="${CSS.escape(this.ch)}"]`, box); if (f && IS_TV && typeof Nav !== 'undefined') Nav.focus(f, true); }); }; });
    },
    bindCards(g, list, pre) {
      $$('[data-yhv]', g).forEach((b) => { b.onclick = () => { const i = list[Number(b.dataset.yhv.replace(pre, ''))]; if (!i) return; const same = i.pl ? list : list.filter((x) => x.src === i.src); W.open(i, same.length > 1 ? same : list); }; });
    },
    bindEmpty(box) {
      $$('[data-yhgo]', box).forEach((b) => { b.onclick = () => {
        const k = b.dataset.yhgo;
        if (k === 'set') openSettings('home');
        if (k === 'add') { openSettings('feeds'); setTimeout(() => { const q = $('#ytQ'); if (q) { q.scrollIntoView({ block: 'center' }); if (!IS_TV) q.focus({ preventScroll: true }); else if (typeof Nav !== 'undefined') Nav.focus(q, true); } }, 120); }
        if (k === 'unf') { const c = YT.list().find((x) => x.id === this.ch) || Lists.list().find((x) => `pl:${x.id}` === this.ch); if (c) { if (this.ch.startsWith('pl:')) Lists.remove(c.id); else YT.remove(c.id); this.ch = ''; this.render(); toast(`You no longer follow ${c.n}`, 'info', 2200); } }
      }; });
    },
    tab() {
      const t = $('#tabs .tab[data-view="yth"]'), hd = !on(); if (t && t.hidden !== hd) t.hidden = hd; /* h321:yhHidden written only when it changes */
      const m = $('#mtabs [data-view="yth"]'); if (m && m.hidden !== hd) m.hidden = hd;
      if (t && t._was !== t.hidden) { t._was = t.hidden; ok(() => window.MKRail && MKRail.build(true)); }
    },
    init() {
      if (!$('#view-yth')) { const home = $('#view-home'); if (!home) return; home.insertAdjacentHTML('afterend', '<section class="view" id="view-yth" aria-label="YouTube"><div id="yhBody"></div></section>'); }
      const lt = $('#tabs .tab[data-view="tv"]') || $('#tabs .tab[data-view="home"]');
      if (lt && !$('#tabs .tab[data-view="yth"]')) {
        lt.insertAdjacentHTML('afterend', `<button class="tab" data-view="yth" data-nav type="button" title="YouTube"><i data-lucide="youtube"></i><span class="lbl">YouTube</span></button>`);
        $('#tabs .tab[data-view="yth"]').addEventListener('click', () => go('yth'));
      }
      const g0 = go; go = function (view) { if (view === 'yth' && !on()) { openSettings('home'); return; } const r = g0.apply(this, arguments); YH.page = view === 'yth'; if (view === 'yth') YH.render(); return r; };
      if (typeof COMMANDS !== 'undefined') COMMANDS.push({ label: 'YouTube: the channels you follow', icon: 'play', run: () => go('yth') });
      ok(() => { if (typeof Miko !== 'undefined' && Array.isArray(Miko.VIEWS)) Miko.VIEWS.splice(1, 0, [/^(youtube|my youtube|youtube channels|my channels)$/, 'yth', 'YouTube']); });
      if (/^#yth$/.test(location.hash) && on()) setTimeout(() => go('yth'), 0);
      this.tab(); icons();
      // the side menu on TVs and computers lists YouTube right after Live TV
      const R = window.MKRail;
      if (R && !R._yh) {
        R._yh = true; const t0 = R.tabs.bind(R), m0 = R.main.bind(R);
        R.tabs = function () { const l = t0(); const y = $('#tabs .tab[data-view="yth"]'); if (y && !y.hidden && !l.includes(y)) { const at = l.findIndex((t) => t.dataset.view === 'tv'); l.splice(at < 0 ? l.length : at + 1, 0, y); } return l; };
        R.main = function () { return m0().replace(/(data-k="view:yth"[^>]*>)<i data-lucide="circle" aria-hidden="true"><\/i>/, `$1${YTI}`); };
        ok(() => R.build(true));
      }
    },
  };

  /* ================= 6. One Home row per channel ================= */
  const Each = {
    paint(rows) {
      if (!rows || !on() || !CFG.ytEach || CFG.ytHome === false) return;
      const after = $('#ytRow', rows);
      YT.list().forEach((c) => {
        const k = `yt:${c.id}`; if ($(`section[data-rk="${CSS.escape(k)}"]`, rows)) return;
        const sec = rowShell(c.n, ''); sec.dataset.rk = k; sec.classList.add('yh-row'); const h = $('.row-title', sec); if (h) h.setAttribute('translate', 'no');
        const last = [...rows.querySelectorAll(':scope > section.yh-row')].pop() || (after && after.parentNode === rows ? after : null);
        if (last) last.after(sec); else rows.appendChild(sec);
        Vids.chan(c.id).then((v) => { v = Vids.shown(v).slice(0, 15); if (!sec.isConnected) return; if (!v.length) { sec.remove(); return; } fillRail(sec, v.map((i, n) => window.MkFeeds.Rows.card(i, n, 'yt')).join('')); window.MkFeeds.Rows.bind(sec, v, 'yt'); }).catch(() => sec.remove());
      });
      // playlists you follow get a row too, in playlist order
      Lists.list().forEach((l) => {
        const k = `ytpl:${l.id}`; if ($(`section[data-rk="${CSS.escape(k)}"]`, rows)) return;
        const sec = rowShell(l.n, ''); sec.dataset.rk = k; sec.classList.add('yh-row'); const h = $('.row-title', sec); if (h) h.setAttribute('translate', 'no');
        const last = [...rows.querySelectorAll(':scope > section.yh-row')].pop() || (after && after.parentNode === rows ? after : null);
        if (last) last.after(sec); else rows.appendChild(sec);
        Lists.items(l).then((v) => { v = v.slice(0, 20); if (!sec.isConnected) return; if (!v.length) { sec.remove(); return; } fillRail(sec, v.map((i, n) => window.MkFeeds.Rows.card(i, n, 'yt')).join('')); this.bindList(sec, v); }).catch(() => sec.remove());
      });
    },
    bindList(sec, v) {
      const go1 = (e) => { const c = e.target.closest('[data-fdc]'); if (!c) return; e.preventDefault(); e.stopPropagation(); W.open(v[Number(c.dataset.fdc.split(':')[1])], v); };
      sec.addEventListener('click', go1, true);
      sec.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.keyCode === 13 || e.keyCode === 23) go1(e); }, true);
    },
    seen: new WeakSet(),
    check() {
      const rows = $('#homeRows'), f = rows && rows.firstElementChild; if (!f || this.seen.has(f)) return;
      if (!(YT && on() && CFG.ytEach && (YT.list().length || Lists.list().length))) return;
      this.seen.add(f); ok(() => this.paint(rows));
    },
    init() { const f = () => { if (typeof S !== 'undefined' && S.view === 'home') this.check(); }; if (typeof MkHz === 'undefined' || MkHz.off('featIdle')) setInterval(f, 1200); else MkHz.home(f); /* h321:yhEach */ },
  };

  /* ================= 7. Settings › Home: YouTube, Twitch and Kick ================= */
  const Set3 = {
    rows() {
      const yt = on() || CFG.ytHub;
      return [
        { group: 'YouTube, Twitch and Kick' },
        { key: 'ytHubBox', html: () => `<div class="yh-set">${Ask.tiles()}</div>` },
        ...(yt ? [
          { key: 'ytEach', label: 'A row for each YouTube channel', help: 'Each channel you follow gets its own row. Move them among your film and series rows with Arrange Home.', type: 'toggle' },
          { key: 'ytSkip', label: 'Skip sponsors in YouTube videos', help: 'Skips sponsors, intros, outros and subscribe reminders, using the community’s SponsorBlock list. A short notice with Undo shows each time.', type: 'toggle' },
          { key: 'ytShorts', label: 'Show Shorts', help: 'Short vertical videos from your channels.', type: 'toggle' },
          { key: 'ytChansBtn', label: 'Channels you follow', help: !YT ? 'Add by link or @name, or import your subscriptions.' : Lists.list().length ? 'Channels and playlists you follow. Add more by link or @name, or import your subscriptions.' : YT.list().length === 1 ? 'You follow 1 channel. Add more by link or @name, or import your subscriptions.' : `You follow ${YT.list().length} channels. Add more by link or @name, or import your subscriptions.`, type: 'button', text: 'Channels', icon: 'list', run: () => openSettings('feeds') },
        ] : []),
      ];
    },
    bind() {
      const b = $('#setBody'); if (!b) return;
      $$('.yh-set [data-yhk]', b).forEach((t) => { t.onclick = () => { const v = t.getAttribute('aria-checked') !== 'true'; Ask.set(t.dataset.yhk, v); if (t.dataset.yhk === 'ytHub') renderSettingsBody(); else { t.setAttribute('aria-checked', String(v)); const s = $('.switch', t); if (s) s.classList.toggle('on', v); } }; });
    },
    init() {
      scAddRows('home', 'arrHome', () => this.rows());
      const home = SECTIONS.find((s) => s.id === 'home');
      if (home) { const b0 = home.bind; home.bind = () => { if (b0) b0(); this.bind(); }; }
      if (typeof SetTidy !== 'undefined' && SetTidy.PLAN && SetTidy.PLAN.home && !SetTidy.PLAN.home.some(([n]) => n === 'YouTube, Twitch and Kick')) {
        const i = SetTidy.PLAN.home.findIndex(([n]) => n === 'Rows on Home');
        SetTidy.PLAN.home.splice(i < 0 ? 1 : i + 1, 0, ['YouTube, Twitch and Kick', ['ytHubBox', 'ytEach', 'ytSkip', 'ytShorts', 'ytChansBtn']]);
      }
      if (typeof CFG_HOOKS !== 'undefined') CFG_HOOKS.push((key) => {
        if (/^(ytHub|ytEach|ytShorts|ytChans|ytHome|ytLists)$/.test(key)) {
          YH.tab(); const rows = $('#homeRows');
          if (rows) { $$('section.yh-row', rows).forEach((x) => x.remove()); Each.seen = new WeakSet(); if (key === 'ytHub' || key === 'ytShorts') { const r = $('#ytRow', rows); if (r) r.remove(); ok(() => window.MkFeeds.Rows.paint(rows)); } Each.check(); }
          if (S.view === 'yth') YH.render();
        }
      });
      if (typeof COMMANDS !== 'undefined') COMMANDS.push({ label: 'YouTube, Twitch and Kick on Home', icon: 'play', run: () => openSettings('home') });
    },
  };

  const Look = {
    init() {
      const R = window.MkFeeds.Rows; if (!R || R._yh) return; R._yh = true; const c0 = R.card.bind(R);
      R.card = (i, n, kind) => { let h = c0(i, n, kind); if (i && i.yt) { h = h.replace(/<span class="fd-yt"[\s\S]*?<\/svg>YouTube<\/span>/, ''); h = h.replace('<div class="pills"><span class="pill" translate="no">', '<div class="pills"><span class="pill" translate="no"><b class="mk-svc mk-svc-yt">YouTube</b> '); } return h; };
    },
  };
  ok(() => Ask.init()); ok(() => Set3.init()); ok(() => Find.init());
  const late = () => {
    if (late.done || !window.MkFeeds) return; late.done = true; ({ Feeds, YT } = window.MkFeeds);
    ok(() => Look.init()); ok(() => W.init()); ok(() => YH.init()); ok(() => Each.init());
    // the "add a channel" box also takes a playlist link
    ok(() => { const a0 = YT.add.bind(YT); YT.add = async (q) => (Lists.idOf(q) && !/[?&]v=|\/(?:@|channel\/|c\/|user\/)/.test(String(q).replace(/[?&]list=[\w-]+/, '')) ? Lists.add(q) : Lists.idOf(q) && /[?&]list=/.test(q) ? Lists.add(q) : a0(q)); });
  };
  if (window.MkFeeds) late(); else addEventListener('mkc:lazy', late);
  // seats can differ: the tab follows the seat
  if (typeof MkHz === 'undefined' || MkHz.off('featIdle')) setInterval(() => { ok(() => YH.tab()); ok(() => Find.tab()); if (typeof S !== 'undefined' && S.view === 'home' && !document.hidden) ok(() => Find.row()); }, 2000);
  else { MkHz.ev(() => { ok(() => YH.tab()); ok(() => Find.tab()); }); MkHz.home(() => { if (!document.hidden) ok(() => Find.row()); }); } /* h321:yhTick on events, not every 2 s */
  window.MkYouTubeHub = { Ask, W, YH, Each, Pos, Sponsor, chapters, YD, Lists, Comments };
})();
