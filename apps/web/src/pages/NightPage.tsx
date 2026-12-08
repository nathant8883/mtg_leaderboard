import { isAhead, nightWhen, RSVP_ANSWERS, RSVP_LABELS, rsvpGroups, type RsvpAnswer } from '@podpal/core';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';

import { useBack } from '../components/events/useBack';
import { GameRow } from '../components/GameRows';
import { apiDetail, apiStatus } from '../components/home/apiDetail';
import { NightHighlights, NightPlayers, NightTurnout } from '../components/nights/NightWrapup';
import { useAuth } from '../contexts/AuthContext';
import { routes } from '../routes';
import { gameNightApi, type GameNightDetail, type NightRsvp } from '../services/api';
import {
  Avatar,
  Button,
  Chip,
  EmptyState,
  Group,
  Icon,
  IconButton,
  LiveDot,
  Loading,
  Row,
  Section,
  Segmented,
  Sheet,
  SheetActions,
  showToast,
  TopBar,
} from '../ui';

type Busy = 'rsvp' | 'cancel' | 'end' | null;
type MenuFace = 'actions' | 'cancel';

/**
 * A game night: when and where, who hosts, my answer, who is coming, the games played and,
 * once there are games, the wrap-up. Edit, Cancel night and End night are in the menu.
 */
export function NightPage() {
  const { nightId } = useParams<{ nightId: string }>();
  const { currentPlayer } = useAuth();
  const back = useBack(routes.events());
  const myId = currentPlayer?.id;

  const [night, setNight] = useState<GameNightDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [missing, setMissing] = useState(false);
  const [busy, setBusy] = useState<Busy>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [menuFace, setMenuFace] = useState<MenuFace>('actions');

  const load = useCallback(async () => {
    if (!nightId) return;
    try {
      setNight(await gameNightApi.getById(nightId));
      setError(null);
    } catch (err) {
      console.error('Error loading the night:', err);
      const status = apiStatus(err);
      setMissing(status === 404 || status === 422);
      setError(apiDetail(err) ?? "Night didn't load");
    }
  }, [nightId]);

  useEffect(() => {
    setNight(null);
    setError(null);
    load();
  }, [load]);

  const today = useMemo(() => new Date(), []);

  if (error && !night) {
    return (
      <>
        <TopBar onBack={back} />
        <EmptyState className="mt-4" icon="calendar" title={missing ? 'Night not found' : error}>
          {missing ? (
            <Button size="s" to={routes.events()}>
              Events
            </Button>
          ) : (
            <Button size="s" onClick={load}>
              Try again
            </Button>
          )}
        </EmptyState>
      </>
    );
  }

  if (!night) {
    return (
      <>
        <TopBar onBack={back} />
        <Loading />
      </>
    );
  }

  const when = nightWhen(night, today);
  const ahead = isAhead(night);
  const groups = rsvpGroups(night.rsvps);
  const cancelled = night.status === 'cancelled';
  const canEnd = night.status === 'live' || night.status === 'over';
  const canCancel = !cancelled && night.status !== 'wrapped';
  const hostPhoto = night.rsvps.find((rsvp) => rsvp.player_id != null && rsvp.player_id === night.host_player_id)?.avatar;

  const act = async (kind: Exclude<Busy, null>, work: () => Promise<GameNightDetail>, done: string | null, failed: string) => {
    setBusy(kind);
    try {
      setNight(await work());
      setMenuOpen(false);
      if (done) showToast(done);
    } catch (err) {
      console.error(`Error (${kind}):`, err);
      showToast(apiDetail(err) ?? failed);
    } finally {
      setBusy(null);
    }
  };

  const answer = (value: RsvpAnswer | '') => {
    if (!value || value === night.my_rsvp) return;
    act('rsvp', () => gameNightApi.rsvp(night.id, value), null, "Couldn't save your answer");
  };

  const openMenu = () => {
    setMenuFace('actions');
    setMenuOpen(true);
  };

  const person = (rsvp: NightRsvp) => (
    <Row
      key={rsvp.player_id ?? rsvp.discord_user_id ?? rsvp.display_name}
      to={rsvp.player_id ? routes.player(rsvp.player_id) : undefined}
      leading={<Avatar name={rsvp.display_name} src={rsvp.avatar} me={rsvp.player_id != null && rsvp.player_id === myId} decorative />}
      title={rsvp.display_name}
    />
  );

  return (
    <>
      <TopBar onBack={back} actions={cancelled ? undefined : <IconButton icon="more" label="More" onClick={openMenu} />} />

      <div className="games-event-head">
        <h1 className="games-event-title">{night.title}</h1>
        {night.status === 'live' ? <LiveDot /> : null}
      </div>
      {cancelled ? (
        <div className="games-event-tags">
          <Chip>Cancelled</Chip>
        </div>
      ) : null}

      <Group className="mt-4">
        <Row plain leading={<Icon name="calendar" size={20} />} title={when.day} sub={when.range} />
        {night.location ? <Row plain wrap leading={<Icon name="home" size={20} />} title={night.location} /> : null}
        {night.host_name ? (
          <Row
            plain
            to={night.host_player_id ? routes.player(night.host_player_id) : undefined}
            leading={<Avatar name={night.host_name} src={hostPhoto} size="s" decorative />}
            title={night.host_name}
            sub="Host"
          />
        ) : null}
      </Group>

      {night.notes ? <p className="nights-notes">{night.notes}</p> : null}

      {ahead ? (
        <Segmented<RsvpAnswer | ''>
          className="mt-4"
          label="Your answer"
          options={RSVP_ANSWERS.map((value) => ({ value, label: RSVP_LABELS[value], disabled: busy === 'rsvp' }))}
          value={night.my_rsvp ?? ''}
          onChange={answer}
        />
      ) : null}

      {night.discord_url ? (
        <Button className="mt-3" variant="secondary" block icon="link" href={night.discord_url} target="_blank" rel="noreferrer">
          Open in Discord
        </Button>
      ) : null}

      {night.wrapup ? (
        <>
          <NightHighlights wrapup={night.wrapup} />
          <NightPlayers wrapup={night.wrapup} rsvps={night.rsvps} myId={myId} />
        </>
      ) : null}

      {night.games.length > 0 ? (
        <Section title="Games">
          <Group>
            {night.games.map((game) => (
              <GameRow key={game.id} game={game} today={today} />
            ))}
          </Group>
        </Section>
      ) : null}

      {night.status === 'wrapped' && night.wrapup ? (
        <NightTurnout wrapup={night.wrapup} />
      ) : (
        RSVP_ANSWERS.map((value) =>
          groups[value].length > 0 ? (
            <Section key={value} title={`${groups[value].length} ${RSVP_LABELS[value].toLowerCase()}`}>
              <Group>{groups[value].map(person)}</Group>
            </Section>
          ) : null,
        )
      )}

      <Sheet open={menuOpen} onClose={() => setMenuOpen(false)} label="Night" title={menuFace === 'cancel' ? `Cancel ${night.title}?` : undefined}>
        {menuFace === 'actions' ? (
          <>
            <Row className="pl-0" plain leading={<Icon name="edit" size={20} />} title="Edit" to={routes.nightEdit(night.id)} />
            {canEnd ? (
              <Row
                className="pl-0"
                plain
                leading={<Icon name="flag" size={20} />}
                title="End night"
                disabled={busy !== null}
                onClick={() => act('end', () => gameNightApi.end(night.id), 'Night ended', "Couldn't end the night")}
              />
            ) : null}
            {canCancel ? (
              <Row className="pl-0" plain leading={<Icon name="stop" size={20} />} title="Cancel night" onClick={() => setMenuFace('cancel')} />
            ) : null}
          </>
        ) : (
          <SheetActions>
            <Button variant="secondary" onClick={() => setMenuOpen(false)} disabled={busy !== null}>
              Keep night
            </Button>
            <Button
              variant="danger"
              disabled={busy !== null}
              onClick={() => act('cancel', () => gameNightApi.cancel(night.id), 'Night cancelled', "Couldn't cancel the night")}
            >
              Cancel night
            </Button>
          </SheetActions>
        )}
      </Sheet>
    </>
  );
}
