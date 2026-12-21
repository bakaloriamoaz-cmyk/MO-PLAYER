#!/usr/bin/env python3
"""Build approved Windows icons from the portrait cover design.

Regenerates cover-design/png/<ext>_<size>.png from the approved source, then
packs all seven sizes (16, 24, 32, 48, 64, 128, 256) into each
`desktop/resources/fileicons/<ext>.ico` as PNG-compressed ICO entries.

Run: python3 desktop/scripts/png-to-ico.py
Requires: Pillow (for gen-cover-design.py).
"""
import json
import os
import struct
import subprocess
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", ".."))
PNG_DIR = os.path.join(ROOT, "cover-design", "png")
OUT_DIR = os.path.join(ROOT, "desktop", "resources", "fileicons")
PACKAGE_JSON = os.path.join(ROOT, "desktop", "package.json")
DESIGN_GENERATOR = os.path.join(HERE, "gen-cover-design.py")
SIZES = [16, 24, 32, 48, 64, 128, 256]


def get_extensions():
    with open(PACKAGE_JSON, encoding="utf-8") as f:
        associations = json.load(f)["build"]["fileAssociations"]
    exts = []
    for item in associations:
        values = item["ext"] if isinstance(item["ext"], list) else [item["ext"]]
        exts.extend(values)
    if len(exts) != len(set(exts)):
        raise ValueError("duplicate file associations in desktop/package.json")
    return exts


def pack_ico(png_paths):
    """Build ICO bytes from a list of (size, png_bytes) sorted by size."""
    count = len(png_paths)
    header = struct.pack("<HHH", 0, 1, count)
    offset = 6 + 16 * count
    entries = b""
    data = b""
    for size, blob in png_paths:
        w = 0 if size == 256 else size
        h = 0 if size == 256 else size
        entries += struct.pack("<BBBBHHII", w, h, 0, 0, 1, 32, len(blob), offset)
        data += blob
        offset += len(blob)
    return header + entries + data


def main():
    # Keep a single canonical generation command so shipped ICOs cannot drift
    # back to the superseded tile-style artwork.
    subprocess.run([sys.executable, DESIGN_GENERATOR], cwd=ROOT, check=True)
    os.makedirs(OUT_DIR, exist_ok=True)
    exts = get_extensions()
    for ext in exts:
        items = []
        for size in SIZES:
            p = os.path.join(PNG_DIR, f"{ext}_{size}.png")
            if not os.path.isfile(p):
                raise FileNotFoundError(f"missing generated icon: {p}")
            with open(p, "rb") as f:
                blob = f.read()
            if blob[:8] != b"\x89PNG\r\n\x1a\n":
                raise ValueError(f"not a PNG icon: {p}")
            items.append((size, blob))
        out = os.path.join(OUT_DIR, f"{ext}.ico")
        with open(out, "wb") as f:
            f.write(pack_ico(items))
    print(f"wrote {len(exts)} ICO files, each with {len(SIZES)} sizes, to {OUT_DIR}")


if __name__ == "__main__":
    main()
