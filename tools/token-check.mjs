#!/usr/bin/env node
/* Token check: CSS files that start with a "tokens-only" comment may use the design tokens and nothing else.

     node tools/token-check.mjs [folder]        (default src/app/css)

   In those files it fails on:
   - a raw colour: #rgb / #rrggbb, or rgb()/rgba()/hsl() with a number in it where a token belongs
     (rgba(var(--brand-rgb),.4) is fine: the colour comes from a token, only the strength is written);
   - a raw font size: font-size in px/rem/em that is not built from var(--fs-...);
   - a raw duration in transition or animation (use var(--dur-...));
   - a raw corner: border-radius in px that is not built from var(--r-...) (0 and 50% are fine).
   Older files are left alone: they are the current look and retire screen by screen.
   The tokens themselves are listed in docs/design-tokens.md. Exit code 1 on any finding. */
import fs from 'node:fs';
import path from 'node:path';

const dir = path.resolve(process.argv[2] || 'src/app/css');
const files = fs.readdirSync(dir).filter((f) => f.endsWith('.css'));
const rules = [
  ['raw colour', /#[0-9a-fA-F]{3,8}\b/g],
  ['raw colour', /\b(?:rgba?|hsla?)\(\s*\d/g],
  ['raw font size', /font-size\s*:\s*(?![^;}]*var\(--fs-)[^;}]*\d(?:px|rem|em)\b/g],
  ['raw duration', /(?:transition|animation)(?:-duration)?\s*:\s*(?![^;}]*var\(--dur-)[^;}]*\b\d*\.?\d+m?s\b/g],
  ['raw corner', /border-radius\s*:\s*(?![^;}]*var\(--r-)[^;}]*\b[1-9]\d*px\b/g],
];
let bad = 0, checked = 0;
for (const f of files) {
  const src = fs.readFileSync(path.join(dir, f), 'utf8');
  if (!/^\s*\/\*\s*tokens-only/.test(src)) continue;
  checked++;
  const text = src.replace(/\/\*[\s\S]*?\*\//g, (c) => c.replace(/[^\n]/g, ' ')); // ignore comments, keep line numbers
  for (const [what, re] of rules) {
    for (const m of text.matchAll(re)) {
      const line = text.slice(0, m.index).split('\n').length;
      console.log(`${f}:${line}  ${what}: ${m[0].trim().slice(0, 70)}`); bad++;
    }
  }
}
console.log(`${checked} tokens-only file(s) checked, ${bad} finding(s)`);
process.exit(bad ? 1 : 0);
