"""Response models for deck power and the pod's power rankings."""
from datetime import date
from typing import Dict, List, Literal, Optional

from app.schemas.base import ApiModel


class PowerDot(ApiModel):
    deck_id: str
    player_id: str
    power: float


class PowerComponent(ApiModel):
    key: str
    count: int
    cards: List[str]
    # combos only: the chance of a combo online by turn 6 (a goldfish floor), 0 to 1; null on the others
    combo_odds: Optional[float] = None


class PowerSaltItem(ApiModel):
    kind: Literal["combo", "card"]
    cards: List[str]
    salt: float


class PowerSaltDot(ApiModel):
    deck_id: str
    player_id: str
    salt: float


class PowerSalt(ApiModel):
    top: float
    items: List[PowerSaltItem]
    total: Optional[float]  # the Salt Sum: every played card's EDHREC salt × copies; null with card salt off
    rank: Optional[int]  # saltiest first among the pod's lists; null outside the pod or with card salt off
    ranked_of: int
    pod: List[PowerSaltDot]  # every list in the pod, for the strip


class PowerManaBase(ApiModel):
    """Whether the list can cast its spells, by Frank Karsten's numbers for 99-card decks."""
    score: float  # 0 to 10, one decimal
    lands: float  # lands, a spell/land MDFC counting 0.38
    recommended_lands: float  # Karsten's land count for the list's curve and cheap draw and ramp
    untapped: float  # share of lands that enter untapped, 0 to 1
    sources: float  # average share of the coloured sources its spells want, 0 to 1


class PowerOpponent(ApiModel):
    deck_id: str
    deck_name: str
    player_name: str
    commander_image_url: Optional[str]
    games: int
    wins: int
    their_wins: int
    # each game against this deck, oldest first: "win" this deck won, "loss" that deck won, "other" a third deck did
    results: List[Literal["win", "loss", "other"]]


class PowerHistoryGame(ApiModel):
    date: date
    power: float  # the composite power after this game, as `power` shows it
    won: bool


class PowerHistory(ApiModel):
    start: float  # where the composite power started: the list score, or the pod's average list without one
    games: List[PowerHistoryGame]  # oldest first; the last one's power is the deck's power


class PowerPrecons(ApiModel):
    """Recent Commander precons, scored the same way as a list."""
    median: float
    low: float  # 10th percentile of the precons' list scores
    high: float  # 90th percentile
    scores: List[float]  # every precon's list score, lowest first, for the strip
    beats: Optional[int]  # percent of precons the list scores above, a tie counting half; null with no list
    counts: Dict[str, float]  # the precons' median per Construction row; "curve" is the average mana value,
    # "synergy" a fraction and "mana_base" 0 to 10


class PowerPreconMark(ApiModel):
    median: float
    low: float
    high: float


class DeckPower(ApiModel):
    power: Optional[float]
    list: Optional[float]  # no default: a class attribute named `list` would shadow the builtin below
    results: Optional[float]
    games: int
    wins: int
    expected_wins: Optional[float]  # an average deck's wins at the same tables, in the same pilot's hands
    vs_meta: Optional[float]  # (wins - expected_wins) / games: win rate above an average deck
    performance: Optional[Literal["over", "under", "even"]]  # beyond one standard deviation of luck, or not
    rank: Optional[int]
    ranked_of: int
    pod: List[PowerDot]
    card_count: Optional[int]
    average_mana_value: Optional[float]  # of the spells, lands and commander left out; null with no list
    components: List[PowerComponent]
    synergy: Optional[float]  # EDHREC synergy of the spells with the commander, a fraction (0.12 is +12%); null when absent
    mana_base: Optional[PowerManaBase]  # null with no list
    salt: Optional[PowerSalt]
    opponents: List[PowerOpponent]
    cards_hidden: bool
    precons: Optional[PowerPrecons]  # null without a precon baseline
    history: Optional[PowerHistory]  # the composite power game by game; null with no games
    pilot: Optional[float]  # the owner's skill in power points, one decimal; null without a rated game in the pod


class PowerSeason(ApiModel):
    number: int
    label: str


class PowerRankedDeck(ApiModel):
    deck_id: str
    deck_name: str
    commander: str
    commander_image_url: Optional[str]
    player_id: str
    player_name: str
    power: float
    bracket: Optional[int]  # the rules bracket of its list; null without one
    move: Optional[float]  # power now minus before the pod's last game night; null when it held or is new


class PowerRankings(ApiModel):
    current_season: Optional[PowerSeason]
    decks: List[PowerRankedDeck]
    precons: Optional[PowerPreconMark]  # where a recent precon's list scores


class StyleCounts(ApiModel):
    """A list's Construction counts (an average per list for the pod), its combo odds by turn 6 and its curve."""
    game_changers: Optional[float]
    combos: Optional[float]
    fast_mana: Optional[float]
    tutors: Optional[float]
    interaction: Optional[float]
    free_interaction: Optional[float]
    draw_engines: Optional[float]
    ramp: Optional[float]
    combo_odds: Optional[float]
    curve: Optional[float]


class StyleTypes(ApiModel):
    """The 99 by type, the commander out, each card once by its front face's first type that fits."""
    lands: float
    creatures: float
    spells: float  # instants and sorceries
    artifacts: float
    enchantments: float
    planeswalkers: float


class StyleDeck(ApiModel):
    deck_id: str
    deck_name: str
    speed: float  # 0 to 1, from the list: a low curve, cheap ramp, fast mana, combo odds by turn 6
    interaction: float  # 0 to 1, from the list's interaction and free interaction
    strategy: Literal["combo", "control", "creatures", "big_mana", "midrange"]
    colors: List[str]
    bracket: Optional[int]  # the rules bracket of its list
    list: float  # its Deck list score, 1 to 10 as the Power tab shows it
    counts: StyleCounts
    commander_image_url: Optional[str]
    types: StyleTypes  # the 99 by type
    synergy: Optional[float]  # the share its commander's page counts as on-theme, 0 to 1
    salt: Optional[float]  # its Salt Sum; null with card salt off


class StyleSpread(ApiModel):
    mean: float
    sd: float
    min: float
    max: float


class StyleCountSpreads(ApiModel):
    game_changers: Optional[StyleSpread]
    combos: Optional[StyleSpread]
    fast_mana: Optional[StyleSpread]
    tutors: Optional[StyleSpread]
    interaction: Optional[StyleSpread]
    free_interaction: Optional[StyleSpread]
    draw_engines: Optional[StyleSpread]
    ramp: Optional[StyleSpread]
    combo_odds: Optional[StyleSpread]
    curve: Optional[StyleSpread]



class StyleTypeSpreads(ApiModel):
    lands: StyleSpread
    creatures: StyleSpread
    spells: StyleSpread
    artifacts: StyleSpread
    enchantments: StyleSpread
    planeswalkers: StyleSpread


class StyleSaltiest(ApiModel):
    """The card that adds the most salt across a player's lists."""
    name: str
    scryfall_id: Optional[str]
    salt: float
    decks: int  # of their listed decks with it


class StylePod(ApiModel):
    decks: int  # the pod's enabled listed decks
    speed: StyleSpread
    interaction: StyleSpread
    list: StyleSpread
    counts: StyleCountSpreads  # each count's spread over the pod's listed decks
    types: StyleTypeSpreads
    synergy: Optional[StyleSpread]
    salt: Optional[StyleSpread]
    salts: List[float]  # every listed deck's Salt Sum, lowest first


class PlayerStyle(ApiModel):
    player_id: str
    decks: List[StyleDeck]  # the player's enabled listed decks in the pod, by name
    pod: Optional[StylePod]  # null when the pod has no listed deck
    saltiest: Optional[StyleSaltiest] = None
