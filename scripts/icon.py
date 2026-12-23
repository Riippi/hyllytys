"""Piirtää kotivalikon kuvakkeet (public/icon-*.png) ilman kirjastoja: python3 scripts/icon.py"""
import struct, zlib, os
B, W, K = (11, 78, 162), (255, 255, 255), (21, 23, 26)
def rr(x, y, w, h, r):
    def f(px, py):
        dx, dy = max(x + r - px, 0, px - (x + w - r)), max(y + r - py, 0, py - (y + h - r))
        return x <= px <= x + w and y <= py <= y + h and dx * dx + dy * dy <= r * r
    return f
def bottle(px, py):
    if not 100 <= py <= 392: return False
    k = min(1, max(0, (py - 144) / 74)); k = k * k * (3 - 2 * k)
    return abs(px - 256) <= 21 + 33 * k
S = [(rr(0, 0, 512, 512, 0), B), (rr(22, 22, 468, 468, 58), W), (rr(37, 37, 438, 438, 45), B), (rr(76, 392, 360, 26, 6), W),
     (rr(98, 200, 92, 192, 18), (184, 240, 0)), (rr(98, 232, 92, 128, 0), K), (rr(322, 200, 92, 192, 18), (255, 230, 0)), (rr(322, 232, 92, 128, 0), (179, 24, 31)),
     (bottle, (255, 122, 0)), (rr(229, 84, 54, 34, 7), (31, 122, 58)), (rr(202, 254, 108, 78, 0), W)]
def color(x, y):
    c = B
    for f, col in S:
        if f(x, y): c = col
    return c
def png(n, path, ss=3):
    rows = bytearray()
    for j in range(n):
        rows.append(0)
        for i in range(n):
            t = [color((i + (a + .5) / ss) * 512 / n, (j + (b + .5) / ss) * 512 / n) for a in range(ss) for b in range(ss)]
            rows += bytes(sum(c[k] for c in t) // len(t) for k in range(3))
    ch = lambda t, d: struct.pack('>I', len(d)) + t + d + struct.pack('>I', zlib.crc32(t + d))
    open(path, 'wb').write(b'\x89PNG\r\n\x1a\n' + ch(b'IHDR', struct.pack('>IIBBBBB', n, n, 8, 2, 0, 0, 0)) + ch(b'IDAT', zlib.compress(bytes(rows), 9)) + ch(b'IEND', b''))
out = os.path.join(os.path.dirname(__file__), '..', 'public')
for n in (180, 192, 512): png(n, f'{out}/icon-{n}.png')
