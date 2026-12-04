/* 3.13.0 finer controls: a back-skip step of its own, hold speed 2x or 3x, a second audio language, and files that are
   not videos (programs, archives) never offered as sources. Rollback: localStorage mkc:fcOff=1 turns the second language,
   the not-a-video check and the new settings rows off (the skip and hold code then behaves exactly as before, since
   seekBack/holdRate are unset by default). */
(function () {
  try { if (localStorage.getItem('mkc:fcOff') === '1') return; } catch (e) { /* storage blocked: stay on */ }
  // ---- files that are not videos -------------------------------------------------------------------------------------
  const BAD = /\.(exe|msi|apk|bat|cmd|scr|lnk|vbs|ps1|jar|pif|dmg|pkg|appimage)(?=$|[\s"'\])])/i;
  const ARC = /\.(zip|rar|7z)$/i;
  const notVideo = (s) => {
    try {
      if (!s || s._srv || s._lan || s._mycloud || s.ytId) return false;
      const bh = s.behaviorHints || {}, fn = String(bh.filename || '').trim();
      if (fn && (BAD.test(fn) || ARC.test(fn))) return true;
      const url = String(s.url || '').split(/[?#]/)[0];
      if (url && (BAD.test(url) || ARC.test(url))) return true;
      return BAD.test([s.name, s.title, s.description].filter(Boolean).join('\n'));
    } catch (e) { return false; }
  };
  window.MkNotVideo = notVideo;
  if (typeof visibleStreams === 'function') {
    const vis = visibleStreams;
    visibleStreams = function () {
      const list = vis.apply(this, arguments);
      if (!Array.isArray(list)) return list;
      const keep = list.filter((s) => !notVideo(s));
      if (keep.length !== list.length) { try { Usage.add('feat', 'notvideo:hidden'); } catch (e) { /* counts off */ } }
      return keep;
    };
  }
  // ---- a second audio language -----------------------------------------------------------------------------------------
  const second = () => { const v = CFG.srAudio2; return v && v !== 'any' && v !== CFG.srAudio ? v : ''; };
  if (typeof AudioPref === 'object' && AudioPref.ok) {
    const ok = AudioPref.ok.bind(AudioPref);
    AudioPref.ok = function (s) { if (ok(s)) return true; const w = second(); if (!w) return false; try { return this.langs(s).langs.has(w); } catch (e) { return false; } };
  }
  if (typeof SourceRules === 'object' && SourceRules.audioBonus) {
    const ab = SourceRules.audioBonus.bind(SourceRules);
    SourceRules.audioBonus = function (s, t) {
      const b = ab(s, t); if (b >= 150) return b;
      const w = second(); if (!w || !t || t.isTrailer || t.kind === 'yt') return b;
      try { const l = AudioPref.langs(s); if (l.langs.has(w) && !(window.MkAudioRight && MkAudioRight.risky(s))) return Math.max(b, 100); } catch (e) { /* keep b */ }
      return b;
    };
  }
  // ---- settings rows ---------------------------------------------------------------------------------------------------
  const add = (id, after, rows) => {
    const sec = typeof SECTIONS !== 'undefined' && SECTIONS.find((x) => x && x.id === id); if (!sec || typeof sec.rows !== 'function') return;
    const r0 = sec.rows;
    sec.rows = function () {
      const a = r0.apply(this, arguments); if (!Array.isArray(a)) return a;
      if (a.some((r) => r && r.key === rows[0].key)) return a;
      const i = a.findIndex((r) => r && r.key === after); a.splice(i < 0 ? a.length : i + 1, 0, ...rows); return a;
    };
  };
  add('playback', 'seekStep', [
    { key: 'seekBack', label: 'Rewind step', help: 'How many seconds each rewind goes back. Skip step then sets only how far each fast-forward goes.', type: 'select', num: true, get: () => Number(CFG.seekBack) || 0, options: [[0, 'Same as Skip step'], [5, '5 seconds'], [10, '10 seconds'], [15, '15 seconds'], [30, '30 seconds']] },
    ...(typeof IS_TV !== 'undefined' && IS_TV ? [] : [{ key: 'holdRate', label: 'Hold speed', help: 'How fast a film plays while you hold the picture with a finger or the mouse.', type: 'select', num: true, get: () => Number(CFG.holdRate) === 3 ? 3 : 2, options: [[2, '2×'], [3, '3×']] }]),
  ]);
  add('rules', 'srAudio', [(() => {
    let opts = [['', 'None']];
    try { const sec = SECTIONS.find((x) => x && x.id === 'rules'); const r = sec && sec.rows().find((x) => x && x.key === 'srAudio'); if (r && r.options) opts = [['', 'None'], ...r.options.filter((o) => o[0] && o[0] !== 'any')]; } catch (e) { /* plain list */ }
    return { key: 'srAudio2', label: 'Second audio language', help: 'When nothing is in your preferred language, sources in this one come next, and the Audio language setting does not hide them. Peak Cinema still plays only your first language.', type: 'select', options: opts };
  })()]);
})();
