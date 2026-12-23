"""Procedural placeholder plate for the Forest Threshold (floor 5): public/assets/ruins/forest.jpg.
The real exit-gate / Overgrown Forest art was not received; drop the final art at the same path to replace this.
Run: python3 scripts/make_forest.py   (needs Pillow)"""
from PIL import Image, ImageDraw, ImageFilter
import random
random.seed(9)
W, H = 756, 1344
im = Image.new("RGB", (W, H)); px = im.load()
for y in range(H):
    t = y / H
    for x in range(W):
        px[x, y] = (int(30+40*t), int(52+50*t), int(48+20*t)) if t < .45 else (int(26+20*(t-.45)), int(46+30*(t-.45)), int(30+10*(t-.45)))
d = ImageDraw.Draw(im, "RGBA")
for _ in range(30):
    x, y, r = random.randint(0, W), random.randint(80, 600), random.randint(60, 180)
    d.ellipse([x-r, y-r, x+r, y+r], fill=(190, 215, 170, 10))
for col, n, hmin, hmax, base in [((22,44,38,255),16,300,520,640),((16,36,28,255),12,420,700,760),((10,26,18,255),8,600,980,900)]:
    for _ in range(n):
        x, h, w = random.randint(-30, W+30), random.randint(hmin, hmax), random.randint(24, 60)
        d.rectangle([x-w//4, base-h, x+w//4, base+40], fill=col)
        for _ in range(7):
            cx, cy, rr = x+random.randint(-w*2, w*2), base-h+random.randint(-30, h//3), random.randint(w, w*2)
            d.ellipse([cx-rr, cy-rr, cx+rr, cy+rr], fill=col)
d.polygon([(110,H),(650,H),(540,880),(500,520),(430,520),(330,880)], fill=(92,78,56,255))
d.polygon([(250,H),(520,H),(500,900),(480,540),(450,540),(420,900)], fill=(112,96,70,255))
for gx in (60, 640):
    d.rectangle([gx,1020,gx+56,H], fill=(86,86,78,255)); d.rectangle([gx-8,1000,gx+64,1030], fill=(110,110,100,255))
d.arc([60,900,700,1180], 180, 360, fill=(96,96,88,255), width=22)
for _ in range(400):
    x, y = random.randint(0, W), random.randint(560, H)
    d.line([x, y, x+random.randint(-6, 6), y-random.randint(8, 24)], fill=(60,110,50,200), width=2)
d.ellipse([360,380,560,540], fill=(220,240,170,70))
im.filter(ImageFilter.GaussianBlur(1.2)).save("public/assets/ruins/forest.jpg", quality=88)
