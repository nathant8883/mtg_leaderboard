/** The Games and Decks tabs, the same on a pod's page and on All pods: the chips and states above the list, and the list's sections. */
import type { AdminDeck, AdminPlayer, MatchResponse, PodSummary } from '@podpal/api-client';
import {
  adminDeckChips,
  adminDeckGroups,
  adminGameChips,
  adminGameDay,
  countLabel,
  filterAdminGames,
  formatGameLength,
  gameArts,
  gameWinner,
  groupGamesByWeek,
  sameGameFilter,
  type AdminGameFilter,
} from '@podpal/core';
import type { ReactNode } from 'react';
import { View } from 'react-native';

import type { ListSection } from '@/features/admin/ListPage';
import { ChipRail, CountTrail } from '@/features/admin/parts';
import { GameThumb } from '@/features/stats/MatchCard';
import { SeasonSelector } from '@/features/stats/SeasonSelector';
import { makeStyles } from '@/theme';
import { ArtThumb, Chip, EmptyState, LoadFailed, Loading, Row, Text, type IconName } from '@/ui';

export interface ListTab {
  /** Above the list: chips, or what stands in while there is none. */
  head: ReactNode;
  sections: ListSection[];
}

interface Asked {
  loading: boolean;
  failed: boolean;
  onRetry: () => void;
}

/** In place of a list: loading, not loaded, or nothing in it. */
export function ListState({ loading, failed, onRetry, empty, icon, title }: Asked & { empty: boolean; icon: IconName; title: string }) {
  const styles = useStyles();
  if (loading) return <Loading />;
  if (failed) return <LoadFailed onRetry={onRetry} />;
  return empty ? <EmptyState icon={icon} title={title} style={styles.empty} /> : null;
}

export function gamesTab({
  games,
  pods,
  filter,
  onFilter,
  query,
  ...asked
}: Asked & {
  games: readonly MatchResponse[];
  /** A chip for each; none on a pod's own page. */
  pods: readonly PodSummary[];
  filter: AdminGameFilter;
  onFilter: (filter: AdminGameFilter) => void;
  query: string;
}): ListTab {
  const chips = adminGameChips(pods, games);
  // A chip that has gone (a pod deleted) falls back to all
  const chosen = chips.some((chip) => sameGameFilter(chip.filter, filter)) ? filter : 'all';
  const weeks = asked.failed ? [] : groupGamesByWeek(filterAdminGames(games, chosen, query), new Date());
  return {
    head: (
      <>
        <Chips label="Show">
          <SeasonSelector />
          {chips.length > 1
            ? chips.map((chip) => (
                <Chip key={typeof chip.filter === 'string' ? chip.filter : chip.filter.pod} on={sameGameFilter(chip.filter, chosen)} onPress={() => onFilter(chip.filter)}>
                  {chip.label}
                </Chip>
              ))
            : null}
        </Chips>
        <ListState {...asked} loading={asked.loading && games.length === 0} empty={weeks.length === 0} icon="dice" title="No games" />
      </>
    ),
    sections: weeks.map((week) => ({
      key: week.key,
      label: week.label,
      rows: week.games.map((game) => ({ key: game.id, render: () => <GameRow game={game} /> })),
    })),
  };
}

export function decksTab({
  decks,
  players,
  counts,
  owner,
  onOwner,
  query,
  ...asked
}: Asked & {
  decks: readonly AdminDeck[];
  players: readonly AdminPlayer[];
  counts: Record<string, number>;
  owner: string;
  onOwner: (owner: string) => void;
  query: string;
}): ListTab {
  const chips = adminDeckChips(decks, players);
  const chosen = chips.some((chip) => chip.filter === owner) ? owner : 'all';
  const groups = adminDeckGroups(decks, players, counts, chosen, query);
  return {
    head: (
      <>
        {chips.length > 1 ? (
          <Chips label="Owner">
            {chips.map((chip) => (
              <Chip key={chip.filter} on={chip.filter === chosen} onPress={() => onOwner(chip.filter)}>
                {chip.label}
              </Chip>
            ))}
          </Chips>
        ) : null}
        <ListState {...asked} empty={groups.length === 0} icon="deck" title="No decks" />
      </>
    ),
    sections: groups.map((group) => ({
      key: group.key,
      label: group.label,
      rows: group.rows.map((row) => ({
        key: row.deck.id,
        render: () => <DeckRow deck={row.deck} sub={row.sub} games={row.games} retired={group.key === 'retired'} />,
      })),
    })),
  };
}

function Chips({ label, children }: { label: string; children: ReactNode }) {
  const styles = useStyles();
  return (
    <ChipRail label={label} style={styles.chips}>
      {children}
    </ChipRail>
  );
}

function GameRow({ game }: { game: MatchResponse }) {
  const styles = useStyles();
  const winner = gameWinner(game);
  const length = formatGameLength(game.duration_seconds);
  return (
    <Row
      href={{ pathname: '/admin/game/[matchId]', params: { matchId: game.id } }}
      leading={<GameThumb arts={gameArts(game)} />}
      title={winner?.player_name}
      sub={winner?.deck_name ?? undefined}
      trailing={
        <View style={styles.when}>
          <Text style={styles.whenDay} tabular>
            {adminGameDay(game.match_date)}
          </Text>
          {length ? (
            <Text variant="caption" color="textTertiary" tabular>
              {length}
            </Text>
          ) : null}
        </View>
      }
      chevron
      style={styles.gameRow}
    />
  );
}

function DeckRow({ deck, sub, games, retired }: { deck: AdminDeck; sub: string; games: number; retired: boolean }) {
  return (
    <Row
      leading={<ArtThumb src={deck.commander_image_url} muted={retired} />}
      href={{ pathname: '/admin/deck/[deckId]', params: { deckId: deck.id } }}
      accessibilityLabel={`${deck.name}, ${sub}, ${countLabel(games, 'game')}`}
      trailing={<CountTrail value={games} word={games === 1 ? 'game' : 'games'} />}
      chevron
    >
      <Text variant="title" color={retired ? 'textSecondary' : 'textPrimary'} numberOfLines={1}>
        {deck.name}
      </Text>
      <Text variant="bodyS" color="textSecondary" numberOfLines={1}>
        {sub}
      </Text>
    </Row>
  );
}

const useStyles = makeStyles(({ colors, space, type }) => ({
  chips: { marginTop: space[3] },
  empty: { marginTop: space[4] },
  gameRow: { gap: 10 },
  when: { alignItems: 'flex-end', flexShrink: 0 },
  whenDay: { fontFamily: type.title.fontFamily, fontSize: 13, lineHeight: 18, color: colors.textSecondary },
}));
