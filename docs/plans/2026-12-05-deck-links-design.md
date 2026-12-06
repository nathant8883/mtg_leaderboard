# Deck Links (Moxfield & ManaBox) — Design

**Date:** 2026-12-05
**Status:** Built and tested on `feat/deck-links`; waiting for Nathan's OK to merge and deploy

## Goal

A player pastes a Moxfield or ManaBox link on one of their PodPal decks. PodPal pulls in the
whole list, re-pulls it every week, keeps a version each time the list changes, and lets the
owner show the list to others or keep it hidden. Cards are stored so deck analytics can be
built on them next (not built now).

## How each source is read

| Source | Link | How |
|---|---|---|
| ManaBox | `https://manabox.app/decks/<id>` | The public share page is server-rendered (Astro). The full deck is in the `props` of its deck `astro-island` element, Astro-serialised (`[type, value]` pairs). Board numbers: 0 commander, 1 oathbreaker, 2 signature spell, 3 mainboard, 4 sideboard, 5 maybeboard (from ManaBox's own page script). The Scryfall printing id is in each card's Scryfall image URL. |
| Moxfield | `https://moxfield.com/decks/<id>` | Moxfield's own deck endpoint `https://api2.moxfield.com/v3/decks/all/<id>` (JSON, `boards.<board>.cards.<key>.{quantity, isFoil, finish, card{name, scryfall_id, set, cn}}`). Moxfield publishes no API; Cloudflare sits in front. Tested 2026-12-05 from the home server: browser-like and curl User-Agents get 403 ("Attention Required"), while PodPal's own plainly named requests (`User-Agent: PodPal` from httpx) get 200 with the full deck. Nothing is disguised. This is unofficial and can change; Moxfield support approves a User-Agent for developers on request, and `MOXFIELD_USER_AGENT` sends it once there is one. A 403 shows the player "Moxfield turned PodPal away." |

Both are normalised to one shape, then enriched from Scryfall's `/cards/collection`
(75 identifiers per call) with `oracle_id`, canonical name, type line, mana value and colour
identity. A printing Scryfall doesn't know (some Secret Lair star variants on Moxfield) is
looked up again by name, keeping the deck's own printing id.

The app's service worker caches `/api/decks` (stale-while-revalidate); decklist routes are
excluded (NetworkOnly) so a list is never served stale or kept on a shared device.

## Data model

Kept out of the `decks` collection so no existing deck route can leak a hidden list
(every existing route serialises decks field by field, but a separate collection makes it
structural).

- `deck_lists` (`DeckList`, one per deck): `deck_id` (unique), `player_id` (owner),
  `source` (`moxfield`|`manabox`), `url`, `source_deck_id`, `source_name`, `visibility`
  (`shown`|`hidden`, default `shown`), `cards: list[DeckCard]`, `version` (current number),
  `linked_at`, `last_checked_at`, `last_changed_at`, `next_check_at`, `last_error`.
- `deck_list_versions` (`DeckListVersion`): `deck_id`, `number`, `created_at`, `source`, `url`,
  `cards` (full snapshot, so a match can later be tied to the list as it was), `added`,
  `removed` (`CardChange{name, board, quantity}`).
- `DeckCard`: `name`, `name_key` (normalised: accents folded, lower case, single spaces,
  `//` between faces), `quantity`, `board`, `scryfall_id`, `oracle_id`, `set_code`,
  `collector_number`, `foil`, `type_line`, `mana_value`, `color_identity`.

## Versioning

- Linking makes version 1.
- A refresh compares the new list with the current one by `(board, name_key)` → quantity,
  for every board except the maybeboard. Any difference makes a new version with what was
  added and removed. A different printing of the same card is not a change.
- Maybeboard-only changes update the current list without a new version.
- Unchanged lists only update `last_checked_at`.
- Replacing the link with another deck is compared the same way.

## Weekly refresh

No scheduler exists in PodPal. A small asyncio loop starts with the app (lifespan), wakes
every hour and refreshes each list whose `next_check_at` has passed: one week after the last
good check, one day after a failed one. Runs in the single uvicorn worker; restarts lose
nothing because the due time is in the database. The owner can also refresh by hand.

## Who sees what

- Link, replace, refresh, show/hide, unlink: the deck's owner only.
- Reading a list or its history: anyone when shown; the owner only when hidden. Everyone
  else gets the same 404 as a deck with no list.
- Player detail's deck rows get `has_decklist`, true only when the viewer may open it.
- Deleting a deck deletes its list and versions.

## API (`/api/decks/{deck_id}/decklist`)

| Method | Path | |
|---|---|---|
| GET | `` | the list (404 if none or not visible) |
| PUT | `` | `{url}` link or replace; pulls now |
| PATCH | `` | `{visibility}` |
| POST | `/refresh` | pull now |
| DELETE | `` | unlink (removes list and versions) |
| GET | `/versions` | history, newest first, without snapshots |
| GET | `/versions/{n}` | one version with its snapshot |

## UI

Tapping a deck on a player page opens a Decklist sheet (owner: always; others: when
`has_decklist`). Owner controls: link field + Link, Refresh, Shown/Hidden, Unlink. Tabs: List
(Commander, Deck grouped by card type, Sideboard, Maybeboard) and History (each version's date
with what came in and went out). Title, labels and buttons only.

## Not in scope

Analytics; any cap, rate limit or approval step (none added); contacting Moxfield.
