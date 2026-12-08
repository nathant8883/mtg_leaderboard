"""Reading what people type into the /podpal night form."""
import re
from datetime import datetime, timezone
from typing import Optional
from zoneinfo import ZoneInfo

import dateparser


def parse_when(text: str, zone: str, now: Optional[datetime] = None) -> Optional[datetime]:
    """'Tuesday 6pm', 'tomorrow 7', 'Dec 12 6:30pm' in the pod's timezone -> naive UTC. None if unreadable."""
    settings = {
        "TIMEZONE": zone,
        "TO_TIMEZONE": "UTC",
        "RETURN_AS_TIMEZONE_AWARE": True,
        "PREFER_DATES_FROM": "future",
    }
    if now:
        settings["RELATIVE_BASE"] = now.replace(tzinfo=timezone.utc).astimezone(ZoneInfo(zone)).replace(tzinfo=None)
    parsed = dateparser.parse(text.strip(), settings=settings)
    if not parsed:
        return None
    return parsed.astimezone(timezone.utc).replace(tzinfo=None)


LENGTH_PART = re.compile(r"(\d+(?:\.\d+)?)\s*(h|hr|hrs|hour|hours|m|min|mins|minute|minutes)\b", re.I)


def parse_length(text: str) -> Optional[int]:
    """'3h', '3.5 hours', '3h30m', '3:30', '210' (minutes) -> minutes. None if unreadable."""
    text = (text or "").strip()
    if not text:
        return None
    clock = re.fullmatch(r"(\d+):(\d{1,2})", text)
    if clock:
        return int(clock.group(1)) * 60 + int(clock.group(2))
    if re.fullmatch(r"\d+(\.\d+)?", text):
        value = float(text)
        return round(value * 60) if value <= 12 else round(value)  # "4" is hours, "210" is minutes
    total = 0.0
    for amount, unit in LENGTH_PART.findall(text):
        total += float(amount) * (60 if unit.lower().startswith("h") else 1)
    return round(total) or None
