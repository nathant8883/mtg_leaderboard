# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

Pod Pal - A full-stack web application for tracking Magic: The Gathering Commander games among friends. The application tracks players, their decks, match results, and generates leaderboards.

**Tech Stack:**
- Backend: FastAPI (Python 3.13) + Beanie ODM + Motor (async MongoDB driver)
- Frontend: React + TypeScript + Vite + Tailwind CSS V4
- Database: MongoDB
- Package Management: `uv` (Python), `npm` (JavaScript)
- Deployment: Docker + Docker Compose

## Development Workflow

### Recommended: Local Development (Hot Reloading)

**Prerequisites:**
- MongoDB running locally on port 27017
- Python 3.13+ installed
- Node.js 20+ and npm installed
- `uv` package manager installed (`curl -LsSf https://astral.sh/uv/install.sh | sh`)

**Starting the Development Environment:**

1. **Start MongoDB** (if not already running):
   ```bash
   # If you don't have MongoDB running locally, use Docker:
   docker run -d --name mtg-mongodb-dev -p 27017:27017 \
     -e MONGO_INITDB_DATABASE=mtg_leaderboard mongo:7
   ```

2. **Start Backend** (Terminal 1):
   ```bash
   cd backend
   uv run uvicorn app.main:app --reload --port 7777
   ```
   - Backend will run on http://localhost:7777
   - Hot reloading enabled - changes to Python files auto-reload
   - API docs available at http://localhost:7777/docs

3. **Start Frontend** (Terminal 2):
   ```bash
   npm install       # From the repo root (npm workspaces), first time only
   npm run dev:web
   ```
   - Frontend will run on http://localhost:5173
   - Hot Module Replacement (HMR) enabled - instant updates on file changes
   - Access the app at http://localhost:5173

**Development Tips:**
- CSS changes in `apps/web/src/index.css` and `apps/web/src/styles/*.css` will hot-reload instantly
- React component changes will hot-reload without full page refresh
- Backend API changes will auto-reload the server
- MongoDB data persists between restarts

**Stopping Development Servers:**
- Press Ctrl+C in each terminal to stop backend/frontend
- To stop MongoDB: `docker stop mtg-mongodb-dev`

---

### Alternative: Docker Compose (Production-like)

Use this for testing the full production build or when you need isolated environments.

```bash
# Start all services (MongoDB on :27018, Backend on :7777, Frontend on :3000)
docker compose up

# Build and start from scratch
docker compose up --build

# Rebuild frontend after CSS/code changes (no hot reload in Docker)
docker compose build frontend --no-cache && docker compose up frontend -d

# Stop all services
docker compose down

# View logs
docker compose logs -f
docker compose logs backend
docker compose logs frontend

# Check service status
docker compose ps
```

**Docker Port Mappings:**
- MongoDB: Host `27018` → Container `27017` (non-standard port to avoid conflicts)
- Backend: Host `7777` → Container `7777`
- Frontend: Host `3000` → Container `80` (Nginx)

**Note:** Docker setup uses production builds (Nginx for frontend), so changes require rebuilding containers. Use local development for faster iteration.

## Repository Layout

npm workspaces monorepo (root `package.json`), with one lockfile at the root:
- `apps/web` (`@podpal/web`): the React/Vite PWA
- `packages/core` (`@podpal/core`): platform-independent logic and types shared with the upcoming mobile app. It's consumed as TypeScript source with no build step. Tests run with `npm test -w @podpal/core`.
- `backend/`: FastAPI. Not part of the npm workspace.

The web Docker image builds from the repo root (`apps/web/Dockerfile`). When a new workspace package is added, add its `package.json` COPY line there.

A LAN-only staging stack runs at `https://mtg-staging.turner-labs.net`: `docker compose -f docker-compose.staging.yml up -d --build`.

## Architecture & Data Flow

### Backend Architecture

**FastAPI Application Structure:**
- `app/main.py` - FastAPI app initialization, CORS middleware, router registration, lifespan management
- `app/config.py` - Pydantic Settings for environment-based configuration
- `app/database.py` - Beanie initialization with Motor async client

**Data Models (Beanie ODM):**
The application uses Beanie (async ODM for MongoDB) with three main document types:

1. **Player** (`app/models/player.py`)
   - Core fields: `name`, `avatar`, `deck_ids` (list of deck IDs), `created_at`
   - OAuth fields: `email`, `google_id`, `picture` (Google profile picture URL)
   - Permissions: `is_superuser` (boolean, default False) - grants access to admin panel and bypasses ownership checks
   - Collection: `players`
   - Note: Superuser status must be set manually via database

2. **Deck** (`app/models/player.py`)
   - Fields: `name`, `player_id`, `commander`, `commander_image_url`, `colors` (W/U/B/R/G), `created_at`
   - Collection: `decks`
   - Relationship: Referenced by Player via `deck_ids`
   - Scryfall Integration: Commander names validated via Scryfall API, images and color identities auto-populated

3. **Match** (`app/models/match.py`)
   - Fields: `players` (list of MatchPlayer), `winner_player_id`, `winner_deck_id`, `match_date`, `notes`, `created_at`
   - Collection: `matches`
   - Validation: Minimum 3 players required, winner must be in player list
   - Uses embedded `MatchPlayer` subdocuments containing snapshot data (player_name, deck_name)

**Important:** When a match is created, it stores denormalized player/deck names as snapshots. This allows matches to retain historical accuracy even if players or decks are renamed later.

**API Routers** (`app/routers/`):
- `auth.py` - Authentication and authorization:
  - `/api/auth/google` - Initiate Google OAuth flow
  - `/api/auth/callback` - Handle OAuth callback, create JWT
  - `/api/auth/me` - Get current authenticated user (requires Bearer token)
  - `/api/auth/dev/login` - Development-only login bypass (only in development mode)
- `players.py` - CRUD operations for players (admin-level endpoints)
- `decks.py` - CRUD operations for decks (authentication required):
  - POST: Creates deck for authenticated user only
  - PUT/DELETE: Requires ownership or superuser status
  - Scryfall integration for commander validation and image fetching
- `matches.py` - Match recording and retrieval
- `leaderboard.py` - Aggregation endpoints:
  - `/api/leaderboard/players` - Calculates win rates by player with detailed stats
  - `/api/leaderboard/decks` - Calculates win rates by deck
  - `/api/leaderboard/stats` - Dashboard statistics (total games, leader, etc.)
  - `/api/leaderboard/players/{id}/detail` - Detailed player stats with deck performance

**Beanie Usage Patterns:**
```python
# All routers use Beanie query methods:
await Player.find_all().to_list()        # Get all documents
await Player.get(player_id)              # Get by ID (PydanticObjectId)
await player.insert()                     # Create new document
await player.set({Player.name: "New"})   # Update fields
await player.delete()                     # Delete document
```

### Frontend Architecture

**Component Structure** (`apps/web/src`):
- `main.tsx` - Providers and the route table; `routes.ts` holds every path and says which tab a path lights
- `components/MainLayout.tsx` - The shell: banners, the page, the five-destination tab bar (Pod, Stats, the play disc, Events, Me)
- `ui/` - The v2 kit (see Styling below); `styles/` - the kit's and each screen area's CSS; `theme/` - night and day
- `contexts/` - `AuthContext` (current player, JWT in localStorage, login/logout/refreshPlayer), `PodContext`, `SeasonContext`, `PendingDecksContext`
- `pages/` - One file per route: `Dashboard` (home), `PodPage`, `PodDynamics` (Stats), `DeckPage`, `MePage`, `Seasons`, `SeasonRecap`, `MatchHistory`, `EventsList`, `EventCreate`, `EventDashboard`, `EventLiveView`, `MatchTracker`, `EventMatchTracker`, `Settings`, `Login`, `Legal`, `NotFound`, `KitGallery` (`/kit`, dev builds only)
- `components/` - Screen parts by area: `home/`, `pod/`, `pod-dynamics/`, `deck/`, `me/`, `events/`, `match-tracker/`, plus shared forms and pages (`DeckForm` with `CommanderAutocomplete`, `MatchForm`, `EditMatchForm`, `MatchDetail`, `PlayerDetail`, `Leaderboard`, `AdminPanel`, `SyncQueue`)

**Authentication Flow:**
1. User clicks "Login with Google" → redirects to Google OAuth
2. OAuth callback returns to `/login?token=JWT`
3. Login page extracts token, calls AuthContext.login()
4. Token stored in localStorage, user data fetched from `/api/auth/me`
5. Protected routes check AuthContext.currentPlayer before rendering

**API Integration:**
- `services/api.ts` - Axios-based API client with Bearer token authentication
- Vite dev server proxies `/api` requests to `http://localhost:7777` (configured in `vite.config.ts`)
- Production: Nginx proxies `/api` to backend service

**Styling (v2, "Command Zone", Graphite):**
- **Tokens** are `packages/tokens` (`src/index.ts` is the source; `tokens.css` and `tailwind.css` are generated with `npm run generate -w @podpal/tokens`, never edited by hand). See `packages/tokens/README.md`.
- **Theme:** night and day, picked by `data-theme` on `<html>` (set in `index.html` before first paint; `useTheme()` in `apps/web/src/theme` reads and sets System, Night or Day; Night until someone picks). Every colour is a token, so a screen follows the theme by itself.
- **Colours:** graphite with one orange accent; 1st mythic, 2nd rare, 3rd uncommon; mana colours for identity. Utilities read `bg-bg-surface`, `text-text-primary`, `border-line-subtle`, `text-accent`, `text-rarity-mythic`, `bg-mana-w`; in CSS `var(--color-bg-surface)`. No hex colours, no purple, and no gradients except scrims over art.
- **Fonts:** Eczar (names, titles, big numbers) and Archivo (everything else, condensed for figures), self-hosted woff2 in `apps/web/public/fonts` (`src/theme/fonts.css`). One class per text style: `type-display-l`, `type-title`, `type-body`, `type-label`, `type-caption`, `type-stat-m`.
- **Rounded scale:** `rounded-xs` 4, `rounded-sm` 8, `rounded-md` 14, `rounded-sheet` 24 are the token radii.
- **Icons:** `<Icon name="…" />` from the kit, drawn from `packages/tokens/src/icons.ts` (24 grid, 1.75 stroke). No emoji as icons and no icon library outside the live game.
- **Kit:** `apps/web/src/ui` (one entry per component in its `README.md`; styles in `src/styles/kit.css`; all of it on show at `/kit` in a dev build). Screens are built from the kit. A screen area's own pieces live in `src/styles/{home,stats,me,games,play}.css` under that area's prefix (`home-`, `stats-`, `me-`, `games-`, `play-`).
- **Layout:** one phone-width column (`pp-shell`, 560 at most) at every screen size, so no `md:` or `lg:` variants. The event's live view, made for a TV, widens with a media query in `games.css`.
- **Copy:** titles, labels and button words only.

**Tailwind CSS v4:**
- CSS-first: no `tailwind.config.js`. `apps/web/src/index.css` imports `tailwindcss`, the tokens, the fonts and the style files; the Vite plugin is `@tailwindcss/vite`.
- Universal resets stay inside `@layer base`, and kit and area styles inside `@layer components`, so a utility in `className` always beats them.
- Spacing is Tailwind's own 4px scale (`p-4`, `gap-3`). Arbitrary values are for sizes the tokens do not name (`w-[120px]`), never for colours.

```tsx
<div className="rounded-md bg-bg-surface p-4">
  <h2 className="type-title text-text-primary">Decks</h2>
  <Button icon="plus" size="s" onClick={addDeck}>Add deck</Button>
</div>
```

**The live game is fenced.** The life tracking screen (`components/match-tracker/ActiveGame.tsx` and everything from `LIVE GAME FENCE` down in `index.css`) keeps its v1 look, with its own hex colours, gradients, system font and lucide icons, in both themes. Do not restyle it or move it onto tokens; `tools/v2-check/live-game.mjs` proves it has not changed.

**Reference:** `apps/web/TAILWIND_MIGRATION_GUIDE.md` (how to style a screen), `apps/web/src/ui/README.md` (the kit), `packages/tokens/README.md` (the tokens).

### Database Relationships

**Player ↔ Deck:**
- One-to-Many: Player has `deck_ids` array (list of Deck ObjectIds)
- Decks are separate documents, not embedded

**Match Recording:**
- Match stores denormalized `MatchPlayer` objects with both IDs and names
- This snapshot approach prevents data inconsistency if players/decks are modified
- Leaderboard calculations aggregate across all matches in real-time

## Environment Configuration

**Backend Environment Variables** (`backend/.env` or docker-compose):
- `MONGODB_URL` - MongoDB connection string (default: `mongodb://mongodb:27017`)
- `DATABASE_NAME` - Database name (default: `mtg_leaderboard`)
- `CORS_ORIGINS` - JSON array of allowed origins (e.g., `["http://localhost:5173"]`)
- `API_TITLE`, `API_VERSION`, `API_DESCRIPTION` - OpenAPI metadata
- `SECRET_KEY` - JWT signing key (generate with `openssl rand -hex 32`)
- `GOOGLE_CLIENT_ID` - Google OAuth client ID
- `GOOGLE_CLIENT_SECRET` - Google OAuth client secret
- `FRONTEND_URL` - Frontend URL for OAuth redirects (default: `http://localhost:5173`)
- `environment` - Environment mode: "development" or "production" (affects dev login endpoint)

**Docker Port Mappings:**
- MongoDB: Host `27018` → Container `27017` (non-standard port to avoid conflicts)
- Backend: Host `7777` → Container `7777`
- Frontend: Host `3000` → Container `80` (Nginx)

## Key Implementation Details

### Authentication & Security

**JWT Authentication:**
- JWTs are created with player ID as subject in `app/middleware/jwt.py`
- Tokens stored in localStorage on frontend
- `get_current_player` dependency injection used to protect endpoints
- Token included in API requests via Axios interceptor: `Authorization: Bearer {token}`

**Role-Based Access Control:**
- Users can only create/edit/delete their own decks
- `is_superuser` field bypasses ownership checks
- Admin panel only visible to superusers
- Player selector in deck form only shown in admin context

**Development Login Bypass:**
- `/api/auth/dev/login` creates/returns test user "Dev User" (dev@test.local)
- Only available when `environment=development` in config
- Uses DiceBear avatar service for profile pictures

### Beanie Document Registration

All Beanie document models must be registered in `app/database.py:init_db()`:
```python
await init_beanie(
    database=database,
    document_models=[Player, Deck, Match]  # Add new models here
)
```

### FastAPI Router Registration

New routers must be included in `app/main.py`:
```python
app.include_router(new_router.router, prefix="/api/endpoint", tags=["tag"])
```

### Scryfall Integration

**Commander Validation** (`app/services/scryfall.py`):
- Validates commander names against Scryfall database
- Ensures card is a legendary creature
- Auto-fetches commander image (art_crop preferred, fallback to normal)
- Auto-populates color identity from Scryfall data
- Used in deck create/update endpoints

**CommanderAutocomplete Component:**
- Real-time search as user types (300ms debounce)
- Displays card images in dropdown
- Auto-fills colors when commander selected

### Match Validation Rules

1. Matches require minimum 3 players (`@field_validator` on `Match.players`)
2. Winner must be one of the participating players
3. Each player in a match needs both player_id and deck_id

### Seats and Facing in the Match Tracker

The tracker runs in landscape with the phone in the middle of the table. New game picks a **Facing**, kept on `MatchState.facing` (read it with `getFacing()`; games saved before Facing are `across`):

| Facing | Seats | How it is drawn |
|---|---|---|
| `across` | Two rows; the far row reads from the far long side | The grid the live game has always had: `.players-grid.layout-table.players-N` |
| `outward` | Every seat reads from the edge it sits at, short sides included | `.players-grid.facing-grid.facing-outward` |
| `oneway` | Two rows, every seat reads from the near long side | `.players-grid.facing-grid.facing-oneway` |

**One geometry.** `seatGeometry(playerCount, facing)` in `packages/core/src/game/seatGeometry.ts` says where every seat sits (column weights, cell, spans) and how far it is turned (`0`, `180`, `90`, `-90`). The New game preview (`TablePreview.tsx`), seat assignment and the live game on web and native all draw from it, so the preview is the table you get. `placeSeats()` handles a table where players chose which slot to leave free; `seatHub()` says where the centre menu meets a seat.

**Across** (`apps/web/src/index.css`, the fenced live-game block). Slots are grid children in position order; the far row is turned by `:nth-child` rules, and so is every descendant (`.player-slot:nth-child(n) * { transform: rotate(180deg) }`), with overrides that turn SVGs, titles and buttons back. Anything new inside a seat needs its far-row rule, and an animation that sets `transform` needs a `*Rotated` twin. Top-row positions are 1 for two players, 1-2 for three and four, 1-3 for five and six. The live game facing across must not change: check with `tools/v2-check/live-game.mjs`, `live-states.mjs` and `pixeldiff.mjs`.

**Outward and one way** (`match-tracker/seatLayout.ts` and the `FACING: OUTWARD AND ONE WAY` block in `index.css`). `seatTable()` returns the grid's class and column tracks (it returns `null` for across, which falls through to the rules above). Each seat is a direct child placed by inline `grid-column` / `grid-row` from `seatPanel()`, still in position order so the `:nth-child` colours stay with the seat, and the whole panel is turned once by `--seat-turn`. Nothing inside it is rotated: write the panel as a near-side seat. A sideways seat (`.seat-sideways`) is sized the other way round and then turned. Each panel is a size container (`container: seat / size`), so what it draws follows the panel with `cqw` / `cqh` and `@container seat (...)` queries, and `.seat-hub-<top|bottom>-<left|center|right>` says which corner or edge the centre menu covers.

**Who took them out.** The card is fitted to its panel at every table size: by `@container seat` rules in the turned facings and by `@container knockout` rules facing across (the `ACROSS: WHO TOOK THEM OUT` block). `tools/v2-check/live-states.mjs --states question` measures it.

**Seat assignment and the pickers** use the same geometry at every facing (`seatTile()`, `.play-table` in `styles/play.css`); a full-screen picker is turned to face its seat with `seatScreen()`.

**When adding to a seat:** test 2 to 6 players at all three facings, and at 568x320 as well as 844x390.

### API Response Formats

**Note:** FastAPI endpoints without trailing slashes will return 307 redirects. Always include trailing slashes in route definitions or client requests.

## Current State & Features

**Completed Features:**
- ✅ **Authentication & Authorization**
  - Google OAuth 2.0 integration with JWT tokens
  - Development login bypass for local testing
  - Protected routes and API endpoints
  - Role-based access control (superuser permissions)
  - Profile dropdown with avatar fallback logic

- ✅ **Player Management**
  - Player profiles with detailed statistics
  - Win rates, total games, favorite colors
  - Deck ownership and management
  - Admin panel for player CRUD (superusers only)

- ✅ **Deck Management**
  - Deck creation with Scryfall commander validation
  - Commander autocomplete with card images
  - Auto-populated color identities from Scryfall
  - User can only manage their own decks
  - Admin panel deck management (superusers only)

- ✅ **Leaderboard System**
  - Player rankings with win rates and statistics
  - Deck performance tracking
  - Dashboard statistics cards (total games, current leader, etc.)
  - Top players and top decks widgets
  - Detailed player profile pages

- ✅ **Match Recording**
  - Match form with player/deck selection
  - Winner selection
  - Match history with recent games
  - Denormalized match data for historical accuracy

- ✅ **UI/UX**
  - v2 design ("Command Zone", Graphite): night and day themes, one orange accent
  - Responsive grid layouts
  - Loading states and empty states
  - Modal forms with validation
  - MTG mana symbol rendering (ColorPips)
  - Navigation between views

- ✅ **Technical Infrastructure**
  - Full backend API with all CRUD operations
  - Beanie ODM integration with MongoDB
  - Docker containerization with docker-compose
  - TypeScript API service layer with Axios
  - MongoDB `_id` → `id` serialization
  - Hot reloading development environment

**Future Enhancements:**
- ⏳ Data visualization and charts (win rate trends, color distribution)
- ⏳ Advanced filtering and sorting on leaderboards
- ⏳ Match history pagination
- ⏳ Player statistics export
- ⏳ Deck archetypes and tags
