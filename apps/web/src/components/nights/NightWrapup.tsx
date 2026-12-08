import { eloChangeLabel, wrapupHighlights } from '@podpal/core';

import { routes } from '../../routes';
import type { NightRsvp, Wrapup } from '../../services/api';
import { Avatar, Figures, Group, Row, Section } from '../../ui';

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

/** The night's headline panels: games, MVP, most knockouts, fastest win and the rest. */
export function NightHighlights({ wrapup }: { wrapup: Wrapup }) {
  return (
    <div className="nights-panels">
      {wrapupHighlights(wrapup).map((panel) => (
        <div key={panel.key} className="nights-panel">
          <span className="nights-panel__label">{panel.label}</span>
          <span className="nights-panel__value">{panel.value}</span>
          <span className="nights-panel__detail">{panel.detail}</span>
        </div>
      ))}
    </div>
  );
}

/** Each player's night: games, wins, knockouts and their Elo change across it. */
export function NightPlayers({ wrapup, rsvps, myId }: { wrapup: Wrapup; rsvps: readonly NightRsvp[]; myId?: string | null }) {
  const photos = new Map(rsvps.flatMap((rsvp) => (rsvp.player_id ? [[rsvp.player_id, rsvp.avatar] as const] : [])));
  return (
    <Section title="Players">
      <Group>
        {wrapup.players.map((player) => {
          const elo = eloChangeLabel(player.elo_change);
          return (
            <Row
              key={player.player_id}
              to={routes.player(player.player_id)}
              leading={<Avatar name={player.player_name} src={photos.get(player.player_id)} me={player.player_id === myId} decorative />}
              title={player.player_name}
              sub={[plural(player.games, 'game'), plural(player.wins, 'win'), plural(player.knockouts, 'knockout')].join(' · ')}
              value={elo ? `${elo} Elo` : undefined}
            />
          );
        })}
      </Group>
    </Section>
  );
}

/** Who said they were going against who played. */
export function NightTurnout({ wrapup }: { wrapup: Wrapup }) {
  const { going, played, no_shows: noShows, walk_ins: walkIns } = wrapup.turnout;
  return (
    <Section title="Turnout">
      <Figures
        columns={2}
        items={[
          { key: 'going', value: going, label: 'Said going' },
          { key: 'played', value: played, label: 'Played' },
        ]}
      />
      {noShows.length > 0 || walkIns.length > 0 ? (
        <Group className="mt-3">
          {noShows.length > 0 ? <Row plain wrap title="No-shows" sub={noShows.join(', ')} /> : null}
          {walkIns.length > 0 ? <Row plain wrap title="Walk-ins" sub={walkIns.join(', ')} /> : null}
        </Group>
      ) : null}
    </Section>
  );
}
