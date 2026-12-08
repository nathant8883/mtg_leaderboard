import {
  identityColors,
  initial,
  statsColourCountWinRates,
  statsColoursPlayed,
  statsColourWinRates,
  statsTierRows,
  statsTopIdentities,
  type StatsTierDeck,
} from '@podpal/core';
import { Link } from 'react-router-dom';

import { usePod } from '../../contexts/PodContext';
import { useSeason } from '../../contexts/SeasonContext';
import { routes } from '../../routes';
import { leaderboardApi, podDynamicsApi, type DeckLeaderboardEntry } from '../../services/api';
import { ArtThumb, Figures, Gem, Group, LoadFailed, Loading, ManaPips, Row } from '../../ui';
import { BarRow, NoGames } from './shared';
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

/** The pod's decks in tier rows, then its colours: how much each is played and how each wins. */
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
    'stats-decks',
  );

  if (loading) return <Loading className="min-h-0 py-10" />;
  if (failed || !data) return <LoadFailed onRetry={retry} className="mt-5" />;

  const [deckStats, colorStats, board] = data;
  const colours = statsColoursPlayed(colorStats);
  // The rankings are all-time by default, so the way to them stays when this season has no games
  const powerRow = (
    <Group className="mt-5">
      <Row title="Power" plain chevron to={routes.power()} />
    </Group>
  );
  if (deckStats.commanders.length === 0 && colours.length === 0) {
    return (
      <>
        {powerRow}
        <NoGames className="mt-5" />
      </>
    );
  }

  const rows = statsTierRows(deckStats.commanders, board);
  const byColour = statsColourWinRates(colorStats);
  const byCount = statsColourCountWinRates(colorStats);
  const identities = statsTopIdentities(colorStats);

  return (
    <>
      {powerRow}

      <h2 className="stats-title mt-[26px]">Deck tiers</h2>
      <div className="stats-tiers">
        {rows.map((row) => (
          <div key={row.tier} className="stats-tier">
            <span className="stats-tier__letter">
              <Gem rarity={row.rarity} />
              {row.tier}
            </span>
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

      <div className="mt-[22px]">
        {byColour.length > 0 ? (
          <section className="stats-panel">
            <h2 className="stats-title">Win rate by colour</h2>
            {byColour.map((row) => (
              <BarRow
                key={row.key}
                wide
                label={
                  <>
                    <ManaPips colors={row.color ?? ''} size={14} />
                    {row.label}
                  </>
                }
                value={row.winRate}
                best={row.best}
                fill={`stats-mana-${(row.color ?? 'c').toLowerCase()}`}
              />
            ))}
          </section>
        ) : null}

        {byCount.length > 0 ? (
          <section className="stats-panel">
            <h2 className="stats-title">Win rate by colour count</h2>
            {byCount.map((row) => (
              <BarRow key={row.key} wide label={row.label} value={row.winRate} best={row.best} />
            ))}
          </section>
        ) : null}

        {identities.length > 0 ? (
          <section className="stats-panel">
            <h2 className="stats-title">Most played identities</h2>
            {identities.map((share) => (
              <BarRow
                key={share.colors}
                wide
                label={
                  <>
                    <ManaPips colors={share.colors} size={14} />
                    {share.name}
                  </>
                }
                value={share.percent}
                length={share.bar}
                fill={identityColors(share.colors).map((color) => `stats-mana-${color.toLowerCase()}`)}
              />
            ))}
          </section>
        ) : null}
      </div>
    </>
  );
}
