import { useLocation, useNavigate } from 'react-router-dom';

import { CombatTab } from '../components/pod-dynamics/CombatTab';
import { DecksTab } from '../components/pod-dynamics/DecksTab';
import { InsightsTab } from '../components/pod-dynamics/InsightsTab';
import { RivalsTab } from '../components/pod-dynamics/RivalsTab';
import { Loading } from '../components/pod-dynamics/shared';
import { TrendsTab } from '../components/pod-dynamics/TrendsTab';
import SeasonSelector from '../components/SeasonSelector';
import { useAuth } from '../contexts/AuthContext';
import { usePod } from '../contexts/PodContext';
import { STATS_TABS, routes, tabFrom, type StatsTab } from '../routes';
import { Button, EmptyState, Tabs, TopBar, avatarSrc } from '../ui';

const TAB_LABELS: Record<StatsTab, string> = {
  trends: 'Trends',
  decks: 'Decks',
  combat: 'Combat',
  rivals: 'Rivals',
  insights: 'Insights',
};
const TABS = STATS_TABS.map((value) => ({ value, label: TAB_LABELS[value] }));

/** Stats: the pod's season in five tabs. The tab is in the address (`?tab=`). */
export function PodDynamics() {
  const { currentPlayer, isGuest, logout } = useAuth();
  const { currentPod, loading: podLoading } = usePod();
  const location = useLocation();
  const navigate = useNavigate();
  const tab = tabFrom(location.search, STATS_TABS);

  // A guest has no pod to count; neither has a player who has not joined one yet
  if (isGuest || !currentPlayer) {
    const signIn = () => {
      logout();
      navigate(routes.login());
    };
    return (
      <>
        <TopBar title="Stats" />
        <EmptyState icon="stats" title="Stats need an account" className="mt-5">
          <Button size="s" onClick={signIn}>
            Sign in
          </Button>
        </EmptyState>
      </>
    );
  }
  if (podLoading) {
    return (
      <>
        <TopBar title="Stats" />
        <Loading />
      </>
    );
  }
  if (!currentPod) {
    return (
      <>
        <TopBar title="Stats" />
        <EmptyState icon="users" title="No pod yet" className="mt-5">
          <Button size="s" to={routes.home()}>
            Join or start a pod
          </Button>
        </EmptyState>
      </>
    );
  }

  const me = {
    playerId: currentPlayer.id,
    playerName: currentPlayer.name,
    playerSrc: avatarSrc(currentPlayer.custom_avatar, currentPlayer.picture),
  };

  return (
    <>
      <TopBar title="Stats" actions={<SeasonSelector />} />
      <Tabs
        tabs={TABS}
        value={tab}
        // Tabs are one page: moving between them leaves a single entry for back
        onChange={(next) => navigate(routes.stats(next), { replace: true })}
        label="Stats"
        idBase="stats"
      />
      <div role="tabpanel" id={`stats-panel-${tab}`} aria-labelledby={`stats-tab-${tab}`}>
        {tab === 'trends' && <TrendsTab {...me} />}
        {tab === 'decks' && <DecksTab />}
        {tab === 'combat' && <CombatTab playerId={me.playerId} />}
        {tab === 'rivals' && <RivalsTab {...me} />}
        {tab === 'insights' && <InsightsTab />}
      </div>
    </>
  );
}
