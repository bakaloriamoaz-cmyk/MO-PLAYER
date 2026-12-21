#!/usr/bin/env python3
"""Portrait MO-PLAYER cover icons (Max_b artwork).

Shape   : PORTRAIT card on the square ICO canvas (transparent side margins).
Crop    : the mockup's black background + glow around the card is cut away
          with a flood-filled silhouette mask, so no black ever shows.
Label   : the format name in Montserrat Black with the reference's
          white -> ice-blue gradient, straight on the artwork at the
          reference's own label position (no plate behind it).
Small   : 16/24/32 px use the screenshot's folded-page + cyan label band,
          keeping the format name readable without losing the blue palette.
Output  : cover-design/png/<ext>_{16,24,32,48,64,128,256}.png
Requires: pillow (pip install pillow)
"""
import os
from collections import deque
from PIL import Image, ImageDraw, ImageFilter, ImageFont

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", ".."))
SRC = os.path.join(ROOT, "cover-design", "source-noplate.png")
OUT = os.path.join(ROOT, "cover-design", "png")
FONT = os.path.join(ROOT, "cover-design", "fonts", "Montserrat_900Black.ttf")

SIZES = (16, 24, 32, 48, 64, 128, 256)

FAMILIES = {
    "VIDEO": ["mp4", "m4v", "mkv", "webm", "mov", "ogv", "ts", "m2ts", "mts",
              "3gp", "3g2", "qt", "mpg", "mpeg", "mpe", "mpv", "m2v"],
    "LEGACY": ["avi", "divx", "wmv", "asf", "flv", "f4v", "vob", "rm", "rmvb"],
    "AUDIO": ["mp3", "flac", "wav", "ogg", "oga", "m4a", "aac", "opus", "wma",
              "weba", "aiff", "aif", "ape", "mka", "ac3", "dts", "amr", "au",
              "ra", "ram", "mid", "midi"],
}

# --- label geometry, measured off the reference mock (421x551) -------------
TEXT_FROM = 48   # smallest size that gets real lettering
CAP = 0.125      # cap height / card height
CY = 0.800       # label centre / card height (nudged slightly upward)
MAX_W = 0.78     # label width cap / card width
TOP = (252, 253, 254)      # gradient top (reference: pure white)
BOT = (176, 227, 253)      # gradient bottom (reference: pale ice blue)
BG_CUT = 200     # sum(RGB) below this that reaches the border = background

# The original mockup includes a faint reflected copy below the lower frame.
# These points follow the actual outside edge in the 912x1333 source; the
# region below them is removed before the silhouette is colour-filled.
BOTTOM_EDGE = ((0, 1240), (50, 1300), (800, 1320), (912, 1260))


def card_mask(src):
    """Silhouette of the card: flood the black background + glow from the
    border; whatever the bright frame blocks is the card."""
    W, H = src.size
    px = src.load()
    dark = bytearray(W * H)
    for y in range(H):
        base = y * W
        for x in range(W):
            r, g, b = px[x, y]
            if r + g + b < BG_CUT:
                dark[base + x] = 1
    bg = bytearray(W * H)
    q = deque()

    def push(i):
        if dark[i] and not bg[i]:
            bg[i] = 1
            q.append(i)

    for x in range(W):
        push(x)
        push((H - 1) * W + x)
    for y in range(H):
        push(y * W)
        push(y * W + W - 1)
    while q:
        i = q.popleft()
        y, x = divmod(i, W)
        if y:
            push(i - W)
        if y + 1 < H:
            push(i + W)
        if x:
            push(i - 1)
        if x + 1 < W:
            push(i + 1)
    # Keep this mask hard: the blurred alpha is made only after the edge
    # colours have been propagated, so dark background pixels cannot be
    # mistaken for card pixels at the boundary.
    return Image.frombytes("L", (W, H), bytes(0 if v else 255 for v in bg))


def remove_bottom_reflection(mask):
    """Cut the faint reflected copy below the real lower frame.

    The bottom edge is slightly diagonal in the artwork, so a horizontal
    crop would cut off the right-hand frame. Use the measured polyline instead.
    """
    W, H = mask.size
    sx, sy = W / 912.0, H / 1333.0
    points = [(x * sx, y * sy) for x, y in BOTTOM_EDGE]
    pixels = mask.load()
    for x in range(W):
        cut = H
        for (x0, y0), (x1, y1) in zip(points, points[1:]):
            if x0 <= x <= x1:
                cut = y0 + (y1 - y0) * (x - x0) / (x1 - x0)
                break
        else:
            cut = points[-1][1]
        # Two source pixels of overlap keep the antialiased frame intact.
        first = max(0, int(round(cut)) + max(1, round(2 * sy)))
        for y in range(first, H):
            pixels[x, y] = 0
    return mask


def edge_fill(src, mask):
    """Extend the card's edge colours into the cut-away background.

    Colour propagation (rather than a flat fill) prevents a dark halo when
    the portrait is downsampled or placed on a white Explorer background.
    The blurred silhouette mask becomes the alpha channel.
    """
    W, H = src.size
    hard = mask
    hp = hard.load()
    sp = src.load()
    filled = src.copy()
    fp = filled.load()
    done = bytearray(W * H)
    q = deque()

    def neighbours(x, y, i):
        if x:
            yield x - 1, y, i - 1
        if x + 1 < W:
            yield x + 1, y, i + 1
        if y:
            yield x, y - 1, i - W
        if y + 1 < H:
            yield x, y + 1, i + W

    # Seed background pixels next to the card with the adjacent edge colour.
    for y in range(H):
        for x in range(W):
            i = y * W + x
            if hp[x, y] or done[i]:
                continue
            tot = [0, 0, 0]
            n = 0
            for nx, ny, ni in neighbours(x, y, i):
                if hp[nx, ny]:
                    r, g, b = sp[nx, ny]
                    tot[0] += r
                    tot[1] += g
                    tot[2] += b
                    n += 1
            if n:
                fp[x, y] = tuple(c // n for c in tot)
                done[i] = 1
                q.append(i)

    # Grow those colours through the background, nearest edge first.
    while q:
        i = q.popleft()
        y, x = divmod(i, W)
        colour = fp[x, y]
        for nx, ny, ni in neighbours(x, y, i):
            if not hp[nx, ny] and not done[ni]:
                fp[nx, ny] = colour
                done[ni] = 1
                q.append(ni)

    filled.putalpha(mask.filter(ImageFilter.GaussianBlur(1.0)))
    return filled


def font_for_cap(cap_px):
    probe = ImageFont.truetype(FONT, 100)
    b = probe.getbbox("M")
    return ImageFont.truetype(FONT, max(6, int(round(100 * cap_px / (b[3] - b[1])))))


def label(icon, txt, card_w, size):
    """Format name: gradient letters straight on the artwork."""
    if size < TEXT_FROM:
        return
    f = font_for_cap(CAP * size)
    pad = 6
    tmp = Image.new("L", (size * 2, size), 0)
    ImageDraw.Draw(tmp).text((pad, pad), txt.upper(), font=f, fill=255)
    bb = tmp.getbbox()
    if not bb:
        return
    x0, y0, x1, y1 = bb
    w, h = x1 - x0, y1 - y0
    maxw = MAX_W * card_w
    if w > maxw:                      # long names: shrink to fit
        f = ImageFont.truetype(FONT, max(6, int(f.size * maxw / w)))
        tmp = Image.new("L", (size * 2, size), 0)
        ImageDraw.Draw(tmp).text((pad, pad), txt.upper(), font=f, fill=255)
        bb = tmp.getbbox()
        x0, y0, x1, y1 = bb
        w, h = x1 - x0, y1 - y0
    mask = tmp.crop(bb)

    grad = Image.new("RGB", mask.size)
    gd = ImageDraw.Draw(grad)
    for i in range(h):
        t = i / max(1, h - 1)
        gd.line([(0, i), (w, i)],
                fill=tuple(int(TOP[k] + (BOT[k] - TOP[k]) * t) for k in range(3)))
    x = int(size / 2 - w / 2)
    y = int(CY * size - h / 2)
    layer = Image.new("RGBA", icon.size, (0, 0, 0, 0))
    layer.paste(grad, (x, y), mask)
    icon.alpha_composite(layer)


def document_icon(ext, size):
    """Small-size file icon: folded page and a cyan format-name band.

    This is the visual idea from the supplied Explorer screenshot. Draw at
    4x and downsample so the tiny folded corner and lettering stay clean.
    """
    scale = 4
    S = size * scale
    icon = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    d = ImageDraw.Draw(icon)
    margin = 0.06 * S
    fold = 0.27 * S
    points = [(margin, margin), (S - margin - fold, margin),
              (S - margin, margin + fold), (S - margin, S - margin),
              (margin, S - margin)]
    d.polygon(points, fill=(246, 252, 255, 255))
    d.polygon([(S - margin - fold, margin),
               (S - margin - fold, margin + fold),
               (S - margin, margin + fold)], fill=(174, 225, 248, 255))
    d.line(points + [points[0]], fill=(0, 145, 210, 255), width=scale)

    x0, x1 = margin + scale, S - margin - scale
    y0, y1 = 0.40 * S, 0.70 * S
    for y in range(int(y0), int(y1)):
        t = (y - y0) / max(1, y1 - y0)
        colour = tuple(int(a + (b - a) * t) for a, b in
                       zip((0, 196, 255), (0, 145, 220))) + (255,)
        d.line((x0, y, x1, y), fill=colour)

    txt = ext.upper()
    max_width = x1 - x0 - 2 * scale
    font_size = int(0.28 * S)
    while font_size > 2 * scale:
        font = ImageFont.truetype(FONT, font_size)
        bbox = d.textbbox((0, 0), txt, font=font)
        if bbox[2] - bbox[0] <= max_width:
            break
        font_size -= scale
    font = ImageFont.truetype(FONT, font_size)
    bbox = d.textbbox((0, 0), txt, font=font)
    text_w, text_h = bbox[2] - bbox[0], bbox[3] - bbox[1]
    tx = (S - text_w) / 2 - bbox[0]
    ty = (y0 + y1 - text_h) / 2 - bbox[1]
    d.text((tx + scale, ty + scale), txt, font=font, fill=(0, 70, 120, 180))
    d.text((tx, ty), txt, font=font, fill=(255, 255, 255, 255))
    icon = icon.resize((size, size), Image.Resampling.LANCZOS)
    # Keep a truly transparent one-pixel margin even at 16px; Lanczos can
    # otherwise carry the folded page's outline into the outermost pixels.
    pixels = icon.load()
    for i in range(size):
        pixels[i, 0] = (0, 0, 0, 0)
        pixels[i, size - 1] = (0, 0, 0, 0)
        pixels[0, i] = (0, 0, 0, 0)
        pixels[size - 1, i] = (0, 0, 0, 0)
    return icon


def build(ext, size, card):
    if size < TEXT_FROM:
        return document_icon(ext, size)
    cw = max(1, round(card.width * size / card.height))
    icon = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    icon.alpha_composite(card.resize((cw, size), Image.LANCZOS),
                         ((size - cw) // 2, 0))
    label(icon, ext.upper(), cw, size)
    return icon


def main():
    os.makedirs(OUT, exist_ok=True)
    src = Image.open(SRC).convert("RGB")
    mask = remove_bottom_reflection(card_mask(src))
    card = edge_fill(src, mask).convert("RGBA")
    n = 0
    for exts in FAMILIES.values():
        for ext in exts:
            for size in SIZES:
                build(ext, size, card).save(f"{OUT}/{ext}_{size}.png")
                n += 1
    print(f"wrote {n} files "
          f"({len(sum(FAMILIES.values(), []))} formats x {len(SIZES)} sizes)")


if __name__ == "__main__":
    main()
