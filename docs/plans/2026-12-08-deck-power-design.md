# Deck power score — design

## Context
Nathan wants the Bracket tab on a deck to go deeper: pull in several outside ways of judging Commander deck power, combine them with Pod Pal's own game results into one composite power score, and show how the deck performs against the other decks in the pod.

**Primary goal:** an honest read on one deck — how strong the list is, whether results back it up, where it ranks among the pod's decks. **Later (not now):** matchmaking / balancing tables; the rating built here must already be able to predict win chances so that becomes a new screen, not a new model.

### Decisions made with Nathan
- Headline number: **Power on a 1–10 scale** (community power-level language), with List and Results shown under it.
- Approach **A: one rating with the list as the head start.** List score sets where a deck's rating starts; every game moves it, opponent-adjusted. Power = that rating mapped to 1–10.
- **All past games count equally**, even after list changes (no decay, no reset on upgrades).
- **Salt = Commander Spellbook combo salt** (0–4 community votes per combo), not EDHREC card salt. Already in the Spellbook response we fetch today (`combo.salt`, `combo.saltVoteCount`) — verified live 2026-12-08. No new outside call.
- Salt and synergy sit **beside** power, never inside it. (EDHREC synergy/lift not used: on-theme ≠ strong, and EDHREC's terms forbid automated pulls.)

### My calls (Nathan can overrule)
- Built on **main** in this worktree (`power-level`); the v2 branch can consume the same endpoint later.
- **Results use winner-only ranks** (winner 1st, everyone else tied 2nd), not full elimination order. I'd floated full order earlier; switching because strong decks get targeted and die first, so finish order punishes the decks we're trying to recognise, and winner-only treats tracker and manual games the same. Matches the pod's player Elo.
- Results are **per pod** (viewer's current pod), **all-time** (not per season). Only games with 3+ decks count (same as Elo). Draft decks (`deck_id` starting `draft-`) skipped. Borrowed games count for the deck.
- Decks without a linked list still get a power score from results (List shows "—").
- Tab renamed **Bracket → Power**; existing bracket badges and rows live inside it.
- Hidden lists: power, counts and salt numbers shown; card names (including combo card names) blanked, same rule as today's `HIDDEN_LIST_SHOWS_BRACKET_CARDS = False`.
- UI is terse: labels and numbers only, no helper text (global CLAUDE.md + memory).

## What exists today (main)
- Bracket tab: `DeckBracketTab` in `frontend/src/components/DeckStatsPanels.tsx:187-241`, inside `frontend/src/components/DecklistModal.tsx` (tabs `list|stats|bracket|history`, `:216-238`, `:455-468`). Modal opened from deck cards in `frontend/src/components/PlayerDetail.tsx:544-549` (own profile, or `has_decklist`/`has_deck_stats`).
- Endpoint `GET /api/decks/{id}/decklist/bracket` → `get_bracket` / `bracket_for` in `backend/app/routers/decklists.py:162-194` (cached on `DeckList.bracket`, keyed on list `version` + `RULES_VERSION`).
- Estimate: `estimate()` / `fetch_spellbook()` in `backend/app/services/decklists/bracket.py`. `played()` / `is_land()` in `backend/app/services/decklists/stats.py`.
- Cards: `DeckList.cards: list[DeckCard]` with `oracle_id`, `type_line`, `mana_value`, `oracle_text`, `game_changer`, `produced_mana` (`backend/app/models/decklist.py`).
- Matches: `Match` / `MatchPlayer` (`backend/app/models/match.py`); `fetch_pod_matches` + `get_pod_decks` in `backend/app/services/pod_data.py`. Player Elo per pod in `backend/app/services/elo_calculator.py` (pattern to mirror, not reuse).
- Background loop: `backend/app/services/decklists/scheduler.py` (hourly wake), started in `backend/app/main.py:22`.
- Frontend API: `decklistApi` + `DeckBracket` type in `frontend/src/services/api.ts:677-776`. Service worker caching rules in `frontend/vite.config.ts:60-82` (`/api/decks/*/decklist` NetworkOnly; other `/api/decks` stale-while-revalidate).

## Research behind it (2026-12-08)
- Official brackets: Scryfall `game_changer` (53 cards, last change 2026-02-09). WotC removed tutor limits Oct 2025. Spellbook `POST /estimate-bracket` returns `bracketTag` (E/C/O/P/S/R/B → 1/2/2/3/3/4/banned) and per combo `speed` (1–5), `definitelyTwoCard`, `lock`, plus `combo.salt` / `saltVoteCount` / `manaValueNeeded`.
- Card roles: Scryfall **oracle_tags** bulk file (~6 MB, daily; tag objects `{id, slug, taggings[{oracle_id}]}`; key on slug at download time, slugs can change).
- Playgroup (528k games): declared bracket explains ~2–3% of result variance; a deck's own results predict far better → list score as prior, results take over.
- Ratings: `openskill` 6.x (PlackettLuce; `rate(teams, ranks=[1,2,2,2])`, `predict_win`), Python ≥3.10.

## Design

### 1. Bracket fixes (`services/decklists/bracket.py`)
- Drop the `tutors > 3 → B3` rule (tutors stay listed, as a power input, not a bracket reason).
- Read Spellbook's `bracketTag`; bracket = max(our rules, tag number). B stays 2 at minimum (we can't detect B1); never infer B5. Accept Spellbook's stricter reads (e.g. two extra-turn spells → 4; Thassa's Oracle + Demonic Consultation → 4) — matches WotC's B4 for chained extra turns / early two-card wins.
- Tag `B` (banned card present) hides the real tag: then use the highest per-combo `combo.bracketTag` plus our rules, and add a **Banned** row listing `cards[].banned` cards.
- Keep per combo: `speed`, `salt`, `salt_votes`, `lock`, `mana_value_needed`, plus existing `cards`, `two_card`, `results`.
- Bump `RULES_VERSION` to 3 so cached estimates recompute.

### 2. Card roles (new)
- `CardRoles` Beanie doc (collection `card_roles`: `oracle_id` unique, `roles: list[str]`), registered in `app/database.py:init_db`.
- `services/decklists/card_roles.py`: download Scryfall `oracle_tags` bulk (index entry's `jsonl_download_uri`, gzipped JSONL, ~19 MB unpacked, ~4.6k tags with `parent_ids`/`child_ids`). **Tags are a tree and parents like `tutor`/`removal` have no direct taggings: a role = the cards on the tag and all its descendants**, minus the exclusions in **Card-role rules** below. Role keys: `tutor`, `ramp`, `interaction`, `free_interaction`, `draw_engine`. Fast mana is a **curated name list in code**, not tags; **Sol Ring excluded**, it's in every precon.
- Key tags by slug at download time (resolve to id within that file). Refresh weekly from the existing scheduler loop (first wake runs it when the collection is empty or the last refresh is older than 7 days). Bulk index: `GET https://api.scryfall.com/bulk-data`, type `oracle_tags`, with User-Agent/Accept headers.
- Card with no roles found (untagged/new): fall back to today's `is_tutor` regex for tutors; otherwise no roles.

### 3. List score (new, pure function)
`services/power/list_score.py: list_score(cards, roles, bracket) -> {score, components}` over `played()` cards.

Score = 2.5 + Σ component points (max 10). Each component saturates linearly at its cap:

| Component | Count | Cap | Weight |
|---|---|---|---|
| Game Changers | `game_changer` cards | 8 | 1.75 |
| Fast mana | fast_mana role / curated | 6 | 1.25 |
| Combo | fastest relevant combo: `speed/5 × (1.0 two-card, 0.8 otherwise)` | — | 1.25 |
| Tutors | tutor role | 8 | 0.75 |
| Interaction | interaction role | 15 | 0.75 |
| Free interaction | free_interaction role | 4 | 0.5 |
| Card draw engines | draw_engine role | 8 | 0.5 |
| Ramp | ramp role (incl. fast mana) | 12 | 0.5 |
| Curve | avg mana value of nonland played cards: 3.6 → 0, 2.2 → full | — | 0.25 |

Targets (tests assert bands with synthetic fixtures): plain precon ≈ 3.5–4.5; upgraded B3 ≈ 5.5–6.5; optimized B4 ≈ 7.5–8.5; cEDH ≈ 9.5+. All weights/caps in one constants block for tuning.

`components` per row: `{key, count, points, cards[]}`. Computed on the fly while building the per-pod cache (pure and cheap); not stored on `DeckList`. Brackets come from the cached `DeckList.bracket` (any rules version; combos missing `speed` count as speed 3); a list with no cached bracket gets one via `bracket_for`. The scheduler sweeps stale brackets (old rules or version) sequentially each wake so caches catch up after the rules bump.

### 4. Rating (new, pure function)
`services/power/ratings.py: replay(matches, list_scores, l_ref) -> {deck_id: DeckRating}` using `openskill.models.PlackettLuce`.
- Order games by `(match_date, created_at)`. One team per seat's `deck_id`; ranks winner 1, others 2.
- Prior: deck starts at `μ0 = MU_BASE + POINTS_PER_POWER × (L − L_ref)`, σ = `PRIOR_SIGMA`, where L = deck's list score and `L_ref` = mean list score of the pod's decks that have lists (5.0 if none). Decks without lists start at `MU_BASE`.
- Run a second, flat-prior rating alongside (everyone at `MU_BASE`) for the Results number.
- Map back to the 1–10 scale: `power = L_ref + (μ − MU_BASE) / POINTS_PER_POWER`, clamped 1–10. Same for results from the flat rating.
- **Win chance = Plackett-Luce first-place probability**, `exp(μ_i/c) / Σ_j exp(μ_j/c)` with `c = sqrt(Σ_j (σ_j² + β²))` (the model's own formula). **Not** openskill's `predict_win`, which averages pairwise odds and caps every deck at 50% in a 4-pod.
- Calibration targets (constants tuned to hit them, tests assert them):
  - `POINTS_PER_POWER`: +1 power vs three average **settled** decks (σ ≈ 3) ≈ 25% → ~31.5% win chance at a 4-table.
  - Prior σ0 for list-seeded decks: the list head start is worth ~8 games (results dominate by ~10 games).
- Per deck also: `games`, `wins`, `expected_wins` = Σ first-place probability for this deck using ratings **before** each game, and `opponents` (decks it shared tables with: games, its wins, their wins).
- With 0 games: power = list; results = null.

### 5. Endpoint
`GET /api/decks/{deck_id}/power` (new `routers/power.py` mounted under `/api/decks`, or in `decklists.py`). Pod = viewer's `current_pod_id` (via `get_optional_player`); no viewer/pod → list only.
- Loads pod matches (all-time, 3+ decks), list scores for every deck seen + every pod deck (`get_pod_decks`, not disabled), replays, caches per pod in memory. `Match` has no `updated_at`, so the cache is **cleared from the match create / update / delete routes** (`routers/matches.py`; event games are created through the same route), deck update/delete, list link/refresh/delete, the weekly card-roles refresh, and the stale-bracket sweep. Single uvicorn worker, so in-process clearing is enough.
- Response:
```
{ power, list, results, games, wins, expected_wins,
  rank, ranked_of,
  pod: [{deck_id, deck_name, commander, player_name, power}],   // strip
  components: [{key, count, points, cards[]}],
  salt: {top, combos: [{cards[], salt, votes}]},
  opponents: [{deck_id, deck_name, player_name, games, wins, their_wins}],
  bracket: <today's bracket response> | null,
  cards_hidden }
```
- Rank among pod decks (not disabled) that have a list or ≥1 pod game.
- `vite.config.ts`: add `/api/decks/*/power` to the NetworkOnly rule.

### 6. Power tab (frontend)
**Mockup:** https://claude.ai/artifact/25tvHwmnTrRmhXhmfnwoXW (desktop, phone, hidden list, no list, no games).

Replace `DeckBracketTab` with `DeckPowerTab`; tab label "Power". The modal opens for any deck with a list **or** games (adjust `PlayerDetail.tsx:544-549` gating). Tab sets: visible list → List, Stats, Power, History; hidden list → Power, Stats; no list → Power only, and a single tab hides the tab bar.

Top to bottom:
- **Hero panel:** "Power" label over the big number; `#3 of 24` chip at the right; a 1–10 strip with one dot per pod deck, this deck highlighted; five figure boxes: List, Results, Games, Wins, Expected ("—" when empty; three across on a phone).
- **Bracket badges:** PodPal, Moxfield, and Moxfield auto when it differs.
- **Rows:** Game Changers, Fast mana, Combos, Tutors, Interaction, Free interaction, Card draw engines, Ramp, Avg mana value, Mass land denial, Extra turns, Banned (only when > 0). Count at the right, amber when the row sets the bracket, grey at 0; a row with cards opens to list them (two columns on desktop, one on a phone and for combos).
- **Salt panel:** the saltiest combo's salt as `2.4 / 4`, then each combo with its salt. Shown only when a combo has salt votes.
- **Opponents panel:** top 5 by games together: `deck · player`, `N games`, `its wins–their wins`.
- **States:** hidden list = all numbers and counts, rows don't open, no combo names; no list = hero + opponents only; no games = Results, Wins and Expected show "—", no opponents.
- **Open question:** a thin bar under each row title showing its share of the list score (the "bars" tweak in the mockup). Not in the build unless Nathan wants it.

No explanatory text anywhere. Pod strip in plain divs.

## Not in this build
Matchmaking screen; power chip on deck cards / leaderboard sort; v2 port; mana-base quality and price signals; EDHREC commander priors; per-season power.

## Card-role rules (checked against the 2026-12-08 tag file)
Roles come from Scryfall oracle tags, walking each tag's descendants:
- **tutor** = cards on any tag under `tutor`, excluding the `tutor-to` and `tutor-land` subtrees (601 cards; Demonic, Vampiric, Gamble, Entomb… in; Cultivate, Evolving Wilds out).
- **ramp** = `ramp` subtree minus `donate-rampant-growth` (2,488; Path to Exile out).
- **interaction** = `removal` ∪ `counterspell` subtrees, minus land-only removal: cards under `removal-land` with no tag under `removal-creature`, `removal-artifact`, `removal-enchantment`, `removal-planeswalker`, `removal-nonland`, `sweeper` or `counterspell` (7,120; Strip Mine, Wasteland out; Boseiju, Beast Within in).
- **free_interaction** = `counterspell-free` ∪ `pitch-spell` ∪ `cycle-c20-free-spell` subtrees (55).
- **draw_engine** = `draw-engine` subtree (1,727).
- **Fast mana is a curated name list, not tags**: tag-based fast mana pulls in Temple of the False God, bounce lands, Mana Geyser and similar.
