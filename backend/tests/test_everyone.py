"""Everyone: GET /api/v1/everyone/, what the whole of Pod Pal plays. Rates, shares and averages only."""
import pytest
from beanie import PydanticObjectId

from app.models.decklist import DeckList
from app.models.match import Match, MatchPlayer
from app.models.player import Deck, Player
from app.models.pod import Pod
from app.routers.everyone import everyone_figures
from tests.conftest import auth, make_player

NAMES = ["Alicorn Quill", "Bramble Fenwick", "Corvid Ashgrove", "Dunmore Vale"]
DECK_NAMES = ["Goblin Riot Squad", "Spell Slinger Supreme", "Poison Party", "Second Goblin Pile", "Cube Draft Pile"]
POD_NAMES = ["Thursday Night Coven", "Basement Brawlers"]
KRENKO_ART = "https://cards.scryfall.io/art_crop/front/k/r/krenko.jpg"
TALRAND_ART = "https://cards.scryfall.io/art_crop/front/t/a/talrand.jpg"
ATRAXA_ART = "https://cards.scryfall.io/art_crop/front/a/t/atraxa.jpg"


async def add_list(deck: Deck, bracket) -> DeckList:
    return await DeckList(deck_id=str(deck.id), player_id=deck.player_id, source="moxfield",
                          url=f"https://moxfield.com/decks/{deck.id}", source_deck_id=str(deck.id),
                          bracket=None if bracket is None else {"bracket": bracket, "rules": 10},
                          bracket_version=1).insert()


def seat(player: Player, deck_id: str, deck_name: str, colors: list[str]) -> MatchPlayer:
    return MatchPlayer(player_id=str(player.id), player_name=player.name, deck_id=deck_id, deck_name=deck_name,
                       deck_colors=colors)


async def add_game(seats: list[MatchPlayer], winner: int, pod: Pod | None = None, **kw) -> Match:
    for i, s in enumerate(seats):
        s.is_winner = i == winner
    return await Match(players=seats, winner_player_id=seats[winner].player_id,
                       winner_deck_id=seats[winner].deck_id, pod_id=str(pod.id) if pod else None, **kw).insert()


async def seed() -> dict:
    p1, p2, p3, p4 = [await make_player(n) for n in NAMES]
    pod_x = await Pod(name=POD_NAMES[0], creator_id=str(p1.id), admin_ids=[str(p1.id)],
                      member_ids=[str(p.id) for p in (p1, p2, p3, p4)]).insert()
    pod_y = await Pod(name=POD_NAMES[1], creator_id=str(p2.id), admin_ids=[str(p2.id)],
                      member_ids=[str(p.id) for p in (p1, p2, p3, p4)]).insert()

    async def deck(name, owner, commander, colors, image=None):
        return await Deck(name=name, player_id=str(owner.id), commander=commander, colors=colors,
                          commander_image_url=image).insert()

    a = await deck(DECK_NAMES[0], p1, "Krenko, Mob Boss", ["R"], KRENKO_ART)
    b = await deck(DECK_NAMES[1], p2, "Talrand, Sky Summoner", ["U"], TALRAND_ART)
    c = await deck(DECK_NAMES[2], p3, "Atraxa, Praetors' Voice", ["G", "W", "U", "B"], ATRAXA_ART)
    d = await deck(DECK_NAMES[3], p4, "Krenko, Mob Boss", ["R"])  # same commander, no art
    draft = await deck(DECK_NAMES[4], p3, "Draft Only Commander", ["G"], "https://img/draft.jpg")
    await add_list(a, 3)
    await add_list(b, 2)
    await add_list(c, 4)
    await add_list(d, None)  # a list with no bracket yet: left out
    await add_list(draft, 5)  # only played in a limited game: left out
    gone = str(PydanticObjectId())  # a deck since deleted

    A, B, C, D, DRAFT = (str(x.id) for x in (a, b, c, d, draft))
    # Pod X: Krenko (first seat) wins
    await add_game([seat(p1, A, DECK_NAMES[0], ["R"]), seat(p2, B, DECK_NAMES[1], ["U"]),
                    seat(p3, C, DECK_NAMES[2], ["W", "U", "B", "G"])], 0, pod_x,
                   duration_seconds=3600, first_player_position=0)
    # Pod Y: Talrand wins, first seat loses
    await add_game([seat(p1, A, DECK_NAMES[0], ["R"]), seat(p2, B, DECK_NAMES[1], ["U"]),
                    seat(p3, C, DECK_NAMES[2], ["W", "U", "B", "G"]), seat(p4, D, DECK_NAMES[3], ["R"])], 1, pod_y,
                   duration_seconds=5400, first_player_position=0)
    # No pod: the deleted deck wins; untimed, no first seat
    await add_game([seat(p1, A, DECK_NAMES[0], ["R"]), seat(p2, D, DECK_NAMES[3], ["R"]),
                    seat(p3, gone, "Long Gone Deck", ["G"])], 2)
    # Pod X: the second Krenko wins, first seat loses
    await add_game([seat(p4, D, DECK_NAMES[3], ["R"]), seat(p2, B, DECK_NAMES[1], ["U"]),
                    seat(p3, C, DECK_NAMES[2], ["W", "U", "B", "G"]), seat(p1, A, DECK_NAMES[0], ["R"])], 0, pod_x,
                   duration_seconds=4200, first_player_position=2, game_mode="commander")
    # Limited: left out of everything
    await add_game([seat(p1, A, DECK_NAMES[0], ["R"]), seat(p2, B, DECK_NAMES[1], ["U"]),
                    seat(p3, DRAFT, DECK_NAMES[4], ["G"])], 0, pod_x,
                   duration_seconds=60000, first_player_position=0, game_mode="limited")
    loner = await make_player("Ezra Podless")
    return {"players": [p1, p2, p3, p4], "loner": loner}


async def everyone(client, viewer):
    r = await client.get("/api/v1/everyone/", headers=auth(viewer))
    assert r.status_code == 200, r.text
    return r


@pytest.mark.asyncio
async def test_needs_a_signed_in_player(client):
    assert (await client.get("/api/v1/everyone/")).status_code == 401
    assert (await client.get("/api/everyone/")).status_code == 401


@pytest.mark.asyncio
async def test_empty(client):
    viewer = await make_player("Viewer")
    body = (await everyone(client, viewer)).json()
    assert body == {
        "average_minutes": None,
        "first_seat_win_rate": None,
        "average_table": None,
        "commanders": [],
        "colors": [{"color": c, "win_rate": None, "share": 0.0} for c in "WUBRG"],
        "brackets": [{"bracket": b, "share": 0.0} for b in range(1, 6)],
    }


@pytest.mark.asyncio
async def test_figures_across_pods_and_none(client):
    world = await seed()
    # A player with no pod sees the same as one in a pod
    body = (await everyone(client, world["loner"])).json()
    assert (await everyone(client, world["players"][0])).json() == body

    # 60, 90 and 70 minutes; the untimed game and the limited game are left out
    assert body["average_minutes"] == 73
    # First seat won one of three games that say who went first
    assert body["first_seat_win_rate"] == 33.3
    # 3 + 4 + 3 + 4 seats over four games
    assert body["average_table"] == 3.5


@pytest.mark.asyncio
async def test_commanders(client):
    world = await seed()
    body = (await everyone(client, world["loner"])).json()
    assert body["commanders"] == [
        # Two decks, seven seats, two wins; art from the deck that has it
        {"name": "Krenko, Mob Boss", "image_url": KRENKO_ART, "colors": ["R"], "win_rate": 28.6},
        # Level with Atraxa on seats: the better win rate goes first
        {"name": "Talrand, Sky Summoner", "image_url": TALRAND_ART, "colors": ["U"], "win_rate": 33.3},
        {"name": "Atraxa, Praetors' Voice", "image_url": ATRAXA_ART, "colors": ["W", "U", "B", "G"], "win_rate": 0.0},
    ]
    names = [c["name"] for c in body["commanders"]]
    assert "Draft Only Commander" not in names  # limited


@pytest.mark.asyncio
async def test_colors(client):
    world = await seed()
    body = (await everyone(client, world["loner"])).json()
    # Seats by snapshot colours: W 3, U 6, B 3, R 7, G 4 (the deleted deck's seat counts here), 23 in all
    assert body["colors"] == [
        {"color": "W", "win_rate": 0.0, "share": 13.0},
        {"color": "U", "win_rate": 16.7, "share": 26.1},
        {"color": "B", "win_rate": 0.0, "share": 13.0},
        {"color": "R", "win_rate": 28.6, "share": 30.4},
        {"color": "G", "win_rate": 25.0, "share": 17.4},
    ]


@pytest.mark.asyncio
async def test_brackets(client):
    world = await seed()
    body = (await everyone(client, world["loner"])).json()
    # Three decks played have a bracket (2, 3, 4); the list without one and the draft deck's are left out
    assert body["brackets"] == [
        {"bracket": 1, "share": 0.0},
        {"bracket": 2, "share": 33.3},
        {"bracket": 3, "share": 33.3},
        {"bracket": 4, "share": 33.3},
        {"bracket": 5, "share": 0.0},
    ]


@pytest.mark.asyncio
async def test_no_names_or_counts(client):
    world = await seed()
    response = await everyone(client, world["loner"])
    text = response.text
    for name in NAMES + DECK_NAMES + POD_NAMES + ["Long Gone Deck", "Ezra Podless"]:
        assert name not in text, name
    for player in world["players"]:
        assert str(player.id) not in text

    body = response.json()
    assert set(body) == {"average_minutes", "first_seat_win_rate", "average_table", "commanders", "colors", "brackets"}
    assert all(set(c) == {"name", "image_url", "colors", "win_rate"} for c in body["commanders"])
    assert all(set(c) == {"color", "win_rate", "share"} for c in body["colors"])
    assert all(set(b) == {"bracket", "share"} for b in body["brackets"])
    for word in ("game", "count", "seat", "total", "played", "wins"):
        assert f'"{word}' not in text


@pytest.mark.asyncio
async def test_top_ten_by_seats_then_win_rate_then_name(client):
    players = [await make_player(n) for n in ("P1", "P2", "P3")]
    decks = {}
    matches = []
    # Commander i is played in 12 - i games; ties on seats at the bottom fall to win rate, then name
    for i in range(12):
        deck = Deck(id=PydanticObjectId(), name=f"d{i}", player_id=str(players[0].id), commander=f"C{i:02d}")
        decks[str(deck.id)] = deck
    ids = list(decks)
    for i, deck_id in enumerate(ids[:10]):
        for _ in range(12 - i):
            matches.append(Match(players=[MatchPlayer(player_id=str(players[0].id), player_name="P1", deck_id=deck_id,
                                                      deck_name="x"),
                                          MatchPlayer(player_id=str(players[1].id), player_name="P2", deck_id="none",
                                                      deck_name="x")],
                                 winner_player_id=str(players[1].id), winner_deck_id="none"))
    # C10 and C11 level with C09 on seats (3): C11 has a win, C10 and C09 tie and go by name
    for deck_id, wins in ((ids[10], 0), (ids[11], 1)):
        for g in range(3):
            winner = players[0] if g < wins else players[1]
            matches.append(Match(players=[MatchPlayer(player_id=str(players[0].id), player_name="P1", deck_id=deck_id,
                                                      deck_name="x"),
                                          MatchPlayer(player_id=str(players[1].id), player_name="P2", deck_id="none",
                                                      deck_name="x")],
                                 winner_player_id=str(winner.id), winner_deck_id="x"))
    figures = everyone_figures(matches, decks, {})
    assert [c["name"] for c in figures["commanders"]] == [f"C{i:02d}" for i in range(9)] + ["C11"]
