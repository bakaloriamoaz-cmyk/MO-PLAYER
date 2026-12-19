#!/usr/bin/env python3
"""Generate the per-format file-type icons used by the Windows installer.

Windows shows a file's *type* icon whenever the file has no thumbnail of its
own (a video frame, embedded album art, …). Without these, every media file
falls back to the application icon, so all formats look identical.

Each icon is a rounded tile in the player's own palette. The MO-PLAYER mark is
the hero: it sits on a white seal so it stays crisp and recognisable on any
gradient, with the format name underneath (dropped on the smallest sizes where
it could not be read anyway). Artwork-less files stay recognisable at a glance
(QQPlayer-style).

Requires:  python3 -m pip install pillow
Run from anywhere:  python3 desktop/scripts/gen-fileicons.py
"""
import os
import sys
from PIL import Image, ImageDraw, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
LOGO = os.path.join(ROOT, "src", "assets", "logo.png")
OUT = os.path.join(ROOT, "desktop", "resources", "fileicons")

# extension list must match `fileAssociations` in desktop/package.json
VIDEO = ["mp4", "m4v", "mkv", "webm", "mov", "ogv", "ts", "m2ts", "mts",
         "3gp", "3g2", "qt", "mpg", "mpeg", "mpe", "mpv", "m2v"]
LEGACY = ["avi", "divx", "wmv", "asf", "flv", "f4v", "vob", "rm", "rmvb"]
AUDIO = ["mp3", "flac", "wav", "ogg", "oga", "m4a", "aac", "opus", "wma",
         "weba", "aiff", "aif", "ape", "mka", "ac3", "dts", "amr", "au",
         "ra", "ram", "mid", "midi"]

FAMILY_COLORS = {
    "video":  ((0, 214, 255), (0, 116, 208)),    # player cyan -> deep blue
    "audio":  ((0, 196, 96), (0, 116, 58)),      # Palestine green -> deep green
    "legacy": ((255, 198, 72), (196, 116, 26)),  # amber -> brown
}

SIZES = [16, 24, 32, 48, 64, 128, 256]
FONT = "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"

# Layout is authored on a 256px canvas and scaled from there.
SEAL_C = (128, 86)        # white seal centre
SEAL_R = 76               # white seal radius
BADGE = 134               # logo diameter inside the seal
LABEL_Y = 198             # format label centre
LABEL_FROM = 40           # below this size the label is dropped


def rounded_mask(size, radius):
    img = Image.new("L", (size, size), 0)
    ImageDraw.Draw(img).rounded_rectangle([0, 0, size - 1, size - 1], radius=radius, fill=255)
    return img


def gradient(size, top, bottom):
    base = Image.new("RGBA", (size, size))
    for y in range(size):
        t = y / max(1, size - 1)
        c = tuple(int(top[i] + (bottom[i] - top[i]) * t) for i in range(3)) + (255,)
        ImageDraw.Draw(base).line([(0, y), (size, y)], fill=c)
    return base


def build(ext, family, size):
    top, bottom = FAMILY_COLORS[family]
    radius = max(2, int(size * 0.22))
    tile = gradient(size, top, bottom)
    tile.putalpha(rounded_mask(size, radius))

    d = ImageDraw.Draw(tile)
    d.rounded_rectangle([0, 0, size - 1, size - 1], radius=radius,
                        outline=(255, 255, 255, 70), width=max(1, size // 64))

    s = size / 256.0
    logo = Image.open(LOGO).convert("RGBA")

    # White seal behind the mark: guarantees contrast on every family colour
    # and keeps the logo readable all the way down to the 16 px list size.
    cx, cy = int(SEAL_C[0] * s), int(SEAL_C[1] * s)
    r = max(3, int(SEAL_R * s))
    d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=(255, 255, 255, 238))
    d.ellipse([cx - r, cy - r, cx + r, cy + r], outline=(255, 255, 255, 255),
              width=max(1, int(5 * s)))

    badge = max(8, int(BADGE * s))
    lg = logo.resize((badge, badge), Image.LANCZOS)
    tile.alpha_composite(lg, (cx - badge // 2, cy - badge // 2))

    # Format label: only where it can actually be read.
    if size >= LABEL_FROM:
        label = ext.upper()
        f = ImageFont.truetype(FONT, max(8, int(size * 0.22)))
        tb = d.textbbox((0, 0), label, font=f)
        tw, th = tb[2] - tb[0], tb[3] - tb[1]
        tx = (size - tw) / 2 - tb[0]
        ty = LABEL_Y * s - th / 2 - tb[1]
        d.text((tx + max(1, int(2 * s)), ty + max(1, int(2 * s))), label,
               font=f, fill=(0, 0, 0, 120))
        d.text((tx, ty), label, font=f, fill=(255, 255, 255, 255))
    return tile


def main():
    if not os.path.exists(FONT):
        sys.exit("Missing font: %s" % FONT)
    os.makedirs(OUT, exist_ok=True)
    n = 0
    for family, exts in (("video", VIDEO), ("legacy", LEGACY), ("audio", AUDIO)):
        for ext in exts:
            frames = [build(ext, family, s) for s in SIZES]
            frames[-1].save(os.path.join(OUT, ext + ".ico"), format="ICO",
                            sizes=[(s, s) for s in SIZES])
            n += 1
    print("wrote %d icons to %s" % (n, OUT))


if __name__ == "__main__":
    main()
