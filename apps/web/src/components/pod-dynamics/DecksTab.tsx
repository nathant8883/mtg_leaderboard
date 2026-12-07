import { initial, statsColoursPlayed, statsTierRows, type StatsTierDeck } from '@podpal/core';
import { Link } from 'react-router-dom';

import { usePod } from '../../contexts/PodContext';
import { useSeason } from '../../contexts/SeasonContext';
import { routes } from '../../routes';
import { leaderboardApi, podDynamicsApi, type DeckLeaderboardEntry } from '../../services/api';
import { ArtThumb, Figures, Gem, LoadFailed, Loading, ManaPips } from '../../ui';
import { NoGames } from './shared';
import { useLoad } from './useLoad';

const ART = 48;

/** One deck of a tier row: its commander's art, opening the deck's page. */
function TierDeck({ deck }: { deck: StatsTierDeck }) {
  const face = (
    <>
      <ArtThumb src={deck.art} width={ART} />
      {deck.art ? null : (
        <span className="stats-tier__mono" aria-hidden="true">
          {initial(deck.commander || deck.name)}
        </span>
      )}
    </>
  );
  if (deck.deckId) {
    return (
      <Link to={routes.deck(deck.deckId)} className="stats-tier__deck" aria-label={deck.name} title={deck.name}>
        {face}
      </Link>
    );
  }
  return (
    <span className="stats-tier__deck" role="img" aria-label={deck.name} title={deck.name}>
      {face}
    </span>
  );
}

/** The pod's decks in tier rows, and the colours the pod played. */
export function DecksTab() {
  const { selected: season } = useSeason();
  const { currentPod } = usePod();
  const { data, loading, failed, retry } = useLoad(
    () =>
      Promise.all([
        podDynamicsApi.getDeckStats(season),
        podDynamicsApi.getColorStats(season),
        // Art and ids for the tier rows; without them the rows still stand, as initials
        leaderboardApi.getDeckLeaderboard(season).catch((): DeckLeaderboardEntry[] => []),
      ]),
    [season, currentPod?.id],
  );

  if (loading) return <Loading className="min-h-0 py-10" />;
  if (failed || !data) return <LoadFailed onRetry={retry} className="mt-5" />;

  const [deckStats, colorStats, board] = data;
  const colours = statsColoursPlayed(colorStats);
  if (deckStats.commanders.length === 0 && colours.length === 0) return <NoGames className="mt-5" />;

  const rows = statsTierRows(deckStats.commanders, board);

  return (
    <>
      <h2 className="stats-title mt-5">Deck tiers</h2>
      <div className="stats-tiers">
        {rows.map((row) => (
          <div key={row.tier ?? 'unranked'} className="stats-tier">
            {row.tier ? (
              <span className="stats-tier__letter">
                {row.rarity ? <Gem rarity={row.rarity} /> : null}
                {row.tier}
              </span>
            ) : (
              <span className="stats-tier__letter stats-tier__letter--none" role="img" aria-label="Unranked">
                –
              </span>
            )}
            <div className="stats-tier__decks">
              {row.decks.map((deck) => (
                <TierDeck key={deck.name} deck={deck} />
              ))}
            </div>
          </div>
        ))}
      </div>

      {colours.length > 0 ? (
        <>
          <h2 className="stats-title mt-[26px]">Colours played</h2>
          <div className="stats-mix" role="img" aria-label={colours.map((share) => `${share.name} ${share.percent}%`).join(', ')}>
            {colours.map((share) => (
              <i key={share.color} className={`stats-mana-${share.color.toLowerCase()}`} style={{ flex: share.percent }} />
            ))}
          </div>
          <Figures
            className="mt-3.5"
            columns={4}
            items={colours.slice(0, 4).map((share) => ({
              key: share.color,
              value: (
                <>
                  <ManaPips colors={share.color} className="stats-mix-pip" />
                  {share.percent}%
                </>
              ),
              label: share.name,
            }))}
          />
        </>
      ) : null}
    </>
  );
}
