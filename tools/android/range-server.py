#!/usr/bin/env python3
"""A file server that answers byte ranges, like a debrid or cloud link does (python3 -m http.server does not, so mpv
treats its files as not seekable). Usage: range-server.py <dir> <port>"""
import os, re, sys
from http.server import ThreadingHTTPServer, BaseHTTPRequestHandler

ROOT = os.path.abspath(sys.argv[1])

class H(BaseHTTPRequestHandler):
    protocol_version = 'HTTP/1.1'
    def log_message(self, *a): pass
    def do_HEAD(self): self.serve(False)
    def do_GET(self): self.serve(True)
    def serve(self, body):
        p = os.path.abspath(os.path.join(ROOT, self.path.split('?')[0].lstrip('/')))
        if not p.startswith(ROOT + os.sep) or not os.path.isfile(p):
            self.send_response(404); self.send_header('Content-Length', '0'); self.end_headers(); return
        size = os.path.getsize(p); a, b = 0, size - 1
        m = re.match(r'bytes=(\d*)-(\d*)$', self.headers.get('Range', ''))
        if m and (m.group(1) or m.group(2)):
            if m.group(1): a = int(m.group(1)); b = int(m.group(2)) if m.group(2) else size - 1
            else: a = max(0, size - int(m.group(2)))
            b = min(b, size - 1)
            if a > b: self.send_response(416); self.send_header('Content-Range', 'bytes */%d' % size); self.send_header('Content-Length', '0'); self.end_headers(); return
            self.send_response(206); self.send_header('Content-Range', 'bytes %d-%d/%d' % (a, b, size))
        else: self.send_response(200)
        self.send_header('Accept-Ranges', 'bytes'); self.send_header('Content-Type', 'video/x-matroska')
        self.send_header('Content-Length', str(b - a + 1)); self.end_headers()
        if not body: return
        try:
            with open(p, 'rb') as f:
                f.seek(a); left = b - a + 1
                while left > 0:
                    d = f.read(min(65536, left))
                    if not d: break
                    self.wfile.write(d); left -= len(d)
        except (BrokenPipeError, ConnectionResetError): pass

ThreadingHTTPServer(('0.0.0.0', int(sys.argv[2])), H).serve_forever()
