"""Build the @font-face test faces from Inter 4.001 (OFL 1.1, @fontsource-variable/inter 5.3.0,
files/inter-latin-wght-normal.woff2: the latin subset, one `wght` axis 100..900, UPEM 2048).

  BakeFaceVar.woff2       "Bake Face Var"  the variable face as is (wght 100..900), ASCII only, WOFF2
  BakeFaceVar.ttf         "Bake Face Var"  the same face as TrueType (Android reads no WOFF2)
  BakeFace-Regular.ttf    "Bake Face"      static instance wght=400, ASCII only, TrueType
  BakeFace-Bold.ttf       "Bake Face"      static instance wght=700, ASCII only, TrueType
  BakeFaceVarNamed.ttf    "Bake Face Var"  BakeFaceVar.ttf with its axis named "Weight" (name ID 256),
                                         as shipped fonts name it: a host must find the axis by tag

Subset to U+0020..U+007E (every layout feature kept), fixed name table and timestamps, so the files
are reproducible. Used by the Chromium font-face case (bake-text-windows/tests/font_face.rs) and the
parity5 `font-face` variant.

  python build.py <inter-latin-wght-normal.woff2>   (FontTools 4.x + brotli)
"""

from pathlib import Path
import sys

from fontTools.subset import Options, Subsetter
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont

here = Path(__file__).resolve().parent
src = sys.argv[1]
ASCII = list(range(0x20, 0x7F))


def subset(font):
    options = Options()
    options.layout_features = ["*"]
    options.name_IDs = ["*"]
    options.notdef_outline = True
    s = Subsetter(options=options)
    s.populate(unicodes=ASCII)
    s.subset(font)


def rename(font, family, style, weight):
    name = font["name"]
    full = f"{family} {style}" if style != "Regular" else f"{family} Regular"
    ps = (family + "-" + style).replace(" ", "")
    keep = {0, 7, 8, 9, 11, 12, 13, 14}
    name.names = [n for n in name.names if n.nameID in keep]
    for nid, value in ((1, family), (2, style), (3, f"4.001;BAKE;{ps}"), (4, full), (5, "Version 4.001"), (6, ps), (16, family), (17, style)):
        name.setName(value, nid, 3, 1, 0x409)
    font["OS/2"].usWeightClass = weight
    if "STAT" in font and "fvar" not in font:
        del font["STAT"]
    font["head"].created = font["head"].modified = 3534364800  # 2016-01-01 since 1904 (fixed, reproducible)


def named_axis(font):
    """The variable face with its axis named as shipped fonts name it ("Weight", not the tag):
    `rename` drops the axis name record, and CoreText then reports the tag as the axis name."""
    name = font["name"]
    name.setName("Weight", 256, 3, 1, 0x409)
    font["fvar"].axes[0].axisNameID = 256
    if "STAT" in font:
        font["STAT"].table.DesignAxisRecord.Axis[0].AxisNameID = 256
    return font


var = TTFont(src, recalcTimestamp=False)
missing = [c for c in ASCII if c not in var.getBestCmap()]
assert not missing, missing

for weight, style in ((400, "Regular"), (700, "Bold")):
    f = TTFont(src, recalcTimestamp=False)
    instantiateVariableFont(f, {"wght": weight}, inplace=True)
    subset(f)
    rename(f, "Bake Face", style, weight)
    f.flavor = None
    f.save(here / f"BakeFace-{style}.ttf")

f = TTFont(src, recalcTimestamp=False)
subset(f)
rename(f, "Bake Face Var", "Regular", 400)
# Instance names would point at the old name IDs: keep the axis, drop the named instances.
f["fvar"].instances = []
f.flavor = "woff2"
f.save(here / "BakeFaceVar.woff2")
# The same face unpacked (also: python -c "from fontTools.ttLib import TTFont; f = TTFont('BakeFaceVar.woff2',
# recalcTimestamp=False); f.flavor = None; f.save('BakeFaceVar.ttf')").
f = TTFont(here / "BakeFaceVar.woff2", recalcTimestamp=False)
f.flavor = None
f.save(here / "BakeFaceVar.ttf")
named_axis(TTFont(here / "BakeFaceVar.ttf", recalcTimestamp=False)).save(here / "BakeFaceVarNamed.ttf")
for p in sorted(here.glob("BakeFace*")):
    print(p.name, p.stat().st_size)
