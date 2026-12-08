# Deck Power Score Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the v2 deck page's Bracket tab with Milo's Power tab and add the pod's Power rankings screen, on web and mobile. Power is a 1–10 composite score: the list analysis sets the starting point and opponent-adjusted game results move it. Around it sit the rank, wins against expected, the bracket, the list's counts, salt and the record against each deck.

**Architecture:**
- Pure functions do the maths: `list_score` and `replay`.
- `pod_power` keeps one in-memory result per pod and season scope. It is served by `GET /api/v1/power/decks/{id}` and `GET /api/v1/power/rankings`.
- Card roles come from Scryfall's oracle-tags file; card salt from EDHREC, behind `EDHREC_CARD_SALT`. The existing decklist scheduler refreshes both.
- `packages/core` holds the shared types and screen helpers. Web and mobile each draw the screens with their own kit.

**Tech Stack:**
- Backend: FastAPI, Beanie (pymongo async), `openskill` (PlackettLuce), httpx.
- Frontend: React (web, `apps/web`), Expo / React Native (`apps/mobile`), `@podpal/core`, `@podpal/api-client` (generated, mobile only), vitest.

**Spec:** `docs/plans/2026-12-08-deck-power-design.md`. **Design source:** `~/mtg_leaderboard-design/docs/design/v2/screens/power*.html` and `after/power*.jpg`, from commit `62d60e4`.

## Global Constraints
- **Branch and release:**
  - Work on branch `power-level` (based on `design-v2-app`) in `/home/nturner/.herdr/worktrees/mtg_leaderboard/power-level`.
  - No merge to main, no push, no deploy, no OTA or store submission.
  - No writes to the production database.
- **Dependencies:** Python ≥3.13. The only new backend dependency is `openskill`. No new JS dependencies.
- **UI copy:** titles, labels, button words and numbers only. No helper lines, captions or explanations. Never repeat a label within a component. Copy is exactly as the spec writes it.
- **No guards:** no new caps, rate limits, sleeps between requests, timeouts that stop work, or allow/deny lists. Outside fetches run one request after another, nothing more.
- **Outgoing HTTP:** headers `User-Agent: PodPal/1.0` and `Accept: application/json`.
- **Hidden lists:** a viewer for whom `can_view(deck_list, viewer)` is false never gets a card name from any power or bracket field. Counts and numbers are fine.
- **Win chance:** our Plackett-Luce first-place probability, never openskill's `predict_win`.
- **Backend:**
  - New routes declare response models built on `ApiModel` (`backend/app/schemas/base.py`) and are registered through `ROUTERS` in `backend/app/main.py`.
  - After any change to the backend schema, run `npm run generate -w @podpal/api-client` and commit the generated files. `npm run check -w @podpal/api-client` must pass.
- **Backend tests:**
  - Run with `cd backend && uv run pytest`. They need Mongo at `TEST_MONGODB_URL` (default `mongodb://127.0.0.1:27099`; start it with `docker run -d --rm --name mtg-test-mongo -p 127.0.0.1:27099:27017 mongo:4.4`).
  - The `client` fixture and `make_player` / `auth` come from `backend/tests/conftest.py`, and tests run with `STRICT_RESPONSE_MODELS=1`.
- **v2 screen rules:**
  - Every screen is built on web **and** mobile with the same data, wording, order and states.
  - Use kit components (`apps/web/src/ui`, `apps/mobile/src/ui`). Any piece built locally because the kit lacks it is listed in `docs/plans/2026-12-06-design-v2-app-notes/phase3-requests.md`.
  - Web styles go only in `apps/web/src/styles/stats.css`, inside `@layer components`, with every class prefixed `stats-` and token variables only.
  - Native uses `makeStyles` / `useTheme`: no hex colours, no `fontWeight`, no `elevation` / `shadow*`.
- **Numbers on screen:**
  - Power and other one-decimal values are shown with `toFixed(1)`.
  - The web `Elo` component rounds numbers, so pass it a string.
  - A missing value shows "–".
- **Checks:** typecheck and tests only. No browser or screenshot checks (memory `no-browser-verification`; Nathan said no screenshots against the mocks).

## Review Focus
1. **Spellbook down** (`fetch_spellbook` → None, so no cached bracket): the list score still computes with no combos, and the power endpoint returns 200. Test in Task 6.
2. **A game won by a draft deck** (`draft-…`), or a winner seat with no `deck_id`: the whole game is skipped, not rated without a winner. Test in Task 5.
3. **An anonymous viewer, or one with no `current_pod_id`:** the deck endpoint answers list-only (power = list, rank null, `pod []`, `opponents []`) and rankings answer `decks []`, with no crash. Test in Task 6.
4. **`EDHREC_CARD_SALT` off:** no request ever reaches EDHREC, and salt lists combos only. Tests in Task 3 and Task 6.
5. **A deck outside the viewer's current pod** (opened from another pod's game): power = its list score, rank null, `opponents []`. It is not ranked against a pod it doesn't play in. Test in Task 6.

---

### Task 1: Bracket rules v3

**Files:**
- Modify: `backend/app/services/decklists/bracket.py`
- Modify: `backend/app/routers/decklists.py:150-194`. Move `bracket_for` and the hidden-list shaping out into the service; `get_bracket` calls them.
- Test: `backend/tests/test_deck_stats_bracket.py`, `backend/tests/test_decklists.py`

**Interfaces:**
- Produces: `TAG_BRACKET = {"E": 1, "C": 2, "O": 2, "P": 3, "S": 3, "R": 4}` and `RULES_VERSION = 3`.
- Produces: `estimate(cards, spellbook) -> dict`.
  - Each combo entry gains `speed: int|None`, `salt: float|None`, `salt_votes: int`, `lock: bool`, `mana_value_needed: int|None` and `bracket_tag: str|None`.
  - `reasons` may include `"spellbook"`.
  - `"tutors"` is never a reason.
- Produces: `async bracket_for(deck_list: DeckList, client: httpx.AsyncClient | None = None) -> dict`. Same behaviour as today's router function.
- Produces: `bracket_view(deck_list: DeckList, bracket: dict, viewer: Player | None) -> dict`. Today's `get_bracket` body: it blanks card lists when `not can_view`, sets `cards_hidden`, and adds the source fields. `HIDDEN_LIST_SHOWS_BRACKET_CARDS` and `BRACKET_CARD_KEYS` move with it.
- Produces: `async refresh_stale_brackets(client: httpx.AsyncClient | None = None) -> int`.
  - Recomputes, one list at a time, lists whose `bracket` is None, whose `bracket["rules"] != RULES_VERSION`, or whose `bracket_version != version`.
  - Returns how many it saved.

- [ ] **Step 1: Write the failing tests** in `test_deck_stats_bracket.py`, using the existing `card()` helper:
  - `test_tutors_no_longer_raise_bracket`: 5 tutors and nothing else → `bracket == 2`, `"tutors" not in reasons`, `len(result["tutors"]) == 5`.
  - `test_spellbook_tag_raises_bracket`: spellbook `{"bracketTag": "R", "cards": [], "combos": []}` and no flagged cards → `bracket == 4`, `"spellbook" in reasons`.
  - `test_spellbook_tag_lower_than_rules_keeps_rules`: 4 Game Changers and tag `"P"` → `bracket == 4`, `"spellbook" not in reasons`.
  - `test_exhibition_tag_floors_at_two`: tag `"E"` → `bracket == 2`.
  - `test_banned_tag_falls_back_to_combo_tags`: tag `"B"` with one combo whose `combo.bracketTag == "R"` → `bracket == 4`.
  - `test_combo_keeps_speed_salt_lock`:
    - Input: entry `{"speed": 5, "lock": False, "definitelyTwoCard": True, "relevant": True, "combo": {"uses": [<2 cards>], "produces": [...], "salt": 3.47, "saltVoteCount": 32, "manaValueNeeded": 3, "bracketTag": "R"}}`.
    - Expected: `speed == 5`, `salt == 3.47`, `salt_votes == 32`, `mana_value_needed == 3`, `bracket_tag == "R"`, `lock is False`.
  - `test_rules_version_is_3`.
  - Update any existing test that relies on the tutor rule.
  - In `test_decklists.py`, `test_refresh_stale_brackets_recomputes_old_rules`: a list whose cached bracket has `rules: 2`, with `fetch_spellbook` monkeypatched → returns 1, and the saved bracket has `rules == 3`.
- [ ] **Step 2:** Run `cd backend && uv run pytest tests/test_deck_stats_bracket.py tests/test_decklists.py -v`. Expect the new tests to FAIL.
- [ ] **Step 3: Implement in `bracket.py`.**
  - Drop the tutor rule.
  - Work out `tag_number`:
    - Tag `"B"`: the highest `TAG_BRACKET` over the returned combos' `combo.bracketTag`, or 0 when there are none.
    - Any other tag: `TAG_BRACKET.get(tag, 0)`.
  - `bracket = max(2, rules_bracket, tag_number)`. Append `"spellbook"` when `tag_number > rules_bracket`.
  - Move in `bracket_for` and `bracket_view`, and add `refresh_stale_brackets` (one shared client, a plain loop).
- [ ] **Step 4:** Point the router at the service functions. The `GET .../decklist/bracket` response doesn't change apart from the new combo fields.
- [ ] **Step 5:** Run `uv run pytest tests/test_deck_stats_bracket.py tests/test_decklists.py -v`. Expect PASS.
- [ ] **Step 6: Commit** `feat: bracket rules follow Oct 2025 brackets and Spellbook's tag; keep combo speed and salt`

### Task 2: Card roles from Scryfall oracle tags

**Files:**
- Create: `backend/app/models/power_data.py`
- Create: `backend/app/services/power/__init__.py`, `backend/app/services/power/card_roles.py`
- Create: `backend/tests/fixtures/oracle_tags_sample.jsonl`. Hand-made, about 25 tag lines shaped like the real tree, with `id`, `slug`, `parent_ids`, `child_ids` and `taggings[{oracle_id}]`.
- Create: `backend/tests/test_card_roles.py`
- Modify: `backend/app/database.py` (register the models), `backend/tests/test_decklists.py` (`MODELS`), `backend/app/services/decklists/scheduler.py`

**Interfaces:**
- Produces (`models/power_data.py`):
  - `CardRoles(Document)`: `oracle_id: str` (unique index), `roles: list[str]`. Collection `card_roles`.
  - `CardSalt(Document)`: `name_key: str` (unique index), `salt: float`. Collection `card_salt`.
  - `DataRefresh(Document)`: `key: str` (unique; `"card_roles"` or `"card_salt"`), `refreshed_at: datetime`. Collection `data_refresh`.
- Produces: `roles_from_tags(lines: Iterable[dict]) -> dict[str, set[str]]` (oracle_id → role keys). The keys are `"tutor"`, `"ramp"`, `"interaction"`, `"free_interaction"` and `"draw_engine"`.
- Produces: `async roles_for(oracle_ids: Iterable[str]) -> dict[str, set[str]]`.
- Produces: `async refresh_roles_if_due(now: datetime | None = None, client: httpx.AsyncClient | None = None) -> bool`. Returns True when it refreshed. It is due when there is no `card_roles` refresh record, when that record is older than 7 days, or when the collection is empty.

**Tag rules.** These are exact, from the spec's "Card-role rules". Every set means the tag **and all its descendants** through `child_ids`:
- **tutor** = `tutor` − `tutor-to` − `tutor-land`.
- **ramp** = `ramp` − `donate-rampant-growth`.
- **interaction** = (`removal` ∪ `counterspell`) − land-only.
  - Land-only = `removal-land` − (`removal-creature` ∪ `removal-artifact` ∪ `removal-enchantment` ∪ `removal-planeswalker` ∪ `removal-nonland` ∪ `sweeper` ∪ `counterspell`).
- **free_interaction** = `counterspell-free` ∪ `pitch-spell` ∪ `cycle-c20-free-spell`.
- **draw_engine** = `draw-engine`.
- A slug missing from the file contributes nothing and raises no error.

- [ ] **Step 1: Write the failing tests** (pure, using the fixture):
  - `test_tutor_walks_children_and_drops_land_tutors`: Demonic Tutor (on `tutor-card` under `tutor`) is a tutor. Cultivate (on `tutor-land-basic` under `tutor-land`, and on `tutor-to-hand` under `tutor-to`) is not.
  - `test_ramp_drops_donated_land`:
    - Path to Exile (on `land-ramp` and `donate-rampant-growth`) gets no ramp.
    - Sol Ring (on `mana-rock`, under `mana-producer`, under `ramp`) is ramp.
  - `test_land_only_removal_is_not_interaction`:
    - Strip Mine (`removal-land`, `spot-removal`) gets no interaction.
    - Boseiju (`removal-land`, `removal-artifact`) is interaction.
    - Swords (`removal-creature`) is interaction.
    - Counterspell (`counterspell`) is interaction.
  - `test_free_interaction_and_draw_engine`:
    - Force of Will (`counterspell-free`) is free_interaction and interaction.
    - Rhystic Study (`draw-engine` under `repeatable-draw`) is draw_engine.
  - `test_missing_slug_is_ignored`.
- [ ] **Step 2:** Run `uv run pytest tests/test_card_roles.py -v`. Expect FAIL.
- [ ] **Step 3: Implement.**
  - `roles_from_tags`: index tags by id and by slug, walk `child_ids` depth-first, then apply the set rules above.
  - `refresh_roles_if_due`:
    - GET `https://api.scryfall.com/bulk-data` and take the entry with `type == "oracle_tags"`.
    - Download its `jsonl_download_uri`, gunzip it, and run `roles_from_tags`.
    - Replace `card_roles` with `delete_many` followed by `insert_many` in batches of 1000.
    - Upsert the `DataRefresh` record.
  - `roles_for`: `CardRoles.find({"oracle_id": {"$in": ids}})`.
  - Register all three models in `init_db` and in `MODELS`.
- [ ] **Step 4:** In the scheduler, after `refresh_due()` on each wake, run `await refresh_roles_if_due()` and then `await refresh_stale_brackets()`. Task 6 adds the cache clear.
- [ ] **Step 5:** Run `uv run pytest tests/test_card_roles.py -v`. Expect PASS.
- [ ] **Step 6: Manual check (network).** Run `roles_from_tags` over the live file once and print the counts. Expect roughly tutor 601, ramp 2,488, interaction 7,120, free_interaction 55 and draw_engine 1,727 (the 2026-12-08 values; a few percent of drift is fine).
- [ ] **Step 7: Commit** `feat: card roles from Scryfall oracle tags, refreshed weekly`

### Task 3: Card salt from EDHREC, behind a setting

**Files:**
- Modify: `backend/app/config.py`. Add `edhrec_card_salt: bool = True`, with the comment `# EDHREC card salt: off stops every EDHREC request; Salt then lists combos only`.
- Create: `backend/app/services/power/card_salt.py`
- Create: `backend/tests/fixtures/edhrec_salt_page0.json`, a trimmed copy of page 0's shape: `{"container": {"json_dict": {"cardlists": [{"cardviews": [...3 cards...], "more": "top/salt--1.json"}]}}}`.
- Create: `backend/tests/fixtures/edhrec_salt_page1.json`: `{"cardviews": [...2 cards, one "Delver of Secrets // Insectile Aberration"...], "more": null, "total_pages": 2}`.
- Create: `backend/tests/test_card_salt.py`
- Modify: `backend/app/services/decklists/scheduler.py`

**Interfaces:**
- Consumes: `CardSalt` and `DataRefresh` (Task 2); `normalize_card_name` (`services/decklists/common.py:34`).
- Produces: `SALT_FIRST_PAGE = "https://json.edhrec.com/pages/top/salt.json"` and `SALT_PAGE_BASE = "https://json.edhrec.com/pages/"`. A page's `more` value is appended to the base.
- Produces: `page_cards(page: dict) -> tuple[list[tuple[str, float]], str | None]`. Returns `(name, salt)` pairs and the next `more`, for both page shapes.
- Produces: `async refresh_salt_if_due(now: datetime | None = None, client: httpx.AsyncClient | None = None) -> bool`.
  - Returns False without any request when `settings.edhrec_card_salt` is false.
  - Otherwise it is due when there is no `card_salt` refresh record, when that record is older than 30 days, or when the collection is empty.
  - It follows `more` until it is null, then replaces `card_salt` as in Task 2.
- Produces: `async salt_for(names: Iterable[str]) -> dict[str, float]`.
  - Keyed by the name as given.
  - Matches on `normalize_card_name(name)` first, then on its front face (the text before `" // "`).
  - Returns `{}` without a query when the setting is off.

- [ ] **Step 1: Write the failing tests:**
  - `test_page_cards_reads_both_shapes`: page 0 gives 3 pairs and `"top/salt--1.json"`; page 1 gives 2 pairs and `None`.
  - `test_refresh_follows_more_and_stores` (Mongo): an `httpx.MockTransport` serves the two fixtures → returns True, stores 5 `CardSalt` docs, and the transport saw exactly 2 requests.
  - `test_salt_off_makes_no_request` (Review Focus 4): with `settings.edhrec_card_salt = False` (monkeypatched), a MockTransport whose handler fails the test → `refresh_salt_if_due` returns False, and `salt_for(["Rhystic Study"]) == {}`.
  - `test_salt_for_matches_front_face`: with "Delver of Secrets // Insectile Aberration" stored, `salt_for(["Delver of Secrets"])` finds it, and so does the full name.
- [ ] **Step 2:** Run `uv run pytest tests/test_card_salt.py -v`. Expect FAIL.
- [ ] **Step 3: Implement** `card_salt.py`. Add `await refresh_salt_if_due()` to the scheduler wake after the roles refresh.
- [ ] **Step 4:** Run `uv run pytest tests/test_card_salt.py -v`. Expect PASS.
- [ ] **Step 5: Manual check (network).** Run `refresh_salt_if_due` against a throwaway Mongo. Expect about 32k docs, with Rhystic Study about 2.8.
- [ ] **Step 6: Commit** `feat: EDHREC card salt, refreshed monthly, behind EDHREC_CARD_SALT`

### Task 4: List score

**Files:**
- Create: `backend/app/services/power/list_score.py`
- Create: `backend/tests/test_list_score.py`

**Interfaces:**
- Consumes: `played()` and `is_land()` (`services/decklists/stats.py`), `is_tutor()` (`bracket.py`), and the bracket dict from Task 1.
- Produces: `FAST_MANA: frozenset[str]`, a set of card names:
  - Mana Vault, Grim Monolith, Chrome Mox, Mox Diamond, Mox Opal, Mox Amber, Mox Jasper, Lotus Petal, Lion's Eye Diamond, Simian Spirit Guide, Elvish Spirit Guide, Ancient Tomb, City of Traitors, Gemstone Caverns.
  - Dark Ritual, Cabal Ritual, Rite of Flame, Seething Song, Desperate Ritual, Pyretic Ritual, Culling the Weak, Jeska's Will, Carpet of Flowers.
  - Mana Crypt, Jeweled Lotus, Dockside Extortionist.
  - **Not Sol Ring.**
- Produces: `list_score(cards: list[DeckCard], roles: dict[str, set[str]], bracket: dict | None) -> dict`.
  - Returns `{"score": float, "card_count": int, "components": [{"key", "count", "points", "cards"}]}`.
  - Keys, in order: `game_changers, combos, fast_mana, tutors, interaction, free_interaction, draw_engines, ramp`.
  - `card_count` is Σ quantity of `played()` cards, commanders included.
- Constants, in one block:
  - `LIST_BASE = 2.75`.
  - `(cap, weight)`: game_changers (8, 1.75), fast_mana (6, 1.25), tutors (8, 0.75), interaction (15, 0.75), free_interaction (4, 0.5), draw_engines (8, 0.5), ramp (12, 0.5).
  - `COMBO_WEIGHT = 1.25`, `DEFAULT_COMBO_SPEED = 3`, `NON_TWO_CARD_FACTOR = 0.8`.

**Rules:**
- Points for a capped component = weight × min(count / cap, 1).
- Combos points = 1.25 × the maximum over the bracket's combos of `(speed or 3) / 5 × (1.0 if two_card else 0.8)`; 0 with no bracket or no combos. Combos `count` = number of combos, `cards` = [].
- Ramp counts cards with role `ramp` or in `FAST_MANA`.
- Tutors count role `tutor`, or `is_tutor(card)` when the card has no roles entry.
- Counts use quantity. Score = min(10, base + Σ points), rounded to 1 decimal.

- [ ] **Step 1: Write the failing tests.** A helper `deck(gc=0, fast=0, tutors=0, interaction=0, free=0, draw=0, ramp=0, combos=())` builds 99 `DeckCard`s, a roles dict and a bracket dict.
  - `test_precon_band`: tutors 1, interaction 8, draw 3, ramp 10 → 3.5 ≤ score ≤ 4.5.
  - `test_upgraded_b3_band`: gc 2, fast 1, tutors 3, interaction 12, draw 5, ramp 12, one two-card combo at speed 3 → 5.5–6.5.
  - `test_optimized_b4_band`: gc 6, fast 3, tutors 6, free 3, interaction 15, draw 6, ramp 14, a two-card combo at speed 4 → 7.5–8.5.
  - `test_cedh_band`: gc 12, fast 8, tutors 10, free 6, interaction 18, draw 6, ramp 18, a two-card combo at speed 5 → ≥ 9.5.
  - `test_sol_ring_is_not_fast_mana`: fast_mana count 0, and ramp count 1 when Sol Ring is tagged ramp.
  - `test_old_cached_combo_without_speed_uses_3`.
  - `test_no_bracket_means_no_combo_points` (Review Focus 1).
  - `test_sideboard_and_maybeboard_ignored`.
- [ ] **Step 2:** Run `uv run pytest tests/test_list_score.py -v`. Expect FAIL.
- [ ] **Step 3: Implement** `list_score`.
- [ ] **Step 4:** Expect PASS. If a band misses, change only the constants block, and say so in the commit.
- [ ] **Step 5: Commit** `feat: list score from card roles, Game Changers, fast mana and combo speed`

### Task 5: Ratings replay

**Files:**
- Modify: `backend/pyproject.toml` and `uv.lock` (`cd backend && uv add openskill`)
- Create: `backend/app/services/power/ratings.py`
- Create: `backend/tests/test_power_ratings.py`

**Interfaces:**
- Consumes: `Match` and `MatchPlayer` (`backend/app/models/match.py`).
- Produces: `@dataclass DeckRating`, with fields:
  - `mu: float`, `sigma: float`, `flat_mu: float`, `flat_sigma: float`.
  - `games: int`, `wins: int`, `expected_wins: float`.
  - `opponents: dict[str, list[int]]`: opponent deck_id → `[games, wins, their_wins]`.
- Produces: `first_place_probs(ratings: list[tuple[float, float]]) -> list[float]`. The formula is `exp(μ_i/c) / Σ exp(μ_j/c)`, with `c = sqrt(Σ(σ_j² + BETA²))`.
- Produces: `replay(matches: list[Match], list_scores: dict[str, float], l_ref: float) -> dict[str, DeckRating]`.
- Produces: `to_power(mu: float, l_ref: float) -> float` = clamp(l_ref + (mu − MU_BASE) / POINTS_PER_POWER, 1, 10), to 1 decimal.
- Constants:
  - `MU_BASE = 25.0`, `SIGMA_BASE = 25/3`, `BETA = 25/6`.
  - `POINTS_PER_POWER = 3.3` and `PRIOR_SIGMA = 4.0`, both tuned by the tests.
  - The model is `PlackettLuce(mu=MU_BASE, sigma=SIGMA_BASE, beta=BETA)`.

**Replay rules:**
1. Sort by `(match_date, created_at)`.
2. Seats:
   - Skip a seat with no `deck_id`, or whose `deck_id` starts with `"draft-"`.
   - Keep only the first seat per `deck_id`.
3. Skip the game if fewer than 3 seats remain, or if `match.winner_deck_id` isn't among them.
4. Ranks: the winner gets 1, the others 2.
5. Before rating, add this game's `first_place_probs` (from the composite ratings) to each deck's `expected_wins`.
6. Starting values:
   - Composite: `μ0 = MU_BASE + POINTS_PER_POWER × (L − l_ref)` with σ = `PRIOR_SIGMA` when the deck has a list score; `MU_BASE` and `SIGMA_BASE` otherwise.
   - Flat: always `MU_BASE` and `SIGMA_BASE`.
7. Rate the composite and flat ratings separately, with the same ranks.

- [ ] **Step 1: Write the failing tests:**
  - `test_points_per_power_calibration`: four ratings at σ 3.0, one at `MU_BASE + POINTS_PER_POWER` and three at `MU_BASE` → its probability is 0.315 ± 0.01.
  - `test_no_50_percent_ceiling`: (MU_BASE+30, 1) against three at (MU_BASE, 1) → probability > 0.9.
  - `test_zero_games_power_equals_list`: `to_power(μ0, 5.0)` for L 8.0 == 8.0.
  - `test_list_head_start_worth_about_8_games`:
    - A deck with L 8.0 and l_ref 5.0 plays 8 games, each against three fresh no-list decks, and wins games 4 and 8 (25%) → composite power within 6.5 ± 0.75.
    - It carries on to 40 games at the same 25% → composite within 0.75 of 5.0.
  - `test_draft_winner_game_skipped` (Review Focus 2) and `test_two_deck_game_skipped`.
  - `test_expected_wins_sum_to_rated_games`: Σ expected_wins across all decks == the number of rated games (± 1e-6).
  - `test_opponent_records`.
- [ ] **Step 2:** Run `uv run pytest tests/test_power_ratings.py -v`. Expect FAIL.
- [ ] **Step 3: Implement.** Tune `POINTS_PER_POWER` and `PRIOR_SIGMA` until both calibration tests pass.
- [ ] **Step 4:** Expect PASS.
- [ ] **Step 5: Commit** `feat: deck ratings replay with list-seeded prior (openskill Plackett-Luce)`

### Task 6: Pod power service and endpoints

**Files:**
- Create: `backend/app/services/power/pod_power.py`
- Create: `backend/app/schemas/power.py`
- Create: `backend/app/routers/power.py`
- Modify: `backend/app/main.py`. Add `(power.router, "/power", "power")` to `ROUTERS`.
- Modify, to call `pod_power.clear()`:
  - `backend/app/routers/matches.py`: after create, update and delete.
  - `backend/app/routers/decks.py`: `PUT /{deck_id}` and `DELETE /{deck_id}`.
  - `backend/app/services/decklists/sync.py`: `link_deck`, `refresh_list` when the version changed, and `delete_for_deck`.
  - `backend/app/services/decklists/scheduler.py`: when the roles or salt refresh, or the stale-bracket sweep, changed anything.
- Create: `backend/tests/test_power_endpoint.py`
- Modify (generated): `packages/api-client/openapi.json` and `packages/api-client/src/generated/**`

**Interfaces:**
- Consumes:
  - From Tasks 1–5: `list_score`, `replay`, `to_power`, `roles_for`, `salt_for`, `bracket_for`, `bracket_view`.
  - Existing helpers: `can_view`, `fetch_pod_matches(pod_id, scope)`, `get_pod_decks(pod, include_disabled=False)`, `season_scope_dep`, `current_season(season_today())`, `get_optional_player`.
- Produces (`pod_power.py`):
  - `clear(pod_id: str | None = None) -> None`, which clears every scope for that pod, or everything.
  - `async deck_power(deck_id: str, viewer: Player | None) -> dict`.
  - `async pod_rankings(viewer: Player | None, scope: SeasonScope) -> dict`.
- Produces (`schemas/power.py`, all `ApiModel`):
  - `PowerDot {deck_id: str, player_id: str, power: float}`.
  - `PowerComponent {key: str, count: int, cards: list[str]}`.
  - `PowerSaltItem {kind: Literal["combo","card"], cards: list[str], salt: float}`.
  - `PowerSalt {top: float, items: list[PowerSaltItem]}`.
  - `PowerOpponent {deck_id, deck_name, player_name: str, commander_image_url: str | None, games, wins, their_wins: int}`.
  - `DeckPower {power, list, results: float | None, games, wins: int, expected_wins: float | None, rank: int | None, ranked_of: int, pod: list[PowerDot], card_count: int | None, components: list[PowerComponent], salt: PowerSalt | None, opponents: list[PowerOpponent], cards_hidden: bool}`.
  - `PowerSeason {number: int, label: str}`.
  - `PowerRankedDeck {deck_id, deck_name, commander: str, commander_image_url: str | None, player_id, player_name: str, power: float, bracket: int | None}`.
  - `PowerRankings {current_season: PowerSeason | None, decks: list[PowerRankedDeck]}`.
- Produces (routes, both using `get_optional_player`):
  - `GET /power/decks/{deck_id}` → `DeckPower`, with `name="get_deck_power"`. Returns 404 when the deck doesn't exist.
  - `GET /power/rankings` → `PowerRankings`, with `name="get_power_rankings"` and `scope = Depends(season_scope_dep)`.
  - Generated clients: `powerGetDeckPower` and `powerGetPowerRankings`.

**Pod cache entry**, one per `(pod_id, "all" | season number)`:
- `l_ref`: the mean list score of the pod's enabled decks that have lists, or 5.0 if none.
- `scores: dict[deck_id, list_score result]`.
- `ratings: dict[deck_id, DeckRating]`.
- `ranking: list[(deck_id, power)]`, sorted by power, highest first.
- Deck and player names, and `commander_image_url`.
- Brackets: each list's cached `deck_list.bracket` whatever its rules version, or `bracket_for` only when that is None.
- The all-time ranking holds the pod's enabled decks that have a list or at least one rated game. A season ranking holds the decks with at least one rated game in that season.

**`deck_power` rules:**
- `power` = `to_power(mu)` when the deck has a list or games, else null.
- `results` = `to_power(flat_mu)` when games > 0, else null.
- `expected_wins` is rounded to 1 decimal, and is null with 0 games.
- `rank` is the 1-based place in the all-time ranking, or null. `ranked_of` = the ranking's length.
- `pod` = the ranking as dots.
- `components` = the six role rows (`fast_mana, tutors, interaction, free_interaction, draw_engines, ramp`) from `list_score`, or `[]` with no list.
- `salt`:
  - Items are the bracket's combos with non-null `salt` (kind `"combo"`, their cards), plus `salt_for(played card names)` (kind `"card"`, `[name]`).
  - Sorted by salt, highest first, and the first 5 kept. `top` = the first item's salt.
  - `null` when there are no items or `cards_hidden`.
- `opponents` are sorted by games, most first; names and art come from the cache.
- A deck outside the viewer's pod, or a viewer with no pod: power = list score (`l_ref` of the viewer's pod, or 5.0), with `results`, `rank` and `expected_wins` null, games 0, and `pod`, `opponents` and `components` filled only from the list.
- Hidden list (`not can_view`): every `cards` is `[]`, `salt` is null, and `cards_hidden` is true.

**`pod_rankings`:**
- The decks in ranking order, with `bracket` = the cached `bracket["bracket"]` or null.
- `current_season` comes from `current_season(season_today())` and is null when there isn't one.
- A viewer with no pod gets `decks []`.

- [ ] **Step 1: Write the failing tests.** Seed a pod with 6 decks, 4 of them with lists (one hidden), and about 12 matches including one draft-winner game. Monkeypatch `fetch_spellbook` and `salt_for`.
  - `test_power_for_deck_with_list_and_games`: power, list, results, games, rank, expected_wins and card_count are all present, and `pod` has `ranked_of` entries.
  - `test_hidden_list_blanks_names_keeps_counts`: as a non-owner, `cards_hidden` is true, every component's `cards == []`, `salt is None`, and the counts are unchanged.
  - `test_salt_merges_combos_and_cards`: a combo at 2.4 and cards at 2.82 and 1.9 → items in salt order, `top == 2.82`, at most 5 items.
  - `test_salt_off_lists_combos_only` (Review Focus 4): with the setting off → every item has `kind == "combo"`.
  - `test_no_pod_viewer_gets_list_only` (Review Focus 3): as anonymous, `rank is None`, `pod == []`, `opponents == []`, and power == list. Rankings return `decks == []`.
  - `test_deck_outside_pod_is_not_ranked` (Review Focus 5).
  - `test_no_list_no_games_power_null`.
  - `test_spellbook_down_still_scores` (Review Focus 1).
  - `test_rankings_season_scope`: a deck with games only in an earlier season appears with `season=all`, but not with `season=current`.
  - `test_match_create_clears_cache`: power changes after a new match is posted through the API.
- [ ] **Step 2:** Run `uv run pytest tests/test_power_endpoint.py -v`. Expect FAIL.
- [ ] **Step 3: Implement** `pod_power.py`, `schemas/power.py`, `routers/power.py`, the `ROUTERS` entry and the cache-clear calls.
- [ ] **Step 4:** Run `uv run pytest` in full. Expect PASS.
- [ ] **Step 5:** Run `npm run generate -w @podpal/api-client`, then `npm run check -w @podpal/api-client`. Expect a clean diff after the commit.
- [ ] **Step 6: Commit** `feat: deck power and pod power rankings endpoints with per-pod cache`

### Task 7: Calibrate on the pod's real decks

**Files:**
- Create: `backend/scripts/power_calibration.py`. It reads a `deck_lists` export, a `decks` export and the live tag file, then prints a table. No database writes.
- Modify (maybe): the constants in `list_score.py`.

- [ ] **Step 1: Read-only export** (Nathan approved).
  - Find the prod Mongo container with `docker ps --format '{{.Names}}' | grep -i mongo` (expected `mtg-mongodb`).
  - Run `docker exec <it> mongoexport --db mtg_leaderboard --collection deck_lists --jsonArray > /tmp/claude-1000/s/163714567296/scratchpad/deck_lists.json`, and the same for `decks`.
  - Nothing is written to prod.
- [ ] **Step 2:** Run the script. It prints a table of deck, commander, owner, cached bracket, list score and the top three components by points.
- [ ] **Step 3:** Show Nathan the table.
  - Tune the constants block if the ordering or the bands don't match how the pod sees those decks.
  - Re-run the Task 4 tests. Change the band fixtures only if Nathan agrees the bands move.
- [ ] **Step 4: Commit** `chore: power calibration script` (plus any constant changes).

### Task 8: Shared types and screen helpers (`packages/core`)

**Files:**
- Create: `packages/core/src/types/power.ts`
- Modify: `packages/core/src/types/decklist.ts` (`DeckCombo`)
- Create: `packages/core/src/areas/power.ts`
- Modify: `packages/core/src/index.ts`. Add `export type * from './types/power'` and `export * from './areas/power'`.
- Create: `packages/core/test/power.test.ts`

**Interfaces:**
- Produces (types): hand-written mirrors of the Task 6 schemas, field for field: `DeckPower`, `PowerDot`, `PowerComponent`, `PowerSaltItem`, `PowerSalt`, `PowerOpponent`, `PowerRankings`, `PowerRankedDeck`, `PowerSeason`.
  - `DeckCombo` gains optional `speed`, `salt`, `salt_votes`, `lock`, `mana_value_needed` and `bracket_tag`.
- Produces (helpers):
  - `DECK_TABS = ['list', 'stats', 'power', 'history'] as const` and `type DeckTab`.
  - `deckTabs(listed: boolean, hidden: boolean): DeckTab[]`. Listed → all four; hidden → `['stats','power']`; otherwise → `['power']`.
  - `POWER_LIST_TITLES: Record<PowerListKey, string>`, in order: Game Changers, Combos, Fast mana, Tutors, Interaction, Free interaction, Card draw, Ramp, Mass land denial, Extra turns. The keys are `game_changers, combos, fast_mana, tutors, interaction, free_interaction, draw_engines, ramp, mass_land_denial, extra_turns`.
  - `powerListRows(power: DeckPower, bracket: DeckBracket | null): PowerListRow[]`.
    - `PowerListRow = {key, title, count, marked: boolean, groups: string[][]}`.
    - Always 10 rows, zero rows included.
    - Game Changers, Combos, Mass land denial and Extra turns take their counts and groups from `bracket`, the way `bracketReasonRows` does. The six role rows take theirs from `power.components`.
    - `marked`: the key is in `bracket.reasons`; or the key is `combos` and the reasons include `two_card_combos`, or include `spellbook` with a combo count > 0.
  - `stripDots(dots: PowerDot[], deckId: string | null, viewerId: string | null): {left: number, kind: 'deck' | 'mine' | 'other'}[]`.
    - `left = (power − 1) / 9 × 100`, clamped to 0–100.
    - The `'deck'` dot is last, so it draws on top.
  - `powerRank(rank: number | null): {text: string, rarity: Rarity | null} | null`. The text is `ordinal(rank)` and the rarity is `rarityForPlace(rank)`.
  - `saltTitle(item: PowerSaltItem): string`. The cards joined with `' + '`.
  - `opponentRecord(o: PowerOpponent): string`. Gives `` `${wins}–${their_wins}` `` (en dash).
  - `type PowerFilter = 'all' | 'mine' | `b${number}``.
  - `powerFilters(decks: PowerRankedDeck[]): {value: PowerFilter, label: string}[]`. Gives All decks, Mine, then one `B{n}` per distinct non-null bracket, in ascending order.
  - `filterRankings(decks, filter, viewerId): {deck: PowerRankedDeck, rank: number}[]`. `rank` is the place in the unfiltered list.

- [ ] **Step 1: Write the failing tests** in `power.test.ts`:
  - `deckTabs` covers all three cases.
  - `powerListRows`:
    - Returns 10 rows in order, with titles exactly as listed.
    - A zero row is kept.
    - `spellbook` marks Combos only when there are combos.
    - Hidden-list groups are empty while counts are kept.
  - `stripDots`: positions for 1, 5.5 and 10 → 0, 50 and 100; the `'deck'` dot comes last; `'mine'` is set by `player_id`.
  - `powerRank(3)` → `{text: '3rd', rarity: <rarityForPlace(3)>}`, and `powerRank(null)` → null.
  - `opponentRecord` uses an en dash.
  - `powerFilters`: B chips are ascending and null brackets are skipped. `filterRankings('mine')` keeps the pod ranks.
- [ ] **Step 2:** Run `npm test -w @podpal/core`. Expect FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4:** Run `npm test -w @podpal/core` and `npm run typecheck -w @podpal/core`. Expect PASS.
- [ ] **Step 5: Commit** `feat(core): power types and screen helpers`

### Task 9: Web: the Power tab and the rankings screen

**Files:**
- Modify: `apps/web/src/services/api.ts`. Add `powerApi = { deck(deckId), rankings(season: 'all' | 'current') }` on `/api/power/...`, returning the core types.
- Modify: `apps/web/src/routes.ts`.
  - Import `DECK_TABS` and `DeckTab` from core instead of declaring them.
  - Add `paths.power = '/stats/power'` and `routes.power(deckId?: string)`, which appends `?deck=`.
  - Add the `SHELL` entry `{ path: paths.power, tab: 'stats', bar: true }`.
- Modify: `apps/web/src/main.tsx`. Add a `<Route>` for `paths.power` inside the `MainLayout` group.
- Modify: `apps/web/src/pages/DeckPage.tsx`.
  - `TAB_LABELS.power = 'Power'`. Tabs come from `deckTabs(listed, hidden)`; the no-list branch now renders the Power tab.
  - Load power with `useLoad(() => powerApi.deck(deckId), [deckId, stamp, attempt])`.
  - Hide `<Figures>` while `tab === 'power'`, and hide `Segmented` when `tabs.length === 1`.
  - No list: the Power panel, then `DeckGames`.
- Modify: `apps/web/src/components/deck/DeckBracket.tsx`.
  - Keep `BracketTicks`.
  - Turn `DeckBracket` into `BracketGauge({ bracket, sourceUrl })`: the section head "Bracket" with `bracketName` at the right, the gauge, and the source chips.
  - The reason sections move into the Power tab.
- Create: `apps/web/src/components/deck/DeckPower.tsx`, laid out in the spec's §7 order. Props: `{ power: DeckPower; bracket: DeckBracket | null; cards?: DecklistCard[]; sourceUrl?: string; deckId: string; viewerId: string | null; onLink?: () => void }`.
- Create: `apps/web/src/components/power/PowerStrip.tsx` (`stripDots` → absolutely positioned dots and the axis labels 1 · 5 · 10) and `apps/web/src/components/power/PowerMeter.tsx` (label, bar and value, or "–").
- Create: `apps/web/src/pages/PowerRankings.tsx`. Laid out as in spec §8:
  - `TopBar` with `onBack={useBack(routes.stats('decks'))}` and the title "Power".
  - Chips: `Chip` in a `stats-power-chips` row.
  - `PowerStrip` with no `'deck'` dot.
  - `Group` of `Row`s with `rank`, `leading={<ArtThumb>}`, title = the deck name, sub = the owner plus a `stats-power-tag` "B{n}", and `value` = the `toFixed(1)` string.
  - A tinted row via the `stats-power-row--from` class when `deck_id === ?deck`, and `to={routes.deck(id, 'power')}`.
  - The season chip calls `powerApi.rankings('current')`.
- Modify: `apps/web/src/components/pod-dynamics/DecksTab.tsx:79`. Above "Deck tiers", add `<Row plain title="Power" chevron to={routes.power()} />` (or the kit's equivalent plain row).
- Modify: `apps/web/src/styles/stats.css`. Add `stats-power-*` classes (score, strip, meters, chips, tag, tinted row, list rows, card strip, the "No list yet" card) using token variables only.
- Modify: `docs/plans/2026-12-06-design-v2-app-notes/phase3-requests.md`. List PowerStrip, PowerMeter, the chip row, the tag chip and the CTA card as local pieces.

**What it shows.** Exactly the spec's §7 and §8:
- The words "Power", "of {n} decks", "List", "Results", "Games", "Wins", "Expected wins", "Bracket", "In the list", "{n} cards", "Salt", "of 4", "Against", "{n} games", "No list yet", "Add a Moxfield link" and "No games yet".
- On the rankings screen: "All decks", "Mine", "B{n}" and the season label.
- The rank opens `routes.power(deckId)`.
- In In the list, a row whose `groups` aren't empty has a chevron and opens its card images. Each card is a `CardFace` found with `cardFinder(cards)`; Combos get one strip per combo.
- With `cards_hidden`, there is no chevron.
- "Add a Moxfield link" calls `onLink`, which DeckPage wires to `openSheet('link')`. Only the owner sees it.

- [ ] **Step 1:** Make the API, routes and Route changes, then run `npm run typecheck -w @podpal/web`.
- [ ] **Step 2:** Build `PowerStrip`, `PowerMeter`, `BracketGauge` and `DeckPower`, and wire up `DeckPage`.
- [ ] **Step 3:** Build `PowerRankings` and the Decks tab row.
- [ ] **Step 4:** Add the CSS and update `phase3-requests.md`.
- [ ] **Step 5:** Run `npm run typecheck`, `npm run lint -w @podpal/web` and `npm run build:web`. Expect no errors.
- [ ] **Step 6: Commit** `feat(web): Power tab on the deck page and the pod's power rankings`

### Task 10: Mobile: the Power tab and the rankings screen

**Files:**
- Modify: `apps/mobile/src/features/dynamics/deck/requests.ts`.
  - `deckPageKeys.power(deckId)` = `['deckPage', deckId, 'power']`.
  - `fetchPower(deckId)` wraps the generated `powerGetDeckPower`, with 404 → null through `settle()`.
- Modify: `apps/mobile/src/features/dynamics/deck/DeckScreen.tsx`.
  - Drop the local `DECK_TABS` in favour of core's `deckTabs(listed, hidden)`. Add the power query.
  - `change()` invalidates the power key.
  - Add `'powerGetDeckPower'` and `'powerGetPowerRankings'` to the list endpoints invalidated with `LIST_ENDPOINTS`.
  - Hide the figures on Power and the tabs when there is only one.
  - No list: the Power panel, then the games list.
- Modify: `apps/mobile/src/features/manage/decks/deckMutations.ts`. Add the two power endpoints to the endpoints a deck change invalidates.
- Modify: `apps/mobile/src/features/dynamics/deck/DeckBracket.tsx`. Make the same split as web: keep `BracketTicks`, and add `BracketGauge`.
- Create: `apps/mobile/src/features/dynamics/deck/DeckPower.tsx` (same props and order as web).
- Create: `apps/mobile/src/features/power/PowerStrip.tsx`, `PowerMeter.tsx` and `PowerRankingsScreen.tsx`.
- Create: `apps/mobile/src/app/(tabs)/stats/power.tsx`. It sets `headerShown: false`, draws its own `TopBar`, reads the `deck` param, and renders `PowerRankingsScreen`. The pattern is `app/(tabs)/(pod)/leaderboard.tsx`.
- Modify: `apps/mobile/src/features/dynamics/DecksTab.tsx:75`. Add a "Power" row with a chevron above "Deck tiers", `href="/stats/power"`.
- Data:
  - Rankings use `useQuery(powerGetPowerRankingsOptions({ query: { season } }))` from `@podpal/api-client/query`.
  - The rank on the deck page calls `router.push({ pathname: '/stats/power', params: { deck: deckId } })`.
  - A ranking row calls `router.push({ pathname: '/deck/[deckId]', params: { deckId, tab: 'power' } })`.

**What it shows:** the same words, order and states as Task 9.

- [ ] **Step 1:** Make the requests, keys and invalidation changes, then run `npm run typecheck -w @podpal/mobile`. This regenerates the typed routes.
- [ ] **Step 2:** Build `PowerStrip`, `PowerMeter`, `BracketGauge` and `DeckPower`, and wire up `DeckScreen`.
- [ ] **Step 3:** Add the rankings route and screen, and the Decks tab row.
- [ ] **Step 4:** Run `npm run typecheck`, `npm test` and `npm run lint -w @podpal/mobile`. Expect no errors.
- [ ] **Step 5: Commit** `feat(mobile): Power tab on the deck page and the pod's power rankings`

### Task 11: Final verification
- [ ] Run `cd backend && uv run pytest` with Mongo on 27099. Expect all to pass.
- [ ] Run `npm test`, `npm run typecheck`, `npm run build:web`, `npm run lint -w @podpal/web`, `npm run lint -w @podpal/mobile` and `npm run check -w @podpal/api-client`. Expect all clean.
- [ ] **Integration:**
  - Start a throwaway Mongo on 27099, seeded with `tools/v2-check/stack.sh up <slot>` or the backend seed script, so that "Ninja Tax" and "Extra Turns, Sorry" have lists.
  - Run uvicorn on a spare port with `ENVIRONMENT=development` and `EDHREC_CARD_SALT=false`, and sign in with `POST /api/auth/dev/login`.
  - `GET /api/v1/power/decks/{id}` for: a listed deck with games, a hidden list as a non-owner, a deck with no list but with games, and a deck with no list and no games.
  - `GET /api/v1/power/rankings?season=all` and `?season=current`.
- [ ] Add a short "Power" entry to `docs/plans/2026-12-06-design-v2-app-notes/phase3-web-stats.md` listing the departures from the mocks named in the spec's "My calls".
- [ ] Report to Nathan. No deploy, no push.
