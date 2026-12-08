"""When outside card data was last pulled, and swapping a collection's contents for a new pull."""
from datetime import datetime, timedelta

from app.models.power_data import DataRefresh

BATCH = 1000


async def is_due(key: str, every: timedelta, model, now: datetime) -> bool:
    """Due with no record of a pull, when the last one is older than `every`, or when nothing is stored."""
    last = await DataRefresh.find_one(DataRefresh.key == key)
    if last is None or now - last.refreshed_at > every:
        return True
    return await model.find_all().count() == 0


async def mark_refreshed(key: str, now: datetime) -> None:
    await DataRefresh.get_pymongo_collection().update_one(
        {"key": key}, {"$set": {"refreshed_at": now}}, upsert=True)


async def replace_all(model, docs: list) -> None:
    await model.get_pymongo_collection().delete_many({})
    for start in range(0, len(docs), BATCH):
        await model.insert_many(docs[start:start + BATCH])
