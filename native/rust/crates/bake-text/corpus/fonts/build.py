"""Build the single OFL fixture face from the four upstream TTFs listed in README.md."""

from copy import deepcopy
import json
from pathlib import Path
import sys
from tempfile import TemporaryDirectory

from fontTools.merge import Merger
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.subset import Options, Subsetter
from fontTools.ttLib import TTFont
from fontTools.ttLib.scaleUpem import scale_upem
from fontTools.ttLib.tables._c_m_a_p import CmapSubtable
from fontTools.ttLib.tables.otTables import ScriptRecord
from fontTools.varLib.instancer import instantiateVariableFont

here = Path(__file__).resolve().parent
sources = Path(sys.argv[1])
cases = json.loads((here.parent / "cases.json").read_text())
characters = set(" " + "".join(
    case.get("text", "".join(run["text"] for run in case.get("runs", []))) for case in cases
))
# Keep the joiner's cmap entry and the ligatures that reference it in Noto Emoji.
characters.discard("\u200d")

with TemporaryDirectory() as tmp:
    subsets = []
    source_created = 0
    for face in ("notosanskr", "notosanssc", "notosansarabic", "notoemoji"):
        font = TTFont(sources / f"{face}.ttf")
        source_created = max(source_created, font["head"].created)
        axes = {axis.axisTag: axis.defaultValue for axis in font["fvar"].axes}
        axes["wght"] = 400
        instantiateVariableFont(font, axes, inplace=True)
        scale_upem(font, 2048)

        if face == "notosanskr":
            # Figure space is blank with the advance of a digit.
            cmap = font.getBestCmap()
            figure = "figureSpace"
            font.setGlyphOrder(font.getGlyphOrder() + [figure])
            font["glyf"][figure] = TTGlyphPen(None).glyph()
            font["hmtx"].metrics[figure] = (font["hmtx"].metrics[cmap[ord("0")]][0], 0)
            for table in font["cmap"].tables:
                if table.isUnicode() and table.format in (4, 12):
                    table.cmap[0x2007] = figure

        if face in ("notosanskr", "notosanssc"):
            # Isolate wrap rules from engine-specific application of CJK spacing features.
            for record in font["GSUB"].table.FeatureList.FeatureRecord:
                if record.FeatureTag == "calt":
                    record.Feature.LookupListIndex = []
            gpos = font["GPOS"].table
            for record in gpos.ScriptList.ScriptRecord:
                if record.ScriptTag == "latn":
                    continue
                script = record.Script
                for lang in [script.DefaultLangSys, *(r.LangSys for r in script.LangSysRecord)]:
                    if lang is not None:
                        lang.FeatureIndex = [i for i in lang.FeatureIndex
                                             if gpos.FeatureList.FeatureRecord[i].FeatureTag != "kern"]

        cmap = font.getBestCmap()
        used = {c for c in characters if ord(c) in cmap}
        characters -= used
        if face == "notoemoji":
            used.update("\u200d\ufe0f")
        for tag in ("vhea", "vmtx", "BASE", "STAT", "DSIG", "VORG"):
            if tag in font:
                del font[tag]
        options = Options()
        options.layout_features = ["*"]
        subset = Subsetter(options=options)
        subset.populate(text="".join(sorted(used)))
        subset.subset(font)
        if face == "notoemoji":
            # The corpus puts emoji inside Latin text. Some shapers assign those runs
            # to Latin and others use DFLT. Register the same ccmp lookups for both.
            scripts = font["GSUB"].table.ScriptList.ScriptRecord
            default = next(record.Script for record in scripts if record.ScriptTag == "DFLT")
            latin = ScriptRecord()
            latin.ScriptTag = "latn"
            latin.Script = deepcopy(default)
            scripts.append(latin)
        path = Path(tmp, f"{face}.ttf")
        font.save(path)
        subsets.append(path)

    if characters - {"\t", "\n"}:
        raise ValueError(f"Missing glyphs for {sorted(characters)!r}")
    font = Merger().merge([str(path) for path in subsets])

for record in font["name"].names[:]:
    if record.nameID in (1, 2, 3, 4, 6, 16, 17, 18, 21, 22):
        font["name"].removeNames(record.nameID, record.platformID, record.platEncID, record.langID)
for ident, value in [(1, "Bake Corpus Sans"), (2, "Regular"), (3, "Bake Corpus Sans 1.0"),
                     (4, "Bake Corpus Sans Regular"), (6, "BakeCorpusSans-Regular")]:
    font["name"].setName(value, ident, 3, 1, 1033)

# Keep the heart with VS16 in the bundled outline face.
uvs = CmapSubtable.newSubtable(14)
uvs.platformID, uvs.platEncID, uvs.language = 0, 5, 0xFF
uvs.cmap = {}
uvs.uvsDict = {0xFE0F: [(0x2764, None)]}
font["cmap"].tables.append(uvs)
# The merger sets both timestamps to the current time.
font.recalcTimestamp = False
font["head"].created = font["head"].modified = source_created
font.save(here / "BakeCorpusSans-Regular.ttf")
