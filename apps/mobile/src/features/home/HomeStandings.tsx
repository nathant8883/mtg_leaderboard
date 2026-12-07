import { homeLastChange, homeStandings, type HomeStanding } from '@podpal/core';
import type { StyleProp, ViewStyle } from 'react-native';

import { Avatar, avatarSrc, Elo, Group, Podium, Row } from '@/ui';

export interface HomeStandingsProps {
  standings: readonly HomeStanding[];
  style?: StyleProp<ViewStyle>;
}

const EN_DASH = '–';

/**
 * The podium: the top three with their Elo, the leader's last change under theirs, the rest of
 * the placed players as rows, and the way to the full leaderboard. Until someone is placed it
 * is the way to the leaderboard alone.
 */
export function HomeStandings({ standings, style }: HomeStandingsProps) {
  const { podium, rest } = homeStandings(standings);
  const leaderboard = <Row key="leaderboard" plain title="Leaderboard" chevron href="/leaderboard" minHeight={50} testID="home-leaderboard" />;
  if (podium.length === 0) {
    // Nobody is placed yet: the leaderboard still lists everyone who has played
    return standings.length > 0 ? <Group style={style}>{leaderboard}</Group> : null;
  }

  return (
    <Podium
      style={style}
      places={podium.map((entry, index) => ({
        name: entry.player_name,
        src: avatarSrc(entry.custom_avatar, entry.picture),
        value: entry.elo ?? EN_DASH,
        // First place only, as the design has it
        delta: index === 0 ? homeLastChange(entry.elo_change) : null,
        href: { pathname: '/players/[playerId]', params: { playerId: entry.player_id } },
      }))}
    >
      {rest.map((entry, index) => (
        <Row
          key={entry.player_id}
          rank={index + 4}
          leading={<Avatar name={entry.player_name} src={avatarSrc(entry.custom_avatar, entry.picture)} size="s" decorative />}
          title={entry.player_name}
          trailing={<Elo value={entry.elo ?? EN_DASH} size="s" />}
          minHeight={50}
          href={{ pathname: '/players/[playerId]', params: { playerId: entry.player_id } }}
        />
      ))}
      {leaderboard}
    </Podium>
  );
}
