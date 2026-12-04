/* 3.12.4 remote sweep (TV side). The phone remote now sees what the TV shows and can reach it:
   - the film's sound and subtitle lists (pick one from the phone), Skip intro / recap / ending, the next-episode card,
     a live channel (channel up/down instead of seeking), and the name of any panel open on the TV (Split Screen, guide...).
   - a phone that comes back after its screen was off is not announced again ("Your phone is connected" toast) or counted
     as a new connection; only a phone the TV has not heard from for 30 min is.
   Rollback on one TV: localStorage mkc:rsOff = 1. */
(() => {
  try { if (localStorage.getItem('mkc:rsOff') === '1' || typeof Remote === 'undefined') return; } catch (e) { return; }
  const vis = (el) => !!el && !el.hidden && el.offsetParent !== null;
  const tr = (s) => { try { return typeof I18N !== 'undefined' && I18N.map ? I18N.t(s) : s; } catch (e) { return s; } };
  const live = () => { try { const c = P.ctx || {}; return !!(c.live || c.isLive || (c.meta && (c.meta._iptv || c.meta.type === 'tv')) || (P.stream && !isFinite(pDur()))); } catch (e) { return false; } };
  const chans = () => { try { return !!((P.ctx && P.ctx.meta && P.ctx.meta._iptv) || (typeof MkChan !== 'undefined' && MkChan.on)); } catch (e) { return false; } };
  /* the name of the panel on top, for panels the TV adds later (Split Screen, wallpapers, profiles...) */
  const topLayer = () => {
    const ls = Array.from(document.querySelectorAll('.layer-ov')).filter((el) => !el.hidden && el.id !== 'castLayer');
    for (let i = ls.length - 1; i >= 0; i--) { const d = ls[i].querySelector('[role="dialog"][aria-label]') || ls[i]; const l = d.getAttribute('aria-label'); if (l) return l; }
    return '';
  };
  const audio = () => {
    try {
      if (typeof AvTracks === 'undefined') return [];
      const r = AvTracks.list(); if (!r || !r.rows || r.how === 'none') return [];
      return r.rows.filter((t) => t.i >= 0 || r.how === 'al').slice(0, 16).map((t) => ({ i: t.i, l: String(t.label || '').slice(0, 60), on: !!t.on, h: r.how, x: r.how === 'one' ? 1 : 0 }));
    } catch (e) { return []; }
  };
  const subs = () => {
    try {
      if (!P.subs || !P.subs.length) return [];
      const order = typeof SubRank !== 'undefined' ? SubRank.order(P.subs) : P.subs.map((s, i) => [s, i]);
      const seen = {}, out = [];
      for (const [s, i] of order) {
        const l = typeof subLabel === 'function' ? subLabel(s) : String(s.lang || s.label || `Subtitles ${i + 1}`);
        if (seen[l] && i !== P.curSub) continue; seen[l] = 1;
        out.push({ i, l: String(l).slice(0, 60), on: P.curSub === i });
        if (out.length >= 14) break;
      }
      if (P.curSub >= 0 && !out.some((x) => x.on) && P.subs[P.curSub]) out.unshift({ i: P.curSub, l: String(typeof subLabel === 'function' ? subLabel(P.subs[P.curSub]) : 'Subtitles').slice(0, 60), on: true });
      return out;
    } catch (e) { return []; }
  };
  const skipNow = () => {
    try {
      if (typeof Skip === 'undefined' || !Skip.m || !Skip.cur || !Skip.m[Skip.cur]) return '';
      const t = pNow(), seg = Skip.m[Skip.cur]; if (!(t >= seg[0] && t < seg[1] - 1)) return '';
      return tr({ recap: 'Skip recap', intro: 'Skip intro', ed: 'Skip ending' }[Skip.cur] || 'Skip intro');
    } catch (e) { return ''; }
  };
  const nextUp = () => {
    const box = document.getElementById('upNext'); if (!vis(box)) return null;
    const b = box.querySelector('b:not(.tnum)'), sec = box.querySelector('#unSec');
    return { t: b ? b.textContent.trim().slice(0, 80) : '', s: sec ? Number(sec.textContent) || 0 : 0 };
  };
  const st0 = Remote.state.bind(Remote);
  Remote.state = function () {
    const s = st0();
    try {
      if (Array.isArray(s.caps)) ['av', 'skip', 'nx', 'ch', 'rq'].forEach((c) => { if (!s.caps.includes(c)) s.caps.push(c); });
      if (s.v === 'player') {
        s.av = { a: audio(), s: subs() };
        const k = skipNow(); if (k) s.skip = k;
        const n = nextUp(); if (n) s.next = n;
        if (live()) { s.live = 1; s.dur = 0; }
        if (chans()) s.ch = 1;
      } else {
        const L = topLayer(), w = s.where;
        const guide = document.getElementById('epg');
        if (L && L !== w && !['Phone'].includes(L)) s.where = L;
        else if (S.view === 'tv' && guide && document.activeElement && guide.contains(document.activeElement)) s.where = 'TV guide';
        if (s.title === w) s.title = s.where;
        s.where = tr(s.where); if (s.title === w || s.title === s.where) s.title = s.where;
      }
    } catch (e) { /* the old state still goes out */ }
    return s;
  };
  const cmd0 = Remote.cmd.bind(Remote);
  Remote.cmd = function (c, v) {
    const playing = !$('#player').hidden;
    try {
      switch (c) {
        case 'aud': if (playing && v && typeof AvTracks !== 'undefined') { const h = String(v.h || ''), i = Number(v.i); if (/^(hls|media|al)$/.test(h) && isFinite(i)) AvTracks.pick(h, i); } return undefined;
        case 'sub': if (playing && typeof selectSub === 'function') { const i = Number(v); if (isFinite(i) && i >= -1 && (i === -1 || (P.subs && P.subs[i]))) { selectSub(i); if (i < 0) toast(tr('Subtitles off'), 'info', 1400); } } return undefined;
        case 'skip': if (playing && typeof Skip !== 'undefined' && skipNow()) Skip.go(); return undefined;
        case 'nextep': if (playing) { const b = document.getElementById('unPlay'); if (b && vis(document.getElementById('upNext'))) b.click(); else if (typeof playNext === 'function') playNext(); } return undefined;
        case 'nextno': { const b = document.getElementById('unCancel'); if (b && vis(document.getElementById('upNext'))) b.click(); return undefined; }
        case 'ch': if (playing) Remote.press(Number(v) < 0 ? 'ChannelDown' : 'ChannelUp'); return undefined;
        default: return cmd0(c, v);
      }
    } finally { if (/^(aud|sub|skip|nextep|nextno|ch)$/.test(c)) setTimeout(() => Remote.push(true), 250); }
  };
  /* a phone that went quiet (screen off) and comes back is the same phone, not a new one */
  const back = new Map();
  const on0 = Remote.onMsg.bind(Remote);
  Remote.onMsg = function (m) {
    try {
      const id = m && m._from;
      if (id) {
        if (m.t === 'bye') back.delete(id);
        else {
          const was = back.get(id), now = Date.now();
          if (!Remote.peers.has(id) && was && now - was.at < 1800000) Remote.peers.set(id, { name: was.name, at: now, v: was.v || 0 });
          const p = Remote.peers.get(id); back.set(id, { at: now, name: (p && p.name) || String(m.name || 'Phone').slice(0, 30), v: Number(m.v) || (p && p.v) || 0 });
          if (back.size > 40) back.delete(back.keys().next().value);
        }
      }
    } catch (e) { /* as before */ }
    return on0(m);
  };
})();