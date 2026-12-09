"""EDHREC commander pages for the scripts, kept on disk and fetched at least 3 s apart.

EDHREC sees the scripts from the home server's address, which production shares, so every
request waits until 3 s have passed since the last one. A page EDHREC doesn't have is kept as
{"missing": true}, so a re-run asks for nothing.
"""
import asyncio
import json
import time
from pathlib import Path
from typing import Optional

import httpx

from app.services.power.commander_synergy import fetch_page

SPACING = 3.0
_last = 0.0


async def cached_page(slug: str, cache: Path, client: httpx.AsyncClient) -> Optional[dict]:
    """The commander page for `slug` from `cache`, fetched when not kept; None when EDHREC has none."""
    global _last
    cache.mkdir(parents=True, exist_ok=True)
    path = cache / f"{slug}.json"
    if path.exists():
        page = json.loads(path.read_text())
        return None if page.get("missing") else page
    wait = _last + SPACING - time.monotonic()
    if wait > 0:
        await asyncio.sleep(wait)
    try:
        page = await fetch_page(slug, _Spaced(client))
    finally:
        _last = time.monotonic()
    path.write_text(json.dumps(page if page is not None else {"missing": True}))
    return page


class _Spaced:
    """A client whose second request (a redirect) also waits its 3 s."""

    def __init__(self, client: httpx.AsyncClient):
        self.client = client
        self.sent = 0

    async def get(self, url: str, **kw) -> httpx.Response:
        global _last
        if self.sent:
            _last = time.monotonic()
            await asyncio.sleep(SPACING)
        self.sent += 1
        return await self.client.get(url, **kw)
