"""Recognise a Moxfield, ManaBox or Archidekt deck link."""
import re
from urllib.parse import urlparse

from app.services.decklists.common import DecklistError

_ID = re.compile(r"^[A-Za-z0-9_-]+$")
_NUMBER = re.compile(r"^[0-9]+$")


def parse_link(url: str) -> tuple[str, str, str]:
    """Return (source, deck id, canonical url) for a deck link."""
    text = (url or "").strip()
    if not text:
        raise DecklistError("Paste a Moxfield, ManaBox or Archidekt deck link.")
    if "://" not in text:
        text = "https://" + text
    parsed = urlparse(text)
    host = (parsed.hostname or "").lower()
    if host.startswith("www."):
        host = host[4:]
    parts = [p for p in parsed.path.split("/") if p]

    if host == "moxfield.com" and len(parts) >= 2 and parts[0] == "decks" and _ID.match(parts[1]):
        return "moxfield", parts[1], f"https://moxfield.com/decks/{parts[1]}"
    if host == "manabox.app" and len(parts) >= 2 and parts[0] == "decks" and _ID.match(parts[1]):
        return "manabox", parts[1], f"https://manabox.app/decks/{parts[1]}"
    if host == "archidekt.com" and len(parts) >= 2 and parts[0] == "decks" and _NUMBER.match(parts[1]):
        return "archidekt", parts[1], f"https://archidekt.com/decks/{parts[1]}"
    raise DecklistError("That isn't a Moxfield, ManaBox or Archidekt deck link.")
