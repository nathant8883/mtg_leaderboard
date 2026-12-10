# List score weights, fitted to declared brackets

The list score's weights were judgment; only its level was calibrated (the 92 precons since 2023 sit at a median of 4.0). This fit sets the weights from what deck owners say their decks are: the bracket they picked on Archidekt. Branch `feature/weight-fit`, 2026-12-09.

## Source: Archidekt's `edhBracket` is the owner's choice
- The deck API (`/api/decks/<id>/`) and search (`/api/decks/v3/`) carry `edhBracket`, 1–5 or null.
- Archidekt's site code (the `_next` chunks on its CDN, read 2026-12-09):
  - The create-deck form and the deck settings form send `edhBracket` from a field the owner fills in; a new deck starts at null.
  - Archidekt's own estimate is a separate selector worked out in the browser: no Game Changers, mass land denial or two-card combos and fewer than two extra turns gives 2 (1 only under 30 unique cards), fewer than four Game Changers 3, otherwise 4. It never gives 5, and never 1 for a full deck.
  - The estimate reaches `edhBracket` only when the owner presses "Set deck to N" in the estimate panel.
  - The legality check flags a declared bracket the list breaks ("bracket-mismatch"), so the field isn't derived from the cards.
- The data agrees: plenty of public decks have it null, and the declared bracket often contradicts the contents.
- So every bracket 1 and bracket 5 deck in the sample was set by hand. In brackets 2–4, 70% of decks match an approximation of Archidekt's estimate (83% / 45% / 82%). Some of those owners may have pressed the button. That would make part of the target follow the bracket rules, which favour Game Changers and combos.

## Sample
- `backend/scripts/fit_weights.py --collect`, cached in `/mnt/hdisk1/tmp/podpal-weightfit/`.
- For each bracket: Archidekt search for Commander decks (`deckFormat=3&edhBracket=N&orderBy=-viewCount`), most viewed first. Search sorts by views; it can't sort by likes (`points` sorts nothing), so views are the popularity field.
- A deck is kept when it:
  - has at least 500 views (the floor);
  - was updated on or after 2025-02-11;
  - has a commander (at most two) and 95+ cards in the commander zone and main deck;
  - isn't a near-copy of a deck already kept (same owner, same commander, 90% of the main deck shared). None turned up.
- Stopped at 300 per bracket. All five reached 300 above the floor, so there is no shortfall; the least-viewed deck kept had 1,159 / 4,972 / 9,017 / 6,285 / 2,570 views for brackets 1–5.
- Skipped on the way: 71 under 95 cards, 14 with a "Commander" category holding more than two cards, 8 private or packages, 4 without a commander.
- 1,500 decks: 964 owners (the most from one owner: 39), 815 different commanders (119 partner pairs), 16 marked theorycrafted.
- **Bias:** these are the most-viewed decks. Popular decks lean towards primers, content creators and tuned builds, so the sample is stronger and more deliberate than a typical pod's decks within each bracket. Bracket 1 here means "known exhibition decks" (themed and meme lists), not every casual deck.

## Pipeline and time
Three queues in one process, one request at a time per host: Archidekt ≥ 1 s apart, Commander Spellbook and EDHREC ≥ 3 s apart, all as `PodPal/1.0`. Each kept deck went to Spellbook, and its commander to EDHREC, as soon as Archidekt returned it. Cards were filled offline from Scryfall's oracle-cards bulk file (the fields `scryfall_cards.py` sets), and roles from the oracle-tags bulk file.

| Stage | Wall clock |
|---|---|
| Scryfall bulk files (2) | 2 s |
| Precon pull (`precon_scores.py`, 186 decks: MTGJSON, Scryfall, Spellbook, EDHREC), before Spellbook's queue opened | 14 min 11 s |
| Archidekt (1,589 decks + 30 search pages) | 36 min |
| EDHREC (commander pages, 893 kept, 43 not on EDHREC) | done inside Spellbook's time |
| Spellbook (1,500 estimate-bracket calls) | 1 h 43 min (the slowest queue: about 4 s a call) |
| Whole collection | 1 h 56 min, including two restarts (a dropped connection, and a 27-card "commander" slug too long for a file name; both fixed) |
| Features (`--features`, 8 processes) | 13 s |
| Precon features (`--precons`) | 2 s |
| Fit, cross-validation and 200 bootstrap refits (`--fit`) | 20 s |

## Features
Every deck goes through the app's pipeline:
- `bracket.estimate` on its Spellbook answer;
- `combo_odds.simulate`;
- the commander's EDHREC table, absent with `settings.edhrec_card_salt` off, as in the app;
- `list_score` with every weight 1, no base and no cap, so each component's points are its 0–1 fill.

A check in the script asserts that the fills times the weights in `list_score.py` give the app's own score. The precons rescored from the cache under the old weights matched `precons.json` deck for deck. `features.csv` keeps the deck id, declared bracket, commander, owner, views, our rules bracket, combo odds, the counts and the eleven fills.

## Method
**Model.** A proportional-odds (cumulative-link logistic) model: P(bracket ≤ j) = σ(θⱼ − η), with η = Σ βₖ · fillₖ and βₖ ≥ 0, fitted by maximum likelihood (L-BFGS-B, plus a 0.001 ridge).
- Brackets are ordered categories with uneven gaps. A cumulative-link model takes the order and lets the four thresholds θ space themselves.
- Its single linear predictor has the list score's shape (a base plus weighted fills), so the fitted β are list-score weights up to scale.
- Least squares on 1–5 would assume equal gaps. A multinomial model would give five scores, not one.
- Caps and fill shapes stay as they are.

**Validation.** 5-fold cross-validation, with folds by owner, so one owner's decks never sit on both sides, and 300 decks in each fold.
- The old weights get the same model with one input, their (capped, rounded) list score. Its scale and thresholds are fitted on the training folds, so the comparison is fair.
- A deck's predicted bracket is the most probable one.
- Rank correlation is Spearman between the predictor and the declared bracket.

**Rescaling.**
- The fitted β are multiplied by one factor so the new scores spread over the sample as much as the old ones (same standard deviation), then rounded to 0.05.
- `LIST_BASE` (rounded to 0.05) puts the 92 precons since 2023 at a median of 4.0. The cap stays at 10.

## Results
**Cross-validated, same folds:**

| | Exact bracket | Within ±1 | Spearman |
|---|---|---|---|
| Old weights | 57.2% | 93.9% | 0.841 |
| Fitted weights | 59.2% | 94.9% | 0.860 |
| Our rules bracket (`bracket.estimate`), for reference | 42.7% | 93.1% | 0.764 |

The fitted weights beat the old on Spearman in all five folds (0.892 / 0.854 / 0.881 / 0.844 / 0.851 against 0.873 / 0.829 / 0.851 / 0.837 / 0.826). The rounded weights score 59.6% / 95.2% / 0.865 in-sample.

Confusion matrix, fitted weights. Each row is a declared bracket, each column a predicted one:

| | 1 | 2 | 3 | 4 | 5 |
|---|---|---|---|---|---|
| **1** | 162 | 115 | 19 | 3 | 1 |
| **2** | 89 | 180 | 30 | 1 | 0 |
| **3** | 28 | 84 | 143 | 45 | 0 |
| **4** | 3 | 18 | 69 | 145 | 65 |
| **5** | 1 | 0 | 3 | 38 | 258 |

Brackets 1 and 2 are hard to tell apart on paper, and so are 2 and 3. Bracket 5 is clear.

**Weights:**

| Component (cap) | Old | Fitted | 90% bootstrap interval |
|---|---|---|---|
| Game Changers (8) | 1.75 | **2.75** | 2.37–3.19 |
| Combos (× odds by turn 6) | 2.0 | **1.6** | 1.15–2.11 |
| Fast mana (6) | 1.25 | **1.2** | 0.89–1.52 |
| Tutors (8) | 0.75 | **0.1** | 0.00–0.29 |
| Interaction (15) | 0.75 | **0.15** | 0.00–0.36 |
| Free interaction (4) | 0.5 | **0.35** | 0.17–0.57 |
| Draw engines (8) | 0.5 | **0.0** | 0.00–0.10 |
| Cheap ramp (12) | 0.5 | **0.35** | 0.17–0.54 |
| Curve (2.2–3.5) | 0.5 | **0.25** | 0.08–0.41 |
| Synergy (to +15%) | 0.5 | **0.75** | 0.60–0.85 |
| Mana base | 0.75 | **0.0** | 0.00–0.08 |
| `LIST_BASE` | 1.45 | **2.85** | |
| Most a list can reach | 11.2 (capped at 10) | 10.35 (capped at 10) | |

The weights shrank overall and the base rose, so the components now spread the same sample the same amount. In the sample, 11 decks score the cap of 10, down from 32.

**Declared brackets on the new scale** (median, 10th–90th percentile; old in brackets):

| Declared | New | Old |
|---|---|---|
| 1 | 3.6 (3.1–4.2) | 3.8 (3.1–4.4) |
| 2 | 3.9 (3.4–4.2) | 4.1 (3.5–4.6) |
| 3 | 4.5 (3.8–5.4) | 4.6 (3.9–5.5) |
| 4 | 6.2 (4.5–8.4) | 6.1 (4.5–8.6) |
| 5 | 9.0 (7.8–9.7) | 9.1 (7.4–10.0) |

**Precons.** `precons.json` was rescored from the same cache, with no new requests.
- The 92 since 2023: median 4.0, 10th–90th percentile 3.9–4.3, range 3.3–5.0. Under the old weights it was 3.7–4.4 (range 3.3–4.7).
- All 186: median 3.95, 3.3–4.2.
- Precons bunch closer together now, because what set them apart (interaction, draw engines, mana base) carries little weight. Deadly Disguise is the top precon (5.0) on its Game Changers.

**Pod's linked lists** (prod `deck_lists`, read-only via `mongoexport`; stored bracket as the app uses it):

| Deck | Commander | Rules bracket | Old | New |
|---|---|---|---|---|
| Holy Fire | Shalai and Hallar | 4 | 5.1 | 4.9 |
| Thou Are Not Worthy | Sigarda, Font of Blessings | 3 | 4.1 | 4.6 |
| For The Emperor! | Marneus Calgar | 4 | 4.6 | 4.4 |
| Hey Ho It's Tom | Tom Bombadil | 4 | 4.6 | 4.2 |
| The Bunny God | Heliod, the Radiant Dawn | 2 | 4.7 | 4.2 |
| Jace Precons | Jace, Multiverse Architect | 2 | 4.4 | 4.2 |
| The Bunny Man | Kenrith, the Returned King | 4 | 4.2 | 4.1 |
| Cloud | Cloud, Ex-SOLDIER | 2 | 4.3 | 4.0 |
| Living Off the Land | Kynaios and Tiro of Meletis | 3 | 3.7 | 3.9 |
| Dragon Punch | Neriv, Heart of the Storm | 2 | 4.0 | 3.8 |

## What the weights say
- **Draw engines: 0.** Nearly every list fills the cap (mean fill 0.59–0.75 in every bracket), and cEDH lists fill it least. They draw with spells and wheels, not engines, and keep slots for fast mana and interaction. The count measures "has a value engine", which casual decks have too. Perception doesn't treat it as power.
- **Mana base: 0.** It runs the wrong way at the top: bracket 5 lists score lowest (mean 0.68 against 0.76–0.84 for the rest). Karsten's land count penalises cEDH's 26–30 lands plus fast mana. As a power signal it is mismeasured for fast decks. It still describes castability, so the Construction row and its detail keep it, worth no points.
- **Tutors: 0.1. Interaction: 0.15.**
  - Tutors rise steadily with bracket, but most strong tutors are Game Changers and travel with fast mana, so those carry the signal. The tutor count adds almost nothing on top (interval 0–0.29).
  - Interaction saturates: the mean fill of its 15-card cap is 0.78–0.85 in every bracket, so it can't separate them. A higher cap, or counting only cheap interaction, might.
- **Synergy rose to 0.75**, and not because on-theme lists are stronger. Bracket 1 lists are off-theme for their commander (median +5% against +12–14% for brackets 2–5; 19% at or below 0). The weight mostly tells bracket 1 from the rest. 16 bracket 1 lists have a commander with no EDHREC page, so they score 0. That accounts for a few of them, not the pattern.
- **Game Changers carry the score** (2.75, the largest weight by a distance). This is also where the target may lean on the rules: Archidekt's estimate and WotC's brackets are defined by Game Changers, and owners know it.
- **Combos at 1.6 and fast mana at 1.2** stay close to the old weights. Free interaction and the curve keep small, firm weights.

## Uncertain
- The 70% of bracket 2–4 decks that agree with Archidekt's estimate may include owners who pressed "Set deck to N", which would pull the target towards the rules (Game Changers and combos). Brackets 1 and 5 can't have come from the button.
- Popular decks only. A pod's own decks are more casual and less tuned, and within a bracket the weights may not carry over evenly.
- Declared brackets are self-reports, and brackets 1–3 overlap heavily on paper. No list-only weighting separates them much better: 59% exact is near the ceiling for these components.
- The old and new scores differ by a few tenths for most lists, and the precon band narrows to 3.9–4.3. A deck now stands out from precons mainly by Game Changers, combos and fast mana.

## Reproduce
```
cd backend
uv run python -m scripts.precon_scores /tmp/precons.json /mnt/hdisk1/tmp/podpal-weightfit/precon_cache oracle-tags.jsonl.gz
uv run python -m scripts.fit_weights --collect [--after <precon_scores pid>]
uv run python -m scripts.fit_weights --features --precons
uv run --with scipy python -m scripts.fit_weights --fit
uv run python -m scripts.fit_weights --pod deck_lists.json decks.json players.json
```
