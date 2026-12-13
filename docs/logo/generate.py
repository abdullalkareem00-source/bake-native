#!/usr/bin/env python3
"""Regenerate every BakeNative logo asset in this folder.

    python3 docs/logo/generate.py

macOS only: rasterizes with `qlmanage`, crops with `sips`, packs .icns with
`iconutil`. No third-party Python packages. The constants below are the single
source of truth; edit them here, never in the generated files. The mark and
lettering outlines come from outline.py.
"""
import json
import os
import shutil
import struct
import subprocess
import tempfile
import zlib

ROOT = os.path.dirname(os.path.abspath(__file__))

# The mark is a slice of toast leaning forward: baked, and in a hurry. It is one
# path in one color, so the monochrome, favicon and Android themed icons are the
# same shape. The lean is applied to the points (Android vectors cannot skew).
INK = "#1C1715"
CREAM = "#FFF2E3"
ORANGE = "#C64D21"
TANGERINE = "#FF8956"

# Geometry from outline.py (re-run it to change the slant or the lettering).
MARK = "M4.4 46.64L32.56 46.64Q36.96 46.64 38.06 42.24L43.1 22C48.6 19.36 51.24 14.08 50.68 9.24C49.91 1.76 41.55 0 30.11 0C18.67 0 9.43 1.76 4.92 9.24C1.96 14.08 1.96 19.36 6.14 22L1.1 42.24Q0 46.64 4.4 46.64Z"
MARK_W, MARK_H = 51.24, 46.64
MARK_CX, MARK_CY = MARK_W / 2, MARK_H / 2

# "BakeNative" in Rubik Bold Italic (SIL Open Font License 1.1), as outlines with
# the font's kerning, so the lettering needs no font. Origin at the top left of
# the ink; WORD_BASELINE is the baseline's y, CAP the cap height.
WORD = "M1.02 35.7Q0.5 35.7 0.22 35.35Q-0.07 35 0.02 34.48L6.75 2.94Q6.84 2.4 7.27 2.05Q7.69 1.7 8.21 1.7H22.43Q26.34 1.7 28.93 2.87Q31.52 4.04 32.62 6.19Q33.72 8.34 33.08 11.34Q32.69 13.16 31.75 14.49Q30.81 15.82 29.7 16.66Q28.6 17.49 27.65 17.9Q29.35 18.82 30.36 20.79Q31.37 22.75 30.79 25.42Q30.11 28.6 28.43 30.9Q26.74 33.2 23.9 34.45Q21.06 35.7 16.91 35.7ZM9.85 29.39H16.61Q18.66 29.39 20.01 28.17Q21.37 26.96 21.69 25.38Q22.08 23.73 21.34 22.56Q20.6 21.38 18.34 21.38H11.56ZM12.86 15.22H19.09Q21.05 15.22 22.32 14.18Q23.59 13.14 23.95 11.58Q24.28 10.02 23.59 9.02Q22.9 8.01 20.92 8.01H14.41ZM43.18 36.19Q40.82 36.19 39.05 35.42Q37.29 34.66 36.22 33.19Q35.15 31.72 34.81 29.6Q34.47 27.48 34.9 24.77Q35.09 23.79 35.25 23.04Q35.41 22.29 35.64 21.35Q36.3 18.75 37.4 16.66Q38.51 14.57 40.07 13.07Q41.63 11.57 43.68 10.76Q45.72 9.96 48.24 9.96Q51.18 9.96 52.72 10.8Q54.26 11.65 55.15 12.91L55.42 11.66Q55.52 11.15 55.93 10.8Q56.35 10.44 56.87 10.44H62.31Q62.82 10.44 63.11 10.8Q63.4 11.15 63.3 11.66L58.46 34.48Q58.36 35 57.94 35.35Q57.53 35.7 57.01 35.7H51.54Q51.02 35.7 50.74 35.35Q50.45 35 50.54 34.48L50.88 32.93Q49.4 34.36 47.68 35.28Q45.96 36.19 43.18 36.19ZM46.55 29.7Q48.16 29.7 49.29 28.99Q50.42 28.29 51.13 27.15Q51.84 26.02 52.18 24.73Q52.43 23.76 52.62 22.88Q52.8 22 52.94 21.06Q53.18 19.85 52.96 18.8Q52.74 17.76 51.94 17.1Q51.15 16.45 49.61 16.45Q48.08 16.45 47.01 17.13Q45.95 17.82 45.28 18.98Q44.61 20.14 44.18 21.56Q43.98 22.29 43.81 23.07Q43.63 23.85 43.53 24.58Q43.34 26 43.45 27.16Q43.56 28.32 44.29 29.01Q45.02 29.7 46.55 29.7ZM65.16 35.7Q64.64 35.7 64.35 35.35Q64.07 35 64.16 34.48L71 2.43Q71.1 1.92 71.51 1.57Q71.93 1.21 72.44 1.21H78.07Q78.58 1.21 78.87 1.57Q79.16 1.92 79.06 2.43L75.62 18.59L83.74 11.27Q84.14 10.95 84.52 10.69Q84.91 10.44 85.58 10.44H92.5Q93.34 10.44 93.42 11.11Q93.5 11.77 92.82 12.36L82.06 22.32L89.23 33.96Q89.59 34.53 89.26 35.12Q88.93 35.7 88.15 35.7H81.79Q81.16 35.7 80.84 35.45Q80.52 35.2 80.34 34.91L74.21 25.02L72.23 34.48Q72.13 35 71.71 35.35Q71.3 35.7 70.78 35.7ZM103.6 36.19Q99.79 36.19 97.26 34.79Q94.73 33.4 93.77 30.65Q92.81 27.89 93.55 23.83Q93.62 23.5 93.72 22.98Q93.82 22.46 93.92 22.16Q94.89 18.31 97.02 15.57Q99.16 12.84 102.27 11.4Q105.39 9.96 109.15 9.96Q113.4 9.96 115.82 11.66Q118.24 13.36 119.03 16.29Q119.81 19.21 119.07 22.91L118.83 24.1Q118.73 24.61 118.28 24.97Q117.83 25.32 117.32 25.32H101.79Q101.79 25.35 101.76 25.45Q101.74 25.55 101.72 25.65Q101.47 27.08 101.67 28.23Q101.87 29.37 102.63 30.05Q103.4 30.73 104.7 30.73Q105.66 30.73 106.39 30.43Q107.11 30.13 107.63 29.71Q108.14 29.29 108.48 29Q109.04 28.49 109.33 28.37Q109.63 28.24 110.2 28.24H116.23Q116.69 28.24 116.94 28.53Q117.18 28.81 117.05 29.28Q116.83 30.11 115.82 31.29Q114.82 32.46 113.07 33.59Q111.33 34.71 108.94 35.45Q106.55 36.19 103.6 36.19ZM102.83 20.5H111.05L111.06 20.4Q111.45 18.82 111.19 17.67Q110.93 16.51 110.13 15.89Q109.33 15.26 108.02 15.26Q106.72 15.26 105.68 15.89Q104.64 16.51 103.94 17.67Q103.23 18.82 102.84 20.4ZM121.87 35.7Q121.35 35.7 121.06 35.35Q120.77 35 120.87 34.48L127.59 2.94Q127.69 2.4 128.1 2.05Q128.52 1.7 129.04 1.7H134.2Q134.99 1.7 135.27 2.05Q135.56 2.39 135.64 2.62L143.58 21.43L147.51 2.94Q147.6 2.4 148.03 2.05Q148.45 1.7 148.97 1.7H154.79Q155.33 1.7 155.6 2.05Q155.88 2.4 155.79 2.94L149.07 34.46Q148.97 34.98 148.55 35.34Q148.14 35.7 147.62 35.7H142.46Q141.67 35.7 141.38 35.34Q141.09 34.98 140.99 34.78L132.98 16.68L129.17 34.48Q129.07 35 128.66 35.35Q128.24 35.7 127.71 35.7ZM164.75 36.19Q162.39 36.19 160.63 35.42Q158.87 34.66 157.79 33.19Q156.72 31.72 156.39 29.6Q156.05 27.48 156.48 24.77Q156.67 23.79 156.83 23.04Q156.99 22.29 157.21 21.35Q157.87 18.75 158.97 16.66Q160.08 14.57 161.64 13.07Q163.21 11.57 165.25 10.76Q167.3 9.96 169.82 9.96Q172.75 9.96 174.29 10.8Q175.83 11.65 176.72 12.91L176.99 11.66Q177.09 11.15 177.51 10.8Q177.92 10.44 178.44 10.44H183.88Q184.4 10.44 184.68 10.8Q184.97 11.15 184.88 11.66L180.03 34.48Q179.93 35 179.52 35.35Q179.1 35.7 178.59 35.7H173.11Q172.6 35.7 172.31 35.35Q172.02 35 172.12 34.48L172.45 32.93Q170.98 34.36 169.26 35.28Q167.54 36.19 164.75 36.19ZM168.12 29.7Q169.74 29.7 170.87 28.99Q172 28.29 172.71 27.15Q173.42 26.02 173.75 24.73Q174.01 23.76 174.19 22.88Q174.37 22 174.52 21.06Q174.75 19.85 174.54 18.8Q174.32 17.76 173.52 17.1Q172.72 16.45 171.18 16.45Q169.65 16.45 168.59 17.13Q167.52 17.82 166.86 18.98Q166.19 20.14 165.75 21.56Q165.56 22.29 165.38 23.07Q165.2 23.85 165.11 24.58Q164.92 26 165.03 27.16Q165.14 28.32 165.87 29.01Q166.59 29.7 168.12 29.7ZM198.76 35.7Q195.39 35.7 193.24 34.71Q191.09 33.71 190.3 31.6Q189.51 29.48 190.21 26.13L192.21 16.81H188.39Q187.87 16.81 187.6 16.46Q187.33 16.11 187.43 15.59L188.24 11.66Q188.34 11.15 188.78 10.8Q189.22 10.44 189.73 10.44H193.55L195.27 2.43Q195.37 1.92 195.78 1.57Q196.2 1.21 196.71 1.21H202.34Q202.85 1.21 203.14 1.57Q203.43 1.92 203.33 2.43L201.61 10.44H207.7Q208.21 10.44 208.48 10.8Q208.74 11.15 208.64 11.66L207.83 15.59Q207.73 16.11 207.3 16.46Q206.87 16.81 206.36 16.81H200.27L198.41 25.45Q198.2 26.54 198.21 27.36Q198.23 28.17 198.71 28.6Q199.2 29.03 200.33 29.03H204.18Q204.7 29.03 204.96 29.38Q205.23 29.73 205.13 30.25L204.22 34.48Q204.13 35 203.71 35.35Q203.3 35.7 202.78 35.7ZM209.17 35.7Q208.66 35.7 208.37 35.35Q208.08 35 208.18 34.48L213.02 11.66Q213.12 11.15 213.56 10.8Q214 10.44 214.52 10.44H220.26Q220.78 10.44 221.04 10.8Q221.3 11.15 221.21 11.66L216.36 34.48Q216.26 35 215.85 35.35Q215.43 35.7 214.92 35.7ZM215.25 6.82Q214.73 6.82 214.46 6.47Q214.18 6.12 214.25 5.6L215.21 1.24Q215.31 0.72 215.74 0.36Q216.17 0 216.68 0H222.51Q223.02 0 223.3 0.36Q223.59 0.72 223.49 1.24L222.54 5.6Q222.46 6.12 222.02 6.47Q221.59 6.82 221.07 6.82ZM230.81 35.7Q230.06 35.7 229.79 35.33Q229.51 34.96 229.42 34.49L225.01 11.82Q224.92 11.22 225.25 10.83Q225.58 10.44 226.27 10.44H231.44Q232.06 10.44 232.35 10.77Q232.65 11.09 232.71 11.57L235.01 26.39L243.71 11.44Q243.9 11.13 244.29 10.79Q244.68 10.44 245.32 10.44H251.19Q251.81 10.44 252.03 10.9Q252.25 11.36 251.87 11.95L237.93 34.49Q237.59 34.96 237.2 35.33Q236.8 35.7 236.05 35.7ZM262.04 36.19Q258.23 36.19 255.7 34.79Q253.17 33.4 252.21 30.65Q251.25 27.89 251.99 23.83Q252.06 23.5 252.16 22.98Q252.26 22.46 252.36 22.16Q253.33 18.31 255.46 15.57Q257.6 12.84 260.71 11.4Q263.83 9.96 267.59 9.96Q271.84 9.96 274.26 11.66Q276.68 13.36 277.47 16.29Q278.25 19.21 277.51 22.91L277.27 24.1Q277.17 24.61 276.72 24.97Q276.27 25.32 275.76 25.32H260.23Q260.23 25.35 260.2 25.45Q260.18 25.55 260.16 25.65Q259.91 27.08 260.11 28.23Q260.31 29.37 261.07 30.05Q261.84 30.73 263.14 30.73Q264.1 30.73 264.83 30.43Q265.55 30.13 266.07 29.71Q266.58 29.29 266.92 29Q267.48 28.49 267.77 28.37Q268.07 28.24 268.64 28.24H274.67Q275.13 28.24 275.38 28.53Q275.62 28.81 275.49 29.28Q275.27 30.11 274.26 31.29Q273.26 32.46 271.51 33.59Q269.77 34.71 267.38 35.45Q264.99 36.19 262.04 36.19ZM261.27 20.5H269.49L269.5 20.4Q269.89 18.82 269.63 17.67Q269.37 16.51 268.57 15.89Q267.77 15.26 266.46 15.26Q265.16 15.26 264.12 15.89Q263.08 16.51 262.38 17.67Q261.67 18.82 261.28 20.4Z"
WORD_W, WORD_H, WORD_BASELINE, CAP = 277.87, 36.19, 35.7, 34

# Lockup: the mark is 1.2 cap heights tall, centered on the capitals.
LOCKUP_MARK_H = CAP * 1.2
LOCKUP_MARK_W = MARK_W * LOCKUP_MARK_H / MARK_H
LOCKUP_GAP = CAP * 0.36
_mark_top = WORD_BASELINE - CAP / 2 - LOCKUP_MARK_H / 2
_top = min(0, _mark_top)
_bottom = max(WORD_H, _mark_top + LOCKUP_MARK_H)
LOCKUP_PAD = 1
LOCKUP_W = round(LOCKUP_MARK_W + LOCKUP_GAP + WORD_W + 2 * LOCKUP_PAD, 2)
LOCKUP_H = round(_bottom - _top + 2 * LOCKUP_PAD, 2)

TAGLINE = "Native UI, baked at build time"


def mark(color):
    return f'<path fill="{color}" d="{MARK}"/>'


def placed_mark(cx, cy, width, color):
    s = width / MARK_W
    return (f'<g transform="translate({cx:g} {cy:g}) scale({s:.4f}) translate({-MARK_CX:g} {-MARK_CY:g})">'
            f'{mark(color)}</g>')


def wordmark(ink):
    return f'<path fill="{ink}" d="{WORD}"/>'


def lockup(accent, ink):
    ox, oy = LOCKUP_PAD, LOCKUP_PAD - _top
    cx = ox + LOCKUP_MARK_W / 2
    cy = oy + _mark_top + LOCKUP_MARK_H / 2
    wx = ox + LOCKUP_MARK_W + LOCKUP_GAP
    return (placed_mark(round(cx, 3), round(cy, 3), LOCKUP_MARK_W, accent)
            + f'<g transform="translate({wx:.3f} {oy:.3f})">{wordmark(ink)}</g>')


def svg(w, h, body, fill_none=True):
    f = ' fill="none"' if fill_none else ""
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w} {h}"{f}>\n  {body}\n</svg>\n'


def mark_svg(color):
    return svg(64, 64, placed_mark(32, 32, 58, color))


def chip_svg(shape="rounded"):
    """Dark chip + mark; favicon / PWA / Android legacy."""
    bg = {"rounded": f'<rect width="128" height="128" rx="28" fill="{INK}"/>',
          "circle": f'<circle cx="64" cy="64" r="64" fill="{INK}"/>',
          "square": f'<rect width="128" height="128" fill="{INK}"/>'}[shape]
    w = 72 if shape == "circle" else 92
    return svg(128, 128, bg + placed_mark(64, 64, w, TANGERINE))


def app_icon_svg(mark_ratio=0.56):
    """Full-bleed square; the OS applies its own mask (iOS, Play Store, maskable PWA)."""
    return svg(1024, 1024, f'<rect width="1024" height="1024" fill="{INK}"/>'
               + placed_mark(512, 512, 1024 * mark_ratio, TANGERINE), fill_none=False)


def macos_icon_svg():
    """macOS Big Sur+ grid: 824px rounded square inside a 1024 canvas."""
    return svg(1024, 1024, f'<rect x="100" y="100" width="824" height="824" rx="185" fill="{INK}"/>'
               + placed_mark(512, 512, 824 * 0.56, TANGERINE))


def social_svg(w, h):
    lw = w * 0.64
    s = lw / LOCKUP_W
    lh = LOCKUP_H * s
    top = h / 2 - lh / 2 - h * 0.05
    text_y = top + lh + h * 0.13
    return svg(w, h,
               f'<rect width="{w}" height="{h}" fill="{INK}"/>'
               f'<g transform="translate({(w - lw) / 2:.1f} {top:.1f}) scale({s:.4f})">{lockup(TANGERINE, CREAM)}</g>'
               f'<text x="{w / 2}" y="{text_y:.1f}" text-anchor="middle" fill="{CREAM}" fill-opacity="0.6" '
               f'font-family="-apple-system, \'SF Pro Text\', \'Helvetica Neue\', Arial, sans-serif" '
               f'font-size="{h * 0.055:.0f}" letter-spacing="0.5">{TAGLINE}</text>',
               fill_none=False)


# ── Rasterizing ─────────────────────────────────────────────────────────────
TMP = tempfile.mkdtemp(prefix="bakenative-logo-")


def with_bg(svg_text, color):
    head, rest = svg_text.split(">", 1)
    return f'{head}><rect x="-10000" y="-10000" width="20000" height="20000" fill="{color}"/>{rest}'


def render(svg_text, out, w, h=None, transparent=True):
    """Rasterize at exactly w×h with real alpha.

    qlmanage flattens onto white, so transparent art is rendered twice (on white and
    on black) and the alpha is recovered from the difference: W - B = 255·(1 - a).
    """
    if not transparent:
        return _render(svg_text, out, w, h)
    black = os.path.join(TMP, "black.png")
    _render(with_bg(svg_text, "#FFFFFF"), out, w, h)
    _render(with_bg(svg_text, "#000000"), black, w, h)
    pw, ph, wd = decode_png(out)
    _, _, bd = decode_png(black)
    rgba = bytearray(len(wd))
    for i in range(0, len(wd), 4):
        a = 255 - max(wd[i] - bd[i], wd[i + 1] - bd[i + 1], wd[i + 2] - bd[i + 2], 0)
        if a:
            rgba[i] = min(255, bd[i] * 255 // a)
            rgba[i + 1] = min(255, bd[i + 1] * 255 // a)
            rgba[i + 2] = min(255, bd[i + 2] * 255 // a)
            rgba[i + 3] = a
    encode_png(out, pw, ph, bytes(rgba), rgba=True)


def _render(svg_text, out, w, h=None):
    """Rasterize at exactly w×h. Non-square art is centered on a square canvas, then cropped."""
    h = h or w
    side = max(w, h)
    if w != h:
        inner = svg_text.split(">", 1)[1].rsplit("</svg>", 1)[0]
        vb = svg_text.split('viewBox="', 1)[1].split('"', 1)[0].split()
        vw, vh = float(vb[2]), float(vb[3])
        vs = max(vw, vh)
        svg_text = (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {vs} {vs}" fill="none">'
                    f'<g transform="translate({(vs - vw) / 2} {(vs - vh) / 2})">{inner}</g></svg>')
    src = os.path.join(TMP, "r.svg")
    with open(src, "w") as f:
        f.write(svg_text)
    subprocess.run(["qlmanage", "-t", "-s", str(side), "-o", TMP, src], check=True, capture_output=True)
    os.makedirs(os.path.dirname(out), exist_ok=True)
    shutil.move(src + ".png", out)
    if w != h:
        subprocess.run(["sips", "-c", str(h), str(w), out], check=True, capture_output=True)
    got = png_size(out)
    assert got == (w, h), f"{out}: expected {w}x{h}, got {got}"


def png_size(path):
    with open(path, "rb") as f:
        return struct.unpack(">II", f.read(24)[16:24])


def decode_png(path):
    """Minimal decoder for qlmanage output (8-bit RGBA, non-interlaced) → (w, h, RGBA bytes)."""
    data = open(path, "rb").read()
    w, h, depth, ctype, _, _, interlace = struct.unpack(">IIBBBBB", data[16:29])
    assert (depth, ctype, interlace) == (8, 6, 0), "expected 8-bit RGBA, non-interlaced"
    idat, i = b"", 8
    while i < len(data):
        n, = struct.unpack(">I", data[i:i + 4])
        if data[i + 4:i + 8] == b"IDAT":
            idat += data[i + 8:i + 8 + n]
        i += 12 + n
    raw, stride, bpp = zlib.decompress(idat), w * 4, 4
    prev, rows = bytearray(stride), []
    for y in range(h):
        ft, line = raw[y * (stride + 1)], bytearray(raw[y * (stride + 1) + 1:(y + 1) * (stride + 1)])
        for x in range(stride):
            a = line[x - bpp] if x >= bpp else 0
            b = prev[x]
            c = prev[x - bpp] if x >= bpp else 0
            if ft == 1: line[x] = (line[x] + a) & 255
            elif ft == 2: line[x] = (line[x] + b) & 255
            elif ft == 3: line[x] = (line[x] + ((a + b) >> 1)) & 255
            elif ft == 4:
                p = a + b - c; pa, pb, pc = abs(p - a), abs(p - b), abs(p - c)
                line[x] = (line[x] + (a if pa <= pb and pa <= pc else b if pb <= pc else c)) & 255
        rows.append(line)
        prev = line
    return w, h, b"".join(rows)


def encode_png(path, w, h, pixels, rgba):
    bpp = 4 if rgba else 3
    raw = b"".join(b"\x00" + pixels[y * w * bpp:(y + 1) * w * bpp] for y in range(h))

    def chunk(t, d):
        return struct.pack(">I", len(d)) + t + d + struct.pack(">I", zlib.crc32(t + d) & 0xFFFFFFFF)
    png = (b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", w, h, 8, 6 if rgba else 2, 0, 0, 0))
           + chunk(b"sRGB", b"\x00") + chunk(b"IDAT", zlib.compress(raw, 9)) + chunk(b"IEND", b""))
    open(path, "wb").write(png)


def flatten_png(path, bg=INK):
    """Drop the alpha channel losslessly (App Store rejects 1024 icons with alpha)."""
    w, h, px = decode_png(path)
    br, bgc, bb = (int(bg[k:k + 2], 16) for k in (1, 3, 5))
    out = bytearray()
    for i in range(0, len(px), 4):
        r, g, b_, al = px[i:i + 4]
        out += bytes(((r * al + br * (255 - al)) // 255, (g * al + bgc * (255 - al)) // 255,
                      (b_ * al + bb * (255 - al)) // 255))
    encode_png(path, w, h, bytes(out), rgba=False)


def write_ico(out, pngs):
    """ICO with embedded PNG frames (supported by every browser and Windows Vista+)."""
    blobs = [open(p, "rb").read() for p in pngs]
    head = struct.pack("<HHH", 0, 1, len(blobs))
    offset, entries = 6 + 16 * len(blobs), b""
    for p, blob in zip(pngs, blobs):
        w, h = png_size(p)
        entries += struct.pack("<BBBBHHII", w % 256, h % 256, 0, 0, 1, 32, len(blob), offset)
        offset += len(blob)
    open(out, "wb").write(head + entries + b"".join(blobs))


def write(path, text):
    path = os.path.join(ROOT, path)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "w") as f:
        f.write(text)
    return path


def P(*parts):
    return os.path.join(ROOT, *parts)


# ── Android vector drawables ────────────────────────────────────────────────
def android_vector(color):
    # A 48dp-wide mark keeps its corners inside the adaptive icon's 66dp safe circle.
    s = 48 / MARK_W
    tx, ty = 54 - MARK_CX * s, 54 - MARK_CY * s
    return f'''<?xml version="1.0" encoding="utf-8"?>
<!-- Generated by docs/logo/generate.py — do not edit by hand. -->
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="108dp" android:height="108dp"
    android:viewportWidth="108" android:viewportHeight="108">
    <group android:translateX="{tx:.3f}" android:translateY="{ty:.3f}" android:scaleX="{s}" android:scaleY="{s}">
        <path android:pathData="{MARK}" android:fillColor="{color}"/>
    </group>
</vector>
'''


ADAPTIVE = '''<?xml version="1.0" encoding="utf-8"?>
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="@color/ic_launcher_background"/>
    <foreground android:drawable="@drawable/ic_launcher_foreground"/>
    <monochrome android:drawable="@drawable/ic_launcher_monochrome"/>
</adaptive-icon>
'''


def main():
    # Clean generated folders (sources live in this script).
    for d in ("svg", "png", "web", "ios", "macos", "android", "social"):
        shutil.rmtree(P(d), ignore_errors=True)

    # 1. SVG sources
    svgs = {
        "bakenative-logo.svg": svg(LOCKUP_W, LOCKUP_H, lockup(ORANGE, INK)),
        "bakenative-logo-dark.svg": svg(LOCKUP_W, LOCKUP_H, lockup(TANGERINE, CREAM)),
        "bakenative-wordmark.svg": svg(WORD_W, WORD_H, wordmark(INK)),
        "bakenative-wordmark-dark.svg": svg(WORD_W, WORD_H, wordmark(CREAM)),
        "bakenative-mark.svg": mark_svg(ORANGE),
        "bakenative-mark-dark.svg": mark_svg(TANGERINE),
        "bakenative-mark-mono.svg": mark_svg("currentColor"),
        "bakenative-app-icon.svg": app_icon_svg(),
        "bakenative-app-icon-macos.svg": macos_icon_svg(),
        "bakenative-og.svg": social_svg(1200, 630),
    }
    for name, text in svgs.items():
        write(f"svg/{name}", text)

    # 2. PNG exports
    for scale in (2, 4):
        for v in ("", "-dark"):
            render(svgs[f"bakenative-logo{v}.svg"], P("png", f"bakenative-logo{v}@{scale}x.png"),
                   round(LOCKUP_W * scale), round(LOCKUP_H * scale))
    for size in (256, 512, 1024):
        render(svgs["bakenative-mark.svg"], P("png", f"bakenative-mark-{size}.png"), size)
        render(svgs["bakenative-mark-dark.svg"], P("png", f"bakenative-mark-dark-{size}.png"), size)
    render(svgs["bakenative-app-icon.svg"], P("png", "bakenative-app-icon-1024.png"), 1024, transparent=False)

    # 3. Web
    fav = chip_svg("rounded")
    write("web/favicon.svg", fav)
    for s in (16, 32, 48):
        render(fav, P("web", f"favicon-{s}x{s}.png"), s)
    write_ico(P("web", "favicon.ico"), [P("web", f"favicon-{s}x{s}.png") for s in (16, 32, 48)])
    os.remove(P("web", "favicon-48x48.png"))
    render(svgs["bakenative-app-icon.svg"], P("web", "apple-touch-icon.png"), 180, transparent=False)
    render(fav, P("web", "icon-192.png"), 192)
    render(fav, P("web", "icon-512.png"), 512)
    render(app_icon_svg(0.5), P("web", "icon-maskable-512.png"), 512, transparent=False)  # mark inside the 80% safe circle
    write("web/site.webmanifest", json.dumps({
        "name": "BakeNative", "short_name": "BakeNative",
        "icons": [
            {"src": "/icon-192.png", "sizes": "192x192", "type": "image/png"},
            {"src": "/icon-512.png", "sizes": "512x512", "type": "image/png"},
            {"src": "/icon-maskable-512.png", "sizes": "512x512", "type": "image/png", "purpose": "maskable"},
        ],
        "theme_color": INK, "background_color": INK, "display": "standalone",
    }, indent=2) + "\n")

    # 4. iOS (Xcode 14+ single-size asset catalog)
    ios = P("ios", "AppIcon.appiconset")
    render(svgs["bakenative-app-icon.svg"], os.path.join(ios, "AppIcon-1024.png"), 1024, transparent=False)
    flatten_png(os.path.join(ios, "AppIcon-1024.png"))
    write("ios/AppIcon.appiconset/Contents.json", json.dumps({
        "images": [{"filename": "AppIcon-1024.png", "idiom": "universal", "platform": "ios", "size": "1024x1024"}],
        "info": {"author": "xcode", "version": 1}}, indent=2) + "\n")

    # 5. macOS (asset catalog + .icns)
    mac = P("macos", "AppIcon.appiconset")
    iconset = os.path.join(TMP, "AppIcon.iconset")
    os.makedirs(iconset)
    images = []
    for pt in (16, 32, 128, 256, 512):
        for scale in (1, 2):
            name = f"icon_{pt}x{pt}{'@2x' if scale == 2 else ''}.png"
            render(svgs["bakenative-app-icon-macos.svg"], os.path.join(mac, name), pt * scale)
            shutil.copy(os.path.join(mac, name), os.path.join(iconset, name))
            images.append({"filename": name, "idiom": "mac", "scale": f"{scale}x", "size": f"{pt}x{pt}"})
    write("macos/AppIcon.appiconset/Contents.json",
          json.dumps({"images": images, "info": {"author": "xcode", "version": 1}}, indent=2) + "\n")
    subprocess.run(["iconutil", "-c", "icns", iconset, "-o", P("macos", "AppIcon.icns")], check=True)

    # 6. Android (adaptive + themed + legacy + Play Store)
    write("android/res/drawable/ic_launcher_foreground.xml", android_vector(TANGERINE))
    write("android/res/drawable/ic_launcher_monochrome.xml", android_vector("#FFFFFFFF"))
    write("android/res/values/ic_launcher_background.xml",
          f'<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    '
          f'<color name="ic_launcher_background">{INK}</color>\n</resources>\n')
    write("android/res/mipmap-anydpi-v26/ic_launcher.xml", ADAPTIVE)
    write("android/res/mipmap-anydpi-v26/ic_launcher_round.xml", ADAPTIVE)
    for dpi, px in (("mdpi", 48), ("hdpi", 72), ("xhdpi", 96), ("xxhdpi", 144), ("xxxhdpi", 192)):
        render(chip_svg("rounded"), P("android", "res", f"mipmap-{dpi}", "ic_launcher.png"), px)
        render(chip_svg("circle"), P("android", "res", f"mipmap-{dpi}", "ic_launcher_round.png"), px)
    render(svgs["bakenative-app-icon.svg"], P("android", "play-store-512.png"), 512, transparent=False)

    # 7. Social
    render(svgs["bakenative-og.svg"], P("social", "og-image.png"), 1200, 630, transparent=False)
    render(social_svg(1280, 640), P("social", "github-social-preview.png"), 1280, 640, transparent=False)

    # The docs site and brownfield hosts ship these same exports.
    public = P("..", "public")
    shutil.copytree(P("web"), public, dirs_exist_ok=True)
    for asset in ("bakenative-logo", "bakenative-logo-dark", "bakenative-mark", "bakenative-mark-dark"):
        shutil.copy(P("svg", asset + ".svg"), public)
    shutil.copy(P("social", "og-image.png"), public)
    examples = P("..", "..", "examples")
    shutil.copytree(ios, os.path.join(examples, "ios-brownfield", "App", "Assets.xcassets", "AppIcon.appiconset"),
                    dirs_exist_ok=True)
    shutil.copytree(P("android", "res"), os.path.join(examples, "android-brownfield", "app", "src", "main", "res"),
                    dirs_exist_ok=True)

    shutil.rmtree(TMP, ignore_errors=True)
    print("ok")


if __name__ == "__main__":
    main()
