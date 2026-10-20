"""Response models for /api/scryfall"""
from app.schemas.base import ApiModel


class CommanderCard(ApiModel):
    """A commander-eligible card from a Scryfall search"""
    name: str
    image_small: str
    image_normal: str | None
    image_art_crop: str | None
    color_identity: list[str]
    type_line: str
    mana_cost: str


class CommanderSearchResponse(ApiModel):
    results: list[CommanderCard]


class CommanderDetailsResponse(ApiModel):
    name: str
    image_small: str | None
    image_normal: str | None
    image_art_crop: str | None
    color_identity: list[str]
    type_line: str
    mana_cost: str
    oracle_text: str


class CommanderPrinting(ApiModel):
    name: str
    set_name: str
    set_code: str
    collector_number: str
    illustration_id: str | None
    image_small: str | None
    image_normal: str | None
    image_art_crop: str | None


class CommanderPrintingsResponse(ApiModel):
    printings: list[CommanderPrinting]
