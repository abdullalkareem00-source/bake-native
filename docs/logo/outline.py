#!/usr/bin/env python3
"""Print the mark and wordmark geometry constants used by generate.py.

    python3 docs/logo/outline.py path/to/Rubik-Italic[wght].ttf

Needs fonttools and uharfbuzz (`pip install fonttools uharfbuzz`). generate.py
itself has no third-party dependencies; run this only when the lettering or the
mark's slant changes, then paste the output over the constants in generate.py.

The lettering is Rubik Bold Italic (wght 700), SIL Open Font License 1.1,
Copyright 2015 The Rubik Project Authors (https://github.com/googlefonts/rubik).
"""
import math
import re
import sys

import uharfbuzz as hb
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.pens.boundsPen import BoundsPen
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont

NAME = "BakeNative"
WEIGHT = 700
CAP = 34  # Cap height in logo units.

# Toast slice in a 64-unit box, leaned forward 14° and scaled to 88%.
TOAST = ("M16 58H48Q53 58 53 53V30C58.5 27 60 21 58 15.5C55 7 45 5 32 5"
         "C19 5 9 7 6 15.5C4 21 5.5 27 11 30V53Q11 58 16 58Z")
LEAN, SCALE = -14, 0.88


def fmt(v):
    s = f"{v:.2f}".rstrip("0").rstrip(".")
    return "0" if s in ("-0", "") else s


def lean(x, y):
    x, y = (x - 32) * SCALE, (y - 32) * SCALE
    return x + math.tan(math.radians(LEAN)) * y + 32, y + 32


def toast():
    """Apply the lean to every point; H/V become L so the path needs no transform."""
    tokens = re.findall(r"[MHVLQCZ]|-?\d*\.?\d+", TOAST)
    out, pts, i, cur, cmd = [], [], 0, (0, 0), None
    while i < len(tokens):
        t = tokens[i]
        if t.isalpha():
            cmd, i = t, i + 1
            if cmd == "Z":
                out.append(("Z", []))
            continue
        n = {"M": 2, "L": 2, "H": 1, "V": 1, "Q": 4, "C": 6}[cmd]
        args = [float(v) for v in tokens[i:i + n]]
        i += n
        if cmd == "H":
            cmd_out, xy = "L", [(args[0], cur[1])]
        elif cmd == "V":
            cmd_out, xy = "L", [(cur[0], args[0])]
        else:
            cmd_out, xy = cmd, list(zip(args[::2], args[1::2]))
        cur = xy[-1]
        out.append((cmd_out, [lean(*p) for p in xy]))
        pts += out[-1][1]
    x0, y0 = min(p[0] for p in pts), min(p[1] for p in pts)
    x1, y1 = max(p[0] for p in pts), max(p[1] for p in pts)
    d = "".join(c + " ".join(f"{fmt(x - x0)} {fmt(y - y0)}" for x, y in ps) for c, ps in out)
    return d, x1 - x0, y1 - y0


def wordmark(path):
    font = TTFont(path)
    font = instantiateVariableFont(font, {"wght": WEIGHT})
    upm = font["head"].unitsPerEm
    cap = font["OS/2"].sCapHeight
    s = CAP / cap

    import io
    buf = io.BytesIO()
    font.save(buf)
    face = hb.Face(buf.getvalue())
    hbfont = hb.Font(face)
    hbfont.scale = (upm, upm)
    b = hb.Buffer()
    b.add_str(NAME)
    b.guess_segment_properties()
    hb.shape(hbfont, b, {"kern": True, "liga": True})

    glyphs = font.getGlyphSet()
    order = font.getGlyphOrder()
    # First pass: bounds. Second pass: path with the bounds' origin removed.
    placed, x = [], 0
    for info, pos in zip(b.glyph_infos, b.glyph_positions):
        placed.append((order[info.codepoint], x + pos.x_offset, pos.y_offset))
        x += pos.x_advance
    bp = BoundsPen(glyphs)
    for name, gx, gy in placed:
        glyphs[name].draw(TransformPen(bp, (s, 0, 0, -s, gx * s, -gy * s)))
    x0, y0, x1, y1 = bp.bounds
    pen = SVGPathPen(glyphs, ntos=fmt)
    for name, gx, gy in placed:
        glyphs[name].draw(TransformPen(pen, (s, 0, 0, -s, gx * s - x0, -gy * s - y0)))
    # y0 is the top of the tallest glyph; the baseline sits at -y0.
    return pen.getCommands(), x1 - x0, y1 - y0, -y0


def main():
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    md, mw, mh = toast()
    wd, ww, wh, base = wordmark(sys.argv[1])
    print(f'MARK = "{md}"')
    print(f"MARK_W, MARK_H = {fmt(mw)}, {fmt(mh)}")
    print(f'WORD = "{wd}"')
    print(f"WORD_W, WORD_H, WORD_BASELINE, CAP = {fmt(ww)}, {fmt(wh)}, {fmt(base)}, {CAP}")


if __name__ == "__main__":
    main()
