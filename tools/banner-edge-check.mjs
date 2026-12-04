#!/usr/bin/env node
/* Banner edge check: fails when the Home banner (#hero and its picture #heroBg) is narrower than the page, i.e. shows
   as a boxed card with black bars at the sides. The owner asked for this to be fixed about six times (Nov-Dec 2026).

     node tools/banner-edge-check.mjs <folder> [--out=folder]

   Serves the folder and opens Home as:
   - phone      Chrome on a 412 px Android phone
   - phone-xl   Chrome on a phone 513 px wide (the head script mkc-fit-head forces a 412 px viewport on it, then
                Chrome scales the page up: this is the owner's Pixel)
   - phone-ui80 / phone-xl-ui80 / phone-ui125  MKCinema's own Interface size at 80% / 125% (CFG.uiScale, kept per
                device). It zooms #app, so any vw/vh inside #app not divided by --zoom draws at 80% of the screen: this
                was the REAL cause of the owner's boxed banner (Nov-Dec 2026; reproduced exactly on 3.11.9 and 3.12.0).
   - tablet (portrait) and desktop
   Rule: banner left/right edges within 2 px of <main>'s (on phones/tablets its picture too; computers keep the picture
   on the right 80% by design) (the box the rows, menu pill and dock fill).
   Needs the network for the catalog; no banner after 25 s = SKIP, never FAIL. Exit code 1 on any FAIL. */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const args = process.argv.slice(2);
const root = path.resolve(args.find((a) => !a.startsWith('--')) || 'app');
const outArg = args.find((a) => a.startsWith('--out='));
const OUT = outArg ? path.resolve(outArg.slice(6)) : '';
if (OUT) fs.mkdirSync(OUT, { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.wasm': 'application/wasm', '.woff2': 'font/woff2' };
const server = http.createServer((req, res) => {
  const u = new URL(req.url, 'http://x');
  const url = decodeURIComponent(u.pathname);
  const file = path.join(root, url.endsWith('/') ? url + 'index.html' : url);
  if (!file.startsWith(root) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream' });
  fs.createReadStream(file).pipe(res);
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${server.address().port}/`;
const CHROME = 'Mozilla/5.0 (Linux; Android 16; Pixel 10 Pro XL) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36';
const phone = (w) => ({ viewport: { width: w, height: Math.round(w * 2.05) }, screen: { width: w, height: Math.round(w * 2.22) }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, userAgent: CHROME });
const CASES = [
  ['phone', phone(412), 100], ['phone-xl', phone(513), 100], ['phone-ui80', phone(412), 80], ['phone-xl-ui80', phone(513), 80], ['phone-ui125', phone(412), 125],
  ['tablet', { viewport: { width: 800, height: 1280 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1, userAgent: CHROME.replace(' Mobile', '') }, 100],
  ['tablet-ui80', { viewport: { width: 800, height: 1280 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1, userAgent: CHROME.replace(' Mobile', '') }, 80],
  ['desktop', { viewport: { width: 1366, height: 768 } }, 100], ['desktop-ui80', { viewport: { width: 1366, height: 768 } }, 80],
];
const proxy = process.env.HTTPS_PROXY || process.env.https_proxy;
const browser = await chromium.launch(proxy ? { proxy: { server: proxy, bypass: '127.0.0.1' } } : {});
let failed = 0;
for (const [name, dev, ui] of CASES) {
  const ctx = await browser.newContext({ ...dev, serviceWorkers: 'block', ignoreHTTPSErrors: !!proxy });
  await ctx.addInitScript((ui) => { try { for (const [k, v] of Object.entries({ 'mkc:toured': 'true', 'mkc:langAsked': '1', 'mkc:whatsNewOff': '1', 'mkc:playerAsked': '1', 'mk:easyFresh': '1', 'mkc:cfg': JSON.stringify({ uiScale: ui }) })) localStorage.setItem(k, v); } catch (e) { /* storage off */ } }, ui);
  const p = await ctx.newPage();
  await p.goto(base, { waitUntil: 'domcontentloaded' });
  let r = null;
  for (let i = 0; i < 25 && !r; i++) {
    await p.waitForTimeout(1000);
    // first-start screens (language, welcome tour) cover Home: close them the way a person does
    await p.evaluate(() => { const b = [...document.querySelectorAll('.mlp-go, button, a, [role=button]')].filter((e) => (e.matches('.mlp-go') || /^\s*Skip\s*$/i.test(e.textContent)) && e.getClientRects().length); if (b.length) b[b.length - 1].click(); }).catch(() => {});
    r = await p.evaluate(() => {
      const h = document.getElementById('hero'), bg = document.getElementById('heroBg'), m = document.querySelector('main');
      if (!h || !m || !document.documentElement.classList.contains('pv-home')) return null;
      const hr = h.getBoundingClientRect(), br = bg && bg.getBoundingClientRect(), mr = m.getBoundingClientRect();
      if (hr.width < 50 || hr.height < 50 || getComputedStyle(h).display === 'none') return null;
      const pic = bg && bg.querySelector('img'); if (pic && !pic.complete) return null;
      return { hero: [hr.left, hr.right], bg: br ? [br.left, br.right] : null, main: [mr.left, mr.right], iw: innerWidth };
    }).catch(() => null);
  }
  if (!r) { console.log(`SKIP ${name.padEnd(14)} no Home banner after 25 s (catalog?)`); await ctx.close(); continue; }
  for (let i = 0; i < 8; i++) { const hit = await p.evaluate(() => { const b = [...document.querySelectorAll('button, a, [role=button]')].filter((e) => /^\s*Skip\s*$/i.test(e.textContent) && e.getClientRects().length); if (b.length) { b[b.length - 1].click(); return 1; } return 0; }).catch(() => 0); if (!hit && i > 2) break; await p.waitForTimeout(1200); }
  await p.waitForTimeout(1500);
  r = await p.evaluate(() => { const g = (e) => { const x = e.getBoundingClientRect(); return [x.left, x.right]; };
    const bg = document.getElementById('heroBg'); return { hero: g(document.getElementById('hero')), bg: bg ? g(bg) : null, main: g(document.querySelector('main')) }; });
  const bad = [];
  for (const k of ['hero', 'bg']) { const b = r[k]; if (!b || (k === 'bg' && name.startsWith('desktop'))) continue; // computers: picture fills the right 80% on purpose
    if (b[0] > r.main[0] + 2 || b[1] < r.main[1] - 2) bad.push(`${k === 'hero' ? 'banner' : 'banner picture'} spans ${Math.round(b[0])}..${Math.round(b[1])} px but the page spans ${Math.round(r.main[0])}..${Math.round(r.main[1])} px (boxed, bars at the sides)`); }
  if (OUT) await p.screenshot({ path: path.join(OUT, `banner-${name}.png`) });
  if (bad.length) { failed++; console.log(`FAIL ${name.padEnd(14)} ${bad.join('; ')}`); } else console.log(`PASS ${name.padEnd(14)} banner ${Math.round(r.hero[0])}..${Math.round(r.hero[1])} = page ${Math.round(r.main[0])}..${Math.round(r.main[1])}`);
  await ctx.close();
}
await browser.close(); server.close();
process.exit(failed ? 1 : 0);
