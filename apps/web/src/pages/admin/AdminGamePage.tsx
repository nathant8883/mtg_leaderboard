import {
  addDraftSeat,
  adminDateLabel,
  buildGameSave,
  draftReady,
  formatGameLength,
  gameDraftFrom,
  lengthParts,
  lengthSeconds,
  newGameDraft,
  removeDraftSeat,
  setDraftSeat,
  toLocalDateString,
  type AdminGame,
  type GameDraft,
} from '@podpal/core';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';

import { useBack } from '../../components/events/useBack';
import { apiDetail, apiStatus } from '../../components/home/apiDetail';
import { usePod } from '../../contexts/PodContext';
import { routes } from '../../routes';
import { matchApi } from '../../services/api';
import { ArtThumb, avatarSrc, Button, EmptyState, Group, Icon, IconButton, LoadFailed, Loading, Row, Section, Sheet, showToast, TextField } from '../../ui';
import { AdminSeatSheet, type SeatCandidate } from './AdminSeatSheet';
import { AdminStoryEditor } from './AdminStoryEditor';
import { useAdmin } from './adminStore';
import { AdminNavbar, PodAvatar } from './parts';

/** Which seat the sheet is open on: an index, or a new seat. */
type SeatAt = { index: number } | { index: null };

/**
 * A game edited as its story: date, pod and length; the seats, each a player and a deck (their
 * own or borrowed); who went first, the knockouts in order with who did it or Scooped, and the
 * last one standing, who wins. Save always sends the whole story.
 */
export function AdminGamePage() {
  const { matchId } = useParams<{ matchId: string }>();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const close = useBack(routes.allPods('games'));
  const { currentPod } = usePod();
  const { data, reload, remove } = useAdmin(['pods', 'members', 'decks', 'players']);
  const [draft, setDraft] = useState<GameDraft | null>(() => (matchId ? null : newGameDraft(toLocalDateString(), null)));
  const [problem, setProblem] = useState<'missing' | 'failed' | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [saving, setSaving] = useState(false);
  const [seatAt, setSeatAt] = useState<SeatAt | null>(null);
  const [pickingPod, setPickingPod] = useState(false);
  const [pickingLength, setPickingLength] = useState(false);
  const dateInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!matchId) return;
    let stale = false;
    setProblem(null);
    matchApi
      .getById(matchId)
      .then((game) => {
        if (!stale) setDraft(gameDraftFrom(game as unknown as AdminGame));
      })
      .catch((error) => {
        console.error('Error loading the game:', error);
        if (!stale) setProblem([404, 422].includes(apiStatus(error) ?? 0) ? 'missing' : 'failed');
      });
    return () => {
      stale = true;
    };
  }, [matchId, attempt]);

  // A new game is played in the pod it was started from, else the current one (or, when I am not its admin, the first of mine) unless another is picked
  const mine = data.pods;
  const wantedPod = params.get('pod') ?? currentPod?.id;
  const podForNew = mine ? (mine.find((one) => one.id === wantedPod) ?? mine[0])?.id ?? null : null;
  useEffect(() => {
    if (!matchId && podForNew) setDraft((now) => (now && !now.id && !now.pod_id ? { ...now, pod_id: podForNew } : now));
  }, [matchId, podForNew]);

  const pod = (data.pods ?? []).find((one) => one.id === draft?.pod_id) ?? (currentPod?.id === draft?.pod_id ? currentPod : null);

  // The faces on the seat sheet: the pod's members, or everyone when the pod's are not known
  const candidates = useMemo<SeatCandidate[]>(() => {
    const members = draft?.pod_id ? data.members?.[draft.pod_id] : undefined;
    const people: SeatCandidate[] = members
      ? members.map((member) => ({ id: member.player_id, name: member.player_name, src: avatarSrc(member.custom_avatar, member.picture) }))
      : (data.players ?? []).flatMap((player) => (player.id ? [{ id: player.id, name: player.name, src: avatarSrc(player.custom_avatar, player.picture) }] : []));
    for (const seat of draft?.seats ?? []) {
      if (!people.some((one) => one.id === seat.player_id)) people.push({ id: seat.player_id, name: seat.player_name, src: null });
    }
    return people.sort((a, b) => a.name.localeCompare(b.name));
  }, [data.members, data.players, draft?.pod_id, draft?.seats]);

  const save = async () => {
    if (!draft || !draftReady(draft) || saving) return;
    const body = buildGameSave(draft);
    setSaving(true);
    try {
      if (draft.id) {
        await matchApi.update(draft.id, body);
      } else {
        await matchApi.create(body);
      }
      reload(['games', 'counts', 'totals']);
      window.dispatchEvent(new CustomEvent('refreshMatches'));
      showToast('Game saved');
      close();
    } catch (error) {
      console.error('Error saving the game:', error);
      showToast(apiDetail(error) ?? "Couldn't save the game");
      setSaving(false);
    }
  };

  const deleteGame = () => {
    const id = draft?.id;
    if (!id) return;
    remove('game', id, () => matchApi.delete(id));
    if (params.get('from') === 'match') navigate(draft.pod_id ? routes.pod(draft.pod_id, 'games') : routes.home(), { replace: true });
    else close();
  };

  const pickDate = () => {
    const input = dateInput.current;
    if (!input) return;
    try {
      input.showPicker();
    } catch {
      input.focus();
      input.click();
    }
  };

  const title = matchId ? 'Edit game' : 'New game';
  const navbar = (
    <AdminNavbar
      leading={<IconButton icon="close" label="Close" variant="plain" onClick={close} />}
      title={title}
      action={
        draft ? (
          <Button size="s" onClick={save} disabled={saving || !draftReady(draft)}>
            Save
          </Button>
        ) : undefined
      }
    />
  );

  if (!draft) {
    return (
      <>
        {navbar}
        {problem === 'missing' ? (
          <EmptyState className="mt-4" icon="dice" title="Game not found" />
        ) : problem === 'failed' ? (
          <LoadFailed className="mt-10" onRetry={() => setAttempt((count) => count + 1)} />
        ) : (
          <Loading className="mt-10" />
        )}
      </>
    );
  }

  const seatTitle = seatAt ? `Seat ${(seatAt.index ?? draft.seats.length) + 1}` : '';
  const seatNow = seatAt && seatAt.index !== null ? (draft.seats[seatAt.index] ?? null) : null;

  return (
    <>
      {navbar}

      <Group className="mt-2">
        <Row
          className="admin-setting"
          leading={<Icon name="calendar" size={20} className="admin-lead" />}
          title="Date"
          value={adminDateLabel(draft.match_date)}
          chevron
          onClick={pickDate}
        />
        <Row
          className="admin-setting"
          leading={<Icon name="users" size={20} className="admin-lead" />}
          title="Pod"
          value={pod?.name}
          chevron
          onClick={() => setPickingPod(true)}
        />
        <Row
          className="admin-setting"
          leading={<Icon name="timer" size={20} className="admin-lead" />}
          title="Length"
          value={formatGameLength(draft.duration_seconds)}
          chevron
          onClick={() => setPickingLength(true)}
        />
      </Group>
      <input
        ref={dateInput}
        className="admin-hidden-input"
        type="date"
        aria-label="Date"
        tabIndex={-1}
        value={draft.match_date}
        onChange={(event) => event.target.value && setDraft({ ...draft, match_date: event.target.value })}
      />

      <Section title="Seats" className="admin-section">
        <Group>
          {draft.seats.map((seat, index) => (
            <Row
              key={seat.player_id}
              leading={
                <>
                  <span className="admin-seat-n">{index + 1}</span>
                  <ArtThumb src={seat.commander_image_url} />
                </>
              }
              title={seat.player_name}
              sub={
                <>
                  {seat.deck_name}
                  {seat.borrowed_from_player_name ? <span className="admin-tag">{seat.borrowed_from_player_name}'s</span> : null}
                </>
              }
              chevron
              onClick={() => setSeatAt({ index })}
            />
          ))}
          <Row
            className="admin-add"
            leading={
              <>
                <span className="admin-seat-n" />
                <span className="admin-add__icon">
                  <Icon name="plus" size={22} />
                </span>
              </>
            }
            title="Add player"
            onClick={() => setSeatAt({ index: null })}
          />
        </Group>
      </Section>

      {draft.seats.length > 0 && (
        <Section title="How it went" className="admin-section">
          <AdminStoryEditor draft={draft} onChange={setDraft} />
        </Section>
      )}

      {draft.id && (
        <button type="button" className="admin-danger mt-[30px]" onClick={deleteGame}>
          Delete game
        </button>
      )}

      <AdminSeatSheet
        open={seatAt != null}
        title={seatTitle}
        seat={seatNow}
        candidates={seatAt?.index === null ? candidates.filter((one) => !draft.seats.some((seat) => seat.player_id === one.id)) : candidates}
        decks={data.decks ?? []}
        onClose={() => setSeatAt(null)}
        onDone={(seat) => {
          if (!seatAt) return;
          setDraft((now) => (now ? (seatAt.index === null ? addDraftSeat(now, seat) : setDraftSeat(now, seatAt.index, seat)) : now));
        }}
        onRemove={seatAt?.index != null ? () => setDraft((now) => (now ? removeDraftSeat(now, seatAt.index!) : now)) : undefined}
      />

      <Sheet open={pickingPod} onClose={() => setPickingPod(false)} title="Pod">
        {(data.pods ?? []).map((one) => (
          <Row
            key={one.id}
            flush
            leading={<PodAvatar name={one.name} src={one.custom_image} size="s" />}
            title={one.name}
            trailing={one.id === draft.pod_id ? <Icon name="check" size={22} className="admin-ok" /> : undefined}
            onClick={() => {
              setDraft({ ...draft, pod_id: one.id ?? null });
              setPickingPod(false);
            }}
          />
        ))}
      </Sheet>

      <LengthSheet
        open={pickingLength}
        seconds={draft.duration_seconds}
        onClose={() => setPickingLength(false)}
        onDone={(duration_seconds) => setDraft({ ...draft, duration_seconds })}
      />
    </>
  );
}

interface LengthSheetProps {
  open: boolean;
  seconds: number | null;
  onClose: () => void;
  onDone: (seconds: number | null) => void;
}

/** The game's length in hours and minutes. */
function LengthSheet({ open, seconds, onClose, onDone }: LengthSheetProps) {
  const start = lengthParts(seconds);
  const startHours = seconds ? String(start.hours) : '';
  const startMinutes = seconds ? String(start.minutes) : '';
  const [h, setH] = useState(startHours);
  const [m, setM] = useState(startMinutes);
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setH(startHours);
      setM(startMinutes);
    }
  }
  const done = () => {
    // Left as it was, the length keeps its seconds
    const unchanged = h === startHours && m === startMinutes;
    onDone(unchanged ? seconds : lengthSeconds(Number(h) || 0, Number(m) || 0));
    onClose();
  };
  return (
    <Sheet open={open} onClose={onClose} label="Length">
      <form
        onSubmit={(event) => {
          event.preventDefault();
          done();
        }}
      >
        <div className="admin-sheet-head">
          <h2 className="admin-sheet-head__title">Length</h2>
          <Button size="s" type="submit">
            Done
          </Button>
        </div>
        <div className="admin-length">
          <TextField label="Hours" type="number" inputMode="numeric" min={0} value={h} onChange={(event) => setH(event.target.value)} />
          <TextField label="Minutes" type="number" inputMode="numeric" min={0} value={m} onChange={(event) => setM(event.target.value)} />
        </div>
      </form>
    </Sheet>
  );
}
