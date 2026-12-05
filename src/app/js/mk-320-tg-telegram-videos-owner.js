
/* 3.20 Telegram videos (the owner 2026-12-05: "Design it and add it")
   Watch the videos in the person's OWN Telegram chats and channels in MKCinema's player.
   - Off by default: one more switch in the welcome question and in Settings › Home.
   - Sign in with a QR code scanned by Telegram on a phone (TVs and computers), or a phone number and code (phones).
   - Only the chats the person picks are read. Nothing here lists, searches for, suggests or bundles channels.
   - The sign-in lives on this device only (localStorage 'mktg:*', outside the 'mkc:' keys that sync or back up).
     No MKCinema server is involved: the browser talks to Telegram directly with Telegram's own encryption.
   - Telegram's rules: the app says it uses Telegram's API, shows Telegram's sponsored posts under a channel's videos
     (required for any app that opens channels), never uses Telegram's logo as its own.
   - Playback: /tgs/<id> is answered by sw.js, which asks this page for the bytes (Range requests), so the normal player,
     the MKV engine, subtitles files, speed and the remote all work. Videos never go to the native players (they cannot
     reach the page). Where no service worker controls the page, a video up to 1.5 GB is loaded whole first.
   Rollback: localStorage mkc:tgOff=1. */
(() => {
  'use strict';
  try { if (localStorage.getItem('mkc:tgOff') === '1') return; } catch (e) { /* storage blocked */ }
  if (typeof CFG === 'undefined' || typeof SECTIONS === 'undefined' || typeof playStream !== 'function') return;
  const APP = { id: Number('31204390') || 0, hash: '177dc7fa821af89b610ec38a0395250c' };
  const LIB = '/vendor/gramjs-2.26.22.min.js';
  const ok = (fn, d) => { try { return fn(); } catch (e) { return d; } };
  const arr = (v) => (Array.isArray(v) ? v : []);
  const kids = () => ok(() => typeof Seats !== 'undefined' && Seats.kids(), false);
  const DEFS = { tgOn: false, tgRow: true };
  if (typeof CFG_DEFAULTS === 'object') Object.keys(DEFS).forEach((k) => { if (!(k in CFG_DEFAULTS)) CFG_DEFAULTS[k] = DEFS[k]; });
  Object.keys(DEFS).forEach((k) => { if (!(k in CFG) || CFG[k] == null) CFG[k] = DEFS[k]; });
  const on = () => !!CFG.tgOn && !kids();
  const TGI = '<svg class="lucide" xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14.536 21.686a.5.5 0 0 0 .937-.024l6.5-19a.496.496 0 0 0-.635-.635l-19 6.5a.5.5 0 0 0-.024.937l7.93 3.18a2 2 0 0 1 1.112 1.11z"/><path d="m21.854 2.147-10.94 10.939"/></svg>';
  const LOGO = "<svg aria-hidden=\"true\" focusable=\"false\" xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 240 240\" xmlns:c2pa=\"http://c2pa.org/manifest\"><defs><linearGradient id=\"mktg-g\" x1=\"120\" y1=\"240\" x2=\"120\" gradientUnits=\"userSpaceOnUse\"><stop offset=\"0\" stop-color=\"#1d93d2\"/><stop offset=\"1\" stop-color=\"#38b0e3\"/></linearGradient></defs><circle cx=\"120\" cy=\"120\" r=\"120\" fill=\"url(#mktg-g)\"/><path d=\"M81.229,128.772l14.237,39.406s1.78,3.687,3.686,3.687,30.255-29.492,30.255-29.492l31.525-60.89L81.737,118.6Z\" fill=\"#c8daea\"/><path d=\"M100.106,138.878l-2.733,29.046s-1.144,8.9,7.754,0,17.415-15.763,17.415-15.763\" fill=\"#a9c6d8\"/><path d=\"M81.486,130.178,52.2,120.636s-3.5-1.42-2.373-4.64c.232-.664.7-1.229,2.1-2.2,6.489-4.523,120.106-45.36,120.106-45.36s3.208-1.081,5.1-.362a2.766,2.766,0,0,1,1.885,2.055,9.357,9.357,0,0,1,.254,2.585c-.009.752-.1,1.449-.169,2.542-.692,11.165-21.4,94.493-21.4,94.493s-1.239,4.876-5.678,5.043A8.13,8.13,0,0,1,146.1,172.5c-8.711-7.493-38.819-27.727-45.472-32.177a1.27,1.27,0,0,1-.546-.9c-.093-.469.417-1.05.417-1.05s52.426-46.6,53.821-51.492c.108-.379-.3-.566-.848-.4-3.482,1.281-63.844,39.4-70.506,43.607A3.21,3.21,0,0,1,81.486,130.178Z\" fill=\"#fff\"/><metadata><c2pa:manifest>AAAWgmp1bWIAAAAeanVtZGMycGEAEQAQgAAAqgA4m3EDYzJwYQAAABZcanVtYgAAAEdqdW1kYzJtYQARABCAAACqADibcQN1cm46YzJwYTo0NTRjMWFmNy0wOGIwLTQ5MTQtYTAwYy1jYjIyNzRiNWQ3MGQAAAADl2p1bWIAAAApanVtZGMyYXMAEQAQgAAAqgA4m3EDYzJwYS5hc3NlcnRpb25zAAAAALxqdW1iAAAARGp1bWRjYm9yABEAEIAAAKoAOJtxE2MycGEuaW5ncmVkaWVudC52MwAAAAAYYzJzaG0lWBfzZg6WCN5kpL5iGDMAAABwY2JvcqNpZGM6Zm9ybWF0bWltYWdlL3N2Zyt4bWxqaW5zdGFuY2VJRHgseG1wOmlpZDplYjVlOWU1OC1jZTExLTQ3MmMtOWZhMy1iMGU5YTU0YTBkMDJscmVsYXRpb25zaGlwaHBhcmVudE9mAAAB4mp1bWIAAABBanVtZGNib3IAEQAQgAAAqgA4m3ETYzJwYS5hY3Rpb25zLnYyAAAAABhjMnNoYnoqrSd4oA8vrOM/mLKPRAAAAZljYm9yomdhY3Rpb25zgqJmYWN0aW9ua2MycGEub3BlbmVkanBhcmFtZXRlcnOha2luZ3JlZGllbnRzgaJjdXJseC1zZWxmI2p1bWJmPWMycGEuYXNzZXJ0aW9ucy9jMnBhLmluZ3JlZGllbnQudjNkaGFzaFggWTNKnrM+Ad3jOmKj3tLnExFZ2uIEnHYlcHO7ePZk1pqkZmFjdGlvbngdY29tLmFudGhyb3BpYy5jbGF1ZGUucHJvdmlkZWRqcGFyYW1ldGVyc6F4H2NvbS5hbnRocm9waWMub3JpZ2luLWNvbmZpZGVuY2VndW5rbm93bmtkZXNjcmlwdGlvbnhmQ2xhdWRlIHByb3ZpZGVkIHRoaXMgZmlsZSBhdCB0aGUgcmVxdWVzdCBvZiBhIHVzZXIgYW5kIG1heSBoYXZlIGNyZWF0ZWQgb3IgbW9kaWZpZWQgdGhlIGZpbGUgY29udGVudHMubXNvZnR3YXJlQWdlbnShZG5hbWVmQ2xhdWRlcmFsbEFjdGlvbnNJbmNsdWRlZPUAAADIanVtYgAAAEBqdW1kY2JvcgARABCAAACqADibcRNjMnBhLmhhc2guZGF0YQAAAAAYYzJzaPKyK0/NQuZwGCGxpyyNh68AAACAY2JvcqVjYWxnZnNoYTI1NmNwYWRMAAAAAAAAAAAAAAAAZGhhc2hYIG68eGhD4lY6vPZ8oUy0rOX4m8XAvPQ735uMOH7ElqetZG5hbWVuanVtYmYgbWFuaWZlc3RqZXhjbHVzaW9uc4GiZXN0YXJ0GQSzZmxlbmd0aBkeBAAAAj5qdW1iAAAAJ2p1bWRjMmNsABEAEIAAAKoAOJtxA2MycGEuY2xhaW0udjIAAAACD2Nib3KlY2FsZ2ZzaGEyNTZpc2lnbmF0dXJleE1zZWxmI2p1bWJmPS9jMnBhL3VybjpjMnBhOjQ1NGMxYWY3LTA4YjAtNDkxNC1hMDBjLWNiMjI3NGI1ZDcwZC9jMnBhLnNpZ25hdHVyZWppbnN0YW5jZUlEeCx4bXA6aWlkOjg5YjBkMzczLTdjOGYtNGU5MC1iZDU3LWFjYjE1YjU2M2QzN3JjcmVhdGVkX2Fzc2VydGlvbnODomN1cmx4LXNlbGYjanVtYmY9YzJwYS5hc3NlcnRpb25zL2MycGEuaW5ncmVkaWVudC52M2RoYXNoWCBZM0qesz4B3eM6YqPe0ucTEVna4gScdiVwc7t49mTWmqJjdXJseCpzZWxmI2p1bWJmPWMycGEuYXNzZXJ0aW9ucy9jMnBhLmFjdGlvbnMudjJkaGFzaFggcGjOJ23aeVdwxSzszrgMt0GEnA8qH7RkrCsEq5sJDReiY3VybHgpc2VsZiNqdW1iZj1jMnBhLmFzc2VydGlvbnMvYzJwYS5oYXNoLmRhdGFkaGFzaFgg/6smM6TQsj+ALP0cWU3sBZNzOA510oMYoxXKmxCciYp0Y2xhaW1fZ2VuZXJhdG9yX2luZm+jZG5hbWVvQW50aHJvcGljIEZpbGVzZ3ZlcnNpb25lMS4wLjBrc3BlY1ZlcnNpb25lMi40LjAAABA4anVtYgAAAChqdW1kYzJjcwARABCAAACqADibcQNjMnBhLnNpZ25hdHVyZQAAABAIY2JvctKEWQISogEmGCFZAgowggIGMIIBjaADAgECAhRA5aAK7sI50L64g/oGQgU9Z1UTADAKBggqhkjOPQQDAzBJMRcwFQYDVQQKEw5BbnRocm9waWMsIFBCQzEuMCwGA1UEAxMlQW50aHJvcGljIENvbnRlbnQgQ3JlZGVudGlhbHMgUm9vdCBDQTAeFw0yNjA4MDcxODQzNTZaFw0yODA4MDYxOTQzNTZaMEQxFzAVBgNVBAoTDkFudGhyb3BpYywgUEJDMSkwJwYDVQQDEyBBbnRocm9waWMgQ2xhdWRlIENvbnRlbnQgU2lnbmluZzBZMBMGByqGSM49AgEGCCqGSM49AwEHA0IABJh6CmvLUBgFFNU0vUKlOVtE6djd17L5SuwX0LemFisBM3dkd/3cyjxFA3Qo5S46fX0/ihY0VZ7mfb9KF703t5OjWDBWMA4GA1UdDwEB/wQEAwIHgDAVBgNVHSUEDjAMBgorBgEEAYPoXgIBMAwGA1UdEwEB/wQCMAAwHwYDVR0jBBgwFoAUzlHiBIFOZFsj+OPEz5o+nMHXXMIwCgYIKoZIzj0EAwMDZwAwZAIwMXMdFJ4BetLLVY7ORuE9noqbbAZOZn/aArXyTwFAZfKrPzxF2vPoJNf1+UCdg1XGAjBwX1zd9WGqYkqmL5SFqw1QySjr1zJfpJM9+1rdDwSPLMOPOjKuiXjoU/pUUeG9RwmhY3BhZFkNngAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPZYQIMxpk55PLoGRqRlzcm5IpRsz64U+zqQZ01AWZMqkKxVk5kxepEf1V8GZ57+ATBsbnP8COLXONwskyHd5Ss7I1o=</c2pa:manifest></metadata></svg>";
  window.MkLogos = Object.assign(window.MkLogos || {}, { telegram: LOGO });
  const mark = () => `<span class="tg-mark" translate="no">${LOGO}<b>Telegram</b></span>`;
  // this device only, one Telegram account per seat
  const seat = () => (typeof SEAT === 'string' && SEAT) || 'main';
  const LS = {
    get(k, d) { try { const v = localStorage.getItem(`mktg:${k}:${seat()}`); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { if (v == null) localStorage.removeItem(`mktg:${k}:${seat()}`); else localStorage.setItem(`mktg:${k}:${seat()}`, JSON.stringify(v)); } catch (e) { /* full */ } },
  };
  const Usage2 = (k) => ok(() => Usage.add('tg', k));

  /* ================= 1. Telegram itself ================= */
  const T = {
    client: null, me: null, state: 'out', libP: null, seatAt: '',
    lib() {
      if (window.MkGram) return Promise.resolve(window.MkGram);
      if (!this.libP) this.libP = new Promise((res, rej) => { const s = document.createElement('script'); s.src = LIB; s.async = true; s.onload = () => (window.MkGram ? res(window.MkGram) : rej(new Error('lib'))); s.onerror = () => { this.libP = null; rej(new Error('lib')); }; document.head.appendChild(s); });
      return this.libP;
    },
    make(sess) {
      const G = window.MkGram;
      const c = new G.TelegramClient(new G.StringSession(sess || ''), APP.id, APP.hash, {
        connectionRetries: 3, useWSS: true, autoReconnect: true, deviceModel: IS_TV ? 'MKCinema TV' : 'MKCinema',
        systemVersion: ok(() => (navigator.userAgentData && navigator.userAgentData.platform) || navigator.platform, '') || 'Web',
        appVersion: ok(() => String(APP_VERSION), '') || 'web', langCode: ok(() => I18N.code, '') || 'en', systemLangCode: 'en',
      });
      ok(() => c.setLogLevel('none'));
      return c;
    },
    has: () => !!LS.get('s', ''),
    save() { if (this.client) LS.set('s', this.client.session.save()); },
    async start() {
      if (this.seatAt && this.seatAt !== seat()) await this.drop();
      if (this.client && this.me) return true;
      if (!this.has() || !APP.id) { this.state = 'out'; return false; }
      if (this.startP) return this.startP;
      this.startP = (async () => {
        this.state = 'wait';
        try {
          await this.lib(); const c = this.make(LS.get('s', '')); await c.connect();
          if (!(await c.checkAuthorization())) { ok(() => c.disconnect()); LS.set('s', null); this.state = 'out'; return false; }
          this.client = c; this.seatAt = seat(); this.me = await c.getMe(); this.state = 'in'; this.save(); this.listen(); return true;
        } catch (e) { this.state = 'err'; this.err = e; return false; } finally { this.startP = null; }
      })();
      return this.startP;
    },
    async fresh() { await this.lib(); await this.drop(); const c = this.make(''); await c.connect(); this.client = c; this.seatAt = seat(); return c; },
    async drop() { const c = this.client; this.client = null; this.me = null; this.state = 'out'; Media.clear(); if (c) { try { await c.disconnect(); } catch (e) { /* gone */ } try { c.destroy && (await c.destroy()); } catch (e) { /* gone */ } } },
    done(user) { this.me = user; this.state = 'in'; this.save(); this.listen(); Usage2('signin'); },
    listen() { /* nothing to listen to yet: lists are read when the page opens */ },
    async signOut() {
      try { if (this.client) await this.client.invoke(new window.MkGram.Api.auth.LogOut()); } catch (e) { /* already out */ }
      await this.drop(); LS.set('s', null); LS.set('p', null); LS.set('pos', null); Usage2('signout');
    },
    /* the chats the person can pick from: Saved Messages first, then their chats in Telegram's own order */
    async dialogs() {
      const G = window.MkGram, c = this.client; if (!c) return [];
      const ds = await c.getDialogs({ limit: 120 });
      const out = [{ k: 'me', n: 'Saved Messages', kind: 'me' }];
      ds.forEach((d) => {
        const e = d.entity; if (!e || d.isUser && e.self) return;
        const kind = e.className === 'Channel' ? (e.megagroup ? 'group' : 'channel') : e.className === 'Chat' ? 'group' : 'user';
        if (kind === 'user' && e.bot) return;
        out.push({ k: String(e.id), n: d.title || d.name || '', kind, t: e.className, h: e.accessHash ? String(e.accessHash) : '' });
      });
      return out;
    },
    peer(p) {
      const G = window.MkGram, A = G.Api, b = (v) => G.bigInt(String(v || '0'));
      if (!p || p.kind === 'me') return new A.InputPeerSelf();
      if (p.t === 'Channel') return new A.InputPeerChannel({ channelId: b(p.k), accessHash: b(p.h) });
      if (p.t === 'Chat') return new A.InputPeerChat({ chatId: b(p.k) });
      return new A.InputPeerUser({ userId: b(p.k), accessHash: b(p.h) });
    },
    /* the newest videos in one picked chat: real videos and video files sent as documents (MKV and others) */
    async videos(p, limit = 60) {
      const G = window.MkGram, A = G.Api, c = this.client; if (!c) return [];
      const peer = this.peer(p);
      const [v, d] = await Promise.all([
        c.getMessages(peer, { limit, filter: new A.InputMessagesFilterVideo() }).catch(() => []),
        c.getMessages(peer, { limit: 40, filter: new A.InputMessagesFilterDocument() }).catch(() => []),
      ]);
      const seen = new Set(), out = [];
      [...arr(v), ...arr(d)].forEach((m) => { const it = Media.item(m, p); if (it && !seen.has(it.id)) { seen.add(it.id); out.push(it); } });
      return out.sort((a, b) => b.at - a.at).slice(0, limit);
    },
  };

  /* ================= 2. Videos: what they are, pictures, bytes ================= */
  const VID = /^video\//i, FILE = /\.(mkv|mp4|m4v|webm|mov|avi|ts|m2ts|wmv|flv|3gp)$/i;
  const Media = {
    reg: new Map(), thumbs: new Map(), blocks: new Map(), BS: 512 * 1024, MAXB: (function () { try { return localStorage.getItem('mkc:tgFreeOff') !== '1' && navigator.deviceMemory > 0 && navigator.deviceMemory <= 2 ? 16 : 48; } catch (e) { return 48; } })(), /* 3.20.1: 8 MB of parts on 2 GB devices (rollback mkc:tgFreeOff=1) */
    clear() { this.reg.clear(); this.blocks.clear(); this.thumbs.forEach((u) => ok(() => URL.revokeObjectURL(u))); this.thumbs.clear(); },
    item(m, p) {
      const doc = m && m.media && m.media.document; if (!doc || doc.className !== 'Document') return null;
      const attrs = arr(doc.attributes), va = attrs.find((a) => a.className === 'DocumentAttributeVideo'), fa = attrs.find((a) => a.className === 'DocumentAttributeFilename');
      const file = (fa && fa.fileName) || '';
      if (!(VID.test(doc.mimeType || '') || FILE.test(file))) return null;
      if (va && va.roundMessage) return null; // round video notes are not films
      const size = Number(String(doc.size || 0)), dur = va ? Number(va.duration) || 0 : 0;
      if (dur && dur < 20) return null;
      const cap = String(m.message || '').split('\n').map((x) => x.trim()).filter(Boolean)[0] || '';
      const t = (cap.length > 2 ? cap : file.replace(/\.[^.]+$/, '').replace(/[._]+/g, ' ').trim()) || 'Video';
      const id = `${p.k}-${m.id}`;
      const it = { id, mid: m.id, pk: p.k, src: p.n, t: t.slice(0, 140), file: file || `${id}.mp4`, size, dur, w: va ? va.w : 0, h: va ? va.h : 0, mime: /^video\/[\w.+-]+$/i.test(doc.mimeType || '') ? doc.mimeType : (/\.mkv$/i.test(file || '') ? 'video/x-matroska' : 'video/mp4'), at: (Number(m.date) || 0) * 1000, cap: String(m.message || '').slice(0, 1200) };
      this.reg.set(id, { it, m, p });
      return it;
    },
    // a small picture for the card (Telegram's own preview), loaded a few at a time
    q: [], busy: 0,
    thumb(id) {
      if (this.thumbs.has(id)) return Promise.resolve(this.thumbs.get(id));
      return new Promise((res) => { this.q.push([id, res]); this.pump(); });
    },
    pump() {
      while (this.busy < 3 && this.q.length) {
        const [id, res] = this.q.shift(), r = this.reg.get(id);
        if (!r || !T.client) { res(''); continue; }
        this.busy++;
        const th = arr(r.m.media.document.thumbs).filter((x) => x.className === 'PhotoSize' || x.className === 'PhotoSizeProgressive');
        const big = th.sort((a, b) => (b.w || 0) - (a.w || 0))[0];
        (big ? T.client.downloadMedia(r.m, { thumb: big }) : Promise.resolve(null)).then((buf) => {
          const u = buf && buf.length ? URL.createObjectURL(new Blob([buf], { type: 'image/jpeg' })) : '';
          if (u) this.thumbs.set(id, u); res(u);
        }).catch(() => res('')).finally(() => { this.busy--; this.pump(); });
      }
    },
    // the bytes from start to end (inclusive), at most 1 MB per answer
    async read(id, start, end) {
      const r = this.reg.get(id); if (!r || !T.client) throw new Error('gone');
      const size = r.it.size; if (start >= size) return new Uint8Array(0);
      end = Math.min(end == null ? size - 1 : end, size - 1, start + 2 * this.BS - 1 - (start % this.BS));
      const b0 = Math.floor(start / this.BS), b1 = Math.floor(end / this.BS);
      const parts = []; for (let b = b0; b <= b1; b++) parts.push(await this.block(r, b));
      for (let b = b1 + 1; b <= b1 + 4 && b * this.BS < size; b++) this.block(r, b).catch(() => {}); // read ahead
      const all = parts.length === 1 ? parts[0] : (() => { const u = new Uint8Array(parts.reduce((n, x) => n + x.length, 0)); let o = 0; parts.forEach((x) => { u.set(x, o); o += x.length; }); return u; })();
      return all.subarray(start - b0 * this.BS, end - b0 * this.BS + 1);
    },
    block(r, b) {
      const key = `${r.it.id}:${b}`; const got = this.blocks.get(key);
      if (got) { this.blocks.delete(key); this.blocks.set(key, got); return got; }
      const G = window.MkGram;
      const p = (async () => {
        let tries = 0;
        for (;;) {
          try {
            for await (const chunk of T.client.iterDownload({ file: r.m.media, offset: G.bigInt(b * this.BS), requestSize: this.BS, limit: 1, fileSize: G.bigInt(r.it.size), msgData: [T.peer(r.p), r.m.id] })) return new Uint8Array(chunk);
            return new Uint8Array(0);
          } catch (e) {
            const msg = String(e && (e.errorMessage || e.message) || '');
            // the file's permission ran out: read the message again and carry on
            if (/FILE_REFERENCE/.test(msg) && tries++ < 2) { const m = await T.client.getMessages(T.peer(r.p), { ids: [r.m.id] }).catch(() => []); if (m && m[0] && m[0].media) { r.m = m[0]; continue; } }
            if (/FLOOD_WAIT_(\d+)/.test(msg) && tries++ < 2) { await new Promise((z) => setTimeout(z, Math.min(30, Number(RegExp.$1)) * 1000)); continue; }
            throw e;
          }
        }
      })();
      this.blocks.set(key, p); p.catch(() => this.blocks.delete(key));
      while (this.blocks.size > this.MAXB) this.blocks.delete(this.blocks.keys().next().value);
      return p;
    },
  };

  /* ================= 3. The service worker asks this page for bytes ================= */
  const Bridge = {
    init() {
      if (!('serviceWorker' in navigator)) return;
      navigator.serviceWorker.addEventListener('message', (e) => {
        const d = e.data || {}; if (d.type !== 'mktg:read') return;
        const port = e.ports && e.ports[0]; if (!port) return;
        const r = Media.reg.get(d.id);
        if (!r) { port.postMessage({ ok: false }); return; }
        Media.read(d.id, d.start, d.end).then((u) => {
          const buf = u.buffer.slice(u.byteOffset, u.byteOffset + u.byteLength);
          port.postMessage({ ok: true, buf, total: r.it.size, mime: r.it.mime }, [buf]);
        }).catch(() => port.postMessage({ ok: false }));
      });
    },
    ready: () => !!(navigator.serviceWorker && navigator.serviceWorker.controller),
  };

  /* ================= 4. Playing in MKCinema's player ================= */
  const Pos = {
    all() { return LS.get('pos', {}) || {}; },
    get(id) { return this.all()[id] || null; },
    save(it, t, d) {
      if (!it || !(d > 0)) return; const a = this.all();
      if (t > d - 25 || t < 20) delete a[it.id]; else a[it.id] = { t: Math.round(t), d: Math.round(d), at: Date.now() };
      LS.set('pos', Object.fromEntries(Object.entries(a).sort((x, y) => y[1].at - x[1].at).slice(0, 40)));
    },
  };
  const Play = {
    cur: null,
    async open(it) {
      if (!it || !T.client) return;
      const r = Media.reg.get(it.id); if (!r) return;
      let url = `/tgs/${encodeURIComponent(it.id)}/${encodeURIComponent(it.file.replace(/[^\w.\- ]+/g, '_'))}`;
      if (!Bridge.ready()) {
        // no service worker on this page: load a smaller video whole, or say what helps
        if (it.size > (function () { var m = 0; try { if (localStorage.getItem('mkc:tgBlobOff') !== '1') m = Number(navigator.deviceMemory) || 0; } catch (e) { m = 0; } return m > 0 ? Math.min((IS_TV ? 150 : 400) * 1048576, m * 134217728) : (IS_TV ? 150 : 400) * 1048576; })()) { /* 3.20.1: up to deviceMemory x 128 MB (rollback mkc:tgBlobOff=1) */ toast('Reload MKCinema once, then play this video again', 'info', 4200); return; }
        toast('Loading the whole video first…', 'info', 2600);
        try { const parts = []; for (let o = 0; o < it.size; o += 2 * Media.BS) parts.push(await Media.read(it.id, o, o + 2 * Media.BS - 1)); url = URL.createObjectURL(new Blob(parts, { type: /^video\/[\w.+-]+$/i.test(it.mime || '') ? it.mime : 'video/mp4' })); if (localStorage.getItem('mkc:tgBlobOff') !== '1') { if (this.blobU) URL.revokeObjectURL(this.blobU); this.blobU = url; } /* 3.20.1 */ } catch (e) { toast('Telegram did not send this video', 'err'); return; }
      }
      const pic = Media.thumbs.get(it.id) || '';
      const meta = { id: `tg:${it.id}`, type: 'movie', name: it.t, poster: pic, background: pic, description: it.cap, _tg: true };
      const stream = { name: 'Telegram', title: `${it.file}\n${fmtBytes(it.size)}`, url, _local: true, _tg: it.id, _addon: 'Telegram', behaviorHints: { filename: it.file, videoSize: it.size } };
      ok(() => { stream._tel = Telemetry.parse(stream); stream._tel.source = null; });
      this.cur = it; const p = Pos.get(it.id);
      playStream({ meta, video: null, streams: [stream] }, stream, { startAt: p ? p.t : 0 });
      Usage2('play');
    },
    tick() {
      /* 3.20.1: the video was closed (or another one plays): its cached parts and its whole-file copy are let go */
      if (typeof P !== 'undefined') {
        var off3 = (function (k) { try { return localStorage.getItem(k) === '1'; } catch (e) { return false; } }), gone = !P.stream || !this.cur || P.stream._tg !== this.cur.id;
        if (this.blobU && (!P.stream || P.stream.url !== this.blobU) && !off3('mkc:tgBlobOff')) { try { URL.revokeObjectURL(this.blobU); } catch (e) { /* gone */ } this.blobU = ''; }
        if (this.cur && gone && !off3('mkc:tgFreeOff')) { var pre = this.cur.id + ':'; Media.blocks.forEach(function (v, k) { if (k.indexOf(pre) === 0) Media.blocks.delete(k); }); this.cur = null; return; }
      }
      if (!this.cur || typeof P === 'undefined' || !P.stream || P.stream._tg !== this.cur.id) return;
      const v = typeof video !== 'undefined' ? video : $('#player video'); if (!v) return;
      const t = ok(() => pNow(), v.currentTime), d = ok(() => pDur(), v.duration);
      if (isFinite(d) && d > 0) Pos.save(this.cur, t, d);
    },
    init() { setInterval(() => this.tick(), 5000); },
  };

  /* ================= 5. Sign in ================= */
  const b64u = (u8) => btoa(String.fromCharCode.apply(null, Array.from(u8))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const Sign = {
    tok: 0, step: 'start', msg: '', hint: '',
    stop() { this.tok++; this.step = 'start'; this.msg = ''; },
    async qr(paint) {
      const tok = ++this.tok, G = await T.lib(), A = G.Api;
      let c; try { c = await T.fresh(); } catch (e) { this.fail('Telegram could not be reached. Check your internet and try again.', paint); return; }
      let done = false;
      c.addEventHandler((u) => { if (u && u.className === 'UpdateLoginToken') done = true; });
      while (tok === this.tok && !done) {
        let r;
        try { r = await c.invoke(new A.auth.ExportLoginToken({ apiId: APP.id, apiHash: APP.hash, exceptIds: [] })); } catch (e) { if (/SESSION_PASSWORD_NEEDED/.test(e.errorMessage || '')) return this.pass(paint, tok); this.fail(this.why(e), paint); return; }
        if (r.className === 'auth.LoginTokenSuccess') return this.win(r.authorization.user, paint);
        if (r.className === 'auth.LoginTokenMigrateTo') {
          try { await c._switchDC(r.dcId); const m = await c.invoke(new A.auth.ImportLoginToken({ token: r.token })); if (m.className === 'auth.LoginTokenSuccess') return this.win(m.authorization.user, paint); } catch (e) { if (/SESSION_PASSWORD_NEEDED/.test(e.errorMessage || '')) return this.pass(paint, tok); this.fail(this.why(e), paint); return; }
        }
        if (r.className === 'auth.LoginToken') {
          this.step = 'qr'; paint({ qr: `tg://login?token=${b64u(new Uint8Array(r.token))}` });
          const until = Date.now() + Math.max(10, Math.min(60, Number(r.expires) - Math.floor(Date.now() / 1000) - 2)) * 1000;
          while (tok === this.tok && !done && Date.now() < until) await new Promise((z) => setTimeout(z, 700));
        }
      }
      if (tok !== this.tok) return;
      // scanned: ask once more for the finished sign-in
      try {
        const r = await c.invoke(new A.auth.ExportLoginToken({ apiId: APP.id, apiHash: APP.hash, exceptIds: [] }));
        if (r.className === 'auth.LoginTokenSuccess') return this.win(r.authorization.user, paint);
        if (r.className === 'auth.LoginTokenMigrateTo') { await c._switchDC(r.dcId); const m = await c.invoke(new A.auth.ImportLoginToken({ token: r.token })); if (m.className === 'auth.LoginTokenSuccess') return this.win(m.authorization.user, paint); }
        this.fail('Telegram did not finish signing in. Try again.', paint);
      } catch (e) { if (/SESSION_PASSWORD_NEEDED/.test(e.errorMessage || '')) return this.pass(paint, tok); this.fail(this.why(e), paint); }
    },
    async phone(num, paint) {
      const tok = ++this.tok;
      try { const c = await T.fresh(); const r = await c.sendCode({ apiId: APP.id, apiHash: APP.hash }, num); if (tok !== this.tok) return; this.num = num; this.hash = r.phoneCodeHash; this.step = 'code'; this.viaApp = !!r.isCodeViaApp; paint(); } catch (e) { this.fail(this.why(e), paint); }
    },
    async code(code, paint) {
      const tok = this.tok, A = window.MkGram.Api;
      try { const r = await T.client.invoke(new A.auth.SignIn({ phoneNumber: this.num, phoneCodeHash: this.hash, phoneCode: String(code).replace(/\D/g, '') })); if (tok !== this.tok) return; if (r.className === 'auth.AuthorizationSignUpRequired') { this.fail('This number has no Telegram account yet. Make one in the Telegram app first.', paint); return; } this.win(r.user, paint); } catch (e) { if (/SESSION_PASSWORD_NEEDED/.test(e.errorMessage || '')) return this.pass(paint, tok); this.msg = this.why(e); paint(); }
    },
    async pass(paint, tok) {
      try { const pw = await T.client.invoke(new window.MkGram.Api.account.GetPassword()); this.hint = pw.hint || ''; } catch (e) { this.hint = ''; }
      if (tok !== this.tok) return; this.step = 'pass'; this.msg = ''; paint();
    },
    async password(pw, paint) {
      const tok = this.tok;
      try { const u = await T.client.signInWithPassword({ apiId: APP.id, apiHash: APP.hash }, { password: async () => pw, onError: async () => true }); if (tok === this.tok) this.win(u, paint); } catch (e) { if (tok === this.tok) { this.msg = /PASSWORD_HASH_INVALID|AUTH_USER_CANCEL/.test(String(e.errorMessage || e.message)) ? 'That password is not right.' : this.why(e); paint(); } }
    },
    win(user, paint) { this.step = 'start'; this.msg = ''; T.done(user); Picks.first(); paint(); },
    fail(m, paint) { this.step = 'start'; this.msg = m; paint(); },
    why(e) {
      const m = String(e && (e.errorMessage || e.message) || '');
      if (/PHONE_NUMBER_INVALID/.test(m)) return 'That phone number is not right. Start with + and your country code.';
      if (/PHONE_CODE_INVALID|PHONE_CODE_EMPTY/.test(m)) return 'That code is not right.';
      if (/PHONE_CODE_EXPIRED/.test(m)) return 'That code ran out. Ask for a new one.';
      if (/FLOOD_WAIT/.test(m)) return 'Telegram asks you to wait a while before trying again.';
      if (/API_ID|APP_VERSION/.test(m)) return 'Telegram is not available in MKCinema right now.';
      return 'Telegram could not be reached. Check your internet and try again.';
    },
  };

  /* ================= 6. The chats the person picked ================= */
  const Picks = {
    list() { return arr(LS.get('p', [])); },
    set(l) { LS.set('p', l); },
    has(k) { return this.list().some((p) => p.k === k); },
    toggle(p) { const l = this.list(); const i = l.findIndex((x) => x.k === p.k); if (i >= 0) l.splice(i, 1); else l.push({ k: p.k, n: p.n, kind: p.kind, t: p.t, h: p.h }); this.set(l); },
    first() { if (!this.list().length) this.set([{ k: 'me', n: 'Saved Messages', kind: 'me' }]); },
  };
  const pickName = (p) => (p.kind === 'me' ? 'Saved Messages' : p.n);

  /* ================= 7. Telegram's sponsored posts (required under a channel's videos) ================= */
  const Ads = {
    mem: new Map(),
    async get(p) {
      if (!p || p.kind !== 'channel' || !T.client) return null;
      const m = this.mem.get(p.k); if (m && Date.now() - m.at < 5 * 60e3) return m.v;
      let v = null;
      try { const r = await T.client.invoke(new window.MkGram.Api.messages.GetSponsoredMessages({ peer: T.peer(p) })); v = arr(r && r.messages)[0] || null; } catch (e) { v = null; }
      this.mem.set(p.k, { at: Date.now(), v }); return v;
    },
    html(a) {
      return `<aside class="tg-ad" aria-label="Sponsored"><div class="tg-ad-top"><span class="tg-ad-k">${esc(a.sponsorInfo ? 'Ad' : 'Sponsored')}</span>${a.canReport ? '<button type="button" class="tg-ad-why" data-nav data-tgad="why">What’s this?</button>' : ''}</div>
        <b class="tg-ad-t" translate="no">${esc(a.title || '')}</b><p class="tg-ad-p" translate="no">${esc(a.message || '')}</p>
        ${a.url ? `<button type="button" class="btn btn-ghost btn-sm tg-ad-go" data-nav data-tgad="go"><span translate="no">${esc(a.buttonText || 'Open')}</span></button>` : ''}</aside>`;
    },
    bind(box, a, p) {
      const el = $('.tg-ad', box); if (!el) return;
      const seen = () => { if (el._seen) return; el._seen = true; ok(() => T.client.invoke(new window.MkGram.Api.messages.ViewSponsoredMessage({ peer: T.peer(p), randomId: a.randomId })).catch(() => {})); };
      if ('IntersectionObserver' in window) { const io = new IntersectionObserver((es) => { if (es.some((x) => x.isIntersecting && x.intersectionRatio > .9)) { seen(); io.disconnect(); } }, { threshold: [.9, 1] }); io.observe(el); } else seen();
      const go = $('[data-tgad="go"]', el);
      if (go) go.onclick = () => { ok(() => T.client.invoke(new window.MkGram.Api.messages.ClickSponsoredMessage({ peer: T.peer(p), randomId: a.randomId })).catch(() => {})); if (IS_TV) toast(a.url, 'info', 6000); else window.open(a.url, '_blank', 'noopener'); };
      const why = $('[data-tgad="why"]', el);
      if (why) why.onclick = () => toast('Telegram shows this in public channels. Telegram Premium members don’t see these.', 'info', 5200);
    },
  };

  /* ================= 8. The Telegram page ================= */
  const fmtDur = (s) => (s ? fmtTime(s) : '');
  const TG = {
    page: false, ch: '', picking: false,
    card(it, n) {
      const p = Pos.get(it.id), pct = p && p.d ? Math.min(100, Math.round(p.t / p.d * 100)) : 0;
      return `<button type="button" class="yh-v tg-v" data-nav data-tgv="${n}" aria-label="${esc(it.t)}"><span class="yh-th tg-th" data-tgth="${esc(it.id)}">${it.dur ? `<em class="tg-dur tnum">${fmtDur(it.dur)}</em>` : ''}${pct ? `<span class="yh-bar" style="width:${pct}%"></span>` : ''}</span>
        <b class="yh-t">${esc(it.t)}</b><small class="yh-m"><span translate="no">${esc(it.src || '')}</span>${it.size ? ` · ${esc(fmtBytes(it.size))}` : ''}${it.at ? ` · ${esc(new Date(it.at).toLocaleDateString(appLocale(), { month: 'short', day: 'numeric' }))}` : ''}</small></button>`;
    },
    pics(box) {
      $$('[data-tgth]', box).forEach((el) => {
        if (el._p) return; el._p = true; const id = el.dataset.tgth;
        Media.thumb(id).then((u) => { if (u && el.isConnected) el.insertAdjacentHTML('afterbegin', `<img src="${u}" alt="" decoding="async">`); });
      });
    },
    bindCards(g, list) { $$('[data-tgv]', g).forEach((b) => { b.onclick = () => Play.open(list[Number(b.dataset.tgv)]); }); this.pics(g); },
    head: () => `<div class="yh-head tg-head"><h1 class="yh-h">Telegram</h1><span class="yh-sp"></span>${T.me ? `<span class="tg-who">${esc([T.me.firstName, T.me.lastName].filter(Boolean).join(' ') || T.me.username || '')}</span>` : ''}</div>`,
    async render() {
      const box = $('#tgBody'); if (!box) return;
      const tok = (this.tok = (this.tok || 0) + 1);
      if (!on()) { box.innerHTML = `<div class="yh-empty">${mark()}<p>Telegram is off on this seat.</p><button class="btn btn-prime" type="button" data-nav data-tggo="set"><i data-lucide="settings"></i>Settings › Home</button></div>`; this.bindGo(box); return; }
      if (!APP.id) { box.innerHTML = `<div class="yh-empty">${mark()}<p>Telegram is not available in MKCinema right now.</p></div>`; return; }
      if (!T.client && T.has()) { box.innerHTML = `${this.head()}<div class="yh-load">Connecting to Telegram…</div>`; await T.start(); if (tok !== this.tok) return; }
      if (!T.me) { this.signIn(box); return; }
      if (this.picking) { this.picker(box); return; }
      const picks = Picks.list();
      const chips = `<div class="yh-chips" role="tablist">${[{ k: '', n: 'All chats' }, ...picks].map((p) => `<button type="button" class="yh-ch${p.k ? '' : ' yh-all'}${this.ch === p.k ? ' on' : ''}" data-nav data-tgch="${esc(p.k)}" aria-selected="${this.ch === p.k}">${p.k ? `<span class="yh-av">${p.kind === 'me' ? '<i data-lucide="bookmark"></i>' : esc((String(p.n).match(/[\p{L}\p{N}]/u) || ['•'])[0].toUpperCase())}</span>` : ''}<span${p.k && p.kind !== 'me' ? ' translate="no"' : ''}>${esc(pickName(p))}</span></button>`).join('')}<button type="button" class="yh-ch yh-add" data-nav data-tggo="pick"><i data-lucide="list-checks"></i><span>Choose chats</span></button></div>`;
      const c = picks.find((x) => x.k === this.ch);
      box.innerHTML = `${this.head()}${chips}${c ? '' : '<section class="yh-sec" id="tgKeep" hidden><h2 class="row-title">Keep watching</h2><div class="yh-grid" id="tgKeepG"></div></section>'}<section class="yh-sec">${c ? '' : '<h2 class="row-title">Newest</h2>'}<div class="yh-grid" id="tgGrid"><div class="yh-load">Loading…</div></div></section><div id="tgAd"></div>`;
      icons(); this.bindGo(box);
      $$('[data-tgch]', box).forEach((b) => { b.onclick = () => { this.ch = b.dataset.tgch; this.render().then(() => { const f = $(`[data-tgch="${CSS.escape(this.ch)}"]`, box); if (f && IS_TV && typeof Nav !== 'undefined') Nav.focus(f, true); }); }; });
      if (!picks.length) { $('#tgGrid', box).innerHTML = '<div class="yh-load">Choose which chats show their videos here.</div>'; return; }
      let list = [];
      try { list = c ? await T.videos(c, 60) : (await Promise.all(picks.map((p) => T.videos(p, 24)))).flat().sort((a, b) => b.at - a.at).slice(0, 60); } catch (e) { list = []; }
      if (tok !== this.tok || S.view !== 'tgv') return;
      const g = $('#tgGrid', box);
      g.innerHTML = list.length ? list.map((it, n) => this.card(it, n)).join('') : `<div class="yh-load">${c ? 'No videos in this chat yet.' : 'No videos in your chosen chats yet.'}</div>`;
      this.bindCards(g, list);
      if (!c) {
        const keep = list.filter((it) => { const p = Pos.get(it.id); return p && p.t > 20; }).slice(0, 8);
        if (keep.length) { $('#tgKeep', box).hidden = false; $('#tgKeepG', box).innerHTML = keep.map((it, n) => this.card(it, n)).join(''); this.bindCards($('#tgKeepG', box), keep); }
      }
      if (c && c.kind === 'channel') { const a = await Ads.get(c); if (a && tok === this.tok && $('#tgAd', box)) { $('#tgAd', box).innerHTML = Ads.html(a); Ads.bind(box, a, c); } }
    },
    signIn(box) {
      const paint = (x) => { if (S.view === 'tgv' || $('#setBody .tg-sign')) this.signIn(box); if (x && x.qr) this.qrDraw(box, x.qr); };
      const st = Sign.step, phone = !IS_TV, PHONE = !IS_TV && ok(() => matchMedia('(max-width: 700px)').matches, false);
      const why = `<ul class="tg-why"><li><i data-lucide="list-checks"></i><span>Only the chats and channels you choose show their videos here.</span></li><li><i data-lucide="lock"></i><span>Your sign-in stays on this device. MKCinema’s servers never see it or your chats.</span></li><li><i data-lucide="shield-check"></i><span>MKCinema uses Telegram’s API. Telegram may keep a closer eye on accounts that sign in with other apps.</span></li></ul>`;
      let body = '';
      if (st === 'qr') body = `<div class="tg-qrbox"><div class="tg-qr" id="tgQr"><div class="yh-load">…</div></div><ol class="tg-steps"><li>Open Telegram on your phone</li><li>Go to Settings › Devices › Link Desktop Device</li><li>Point your phone at this code</li></ol></div><div class="tg-acts">${phone ? '<button class="btn btn-ghost" type="button" data-nav data-tgs="phone"><i data-lucide="smartphone"></i>Use phone number instead</button>' : ''}<button class="btn btn-ghost" type="button" data-nav data-tgs="back">Cancel</button></div>`;
      else if (st === 'phone') body = `<label class="tg-f"><span>Your phone number</span><input class="inp" id="tgNum" type="tel" inputmode="tel" autocomplete="tel" placeholder="+1 555 123 4567" data-nav></label><div class="tg-acts"><button class="btn btn-prime" type="button" data-nav data-tgs="send">Send code</button><button class="btn btn-ghost" type="button" data-nav data-tgs="qr"><i data-lucide="qr-code"></i>Use QR code instead</button></div>`;
      else if (st === 'code') body = `<label class="tg-f"><span>${Sign.viaApp ? 'Telegram sent a code to your Telegram app' : 'Telegram sent you a code'}</span><input class="inp" id="tgCode" type="text" inputmode="numeric" autocomplete="one-time-code" maxlength="8" data-nav></label><div class="tg-acts"><button class="btn btn-prime" type="button" data-nav data-tgs="code">Sign in</button><button class="btn btn-ghost" type="button" data-nav data-tgs="back">Cancel</button></div>`;
      else if (st === 'pass') body = `<label class="tg-f"><span>Your Telegram cloud password</span><input class="inp" id="tgPw" type="password" autocomplete="current-password" data-nav>${Sign.hint ? `<small>Hint: <span translate="no">${esc(Sign.hint)}</span></small>` : ''}</label><div class="tg-acts"><button class="btn btn-prime" type="button" data-nav data-tgs="pw">Sign in</button><button class="btn btn-ghost" type="button" data-nav data-tgs="back">Cancel</button></div>`;
      else if (PHONE) body = `<div class="tg-acts"><button class="btn btn-prime" type="button" data-nav data-tgs="phone"><i data-lucide="smartphone"></i>Sign in with your phone number</button><button class="btn btn-ghost" type="button" data-nav data-tgs="qr"><i data-lucide="qr-code"></i>Use a QR code</button></div>`;
      else body = `<div class="tg-acts"><button class="btn btn-prime" type="button" data-nav data-tgs="qr"><i data-lucide="qr-code"></i>Connect with a QR code</button>${phone ? '<button class="btn btn-ghost" type="button" data-nav data-tgs="phone"><i data-lucide="smartphone"></i>Use phone number</button>' : ''}</div>`;
      box.innerHTML = `<div class="tg-sign">${mark()}<h2 class="tg-h">Watch videos from your Telegram</h2>${why}${Sign.msg ? `<p class="tg-err" role="alert">${esc(Sign.msg)}</p>` : ''}${body}</div>`;
      icons();
      const q = (s) => $(s, box);
      $$('[data-tgs]', box).forEach((b) => { b.onclick = () => {
        const k = b.dataset.tgs; Sign.msg = '';
        if (k === 'qr') { Sign.step = 'qr'; paint(); Sign.qr(paint); }
        if (k === 'phone') { Sign.tok++; Sign.step = 'phone'; paint(); }
        if (k === 'back') { Sign.stop(); T.drop(); paint(); }
        if (k === 'send') { const v = (q('#tgNum').value || '').replace(/[^\d+]/g, ''); if (v.length < 7) { Sign.msg = 'Type your full number, starting with + and your country code.'; paint(); return; } b.disabled = true; Sign.phone(v.startsWith('+') ? v : `+${v}`, paint); }
        if (k === 'code') { b.disabled = true; Sign.code(q('#tgCode').value || '', paint); }
        if (k === 'pw') { b.disabled = true; Sign.password(q('#tgPw').value || '', paint); }
      }; });
      [['#tgNum', 'send'], ['#tgCode', 'code'], ['#tgPw', 'pw']].forEach(([s, k]) => { const i = q(s); if (i) { i.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); const b = q(`[data-tgs="${k}"]`); if (b) b.click(); } }; if (!IS_TV) setTimeout(() => ok(() => i.focus({ preventScroll: true })), 60); } });
      if (IS_TV && typeof Nav !== 'undefined') setTimeout(() => { const f = q('[data-tgs]'); if (f && f.isConnected) Nav.focus(f, true); }, 60);
      if (T.me && S.view === 'tgv') this.render();
    },
    qrDraw(box, link) { const el = $('#tgQr', box) || $('#tgQr'); if (el) el.innerHTML = ok(() => QR.svg(link, { level: 'L', margin: 2 }), ''); },
    async picker(box) {
      ok(() => scrollTo({ top: 0 }));
      box.innerHTML = `${this.head()}<div class="tg-pick"><h2 class="row-title">Choose chats</h2><p class="tg-note">Videos from the chats you turn on show on this page${CFG.tgRow ? ' and on your Home' : ''}. Nothing else is read.</p><input class="inp tg-find" id="tgFind" type="search" placeholder="Find one of your chats" data-nav${IS_TV ? ' hidden' : ''}><div class="tg-plist" id="tgPl"><div class="yh-load">Loading your chats…</div></div><div class="tg-acts"><button class="btn btn-prime" type="button" data-nav data-tggo="pickdone"><i data-lucide="check"></i>Done</button></div></div>`;
      icons(); this.bindGo(box);
      let ds = []; try { ds = await T.dialogs(); } catch (e) { ds = []; }
      const pl = $('#tgPl', box); if (!pl) return;
      const kindName = { me: 'Your own saved videos', channel: 'Channel', group: 'Group', user: 'Private chat' };
      const draw = (f) => {
        const l = ds.filter((d) => !f || pickName(d).toLowerCase().includes(f));
        pl.innerHTML = l.map((d, n) => `<button type="button" class="tg-prow" role="switch" data-nav data-tgp="${ds.indexOf(d)}" aria-checked="${Picks.has(d.k)}"><span class="yh-av">${d.kind === 'me' ? '<i data-lucide="bookmark"></i>' : esc((String(d.n).match(/[\p{L}\p{N}]/u) || ['•'])[0].toUpperCase())}</span><span class="tg-pn"><b${d.kind === 'me' ? '' : ' translate="no"'}>${esc(pickName(d))}</b><small>${kindName[d.kind] || ''}</small></span><span class="switch${Picks.has(d.k) ? ' on' : ''}" aria-hidden="true"></span></button>`).join('') || '<div class="yh-load">No chats with that name.</div>';
        icons();
        $$('[data-tgp]', pl).forEach((b) => { b.onclick = () => { const d = ds[Number(b.dataset.tgp)]; Picks.toggle(d); const v = Picks.has(d.k); b.setAttribute('aria-checked', String(v)); $('.switch', b).classList.toggle('on', v); Row.reset(); }; });
      };
      draw('');
      const fi = $('#tgFind', box); if (fi) fi.oninput = () => draw(fi.value.trim().toLowerCase());
      if (IS_TV && typeof Nav !== 'undefined') setTimeout(() => { const f = $('[data-tgp]', box); if (f) Nav.focus(f, true); }, 60);
    },
    bindGo(box) {
      $$('[data-tggo]', box).forEach((b) => { b.onclick = () => {
        const k = b.dataset.tggo;
        if (k === 'set') openSettings('home');
        if (k === 'pick') { this.picking = true; this.render(); }
        if (k === 'pickdone') { this.picking = false; this.ch = ''; this.render(); }
      }; });
    },
    tab() {
      const show = on() && !!APP.id;
      const t = $('#tabs .tab[data-view="tgv"]'); if (t) t.hidden = !show;
      const m = $('#mtabs [data-view="tgv"]'); if (m) m.hidden = !show;
      if (t && t._was !== t.hidden) { t._was = t.hidden; ok(() => window.MKRail && MKRail.build(true)); }
    },
    init() {
      if (!$('#view-tgv')) { const after = $('#view-yth') || $('#view-home'); if (!after) return; after.insertAdjacentHTML('afterend', '<section class="view" id="view-tgv" aria-label="Telegram"><div id="tgBody"></div></section>'); }
      const lt = $('#tabs .tab[data-view="yth"]') || $('#tabs .tab[data-view="tv"]') || $('#tabs .tab[data-view="home"]');
      if (lt && !$('#tabs .tab[data-view="tgv"]')) {
        lt.insertAdjacentHTML('afterend', '<button class="tab" data-view="tgv" data-nav type="button" title="Telegram"><i data-lucide="send"></i><span class="lbl">Telegram</span></button>');
        $('#tabs .tab[data-view="tgv"]').addEventListener('click', () => go('tgv'));
      }
      const g0 = go; go = function (view) { if (view === 'tgv' && !on()) { openSettings('home'); return; } const r = g0.apply(this, arguments); TG.page = view === 'tgv'; if (view === 'tgv') TG.render(); else if (Sign.step === 'qr') { Sign.stop(); if (!(function (k) { try { return localStorage.getItem(k) === '1'; } catch (e) { return false; } })('mkc:tgSignFreeOff')) Promise.resolve(Sign.qrP).then(function () { if (!TG.page && !T.me && T.client) T.drop(); }); /* 3.20.1 */ } return r; };
      if (typeof COMMANDS !== 'undefined') COMMANDS.push({ label: 'Telegram: videos from your chats', icon: 'send', run: () => go('tgv') });
      ok(() => { if (typeof Miko !== 'undefined' && Array.isArray(Miko.VIEWS)) Miko.VIEWS.splice(1, 0, [/^(telegram|my telegram|telegram videos)$/, 'tgv', 'Telegram']); });
      if (/^#tgv$/.test(location.hash) && on()) setTimeout(() => go('tgv'), 0);
      this.tab(); icons();
      const R = window.MKRail;
      if (R && !R._tg) {
        R._tg = true; const t0 = R.tabs.bind(R), m0 = R.main.bind(R);
        R.tabs = function () { const l = t0(); const y = $('#tabs .tab[data-view="tgv"]'); if (y && !y.hidden && !l.includes(y)) { let at = l.findIndex((t) => t.dataset.view === 'yth'); if (at < 0) at = l.findIndex((t) => t.dataset.view === 'tv'); l.splice(at < 0 ? l.length : at + 1, 0, y); } return l; };
        R.main = function () { return m0().replace(/(data-k="view:tgv"[^>]*>)<i data-lucide="circle" aria-hidden="true"><\/i>/, `$1${TGI}`); };
        ok(() => R.build(true));
      }
    },
  };

  /* ================= 9. A row on Home ================= */
  const Row = {
    seen: new WeakSet(),
    reset() { const rows = $('#homeRows'); if (rows) $$('section[data-rk="tg"]', rows).forEach((x) => x.remove()); this.seen = new WeakSet(); this.mem = null; },
    check() {
      const rows = $('#homeRows'), f = rows && rows.firstElementChild; if (!f || this.seen.has(f)) return;
      if (!(on() && CFG.tgRow && APP.id && T.has() && Picks.list().length)) return;
      this.seen.add(f); this.paint().catch(() => {});
    },
    mem: null,
    async list() {
      if (this.mem && Date.now() - this.mem.at < 120e3) return this.mem.v;
      if (!(await T.start())) return [];
      let v = []; try { v = (await Promise.all(Picks.list().map((p) => T.videos(p, 12)))).flat().sort((a, b) => b.at - a.at).slice(0, 15); } catch (e) { v = []; }
      this.mem = { at: Date.now(), v }; return v;
    },
    // the row is made only once its videos are in (Home may redraw its rows while Telegram answers)
    async paint() {
      const list = await this.list(); const rows = $('#homeRows');
      if (!rows || !list.length || $('section[data-rk="tg"]', rows) || !(on() && CFG.tgRow)) return;
      const sec = rowShell('From your Telegram', ''); sec.dataset.rk = 'tg'; sec.classList.add('tg-row');
      const after = $('section.yh-row', rows) ? [...rows.querySelectorAll(':scope > section.yh-row')].pop() : $('#ytRow', rows);
      if (after && after.parentNode === rows) after.after(sec); else rows.appendChild(sec);
      // far rows are filled when they come near the screen (HomeLazy): clicks are caught on the row, pictures follow the cards
      sec.addEventListener('click', (e) => { const b = e.target.closest && e.target.closest('[data-tgv]'); if (b && sec.contains(b)) Play.open(list[Number(b.dataset.tgv)]); });
      const rail = $('.rail', sec); if (rail && 'MutationObserver' in window) new MutationObserver(() => TG.pics(sec)).observe(rail, { childList: true });
      fillRail(sec, list.map((it, n) => TG.card(it, n).replace('class="yh-v tg-v"', 'class="yh-v tg-v tg-rc"')).join(''));
      TG.pics(sec);
    },
    init() { setInterval(() => { if (typeof S !== 'undefined' && S.view === 'home') this.check(); }, 1500); },
  };

  /* ================= 10. The switch: welcome question and Settings › Home ================= */
  const Switch = {
    item: ['tgOn', 'telegram', 'Telegram', 'Videos from the Telegram chats you choose, in MKCinema’s player.'],
    ask() {
      const A = window.MkCreatorsAsk; if (!A || A._tg) return; A._tg = true;
      const h0 = A.html.bind(A);
      A.html = () => h0().replace('All three stay off unless you turn them on.', 'They all stay off unless you turn them on.').replace('</div><p class="pc-foot">', `${this.tile()}</div><p class="pc-foot">`);
    },
    tile(attr = 'data-yhk') { return `<button type="button" class="yh-tile" role="switch" data-nav ${attr}="tgOn" aria-checked="${!!CFG.tgOn}" aria-label="Telegram"><span class="yh-logo yh-logo-telegram">${mark()}</span><small>${this.item[3]}</small><span class="switch${CFG.tgOn ? ' on' : ''}" aria-hidden="true"></span></button>`; },
    rows() {
      const has = on() && APP.id;
      return [
        { group: 'Telegram' },
        { key: 'tgBox', html: () => `<div class="yh-set">${this.tile('data-tgk')}</div>` },
        ...(has ? [
          T.has()
            ? { key: 'tgAcct', label: 'Your Telegram', help: T.me ? `Signed in as ${[T.me.firstName, T.me.lastName].filter(Boolean).join(' ') || T.me.username || ''} on this device only.` : 'Signed in on this device only.', type: 'button', text: 'Sign out', icon: 'log-out', run: () => { T.signOut().then(() => { Row.reset(); renderSettingsBody(); if (S.view === 'tgv') TG.render(); }); } }
            : { key: 'tgAcct', label: 'Your Telegram', help: 'Sign in with a QR code from Telegram on your phone. Your sign-in stays on this device.', type: 'button', text: 'Connect', icon: 'qr-code', run: () => { closeLayer('settings'); go('tgv'); } },
          { key: 'tgChats', label: 'Chats shown', help: Picks.list().length === 1 ? '1 chat shows its videos.' : `${Picks.list().length} chats show their videos.`, type: 'button', text: 'Choose chats', icon: 'list-checks', run: () => { closeLayer('settings'); TG.picking = true; go('tgv'); } },
          { key: 'tgRow', label: 'Telegram row on Home', help: 'The newest videos from your chosen chats, among your film and series rows.', type: 'toggle' },
        ] : []),
      ];
    },
    bind() {
      const b = $('#setBody'); if (!b) return;
      $$('[data-tgk]', b).forEach((t) => { t.onclick = () => { setCfg('tgOn', !CFG.tgOn); ok(() => Account.schedule()); renderSettingsBody(); }; });
    },
    init() {
      this.ask();
      scAddRows('home', 'ytChansBtn', () => this.rows());
      const home = SECTIONS.find((s) => s.id === 'home');
      if (home) { const b0 = home.bind; home.bind = () => { if (b0) b0(); this.bind(); }; }
      if (typeof SetTidy !== 'undefined' && SetTidy.PLAN && SetTidy.PLAN.home && !SetTidy.PLAN.home.some(([n]) => n === 'Telegram')) {
        const i = SetTidy.PLAN.home.findIndex(([n]) => n === 'YouTube, Twitch and Kick');
        SetTidy.PLAN.home.splice(i < 0 ? 1 : i + 1, 0, ['Telegram', ['tgBox', 'tgAcct', 'tgChats', 'tgRow']]);
      }
      if (typeof CFG_HOOKS !== 'undefined') CFG_HOOKS.push((key) => {
        if (/^(tgOn|tgRow)$/.test(key)) { TG.tab(); Row.reset(); Row.check(); if (S.view === 'tgv') TG.render(); if (key === 'tgOn') Usage2(CFG.tgOn ? 'on' : 'off'); }
      });
      if (typeof COMMANDS !== 'undefined') COMMANDS.push({ label: 'Telegram on Home', icon: 'send', run: () => openSettings('home') });
    },
  };

  (function () { var q0 = Sign.qr; Sign.qr = function () { var r = q0.apply(Sign, arguments); Sign.qrP = r; return r; }; })(); /* 3.20.1: the QR loop's promise, so leaving the page can close the connection after it */
  ok(() => Switch.init()); ok(() => Bridge.init()); ok(() => TG.init()); ok(() => Row.init()); ok(() => Play.init());
  // seats can differ: the tab follows the seat, and another seat's Telegram is never shown
  setInterval(() => ok(() => { TG.tab(); if (T.seatAt && T.seatAt !== seat()) { T.drop(); Row.reset(); } }), 2000);
  window.MkTelegram = { T, Media, Play, Picks, Sign, TG, Row, Ads, Pos, APP };
})();
