"""Fill the new card fields (mana cost, colours, mana production, game changer, keywords,
oracle text) on every linked list and every saved version, from Scryfall. Safe to run again.

    docker exec -w /app mtg-backend /app/.venv/bin/python -m scripts.backfill_deck_card_data
"""
import asyncio

import httpx

from app.database import init_db
from app.models.decklist import DeckList, DeckListVersion
from app.services.decklists.scryfall_cards import enrich_cards


async def main() -> None:
    await init_db()
    async with httpx.AsyncClient(timeout=30.0, follow_redirects=True) as client:
        for model in (DeckList, DeckListVersion):
            docs = await model.find_all().to_list()
            for doc in docs:
                await enrich_cards(doc.cards, client)
                if isinstance(doc, DeckList):
                    doc.bracket = None
                    doc.bracket_version = None
                await doc.save()
                print(model.__name__, doc.deck_id, len(doc.cards), "cards")
                await asyncio.sleep(0.2)


if __name__ == "__main__":
    asyncio.run(main())
