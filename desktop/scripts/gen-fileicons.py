#!/usr/bin/env python3
"""Generate the per-format file-type icons used by the Windows installer.

Windows shows a file's *type* icon whenever the file has no thumbnail of its
own (a video frame, embedded album art, …). Without these, every media file
falls back to the application icon, so all formats look identical.

Each icon is a rounded tile in the player's own palette carrying the format
name and the MO-PLAYER mark, so artwork-less files stay recognisable at a
glance (QQPlayer-style).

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


def fit_font(label, max_w, start=120):
    size = start
    while size > 12:
        f = ImageFont.truetype(FONT, size)
        if f.getbbox(label)[2] - f.getbbox(label)[0] <= max_w:
            return f
        size -= 2
    return ImageFont.truetype(FONT, size)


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
    badge = int(76 * s)
    if badge >= 6:
        lg = logo.resize((badge, badge), Image.LANCZOS)
        tile.alpha_composite(lg, (int(128 * s) - badge // 2, int(52 * s) - badge // 2))

    label = ext.upper()
    f = fit_font(label, int(196 * s))
    tb = d.textbbox((0, 0), label, font=f)
    tw, th = tb[2] - tb[0], tb[3] - tb[1]
    tx = (size - tw) / 2 - tb[0]
    ty = 168 * s - th / 2 - tb[1]
    d.text((tx + max(1, int(2 * s)), ty + max(1, int(2 * s))), label,
           font=f, fill=(0, 0, 0, 110))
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
