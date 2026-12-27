"""Cuts the letters whose shadows cross the desert out of the display typeface.

Usage: python scripts/bake-word.py RobotoFlex.ttf client/src/world/word.json   (needs fonttools)

Writes plain outlines in thousandths of the cap height: { cut: { letter: [advance, [x, y, ...], ...] } }.
Letters on sand need even strokes and open counters, so both cuts are heavier in the joints than the headlines.
"""
import json
import sys

from fontTools.pens.recordingPen import DecomposingRecordingPen
from fontTools.ttLib import TTFont
from fontTools.ttLib.removeOverlaps import removeOverlaps
from fontTools.varLib import instancer

LETTERS = sorted(set("ПРОЕКТЫ" + "PROJECTS"))
CUTS = {
    "wide": dict(wdth=112, wght=960, opsz=24, slnt=0, GRAD=0),
    "tall": dict(wdth=25, wght=760, opsz=40, slnt=0, GRAD=0),
}
TOLERANCE = 0.004  # of the cap height


def flatten(pen, cap):
    contours, line = [], []

    def curve(a, b, c):
        bend = ((a[0] - 2 * b[0] + c[0]) ** 2 + (a[1] - 2 * b[1] + c[1]) ** 2) ** 0.5
        n = max(1, int((bend / (4 * TOLERANCE * cap)) ** 0.5 + 0.999))
        for i in range(1, n + 1):
            t, u = i / n, 1 - i / n
            line.append(tuple(u * u * a[k] + 2 * u * t * b[k] + t * t * c[k] for k in (0, 1)))

    for op, args in pen.value:
        if op == "moveTo":
            line = [args[0]]
        elif op == "lineTo":
            line.append(args[0])
        elif op == "qCurveTo":
            a = line[-1]
            for i in range(len(args) - 1):
                b, last = args[i], i == len(args) - 2
                c = args[i + 1] if last else tuple((args[i][k] + args[i + 1][k]) / 2 for k in (0, 1))
                curve(a, b, c)
                a = c
        elif op in ("closePath", "endPath"):
            points = [tuple(round(v / cap * 1000) for v in p) for p in line]
            points = [p for i, p in enumerate(points) if p != points[i - 1]]
            contours.append([v for p in points for v in p])
    return contours


out = {}
for cut, axes in CUTS.items():
    font = instancer.instantiateVariableFont(
        TTFont(sys.argv[1]),
        {a.axisTag: axes.get(a.axisTag, a.defaultValue) for a in TTFont(sys.argv[1])["fvar"].axes},
    )
    names = {c: font.getBestCmap()[ord(c)] for c in LETTERS}
    removeOverlaps(font, glyphNames=list(names.values()))
    glyphs, cap = font.getGlyphSet(), font["OS/2"].sCapHeight
    out[cut] = {}
    for char, name in names.items():
        pen = DecomposingRecordingPen(glyphs)
        glyphs[name].draw(pen)
        out[cut][char] = [round(glyphs[name].width / cap * 1000), *flatten(pen, cap)]
with open(sys.argv[2], "w", encoding="utf-8") as f:
    json.dump(out, f, ensure_ascii=False, separators=(",", ":"))
print({c: {k: (v[0], sum(len(o) // 2 for o in v[1:])) for k, v in g.items()} for c, g in out.items()})
