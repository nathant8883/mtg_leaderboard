# Deck power score: design

## Context
Nathan wants the deck's Bracket tab to go deeper. It should bring in outside ways of judging how strong a Commander deck is and combine them with Pod Pal's own game results into one power score. It should also show how the deck does against the pod's other decks.

**Primary goal:** an honest read on one deck: how strong the list is, whether its results back that up, and where it ranks among the pod's decks.

**Later (not now):** matchmaking and balancing tables. The rating built here must already predict win chances, so that later work is a new screen, not a new model.

**Design source:** Milo (the designer) drew the screens in the v2 design: `~/mtg_leaderboard-design`, branch `design/v2-system`, commit `62d60e4`.
- Screens: `docs/design/v2/screens/power.html`, `power-other.html`, `power-nolist.html`, `power-new.html`, `power-rank.html`.
- Renders: `docs/design/v2/after/power*.jpg`.
- Generator: `docs/design/v2/tools/gen_power.py`.
- Notes: `docs/design/v2/index.html`, section "Power".

My earlier mockup was dropped.

### Decisions made with Nathan
- **Ships in the v2 app only** (web and mobile). Today's app on main gets nothing.
- Headline: **Power on a 1–10 scale**, labelled "Composite Power", with Deck list and Pilot Score shown under an "Against the Meta" head (renamed from List and Results on 2026-12-08; Results was "Track record" until 2026-12-09).
- **Approach A: one rating, with the list as the head start.** The list score sets where a deck's rating starts, and every game moves it with the opponents taken into account. Power is that rating mapped to 1–10.
- **All past games count equally** on the deck page, even after list changes: no decay, and no reset on upgrades.
- **Salt has two sources.**
  - Combos: Commander Spellbook combo salt, already in the Spellbook response we fetch.
  - Single cards: EDHREC card salt.
  - A setting, `EDHREC_CARD_SALT` (default on), turns EDHREC off completely: no downloads, and Salt goes back to combos only.
- **The rankings' Season chip re-scores power** from that season's games only, with the same list head start. The deck page stays all-time.
- **Tabs:**
  - A list the viewer can open: List, Stats, Power, History.
  - A hidden list seen by someone else: Stats and Power (no History, because it names cards).
  - No list: Power only.
- **Ways into the rankings:** tap the rank ("3rd of 24 decks") on a deck's Power tab, or a "Power" row at the top of Stats › Decks.
- **Checks:** typecheck and tests only. No screenshots against the mocks.
- The read-only read of the production `deck_lists` to calibrate the list score is approved.
- Salt and synergy sit **beside** power, never inside it. EDHREC synergy and lift aren't used: on-theme isn't the same as strong.

### My calls (Nathan can overrule)
- **Branch:** everything, backend included, is built on this worktree's `power-level` branch, now rebased onto `design-v2-app`. v2 already has response models, the generated mobile client and contract tests. The decklist and bracket code is the same on main and v2.
- **Results use winner-only ranks:** the winner is 1st and everyone else ties for 2nd. Strong decks get targeted and die first, so finishing order would punish the decks we're trying to recognise. Winner-only also treats tracker and manual games the same, and matches the pod's player Elo.
- **What counts:** results are per pod (the viewer's current pod). Only games with 3+ decks count, as with Elo. Draft decks (`deck_id` starting `draft-`) are skipped. Borrowed games count for the deck.
- Decks without a list still get a power score from results (List shows "–").
- **Hidden lists:** someone else sees power, the figures, the bracket, the Construction counts and Against. They don't see card names: rows don't open and there's no Salt section. This follows Milo's `power-other` mock, where "someone else's deck shows counts only".
- **Departures from the mocks:**
  - The deck page's top figures are four at most: Win rate, Record, Bracket for a deck with a list and Power when it has one, with Games first when either is missing (Power added 2026-12-08; a record with its rate inside does not fit a quarter of a phone, so Win rate keeps its own slot). On the Power tab they are hidden, because Against the Meta has its own Record, Expected wins and Edge. The Power mocks have no top figures.
  - With one tab (no list), the tab bar is hidden.
  - `power-new` stops after Bracket, but a new deck with a list still shows Construction and Salt. Its Against is empty, so it's left out.
- **Salt rows:** the deck's five saltiest items (combos and cards together), highest first. Above them (2026-12-08, Nathan asked) the deck's Salt Sum, its rank among the pod's lists and a strip like Power's, in place of Milo's "{top} of 4" headline.
- **The rankings' chips:**
  - All decks, Mine, and one B chip per bracket present (B3, B4…) form one single-choice group.
  - The Season chip toggles on and off by itself and is labelled with the current season's name.
  - With Season on, the ranking holds decks with at least one game this season.
- **Rankings highlights:**
  - The row of the deck you came from is tinted.
  - Your own decks' dots on the strip are orange.
  - Tapping a row opens that deck's Power tab.
- **The curve is back as its own row** (2026-12-08, Nathan asked): "Avg mana value" sits in Construction after Ramp, so the score shows what it counts. Milo's rows have none.
- **No Banned row**, since Milo has none. Spellbook's "B" tag is still handled in the bracket maths.
- **A deck with no list keeps today's games list** (`DeckGames`) under the Power panel, so going to Power-only takes nothing away from that page.
- **Gems in Construction** go on rows whose key is a bracket reason. When Spellbook's tag raised the bracket (reason `spellbook`), the gem goes on Combos if the deck has any.
- UI copy is titles, labels and numbers only.

## What exists today (v2, branch `design-v2-app`)
- **Deck page, web:** `apps/web/src/pages/DeckPage.tsx`.
  - Tabs come from `DECK_TABS` in `apps/web/src/routes.ts:50`. The tab set is decided at lines 165-172, top figures at 175-181 and 227, panels at 245-258.
  - `?tab=` is read through `tabFrom`.
  - Data is loaded with `useLoad` (`components/pod-dynamics/useLoad.ts`).
- **Deck page, mobile:** `apps/mobile/src/features/dynamics/deck/DeckScreen.tsx`.
  - Tabs at lines 26-28, tab set at 150-159.
  - Query keys come from `requests.ts:41-50`. `change()` invalidates them at 72-96.
- **Bracket today:** `DeckBracket` / `BracketTicks` in `apps/web/src/components/deck/DeckBracket.tsx` and `apps/mobile/src/features/dynamics/deck/DeckBracket.tsx`.
  - The gauge and source chips come from `packages/core/src/areas/stats.ts`: `bracketScale` :83, `bracketSources` :138, `bracketReasonRows` :109, `cardFinder` / `cardImageUrl` :152-198.
  - Card images use `CardGrid`.
  - The data type is `DeckBracket` in `packages/core/src/types/decklist.ts:63-86`, hand-written.
- **Kits:**
  - Web: `apps/web/src/ui/`. Mobile: `apps/mobile/src/ui/`.
  - Both have `Group`, `Row` (`rank`, `leading`, `title`, `sub`, `value`, `chevron`, `to`), `Rank`, `SectionHead`, `Chip`, `Gem`, `ArtThumb`, `CardFace`, `Figures`, `EmptyState`, `Button`.
  - The rank colours come from `rarityForPlace` and `ordinal` in `packages/core/src/utils/rarity.ts`.
  - Not in the kits: a dot strip, a label/bar/value meter, a chip row, a "B4" tag chip.
- **Link-a-list flow:** `DeckListSheet` on its `'link'` face, on web and mobile.
- **Stats:**
  - Web: `pages/PodDynamics.tsx`, tabs `STATS_TABS` (`routes.ts:47`). Decks tab is `components/pod-dynamics/DecksTab.tsx`, with "Deck tiers" at :79.
  - Mobile: `app/(tabs)/stats/` stack, `features/dynamics/DecksTab.tsx`, with "Deck tiers" at :75.
- **Backend:**
  - Routers are registered through `ROUTERS` in `backend/app/main.py:74-89`, under `/api/v1` and `/api`.
  - Response models are `ApiModel` (`backend/app/schemas/base.py`).
  - The mobile client is generated with `npm run generate -w @podpal/api-client`. The web uses its own axios client (`apps/web/src/services/api.ts`).
  - The season dependency `season_scope_dep` is in `backend/app/services/pod_data.py:20`.
  - The bracket: `estimate()` / `fetch_spellbook()` / `is_tutor()` in `backend/app/services/decklists/bracket.py`, and `bracket_for` / `get_bracket` in `backend/app/routers/decklists.py:162-194`.
  - `can_view` is in `services/decklists/access.py`. The decklist scheduler is `services/decklists/scheduler.py`.

## Research behind it (2026-12-08)
- **Official brackets:**
  - Scryfall's `game_changer` flag covers 53 cards; it last changed 2026-02-09.
  - WotC removed the tutor limits in Oct 2025.
- **Commander Spellbook:**
  - `POST /estimate-bracket` returns `bracketTag`: E/C/O/P/S/R/B map to 1/2/2/3/3/4/banned.
  - Per combo it returns `speed` (1–5), `definitelyTwoCard`, `lock`, and on `combo.combo`: `salt` (0–4), `saltVoteCount`, `manaValueNeeded`, `bracketTag`.
  - Spellbook has **no card salt**. Checked against its OpenAPI schema and Rhystic Study's live card record.
- **EDHREC card salt:**
  - The whole ranking is public JSON, 100 cards per page, saltiest first, 322 pages (about 32k cards).
  - Page 0 is `https://json.edhrec.com/pages/top/salt.json`; its cards are at `container.json_dict.cardlists[0].cardviews` and the next page is in `cardlists[0].more`.
  - Pages after that are `https://json.edhrec.com/pages/top/salt--{n}.json`, with `cardviews`, `more` and `total_pages`.
  - Each card has `name` and `salt` (a float, top about 3.05). Its `id` is a Scryfall *printing* id, not an oracle id, so we match by name.
  - Rhystic Study is 2.82, Thassa's Oracle 2.5. EDHREC's terms discourage automated pulls; Nathan chose to use it, behind the setting.
- **Card roles:** Scryfall's `oracle_tags` bulk file is about 6 MB gzipped JSONL, updated daily, with about 4.6k tags in a tree (`parent_ids` / `child_ids`). Key tags by slug when the file is downloaded.
- **Playgroup data (528k games):** declared bracket explains about 2–3% of the variance in results. A deck's own results predict far better, so the list score is the starting point and results take over.
- **Ratings:** `openskill` 6.x (PlackettLuce), Python ≥3.10.

## Design

### 1. Bracket rules v3 (`services/decklists/bracket.py`)
- **Drop the `tutors > 3 → B3` rule.** Tutors stay counted, as a power input, but are no longer a bracket reason.
- **Read Spellbook's `bracketTag`.** Bracket = max(2, our rules, the tag's number).
  - We can't detect Bracket 1 and never infer Bracket 5.
  - Accept Spellbook's stricter reads, e.g. two extra-turn spells → 4, or Thassa's Oracle + Demonic Consultation → 4.
- **Tag `B`** (a banned card is present) hides the real tag. In that case use the highest per-combo `combo.bracketTag`, plus our rules.
- **Keep per combo:** `speed`, `salt`, `salt_votes`, `lock`, `mana_value_needed`, `bracket_tag`, plus the existing `cards`, `two_card`, `results`.
- **`RULES_VERSION` → 3**, so cached estimates are recomputed. A scheduler sweep recomputes stale brackets one at a time.
- **Move `bracket_for` into the service.** Today's hidden-list shaping in `get_bracket` becomes `bracket_view(deck_list, bracket, viewer)`.

### 2. Card roles (new)
- **Storage:** `CardRoles` documents (`card_roles`: `oracle_id` unique, `roles: list[str]`).
- **Source:** built from Scryfall's `oracle_tags` file.
  - A role is the cards on a tag **and all its descendants**, minus the exclusions in **Card-role rules** at the end.
  - Role keys: `tutor`, `ramp`, `interaction`, `free_interaction`, `draw_engine`.
- **Fast mana** is a curated name list in code, not tags, and **excludes Sol Ring**, which is in every precon.
- **Refresh:** weekly, from the existing scheduler loop, also when the collection is empty. A `DataRefresh` record keyed `"card_roles"` remembers when it last ran.
- **Untagged cards** fall back to today's `is_tutor` regex for tutors and get no other roles.

### 3. Card salt (new, EDHREC)
- **Storage:** `CardSalt` documents (`card_salt`: `name_key` unique, `salt: float`).
- **Source:** EDHREC's salt pages, followed through `more` until there's no next page. Requests go one after another, with `User-Agent: PodPal/1.0`.
- **Matching:** `name_key` uses `normalize_card_name` (`services/decklists/common.py:34`). A double-faced card also matches on its front face, as in `scryfall_cards.py:88`.
- **Refresh:** from the scheduler when the last run (`DataRefresh` keyed `"card_salt"`) is more than 30 days old, also when the collection is empty.
- **The setting:** `edhrec_card_salt: bool = True` in `app/config.py` (env `EDHREC_CARD_SALT`). Off means:
  - no EDHREC requests at all;
  - Salt lists combos only;
  - stored salt is left alone but not read.

### 4. List score (pure function)
`services/power/list_score.py: list_score(cards, roles, bracket) -> {score, components}` works over `played()` cards.

Score = 2.5 + Σ component points, at most 10. Each component grows in a straight line up to its cap:

| Component (row label) | Count | Cap | Weight |
|---|---|---|---|
| Game Changers | `game_changer` cards | 8 | 1.75 |
| Combos | fastest relevant combo: `speed/5 × (1.0 two-card, 0.8 otherwise)` | — | 1.25 |
| Fast mana | curated list | 6 | 1.25 |
| Tutors | tutor role | 8 | 0.75 |
| Interaction | interaction role | 15 | 0.75 |
| Free interaction | free_interaction role | 4 | 0.5 |
| Card draw | draw_engine role | 8 | 0.5 |
| Ramp | ramp role at mana value 2 or less, plus fast mana | 12 | 0.5 |
| Avg mana value | average mana value of the spells (lands and commander left out, as on the Stats tab): full points at 2.2 or less, none at 3.5 or more | — | 0.5 |

- **Target bands** (tests assert them with synthetic decks): precon 3.5–4.5, upgraded Bracket 3 5.5–6.5, optimized Bracket 4 7.5–8.5, cEDH 9.5+.
- **Curve and cheap ramp (added 2026-12-08, Nathan asked):** fitted to public data. ScrollVault's 6,532 Archidekt decks (September 2026, self-declared brackets) put the median average mana value at 3.17, 3.16, 3.11, 3.04 and 2.20 for brackets 1–5, and lands at 37, 36, 36, 35 and 28. The curve barely moves between casual and optimized, so it gets 0.5 rather than more, and full points sit at the cEDH median. Playgroup's 66,865 four-player games found ramp at 2 mana or less adds about a point of win rate per card drawn, and ramp at 3 or more adds nothing, so Ramp counts only cheap ramp. Land count is not scored: within one player's decks, one more land goes with slightly less win rate, and low land counts only work because of the fast mana and ramp already counted.
- All weights and caps sit in one constants block for tuning against the pod's real lists.
- **Brackets used:** the cached `DeckList.bracket`, whatever its rules version. Old combos without `speed` count as speed 3.

### 5. Rating (pure function)
`services/power/ratings.py: replay(matches, list_scores, l_ref) -> {deck_id: DeckRating}`, using `openskill.models.PlackettLuce`.
- **Order and ranks:** games are taken in `(match_date, created_at)` order. Each seat's `deck_id` is one team; the winner ranks 1 and the others 2.
- **Starting point:**
  - A deck with a list starts at `μ0 = MU_BASE + POINTS_PER_POWER × (L − L_ref)` with σ = `PRIOR_SIGMA`.
  - `L_ref` is the mean list score of the pod's decks that have lists (5.0 if none).
  - Decks without lists start at `MU_BASE` with σ = `SIGMA_BASE`.
- **Results number:** a second rating, where every deck starts at `MU_BASE`, runs alongside.
- **Back to 1–10:** `power = L_ref + (μ − MU_BASE) / POINTS_PER_POWER`, clamped to 1–10. Results map the same way from the second rating.
- **Win chance** is the Plackett-Luce first-place probability, `exp(μ_i/c) / Σ_j exp(μ_j/c)` with `c = sqrt(Σ_j (σ_j² + β²))`. Never openskill's `predict_win`, which averages pairwise odds and caps every deck at 50% in a 4-player pod.
- **Calibration:**
  - `POINTS_PER_POWER`: +1 power against three average settled decks (σ ≈ 3) moves a 25% win chance to about 31.5% at a 4-player table.
  - `PRIOR_SIGMA`: the list head start is worth about 8 games.
- **Per deck:**
  - `games` and `wins`.
  - `expected_wins`: what an average deck would have won at the same tables. Per game, an average deck (μ = `MU_BASE`, this deck's σ) takes this deck's seat against the same opponents, with the ratings *before* the game; its first-place probabilities are summed. (Changed 2026-12-08: it used to be this deck's own probabilities, which a strong deck matches by definition.)
  - `vs_meta`: `(wins − expected_wins) / games`, the win rate above or below that average deck.
  - `performance`: `over` or `under` when wins are more than one standard deviation of luck (√Σ p(1 − p) over the same games) from `expected_wins`, `even` otherwise; null with no games.
  - `opponents`: games together, this deck's wins and their wins.
- **No games:** power = list and results = null.
- **Season scope:** the same replay over only that season's games, with the same list priors and `L_ref`.

### 6. Endpoints (new `routers/power.py`, `ROUTERS` entry `(power.router, "/power", "power")`)
Both endpoints use the viewer's `current_pod_id` (`get_optional_player`). The service is `services/power/pod_power.py`.

**Cache:**
- Each pod keeps one in-memory result per scope (`all` or a season number).
- `Match` has no `updated_at`, so the cache is cleared from:
  - the match create, update and delete routes;
  - deck update and delete;
  - list link, refresh and delete;
  - the card-roles and card-salt refreshes;
  - the stale-bracket sweep.
- There is one uvicorn worker, so clearing in process is enough.

**`GET /api/v1/power/decks/{deck_id}` → `DeckPower`** (404 when the deck doesn't exist). Always all-time:
```
{ power, list, results,                       // floats 1 decimal or null
  games, wins, expected_wins,                 // expected_wins null with 0 games
  vs_meta, performance,                       // fraction to 3 places; 'over' | 'under' | 'even'; both null with 0 games
  rank, ranked_of,                            // rank null when not ranked or no pod
  pod: [{deck_id, player_id, power}],         // the strip's dots
  card_count,                                 // "100 cards"; null with no list
  average_mana_value,                         // null with no list
  components: [{key, count, cards[]}],        // fast_mana, tutors, interaction, free_interaction, draw_engines, ramp
  salt: {top, items: [{kind: "combo"|"card", cards[], salt}],
         total, rank, ranked_of,              // Salt Sum one decimal (null with card salt off); rank null outside the pod
         pod: [{deck_id, player_id, salt}]} | null,  // every list in the pod, for the strip
  opponents: [{deck_id, deck_name, player_name, commander_image_url, games, wins, their_wins}],
  cards_hidden }
```
- **Ranking:** decks are ranked among the pod's enabled decks that have a list or at least one game.
- **No pod:** power = list, rank null, `pod []`, `opponents []`.
- **Salt** lists the five saltiest items, highest first. It is `null` when nothing has salt, and also when `cards_hidden`.
- **Salt Sum** is Archidekt's convention: every played card's EDHREC salt times its copies, added up, one decimal. Combos stay out, because Spellbook's combo salt comes from the same cards. The pod's sums are worked out with the rest of the pod's cache, for every enabled deck with a list (hidden lists too: the strip shows no names), saltiest first, ties by deck name. With card salt off there is no sum, rank or strip.
- **Hidden lists:** every `cards` list is empty.
- **Opponents** are sorted by games together, most first.
- **Brackets:** Game Changers, Combos, Mass land denial and Extra turns come from the existing bracket endpoint, which the deck page already loads. It gains the combo fields from §1.

**`GET /api/v1/power/rankings?season=all|current|<n>` → `PowerRankings`.** The client always sends `season`. The response:
```
{ current_season: {number, label} | null,
  decks: [{deck_id, deck_name, commander, commander_image_url,
           player_id, player_name, power, bracket}] }   // power desc
```
- With `season=all`, the decks are the ones ranked on the deck page. With a season, they are the decks with at least one game in that season.
- `bracket` is the cached bracket number, or null with no list.

### 7. The Power tab (deck page, web and mobile)
**Tab:** "Bracket" becomes "Power" (`DECK_TABS` → `['list','stats','power','history']`). The Power tab follows Milo's `power.html`, top to bottom:

1. **Score:**
   - The big power number labelled "Composite Power".
   - At the right, the rank: a `Gem` coloured by `rarityForPlace` for places 1–3, `ordinal(rank)`, and "of {ranked_of} decks" under it. Tapping it opens the rankings with this deck highlighted.
2. **Strip:**
   - A 1–10 line with axis labels 1, 5 and 10.
   - One dot per `pod` entry; the viewer's own decks are lighter.
   - This deck is a large orange dot.
3. **Against the Meta:** section head, with the verdict at the right: "Overperforming" in the gain colour, "Underperforming" in the loss colour, "On par" in grey, nothing with no games.
   - Meters "Deck list" and "Pilot Score": a bar filled to value × 10% and the value at the right; "–" with an empty bar when null.
4. **Figures** (inside Against the Meta): Record with its win rate after it, Expected wins, Edge (`vs_meta` as "+9%" / "−3%"). With 0 games, Record is "0–0" and the others show "–".
5. **Bracket:**
   - Section head "Bracket" with the bracket name at the right.
   - The five-segment gauge: past segments grey, current orange, later ones dark.
   - The numerals, with the current one large.
   - The existing Moxfield source chip(s).
   - Reuse today's gauge and `bracketSources`.
6. **Construction** (with a list; Milo's "In the list", renamed 2026-12-08 at Nathan's word), "{card_count} cards" at the right.
   - Rows in order: Game Changers, Combos, Fast mana, Tutors, Interaction, Free interaction, Card draw, Ramp, Avg mana value (one decimal, nothing to open), Mass land denial, Extra turns.
   - A gem before the count marks a row that sets the bracket (its key is in `bracket.reasons`; `two_card_combos` → Combos).
   - Zero rows are greyed.
   - When the viewer can see cards, a row with cards has a chevron and opens to a strip of card images, one per combo for Combos.
   - Hidden lists: counts only.
7. **Salt** (when `salt`): section head "Salt" with the salt verdict at the right ("Above the pod" or "Below the pod" past one standard deviation of the pod's Salt Sums from their average, "On par" inside it, nothing with no other list; grey, and a tap opens what it means), then the Salt Sum (48px) labelled "Salt Sum", its rank "{ordinal}" over "of {ranked_of} decks" at the right (no gem, not a link), and a strip like Power's running from 0 to the next ten past the pod's saltiest list, with labels at 0, the middle and the end; outside a pod, just this deck's dot. Then one row per item: "A + B" for a combo, or the card's name, with its salt. With card salt off: head "Salt" with "{top} of 4" at the right, then the rows.
8. **Against** (with games): one row per opponent with the commander art, deck name, owner, "{wins}–{their_wins}" and "{games} games".

**What a metric means** (2026-12-08, Nathan asked): a tap on Composite Power, Deck list, Pilot Score, Expected wins, Edge, either verdict or the Salt Sum opens a sheet titled with the metric: a few plain sentences, then the deck's own numbers ("This deck won 5 of 8. An average deck would have won about 2.2."). The words live in `powerExplainer()` in `@podpal/core`, so web and native say the same. Nothing explains itself until it is tapped.

**States:**
- **No list** (`power-nolist`): score, strip and Against the Meta (Deck list "–"), then for the owner a card titled "No list yet" with an "Add a Moxfield link" button that opens `DeckListSheet` on its link face, then Against, then today's games list (`DeckGames`).
- **No games** (`power-new`): Pilot Score, Expected wins and Edge show "–", Record is "0–0", there is no verdict, and Against is left out.
- **No list and no games:** "No games yet", plus the owner's "No list yet" card.

**Tab sets:**
- Listed: all four.
- Hidden list for someone else: `['stats','power']`.
- No list: `['power']`, and the tab bar is hidden.
- The default tab is still the first in the set. Top figures are hidden while Power is open.

### 8. Power rankings screen (`power-rank.html`)
- **Routes:** web `/stats/power?deck=<id>` (Stats tab lit, tab bar shown). Mobile `app/(tabs)/stats/power.tsx`, a `deck` param, pushed in the Stats stack.
- **Header:** back button and the large title "Power".
- **Chips:** All decks · Mine · B{n} for each bracket present · {current season label}.
- **Strip:** every listed deck's dot; the viewer's decks are orange.
- **Rows:**
  - Rank, in rarity colours for 1–3; commander art; deck name.
  - Sub-line: owner plus a "B{n}" tag when the bracket is known.
  - Power at the right.
  - The `deck` param's row is tinted.
  - Tapping a row opens that deck's Power tab.
- **Ways in:**
  - The rank on a deck's Power tab.
  - A plain "Power" row with a chevron at the top of Stats › Decks, above "Deck tiers".

## Against Precons (added 2026-12-09, branch `precon-scores`)
Nathan asked for a baseline: score real precons and let a deck be seen against them.

**What Nathan decided:**
- The baseline is the precons from 2023 on: 92 decks, median 4.0.
- The Power tab marks the precon median on its bars (first a separate Against Precons section, which Nathan dropped), and the rankings get precon markers.
- There's no "Built from" row (matching a deck to the precon it started as).
- The mass-land-denial false positives are fixed on this branch.
- The UI is built to the text sketch, since Milo has no mock for it.

**The data:**
- `backend/scripts/precon_scores.py` takes every Commander precon from MTGJSON (`DeckList.json`, then one file per deck), skipping Collector's Editions.
- Each deck's cards are filled in from Scryfall, its bracket comes from Spellbook, and roles come from the oracle tags. It is then scored by `list_score`.
- The script writes `backend/app/services/power/precons.json`: name, set, release date, commanders, score, bracket, average mana value, and the Construction counts.
- Pulls are cached per deck, and a deck with a failed Scryfall or Spellbook call is skipped and not cached. Pulls are spaced 3 seconds apart: the first run at 0.2 s got 429s from both services, and those requests share the homeserver's IP with prod.
- Re-run it when new precons release, or after the list score or the bracket rules change.

**Calibration:**
- All 186 precons score a median of 3.9, with the middle 80% at 3.6–4.5 and a range of 3.2–5.5. This confirms the precon band of 3.5–4.5 in §4.
- From 2023 on, the median is 4.0 and the middle 80% is 3.7–4.9.
- A typical recent precon has 12 interaction, 6 card draw, 8 cheap ramp and an average mana value of 3.5, with no Game Changers, fast mana or tutors.

**The service:** `services/power/precons.py` (`PRECONS_SINCE = "2023-01-01"`)
- The baseline holds the sorted scores, the median, the 10th and 90th percentiles (`low` and `high`), and the median per Construction row (`curve` is the average mana value).
- `DeckPower.precons` is `{median, low, high, scores, beats, counts}`, or null with no baseline. `beats` is the percent of precons below the list, with a tie counting half (null with no list).
- `PowerRankings.precons` is `{median, low, high}`.

**Power tab** (changed 2026-12-09: Nathan didn't want a separate Against Precons section):
- The Deck list and Pilot Score bars in Against the Meta carry a vertical line at the precon median, with "Precons" over the first one.
- The Deck list drawer ends with "This list scores higher than N% of those precons."
- Construction gets a Deck / Precon column head, and every row shows the precons' median beside the deck's count.
- `DeckPower.precons` comes with every deck when the baseline is there. `beats` is null with no list.

**Rankings:**
- A tick on the strip marks the precon median.
- A "Precon {median}" divider row sits before the first deck under the median, or at the end. It follows the active chip.

**Bracket rules v4 (`RULES_VERSION` 4):** our mass-land-denial text check now needs the effect to reach lands generally.
- "Destroy/exile all nonland …" wipes, Scourglass ("except for artifacts and lands"), Lotus Field (sacrificing its own controller's lands) and Vorinclex, Voice of Hunger (one land kept tapped) no longer count.
- Armageddon, Ruination, Jokulhaups, Wildfire, Back to Basics and Apocalypse still do.
- Spellbook's own flag is unchanged.
- Precons at Bracket 4 went from 26 of 186 to 8. Recent precons now read 73 × B2, 17 × B3, 2 × B4.

## Not in this build
- A matchmaking screen.
- Power on deck tiles or in the leaderboard.
- Today's app (main).
- Mana-base quality and price signals.
- EDHREC commander priors or synergy.
- Power on the deck page per season.
- Screenshot checks against the mocks.

## Card-role rules (checked against the 2026-12-08 tag file)
Roles come from Scryfall oracle tags, walking each tag's descendants:
- **tutor** = cards on any tag under `tutor`, excluding the `tutor-to` and `tutor-land` subtrees (601 cards). Demonic, Vampiric, Gamble and Entomb are in; Cultivate and Evolving Wilds are out.
- **ramp** = the `ramp` subtree minus `donate-rampant-growth` (2,488 cards). Path to Exile is out.
- **interaction** = the `removal` ∪ `counterspell` subtrees, minus land-only removal (7,120 cards). Strip Mine and Wasteland are out; Boseiju and Beast Within are in.
  - Land-only removal means cards under `removal-land` with no tag under `removal-creature`, `removal-artifact`, `removal-enchantment`, `removal-planeswalker`, `removal-nonland`, `sweeper` or `counterspell`.
- **free_interaction** = the `counterspell-free` ∪ `pitch-spell` ∪ `cycle-c20-free-spell` subtrees (55 cards).
- **draw_engine** = the `draw-engine` subtree (1,727 cards).
- **Fast mana is a curated name list, not tags.** Tag-based fast mana pulls in Temple of the False God, bounce lands, Mana Geyser and similar.
