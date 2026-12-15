"""The Commander Game Changers list (Commander Brackets beta update, 14 December 2026), in its five groups.

Scryfall and Commander Spellbook flag Game Changers but not their group, and the bracket rules count the
Permanent Fast Mana group on its own; they also lag a list change. So this list is ours to keep: change it
with the format panel's updates (check-ins 8 March, 21 June, 4 October and 13 December 2027) and bump
bracket.RULES_VERSION so every list is worked out again.
"""

DISRUPTION = frozenset({
    "Aura Shards", "Braids, Cabal Minion", "Cyclonic Rift", "Drannith Magistrate", "Farewell",
    "Fierce Guardianship", "Force of Will", "Glacial Chasm", "Grand Arbiter Augustin IV", "Humility",
    "Narset, Parter of Veils", "Notion Thief", "Opposition Agent", "Orcish Bowmasters", "Teferi's Protection",
    "Tergrid, God of Fright", "The Tabernacle at Pendrell Vale",
})
TUTORS = frozenset({
    "Crop Rotation", "Demonic Consultation", "Demonic Tutor", "Enlightened Tutor", "Entomb", "Gamble",
    "Gifts Ungiven", "Imperial Seal", "Intuition", "Mystical Tutor", "Natural Order", "Survival of the Fittest",
    "Tainted Pact", "Vampiric Tutor", "Worldly Tutor",
})
RESOURCE_ADVANTAGE = frozenset({
    "Bolas's Citadel", "Field of the Dead", "Griselbrand", "Jeska's Will", "Mana Drain", "Necropotence",
    "Rhystic Study", "Seedborn Muse", "Smothering Tithe", "Sylvan Primordial", "The One Ring",
})
PERMANENT_FAST_MANA = frozenset({
    "Ancient Tomb", "Chrome Mox", "Gaea's Cradle", "Gemstone Caverns", "Grim Monolith", "Lion's Eye Diamond",
    "Mana Vault", "Mishra's Workshop", "Mox Amber", "Mox Diamond", "Mox Opal", "Serra's Sanctum",
})
COMBO_PIECES = frozenset({"Ad Nauseam", "Displacer Kitten", "Thassa's Oracle", "Underworld Breach"})

GAME_CHANGERS = DISRUPTION | TUTORS | RESOURCE_ADVANTAGE | PERMANENT_FAST_MANA | COMBO_PIECES

_LOWER = {name.lower() for name in GAME_CHANGERS}
_FAST_LOWER = {name.lower() for name in PERMANENT_FAST_MANA}


def _faces(name: str) -> tuple[str, str]:
    return name.lower(), name.split(" // ")[0].lower()


def is_game_changer(name: str) -> bool:
    return any(face in _LOWER for face in _faces(name))


def is_fast_mana_game_changer(name: str) -> bool:
    return any(face in _FAST_LOWER for face in _faces(name))
