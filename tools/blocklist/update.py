#!/usr/bin/env python3
"""Builds blocklist/blocklist.txt (and the copies the Windows app embeds, windows/filter/) from
   - blocklist/extra.txt: MKCinema's own additions (pop-up and redirect ad networks, trackers)
   - HaGeZi's Multi NORMAL list (https://github.com/hagezi/dns-blocklists, GPL-3.0, the same licence as MKCinema)
   minus every domain blocklist/keep.txt covers. One domain a line, lowercase, sorted; a domain whose parent is
   already listed is dropped (the parent covers it).
   python3 tools/blocklist/update.py            fetch the newest HaGeZi list
   python3 tools/blocklist/update.py FILE       use a downloaded copy
   python3 tools/blocklist/update.py --check    exit 1 when the two copies differ (CI)"""
import os, re, sys, urllib.request

ROOT = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..'))
SRC = 'https://raw.githubusercontent.com/hagezi/dns-blocklists/main/wildcard/multi-onlydomains.txt'
OUT = [os.path.join(ROOT, 'blocklist', 'blocklist.txt'), os.path.join(ROOT, 'windows', 'filter', 'blocklist.txt')]
KEEP = [os.path.join(ROOT, 'blocklist', 'keep.txt'), os.path.join(ROOT, 'windows', 'filter', 'keep.txt')]
NAME = re.compile(r'^[a-z0-9_]([a-z0-9_-]*[a-z0-9_])?(\.[a-z0-9_]([a-z0-9_-]*[a-z0-9_])?)+$')

def clean(line):
    l = line.split('#', 1)[0].strip().lower()
    if not l: return None
    l = l.split()[-1]
    while l.startswith('*.') or l.startswith('.'): l = l[2:] if l.startswith('*') else l[1:]
    l = l.rstrip('.')
    return l if NAME.match(l) and len(l) <= 253 else None

def read(src, text=False):
    lines = src.splitlines() if text else open(src, encoding='utf-8').read().splitlines()
    return [d for d in (clean(x) for x in lines) if d]

def parents(d):
    p = d.split('.')
    return ['.'.join(p[i:]) for i in range(len(p) - 1)]

if __name__ == '__main__':
    if '--check' in sys.argv:
        for pair in (OUT, KEEP):
            a, b = (open(p, 'rb').read() for p in pair)
            if a != b: print(pair[1] + ' differs from ' + pair[0] + ': run tools/blocklist/update.py'); sys.exit(1)
        print('blocklist copies match'); sys.exit(0)
    if len(sys.argv) > 1: raw = open(sys.argv[1], encoding='utf-8').read()
    else: raw = urllib.request.urlopen(SRC, timeout=60).read().decode('utf-8')
    head = {k: v for k, v in re.findall(r'^# (Version|Last modified|Number of entries): (.*)$', raw, re.M)}
    keep = set(read(os.path.join(ROOT, 'blocklist', 'keep.txt')))
    extra = read(os.path.join(ROOT, 'blocklist', 'extra.txt'))
    hz = read(raw, text=True)
    ds = set(extra) | set(hz)
    out, kept = [], 0
    for d in ds:
        if any(p in keep for p in parents(d)):
            kept += 1; continue
        if any(p in ds for p in parents(d)[1:]): continue  # a parent is listed already
        out.append(d)
    out.sort()
    text = ('# MKCinema blocklist: one domain a line; a domain covers all of its subdomains. Built by tools/blocklist/update.py.\n'
            '# Never edit this file by hand: add domains to blocklist/extra.txt, or to blocklist/keep.txt to never block them.\n'
            '# Includes HaGeZi\'s Multi NORMAL list, https://github.com/hagezi/dns-blocklists (GPL-3.0),\n'
            f'# version {head.get("Version", "?")}, {head.get("Last modified", "?")}.\n'
            f'# Domains: {len(out)} ({len(extra)} from MKCinema\'s own list, {len(hz)} from HaGeZi, {kept} dropped for keep.txt)\n'
            + '\n'.join(out) + '\n')
    for p in OUT:
        with open(p, 'w', encoding='utf-8', newline='\n') as f: f.write(text)
    with open(KEEP[1], 'wb') as f: f.write(open(KEEP[0], 'rb').read())
    print(f'{len(out)} domains written ({kept} dropped for keep.txt)')
