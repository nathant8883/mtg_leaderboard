"""The night's card for Discord, drawn as a picture: each game's winner in a strip of their
commander's art, the night's title, its figures and its top three.

Discord lays out neither a strip of images nor text over art, so the bot posts this picture as the
wrap-up message's attachment. Drawn in the night theme from the tokens (`assets/tokens.json`, made by
`npm run generate -w @podpal/tokens`) with the app's own fonts.
"""
import asyncio
import base64
import io
import json
import logging
import re
from pathlib import Path
from typing import Optional, Sequence

import httpx
from PIL import Image, ImageDraw, ImageFont, ImageOps

from app.services import images

logger = logging.getLogger(__name__)

ASSETS = Path(__file__).resolve().parents[2] / "assets"
NIGHT = json.loads((ASSETS / "tokens.json").read_text())["night"]

SCALE = 2  # Drawn at twice the mock's size, for sharp text on phones
WIDTH = 360
STRIP = 210
PAD = 22
RADIUS = 18
GAP = 2

# Scryfall turns away requests with a generic User-Agent (400)
HEADERS = {"User-Agent": "PodPal/1.0", "Accept": "image/*"}

# Tests swap this for an httpx.MockTransport
transport: Optional[httpx.AsyncBaseTransport] = None

_STORED = re.compile(r"/api(?:/v1)?/images/([0-9a-f]{32})$")


def rgb(token: str) -> tuple[int, int, int]:
    value = NIGHT[token].lstrip("#")
    return int(value[0:2], 16), int(value[2:4], 16), int(value[4:6], 16)


def font(name: str, size: float) -> ImageFont.FreeTypeFont:
    return ImageFont.truetype(str(ASSETS / "fonts" / f"{name}.ttf"), round(size * SCALE))


def px(value: float) -> int:
    return round(value * SCALE)


async def fetch_art(url: Optional[str]) -> Optional[bytes]:
    """A commander's art: from Scryfall, a picture this API stores, or inline. None when it can't be had."""
    if not url:
        return None
    try:
        if url.startswith("data:image/"):
            return base64.b64decode(url.split(",", 1)[1])
        stored = _STORED.search(url)
        if stored:
            found = await images.load(stored.group(1))
            return found[1] if found else None
        if url.startswith(("http://", "https://")):
            async with httpx.AsyncClient(timeout=10, follow_redirects=True, transport=transport, headers=HEADERS) as c:
                r = await c.get(url)
            return r.content if r.status_code < 400 else None
    except Exception:
        logger.warning("Couldn't fetch art for the night's card: %s", url[:120])
    return None


async def fetch_strip(urls: Sequence[Optional[str]]) -> list[Optional[bytes]]:
    """Every slice's art, each address fetched once (a deck that won twice is two slices)."""
    unique = list(dict.fromkeys(u for u in urls if u))
    fetched = dict(zip(unique, await asyncio.gather(*(fetch_art(u) for u in unique))))
    return [fetched.get(u) if u else None for u in urls]


def write(draw: ImageDraw.ImageDraw, x: int, top: float, line: float, text: str, face: ImageFont.FreeTypeFont,
          fill: tuple[int, int, int], align: str = "l") -> None:
    """Text set as CSS sets it in a line box `line` high (mock px) whose top is `top`: the glyphs'
    ascent and descent centred in the box, on their baseline."""
    draw.text((x, baseline(top, line, face)), text, font=face, fill=fill, anchor=f"{align}s")


def baseline(top: float, line: float, face: ImageFont.FreeTypeFont) -> int:
    ascent, descent = face.getmetrics()
    return round(px(top) + (px(line) - (ascent + descent)) / 2 + ascent)


def fit(draw: ImageDraw.ImageDraw, text: str, face: ImageFont.FreeTypeFont, width: int) -> str:
    """The text, cut with an ellipsis to fit the width."""
    if draw.textlength(text, font=face) <= width:
        return text
    while text and draw.textlength(text + "…", font=face) > width:
        text = text[:-1]
    return text.rstrip() + "…"


def wrap(draw: ImageDraw.ImageDraw, text: str, face: ImageFont.FreeTypeFont, width: int, lines: int) -> list[str]:
    """Words onto at most `lines` lines; the last is cut with an ellipsis if they don't all fit."""
    out: list[str] = []
    words = text.split()
    while words and len(out) < lines:
        line = words.pop(0)
        while words and draw.textlength(f"{line} {words[0]}", font=face) <= width:
            line = f"{line} {words.pop(0)}"
        out.append(line)
    if words:
        out[-1] = fit(draw, f"{out[-1]} {' '.join(words)}", face, width)
    return [fit(draw, line, face, width) for line in out]


def slice_art(data: Optional[bytes], size: tuple[int, int]) -> Image.Image:
    """One slice of the strip: the art cropped to fill it, anchored towards the top where the face is."""
    if data:
        try:
            with Image.open(io.BytesIO(data)) as art:
                return ImageOps.fit(art.convert("RGB"), size, Image.Resampling.LANCZOS, centering=(0.5, 0.22))
        except Exception:
            logger.warning("Unreadable art in the night's card")
    return Image.new("RGB", size, rgb("bgRaised"))


def scrim(width: int, height: int) -> Image.Image:
    """The canvas colour over the strip: a little at the top, clear over the faces, then into the card."""
    stops = [(0.0, 0.15), (0.30, 0.0), (0.62, 0.7), (0.88, 1.0), (1.0, 1.0)]
    column = Image.new("L", (1, height))
    for y in range(height):
        t = y / max(height - 1, 1)
        for (t0, a0), (t1, a1) in zip(stops, stops[1:]):
            if t0 <= t <= t1:
                column.putpixel((0, y), round(255 * (a0 + (a1 - a0) * (t - t0) / ((t1 - t0) or 1))))
                break
    layer = Image.new("RGBA", (width, height), rgb("bgCanvas") + (0,))
    layer.putalpha(column.resize((width, height)))
    return layer


def render_night_card(*, when: str, title: str, figures: Sequence[tuple[str, str]],
                      rows: Sequence[tuple[str, str]], art: Sequence[Optional[bytes]]) -> bytes:
    """The card as a PNG. `figures` are (value, word); `rows` are (name, what they did), first place first."""
    when_face, title_face = font("Archivo-SemiBold", 12), font("Eczar-Bold", 28)
    figure_face, word_face = font("Eczar-Bold", 24), font("Archivo-Medium", 11)
    name_face, rank_face, what_face = font("Archivo-SemiBold", 14), font("Eczar-Bold", 15), font("Archivo-Medium", 13)
    inner = px(WIDTH - 2 * PAD)

    measure = ImageDraw.Draw(Image.new("RGB", (1, 1)))
    title_lines = wrap(measure, title, title_face, inner, 2)

    # The block over the strip's foot, top to bottom, in mock pixels
    top = 150
    title_top = top + 12 + 8
    figures_top = title_top + 29.4 * len(title_lines) + 18
    rows_top = figures_top + (24 + 4 + 11 + 18 if figures else 0)
    rows_bottom = rows_top + 15 * len(rows) + 8 * max(len(rows) - 1, 0)
    height = max(rows_bottom + 77, STRIP + 120)

    card = Image.new("RGBA", (px(WIDTH), px(height)), rgb("bgCanvas") + (255,))

    slices = max(len(art), 1)
    slice_width = (px(WIDTH) - px(GAP) * (slices - 1)) / slices
    for i, data in enumerate(art or [None]):
        left = round(i * (slice_width + px(GAP)))
        right = round(i * (slice_width + px(GAP)) + slice_width)
        card.paste(slice_art(data, (right - left, px(STRIP))), (left, 0))
    card.alpha_composite(scrim(px(WIDTH), px(STRIP)), (0, 0))

    draw = ImageDraw.Draw(card)
    x = px(PAD)
    write(draw, x, top, 12, when, when_face, rgb("textSecondary"))
    for i, line in enumerate(title_lines):
        write(draw, x, title_top + 29.4 * i, 29.4, line, title_face, rgb("textPrimary"))

    fx = x
    for value, word in figures:
        write(draw, fx, figures_top, 24, value, figure_face, rgb("textPrimary"))
        write(draw, fx, figures_top + 28, 11, word, word_face, rgb("textTertiary"))
        fx += round(max(draw.textlength(value, font=figure_face), draw.textlength(word, font=word_face))) + px(22)

    ranks = ["rarityMythic", "rarityRare", "rarityUncommon"]
    for i, (name, what) in enumerate(rows):
        # Each row is 15 high; the rank, the name and what they did share the name's baseline
        line = baseline(rows_top + 23 * i + 0.5, 14, name_face)
        draw.text((x, line), str(i + 1), font=rank_face, fill=rgb(ranks[i] if i < 3 else "textTertiary"), anchor="ls")
        what_width = round(draw.textlength(what, font=what_face))
        draw.text((x + inner, line), what, font=what_face, fill=rgb("textSecondary"), anchor="rs")
        name_room = inner - px(24) - what_width - px(12)
        draw.text((x + px(24), line), fit(draw, name, name_face, name_room), font=name_face,
                  fill=rgb("textPrimary"), anchor="ls")

    with Image.open(ASSETS / "knot.png") as knot:
        mark = knot.convert("RGBA").resize((px(22), px(22)), Image.Resampling.LANCZOS)
    card.alpha_composite(mark, (px(WIDTH - 18 - 22), px(height - 16 - 22)))

    corners = Image.new("L", card.size, 0)
    ImageDraw.Draw(corners).rounded_rectangle((0, 0, card.width - 1, card.height - 1), radius=px(RADIUS), fill=255)
    card.putalpha(corners)

    out = io.BytesIO()
    card.save(out, "PNG", optimize=True)
    return out.getvalue()
