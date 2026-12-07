import { homeFace, homeLastChange, homeStandings, type HomeStanding } from '@podpal/core';

import { routes } from '../../routes';
import { Avatar, Elo, Podium, Row } from '../../ui';

export interface HomeStandingsProps {
  standings: readonly HomeStanding[];
  className?: string;
}

/**
 * The podium: the top three with their Elo, the leader's last change under theirs, the rest of
 * the placed players as rows, and the way to the full leaderboard. Nothing until someone is
 * placed.
 *
 * The change is drawn for first place only, as the design has it: the kit's second and third
 * plinths are sized for a name and a figure, and level out when given a third line.
 */
export function HomeStandings({ standings, className }: HomeStandingsProps) {
  const { podium, rest } = homeStandings(standings);
  if (podium.length === 0) return null;

  return (
    <Podium
      className={className}
      places={podium.map((entry, index) => ({
        name: entry.player_name,
        src: homeFace(entry),
        value: entry.elo ?? '–',
        delta: index === 0 ? homeLastChange(entry.elo_change) : null,
        to: routes.player(entry.player_id),
      }))}
    >
      {rest.map((entry, index) => (
        <Row
          key={entry.player_id}
          rank={index + 4}
          leading={<Avatar name={entry.player_name} src={homeFace(entry)} size="s" decorative />}
          title={entry.player_name}
          trailing={<Elo value={entry.elo ?? '–'} size="s" />}
          to={routes.player(entry.player_id)}
        />
      ))}
      <Row plain title="Leaderboard" chevron to={routes.leaderboard()} />
    </Podium>
  );
}
