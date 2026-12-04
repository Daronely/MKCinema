
(() => {
  const off = (() => { try { return localStorage.getItem('mkc:ls2Off') === '1'; } catch (e) { return false; } })();
  const safe = (fn) => { try { return fn(); } catch (e) { return undefined; } };
  const cnt = (k, max) => safe(() => Health.add(k, max));
  window.MkLs2 = { on: () => !off };
  if (off) return;
  /* the guide reader that runs off the screen's thread: the same scans as Channels.parseXMLTV (kept in step by hand) */
  function epgWorker() {
  const look = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[\s\-_.:|/\\()[\]{}'"!?,+*&]+/g, ' ').trim();
  const NUM = { one: '1', two: '2', three: '3', four: '4', five: '5', six: '6', seven: '7', eight: '8', nine: '9', ten: '10' };
  const KEEP = /[^0-9a-zÀ-ɏͰ-ϿЀ-ӿ֐-׿؀-ۿऀ-෿฀-๿ᄀ-ᇿ぀-ヿ㐀-鿿가-힯]+/g;
  const PLUS1 = /\+\s*1(?!\d)/;
  // "UK: BBC One HD", "BBC 1 FHD", "[UK] BBC ONE (Backup)" all give "bbc1"; a "+1" channel keeps its own key
  const chKey = (n) => {
    let s = String(n || '');
    try { s = s.normalize('NFKC'); } catch (e) { /* old engines */ }
    s = s.replace(/^\s*(?:\|[A-Z]{2,3}\||\[[A-Z]{2,3}\]|[A-Z]{2,3}\s*[:|]|[A-Z]{2,3}\s+-)\s*/, '');
    s = s.replace(/\([^)]*\)|\[[^\]]*\]|\{[^}]*\}/g, ' ').replace(/\bVIP\b/gi, ' ').replace(/[☀-➿⬀-⯿]/g, ' ');
    const plus = PLUS1.test(s); s = s.replace(new RegExp(PLUS1.source, 'g'), ' ');
    for (let i = 0; i < 4; i++) s = s.replace(/(?:^|[\s\-|]+)(?:UHD|4K|FHD|HD|SD|HEVC|H\.?26[45]|RAW|\d{2,3}\s?FPS|\d{3,4}[PI]|ᴴᴰ|ᵁᴴᴰ)[\s\-|]*$/i, '');
    const w = s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().split(KEEP).filter(Boolean).map((x) => NUM[x] || x).join('');
    return w ? w + (plus ? '+1' : '') : '';
  };
  const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
  const unx = (s) => String(s || '').replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (m, e) => {
    if (e[0] === '#') { const n = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10); return n > 0 && n < 0x110000 ? String.fromCodePoint(n) : m; }
    if (ENT[e.toLowerCase()] != null) return ENT[e.toLowerCase()];
    return m;   // other named entities: put right on the page (no document here)
  }).trim();
  const xtime = (s) => {
    const x = String(s || '').match(/^\s*(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})?\s*(?:([+-])(\d{2}):?(\d{2}))?/); if (!x) return NaN;
    const off = x[7] ? (x[7] === '-' ? -1 : 1) * (Number(x[8]) * 60 + Number(x[9])) : 0;
    return Date.UTC(+x[1], +x[2] - 1, +x[3], +x[4], +x[5], +(x[6] || 0)) - off * 60000;
  };
    const R = (s, re) => (s.match(re) || [])[1];
    self.onmessage = (ev) => {
      const { text, lo, hi, names } = ev.data; let out;
      try {
        const nk = (names || []).map((n) => [look(n), chKey(n)]);
        const ch = [], chRe = /<channel\b[^>]*\bid\s*=\s*["']([^"']+)["'][^>]*>([\s\S]*?)<\/channel>/g; let m;
        while ((m = chRe.exec(text))) {
          const ns = [], dnRe = /<display-name[^>]*>([\s\S]*?)<\/display-name>/g; let n;
          while ((n = dnRe.exec(m[2]))) { const dn = unx(n[1]); if (dn) ns.push([look(dn), chKey(dn)]); }
          ch.push([m[1].trim().toLowerCase(), ns]);
        }
        const pg = [], pRe = /<programme\b([^>]*)>([\s\S]*?)<\/programme>/g;
        while ((m = pRe.exec(text))) {
          const a = m[1], b = m[2], s0 = xtime(R(a, /\bstart\s*=\s*["']([^"']+)["']/)), e0 = xtime(R(a, /\bstop\s*=\s*["']([^"']+)["']/));
          if (!(e0 > s0) || !(e0 > lo && s0 < hi)) continue;
          const cid = (R(a, /\bchannel\s*=\s*["']([^"']+)["']/) || '').trim().toLowerCase();
          const nw = /<new\s*\/?>/.test(b) ? true : b.indexOf('previously-shown') >= 0 ? false : null;
          pg.push([cid, s0, e0, unx(R(b, /<title[^>]*>([\s\S]*?)<\/title>/)) || 'Programme', unx(R(b, /<desc[^>]*>([\s\S]*?)<\/desc>/)).slice(0, 300), unx(R(b, /<sub-title[^>]*>([\s\S]*?)<\/sub-title>/)).slice(0, 120), nw]);
        }
        out = { ok: true, ch, pg, nk };
      } catch (e) { out = { ok: false, why: String(e && e.message || e) }; }
      postMessage(out);
    };
  }

  /* the TV guide is read off the screen's thread: a big guide no longer freezes the remote while it arrives. The worker
     only scans; matching to your channels stays in Channels.parseXMLTV (it takes the scan in place of the text). */
  let wUrl = null;
  const fixEnt = (s) => (s && s.indexOf('&') >= 0 && /&\w+;/.test(s) ? safe(() => { const t = fixEnt.ta || (fixEnt.ta = document.createElement('textarea')); t.innerHTML = s; return t.value; }) || s : s);
  safe(() => {
    if (typeof Worker === 'undefined' || typeof Channels !== 'object') return;
    Channels.scanXMLTV = function (text, chans) {
      if (typeof text !== 'string' || text.length < 150000) return text;
      return new Promise((res) => {
        let w, done = false;
        const end = (v, bad) => { if (done) return; done = true; clearTimeout(cap); safe(() => w.terminate()); if (bad) cnt(`note:epg_worker:${bad}`, 5); res(v); };
        const cap = setTimeout(() => end(text, 'slow'), 60000);
        try {
          if (!wUrl) wUrl = URL.createObjectURL(new Blob([`(${epgWorker.toString()})()`], { type: 'text/javascript' }));
          w = new Worker(wUrl);
        } catch (e) { return end(text, 'blocked'); }
        w.onmessage = (e) => {
          const d = e.data;
          if (!d || !d.ok) return end(text, 'failed');
          for (const p of d.pg) { p[3] = fixEnt(p[3]); p[4] = fixEnt(p[4]); p[5] = fixEnt(p[5]); }
          // (the guide is matched on the playlist's own name, the one sent)
          safe(() => d.nk.forEach((x, i) => { if (cs[i] && x) cs[i]._xk = [nm[i], x[0], x[1]]; }));
          d.mkScan = 1; end(d);
        };
        w.onerror = (e) => { safe(() => e.preventDefault()); end(text, 'failed'); };
        // every channel's name (and its playlist name when renamed): cleaned up in the worker too
        const cs = [], nm = [];
        safe(() => (Array.isArray(chans) ? chans : []).forEach((c) => { const n = c._on != null ? c._on : c.name; if (n && !(c._xk && c._xk[0] === n)) { cs.push(c); nm.push(String(n)); } }));
        const now = Date.now();
        w.postMessage({ text, lo: now - 33 * 3600e3, hi: now + 57 * 3600e3, names: nm });
      });
    };
  });

  /* the guide arriving: its rows are redrawn in a task of their own, after the reading (the two used to run as one long freeze) */
  safe(() => {
    const bg = Channels.bgGuide; if (typeof bg !== 'function') return;
    Channels.bgGuide = function () { const a = arguments; setTimeout(() => safe(() => bg.apply(this, a)), 0); };
  });

  /* sports: "watch on your channel" matched every game against every channel with fresh text clean-ups each time
     (1.4 s on a TV with 20,000 channels): each channel's cleaned name is kept */
  safe(() => {
    const H = MKLiveHub; if (!H || typeof H.channelFor !== 'function') return;
    const nm = (c) => { if (c._lhN !== c.name) { c._lhN = c.name; c._lhK = H.norm(c.name); } return c._lhK; };
    H.channelFor = function (g) {
      try {
        if (typeof Channels === 'undefined' || !Channels.all) return null;
        const all = Channels.all(); if (!all || !all.length) return null;
        for (const n of g.nets) { const k = this.norm(n); if (!k) continue; const ch = all.find((c) => { const m = nm(c); return m === k || m.startsWith(k + ' '); }); if (ch) return { ch, net: n }; }
      } catch (e) { /* no playlists */ }
      return null;
    };
  });

  /* switching channels: the channel you leave stops fetching at the first press (it used to run on through the short
     pause that lets a run of presses settle), so a 1-screen TV service frees the screen sooner */
  let zt = 0;
  addEventListener('keydown', (e) => safe(() => {
    const pl = document.getElementById('player'); if (!pl || pl.hidden || !P.hls || !P.ctx || !P.ctx.meta || !P.ctx.meta._iptv) return;
    const t = e.target, tag = (t && t.tagName) || ''; if (/INPUT|TEXTAREA|SELECT/.test(tag)) return;
    const k = e.key, kc = e.keyCode, hid = (id) => { const x = document.getElementById(id); return !x || x.hidden; };
    let ch = { ChannelUp: 1, PageUp: 1, ChannelDown: -1, PageDown: -1 }[k] || (kc === 427 || kc === 428 ? 1 : 0);
    if (!ch && IS_TV && (k === 'ArrowUp' || k === 'ArrowDown')) {
      const hud = document.getElementById('hud'), idle = !hud || hud.classList.contains('idle');
      const drawer = pl.querySelector('.drawer.open') || !hid('dspPop') || !hid('subMenu') || !hid('optMenu') || !hid('pMsg');
      if (idle && !drawer) ch = 1;
    }
    if (!ch) return;
    const h = P.hls, s = P.stream; h.stopLoad();
    clearTimeout(zt); zt = setTimeout(() => { if (P.hls === h && P.stream === s) safe(() => h.startLoad()); }, 1500);
  }), true);
})();
