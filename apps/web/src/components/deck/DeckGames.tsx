import { deckGames } from '@podpal/core';

import { useSeason } from '../../contexts/SeasonContext';
import { routes } from '../../routes';
import { Group, LoadFailed, Loading, Row, Section } from '../../ui';
import { podGamesSince } from '../pod-dynamics/games';
import { NoGames } from '../pod-dynamics/shared';
import { useLoad } from '../pod-dynamics/useLoad';

interface DeckGamesProps {
  deckId: string;
  /** The deck's owner: a game someone else played it in says who. */
  ownerId: string;
  /** Whether to say so when the deck has no games. The owner already has the way to link a list. */
  showEmpty?: boolean;
}

/** The deck's games over the chosen season, newest first: how each went, who was at the table, the day. */
export function DeckGames({ deckId, ownerId, showEmpty = true }: DeckGamesProps) {
  // The same span the figures above are counted over
  const { selected: season, selectedSeason } = useSeason();
  const start = season === 'all' ? null : (selectedSeason?.start ?? null);
  const end = season === 'all' ? null : (selectedSeason?.end ?? null);
  const { data, loading, failed, retry } = useLoad(() => podGamesSince(start), [deckId, start], 'deck-games');

  if (loading) return <Loading className="min-h-0 py-10" />;
  if (failed || !data) return <LoadFailed onRetry={retry} className="mt-5" />;

  const inSeason = data.filter((match) => {
    const day = match.match_date.slice(0, 10);
    return (!start || day >= start) && (!end || day <= end);
  });
  const borrowed = new Set(
    inSeason.filter((match) => match.players.some((seat) => seat.deck_id === deckId && seat.player_id !== ownerId)).map((match) => match.id),
  );
  const games = deckGames(inSeason, deckId);
  if (games.length === 0) return showEmpty ? <NoGames className="mt-5" /> : null;

  return (
    <Section title="Games">
      <Group>
        {games.map((game, index) => (
          <Row
            key={game.id ?? index}
            title={game.result}
            sub={game.id && borrowed.has(game.id) && game.pilot ? `Played by ${game.pilot}` : game.others.join(', ')}
            value={game.day}
            to={game.id ? routes.match(game.id) : undefined}
          />
        ))}
        <Row plain title="All games" chevron to={routes.matches()} />
      </Group>
    </Section>
  );
}
