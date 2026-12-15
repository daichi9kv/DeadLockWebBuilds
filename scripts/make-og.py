#!/usr/bin/env python3
"""Generate the 1200x630 OG share image.

Deadlock-leaning: occult 1920s NYC art deco — dark teal-green panels,
aged brass trim, cream serif wordmark, eye-in-diamond motif, faint skyline.
Simple, a bit luxurious.
"""
from PIL import Image, ImageDraw, ImageFont, ImageFilter
import math, os, random

W, H = 1200, 630
SS = 2  # supersample
w, h = W * SS, H * SS

BRASS = (201, 162, 75)
BRASS_L = (232, 205, 140)
CREAM = (240, 230, 210)
TEAL = (127, 179, 163)

# --- background: deep teal-charcoal gradient + candlelit glow ---
img = Image.new("RGB", (w, h))
px = img.load()
top, bottom = (22, 36, 30), (8, 13, 11)
for y in range(h):
    t = y / h
    c = tuple(int(top[i] + (bottom[i] - top[i]) * t) for i in range(3))
    for x in range(0, w, 4):
        for dx in range(4):
            if x + dx < w:
                px[x + dx, y] = c

def glow_layer(box, color, strength, blur):
    layer = Image.new("L", (w, h), 0)
    ImageDraw.Draw(layer).ellipse(box, fill=255)
    layer = layer.filter(ImageFilter.GaussianBlur(blur * SS))
    return Image.composite(Image.new("RGB", (w, h), color), img,
                           layer.point(lambda v: int(v * strength)))

img = glow_layer([w * .30, -h * .25, w * .70, h * .55], (112, 84, 36), .50, 130)   # candle warmth
img = glow_layer([w * .68, -h * .10, w * 1.12, h * .62], (38, 84, 70), .45, 150)    # teal wash
img = glow_layer([-w * .14, h * .35, w * .30, h * 1.05], (30, 64, 54), .35, 150)

d = ImageDraw.Draw(img, "RGBA")

# --- faint deco skyline silhouette along the bottom ---
random.seed(1920)
x = -10 * SS
while x < w:
    bw = random.randint(46, 104) * SS
    bh = random.randint(46, 132) * SS
    tone = random.randint(10, 18)
    d.rectangle([x, h - bh, x + bw, h], fill=(tone, tone + 12, tone + 8, 215))
    if random.random() < .55:  # stepped deco crown
        cw = bw * .42
        d.rectangle([x + (bw - cw) / 2, h - bh - 16 * SS, x + (bw + cw) / 2, h - bh],
                    fill=(tone, tone + 12, tone + 8, 215))
    for _ in range(random.randint(3, 9)):  # sparse lit windows
        wx = x + random.uniform(6, max(7, bw / SS - 10)) * SS
        wy = h - bh + random.uniform(10, max(11, bh / SS - 14)) * SS
        d.rectangle([wx, wy, wx + 3.4 * SS, wy + 5 * SS], fill=(232, 196, 110, random.randint(70, 170)))
    x += bw + random.randint(2, 10) * SS

# soft fade so the skyline stays a whisper behind the text
fade = Image.new("L", (w, h), 0)
fd = ImageDraw.Draw(fade)
for y in range(h):
    a = int(190 * max(0.0, (y / h - .58) / .42))
    fd.line([(0, y), (w, y)], fill=a)
img = Image.composite(Image.new("RGB", (w, h), (8, 13, 11)), img,
                      fade.point(lambda v: int(v * .45)))
d = ImageDraw.Draw(img, "RGBA")

SERIF = "/usr/share/fonts/opentype/noto/NotoSerifCJK-Regular.ttc"
SANS = "/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc"
SANS_B = "/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc"

def text_w(draw, s, font, tracking=0):
    return sum(draw.textlength(ch, font=font) + tracking for ch in s) - tracking

def draw_tracked(draw, cx, y, s, font, fill, tracking=0):
    x = cx - text_w(draw, s, font, tracking) / 2
    for ch in s:
        draw.text((x, y), ch, font=font, fill=fill)
        x += draw.textlength(ch, font=font) + tracking

# --- thin double brass frame, corner diamonds ---
m1, m2 = 32 * SS, 44 * SS
d.rectangle([m1, m1, w - m1, h - m1], outline=BRASS + (255,), width=2 * SS)
d.rectangle([m2, m2, w - m2, h - m2], outline=BRASS + (105,), width=1 * SS)
for cx, cy in [(m1, m1), (w - m1, m1), (m1, h - m1), (w - m1, h - m1)]:
    r = 7 * SS
    d.polygon([(cx, cy - r), (cx + r, cy), (cx, cy + r), (cx - r, cy)], fill=BRASS_L)

# --- eye-in-diamond motif (the game's occult emblem feel) ---
cx, cy = w / 2, 118 * SS
R = 40 * SS
d.polygon([(cx, cy - R), (cx + R, cy), (cx, cy + R), (cx - R, cy)],
          outline=BRASS, width=2 * SS)
eye = [(cx - 26 * SS + 52 * SS * t,
        cy - 13 * SS * math.sin(math.pi * t)) for t in [i / 40 for i in range(41)]]
eye += [(cx + 26 * SS - 52 * SS * t,
         cy + 13 * SS * math.sin(math.pi * t)) for t in [i / 40 for i in range(41)]]
d.line(eye + [eye[0]], fill=BRASS_L, width=2 * SS, joint="curve")
d.ellipse([cx - 6.5 * SS, cy - 6.5 * SS, cx + 6.5 * SS, cy + 6.5 * SS], fill=TEAL)

# --- eyebrow ---
eyebrow = ImageFont.truetype(SANS, 23 * SS)
draw_tracked(d, w / 2, 178 * SS, "UNOFFICIAL FAN SITE", eyebrow,
             (169, 179, 161, 220), tracking=11 * SS)

# --- title: cream-to-brass gradient serif, letterspaced ---
title_font = ImageFont.truetype(SERIF, 116 * SS)
title = "DEADLOCK JP"
mask = Image.new("L", (w, h), 0)
draw_tracked(ImageDraw.Draw(mask), w / 2, 216 * SS, title, title_font, 255, tracking=8 * SS)
grad = Image.new("RGB", (w, h))
gp = grad.load()
for y in range(h):
    t = max(0.0, min(1.0, (y / SS - 210) / 140))
    c = tuple(int(CREAM[i] + ((196, 156, 84)[i] - CREAM[i]) * t) for i in range(3))
    for x in range(0, w, 8):
        for dx in range(8):
            if x + dx < w:
                gp[x + dx, y] = c
img = Image.composite(grad, img, mask)
d = ImageDraw.Draw(img, "RGBA")

# --- divider: rule - diamond - rule ---
cy = 382 * SS
d.line([w / 2 - 220 * SS, cy, w / 2 - 28 * SS, cy], fill=BRASS + (225,), width=2 * SS)
d.line([w / 2 + 28 * SS, cy, w / 2 + 220 * SS, cy], fill=BRASS + (225,), width=2 * SS)
r = 9 * SS
d.polygon([(w / 2, cy - r), (w / 2 + r, cy), (w / 2, cy + r), (w / 2 - r, cy)], fill=BRASS_L)

# --- Japanese subtitle + description ---
sub = ImageFont.truetype(SERIF, 45 * SS)
draw_tracked(d, w / 2, 412 * SS, "ビルド作成 ＆ パッチノート翻訳", sub, BRASS_L, tracking=2 * SS)
desc = ImageFont.truetype(SANS, 26 * SS)
draw_tracked(d, w / 2, 484 * SS, "作ったビルドはゲーム内にそのまま貼り付け", desc,
             (216, 208, 190, 238), tracking=1 * SS)

# --- category dots: Weapon / Vitality / Spirit ---
cat_font = ImageFont.truetype(SANS_B, 19 * SS)
cats = [("WEAPON", (224, 138, 60)), ("VITALITY", (143, 191, 77)), ("SPIRIT", (166, 120, 224))]
widths = [text_w(d, name, cat_font, 3 * SS) + 22 * SS for name, _ in cats]
total = sum(widths) + 44 * SS * (len(cats) - 1)
x = w / 2 - total / 2
for (name, color), cw in zip(cats, widths):
    d.ellipse([x, 540 * SS, x + 11 * SS, 551 * SS], fill=color)
    xx = x + 22 * SS
    for ch in name:
        d.text((xx, 534 * SS), ch, font=cat_font, fill=(205, 200, 182, 235))
        xx += d.textlength(ch, font=cat_font) + 3 * SS
    x += cw + 44 * SS

img = img.resize((W, H), Image.LANCZOS)
out = os.path.join(os.path.dirname(__file__), "..", "public", "og.png")
img.save(out)
preview = os.path.expanduser("~/workspace/proactivity/deadlock-og-preview.png")
os.makedirs(os.path.dirname(preview), exist_ok=True)
img.save(preview)
print("saved", out, preview, img.size)
