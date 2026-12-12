"""Give the app's Eczar cuts a short line box, so iOS centres display text the way Android does.

Eczar's own line box is 1.777em (ascent 1143, descent 634: room for Devanagari marks). React Native on iOS
only centres a line when its lineHeight is at least the font's line box; below that it sits the text on the
line's bottom and crops the tops. Every Eczar line in the app is shorter than 1.777em, so on iOS all display
text rode high and lost its tops. This sets ascent 655 and descent 146: the line box (801) fits inside the
shortest Eczar line the app sets (the life total, 104 on 128), so iOS always centres. Ascent minus descent
stays 509, and Android's baseline depends on nothing else, so Android draws exactly as before.

Run from apps/mobile:  uv run --with fonttools python scripts/eczar-line-metrics.py
"""

from fontTools.ttLib import TTFont

ASCENT, DESCENT = 655, 146
ORIGINAL_SPREAD = 1143 - 634

for cut in ("Eczar-SemiBold", "Eczar-Bold", "Eczar-ExtraBold"):
    path = f"assets/fonts/{cut}.ttf"
    font = TTFont(path)
    hhea, os2 = font["hhea"], font["OS/2"]
    assert hhea.ascent - (-hhea.descent) == ORIGINAL_SPREAD, (cut, hhea.ascent, hhea.descent)
    hhea.ascent, hhea.descent, hhea.lineGap = ASCENT, -DESCENT, 0
    os2.sTypoAscender, os2.sTypoDescender, os2.sTypoLineGap = ASCENT, -DESCENT, 0
    font.save(path)
    print(cut, "ascent", ASCENT, "descent", -DESCENT)
