#!/usr/bin/env node
/* MKCinema deploy-time minifier (audit OPT-02 / OPT-19).
   Minifies the inline <script> and <style> blocks of index.html and remote.html IN PLACE, in a DEPLOY COPY of the web
   folder. Never run it on /mnt/project-files/mkcinema: the patch scripts need the readable source.

     node /mnt/project-files/tools/minify-web.mjs <deploy-copy-folder> [--dry-run]

   - esbuild (pinned 0.24.0) is installed once into a scratch folder (os.tmpdir()/mkc-minify-esbuild-0.24.0) with npm.
   - Whitespace, syntax and local-name minification only. Top-level names are kept, because the classic scripts share
     globals with each other, with inline onclick/onload attributes and with plugins.
   - Scripts are lowered to JS_TARGET (chrome69: 2018-2020 Samsung/LG TVs and old Fire TV WebViews). Without a target
     esbuild writes esnext and its minifier turns `a != null ? a : b` into `a ?? b`, so one minified block stopped
     every engine before Chromium 80 (3.11.1-3.12.0). Override with MKC_JS_TARGET=esnext only to compare sizes.
   - Licence comments are kept ("/*!" comments, @license, @preserve, and comments that name a licence or copyright).
   - Any parse error, or a minified block that would end the <script> early, aborts with exit code 1 and writes nothing.
   - A file that is already minified is left alone (the script is safe to run twice).
   Prints the byte savings (raw, gzip -9, brotli -11) per file. */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';

const ESBUILD = '0.24.0';
const JS_TARGET = process.env.MKC_JS_TARGET || 'chrome69';
const MARK = '<!-- minified by tools/minify-web.mjs -->';
const args = process.argv.slice(2);
const dry = args.includes('--dry-run');
const dir = args.find((a) => !a.startsWith('--'));
if (!dir) { console.error('usage: node minify-web.mjs <deploy-copy-folder> [--dry-run]'); process.exit(2); }
const root = path.resolve(dir);
if (/\/mnt\/project-files\/mkcinema\/?$/.test(root)) { console.error('refusing to minify the shared source folder; pass a deploy copy'); process.exit(2); }

function loadEsbuild() {
  const home = path.join(os.tmpdir(), `mkc-minify-esbuild-${ESBUILD}`);
  const req = createRequire(path.join(home, 'package.json'));
  try { return req('esbuild'); } catch (e) { /* install below */ }
  fs.mkdirSync(home, { recursive: true });
  if (!fs.existsSync(path.join(home, 'package.json'))) fs.writeFileSync(path.join(home, 'package.json'), '{"private":true}');
  console.log(`installing esbuild@${ESBUILD} into ${home} ...`);
  execFileSync('npm', ['install', '--no-audit', '--no-fund', '--silent', `esbuild@${ESBUILD}`], { cwd: home, stdio: 'inherit' });
  return req('esbuild');
}
const esbuild = loadEsbuild();

const LEGAL = /(^|\n)([ \t]*)\/\*(?![!*])((?:(?!\*\/)[\s\S])*?(?:licen[cs]e|copyright|@preserve|\((?:MIT|ISC|BSD|Apache|OFL)[^)]*\))(?:(?!\*\/)[\s\S])*?)\*\//gi;
const keepLegal = (code) => code.replace(LEGAL, (m, nl, ind, body) => `${nl}${ind}/*!${body}*/`);
const isJs = (attrs) => { const t = /\btype\s*=\s*["']?([^"'\s>]+)/i.exec(attrs); return !t || /^(text|application)\/(javascript|ecmascript)$|^module$/i.test(t[1]); };
/* esbuild drops every call to a function declared with an empty body ("function openSettings(section) {}" makes
   "() => openSettings()" become "() => void 0"). The app declares several such placeholders and fills them in from a
   LATER <script>, which esbuild cannot see, so the calls must stay. A dead "if (0) { f = f }" marks each empty
   declaration as reassigned: esbuild then keeps the calls, and removes the dead code itself. */
const EMPTY_FN = /^[ \t]*(?:async[ \t]+)?function[ \t]*\*?[ \t]*([A-Za-z_$][\w$]*)[ \t]*\([^)]*\)[ \t]*\{[ \t]*\}/gm;
const keepStubs = (code) => {
  const names = [...new Set([...code.matchAll(EMPTY_FN)].map((m) => m[1]))];
  return names.length ? `${code}\n;if (0) { ${names.map((n) => `${n} = ${n};`).join(' ')} }\n` : code;
};
const looksMinified = (code) => { const lines = code.split('\n'); return code.length > 2000 && lines.length < code.length / 2000; };

/* Style hoisting (2.73.3, TV speed): the page has ~100 <style> blocks spread through <body>. Each one that arrives after
   content exists makes the browser re-style the content already built, which on a TV box cost about a third of the
   start-up style work. Every top-level <style> after <body> is moved, in the same order, to just after the <body> tag.
   Cascade order between stylesheets is unchanged (all of them already came after <head>), and nothing is built yet when
   they are added. <style> inside <template>/<noscript> is left alone (it must not become active). */
/* 3.11 fix: the open/close counts used to include text inside <script> blocks and comments, so one script string with an
   unbalanced "<svg" or "<template" made every later <style> look inert and stay where it was (37 blocks on 3.10.4).
   Now only real tags count: script/style contents and comments are skipped. */
function inertMap(html) {
  const tok = /<!--[\s\S]*?-->|<(script|style)\b[^>]*>[\s\S]*?<\/\1\s*>|<(\/?)(template|noscript|textarea|svg)\b[^>]*?(\/?)>/gi;
  const depth = { template: 0, noscript: 0, textarea: 0, svg: 0 }, marks = []; let m, was = false;
  while ((m = tok.exec(html))) {
    if (!m[3]) continue;
    const t = m[3].toLowerCase();
    if (m[2]) depth[t] = Math.max(0, depth[t] - 1); else if (!m[4]) depth[t]++;
    const now = depth.template > 0 || depth.noscript > 0 || depth.textarea > 0 || depth.svg > 0;
    if (now !== was) { marks.push([m[2] ? m.index : tok.lastIndex, now]); was = now; }
  }
  return (i) => { let v = false; for (const [at, st] of marks) { if (at > i) break; v = st; } return v; };
}
function minifyHtml(name, html) {
  let out = '', pos = 0, js = [0, 0], css = [0, 0], blocks = 0, skipped = 0, hoisted = []; const inertAt = inertMap(html);
  const bodyTag = /<body\b[^>]*>/i.exec(html), bodyAt = bodyTag ? bodyTag.index + bodyTag[0].length : -1;
  const open = /<(script|style)\b([^>]*)>/gi;
  for (;;) {
    open.lastIndex = pos; const m = open.exec(html); if (!m) break;
    const tag = m[1].toLowerCase(), bodyStart = m.index + m[0].length;
    const end = html.toLowerCase().indexOf(`</${tag}`, bodyStart); if (end < 0) throw new Error(`${name}: <${tag}> at ${m.index} is never closed`);
    const body = html.slice(bodyStart, end);
    const hoist = tag === 'style' && bodyAt > 0 && m.index > bodyAt && !inertAt(m.index);
    if (hoist) out += html.slice(pos, m.index); else out += html.slice(pos, bodyStart);
    let res = body;
    const line = html.slice(0, m.index).split('\n').length;
    if (body.trim() && !(tag === 'script' && (/\bsrc\s*=/i.test(m[2]) || !isJs(m[2])))) {
      if (looksMinified(body)) skipped++;
      else {
        try {
          const r = esbuild.transformSync(tag === 'script' ? keepStubs(keepLegal(body)) : keepLegal(body), { loader: tag === 'script' ? 'js' : 'css', ...(tag === 'script' ? { target: JS_TARGET } : {}), minify: true, legalComments: 'inline', charset: 'utf8', logLevel: 'silent', ...(tag === 'script' && /type\s*=\s*["']?module/i.test(m[2]) ? { format: 'esm' } : {}) });
          res = r.code.replace(/\n$/, '');
        } catch (e) {
          const msg = (e.errors && e.errors[0]) ? `${e.errors[0].text} (block line ${e.errors[0].location && e.errors[0].location.line})` : e.message;
          throw new Error(`${name}: <${tag}> starting at line ${line} did not parse: ${msg}`);
        }
        if (tag === 'script' && /<\/script/i.test(res)) throw new Error(`${name}: minified <script> at line ${line} contains "</script"`);
        if (tag === 'style' && /<\/style/i.test(res)) throw new Error(`${name}: minified <style> at line ${line} contains "</style"`);
        blocks++;
      }
      const acc = tag === 'script' ? js : css; acc[0] += Buffer.byteLength(body); acc[1] += Buffer.byteLength(res);
    }
    if (hoist) { const close = html.indexOf('>', end) + 1; hoisted.push(m[0] + res + html.slice(end, close)); pos = close; }
    else { out += res; pos = end; }
  }
  out += html.slice(pos);
  if (hoisted.length) { const at = out.search(/<body\b[^>]*>/i); const e = out.indexOf('>', at) + 1; out = out.slice(0, e) + '\n' + hoisted.join('\n') + out.slice(e); console.log(`  ${name}: ${hoisted.length} <style> blocks moved to the start of <body>`); }
  return { out, js, css, blocks, skipped };
}

const gz = (b) => zlib.gzipSync(b, { level: 9 }).length;
const br = (b) => zlib.brotliCompressSync(b, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 11 } }).length;
const results = [];
try {
  for (const f of ['index.html', 'remote.html']) {
    const p = path.join(root, f); if (!fs.existsSync(p)) { console.log(`${f}: not found, skipped`); continue; }
    const src = fs.readFileSync(p, 'utf8');
    if (src.includes(MARK)) { console.log(`${f}: already minified, left alone`); continue; }
    const r = minifyHtml(f, src); r.out = r.out.replace(/\s*$/, `\n${MARK}\n`);
    results.push({ f, p, src, ...r });
  }
} catch (e) { console.error(`ABORTED, nothing written: ${e.message}`); process.exit(1); }
for (const r of results) {
  const a = Buffer.from(r.src), b = Buffer.from(r.out);
  if (!dry && r.out !== r.src) fs.writeFileSync(r.p, r.out);
  const pct = (x, y) => `${x} -> ${y} (-${((1 - y / x) * 100).toFixed(1)}%)`;
  console.log(`${r.f}: ${r.blocks} blocks minified${r.skipped ? `, ${r.skipped} already minified` : ''}${dry ? ' (dry run, not written)' : ''}`);
  console.log(`  raw    ${pct(a.length, b.length)}\n  gzip-9 ${pct(gz(a), gz(b))}\n  br-11  ${pct(br(a), br(b))}`);
  console.log(`  js ${pct(r.js[0], r.js[1])}, css ${pct(r.css[0], r.css[1])}`);
}
