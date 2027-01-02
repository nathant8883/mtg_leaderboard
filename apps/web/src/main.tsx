import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Routes, Route, Navigate, Outlet, useLocation, useParams } from 'react-router-dom'
import './index.css'
import { Login } from './pages/Login.tsx'
import { Dashboard } from './pages/Dashboard.tsx'
import { MatchHistory } from './pages/MatchHistory.tsx'
import { PodDynamics } from './pages/PodDynamics.tsx'
import MatchTracker from './pages/MatchTracker.tsx'
import { NotFound } from './pages/NotFound.tsx'
import { PrivacyPolicy, TermsOfService } from './pages/Legal.tsx'
import { MainLayout } from './components/MainLayout.tsx'
import { RequireAuth } from './components/RequireAuth.tsx'
import PlayerDetail from './components/PlayerDetail.tsx'
import MatchDetail from './components/MatchDetail.tsx'
import Leaderboard from './components/Leaderboard.tsx'
import { Seasons } from './pages/Seasons.tsx'
import { AdminDeckPage } from './pages/admin/AdminDeckPage.tsx'
import { AdminGamePage } from './pages/admin/AdminGamePage.tsx'
import { AdminLayout } from './pages/admin/AdminLayout.tsx'
import { AllPodsPage } from './pages/admin/AllPodsPage.tsx'
import { EventsList } from './pages/EventsList.tsx'
import { EventCreate } from './pages/EventCreate.tsx'
import { EventDashboard } from './pages/EventDashboard.tsx'
import EventMatchTracker from './pages/EventMatchTracker.tsx'
import { EventLiveView } from './pages/EventLiveView.tsx'
import { NightEdit } from './pages/NightEdit.tsx'
import { NightPage } from './pages/NightPage.tsx'
import { LinkDiscord } from './pages/LinkDiscord.tsx'
import { Settings } from './pages/Settings.tsx'
import Customize from './pages/Customize.tsx'
import { CurrentPod, MovedPod, PodPage } from './pages/PodPage.tsx'
import { JoinPage } from './pages/JoinPage.tsx'
import { MePage } from './pages/MePage.tsx'
import { DeckPage } from './pages/DeckPage.tsx'
import { DeckDie } from './pages/DeckDie.tsx'
import { PowerRedirect } from './pages/PowerRedirect.tsx'
import { SeasonRecap } from './pages/SeasonRecap.tsx'
import { Learn } from './pages/Learn.tsx'
import { AuthProvider, useAuth } from './contexts/AuthContext.tsx'
import { CacheProvider } from './components/CacheProvider.tsx'
import { PodProvider } from './contexts/PodContext.tsx'
import { SeasonProvider } from './contexts/SeasonContext.tsx'
import { PendingDecksProvider } from './contexts/PendingDecksContext.tsx'
import { ThemeProvider } from './theme'
import { KitGallery } from './pages/KitGallery.tsx'
import { paths, routes } from './routes.ts'
import { Toasts } from './ui'
import { AfterLaunch, LaunchKnot } from './components/launch/LaunchKnot.tsx'

/** An address that has moved: goes to the new one, keeping what follows the path. */
const Moved = ({ to }: { to: string }) => {
  const { search, hash } = useLocation();
  return <Navigate to={{ pathname: to, search, hash }} replace />;
};

/** A player's page. Your own is /me. */
const PlayerRoute = () => {
  const { playerId } = useParams<{ playerId: string }>();
  const { currentPlayer, isGuest } = useAuth();
  if (!isGuest && currentPlayer && currentPlayer.id === playerId) return <Navigate to={routes.me()} replace />;
  return <PlayerDetail />;
};

// The route table. docs/plans/2026-12-06-design-v2-app-notes/web-shell.md describes it;
// src/routes.ts holds the paths and says which tab each lights.
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ThemeProvider>
    <CacheProvider>
    <BrowserRouter>
      <AuthProvider>
        <PodProvider>
          <SeasonProvider>
          <PendingDecksProvider>
            <Toasts />
            <LaunchKnot />
            <AfterLaunch>
            <Routes>
            <Route path={paths.login} element={<Login />} />
            <Route path={paths.privacy} element={<PrivacyPolicy />} />
            <Route path={paths.terms} element={<TermsOfService />} />
            {import.meta.env.DEV && <Route path={paths.kit} element={<KitGallery />} />}

            {/* The tracker: full screen, no shell, guests welcome */}
            <Route
              path={paths.matchTracker}
              element={
                <RequireAuth allowGuest={true}>
                  <MatchTracker />
                </RequireAuth>
              }
            />

            {/* An event game in the tracker: full screen, no shell */}
            <Route
              path={paths.eventMatch}
              element={
                <RequireAuth allowGuest={false}>
                  <EventMatchTracker />
                </RequireAuth>
              }
            />

            {/* A pod's join link or QR code: no shell, signed in first */}
            <Route
              path={paths.join}
              element={
                <RequireAuth guestSignsIn>
                  <JoinPage />
                </RequireAuth>
              }
            />

            {/* An event's live view: public, full screen */}
            <Route path={paths.eventLive} element={<EventLiveView />} />

            {/* Everything else sits in the shell */}
            <Route element={<RequireAuth><MainLayout /></RequireAuth>}>
              <Route index element={<Dashboard />} />
              <Route path={paths.leaderboard} element={<Leaderboard />} />
              <Route path={paths.player} element={<PlayerRoute />} />
              <Route path={paths.matches} element={<MatchHistory />} />
              <Route path={paths.match} element={<MatchDetail />} />
              <Route path={paths.seasons} element={<Seasons />} />
              <Route path={paths.stats} element={<PodDynamics />} />
              <Route path={paths.power} element={<PowerRedirect />} />
              <Route path={paths.events} element={<EventsList />} />
              <Route path={`${paths.me}/*`} element={<MePage />} />
              <Route path={paths.settings} element={<Settings />} />
              <Route path={paths.customize} element={<Customize />} />
              <Route path={paths.learn} element={<Learn />} />

              {/* Moved in v2 */}
              <Route path="/pod-dynamics" element={<Moved to={paths.stats} />} />
              <Route path="/admin" element={<Moved to={paths.allPods} />} />
              <Route path="/admin/pods/:podId" element={<MovedPod />} />

              {/* Signed in only */}
              <Route element={<RequireAuth allowGuest={false}><Outlet /></RequireAuth>}>
                <Route path={paths.currentPod} element={<CurrentPod />} />
                <Route path={paths.seasonRecap} element={<SeasonRecap />} />
                <Route path={paths.deck} element={<DeckPage />} />
                <Route path={paths.deckDie} element={<DeckDie />} />
                <Route element={<AdminLayout />}>
                  <Route path={paths.pod} element={<PodPage />} />
                  <Route path={paths.allPods} element={<AllPodsPage />} />
                  <Route path={paths.adminNewGame} element={<AdminGamePage />} />
                  <Route path={paths.adminGame} element={<AdminGamePage />} />
                  <Route path={paths.adminNewDeck} element={<AdminDeckPage />} />
                  <Route path={paths.adminDeck} element={<AdminDeckPage />} />
                </Route>
                <Route path={paths.eventCreate} element={<EventCreate />} />
                <Route path={paths.event} element={<EventDashboard />} />
                <Route path={paths.nightCreate} element={<NightEdit />} />
                <Route path={paths.night} element={<NightPage />} />
                <Route path={paths.nightEdit} element={<NightEdit />} />
                <Route path={paths.linkDiscord} element={<LinkDiscord />} />
              </Route>

              <Route path="*" element={<NotFound />} />
            </Route>
            </Routes>
            </AfterLaunch>
          </PendingDecksProvider>
          </SeasonProvider>
        </PodProvider>
      </AuthProvider>
    </BrowserRouter>
    </CacheProvider>
    </ThemeProvider>
  </StrictMode>,
)

// Service Worker registration is handled automatically by vite-plugin-pwa
