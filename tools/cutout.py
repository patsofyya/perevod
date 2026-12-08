"""Вырезает светлый фон у картинок-наклеек (заливка от краёв) и сохраняет webp с прозрачностью."""
import sys, glob, os
from collections import deque
from PIL import Image, ImageFilter

def cut(path, tol=18, maxside=520):
    im = Image.open(path).convert('RGBA')
    w, h = im.size
    px = im.load()
    bg = [px[x, y][:3] for x, y in [(1, 1), (w - 2, 1), (1, h - 2), (w - 2, h - 2)]]
    ref = tuple(sum(c[i] for c in bg) // 4 for i in range(3))
    seen = bytearray(w * h)
    q = deque()
    for x in range(w):
        q.append((x, 0)); q.append((x, h - 1))
    for y in range(h):
        q.append((0, y)); q.append((w - 1, y))
    mask = Image.new('L', (w, h), 255)
    mp = mask.load()
    while q:
        x, y = q.popleft()
        i = y * w + x
        if seen[i]: continue
        seen[i] = 1
        r, g, b, _ = px[x, y]
        if max(abs(r - ref[0]), abs(g - ref[1]), abs(b - ref[2])) > tol: continue
        mp[x, y] = 0
        if x > 0: q.append((x - 1, y))
        if x < w - 1: q.append((x + 1, y))
        if y > 0: q.append((x, y - 1))
        if y < h - 1: q.append((x, y + 1))
    mask = mask.filter(ImageFilter.MinFilter(3)).filter(ImageFilter.GaussianBlur(1.2))
    im.putalpha(mask)
    bbox = mask.point(lambda v: 255 if v > 20 else 0).getbbox()
    if bbox: im = im.crop(bbox)
    im.thumbnail((maxside, maxside), Image.LANCZOS)
    out = os.path.splitext(path)[0] + '.webp'
    im.save(out, 'WEBP', quality=88)
    return out, im.size

for f in sorted(glob.glob(sys.argv[1] if len(sys.argv) > 1 else '*.jpg')):
    print(cut(f, tol=26 if 'cats-dance' in f or '8ball' in f or 'heart' in f else 18))
