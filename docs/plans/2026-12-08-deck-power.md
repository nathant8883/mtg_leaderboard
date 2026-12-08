# Deck Power Score Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Turn the deck Bracket tab into a Power tab: a 1–10 composite power score (list analysis as the starting point, opponent-adjusted game results on top), rank in the pod, wins vs expected, combo salt, opponents.

**Architecture:** Pure functions do the maths (`list_score`, `replay`), a per-pod in-memory cache (`pod_power`) loads matches/lists/roles and builds results, one endpoint `GET /api/decks/{id}/power` serves the tab. Card roles come from Scryfall's oracle-tags bulk file, refreshed weekly by the existing decklist scheduler. Bracket rules updated to the Oct 2025 rules and Spellbook's own tag.

**Tech Stack:** FastAPI, Beanie/MongoDB, `openskill` (PlackettLuce), httpx; React + TS + Tailwind v4, recharts optional.

**Spec:** `docs/plans/2026-12-08-deck-power-design.md`

## Global Constraints
- Python ≥3.13 (`backend/pyproject.toml`); new backend dependency: `openskill` only.
- UI copy: labels and numbers only. No helper text, captions, reassurance lines or explanations (Nathan's global rule + memory `ui-no-description-lines`). Never repeat a label inside one component.
- No new guards, caps, rate limits, timeouts-that-stop-work or allow/deny lists without asking Nathan (global rule). The stale-bracket sweep is a plain sequential loop, nothing more.
- Outgoing HTTP: `User-Agent: PodPal/1.0`, `Accept: application/json` (Scryfall requires both).
- Hidden lists: a viewer who can't open the list (`can_view` false) never gets card names — not in components, combos, salt or bracket rows. Counts and numbers are fine.
- Win chance = Plackett-Luce first-place probability computed by us. Never openskill's `predict_win`.
- No writes to the production database. No deploy, no push.
- Tests needing Mongo use `MTG_TEST_MONGO_URL` (default `mongodb://localhost:27099`) and skip when unreachable, like `backend/tests/test_decklists.py`.

## Review Focus
1. Spellbook call failed (`fetch_spellbook` → None): bracket isn't cached; list score must still compute with no combos, and the endpoint must not 500. (Test in Task 5.)
2. A game whose winner seat is a draft deck (`draft-…`) or has no `deck_id`: the game is skipped entirely, not rated with no winner. (Test in Task 4.)
3. Viewer anonymous or with no `current_pod_id`: list-only response (power = list, rank null, no pod strip), no crash. (Test in Task 5.)
4. Deck with no list and no games: `power` null; tab shows a short empty state. (Test in Task 5.)
5. Old cached bracket (rules 2) whose combos lack `speed`/`salt`: list score uses speed 3, salt null. (Test in Task 3.)

---

### Task 1: Bracket rules v3

**Files:**
- Modify: `backend/app/services/decklists/bracket.py`
- Modify: `backend/app/routers/decklists.py:155-194` (move `bracket_for` out; add `"banned"` to `BRACKET_CARD_KEYS`)
- Test: `backend/tests/test_deck_stats_bracket.py`

**Interfaces:**
- Produces: `estimate(cards, spellbook) -> dict` with new keys `banned: list[str]`; combos entries gain `speed: int|None`, `salt: float|None`, `salt_votes: int`, `lock: bool`, `mana_value_needed: int|None`, `bracket_tag: str|None`. `RULES_VERSION = 3`.
- Produces: `async bracket_for(deck_list: DeckList, client: httpx.AsyncClient | None = None) -> dict` (moved into `bracket.py`, same behaviour).
- Produces: `async refresh_stale_brackets(client: httpx.AsyncClient | None = None) -> int` — sequentially recomputes lists whose `bracket` is None, `bracket.rules != RULES_VERSION`, or `bracket_version != version`; returns how many it saved.
- Produces: `TAG_BRACKET = {"E": 1, "C": 2, "O": 2, "P": 3, "S": 3, "R": 4}`.

- [ ] **Step 1: Write failing tests**
  - `test_tutors_no_longer_raise_bracket`: 5 tutors, nothing else → `bracket == 2`, `"tutors" not in reasons`, `len(tutors) == 5`.
  - `test_spellbook_tag_raises_bracket`: spellbook `{"bracketTag": "R", "cards": [], "combos": []}` with no flagged cards → `bracket == 4`, `"spellbook" in reasons`.
  - `test_spellbook_tag_lower_than_rules_keeps_rules`: 4 game changers + tag `"P"` → `bracket == 4`.
  - `test_exhibition_tag_floors_at_two`: tag `"E"` → `bracket == 2`.
  - `test_banned_tag_falls_back_to_combo_tags`: tag `"B"`, `cards: [{"card": {"name": "Mana Crypt"}, "banned": True}]`, one combo with `combo.bracketTag == "R"` → `bracket == 4`, `banned == ["Mana Crypt"]`, `"banned" in reasons`.
  - `test_combo_keeps_speed_salt_lock`: combo entry `{"speed": 5, "lock": False, "definitelyTwoCard": True, "relevant": True, "combo": {"uses": [...2 cards...], "produces": [...], "salt": 3.47, "saltVoteCount": 32, "manaValueNeeded": 3, "bracketTag": "R"}}` → combo dict has `speed == 5`, `salt == 3.47`, `salt_votes == 32`, `mana_value_needed == 3`, `bracket_tag == "R"`, `lock is False`.
  - `test_rules_version_is_3`.
  - Update any existing test asserting the tutor rule.
- [ ] **Step 2:** `cd backend && uv run pytest tests/test_deck_stats_bracket.py -v` → new tests FAIL.
- [ ] **Step 3: Implement in `bracket.py`.** Drop the tutor rule. After our rules: `tag = spellbook.get("bracketTag")`; if `"B"`, use the max `TAG_BRACKET` over `combo.bracketTag` of returned combos (0 if none) and collect `cards[].banned` names; else `TAG_BRACKET.get(tag, 0)`. `bracket = max(2, our_bracket, tag_number)`; add reason `"spellbook"` when `tag_number > our_bracket`, `"banned"` when banned cards exist. Move `bracket_for` here (imports `DeckList`). Add `refresh_stale_brackets` (one shared `httpx.AsyncClient`, loops lists one at a time).
- [ ] **Step 4:** Router imports `bracket_for` from the service; `BRACKET_CARD_KEYS` gains `"banned"`.
- [ ] **Step 5:** `uv run pytest tests/test_deck_stats_bracket.py tests/test_decklists.py -v` → PASS.
- [ ] **Step 6: Commit** `feat: bracket rules follow Oct 2025 brackets and Spellbook's tag; keep combo speed and salt`

### Task 2: Card roles from Scryfall oracle tags

**Files:**
- Create: `backend/app/models/card_role.py`
- Create: `backend/app/services/decklists/card_roles.py`
- Create: `backend/tests/fixtures/oracle_tags_sample.jsonl` (hand-made, ~25 tag lines mirroring the real tree shape)
- Create: `backend/tests/test_card_roles.py`
- Modify: `backend/app/database.py` (register models), `backend/app/services/decklists/scheduler.py`

**Interfaces:**
- Produces: `class CardRoles(Document)`: `oracle_id: str` (unique index), `roles: list[str]`; collection `card_roles`.
- Produces: `class CardRolesRefresh(Document)`: `refreshed_at: datetime`, `source_updated_at: Optional[str]`; collection `card_roles_refresh` (single doc).
- Produces: `roles_from_tags(lines: Iterable[dict]) -> dict[str, set[str]]` (oracle_id → role keys). Role keys: `"tutor"`, `"ramp"`, `"interaction"`, `"free_interaction"`, `"draw_engine"`.
- Produces: `async roles_for(oracle_ids: Iterable[str]) -> dict[str, set[str]]`.
- Produces: `async refresh_if_due(now: datetime | None = None, client: httpx.AsyncClient | None = None) -> bool` (True when it refreshed). Due when no `CardRolesRefresh` or `refreshed_at` older than 7 days.

Tag rules (exact, from the design's "Card-role rules"; every set means the tag **and all descendants** via `child_ids`):
- tutor = `tutor` − `tutor-to` − `tutor-land`
- ramp = `ramp` − `donate-rampant-growth`
- interaction = (`removal` ∪ `counterspell`) − land-only, where land-only = `removal-land` − (`removal-creature` ∪ `removal-artifact` ∪ `removal-enchantment` ∪ `removal-planeswalker` ∪ `removal-nonland` ∪ `sweeper` ∪ `counterspell`)
- free_interaction = `counterspell-free` ∪ `pitch-spell` ∪ `cycle-c20-free-spell`
- draw_engine = `draw-engine`
- A slug missing from the file contributes nothing (no error).

- [ ] **Step 1: Write failing tests** (pure, fixture file):
  - `test_tutor_walks_children_and_drops_land_tutors`: Demonic (on `tutor-card` under `tutor`) → tutor; Cultivate (on `tutor-land-basic` under `tutor-land`, and `tutor-to-hand` under `tutor-to`) → not tutor.
  - `test_ramp_drops_donated_land`: Path to Exile (on `land-ramp` + `donate-rampant-growth`) → no ramp; Sol Ring (on `mana-rock` under `mana-producer` under `ramp`) → ramp.
  - `test_land_only_removal_is_not_interaction`: Strip Mine (`removal-land`, `spot-removal`) → no interaction; Boseiju (`removal-land`, `removal-artifact`) → interaction; Swords (`removal-creature`) → interaction; Counterspell (`counterspell`) → interaction.
  - `test_free_interaction_and_draw_engine`: Force of Will (`counterspell-free`) → free_interaction + interaction; Rhystic Study (`draw-engine` under `repeatable-draw`) → draw_engine.
  - `test_missing_slug_is_ignored`.
- [ ] **Step 2:** `uv run pytest tests/test_card_roles.py -v` → FAIL.
- [ ] **Step 3: Implement** `roles_from_tags` (index by id and slug, DFS over `child_ids`, set algebra above); `refresh_if_due` (GET `https://api.scryfall.com/bulk-data`, entry `type == "oracle_tags"`, stream `jsonl_download_uri`, gunzip, `roles_from_tags`, replace `card_roles` with `delete_many` + `insert_many` in batches of 1000, upsert the `CardRolesRefresh` doc); `roles_for` (`CardRoles.find({"oracle_id": {"$in": ids}})`). Register both models in `init_db` and in the `MODELS` lists of `tests/test_decklists.py`.
- [ ] **Step 4:** Scheduler: each wake, after `refresh_due()`, `await refresh_if_due()` and `await refresh_stale_brackets()`; when either changed anything call `pod_power.clear()` (Task 5 defines it — add the call in Task 5 if built in order).
- [ ] **Step 5:** `uv run pytest tests/test_card_roles.py -v` → PASS.
- [ ] **Step 6: Manual check (network):** run `roles_from_tags` over the live file once and print counts; expect roughly tutor 601, ramp 2,488, interaction 7,120, free_interaction 55, draw_engine 1,727 (2026-12-08 values; drift of a few % is fine).
- [ ] **Step 7: Commit** `feat: card roles from Scryfall oracle tags, refreshed weekly`

### Task 3: List score

**Files:**
- Create: `backend/app/services/power/__init__.py`, `backend/app/services/power/list_score.py`
- Create: `backend/tests/test_list_score.py`

**Interfaces:**
- Consumes: `played()`, `is_land()` from `services/decklists/stats.py`; `is_tutor()` from `bracket.py`; bracket dict from Task 1.
- Produces: `FAST_MANA: frozenset[str]` (card names) — Mana Vault, Grim Monolith, Chrome Mox, Mox Diamond, Mox Opal, Mox Amber, Mox Jasper, Lotus Petal, Lion's Eye Diamond, Simian Spirit Guide, Elvish Spirit Guide, Ancient Tomb, City of Traitors, Gemstone Caverns, Dark Ritual, Cabal Ritual, Rite of Flame, Seething Song, Desperate Ritual, Pyretic Ritual, Culling the Weak, Jeska's Will, Carpet of Flowers, plus the banned Mana Crypt, Jeweled Lotus, Dockside Extortionist (still counted if present). Not Sol Ring.
- Produces: `list_score(cards: list[DeckCard], roles: dict[str, set[str]], bracket: dict | None) -> dict` returning `{"score": float, "components": [{"key", "count", "points", "cards"}]}` with keys in this order: `game_changers, fast_mana, combos, tutors, interaction, free_interaction, draw_engines, ramp, curve`. `curve.count` is the average mana value (1 decimal), `curve.cards` empty.
- Constants (one block, values from the spec): `LIST_BASE = 2.5`; `(cap, weight)`: game_changers (8, 1.75), fast_mana (6, 1.25), tutors (8, 0.75), interaction (15, 0.75), free_interaction (4, 0.5), draw_engines (8, 0.5), ramp (12, 0.5); combos weight 1.25; curve weight 0.25 with 3.6 → 0 and 2.2 → full; `DEFAULT_COMBO_SPEED = 3`; `NON_TWO_CARD_FACTOR = 0.8`.

Rules: points = weight × min(count / cap, 1). Combos points = 1.25 × max over combos of `(speed or 3) / 5 × (1.0 if two_card else 0.8)`; 0 with no combos. Curve points = 0.25 × clamp((3.6 − avg) / 1.4, 0, 1) over nonland played cards. Ramp counts fast mana too (role `ramp` or in `FAST_MANA`). Tutors: role `tutor`, or `is_tutor(card)` when the card has no roles entry. Score = min(10, base + Σ points), rounded to 1 decimal. Counts use quantity.

- [ ] **Step 1: Write failing tests** with a helper `deck(gc=0, fast=0, tutors=0, interaction=0, free=0, draw=0, ramp=0, avg_mv=3.3, combos=())` that builds 99 `DeckCard`s + a roles dict:
  - `test_precon_band`: gc 0, fast 0, tutors 1, interaction 8, draw 3, ramp 10, mv 3.3 → 3.5 ≤ score ≤ 4.5.
  - `test_upgraded_b3_band`: gc 2, fast 1, tutors 3, interaction 12, draw 5, ramp 12, mv 3.0, one two-card combo speed 3 → 5.5–6.5.
  - `test_optimized_b4_band`: gc 6, fast 3, tutors 6, free 3, interaction 15, draw 6, ramp 14, mv 2.6, two-card combo speed 4 → 7.5–8.5.
  - `test_cedh_band`: gc 12, fast 8, tutors 10, free 6, interaction 18, draw 6, ramp 18, mv 2.0, two-card combo speed 5 → ≥ 9.5.
  - `test_sol_ring_is_not_fast_mana` (fast_mana count 0, ramp count 1 when tagged ramp).
  - `test_old_cached_combo_without_speed_uses_3` (Review Focus 5).
  - `test_no_bracket_means_no_combo_points` (Review Focus 1).
  - `test_sideboard_and_maybeboard_ignored`.
- [ ] **Step 2:** `uv run pytest tests/test_list_score.py -v` → FAIL.
- [ ] **Step 3: Implement** `list_score`.
- [ ] **Step 4:** → PASS. If a band misses, adjust only the constants block and say so in the commit.
- [ ] **Step 5: Commit** `feat: list score from card roles, Game Changers, fast mana and combo speed`

### Task 4: Ratings replay

**Files:**
- Modify: `backend/pyproject.toml` (`uv add openskill` from `backend/`)
- Create: `backend/app/services/power/ratings.py`
- Create: `backend/tests/test_power_ratings.py`

**Interfaces:**
- Consumes: `Match`, `MatchPlayer` (`backend/app/models/match.py`).
- Produces: `@dataclass DeckRating`: `mu: float`, `sigma: float`, `flat_mu: float`, `flat_sigma: float`, `games: int`, `wins: int`, `expected_wins: float`, `opponents: dict[str, list[int]]` (opponent deck_id → `[games, wins, their_wins]`).
- Produces: `first_place_probs(ratings: list[tuple[float, float]]) -> list[float]` — `exp(μ_i/c) / Σ exp(μ_j/c)`, `c = sqrt(Σ(σ_j² + BETA²))`.
- Produces: `replay(matches: list[Match], list_scores: dict[str, float], l_ref: float) -> dict[str, DeckRating]`.
- Produces: `to_power(mu: float, l_ref: float) -> float` = clamp(l_ref + (mu − MU_BASE) / POINTS_PER_POWER, 1, 10), 1 decimal.
- Constants: `MU_BASE = 25.0`, `SIGMA_BASE = 25/3`, `BETA = 25/6`, `POINTS_PER_POWER = 3.3` (tuned by test), `PRIOR_SIGMA = 4.0` (tuned by test). Model: `PlackettLuce(mu=MU_BASE, sigma=SIGMA_BASE, beta=BETA)`.

Replay rules: sort by `(match_date, created_at)`. Seats: skip missing `deck_id` and `deck_id.startswith("draft-")`; keep the first seat per deck_id. Skip the game if fewer than 3 seats remain or the winning deck (`match.winner_deck_id`) isn't among them. Ranks: winner 1, others 2. Before rating, add this game's `first_place_probs` (composite ratings) to each deck's `expected_wins`. Composite start: `μ0 = MU_BASE + POINTS_PER_POWER × (L − l_ref)`, `σ = PRIOR_SIGMA` when the deck has a list score; `MU_BASE`, `SIGMA_BASE` otherwise. Flat start: always `MU_BASE`, `SIGMA_BASE`. Rate composite and flat separately with the same ranks.

- [ ] **Step 1: Write failing tests:**
  - `test_points_per_power_calibration`: four (μ, 3.0) ratings, one at `MU_BASE + POINTS_PER_POWER`, three at `MU_BASE` → its prob ≈ 0.315 ± 0.01.
  - `test_no_50_percent_ceiling`: (MU_BASE+30, 1) vs three (MU_BASE, 1) → prob > 0.9.
  - `test_zero_games_power_equals_list`: `to_power(μ0, 5.0)` for L 8.0 == 8.0.
  - `test_list_head_start_worth_about_8_games`: deck L 8.0, l_ref 5.0, plays 8 games vs three fresh no-list decks each game, winning games 4 and 8 (25%) → composite power in 6.5 ± 0.75; continue to 40 games at the same 25% → composite within 0.75 of 5.0.
  - `test_draft_winner_game_skipped` (Review Focus 2) and `test_two_deck_game_skipped`.
  - `test_expected_wins_sum_to_rated_games`: over any set of games, Σ expected_wins across all decks == number of rated games (± 1e-6).
  - `test_opponent_records`.
- [ ] **Step 2:** `uv run pytest tests/test_power_ratings.py -v` → FAIL.
- [ ] **Step 3: Implement.** Tune `POINTS_PER_POWER` and `PRIOR_SIGMA` until the two calibration tests pass.
- [ ] **Step 4:** → PASS.
- [ ] **Step 5: Commit** `feat: deck ratings replay with list-seeded prior (openskill Plackett-Luce)`

### Task 5: Pod power cache and endpoint

**Files:**
- Create: `backend/app/services/power/pod_power.py`
- Create: `backend/app/routers/power.py`
- Modify: `backend/app/main.py` (`app.include_router(power.router, prefix="/api/decks", tags=["power"])`)
- Modify: `backend/app/routers/matches.py` (after create/update/delete), `backend/app/routers/decks.py` (`PUT /{deck_id}`, `DELETE /{deck_id}`), `backend/app/services/decklists/sync.py` (`link_deck`, `refresh_list` when version changed, `delete_for_deck`), `backend/app/services/decklists/scheduler.py` → call `pod_power.clear()`
- Modify: `backend/app/services/decklists/bracket.py` + `backend/app/routers/decklists.py` — move today's `get_bracket` shaping into `bracket_view(deck_list: DeckList, bracket: dict, viewer: Player | None) -> dict` in `bracket.py` (uses `can_view`), so both endpoints share it; `HIDDEN_LIST_SHOWS_BRACKET_CARDS` and `BRACKET_CARD_KEYS` move with it.
- Create: `backend/tests/test_power_endpoint.py` (Mongo on 27099, fake Spellbook via monkeypatching `fetch_spellbook`)

**Interfaces:**
- Consumes: `list_score`, `replay`, `to_power`, `roles_for`, `bracket_for`, `bracket_view`, `can_view`, `fetch_pod_matches(pod_id, ALL_TIME)`, `get_pod_decks(pod, include_disabled=False)`.
- Produces: `clear(pod_id: str | None = None) -> None`; `async deck_power(deck_id: str, viewer: Player | None) -> dict` (the response below).
- Response (`GET /api/decks/{deck_id}/power`, `get_optional_player`; 404 if the deck doesn't exist):
```
{ power, list, results, games, wins, expected_wins, rank, ranked_of,
  pod: [{deck_id, deck_name, commander, player_name, power}],
  components: [{key, count, points, cards[]}],          // [] when no list
  salt: {top, combos: [{cards[], salt, votes}]} | null,  // combos with a list, sorted by salt desc, nulls last
  opponents: [{deck_id, deck_name, player_name, games, wins, their_wins}],  // sorted by games desc
  bracket: <bracket_view output> | null,
  cards_hidden }
```
- Pod cache entry: `l_ref`, `list_scores: dict[deck_id, dict]`, `ratings: dict[deck_id, DeckRating]`, deck/player names, `ranking: list[(deck_id, power)]`. `l_ref` = mean list score of the pod's (enabled, member-owned) decks with lists, 5.0 if none. Bracket per list: cached `deck_list.bracket` whatever its rules version; `bracket_for` only when it's None.
- Rank among enabled pod decks with a list or ≥1 rated game; `ranked_of` = that count; `rank` null when the deck isn't among them. `pod` strip = those decks.
- No viewer pod: list-only — `power = list`, `results` null, `games 0`, `rank` null, `pod []`, `opponents []`.
- `results` = `to_power(flat_mu)` when games > 0, else null; `power` = `to_power(mu)` when the deck has a list or games, else null; `expected_wins` 1 decimal, null with 0 games.
- Hidden list (`not can_view`): every `cards` list → `[]`, `salt.combos[].cards` → `[]`, `cards_hidden: true`.

- [ ] **Step 1: Write failing tests** (seed pod, 6 decks, 4 with lists, ~12 matches incl. one draft-winner game):
  - `test_power_for_deck_with_list_and_games` (power, list, results, games, rank, expected_wins present).
  - `test_hidden_list_blanks_names_keeps_counts`.
  - `test_no_pod_viewer_gets_list_only` (Review Focus 3).
  - `test_no_list_no_games_power_null` (Review Focus 4).
  - `test_spellbook_down_still_scores` (Review Focus 1).
  - `test_match_create_clears_cache` (power changes after a new match via the route function).
- [ ] **Step 2:** `MTG_TEST_MONGO_URL=mongodb://localhost:27099 uv run pytest tests/test_power_endpoint.py -v` (start `docker run -d --rm --name mtg-test-mongo -p 127.0.0.1:27099:27017 mongo:4.4` if needed) → FAIL.
- [ ] **Step 3: Implement** `pod_power.py`, `routers/power.py`, `bracket_view`, cache-clear hooks.
- [ ] **Step 4:** full `uv run pytest` → PASS.
- [ ] **Step 5: Commit** `feat: deck power endpoint with per-pod cache`

### Task 6: Power tab

**Files:**
- Modify: `frontend/src/services/api.ts` (types near `DeckBracket` `:677`; `decklistApi.power` next to `bracket`)
- Create: `frontend/src/components/DeckPowerTab.tsx`
- Modify: `frontend/src/components/DeckStatsPanels.tsx` (export `BracketBadge`, `BRACKET_NAMES`; delete `DeckBracketTab`)
- Modify: `frontend/src/components/DecklistModal.tsx` (tab `'bracket'` → `'power'`, title "Power"; new prop `hasList: boolean`)
- Modify: `frontend/src/components/PlayerDetail.tsx:544-549, 761` (open when `isOwnProfile || has_decklist || has_deck_stats || games_played > 0`; pass `hasList={deck.has_deck_stats}`)
- Modify: `frontend/vite.config.ts:60` regex → `/^\/api\/decks\/[^/]+\/(decklist|power)/`

**Interfaces:**
- Consumes: Task 5 response.
- Produces: `DeckCombo` gains `speed?: number|null; salt?: number|null; salt_votes?: number; lock?: boolean`; `DeckBracket` gains `banned: string[]`, `BracketCardKey` gains `'banned'`; `PowerKey`, `PowerComponent`, `DeckPower` mirroring the response; `decklistApi.power(deckId): Promise<DeckPower>`.

Layout (labels exactly as written, nothing else; mockup: https://claude.ai/artifact/25tvHwmnTrRmhXhmfnwoXW):
- Hero panel: "Power" label over the power (1 decimal, large); right side chip `#{rank} of {ranked_of}` when rank exists.
- Pod strip 1–10: one dot per `pod` entry at its power, this deck larger and in `#667eea` (title attr = deck name); omit when `pod` is empty.
- Five figure boxes: List, Results, Games, Wins, Expected; "—" in `#5C5F66` when null; `repeat(5, …)` on desktop, `repeat(3, …)` under `md`.
- Bracket badges (existing `BracketBadge`: PodPal / Moxfield / Moxfield auto) when `bracket`.
- Rows (expand to card names when `cards` non-empty; two columns on desktop, one on a phone and for Combos): Game Changers, Fast mana, Combos (names "A + B"), Tutors, Interaction, Free interaction, Card draw engines, Ramp, Avg mana value (no expand), then from `bracket`: Mass land denial, Extra turns, Banned (only when > 0). Count amber (`#f59e0b`) when the key is in `bracket.reasons` (map `two_card_combos` → Combos), `#5C5F66` at 0, white otherwise.
- Salt panel: header "Salt" with `{top} / 4`, then one line per combo with salt: `A + B` and its salt; omitted when `salt` is null or no combo has salt.
- "Opponents": first 5 `opponents`: `{deck_name} · {player_name}`, `{games} games`, `{wins}–{their_wins}`.
- Empty state when `power` is null: "No list or games".
- Modal tab sets: visible list → `['list','stats','power','history']`; `!decklist && hasList` → `['power','stats']`; no list → `['power']` and the tab bar is hidden. Coerce the current tab to the first available one.

- [ ] **Step 1:** Types + `decklistApi.power`.
- [ ] **Step 2:** `DeckPowerTab.tsx`, `DeckStatsPanels.tsx` exports.
- [ ] **Step 3:** Modal + PlayerDetail + vite rule.
- [ ] **Step 4:** `cd frontend && npx tsc -b && npm run build` → no errors. (No browser verification — memory `no-browser-verification`.)
- [ ] **Step 5: Commit** `feat: Power tab — power score, pod rank, wins vs expected, salt, opponents`

### Task 7: Calibrate on the pod's real decks

**Files:**
- Create: `backend/scripts/power_calibration.py` (reads a `deck_lists` export + a roles map, prints a table; no DB writes)
- Modify (maybe): constants in `list_score.py`

- [ ] **Step 1:** Read-only export (Nathan approved): `docker exec mtg-mongodb mongoexport --db mtg_leaderboard --collection deck_lists --jsonArray > /tmp/claude-1000/s/163714567296/scratchpad/deck_lists.json` (and `decks` for names). Nothing written to prod.
- [ ] **Step 2:** Run the script with roles from the live tag file: table of deck, commander, owner, bracket (cached), list score, top three components by points.
- [ ] **Step 3:** Show Nathan the table; tune the constants block if the ordering or bands don't match how the pod sees those decks; re-run Task 3 tests (update band fixtures only if Nathan agrees the bands move).
- [ ] **Step 4: Commit** `chore: power calibration script` (+ any constant changes).

### Task 8: Final verification
- [ ] `cd backend && uv run pytest` → all pass (Mongo tests run against 27099).
- [ ] Integration: seeded throwaway Mongo on 27099, uvicorn on a spare port with `ENVIRONMENT=development`, `POST /api/auth/dev/login`, `GET /api/decks/{id}/power` for: a shown list with games, a hidden list as a non-owner, a no-list deck with games, a deck with nothing.
- [ ] `cd frontend && npx tsc -b && npm run build`.
- [ ] Report to Nathan; no deploy.
