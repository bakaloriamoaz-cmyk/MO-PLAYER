#!/usr/bin/env python3
"""Generate the approved per-format Windows icons.

This stable entry point regenerates the approved portrait cover artwork and
packages the 48 formats at 16, 24, 32, 48, 64, 128, and 256 pixels into
resources/fileicons/*.ico. It intentionally delegates to the single canonical
pipeline so this command cannot restore the superseded tile design.

Run from anywhere: python3 desktop/scripts/gen-fileicons.py
Requires: Pillow (see gen-cover-design.py).
"""
import os
import subprocess
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
PACKER = os.path.join(HERE, "png-to-ico.py")


def main():
    subprocess.run([sys.executable, PACKER], check=True)


if __name__ == "__main__":
    main()
