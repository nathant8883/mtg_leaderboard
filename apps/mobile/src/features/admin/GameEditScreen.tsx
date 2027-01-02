/**
 * Edit game, as its story: the date, pod and length; the seats, each a player and a deck of
 * their own or borrowed; and how it went. Save sends the whole story, so nothing it did not
 * touch is lost. `matchId` "new" records a new game.
 */
import {
  matchesCreateMatch,
  matchesDeleteMatch,
  matchesGetMatch,
  matchesUpdateMatch,
  type MatchResponse,
} from '@podpal/api-client';
import { matchesGetMatchQueryKey, podsGetPodMembersOptions } from '@podpal/api-client/query';
import {
  addDraftSeat,
  adminDateLabel,
  buildGameSave,
  draftReady,
  formatGameLength,
  gameDraftFrom,
  newGameDraft,
  removeDraftSeat,
  setDraftSeat,
  type GameDraft,
} from '@podpal/core';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { View } from 'react-native';

import { useAdminDecks, useAdminPlayers, useMyPods } from '@/features/admin/adminData';
import { DateSheet, dayString, LengthSheet, PodSheet } from '@/features/admin/GamePickers';
import { AddRow, DangerRow, LeadIcon, NavBar, SettingValue, TagChip } from '@/features/admin/parts';
import { holdDelete } from '@/features/admin/pendingDeletes';
import { SeatSheet, type SeatPerson } from '@/features/admin/SeatSheet';
import { StoryEditor } from '@/features/admin/StoryEditor';
import { apiErrorMessage } from '@/features/manage/apiError';
import { useAuth } from '@/lib/auth/AuthProvider';
import { makeStyles, useTheme } from '@/theme';
import { ArtThumb, avatarSrc, EmptyState, Group, LoadFailed, Loading, Row, Screen, Section, showToast, Text } from '@/ui';

function leave() {
  if (router.canGoBack()) router.back();
  else router.replace({ pathname: '/all-pods', params: { tab: 'games' } });
}

async function loadGame(matchId: string, signal: AbortSignal): Promise<MatchResponse | null> {
  const { data, error, response } = await matchesGetMatch({ path: { match_id: matchId }, signal });
  if (data) return data;
  if (response && (response.status === 404 || response.status === 422)) return null;
  throw error ?? new Error('Game did not load');
}

export function GameEditScreen({ matchId, podId }: { matchId: string; podId?: string }) {
  const styles = useStyles();
  const isNew = matchId === 'new';
  const { player } = useAuth();
  const game = useQuery({
    queryKey: matchesGetMatchQueryKey({ path: { match_id: matchId } }),
    queryFn: ({ signal }) => loadGame(matchId, signal),
    enabled: !isNew,
    // The editor starts from the game as it is now
    staleTime: 0,
  });

  if (isNew) return <GameEditor start={newGameDraft(dayString(new Date()), podId ?? player?.current_pod_id ?? null)} />;
  if (game.data) return <GameEditor key={game.data.id} start={gameDraftFrom(game.data)} />;
  return (
    <Screen header={<NavBar leading="close" onLeading={leave} title="Edit game" />}>
      {game.isPending ? (
        <Loading />
      ) : game.isError ? (
        <LoadFailed onRetry={() => void game.refetch()} />
      ) : (
        <EmptyState icon="dice" title="Game not found" style={styles.empty} />
      )}
    </Screen>
  );
}

type Picker = 'date' | 'pod' | 'length' | null;

function GameEditor({ start }: { start: GameDraft }) {
  const styles = useStyles();
  const { colors } = useTheme();
  const queryClient = useQueryClient();
  const [draft, setDraft] = useState(start);
  const [picker, setPicker] = useState<Picker>(null);
  const [seatIndex, setSeatIndex] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);

  const pods = useMyPods();
  const players = useAdminPlayers();
  const decks = useAdminDecks();

  const members = useQuery({ ...podsGetPodMembersOptions({ path: { pod_id: draft.pod_id ?? '' } }), enabled: !!draft.pod_id });

  // Who can sit at the table: the pod's members (everyone when they are not known), and anyone in the game who is not listed
  const people = useMemo<SeatPerson[]>(() => {
    const listed: SeatPerson[] = members.data
      ? members.data.map((one) => ({ id: one.player_id, name: one.player_name, photo: avatarSrc(one.custom_avatar, one.picture) }))
      : (players.data ?? []).map((one) => ({ id: one.id, name: one.name, photo: avatarSrc(one.custom_avatar, one.picture) }));
    const known = new Set(listed.map((one) => one.id));
    const others = draft.seats.filter((seat) => !known.has(seat.player_id)).map((seat) => ({ id: seat.player_id, name: seat.player_name, photo: [] }));
    return [...listed, ...others].sort((a, b) => a.name.localeCompare(b.name));
  }, [members.data, players.data, draft.seats]);

  const pod = (pods.data ?? []).find((one) => one.id === draft.pod_id);

  // A new game starts in the pod it was added from, or the current one; when I am not its admin, in the first of mine
  const mine = pods.data;
  const fallback = mine?.[0]?.id ?? null;
  if (!draft.id && mine && !mine.some((one) => one.id === draft.pod_id) && draft.pod_id !== fallback) {
    setDraft({ ...draft, pod_id: fallback });
  }
  const length = formatGameLength(draft.duration_seconds);
  const ready = draftReady(draft);

  const save = async () => {
    if (!ready || saving) return;
    setSaving(true);
    const body = buildGameSave(draft);
    try {
      if (draft.id) {
        await matchesUpdateMatch({ path: { match_id: draft.id }, body, throwOnError: true });
      } else {
        await matchesCreateMatch({ body, throwOnError: true });
      }
      showToast('Game saved');
      leave();
      void queryClient.invalidateQueries();
    } catch (problem) {
      showToast(apiErrorMessage(problem, "Couldn't save the game"));
      setSaving(false);
    }
  };

  const remove = () => {
    const id = draft.id;
    if (!id) return;
    leave();
    holdDelete('game', id, 'Game deleted', () => matchesDeleteMatch({ path: { match_id: id }, throwOnError: true }), "Couldn't delete the game");
  };

  const editingSeat = seatIndex != null && seatIndex < draft.seats.length ? draft.seats[seatIndex] : null;

  return (
    <Screen
      header={
        <NavBar
          leading="close"
          onLeading={leave}
          title={draft.id ? 'Edit game' : 'New game'}
          action="Save"
          onAction={() => void save()}
          actionDisabled={!ready}
          actionBusy={saving}
        />
      }
    >
      <Group style={styles.facts}>
        <Row leading={<LeadIcon name="calendar" />} title="Date" trailing={<SettingValue>{adminDateLabel(draft.match_date)}</SettingValue>} chevron onPress={() => setPicker('date')} />
        <Row leading={<LeadIcon name="users" />} title="Pod" trailing={<SettingValue>{pod?.name}</SettingValue>} chevron onPress={() => setPicker('pod')} />
        <Row leading={<LeadIcon name="timer" />} title="Length" trailing={<SettingValue>{length}</SettingValue>} chevron onPress={() => setPicker('length')} />
      </Group>

      <Section title="Seats" style={styles.section}>
        <Group>
          {draft.seats.map((seat, index) => (
            <Row
              key={seat.player_id}
              leading={
                <>
                  <Text style={styles.seatNumber}>{index + 1}</Text>
                  <ArtThumb src={seat.commander_image_url} />
                </>
              }
              chevron
              onPress={() => setSeatIndex(index)}
              accessibilityLabel={`Seat ${index + 1}, ${seat.player_name}, ${seat.deck_name}`}
            >
              <Text variant="title" numberOfLines={1}>
                {seat.player_name}
              </Text>
              <View style={styles.deckLine}>
                <Text variant="bodyS" color="textSecondary" numberOfLines={1} style={styles.shrink}>
                  {seat.deck_name}
                </Text>
                {seat.borrowed_from_player_name ? <TagChip>{`${seat.borrowed_from_player_name}'s`}</TagChip> : null}
              </View>
            </Row>
          ))}
          <AddRow
            onPress={() => setSeatIndex(draft.seats.length)}
            lead={
              <>
                <View style={styles.seatNumberSpace} />
                <LeadIcon name="plus" color={colors.accent} width={44} />
              </>
            }
          >
            Add player
          </AddRow>
        </Group>
      </Section>

      {draft.seats.length > 0 ? (
        <Section title="How it went" style={styles.section}>
          <StoryEditor draft={draft} onChange={setDraft} />
        </Section>
      ) : null}

      {draft.id ? (
        <DangerRow onPress={remove} style={styles.delete}>
          Delete game
        </DangerRow>
      ) : null}

      <DateSheet open={picker === 'date'} onClose={() => setPicker(null)} value={draft.match_date} onChange={(match_date) => setDraft({ ...draft, match_date })} />
      <PodSheet open={picker === 'pod'} onClose={() => setPicker(null)} pods={pods.data ?? []} value={draft.pod_id} onChange={(pod_id) => setDraft({ ...draft, pod_id })} />
      <LengthSheet
        open={picker === 'length'}
        onClose={() => setPicker(null)}
        seconds={draft.duration_seconds}
        onChange={(duration_seconds) => setDraft({ ...draft, duration_seconds })}
      />
      <SeatSheet
        index={seatIndex}
        seat={editingSeat}
        people={people}
        decks={decks.data ?? []}
        seated={draft.seats.map((seat) => seat.player_id)}
        onClose={() => setSeatIndex(null)}
        onDone={(seat) => {
          if (seatIndex == null) return;
          setDraft(seatIndex < draft.seats.length ? setDraftSeat(draft, seatIndex, seat) : addDraftSeat(draft, seat));
          setSeatIndex(null);
        }}
        onRemove={() => {
          if (seatIndex == null) return;
          setDraft(removeDraftSeat(draft, seatIndex));
          setSeatIndex(null);
        }}
      />
    </Screen>
  );
}

const useStyles = makeStyles(({ colors, space, type }) => ({
  empty: { marginTop: space[4] },
  facts: { marginTop: space[2] },
  section: { marginTop: 26 },
  seatNumber: { width: 18, textAlign: 'center', fontFamily: type.statS.fontFamily, fontSize: 13, lineHeight: 16, color: colors.textTertiary },
  seatNumberSpace: { width: 18 },
  deckLine: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  shrink: { flexShrink: 1 },
  delete: { marginTop: 30 },
}));
