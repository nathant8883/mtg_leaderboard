import { deckGames } from '@podpal/core';

import { Group, LoadFailed, LoadingBlock, Row, Section } from '@/ui';

import { useSeasonGames } from '../games';
import { loadState, NoGames, STATE_GAP } from '../parts';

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
  const { games: all, start, end } = useSeasonGames();

  const state = loadState([all]);
  if (state === 'loading') return <LoadingBlock />;
  if (state === 'failed' || !all.data) return <LoadFailed style={STATE_GAP} onRetry={() => void all.refetch()} />;

  const inSeason = all.data.filter((match) => {
    const day = match.match_date.slice(0, 10);
    return (!start || day >= start) && (!end || day <= end);
  });
  const borrowed = new Set(
    inSeason.filter((match) => match.players.some((seat) => seat.deck_id === deckId && seat.player_id !== ownerId)).map((match) => match.id),
  );
  const games = deckGames(inSeason, deckId);
  if (games.length === 0) return showEmpty ? <NoGames /> : null;

  return (
    <Section title="Games">
      <Group>
        {games.map((game, index) => {
          const matchId = game.id;
          return (
            <Row
              key={matchId ?? index}
              title={game.result}
              sub={matchId && borrowed.has(matchId) && game.pilot ? `Played by ${game.pilot}` : game.others.join(', ')}
              value={game.day}
              href={matchId ? { pathname: '/games/[matchId]', params: { matchId } } : undefined}
            />
          );
        })}
        <Row plain title="All games" chevron href="/games" />
      </Group>
    </Section>
  );
}
