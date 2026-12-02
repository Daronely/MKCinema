'use strict';
/* 3.8.5 live bar */
/* 3.8.5 live bar: while a live channel plays, Split Screen and Preview wall sit on the player's bar (next to
   Audio & subtitles), one press away instead of under Share. Split Screen keeps the channel playing as screen 1; the preview wall
   opens with this channel first and live. Films and episodes keep Split Screen under Share as before. */
(() => {
  if (typeof Split !== 'object' || !Split.openWall || typeof playStream !== 'function') return;
  const host = document.getElementById('pRec'); if (!host) return;
  host.insertAdjacentHTML('afterend', '<button class="ibtn mk-lvb" id="pLvSplit" type="button" title="Split Screen" aria-label="Split Screen" hidden><i data-lucide="layout-grid"></i></button><button class="ibtn mk-lvb" id="pLvWall" type="button" title="Preview wall" aria-label="Preview wall" hidden><i data-lucide="grid"></i></button>');
  const live = () => { const m = P.ctx && P.ctx.meta; return m && m._iptv && m._iptv.url ? m._iptv : null; };
  // the player's bar (3.3 look) parks top-bar buttons it doesn't know: these go in its main row, before Settings
  const place = () => {
    const main = document.getElementById('rxMain'); if (!main) return;
    const at = document.getElementById('rxVol') || document.getElementById('pOpts');
    ['pLvSplit', 'pLvWall'].forEach((id) => { const b = document.getElementById(id); if (b && b.parentNode !== main) { if (at && at.parentNode === main) main.insertBefore(b, at); else main.appendChild(b); } });
  };
  const paint = () => { place(); const on = !!live() && !(typeof PartyGuest !== 'undefined' && PartyGuest.relaying && PartyGuest.relaying()); ['pLvSplit', 'pLvWall'].forEach((id) => { const b = document.getElementById(id); if (b) b.hidden = !on; }); };
  document.getElementById('pLvSplit').addEventListener('click', () => { Usage.add('feat', 'split:bar'); Split.fromPlayer(); });
  document.getElementById('pLvWall').addEventListener('click', () => {
    const c0 = live(); if (!c0) return;
    Usage.add('feat', 'split:wallbar');
    const c = Channels.all().find((x) => x.url === c0.url) || c0;
    Split.open(); Split.openWall(c);
  });
  // the wall opens with the channel you were watching first (and live)
  const ow = Split.openWall, seed0 = Split.seedChannels;
  Split.openWall = function (first) { this._first = first && first.url ? first : null; return ow.apply(this, arguments); };
  Split.seedChannels = function () {
    const out = seed0.apply(this, arguments), f = this._first; this._first = null;
    return f ? [f].concat(out.filter((c) => c.url !== f.url)).slice(0, 18) : out;
  };
  const ps = playStream;
  playStream = function () { const r = ps.apply(this, arguments); setTimeout(() => { try { paint(); } catch (e) { /* player gone */ } }, 0); return r; };
  icons();
})();
