"""Build the parity5 right-to-left test faces (Bake Parity Hebrew / Bake Parity Arabic Regular)
from upstream Noto Sans Hebrew and Noto Sans Arabic (OFL 1.1, OFL.txt).

The same recipe as build.py (a static wght=400 instance, wdth=100, fixed name table and
timestamps), subset to the Hebrew and Arabic blocks (with their presentation forms and the
layout features that join and position them). The RTL screen lists them after Bake Parity Sans,
so Latin, digits and punctuation keep that face and only Hebrew / Arabic letters fall back to
these (by family list, on every target: no system fallback).

  python build_rtl.py /path/to/NotoSansHebrew[wdth,wght].ttf /path/to/NotoSansArabic[wdth,wght].ttf
                                                                        (FontTools 4.x)
Upstream (google/fonts b38c5c93af322c45f633e17ac440ec1e6c94d489, the commit build.py pins):
  ofl/notosanshebrew/NotoSansHebrew[wdth,wght].ttf
  ofl/notosansarabic/NotoSansArabic[wdth,wght].ttf
"""

import sys
from pathlib import Path

from fontTools.subset import Options, Subsetter
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont

here = Path(__file__).resolve().parent

# Joiners and directional marks shape with the letters.
MARKS = [0x200C, 0x200D, 0x200E, 0x200F, 0x061C]
FACES = [
    ("Bake Parity Hebrew", "BakeParityHebrew", [(0x0590, 0x05FF), (0xFB1D, 0xFB4F)]),
    ("Bake Parity Arabic", "BakeParityArabic", [(0x0600, 0x06FF), (0x0750, 0x077F), (0x08A0, 0x08FF), (0xFB50, 0xFDFF), (0xFE70, 0xFEFF)]),
]


def build(source: str, family: str, ps: str, ranges) -> None:
    font = TTFont(source)
    axes = {axis.axisTag: axis.defaultValue for axis in font["fvar"].axes}
    axes["wght"] = 400
    if "wdth" in axes:
        axes["wdth"] = 100
    instantiateVariableFont(font, axes, inplace=True)
    for tag in ("STAT", "DSIG"):
        if tag in font:
            del font[tag]
    cmap = font.getBestCmap()
    wanted = {c for a, b in ranges for c in range(a, b + 1)} | set(MARKS)
    options = Options()
    options.layout_features = ["*"]
    options.name_IDs = ["*"]
    subset = Subsetter(options=options)
    subset.populate(unicodes=sorted(c for c in wanted if c in cmap))
    subset.subset(font)
    for record in font["name"].names[:]:
        if record.nameID in (1, 2, 3, 4, 6, 16, 17, 18, 21, 22, 25):
            font["name"].removeNames(record.nameID, record.platformID, record.platEncID, record.langID)
    for ident, value in [(1, family), (2, "Regular"), (3, f"{family} 1.0"), (4, f"{family} Regular"), (6, f"{ps}-Regular")]:
        font["name"].setName(value, ident, 3, 1, 1033)
    font.recalcTimestamp = False
    font["head"].modified = font["head"].created
    font.save(here / f"{ps}-Regular.ttf")
    print(family, len(font.getBestCmap()), "code points")


for path, (family, ps, ranges) in zip(sys.argv[1:3], FACES):
    build(path, family, ps, ranges)
