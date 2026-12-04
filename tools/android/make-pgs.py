# Writes a Blu-ray picture subtitle file (.sup, PGS) for the emulator test: one bright magenta box, 400 x 100 at
# (440, 560) on a 1280 x 720 picture, shown from 0.5 s to 100 s. The test checks the box is drawn on screen.
#   python3 make-pgs.py out.sup
import struct, sys

def seg(pts, kind, data):
    return b'PG' + struct.pack('>IIBH', pts, 0, kind, len(data)) + data

def rle(w, h, color):
    line = bytes([0, 0xC0 | (w >> 8), w & 0xFF, color]) + b'\x00\x00'   # w pixels of colour, then end of line
    return line * h

def show(pts, num):
    W, H, X, Y, BW, BH = 1280, 720, 440, 560, 400, 100
    pcs = struct.pack('>HHBHBBBB', W, H, 0x10, num, 0x80, 0, 0, 1) + struct.pack('>HBBHH', 0, 0, 0, X, Y)
    wds = struct.pack('>BBHHHH', 1, 0, X, Y, BW, BH)
    pds = struct.pack('>BB', 0, 0) + bytes([1, 78, 230, 214, 255])            # entry 1: magenta (Y, Cr, Cb, alpha)
    data = rle(BW, BH, 1)
    ods = struct.pack('>HBB', 0, 0, 0xC0) + (len(data) + 4).to_bytes(3, 'big') + struct.pack('>HH', BW, BH) + data
    return seg(pts, 0x16, pcs) + seg(pts, 0x17, wds) + seg(pts, 0x14, pds) + seg(pts, 0x15, ods) + seg(pts, 0x80, b'')

def clear(pts, num):
    pcs = struct.pack('>HHBHBBBB', 1280, 720, 0x10, num, 0x00, 0, 0, 0)
    wds = struct.pack('>BBHHHH', 1, 0, 440, 560, 400, 100)
    return seg(pts, 0x16, pcs) + seg(pts, 0x17, wds) + seg(pts, 0x80, b'')

open(sys.argv[1], 'wb').write(show(45000, 0) + clear(9000000, 1))
