#!/usr/bin/env python3
"""Turns blocklist/blocklist.txt and blocklist/keep.txt into WebKit content rule lists (the JSON format of
   WKContentRuleList on Mac and WebKitUserContentFilter on Linux), for the Mac and Linux apps' package scripts.
   python3 -I tools/blocklist/webkit_rules.py OUT_DIR
   writes OUT_DIR/blocklist-0.json, blocklist-1.json, ... (CHUNK domains each, below WebKit's per-list rule limit)
   OUT_DIR/NOTICE (the list's licence and credit) and OUT_DIR/blocklist.id (one identifier per list, which changes whenever the list does, so apps recompile).
   Every list ends with the keep.txt domains as ignore-previous-rules, so a kept domain always loads."""
import hashlib, json, os, sys

CHUNK = 45000
ROOT = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..'))

def domains(path):
    out = []
    for l in open(path, encoding='utf-8'):
        d = l.split('#', 1)[0].strip().lower()
        if d and '.' in d: out.append(d.split()[-1].lstrip('*.').rstrip('.'))
    return out

def rx(d):
    # the request's host is d or ends with .d (WebKit's regex subset: no |, no {})
    return '^[^:]+://+([^:/]+\\.)?' + d.replace('.', '\\.') + '[:/]'

def main(out):
    os.makedirs(out, exist_ok=True)
    bl = domains(os.path.join(ROOT, 'blocklist', 'blocklist.txt'))
    keep = domains(os.path.join(ROOT, 'blocklist', 'keep.txt'))
    tail = [{'trigger': {'url-filter': rx(k)}, 'action': {'type': 'ignore-previous-rules'}} for k in keep]
    ids = []
    for n, i in enumerate(range(0, len(bl), CHUNK)):
        rules = [{'trigger': {'url-filter': rx(d)}, 'action': {'type': 'block'}} for d in bl[i:i + CHUNK]] + tail
        text = json.dumps(rules, separators=(',', ':'))
        with open(os.path.join(out, f'blocklist-{n}.json'), 'w', encoding='utf-8') as f: f.write(text)
        ids.append(f'mkc-block-{n}-' + hashlib.sha256(text.encode()).hexdigest()[:12])
    with open(os.path.join(out, 'blocklist.id'), 'w') as f: f.write('\n'.join(ids) + '\n')
    # the list's licence and credit travel with it (the header of blocklist.txt)
    head = [l for l in open(os.path.join(ROOT, 'blocklist', 'blocklist.txt'), encoding='utf-8') if l.startswith('#')]
    with open(os.path.join(out, 'NOTICE'), 'w', encoding='utf-8') as f: f.write(''.join(head))
    print(f'{len(bl)} domains in {len(ids)} WebKit rule lists, {len(keep)} kept')

if __name__ == '__main__':
    main(sys.argv[1] if len(sys.argv) > 1 else 'build/rules')
