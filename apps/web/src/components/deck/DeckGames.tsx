import { deckGames } from '@podpal/core';

import { routes } from '../../routes';
import { matchApi } from '../../services/api';
import { Group, Row, Section } from '../../ui';
import { LoadFailed, Loading, NoGames } from '../pod-dynamics/shared';
import { useLoad } from '../pod-dynamics/useLoad';

interface DeckGamesProps {
  deckId: string;
  /** The deck's owner: a game someone else played it in says who. */
  ownerId: string;
  /** Whether to say so when the deck has no games. The owner already has the way to link a list. */
  showEmpty?: boolean;
}

/** The deck's recent games: how each went, who was at the table, the day. */
export function DeckGames({ deckId, ownerId, showEmpty = true }: DeckGamesProps) {
  const { data, loading, failed, retry } = useLoad(() => matchApi.getAll(), [deckId]);

  if (loading) return <Loading />;
  if (failed || !data) return <LoadFailed onRetry={retry} className="mt-5" />;

  const borrowed = new Set(
    data.flatMap((match) => match.players.filter((seat) => seat.deck_id === deckId && seat.player_id !== ownerId).map(() => match.id)),
  );
  const games = deckGames(data, deckId);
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
