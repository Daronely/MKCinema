#!/usr/bin/env python3
"""Checks the Android app's request filter and pop-up guard (1.19.6) on a device or emulator, through WebView
   debugging (debuggable test builds only). The app shows MKCinema's privacy page (a light page on the app's own
   origin, so it gets the bridge and the guard), then:
     - a request to a listed domain gets the filter's empty answer (204); a kept one goes out
     - a window MKCinema's page opens itself still opens (here: status.html, which loads in the app)
     - a window or a move started inside a frame from another site is stopped, and the page stays
   The other site's frame is a YouTube player (the privacy page's rules allow only player frames).
   python3 guard-test.py <devtools port>     exit 0 = all passed, 2 = the page could not load (no network)"""
import json, sys, time, urllib.request, websocket

port = sys.argv[1]
pages = json.load(urllib.request.urlopen(f'http://127.0.0.1:{port}/json', timeout=15))
pg = next((p for p in pages if p.get('type') == 'page' and 'privacy' in p.get('url', '')), None)
if not pg:
    print('SKIP the privacy page did not load:', [p.get('url') for p in pages]); sys.exit(2)
ws = websocket.create_connection(pg['webSocketDebuggerUrl'], timeout=30, suppress_origin=True)
n = [0]
def call(method, **params):
    n[0] += 1; i = n[0]
    ws.send(json.dumps({'id': i, 'method': method, 'params': params}))
    while True:
        m = json.loads(ws.recv())
        if m.get('id') == i: return m.get('result', m)
def js(expr, ctx=None):
    p = {'expression': expr, 'returnByValue': True, 'awaitPromise': True, 'userGesture': True}
    if ctx: p['contextId'] = ctx
    r = call('Runtime.evaluate', **p)
    return r.get('result', {}).get('value', r.get('exceptionDetails', r))
bad = 0
def check(ok, what, got):
    global bad
    if not ok: bad += 1
    print(('ok  ' if ok else 'FAIL') + ' ' + what + ': ' + json.dumps(got))
def stats(): return json.loads(js("MKAndroid.filterStats()") or '{}')
def url(): return js("location.href")

s0 = stats()
check(s0.get('list', 0) > 100000 and s0.get('off') is False, 'full list loaded, guard on', s0)
check(js("fetch('https://c.popads.net/mk-test').then(r=>r.status,e=>'error '+e)") == 204, 'listed domain answered empty', js("fetch('https://c.popads.net/mk-test2').then(r=>r.status,e=>'error '+e)"))
kept = js("fetch('https://api.themoviedb.org/3/configuration').then(r=>r.status,e=>'error '+e)")
check(kept != 204, 'kept domain goes out', kept)

# a window from a frame of another site: stopped, the page stays
js("new Promise(r=>{const f=document.createElement('iframe');f.src='https://www.youtube-nocookie.com/embed/jfKfPfyJRdk';f.onload=()=>r(1);document.body.appendChild(f);setTimeout(()=>r(0),15000)})")
tree = call('Page.getFrameTree')
kids = tree.get('frameTree', {}).get('childFrames', [])
fid = next((k['frame']['id'] for k in kids if 'youtube-nocookie.com' in k['frame'].get('url', '')), None)
if not fid:
    print('SKIP no frame from youtube-nocookie.com (no network?)', [k['frame'].get('url') for k in kids]); sys.exit(2)
ctx = call('Page.createIsolatedWorld', frameId=fid, worldName='mktest').get('executionContextId')
before = stats().get('stopped', 0); here = url()
js("window.open('https://mkcinema.pages.dev/status.html');1", ctx); time.sleep(3)
check(url() == here and stats().get('stopped', 0) == before + 1, "frame's pop-up stopped", {'url': url(), 'stats': stats()})
before = stats().get('stopped', 0)
js("top.location.href='https://example.org/';1", ctx); time.sleep(3)
check(url() == here and stats().get('stopped', 0) == before + 1, "frame's move of the page stopped", {'url': url(), 'stats': stats()})
before = stats().get('stopped', 0)
js("location.href='intent://example.org/#Intent;scheme=https;end';1", ctx); time.sleep(2)
check(url() == here and stats().get('stopped', 0) == before + 1, "frame opening another app stopped", {'url': url(), 'stats': stats()})

# MKCinema's own window: opens (status.html loads in the app)
js("window.open('https://mkcinema.pages.dev/status.html','_blank','noopener');1"); time.sleep(5)
pages = json.load(urllib.request.urlopen(f'http://127.0.0.1:{port}/json', timeout=15))
got = [p.get('url') for p in pages if p.get('type') == 'page']
check(any('/status' in u for u in got), "the page's own window opens", got)
print('PASS' if bad == 0 else f'{bad} FAILED')
sys.exit(1 if bad else 0)
