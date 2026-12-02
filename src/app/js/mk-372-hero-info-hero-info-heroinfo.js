
/* 3.7.2 hero info: ?heroinfo shows the banner's measurements on screen (support only, nothing is sent) */
(() => {
  if (!/[?&]heroinfo\b/.test(location.search) && location.hash !== '#heroinfo') return;
  setTimeout(() => {
    try {
      const R = (e) => { if (!e) return '-'; const r = e.getBoundingClientRect(), c = getComputedStyle(e); return `${Math.round(r.x)},${Math.round(r.y)} ${Math.round(r.width)}x${Math.round(r.height)} tf:${c.transform === 'none' ? '-' : c.transform} zm:${c.zoom || '-'} pos:${c.position} ml:${c.marginLeft} pl:${c.paddingLeft} mw:${c.maxWidth} st:${(e.getAttribute('style') || '').slice(0, 60)}`; };
      const h = document.getElementById('hero'), lines = [
        `ver ${typeof APP_VERSION !== 'undefined' ? APP_VERSION : '?'} iw ${innerWidth}x${innerHeight} vv ${visualViewport ? Math.round(visualViewport.width) + '@' + visualViewport.scale.toFixed(2) : '-'} scr ${screen.width}x${screen.height} dpr ${devicePixelRatio}`,
        `vp ${(document.querySelector('meta[name=viewport]') || {}).content}`,
        `html ${document.documentElement.className}`, `body ${document.body.className}`, `hero.cls ${h ? h.className : '-'}`,
        `hero ${R(h)}`, `bg ${R(document.getElementById('heroBg'))}`, `img ${R(document.querySelector('#heroBg img:last-child'))}`,
        `body ${R(h && h.querySelector('.hero-body'))}`, `view ${R(document.getElementById('view-home'))}`, `wrap ${R(h && h.closest('.wrap'))}`,
        `kids ${h ? [...h.children].map((k) => (k.id || k.className || k.tagName).toString().slice(0, 18)).join('|') : '-'}`,
      ];
      const d = document.createElement('pre');
      d.style.cssText = 'position:fixed;left:6px;right:6px;top:6px;z-index:2147483646;margin:0;padding:10px;background:rgba(0,0,0,.92);color:#9f9;font:11px/1.35 monospace;white-space:pre-wrap;word-break:break-all;border:1px solid #9f9;border-radius:8px';
      d.textContent = lines.join('\n'); d.onclick = () => d.remove(); document.body.appendChild(d);
    } catch (e) { /* support only */ }
  }, 8000);
})();
/* 3.7.2 silent sound check: a film that plays 15 s with no sound coming out is counted once, with where the sound
   stopped (no numbers, links or names), e.g. err:no_sound:native:aout-none:aid-1:vol-100 or err:no_sound:web:dec0:direct */
(() => {
  let film = null, shown = 0, did = false;
  const tag = (v) => String(v == null || v === '' ? 'none' : v).replace(/[^a-z0-9.-]/gi, '').slice(0, 14) || 'x';
  setInterval(() => {
    try {
      const pl = document.getElementById('player'), v = window.video;
      if (!pl || pl.hidden || !v || !window.P || !P.stream) { film = null; return; }
      if (P.stream !== film) { film = P.stream; shown = 0; did = false; }
      if (did || v.paused || v.muted || !(v.volume > 0) || !(v.currentTime > 1)) return;
      if ((shown += 3) < 15) return;
      did = true;
      if (window.MkNative && MkNative.active) {
        const st = MkNative.st || {};
        if (!st.aout || st.aout === 'none' || st.mute === true || Number(st.volume) === 0 || st.aid === 'no' || st.aid === false)
          Health.add(`err:no_sound:native:aout-${tag(st.aout)}:aid-${tag(st.aid)}:vol-${tag(st.volume)}:ch-${tag(st.channels)}`);
        return;
      }
      const dec = typeof v.webkitAudioDecodedByteCount === 'number' ? v.webkitAudioDecodedByteCount : -1;
      const graph = typeof DSP !== 'undefined' && DSP.attached ? `graph-${tag(DSP.ctx && DSP.ctx.state)}` : 'direct';
      const tracks = v.audioTracks ? v.audioTracks.length : -1;
      if (dec === 0 || (typeof DSP !== 'undefined' && DSP.attached && DSP.ctx && DSP.ctx.state !== 'running'))
        Health.add(`err:no_sound:web:dec${dec === 0 ? '0' : 'ok'}:${graph}:tr-${tracks}:${P.hls ? 'hls' : P.remux ? 'remux' : 'file'}`);
    } catch (e) { /* counts only */ }
  }, 3000);
})();
