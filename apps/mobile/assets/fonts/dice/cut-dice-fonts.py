"""Cuts the dice's static fonts from the website's variable fonts, so a die's number on the phone
is the same glyph the website draws (packages/core/src/dice).

  uv run --no-project --with fonttools --with brotli python -I cut-dice-fonts.py ../../../../web/public/fonts .

Loaded at run time by Skia (src/features/dice/diceFonts.ts), not embedded in the app build.
"""
import sys
from pathlib import Path

from fontTools.ttLib import TTFont
from fontTools.varLib import instancer

src, out = Path(sys.argv[1]), Path(sys.argv[2])
ARCHIVO = src / "Archivo-latin.woff2"
ECZAR = src / "Eczar-latin.woff2"

CUTS = {
    "Archivo-300": (ARCHIVO, {"wght": 300, "wdth": 100}),
    "Archivo-700": (ARCHIVO, {"wght": 700, "wdth": 100}),
    "Archivo-800": (ARCHIVO, {"wght": 800, "wdth": 100}),
    "Archivo-900": (ARCHIVO, {"wght": 900, "wdth": 100}),
    "Eczar-700": (ECZAR, {"wght": 700}),
}

for name, (source, location) in CUTS.items():
    font = instancer.instantiateVariableFont(TTFont(source), location, inplace=False, updateFontNames=False)
    assert "fvar" not in font, f"{name} is still variable"
    font.flavor = None
    font.recalcTimestamp = False
    font.save(out / f"{name}.ttf")
