
/* 3.8.3: the MKCinema player (mpv) in the Android app repairs a sound chain that never started */
(() => {
  if (!window.MKAndroid || typeof MkNative === 'undefined' || typeof video === 'undefined') return;
  /* 3.9.2: TVs too (a TV's sound output can refuse a surround track the same way); fixes are remembered per audio codec */
  const K0 = 'mkc:sndfix', STEPS = ['stereo', 'aid', 'af', 'out'];
  let K = K0;
  const ls = (v) => { try { if (v === undefined) return localStorage.getItem(K) || ''; if (v) localStorage.setItem(K, v); else localStorage.removeItem(K); } catch (e) { return ''; } };
  const tg = (x) => String(x == null || x === '' ? '-' : x).replace(/[^a-z0-9.-]/gi, '').slice(0, 14) || '-';
  const N = MkNative, on = () => { try { return N.active && !!N.bridge(); } catch (e) { return false; } };
  const st = () => N.st || {};
  const auds = () => (Array.isArray(st().tracks) ? st().tracks : []).filter((t) => t && t.type === 'audio');
  const live = () => Number(st().channels) > 0 || !!st().aout;
  const sel = () => { const a = auds(), s = a.find((t) => t.selected); return s || a.find((t) => /^1$/.test(String(t.id))) || a[0] || null; };
  const codec = () => { const a = sel(); return tg(st()['audio-codec-name'] || (a && a.codec) || '').toLowerCase(); };
  const keyNow = () => { const c = codec(); K = c && c !== '-' ? `${K0}:${c}` : K0; try { const old = localStorage.getItem(K0); if (old && K !== K0 && !localStorage.getItem(K)) localStorage.setItem(K, old); } catch (e) {} };
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const c = (k, v) => N.cmd(k, v).catch(() => null);
  /* re-open the sound track, so mpv builds its decoder, filters and output again */
  const reopen = async () => { const a = sel(); await c('aid', 'no'); await wait(250); await c('aid', a ? String(a.id) : 'auto'); };
  const flat = () => JSON.stringify({ g: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0] });
  const doStep = async (k) => {
    if (k === 'aid') { await reopen(); return; }
    if (k === 'af') { N.vadLvl = 0; await c('vad', '0'); await c('sound', 'off'); await c('aeq', flat()); await reopen(); return; }
    if (k === 'stereo') { await c('vad', '0'); await c('aeq', flat()); await c('sound', 'headphones'); await reopen(); return; }
    if (k === 'out') { await c('aofix', 'stereo'); await wait(600); await reopen(); }
  };
  /* a remembered fix stays in place after Sound mode / Equalizer picks this film */
  const keep = () => { const f = ls(); if (!f || !on()) return;
    if (f === 'af' || f === 'stereo' || f === 'out') { N.vadLvl = 0; c('vad', '0'); if (!(window.MkEqKeep && window.MkEqKeep(f))) c('aeq', flat()); }
    if (f === 'stereo') c('sound', 'headphones'); else if (f === 'af') c('sound', 'off');
    if (f === 'out') c('aofix', 'stereo'); };
  try { const o = N.sound.bind(N); N.sound = function () { o(); keyNow(); if (ls()) setTimeout(keep, 60); }; } catch (e) {}
  /* the codec is known once the track list arrives: apply that codec's remembered fix right away */
  video.addEventListener('loadedmetadata', () => { if (!on()) return; keyNow(); if (ls()) keep(); });
  let busy = null, seen = null, res = '', t0 = 0;
  const repair = async (s) => {
    keyNow(); const mem = ls(), from = Math.max(0, STEPS.indexOf(mem));
    for (let i = from; i < STEPS.length; i++) {
      if (!on() || P.stream !== s) return 'left';
      await doStep(STEPS[i]);
      for (let j = 0; j < 8; j++) { await wait(400); if (live()) { ls(STEPS[i]); return STEPS[i]; } }
    }
    ls(''); return 'none';
  };
  video.addEventListener('loadstart', () => { t0 = performance.now(); res = ''; });
  setInterval(() => {
    try {
      if (!on() || !window.P || !P.stream || busy) return;
      const s = st();
      if (s.paused || s.buffering || !(Number(s.t) > 0) || performance.now() - t0 < 4000) return;
      if (!auds().length) return;  // the file has no sound track: nothing to start
      if (live()) { if (!res && seen !== P.stream) res = 'ok'; }
      else if (!res && seen !== P.stream) {
        const str = P.stream; seen = str;
        busy = repair(str).then((r) => {
          res = r; busy = null;
          const a = sel();
          Health.add(`diag:sndfix:${typeof IS_TV !== 'undefined' && IS_TV ? 'tv' : 'm'}:${r}:${codec()}:aid-${tg(st().aid)}:at-${auds().length}:ch-${tg(st().channels)}`);
          if (r === 'none') try { MKLog.add('play', 'native: sound never started, ' + (st().log || '')); } catch (e) {}
        }, () => { busy = null; });
      }
    } catch (e) {}
  }, 1500);
})();
