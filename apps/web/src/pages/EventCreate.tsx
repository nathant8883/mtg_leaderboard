import { useCallback, useEffect, useRef, useState, type ChangeEvent } from 'react';
import { useNavigate } from 'react-router-dom';

import SetPicker from '../components/events/SetPicker';
import { useBack } from '../components/events/useBack';
import { usePod } from '../contexts/PodContext';
import { routes } from '../routes';
import { eventApi, podApi } from '../services/api';
import type { CreateEventRequest, DraftSet, PodMember } from '../services/api';
import { ArtThumb, Avatar, avatarSrc, Button, EmptyState, Field, Icon, Loading, Segmented, showToast, TextField, TopBar } from '../ui';
import { shrinkImage } from '../utils/shrinkImage';

type EventType = 'tournament' | 'draft';
type GameMode = 'commander' | 'limited';

const EVENT_TYPES: { value: EventType; label: string }[] = [
  { value: 'tournament', label: 'Tournament' },
  { value: 'draft', label: 'Draft' },
];
const GAME_MODES: { value: GameMode; label: string }[] = [
  { value: 'commander', label: 'Commander' },
  { value: 'limited', label: 'Limited' },
];

/** A tournament seats pods of four: 4, 8 or 12 players. A draft pairs players off: any even number from 4 to 12. */
const TOURNAMENT_SIZES = [4, 8, 12];

/** The size a tournament is heading for from the players picked so far. */
function tournamentTarget(selected: number): number {
  return TOURNAMENT_SIZES.find((size) => size >= selected) ?? TOURNAMENT_SIZES[TOURNAMENT_SIZES.length - 1];
}

const MIN_ROUNDS = 1;
const MAX_ROUNDS = 10;
const MAX_IMAGE_BYTES = 2 * 1024 * 1024;

/** A new event: its type, name, picture, rounds and who is in it. */
export function EventCreate() {
  const navigate = useNavigate();
  const { currentPod, loading: podLoading } = usePod();

  const [eventName, setEventName] = useState('');
  const [roundCount, setRoundCount] = useState<number | string>(4);
  const [customImage, setCustomImage] = useState<string | null>(null);
  const [selectedPlayerIds, setSelectedPlayerIds] = useState<Set<string>>(new Set());
  const [members, setMembers] = useState<PodMember[]>([]);
  const [loadingMembers, setLoadingMembers] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  // A draft's own choices
  const [eventType, setEventType] = useState<EventType>('tournament');
  const [gameMode, setGameMode] = useState<GameMode>('commander');
  const [selectedSets, setSelectedSets] = useState<DraftSet[]>([]);

  // Players already in a running event cannot be in another
  const [busyPlayerIds, setBusyPlayerIds] = useState<Set<string>>(new Set());
  const [busyPlayerEvents, setBusyPlayerEvents] = useState<Record<string, string>>({});
  const [loadingConstraints, setLoadingConstraints] = useState(true);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const podId = currentPod?.id;
  const back = useBack(routes.events());

  useEffect(() => {
    if (!podId) return;
    let stale = false;
    setLoadingMembers(true);
    podApi
      .getMembers(podId)
      .then((data) => {
        if (!stale) setMembers(data);
      })
      .catch((err) => {
        console.error('Error loading pod members:', err);
        if (!stale) showToast('Could not load the pod');
      })
      .finally(() => {
        if (!stale) setLoadingMembers(false);
      });
    return () => {
      stale = true;
    };
  }, [podId]);

  const refreshConstraints = useCallback(async () => {
    try {
      setLoadingConstraints(true);
      const data = await eventApi.getBusyPlayers();
      setBusyPlayerIds(new Set(data.busy_player_ids));
      setBusyPlayerEvents(data.busy_player_events);
    } catch (err) {
      // The server refuses a busy player anyway
      console.error('Error loading busy players:', err);
    } finally {
      setLoadingConstraints(false);
    }
  }, []);

  useEffect(() => {
    refreshConstraints();
  }, [refreshConstraints]);

  const handleImageUpload = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    // Event pictures fill the live view on a TV, so they keep more pixels than a face
    void shrinkImage(file, 1280).then((data) => {
      if (data) {
        setCustomImage(data);
        return;
      }
      // A file the browser can't draw is sent as it is, as before
      if (file.size > MAX_IMAGE_BYTES) {
        showToast('Image must be under 2MB');
        return;
      }
      const reader = new FileReader();
      reader.onload = (loaded) => setCustomImage(loaded.target?.result as string);
      reader.onerror = () => showToast('Could not read the image');
      reader.readAsDataURL(file);
    });
  };

  const removeImage = () => {
    setCustomImage(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const togglePlayer = (playerId: string) => {
    if (busyPlayerIds.has(playerId)) return;
    setSelectedPlayerIds((previous) => {
      const next = new Set(previous);
      if (next.has(playerId)) next.delete(playerId);
      else next.add(playerId);
      return next;
    });
  };

  const selectAll = () => {
    setSelectedPlayerIds(new Set(members.filter((member) => !busyPlayerIds.has(member.player_id)).map((member) => member.player_id)));
  };

  const draft = eventType === 'draft';
  const selectedCount = selectedPlayerIds.size;
  const validPlayerCount = draft ? selectedCount >= 4 && selectedCount <= 12 && selectedCount % 2 === 0 : TOURNAMENT_SIZES.includes(selectedCount);
  const targetCount = draft ? (selectedCount % 2 === 0 ? selectedCount : selectedCount + 1) : tournamentTarget(selectedCount);
  const validName = eventName.trim().length > 0;
  const validRounds = Number(roundCount) >= MIN_ROUNDS && Number(roundCount) <= MAX_ROUNDS;
  const canSubmit = validName && validPlayerCount && validRounds && !submitting && !loadingConstraints;

  const handleSubmit = async () => {
    if (!canSubmit || !podId) return;
    try {
      setSubmitting(true);
      const request: CreateEventRequest = {
        name: eventName.trim(),
        pod_id: podId,
        player_ids: Array.from(selectedPlayerIds),
        round_count: Number(roundCount),
        custom_image: customImage || undefined,
        event_type: eventType,
        game_mode: draft ? gameMode : undefined,
        set_codes: draft ? selectedSets.map((set) => set.code) : undefined,
      };
      const created = await eventApi.create(request);
      showToast('Event created');
      navigate(routes.event(created.id), { replace: true });
    } catch (err) {
      console.error('Error creating event:', err);
      const response = (err as { response?: { status?: number; data?: { detail?: unknown } } } | null)?.response;
      const detail = response?.data?.detail;
      const message = typeof detail === 'string' ? detail : (detail as { message?: string } | null)?.message;
      if (response?.status === 409) {
        // Someone became busy since the list loaded: show it
        refreshConstraints();
        showToast(message || 'Some players are in another event');
      } else {
        showToast(message || 'Could not create the event');
      }
    } finally {
      setSubmitting(false);
    }
  };

  if (!currentPod && podLoading) {
    return (
      <>
        <TopBar title="New event" onBack={back} />
        <Loading />
      </>
    );
  }

  if (!currentPod) {
    return (
      <>
        <TopBar title="New event" onBack={back} />
        <EmptyState className="mt-4" icon="users" title="No pod yet">
          <Button size="s" to={routes.pod()}>
            Pods
          </Button>
        </EmptyState>
      </>
    );
  }

  return (
    <>
      <TopBar title="New event" onBack={back} />

      <div className="games-create">
        <Field label="Type">
          <Segmented options={EVENT_TYPES} value={eventType} onChange={setEventType} label="Type" />
        </Field>

        {draft && (
          <Field label="Game mode">
            <Segmented options={GAME_MODES} value={gameMode} onChange={setGameMode} label="Game mode" />
          </Field>
        )}

        {draft && (
          <Field label="Sets">
            <SetPicker selectedSets={selectedSets} onChange={setSelectedSets} />
          </Field>
        )}

        <TextField
          label="Name"
          value={eventName}
          onChange={(event) => setEventName(event.target.value)}
          placeholder="Friday Night Commander"
          maxLength={100}
        />

        <Field label="Picture">
          {customImage ? (
            <div className="games-create__picture">
              <ArtThumb src={customImage} width={64} />
              <Button variant="secondary" size="s" onClick={() => fileInputRef.current?.click()}>
                Change
              </Button>
              <Button variant="danger" size="s" onClick={removeImage}>
                Remove
              </Button>
            </div>
          ) : (
            <Button variant="secondary" icon="plus" block onClick={() => fileInputRef.current?.click()}>
              Add picture
            </Button>
          )}
          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/jpg,image/png,image/gif,image/webp"
            onChange={handleImageUpload}
            className="hidden"
            aria-label="Picture"
          />
        </Field>

        <TextField
          label="Rounds"
          type="number"
          inputMode="numeric"
          className="w-24"
          min={MIN_ROUNDS}
          max={MAX_ROUNDS}
          value={roundCount}
          onChange={(event) => {
            const raw = event.target.value;
            if (raw === '') {
              setRoundCount('');
            } else {
              const value = parseInt(raw, 10);
              if (!Number.isNaN(value)) setRoundCount(value);
            }
          }}
          onBlur={() => {
            const value = typeof roundCount === 'number' ? roundCount : parseInt(String(roundCount), 10);
            setRoundCount(Math.max(MIN_ROUNDS, Math.min(MAX_ROUNDS, Number.isNaN(value) ? 4 : value)));
          }}
          onFocus={(event) => event.target.select()}
          error={validRounds ? undefined : `${MIN_ROUNDS} to ${MAX_ROUNDS} rounds`}
        />

        <Field
          label={
            <span className="games-create__count">
              Players
              <span className={validPlayerCount ? 'games-create__tally games-create__tally--ok' : 'games-create__tally'}>
                {validPlayerCount ? <Icon name="check" size={14} /> : null}
                {selectedCount} of {targetCount}
              </span>
            </span>
          }
          error={selectedCount > 0 && !validPlayerCount ? (draft ? 'An even number of players, 4 to 12' : '4, 8 or 12 players') : undefined}
        >
          {loadingMembers ? (
            <Loading />
          ) : members.length === 0 ? (
            <EmptyState icon="users" title="Nobody in this pod yet">
              <Button size="s" to={routes.pod()}>
                Pod
              </Button>
            </EmptyState>
          ) : (
            <div className="games-create__players">
              <div className="games-create__quick">
                <Button variant="secondary" size="s" onClick={selectAll}>
                  Select all
                </Button>
                {selectedCount > 0 && (
                  <Button variant="secondary" size="s" onClick={() => setSelectedPlayerIds(new Set())}>
                    Clear
                  </Button>
                )}
              </div>
              <div className="games-pick">
                {members.map((member) => {
                  const selected = selectedPlayerIds.has(member.player_id);
                  const busy = busyPlayerIds.has(member.player_id);
                  return (
                    <button
                      key={member.player_id}
                      type="button"
                      className={selected && !busy ? 'games-pick__player games-pick__player--on' : 'games-pick__player'}
                      aria-pressed={selected && !busy}
                      disabled={busy}
                      onClick={() => togglePlayer(member.player_id)}
                    >
                      <Avatar name={member.player_name} src={avatarSrc(member.custom_avatar, member.picture)} size="s" decorative />
                      <span className="games-pick__who">
                        <span className="games-pick__name">{member.player_name}</span>
                        {busy ? <span className="games-pick__busy">{busyPlayerEvents[member.player_id] ?? 'In an event'}</span> : null}
                      </span>
                      {selected && !busy ? <Icon name="check" size={18} className="games-pick__check" /> : null}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </Field>

        <Button block onClick={handleSubmit} disabled={!canSubmit}>
          Create event
        </Button>
      </div>
    </>
  );
}
