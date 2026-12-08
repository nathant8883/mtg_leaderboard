/**
 * A game night: when and where, who hosts, the player's own answer and everyone's, the Discord
 * post, the games played in it and, once it has games, the wrap-up. Any pod member edits,
 * ends or cancels it from the menu.
 */
import type { GameNightDetail, RsvpResponse } from '@podpal/api-client';
import { eventPlayerPhoto, nightWhen, RSVP_ANSWERS, RSVP_LABELS, rsvpGroups, type RsvpAnswer } from '@podpal/core';
import { router, Stack, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Linking, View } from 'react-native';

import { apiErrorMessage } from '@/features/manage/apiError';
import { NightWrapup } from '@/features/nights/NightWrapup';
import { NightMissingError, useNight, useNightMutations } from '@/features/nights/queries';
import { GameRow } from '@/features/stats/MatchCard';
import { usePullToRefresh } from '@/features/stats/usePullToRefresh';
import { useAuth } from '@/lib/auth/AuthProvider';
import { makeStyles, useTheme } from '@/theme';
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
  Screen,
  Section,
  Segmented,
  Sheet,
  SheetActions,
  showToast,
  Text,
  TopBar,
} from '@/ui';

/** The faces of the night's menu. */
type MenuFace = 'actions' | 'cancel';

function goBack() {
  if (router.canGoBack()) router.back();
  else router.replace('/events');
}

export function NightScreen({ nightId }: { nightId: string }) {
  const styles = useStyles();
  const query = useNight(nightId);
  const { refreshing, onRefresh } = usePullToRefresh([query]);
  // Coming back from a game, or to a page left open: look again
  const { refetch } = query;
  useFocusEffect(
    useCallback(() => {
      void refetch();
    }, [refetch]),
  );

  if (!query.data) {
    return (
      <>
        <Stack.Screen options={{ headerShown: false }} />
        <Screen>
          <TopBar onBack={goBack} />
          {query.isPending ? (
            <Loading />
          ) : query.error instanceof NightMissingError ? (
            <EmptyState icon="calendar" title="Night not found" style={styles.empty}>
              <Button size="s" onPress={() => router.replace('/events')}>
                Events
              </Button>
            </EmptyState>
          ) : (
            <EmptyState icon="calendar" title="Night didn't load" style={styles.empty}>
              <Button size="s" onPress={() => void query.refetch()}>
                Try again
              </Button>
            </EmptyState>
          )}
        </Screen>
      </>
    );
  }

  return (
    <>
      <Stack.Screen options={{ headerShown: false }} />
      <NightPage night={query.data} refreshing={refreshing} onRefresh={onRefresh} />
    </>
  );
}

function NightPage({ night, refreshing, onRefresh }: { night: GameNightDetail; refreshing: boolean; onRefresh: () => void }) {
  const styles = useStyles();
  const { colors } = useTheme();
  const { player } = useAuth();
  const myId = player?.id;
  const mutations = useNightMutations();
  const [menuOpen, setMenuOpen] = useState(false);
  const [menuFace, setMenuFace] = useState<MenuFace>('actions');
  const path = { night_id: night.id };
  const busy = mutations.cancel.isPending || mutations.end.isPending;

  const when = nightWhen(night);
  const groups = rsvpGroups(night.rsvps);
  const cancelled = night.status === 'cancelled';
  const ahead = night.status === 'upcoming' || night.status === 'live';
  const canEnd = night.status === 'live' || night.status === 'over';
  const photoOf = (playerId: string | null | undefined) =>
    playerId ? eventPlayerPhoto(night.rsvps.find((rsvp) => rsvp.player_id === playerId)?.avatar) : null;
  const answer: RsvpAnswer | '' = (mutations.rsvp.isPending ? mutations.rsvp.variables?.body.answer : night.my_rsvp) ?? '';

  const reply = (next: RsvpAnswer | '') => {
    if (!next || next === night.my_rsvp) return;
    mutations.rsvp.mutate({ path, body: { answer: next } }, { onError: (e) => showToast(apiErrorMessage(e, "Couldn't save your answer")) });
  };

  const end = () =>
    mutations.end.mutate(
      { path },
      {
        onSuccess: () => {
          setMenuOpen(false);
          showToast('Night ended');
        },
        onError: (e) => showToast(apiErrorMessage(e, "Couldn't end the night")),
      },
    );

  const cancel = () =>
    mutations.cancel.mutate(
      { path },
      {
        onSuccess: () => {
          setMenuOpen(false);
          showToast('Night cancelled');
        },
        onError: (e) => showToast(apiErrorMessage(e, "Couldn't cancel the night")),
      },
    );

  const edit = () => {
    setMenuOpen(false);
    router.push({ pathname: '/events/nights/[nightId]/edit', params: { nightId: night.id } });
  };

  const openMenu = () => {
    setMenuFace('actions');
    setMenuOpen(true);
  };

  const person = (rsvp: RsvpResponse, index: number) => (
    <Row
      key={rsvp.player_id ?? rsvp.discord_user_id ?? String(index)}
      href={rsvp.player_id ? { pathname: '/players/[playerId]', params: { playerId: rsvp.player_id } } : undefined}
      leading={<Avatar name={rsvp.display_name} src={eventPlayerPhoto(rsvp.avatar)} me={!!myId && rsvp.player_id === myId} decorative />}
      title={rsvp.display_name}
      minHeight={52}
    />
  );

  const today = new Date();
  const discordUrl = night.discord_url;

  return (
    <Screen refreshing={refreshing} onRefresh={onRefresh}>
      <TopBar onBack={goBack} actions={cancelled ? undefined : <IconButton icon="more" label="More" onPress={openMenu} />} />

      <Text variant="displayL" accessibilityRole="header">
        {night.title}
      </Text>
      {night.status === 'live' || cancelled ? (
        <View style={styles.tags}>
          {night.status === 'live' ? <Chip leading={<LiveDot label={null} />}>Live</Chip> : null}
          {cancelled ? <Chip>Cancelled</Chip> : null}
        </View>
      ) : null}

      <Group style={styles.info}>
        <Row leading={<Icon name="calendar" size={20} color={colors.textSecondary} />} title={`${when.day} · ${when.range}`} minHeight={52} />
        {night.location ? <Row leading={<Icon name="home" size={20} color={colors.textSecondary} />} title={night.location} minHeight={52} /> : null}
        {night.host_name ? (
          <Row
            leading={<Avatar name={night.host_name} src={photoOf(night.host_player_id)} size="s" me={!!myId && night.host_player_id === myId} decorative />}
            title={night.host_name}
            sub="Host"
            href={night.host_player_id ? { pathname: '/players/[playerId]', params: { playerId: night.host_player_id } } : undefined}
          />
        ) : null}
      </Group>

      {night.notes ? (
        <Text color="textSecondary" style={styles.notes}>
          {night.notes}
        </Text>
      ) : null}

      {discordUrl ? (
        <Button variant="secondary" icon="link" style={styles.discord} onPress={() => void Linking.openURL(discordUrl)}>
          Open in Discord
        </Button>
      ) : null}

      {ahead ? (
        <Segmented<RsvpAnswer | ''>
          style={styles.rsvp}
          label="Your answer"
          options={RSVP_ANSWERS.map((value) => ({ value, label: RSVP_LABELS[value], disabled: mutations.rsvp.isPending }))}
          value={answer}
          onChange={reply}
        />
      ) : null}

      {RSVP_ANSWERS.map((key) =>
        groups[key].length > 0 ? (
          <Section key={key} title={RSVP_LABELS[key]} aside={`${groups[key].length} ${groups[key].length === 1 ? 'player' : 'players'}`}>
            <Group>{groups[key].map(person)}</Group>
          </Section>
        ) : null,
      )}

      {night.wrapup ? <NightWrapup wrapup={night.wrapup} photoOf={photoOf} myId={myId} /> : null}

      {night.games.length > 0 ? (
        <Section title="Games">
          <Group>
            {night.games.map((game) => (
              <GameRow key={game.id} game={game} today={today} />
            ))}
          </Group>
        </Section>
      ) : null}

      <Sheet
        open={menuOpen}
        onClose={() => setMenuOpen(false)}
        label="Night"
        title={menuFace === 'cancel' ? `Cancel ${night.title}?` : undefined}
      >
        {menuFace === 'actions' ? (
          <Group plain>
            <Row flush plain leading={<Icon name="edit" size={20} />} title="Edit" onPress={edit} />
            {canEnd ? <Row flush plain leading={<Icon name="flag" size={20} />} title="End night" onPress={end} disabled={busy} /> : null}
            {night.status !== 'wrapped' ? (
              <Row flush plain leading={<Icon name="close" size={20} />} title="Cancel night" onPress={() => setMenuFace('cancel')} />
            ) : null}
          </Group>
        ) : (
          <SheetActions stacked>
            <Button variant="danger" block onPress={cancel} loading={mutations.cancel.isPending} disabled={busy}>
              Cancel night
            </Button>
            <Button variant="secondary" block onPress={() => setMenuOpen(false)} disabled={busy}>
              Keep night
            </Button>
          </SheetActions>
        )}
      </Sheet>
    </Screen>
  );
}

const useStyles = makeStyles(({ space }) => ({
  empty: { marginTop: space[4] },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: space[2], marginTop: space[2] },
  info: { marginTop: 18 },
  notes: { marginTop: space[4] },
  discord: { marginTop: space[4] },
  rsvp: { marginTop: space[6] },
}));
