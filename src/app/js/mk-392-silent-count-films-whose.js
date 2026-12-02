
/* 3.9.2: count films whose sound the browser can't play, by container */
(() => {
  if (typeof Rescue === 'undefined' || typeof Health === 'undefined') return;
  const seen = new WeakSet(), o = Rescue.found.bind(Rescue);
  Rescue.found = async function (stream) {
    let how = 'offered';
    try {
      if (stream && !seen.has(stream)) {
        seen.add(stream);
        const u = String(stream.url || '').split(/[?#]/)[0], ext = (u.match(/\.([a-z0-9]{2,4})$/i) || [, 'x'])[1].toLowerCase();
        const srv = await this.caps().catch(() => false); how = srv ? 'server' : (typeof CloudConvert !== 'undefined' ? 'cloud' : 'offered');
        Health.add(`err:silent:web:${/^(mkv|mp4|m4v|webm|avi|ts|mov)$/.test(ext) ? ext : 'other'}:${how}`);
      }
    } catch (e) {}
    return o(stream);
  };
})();
