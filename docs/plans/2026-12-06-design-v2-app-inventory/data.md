Roots: `BE` = /home/nturner/mtg_leaderboard-v2/backend/app · `SDK` = /home/nturner/mtg_leaderboard-v2/packages/api-client/src/generated/sdk.gen.ts · `API` = /home/nturner/mtg_leaderboard-v2/apps/web/src/services/api.ts · `WEB` = /home/nturner/mtg_leaderboard-v2/apps/web/src · `MOB` = /home/nturner/mtg_leaderboard-v2/apps/mobile/src · `CORE` = /home/nturner/mtg_leaderboard-v2/packages/core/src · `APPS` = /home/nturner/mtg_leaderboard-v2/apps. Stats endpoints take `?season=current|all|N`, default current (BE/services/pod_data.py:20).

## 1. Pulse strip
One call: `GET /leaderboard/stats` (BE/routers/leaderboard.py:143; `DashboardStatsResponse`, BE/schemas/leaderboard.py:106) — `leaderboardGetDashboardStats` SDK:684, `leaderboardApi.getStats` API:837. Used by WEB/components/StatsCards.tsx:225 and MOB/app/(tabs)/index.tsx:43 → MOB/features/stats/StatsCards.tsx:39-138.

| Card | Fields | Gap |
|---|---|---|
| Games | `total_games`, `last_game_date` | none |
| Most games | `most_games_player{player_name, player_picture, player_custom_avatar, games_played}` | no `player_id` |
| Most played deck | `most_played_deck{deck_name, commander_image_url, games_played, player_*}` | no `deck_id` |
| Pod balance | `pod_balance{score, status: Healthy/Uneven/Dominated, games_analyzed, unique_winners}`; last 30 matches, min 5 (BE/services/season_stats.py:332) | no per-player values for the bars |
| Climbing | `rising_star{player{player_id, player_name, picture, custom_avatar}, elo_gain, current_elo}` | window is the last 30 matches, not 30 days (leaderboard.py:298-308; BE/services/elo_service.py:165); needs 5 rated games |
| Top colour | `most_popular_color{color, percentage}` (share of enabled decks) | none |
| Top identity | `most_popular_identity{colors, name, count, percentage}` | none |

BE/routers/analytics.py (`/pod-balance` :67, `/rising-star` :156, `/elo/leader` :305) repeats these all-time only. `/pod-dynamics/overview` (BE/routers/pod_dynamics.py:321) adds `avg_duration_minutes`.

## 2. Podium and leaderboard
| Need | Source |
|---|---|
| Elo, last change, record | `GET /leaderboard/players` (leaderboard.py:116): `elo, elo_change, wins, losses, win_rate, games_played, ranked, season_badges, avatar, picture, custom_avatar`. `leaderboardGetPlayerLeaderboard` SDK:673, API:827 |
| Elo history | `GET /pod-dynamics/elo-history?player_id=` (pod_dynamics.py:42): `history[{match_id, elo, change, date}], current_elo, peak_elo, lowest_elo, games_rated`. `podDynamicsGetEloHistory` SDK:925, API:1311. One player per call, so row sparklines cost one request each |
| Deck board | `GET /leaderboard/decks` (leaderboard.py:126): `win_rate, wins, losses, games_played, ranked, colors, commander, commander_image_url, player_name, season_badges`. SDK:662, API:832 |

The 4-game ranking threshold isn't exposed (season_stats.py:16); web hard-codes it (WEB/components/PlayerLeaderboard.tsx:9).

## 3. Match record
- `MatchPlayer` (BE/models/match.py:9-20): `player_id, player_name, deck_id, deck_name, deck_colors, elimination_order` (1 = winner), `is_winner, eliminated_by_player_id, elimination_type` ("kill"/"scoop"), `is_alt_win, borrowed_from_player_id, borrowed_from_player_name`.
- `Match` (:25-35): `players` (2–6), `winner_player_id, winner_deck_id, pod_id, match_date, duration_seconds, first_player_position` (0-based index into `players`), `event_id, event_round, game_mode, created_at`.
- `buildMatchRequest` (CORE/match/buildMatchRequest.ts:86-95) sends `player_deck_pairs[{player_id, deck_id, borrowed_from_player_id?}], winner_player_id, winner_deck_id, match_date, duration_seconds, first_player_position, elimination_orders{player_id: place}, elimination_details{player_id: {eliminated_by_player_id?, elimination_type}}`. Guests are dropped (:33); details only for confirmed eliminations (:78).
- `serialize_matches` (BE/routers/matches.py:57-89; `MatchResponse`, BE/schemas/matches.py) returns every `Match` field except `game_mode`, every seat field except `is_alt_win`, plus `commander_image_url, elo_change, elo_after` per seat. `matchesGetMatch` SDK:747, `matchesGetRecentMatches` SDK:725, API:787-799.

| Story item | Status |
|---|---|
| First player, order, killer, scoop, winner, duration | present |
| Winner's knockouts | client count of `eliminated_by_player_id` (WEB/components/MatchDetail.tsx:71) |
| Elo change, Elo after | present, but read from all-time `EloHistoryEntry` (matches.py:52-55). Season leaderboard Elo is replayed from 1000 (season_stats.py:81), so the two disagree. Null for 2-player games |
| Turn count | not modelled; neither tracker counts turns |

## 4. Profile badges
| Need | Source |
|---|---|
| Season awards | `SeasonAward` (BE/models/season.py:13-37): `pod_id, season, award_type` (player_placement / deck_placement / peak_elo), `placement, player_*, deck_id, deck_name, commander, commander_image_url, colors, stats, awarded_at`. `GET /seasons/awards/?player_id=` (BE/routers/seasons.py:71) returns all three types across pods, plus `pod_name`. `seasonsGetAwards` SDK:1221, `seasonApi.getAwards` API:850 |
| Peak Elo | per season: `season_peak_elo` on `GET /players/{id}/detail` (BE/routers/players.py:192-195, null in all-time) and `stats.peak_elo` on placement awards (season_stats.py:274). All-time: `peak_elo` on elo-history. The `peak_elo` award goes to one player per pod season (season_stats.py:300-323) |
| Deck placings | `deck_placement` awards (top 3, owner as `player_id`); compact refs in `decks[].season_badges` (players.py:230-234) |
| Event placings | `GET /players/{id}/event-placements?pod_id=` (players.py:284): `event_id, event_name, event_type, event_date, placement, total_points, custom_image, set_icon_svg_uri`. Top 3 of completed events only. `playersGetPlayerEventPlacements` SDK:859, API:127 |

Consumers: WEB/components/PlayerDetail.tsx:71,104 feed `SeasonBadges` (`SeasonAward[]`, reads `stats.wins/games_played/win_rate/elo/peak_elo`, SeasonBadges.tsx:108-131) and `EventBadges` (`EventPlacement[]`); `SeasonBadgeChips` takes the compact `season_badges` refs. MOB/app/(stats)/players/[playerId].tsx:34-40 feeds MOB/features/stats/Badges.tsx:22-28 with the same two lists.

Badge sheet: season and deck badges read `award.stats` (`wins, losses, win_rate, elo`; decks have no Elo; `peak_elo` awards lack `losses` and `win_rate`) and `pod_name`, already fetched. Event badges have points only. Standings row: `GET /seasons/{n}/standings/` (seasons.py:176, SDK:1283, API:860).

## 5. Decks
BE/routers/decklists.py declares no response models, so every generated type is `200: unknown` (types.gen.ts:5191-5370, beside SDK). Web hand-types them (API:631-700). Mobile has no decklist code.

| Route | Shape |
|---|---|
| `GET /decks/{id}/decklist` :86, `decklistsGetDecklist` SDK:380 | `deck_id, source, url, source_name, visibility, version, card_count, cards[], linked_at, last_checked_at, last_changed_at, is_owner`; owner also `next_check_at, last_error, last_error_at` |
| `…/stats` :156, SDK:433 | `card_count, curve[{mana_value, W,U,B,R,G,M,C}], average_mana_value, total_mana_value, nonland_count, pips, production, producer_count, types` |
| `…/bracket` :179, SDK:415 | `bracket, reasons, game_changers, extra_turns, mass_land_denial, tutors, combos, counts, cards_hidden, spellbook, rules, source, source_bracket, source_auto_bracket` |
| `…/versions` :127, SDK:438 | `[{number, created_at, source, url, card_count, added[], removed[]}]` |

`has_decklist` / `has_deck_stats` exist only on player detail `decks[]` (players.py:231-236). Tile bracket and card count are not in any list response; the bracket is cached on `DeckList.bracket` but only after a first `/bracket` call (decklists.py:162-176).

Board exclusion: stats and bracket use `played()` = commander + mainboard only (BE/services/decklists/stats.py:11-18; bracket.py:54,118) — complete. Not complete elsewhere: decklist `card_count` excludes maybeboard and sideboard but counts companion and other boards (decklists.py:44); version `card_count` excludes only maybeboard (BE/models/decklist.py:98); version diffs include sideboard (BE/services/decklists/versions.py:5); `cards[]` returns every board and web filters client-side (WEB/components/DecklistModal.tsx:26,285).

## 6. Same table
`GET /matches/recent?limit=1` (matches.py:115) gives the last game's `player_id, player_name, deck_id, deck_name, commander_image_url`. Missing: avatars (join pod members, `podsGetPodMembers` SDK:1125), seat positions, guests, starting life. Neither app keeps the last setup: web `mtg_active_match` (WEB/pages/MatchTracker.tsx:29) is removed on save (:285); mobile `tracker.activeMatch` (MOB/features/tracker/savedMatch.ts:10) is cleared on save, exit and new game (TrackerSession.tsx:59,149,186). Play Again keeps seats in memory only.

## 7. Limits and rotation
| | Web | Mobile |
|---|---|---|
| Player counts | 2–6 (WEB/components/match-tracker/GameSetup.tsx:20) | 3–6 (MOB/features/tracker/layout.ts:33) |
| Life | presets 20/30/40, steps 1–200 (GameSetup.tsx:24,96) | same (layout.ts:34-36) |
| Grid | `players-N` classes (WEB/index.css:1391-1423) | `seatsPerRow`, `slotRows` (layout.ts:11-31), two flex rows (components/TableGrid.tsx:19-30) |

2 players: backend accepts 2–6 (BE/models/match.py:25,37-44; matches.py:153-162). Web works end to end (index.css:1428-1440; save needs 2 registered pairs, MatchTracker.tsx:241). Mobile supports the 2-seat layout and save (TrackerSession.tsx:109) but setup does not offer 2; only draft events reach it (MOB/features/events/match/EventMatchSession.tsx:118). Elo skips games under 3 players (BE/services/elo_calculator.py:63), though they count toward record. Quick Play seats are never saved; created guests (players.py:349) have no deck and are dropped. Events: tournaments 4/8/12, drafts even 4–12 (BE/routers/events.py:343,359).

Rotation today:
- Web: CSS turns top-row slots by child index — `.players-grid.layout-table.players-N .player-slot:nth-child(k)` rotated 180°, then every descendant rotated again (index.css:1428-1533), with rotated keyframes (:1781,1823) and corner swaps (:2122+). JS repeats the rule in PlayerAssignment.tsx:75-87,363, smash-select/SmashPlayerSelect.tsx:27, SmashDeckSelect.tsx:47 and ActiveGame.tsx:508-538.
- Mobile: one function, `isTopRow(position, playerCount)` (layout.ts:17), passed as a `rotated` boolean to SeatCard (game/ActiveGame.tsx:365; SeatCard.tsx:83 applies `ROTATED`, components/primitives.tsx:25), overlays and pickers (AssignmentStep.tsx:129,170).

For Facing: `MatchState.layout` (CORE/types/game.ts:1,44) is persisted and already feeds web's `layout-${layout}` class. One way = no rotation. Outward needs an angle (0/90/180/−90) and grid spans per seat as in the mock's `seats(n, f)` → `[col, row, colSpan, rowSpan, rot]`; web's double-rotation CSS and mobile's boolean and two-row grid cannot express 90°. The mock also seats odd counts 1+2 and 2+3 with no spare slot; today 3 and 5 use 4 and 6 slots (CORE/game/selectors.ts:48).

## 8. Theme
None. Web colours are hard-coded dark; mobile is locked dark (APPS/mobile/app.json:9; MOB/app/_layout.tsx:19-29). `Player` has no preference field; `PUT /auth/profile` takes name, custom_avatar, kill_messages (BE/routers/auth.py:84-88). Settings live in WEB/components/ProfileDropdown.tsx:128-171 and ProfileEditModal.tsx; MOB/app/(tabs)/me.tsx:76-89 and MOB/app/(manage)/profile.tsx:93-147.

## 9. Loading and splash
- Web: `LoadingScreen` renders while auth loads (WEB/main.tsx:42; WEB/components/RequireAuth.tsx:28). APPS/web/index.html has no inline splash (:28-31); theme-color `#667eea` (:10).
- Two manifests: APPS/web/public/manifest.json ("Pod Pal", fullscreen, background `#141517`, theme `#667eea`, PNG 192/512) and VitePWA (APPS/web/vite.config.ts:15-38: "Pod Pal - MTG Commander Tracker", standalone, same colours, icons pointing at `.svg` files missing from APPS/web/public/icons).
- Mobile: expo-splash-screen `#141517`, splash-icon.png, width 160 (app.json:47-54); `preventAutoHideAsync` at _layout.tsx:15; `hideAsync` at _layout.tsx:35 and MOB/components/VersionGate.tsx:38.

## 10. Avatars
Web: `custom_avatar || picture`, else the name's first letter (WEB/components/PlayerAvatar.tsx:25,53). Mobile: custom_avatar → picture → `avatar` letter → first letter (MOB/components/display/PlayerAvatar.tsx:26-27). Fields: `Player.avatar`, `picture` (Google URL), `custom_avatar` (base64) (BE/models/player.py:35,41,43). DiceBear appears only in dev login (auth.py:361) and WEB/components/pod-dynamics/HuntingAsymmetry.tsx:46.

## Not available from the API today
1. Pod balance bars — client: `wins` per row of `/leaderboard/players`.
2. Climbing over 30 days — relabel as last 30 games, or change the window in `rising_star_from_history`.
3. IDs on Most games / Most played deck — add `player_id`, `deck_id` at leaderboard.py:191,210.
4. Row sparklines — add Elo points to `PlayerLeaderboardEntry` from `season_elo` (leaderboard.py:79-98) or `EloHistoryEntry` (all-time).
5. Season-consistent match Elo — serialize from `replay_elo` points in season scope.
6. Turn count — new tracker state, request field and `Match` field.
7. Tile bracket and card count — add both to player-detail `decks[]` from the `DeckList` docs already loaded (BE/services/decklists/access.py:24); compute the bracket at sync.
8. Typed decklist client — declare response models, regenerate.
9. Consistent card counts — use `played()` at decklists.py:44 and models/decklist.py:98.
10. Event badge record — client: `standings` from `GET /events/{id}` (SDK:517); no event Elo exists.
11. All-time Elo on profile — client: `current_elo` from elo-history.
12. Same table seats, guests, life — client: store the last setup locally; players and decks from `/matches/recent`.
13. Theme and Facing — client-only; theme in local storage, facing in `MatchState.layout`.
14. Mobile 2-player — add 2 to `PLAYER_COUNTS`.
