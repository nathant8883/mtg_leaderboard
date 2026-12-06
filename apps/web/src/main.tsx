import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Routes, Route, Navigate, Outlet } from 'react-router-dom'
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
import { LoadingScreen } from './components/LoadingScreen.tsx'
import PlayerDetail from './components/PlayerDetail.tsx'
import MatchDetail from './components/MatchDetail.tsx'
import Leaderboard from './components/Leaderboard.tsx'
import { Seasons } from './pages/Seasons.tsx'
import AdminPanel from './components/AdminPanel.tsx'
import { EventsList } from './pages/EventsList.tsx'
import { EventCreate } from './pages/EventCreate.tsx'
import { EventDashboard } from './pages/EventDashboard.tsx'
import EventMatchTracker from './pages/EventMatchTracker.tsx'
import { EventLiveView } from './pages/EventLiveView.tsx'
import { AuthProvider, useAuth } from './contexts/AuthContext.tsx'
import { PodProvider } from './contexts/PodContext.tsx'
import { SeasonProvider } from './contexts/SeasonContext.tsx'
import { PendingDecksProvider } from './contexts/PendingDecksContext.tsx'
import { ThemeProvider } from './theme'
import { KitGallery } from './pages/KitGallery.tsx'
import { Toaster } from 'react-hot-toast'

// Detect iOS and add class for iOS-specific styling (safe areas)
const isIOSDevice = /iPad|iPhone|iPod/.test(navigator.userAgent) && !(window as any).MSStream;
if (isIOSDevice) {
  document.documentElement.classList.add('ios-device');
}

// Protected route wrapper - allows both authenticated users and guest mode
const ProtectedRoute = ({ children }: { children: React.ReactNode }) => {
  const { currentPlayer, loading, isGuest } = useAuth();

  if (loading) {
    return <LoadingScreen />;
  }

  // Allow access if user is logged in OR in guest mode
  if (!currentPlayer && !isGuest) {
    return <Navigate to="/login" replace />;
  }

  return <>{children}</>;
};

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ThemeProvider>
    <BrowserRouter>
      <AuthProvider>
        <PodProvider>
          <SeasonProvider>
          <PendingDecksProvider>
            <Toaster />
            <Routes>
            <Route path="/login" element={<Login />} />
            <Route path="/privacy" element={<PrivacyPolicy />} />
            <Route path="/terms" element={<TermsOfService />} />
            {import.meta.env.DEV && <Route path="/kit" element={<KitGallery />} />}

            {/* Match Tracker - Standalone full-screen route (no MainLayout) */}
            <Route
              path="/match-tracker"
              element={
                <RequireAuth allowGuest={true}>
                  <MatchTracker />
                </RequireAuth>
              }
            />

            {/* Event Match Tracker - Standalone full-screen (no MainLayout) */}
            <Route
              path="/event/:eventId/match/:podIndex"
              element={
                <RequireAuth allowGuest={false}>
                  <EventMatchTracker />
                </RequireAuth>
              }
            />

            {/* Event Live View - Public, no auth, full-screen */}
            <Route path="/event/:eventId/live" element={<EventLiveView />} />

            {/* Main app routes with shared layout */}
            <Route element={<ProtectedRoute><MainLayout /></ProtectedRoute>}>
              <Route index element={<Dashboard />} />
              <Route path="matches" element={<MatchHistory />} />
              <Route path="leaderboard" element={<Leaderboard />} />
              <Route path="seasons" element={<Seasons />} />
              <Route path="pod-dynamics" element={<PodDynamics />} />
              <Route path="events" element={<EventsList />} />
              <Route path="players/:playerId" element={<PlayerDetail />} />
              <Route path="matches/:matchId" element={<MatchDetail />} />

              {/* Protected routes - require auth, no guest mode */}
              <Route element={<RequireAuth allowGuest={false}><Outlet /></RequireAuth>}>
                <Route path="admin" element={<AdminPanel />} />
                <Route path="event/create" element={<EventCreate />} />
                <Route path="event/:eventId" element={<EventDashboard />} />
              </Route>

              {/* 404 catch-all */}
              <Route path="*" element={<NotFound />} />
            </Route>
            </Routes>
          </PendingDecksProvider>
          </SeasonProvider>
        </PodProvider>
      </AuthProvider>
    </BrowserRouter>
    </ThemeProvider>
  </StrictMode>,
)

// Service Worker registration is handled automatically by vite-plugin-pwa
