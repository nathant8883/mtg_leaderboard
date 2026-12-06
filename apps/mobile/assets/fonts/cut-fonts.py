"""Cuts the static TTFs in this folder from the official variable fonts (see README.md).

  uv run --no-project --with fonttools python -I cut-fonts.py <folder with the two variable fonts> <output folder>

Each file's family, full and PostScript names are set to its file name, so the same
fontFamily string resolves on iOS (name table), Android (file name) and web (useFonts key).
"""
import sys
from pathlib import Path

from fontTools.ttLib import TTFont
from fontTools.varLib import instancer

src, out = Path(sys.argv[1]), Path(sys.argv[2])
out.mkdir(parents=True, exist_ok=True)

ECZAR = src / "Eczar[wght].ttf"
ARCHIVO = src / "Archivo[wdth,wght].ttf"
CONDENSED_WIDTH = 78  # the web mocks' font-stretch: 78%

CUTS = {
    "Eczar-SemiBold": (ECZAR, {"wght": 600}),
    "Eczar-Bold": (ECZAR, {"wght": 700}),
    "Eczar-ExtraBold": (ECZAR, {"wght": 800}),
    "Archivo-Regular": (ARCHIVO, {"wght": 400, "wdth": 100}),
    "Archivo-Medium": (ARCHIVO, {"wght": 500, "wdth": 100}),
    "Archivo-SemiBold": (ARCHIVO, {"wght": 600, "wdth": 100}),
    "ArchivoCondensed-SemiBold": (ARCHIVO, {"wght": 600, "wdth": CONDENSED_WIDTH}),
    "ArchivoCondensed-Bold": (ARCHIVO, {"wght": 700, "wdth": CONDENSED_WIDTH}),
}

# family, subfamily, unique id, full name, PostScript name
RENAMED = {1: None, 2: "Regular", 3: None, 4: None, 6: None}
# typographic and WWS family/subfamily, variations PostScript prefix: they would regroup the files
DROPPED = {16, 17, 21, 22, 25}

for name, (source, location) in CUTS.items():
    font = instancer.instantiateVariableFont(TTFont(source), location, inplace=False, updateFontNames=False)
    assert "fvar" not in font, f"{name} is still variable"
    font.recalcTimestamp = False  # keep the source's modified time, so the same input gives the same bytes

    version = font["name"].getDebugName(5) or ""
    table = font["name"]
    table.names = [record for record in table.names if record.nameID not in DROPPED and record.nameID not in RENAMED]
    for name_id, value in RENAMED.items():
        text = value or (f"{version};{name}" if name_id == 3 else name)
        table.setName(text, name_id, 3, 1, 0x409)  # Windows, Unicode BMP, en-US
        table.setName(text, name_id, 1, 0, 0)  # Macintosh, Roman, English

    # One face per family: style-linked as the regular of its own family, weight class kept
    os2 = font["OS/2"]
    os2.fsSelection = (os2.fsSelection & ~0b100001) | 0b1000000  # clear ITALIC and BOLD, set REGULAR
    font["head"].macStyle &= ~0b11
    if "STAT" in font:
        del font["STAT"]

    font.save(out / f"{name}.ttf")
    check = TTFont(out / f"{name}.ttf")
    names = {i: check["name"].getDebugName(i) for i in (1, 2, 4, 6)}
    assert names == {1: name, 2: "Regular", 4: name, 6: name}, names
    print(f"{name}.ttf  {(out / f'{name}.ttf').stat().st_size:>7} bytes  wght {check['OS/2'].usWeightClass}  width class {check['OS/2'].usWidthClass}  glyphs {check['maxp'].numGlyphs}  {location}")
