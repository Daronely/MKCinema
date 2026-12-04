
/* 3.11: a title logo's dark/light check is kept between starts. Each check downloads the whole logo a second time with
   CORS (often 200-380 KB), so every banner title cost two downloads on every start. Kept 30 days, 500 logos at most. */
window.MkTone = (() => {
  const K = 'mkc:logoTone', DAY = 864e5; let m = null, t = 0;
  const off = () => { try { return localStorage.getItem('mkc:speed311') === 'off'; } catch (e) { return true; } };
  const key = (u) => String(u).replace('//images.metahub.space/', '//live.metahub.space/');
  const load = () => { if (m) return m; try { m = JSON.parse(localStorage.getItem(K) || '{}') || {}; } catch (e) { m = {}; } return m; };
  const save = () => { clearTimeout(t); t = setTimeout(() => { try { const e = Object.entries(m).sort((a, b) => b[1][1] - a[1][1]).slice(0, 500); localStorage.setItem(K, JSON.stringify(Object.fromEntries(e))); } catch (x) { /* full */ } }, 3000); };
  return {
    get(u) { if (off()) return undefined; const v = load()[key(u)]; return v && Date.now() - v[1] < 30 * DAY ? !!v[0] : undefined; },
    put(u, dark) { if (off() || (dark !== true && dark !== false)) return; load()[key(u)] = [dark ? 1 : 0, Date.now()]; save(); },
  };
})();
