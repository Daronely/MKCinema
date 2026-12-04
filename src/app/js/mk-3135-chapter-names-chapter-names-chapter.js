
/* 3.13.5 chapter names: the chapter's name under the time while you hover or drag the progress bar, the current
   chapter under the title in the player, and the intro, recap and credits shaded on the bar (from chapters,
   TheIntroDB, AniSkip or your own earlier skips), also when the file has no chapters. Rollback: localStorage mkc:cnOff=1. */
(function () {
  try { if (localStorage.getItem('mkc:cnOff') === '1') return; } catch (e) { /* storage blocked: stay on */ }
  const list = () => { try { return typeof Chapters !== 'undefined' ? Chapters.list() : []; } catch (e) { return []; } };
  const marks = () => { try { return (typeof Skip !== 'undefined' && Skip.m) || null; } catch (e) { return null; } };
  const seg = (v) => (Array.isArray(v) && isFinite(v[0]) && isFinite(v[1]) && v[1] > v[0] ? v : null);
  // a chapter called only "Chapter 7" or "07" says nothing more than the time, so it shows as "Chapter 7"
  const tidy = (n, i) => { const s = String(n || '').trim(); if (!s || /^(chapter|chapitre|kapitel|cap[ií]tulo|capitolo)?\s*0*\d+$/i.test(s)) return `Chapter ${i + 1}`; return s; };
  function at(t) {
    const l = list();
    if (l.length >= 2) { let i = -1; l.forEach((c, k) => { if (t >= c.s - 0.5) i = k; }); if (i >= 0) return { i, name: tidy(l[i].name, i), n: l.length }; }
    const m = marks(); if (!m) return null;
    const inS = (v) => { const x = seg(v); return x && t >= x[0] && t < x[1]; };
    if (inS(m.recap)) return { name: 'Recap' };
    if (inS(m.intro)) return { name: 'Intro' };
    if (isFinite(m.credits) && m.credits > 0 && t >= m.credits) return { name: 'Credits' };
    return null;
  }
  window.MkChapTip = function (t, tip) {
    if (!tip || !isFinite(t)) return;
    const c = at(t), pv = document.querySelector('#seek .sp-prev');
    // the hover picture covers the tip on computers: the name goes on the picture too
    if (pv) { let k = pv.querySelector('.sp-ch'); if (!k && c) { k = document.createElement('span'); k.className = 'sp-ch'; pv.appendChild(k); } if (k) { k.textContent = c ? c.name : ''; k.setAttribute('translate', c && c.i == null ? 'yes' : 'no'); } }
    if (!c) return;
    const b = document.createElement('span'); b.className = 'tip-ch'; b.setAttribute('translate', c.i == null ? 'yes' : 'no'); b.textContent = c.name; tip.appendChild(b);
  };
  /* current chapter under the title */
  let lastKey = '';
  function line() {
    const sub = document.getElementById('pSub'); if (!sub) return;
    let el = document.getElementById('pChap');
    if (!el) { el = document.createElement('p'); el.id = 'pChap'; el.hidden = true; sub.after(el); }
    const t = typeof pNow === 'function' ? pNow() : 0, l = list(), c = l.length >= 2 ? at(t) : null;
    const key = c ? `${c.i}|${c.name}` : '';
    if (key === lastKey) return; lastKey = key;
    if (!c || c.i == null) { el.hidden = true; el.textContent = ''; return; }
    el.hidden = false; el.innerHTML = `<i>${c.i + 1}/${c.n}</i> · <span translate="no"></span>`; el.lastChild.textContent = c.name;
  }
  /* intro / recap / credits shaded on the bar */
  let lastSeg = '';
  function shade() {
    const trk = document.querySelector('#seek .trk'); if (!trk) return;
    const d = typeof pDur === 'function' ? pDur() : NaN, m = marks();
    const parts = [];
    if (m && isFinite(d) && d > 60) {
      [seg(m.recap), seg(m.intro)].forEach((x) => { if (x && x[0] < d) parts.push(['', x[0], Math.min(x[1], d)]); });
      if (isFinite(m.credits) && m.credits > 0 && m.credits < d - 5) parts.push(['cr', m.credits, d]);
    }
    const key = `${d}|${parts.map((p) => p.join(',')).join(';')}`; if (key === lastSeg) return; lastSeg = key;
    trk.querySelectorAll('.sk-seg').forEach((x) => x.remove());
    parts.forEach(([c, s, e]) => { const x = document.createElement('span'); x.className = `sk-seg${c ? ' ' + c : ''}`; x.style.left = `${(s / d * 100).toFixed(3)}%`; x.style.width = `${((e - s) / d * 100).toFixed(3)}%`; trk.insertBefore(x, trk.firstChild); });
  }
  let next = 0;
  const tick = () => { const now = Date.now(); if (now < next) return; next = now + 1000; try { line(); shade(); } catch (e) { /* player works without it */ } };
  if (typeof video !== 'undefined' && video && video.addEventListener) {
    video.addEventListener('timeupdate', tick);
    ['loadedmetadata', 'seeked', 'durationchange'].forEach((ev) => video.addEventListener(ev, () => { next = 0; tick(); }));
    video.addEventListener('emptied', () => { lastKey = lastSeg = ''; next = 0; const el = document.getElementById('pChap'); if (el) el.hidden = true; document.querySelectorAll('#seek .sk-seg').forEach((x) => x.remove()); });
  }
  window.MkChapNames = { at, line, shade, tidy };
})();
