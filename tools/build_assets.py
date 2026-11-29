"""Build webfont subsets, favicon and the Open Graph image.

Run from the project root:  python tools/build_assets.py
"""
import os
import re
import subprocess
import sys

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FONTS = os.path.join(ROOT, "assets", "fonts")
SERIF_SRC = r"C:\Windows\Fonts\NotoSerifSC-VF.ttf"
SANS_SRC = r"C:\Windows\Fonts\NotoSansSC-VF.ttf"

# ---------------------------------------------------------------- chars
text = ""
for rel in ("index.html", "js/app.js"):
    with open(os.path.join(ROOT, rel), encoding="utf-8") as f:
        text += f.read()

keep = set(text)
# strip characters that never reach the page markup
keep -= set("\n\r\t\\`")
extra = (
    "0123456789"
    "ABCDEFGHIJKLMNOPQRSTUVWXYZ"
    "abcdefghijklmnopqrstuvwxyz"
    ".,:;!?()[]{}<>/\\|+-=*&%#@'\"°·—–…“”‘’、。，：；！？（）【】《》「」"
)
keep |= set(extra)
chars = "".join(sorted(keep))
chars_path = os.path.join(ROOT, "tools", ".chars.txt")
with open(chars_path, "w", encoding="utf-8") as f:
    f.write(chars)
print(f"glyph source: {len(chars)} unique characters")


def subset(src, out, flavor="woff2"):
    cmd = [
        sys.executable, "-m", "fontTools.subset", src,
        f"--text-file={chars_path}",
        f"--output-file={out}",
        f"--flavor={flavor}",
        "--layout-features=kern,liga,calt",
        "--no-hinting" if False else "--hinting",
        "--desubroutinize",
        "--drop-tables+=DSIG",
        "--name-IDs=*",
        "--recalc-bounds",
    ]
    subprocess.run(cmd, check=True)
    print(f"{os.path.basename(out):>12}  {os.path.getsize(out)/1024:6.1f} KB")


subset(SERIF_SRC, os.path.join(FONTS, "serif.woff2"))
subset(SANS_SRC, os.path.join(FONTS, "sans.woff2"))

# ---------------------------------------------------------------- og
W, H = 1200, 630
rng = np.random.default_rng(7)

yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
uvx, uvy = xx / W, yy / H

bg = np.zeros((H, W, 3), np.float32)
bg[..., 0] = 0.008 + 0.012 * uvy
bg[..., 1] = 0.014 + 0.020 * uvy
bg[..., 2] = 0.024 + 0.040 * uvy

for cx, cy, rad, col in (
    (0.40, -0.10, 0.85, (0.05, 0.13, 0.24)),
    (0.10, 0.35, 0.75, (0.02, 0.06, 0.12)),
    (0.78, 0.90, 0.70, (0.02, 0.05, 0.10)),
):
    d = np.sqrt(((uvx - cx) * 1.6) ** 2 + (uvy - cy) ** 2)
    f = np.exp(-(d / rad) ** 2 * 2.2)
    for i in range(3):
        bg[..., i] += col[i] * f

# particles along the ribbon
N = 52000
s = rng.random(N) ** 1.15
lane = np.clip(rng.normal(0, 0.42, N), -1.6, 1.6)
cx = 0.445 - 0.245 * np.sin(np.pi * s) + 0.205 * s**2
cy = -0.05 + 1.18 * s
width = 0.009 + 0.135 * s**1.45
px = (cx + lane * width * 1.5) * W
py = cy * H
px = np.clip(px, 0, W - 1).astype(np.int32)
py = np.clip(py, 0, H - 1).astype(np.int32)
weight = (0.08 + 0.55 * rng.random(N) ** 4) * (1.0 + 2.2 * np.exp(-s * 12.0))
buf = np.zeros((H, W), np.float32)
np.add.at(buf, (py, px), weight.astype(np.float32))

dens = Image.fromarray(np.clip(buf * 46, 0, 255).astype(np.uint8))
tight = dens.filter(ImageFilter.GaussianBlur(1.1))
wide = dens.filter(ImageFilter.GaussianBlur(16))
wider = dens.filter(ImageFilter.GaussianBlur(52))

def arr(im):
    return np.asarray(im, np.float32) / 255.0

glow = np.clip(arr(tight) * 1.0 + arr(wide) * 0.85 + arr(wider) * 0.65, 0, 1)
img = bg + glow[..., None] * np.array([0.78, 0.90, 1.0], np.float32)
# hot core near the source
src_d = np.sqrt(((uvx - 0.40) * 1.55) ** 2 + (uvy - 0.02) ** 2)
hot = np.exp(-(src_d / 0.16) ** 2) * 1.2
img += hot[..., None] * np.array([0.85, 0.93, 1.0], np.float32)

img = 1.0 - np.exp(-img * 1.25)
img = np.clip(img, 0, 1) ** (1 / 2.2)
r2 = ((uvx - 0.5) * 1.15) ** 2 + (uvy - 0.5) ** 2
img *= (1.0 - 0.35 * np.clip((np.sqrt(r2) - 0.35) / 0.6, 0, 1))[..., None]
img = np.clip(img, 0, 1)

im = Image.fromarray((img * 255).astype(np.uint8))
draw = ImageDraw.Draw(im)

serif = ImageFont.truetype(SERIF_SRC, 92)
try:
    serif.set_variation_by_axes([330])
except Exception:
    pass
sans = ImageFont.truetype(SANS_SRC, 17)
small = ImageFont.truetype(SANS_SRC, 13)

draw.multiline_text((640, 214), "让光，\n成为语言。", font=serif, fill=(238, 244, 252),
                    spacing=24)
draw.text((64, 58), "L U M E N", font=sans, fill=(210, 226, 244))
draw.text((64, 560), "流明工作室 · REAL-TIME LIGHT FIELD", font=small, fill=(150, 170, 192))
draw.text((1010, 560), "001", font=small, fill=(120, 140, 165))

im.save(os.path.join(ROOT, "assets", "og.jpg"), quality=88, optimize=True)
print("og.jpg", os.path.getsize(os.path.join(ROOT, "assets", "og.jpg")) // 1024, "KB")
