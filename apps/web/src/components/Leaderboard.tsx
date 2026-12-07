import { useCallback, useEffect, useState } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';

import { useAuth } from '../contexts/AuthContext';
import { usePod } from '../contexts/PodContext';
import { useSeason } from '../contexts/SeasonContext';
import { LEADERBOARD_TABS, routes, tabFrom, type LeaderboardTab } from '../routes';
import { leaderboardApi, type DeckLeaderboardEntry, type PlayerLeaderboardEntry } from '../services/api';
import { Segmented, TopBar } from '../ui';
import DeckLeaderboard from './DeckLeaderboard';
import PlayerLeaderboard from './PlayerLeaderboard';
import SeasonSelector from './SeasonSelector';

const TAB_LABELS: Record<LeaderboardTab, string> = { players: 'Players', decks: 'Decks' };

/** The pod's leaderboard for a season: Players and Decks. The tab is in the address. */
function Leaderboard() {
  const navigate = useNavigate();
  const location = useLocation();
  const { currentPlayer, isGuest } = useAuth();
  const { currentPod, loading: podLoading } = usePod();
  const { selected: season } = useSeason();
  const [players, setPlayers] = useState<PlayerLeaderboardEntry[]>([]);
  const [decks, setDecks] = useState<DeckLeaderboardEntry[]>([]);
  const [loadingPlayers, setLoadingPlayers] = useState(true);
  const [loadingDecks, setLoadingDecks] = useState(true);

  const tab = tabFrom(location.search, LEADERBOARD_TABS);

  const load = useCallback(() => {
    setLoadingPlayers(true);
    leaderboardApi
      .getPlayerLeaderboard(season)
      .then(setPlayers)
      .catch((err) => console.error('Error loading player leaderboard:', err))
      .finally(() => setLoadingPlayers(false));
    setLoadingDecks(true);
    leaderboardApi
      .getDeckLeaderboard(season)
      .then(setDecks)
      .catch((err) => console.error('Error loading deck leaderboard:', err))
      .finally(() => setLoadingDecks(false));
  }, [season]);

  useEffect(() => {
    load();
    window.addEventListener('podSwitched', load);
    window.addEventListener('refreshMatches', load);
    return () => {
      window.removeEventListener('podSwitched', load);
      window.removeEventListener('refreshMatches', load);
    };
  }, [load]);

  // Signed in without a pod: there is no leaderboard
  if (!isGuest && currentPlayer && !currentPod && !podLoading) return <Navigate to={routes.home()} replace />;

  return (
    <>
      <TopBar title="Leaderboard" actions={<SeasonSelector />} />
      <Segmented
        className="mt-2"
        kind="tabs"
        label="Leaderboard"
        idBase="leaderboard"
        options={LEADERBOARD_TABS.map((value) => ({ value, label: TAB_LABELS[value] }))}
        value={tab}
        onChange={(next) => navigate(routes.leaderboard(next), { replace: true })}
      />
      <div className="mt-4" role="tabpanel" id={`leaderboard-panel-${tab}`} aria-labelledby={`leaderboard-tab-${tab}`}>
        {tab === 'players' ? <PlayerLeaderboard players={players} loading={loadingPlayers} /> : <DeckLeaderboard decks={decks} loading={loadingDecks} />}
      </div>
    </>
  );
}

export default Leaderboard;
