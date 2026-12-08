import {
  DEFAULT_NIGHT_TITLE,
  defaultNightTimes,
  lengthLabel,
  NIGHT_LENGTHS,
  nightFormTimes,
  nightTimesToApi,
  type NightFormTimes,
} from '@podpal/core';
import { useEffect, useId, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { useBack } from '../components/events/useBack';
import { apiDetail, apiStatus } from '../components/home/apiDetail';
import { useAuth } from '../contexts/AuthContext';
import { usePod } from '../contexts/PodContext';
import { routes } from '../routes';
import { gameNightApi, podApi, type GameNightDetail, type PodMember, type UpdateNightRequest } from '../services/api';
import { Button, EmptyState, Field, Loading, Segmented, Select, showToast, Textarea, TextField, TopBar } from '../ui';

interface Form extends NightFormTimes {
  title: string;
  location: string;
  notes: string;
  hostId: string;
}

function formOf(night: GameNightDetail): Form {
  return {
    ...nightFormTimes(night),
    title: night.title,
    location: night.location ?? '',
    notes: night.notes ?? '',
    hostId: night.host_player_id ?? '',
  };
}

/** A new game night, or one being edited: title, date, start, length, where, notes and host. */
export function NightEdit() {
  const { nightId } = useParams<{ nightId: string }>();
  const navigate = useNavigate();
  const { currentPlayer } = useAuth();
  const { currentPod, loading: podLoading } = usePod();
  const notesId = useId();
  const hostId = useId();
  const editing = Boolean(nightId);
  const back = useBack(nightId ? routes.night(nightId) : routes.events());

  const [night, setNight] = useState<GameNightDetail | null>(null);
  const [form, setForm] = useState<Form | null>(null);
  const [members, setMembers] = useState<PodMember[]>([]);
  const [failed, setFailed] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // The night's own pod when editing; the current pod for a new one
  const podId = editing ? night?.pod_id : currentPod?.id;

  // A new night starts at the next 6 PM, hosted by me
  useEffect(() => {
    if (editing || form || !currentPlayer) return;
    setForm({ ...defaultNightTimes(), title: DEFAULT_NIGHT_TITLE, location: '', notes: '', hostId: currentPlayer.id });
  }, [editing, form, currentPlayer]);

  useEffect(() => {
    if (!nightId) return;
    let stale = false;
    gameNightApi
      .getById(nightId)
      .then((answer) => {
        if (stale) return;
        setNight(answer);
        setForm(formOf(answer));
      })
      .catch((err) => {
        console.error('Error loading the night:', err);
        if (!stale) setFailed(apiStatus(err) === 404 ? 'Night not found' : "Night didn't load");
      });
    return () => {
      stale = true;
    };
  }, [nightId]);

  useEffect(() => {
    if (!podId) return;
    let stale = false;
    podApi
      .getMembers(podId)
      .then((answer) => {
        if (!stale) setMembers(answer);
      })
      .catch((err) => console.error('Error loading pod members:', err));
    return () => {
      stale = true;
    };
  }, [podId]);

  const title = editing ? 'Edit night' : 'New game night';

  if (failed) {
    return (
      <>
        <TopBar title={title} onBack={back} />
        <EmptyState className="mt-4" icon="calendar" title={failed}>
          <Button size="s" to={routes.events()}>
            Events
          </Button>
        </EmptyState>
      </>
    );
  }

  if (!editing && !currentPod && !podLoading) {
    return (
      <>
        <TopBar title={title} onBack={back} />
        <EmptyState className="mt-4" icon="users" title="No pod yet">
          <Button size="s" to={routes.pod()}>
            Pods
          </Button>
        </EmptyState>
      </>
    );
  }

  if (!form || !podId) {
    return (
      <>
        <TopBar title={title} onBack={back} />
        <Loading />
      </>
    );
  }

  const set = <K extends keyof Form>(key: K, value: Form[K]) => setForm((previous) => (previous ? { ...previous, [key]: value } : previous));
  const times = nightTimesToApi(form);
  const canSave = Boolean(times) && form.title.trim().length > 0 && !saving;

  // An edited night keeps a length the list doesn't have (one that ended early)
  const lengths = NIGHT_LENGTHS.includes(form.lengthMinutes) ? NIGHT_LENGTHS : [...NIGHT_LENGTHS, form.lengthMinutes].sort((a, b) => a - b);

  // The host list is the pod; a host who has since left still shows on an edited night
  const hosts = members.map((member) => ({ id: member.player_id, name: member.player_name }));
  if (form.hostId && !hosts.some((host) => host.id === form.hostId)) {
    hosts.unshift({ id: form.hostId, name: night?.host_name ?? (form.hostId === currentPlayer?.id ? currentPlayer.name : '') });
  }

  const save = async () => {
    if (!canSave || !times) return;
    setSaving(true);
    try {
      if (night) {
        const before = formOf(night);
        const changes: UpdateNightRequest = {};
        if (form.title.trim() !== before.title) changes.title = form.title.trim();
        // Times untouched are not sent: a night ended early keeps its end to the second
        if (form.date !== before.date || form.time !== before.time || form.lengthMinutes !== before.lengthMinutes) {
          changes.starts_at = times.starts_at;
          changes.ends_at = times.ends_at;
        }
        if (form.location.trim() !== before.location) changes.location = form.location.trim();
        if (form.notes.trim() !== before.notes) changes.notes = form.notes.trim();
        if (form.hostId && form.hostId !== before.hostId) changes.host_player_id = form.hostId;
        await gameNightApi.update(night.id, changes);
        showToast('Night saved');
        navigate(routes.night(night.id), { replace: true });
      } else {
        const created = await gameNightApi.create({
          pod_id: podId,
          title: form.title.trim(),
          ...times,
          location: form.location.trim() || null,
          notes: form.notes.trim() || null,
          host_player_id: form.hostId || null,
        });
        showToast('Night created');
        navigate(routes.night(created.id), { replace: true });
      }
    } catch (err) {
      console.error('Error saving the night:', err);
      showToast(apiDetail(err) ?? (night ? "Couldn't save the night" : "Couldn't create the night"));
      setSaving(false);
    }
  };

  return (
    <>
      <TopBar title={title} onBack={back} />

      <div className="games-create">
        <TextField label="Title" value={form.title} onChange={(event) => set('title', event.target.value)} maxLength={100} />

        <div className="nights-form__when">
          <TextField label="Date" type="date" value={form.date} onChange={(event) => set('date', event.target.value)} />
          <TextField label="Start" type="time" value={form.time} onChange={(event) => set('time', event.target.value)} />
        </div>

        <Field label="Length">
          <Segmented
            label="Length"
            options={lengths.map((minutes) => ({ value: minutes, label: lengthLabel(minutes) }))}
            value={form.lengthMinutes}
            onChange={(minutes) => set('lengthMinutes', minutes)}
          />
        </Field>

        <TextField label="Where" value={form.location} onChange={(event) => set('location', event.target.value)} maxLength={200} />

        <Field label="Notes" htmlFor={notesId}>
          <Textarea id={notesId} rows={3} value={form.notes} onChange={(event) => set('notes', event.target.value)} />
        </Field>

        <Field label="Host" htmlFor={hostId}>
          <Select id={hostId} value={form.hostId} onChange={(event) => set('hostId', event.target.value)}>
            {hosts.map((host) => (
              <option key={host.id} value={host.id}>
                {host.name}
              </option>
            ))}
          </Select>
        </Field>

        <Button block onClick={save} disabled={!canSave}>
          {editing ? 'Save' : 'Create night'}
        </Button>
      </div>
    </>
  );
}
