#!/usr/bin/env python3
"""Build the TabShark setup wizard artwork from the app's own brand files.

Reads  (inside tabshark-desktop/):  build/icon.png, build/icon.ico, gate/wordmark.png,
                                    gate/fonts/RB-Regular.ttf, gate/fonts/RB-Light.ttf
Writes (installer/assets/):         welcome.bmp (164x314), header.bmp (150x57), icon.ico

Usage:  python installer/gen_assets.py [--app DIR] [--out DIR]
Run it from the repository's tabshark-desktop folder (the workflow does).

Requires Pillow. No other dependency.
"""
import argparse
import os
import shutil

from PIL import Image, ImageDraw, ImageFont, ImageFilter

HERE = os.path.dirname(os.path.abspath(__file__))
DEFAULT_APP = os.path.dirname(HERE)          # tabshark-desktop/
DEFAULT_OUT = os.path.join(HERE, 'assets')

# palette, taken from the app's own src/styles.css (:root)
BG_TOP    = (46, 42, 68)     # #2E2A44
BG_BOT    = (28, 26, 42)     # #1C1A2A
SURFACE   = (49, 45, 68)     # #312D44
BORDER    = (75, 69, 101)    # #4B4565
ACCENT    = (96, 165, 250)   # #60A5FA
TEXT      = (255, 248, 240)  # #FFF8F0
TEXT2     = (196, 189, 214)  # #C4BDD6
MUTED     = (137, 131, 163)
BRAND_RED = (232, 73, 47)    # #E8492F, the rule under the wordmark

VERSION_LABEL = 'v1.1.31'    # only cosmetic; the installer version comes from the tag


def gradient(w, h, top, bot):
    im = Image.new('RGB', (w, h))
    d = ImageDraw.Draw(im)
    for y in range(h):
        t = y / max(1, h - 1)
        d.line([(0, y), (w, y)], fill=tuple(int(top[i] + (bot[i] - top[i]) * t) for i in range(3)))
    return im


def glow(im, cx, cy, r, color, peak=34):
    w, h = im.size
    layer = Image.new('L', (w, h), 0)
    d = ImageDraw.Draw(layer)
    steps = 26
    for i in range(steps, 0, -1):
        rr = r * i / steps
        d.ellipse([cx - rr, cy - rr, cx + rr, cy + rr], fill=int(peak * (1 - i / steps) ** 1.6))
    layer = layer.filter(ImageFilter.GaussianBlur(12))
    im.paste(Image.new('RGB', (w, h), color), (0, 0), layer)
    return im


def arabic(draw, xy, text, font, fill):
    draw.text(xy, text, font=font, fill=fill, anchor='mm', direction='rtl', language='ar')


def paste_wordmark(img, wordmark_path, width, y):
    mark = Image.open(wordmark_path).convert('RGBA')
    h = max(1, round(mark.height * width / mark.width))
    mark = mark.resize((width, h), Image.LANCZOS)
    img.paste(mark, ((img.width - width) // 2, y), mark)
    return h


def build(app, out):
    os.makedirs(out, exist_ok=True)
    fonts = os.path.join(app, 'gate', 'fonts')
    rb = ImageFont.truetype(os.path.join(fonts, 'RB-Regular.ttf'), 12)
    rb_en = ImageFont.truetype(os.path.join(fonts, 'RB-Regular.ttf'), 10)
    rb_small = ImageFont.truetype(os.path.join(fonts, 'RB-Regular.ttf'), 9)
    wordmark = os.path.join(app, 'gate', 'wordmark.png')

    # welcome / finish sidebar: 164 x 314
    W, H = 164, 314
    im = gradient(W, H, BG_TOP, BG_BOT)
    im = glow(im, W // 2, 70, 120, ACCENT)
    d = ImageDraw.Draw(im)
    d.line([(0, 0), (W, 0)], fill=ACCENT)
    wm = paste_wordmark(im, wordmark, 124, 26)
    d = ImageDraw.Draw(im)
    ry = 26 + wm + 11
    d.rounded_rectangle([W // 2 - 22, ry, W // 2 + 22, ry + 3], radius=2, fill=BRAND_RED)
    d.line([(28, ry + 22), (W - 28, ry + 22)], fill=BORDER)
    arabic(d, (W / 2, ry + 40), 'محلل ملفات PCAP', rb, TEXT)
    arabic(d, (W / 2, ry + 57), 'يعمل بالكامل على جهازك', rb, TEXT2)
    d.text((W / 2, ry + 75), 'Runs on your device', font=rb_en, fill=TEXT2, anchor='mm')
    d.line([(28, ry + 92), (W - 28, ry + 92)], fill=BORDER)
    fy = ry + 108
    for line in ['Works offline', 'Arabic & English', '.pcap / .pcapng / .cap']:
        d.ellipse([W / 2 - 38, fy - 2, W / 2 - 34, fy + 2], fill=ACCENT)
        d.text((W / 2 - 28, fy), line, font=rb_en, fill=TEXT2, anchor='lm')
        fy += 18
    box = [14, H - 66, W - 14, H - 44]
    d.rounded_rectangle(box, radius=10, fill=SURFACE, outline=BORDER, width=1)
    d.text(((box[0] + box[2]) / 2, (box[1] + box[3]) / 2 - 1),
           VERSION_LABEL + '  ·  Windows x64', font=rb_small, fill=TEXT2, anchor='mm')
    d.text((W / 2, H - 24), 'tabshark.qd.je', font=rb_small, fill=MUTED, anchor='mm')
    im.save(os.path.join(out, 'welcome.bmp'), format='BMP')

    # header strip on the step pages: 150 x 57
    HW, HH = 150, 57
    hdr = Image.new('RGB', (HW, HH), (38, 35, 53))
    hh = paste_wordmark(hdr, wordmark, 110, 12)
    d = ImageDraw.Draw(hdr)
    d.rounded_rectangle([HW // 2 - 18, 12 + hh + 8, HW // 2 + 18, 12 + hh + 10], radius=1, fill=BRAND_RED)
    d.line([(0, HH - 1), (HW, HH - 1)], fill=BORDER)
    hdr.save(os.path.join(out, 'header.bmp'), format='BMP')

    # installer icon: the app's own .ico when the repo has one
    ico = os.path.join(app, 'build', 'icon.ico')
    if os.path.exists(ico):
        shutil.copyfile(ico, os.path.join(out, 'icon.ico'))
    else:
        Image.open(os.path.join(app, 'build', 'icon.png')).convert('RGBA').save(
            os.path.join(out, 'icon.ico'), format='ICO',
            sizes=[(256, 256), (128, 128), (64, 64), (48, 48), (32, 32), (24, 24), (16, 16)])

    for name in ('welcome.bmp', 'header.bmp', 'icon.ico'):
        p = os.path.join(out, name)
        print('wrote', p, os.path.getsize(p), 'bytes')


if __name__ == '__main__':
    ap = argparse.ArgumentParser()
    ap.add_argument('--app', default=DEFAULT_APP)
    ap.add_argument('--out', default=DEFAULT_OUT)
    a = ap.parse_args()
    build(a.app, a.out)
