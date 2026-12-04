// Old TVs: every inline classic script must parse as ES2019, the newest syntax that Chromium 69-79 TV engines read.
// node tools/es-check.cjs <page.html>   (needs the acorn package; exit 1 on any script that does not parse)
// mkc-255gl is allowed: it uses a BigInt literal and only runs where BigInt exists.
const acorn = require('acorn');
const ALLOW = new Set(['mkc-255gl']);
const f = process.argv[2]; const s = require('fs').readFileSync(f, 'utf8');
const re = /<script(?![^>]*\bsrc)([^>]*)>([\s\S]*?)<\/script>/g; let m, i = 0, bad = 0, allowed = 0;
while ((m = re.exec(s))) {
  i++; const attrs = m[1], code = m[2];
  if (!code.trim() || /type="(?!text\/javascript|module)/.test(attrs)) continue;
  try { acorn.parse(code, { ecmaVersion: 2019, sourceType: /module/.test(attrs) ? 'module' : 'script', allowReturnOutsideFunction: true }); }
  catch (e) {
    const id = (attrs.match(/\bid="([^"]+)"/) || [])[1];
    if (id && ALLOW.has(id)) { allowed++; continue; }
    bad++; if (bad < 6) console.log('script#' + i, attrs.slice(0, 40), e.message, JSON.stringify(code.slice(Math.max(0, e.pos - 60), e.pos + 20)));
  }
}
console.log(f.split('/').slice(-2).join('/'), 'scripts', i, 'not ES2019:', bad, '(allowed:', allowed + ')');
process.exit(bad ? 1 : 0);
