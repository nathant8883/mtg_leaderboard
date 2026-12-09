import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { useBack } from '../../components/events/useBack';
import { apiDetail } from '../../components/home/apiDetail';
import { PodInviteSheet } from '../../components/pod/PodInviteSheet';
import { useAuth } from '../../contexts/AuthContext';
import { usePod } from '../../contexts/PodContext';
import { routes } from '../../routes';
import { podApi, type Pod, type PodMember } from '../../services/api';
import { Avatar, avatarSrc, Button, EmptyState, Figures, Group, Icon, IconButton, Knot, LoadFailed, Loading, Row, Section, showToast, Switch, TextField } from '../../ui';
import { isHidden, useAdmin } from './adminStore';
import { AdminNavbar, PhotoField } from './parts';

/** A pod: picture and name, players, games and seasons, who is an admin, Invite, Pod Pal Plus (superusers), Delete pod. */
export function AdminPodPage() {
  const { podId } = useParams<{ podId: string }>();
  const back = useBack(routes.admin('pods'));
  const { data, failed, hidden, reload } = useAdmin(['pods', 'members', 'totals']);
  const pod = (data.pods ?? []).find((one) => one.id === podId) ?? null;

  if (!pod || isHidden(hidden, 'pod', pod.id)) {
    return (
      <>
        <AdminNavbar leading={<IconButton icon="back" label="Back" variant="plain" onClick={back} />} title="Pod" />
        {failed.has('pods') ? (
          <LoadFailed className="mt-10" onRetry={() => reload(['pods'])} />
        ) : data.pods ? (
          <EmptyState className="mt-4" icon="users" title="Pod not found" />
        ) : (
          <Loading className="mt-10" />
        )}
      </>
    );
  }
  return <PodEditor key={pod.id} pod={pod} back={back} />;
}

function PodEditor({ pod, back }: { pod: Pod; back: () => void }) {
  const navigate = useNavigate();
  const { refreshPods } = usePod();
  const { data, patch, remove } = useAdmin();
  const [name, setName] = useState(pod.name);
  // null leaves the picture as it is; "" takes it away
  const [picture, setPicture] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [inviting, setInviting] = useState(false);
  // Admin tags changed here, by player, until Save
  const [admins, setAdmins] = useState<Record<string, boolean>>({});
  const [plus, setPlus] = useState(Boolean(pod.plus));
  const id = pod.id!;
  // Its creator's to delete, or a superuser's
  const { currentPlayer } = useAuth();
  const superuser = Boolean(currentPlayer?.is_superuser);
  const canDelete = pod.is_creator || superuser;


  const members: PodMember[] | undefined = data.members?.[id];
  const totals = data.totals?.pods[id];
  const shownPicture = picture ?? pod.custom_image ?? '';
  const isAdmin = (member: PodMember) => admins[member.player_id] ?? member.is_admin;

  const save = async () => {
    const trimmed = name.trim();
    if (!trimmed || saving) return;
    setSaving(true);
    try {
      const plusChanged = plus !== Boolean(pod.plus);
      if (trimmed !== pod.name || picture !== null || plusChanged) {
        await podApi.update(id, trimmed !== pod.name ? trimmed : undefined, undefined, picture ?? undefined, plusChanged ? plus : undefined);
      }
      const changed = (members ?? []).filter((member) => admins[member.player_id] !== undefined && admins[member.player_id] !== member.is_admin);
      for (const member of changed) {
        if (admins[member.player_id]) await podApi.promoteToAdmin(id, member.player_id);
        else await podApi.demoteFromAdmin(id, member.player_id);
      }
      patch((now) => ({
        ...now,
        pods: now.pods?.map((one) => (one.id === id ? { ...one, name: trimmed, custom_image: picture === null ? one.custom_image : picture || undefined, plus } : one)),
        members: {
          ...now.members,
          [id]: (now.members?.[id] ?? []).map((one) => (admins[one.player_id] !== undefined ? { ...one, is_admin: admins[one.player_id] } : one)),
        },
      }));
      void refreshPods();
      showToast('Pod saved');
      back();
    } catch (error) {
      console.error('Error saving pod:', error);
      showToast(apiDetail(error) ?? "Couldn't save the pod");
      setSaving(false);
    }
  };

  return (
    <>
      <AdminNavbar
        leading={<IconButton icon="back" label="Back" variant="plain" onClick={back} />}
        title="Pod"
        action={
          <Button size="s" onClick={save} disabled={saving || !name.trim()}>
            Save
          </Button>
        }
      />

      <div className="admin-identity mt-2">
        <PhotoField
          name={name}
          noun="picture"
          placeholder={<Knot size={45} />}
          src={shownPicture || null}
          removable={Boolean(shownPicture)}
          onPick={setPicture}
          onRemove={() => setPicture('')}
          disabled={saving}
        />
        <TextField fieldClassName="admin-identity__name" label="Name" value={name} onChange={(event) => setName(event.target.value)} disabled={saving} autoComplete="off" />
      </div>

      <Figures
        className="mt-[22px]"
        columns={3}
        items={[
          { key: 'players', value: members?.length ?? pod.member_count ?? 0, label: 'Players' },
          { key: 'games', value: data.totals ? (totals?.games ?? 0) : '–', label: 'Games' },
          { key: 'seasons', value: data.totals ? (totals?.seasons ?? 0) : '–', label: 'Seasons' },
        ]}
      />

      <Section title="Players" className="admin-section">
        <Group>
          {(members ?? []).map((member) => {
            const admin = isAdmin(member);
            return (
              <Row
                key={member.player_id}
                className="admin-setting"
                leading={<Avatar name={member.player_name} src={avatarSrc(member.custom_avatar, member.picture)} size="s" decorative />}
                title={member.player_name}
                trailing={
                  <button
                    type="button"
                    className={admin ? 'admin-tag admin-tag--button admin-tag--on' : 'admin-tag admin-tag--button'}
                    aria-pressed={admin}
                    aria-label={`Admin: ${member.player_name}`}
                    disabled={saving}
                    onClick={() => setAdmins((now) => ({ ...now, [member.player_id]: !admin }))}
                  >
                    Admin
                  </button>
                }
              />
            );
          })}
          {!members && <Loading className="py-4" />}
          <Row
            className="admin-setting admin-add"
            leading={
              <span className="admin-add__icon admin-lead--wide">
                <Icon name="plus" size={20} />
              </span>
            }
            title="Invite"
            onClick={() => setInviting(true)}
          />
        </Group>
      </Section>

      {superuser && (
        <Group className="mt-[22px]">
          <Row className="admin-setting" leading={<Icon name="star" size={20} className="admin-lead admin-lead--wide" />}>
            <Switch label="Pod Pal Plus" checked={plus} onChange={setPlus} disabled={saving} className="admin-switch" />
          </Row>
        </Group>
      )}

      {canDelete && (
        <button
          type="button"
          className="admin-danger mt-[22px]"
          onClick={() => {
            remove('pod', id, () => podApi.delete(id), () => void refreshPods());
            navigate(routes.admin('pods'), { replace: true });
          }}
        >
          Delete pod
        </button>
      )}

      <PodInviteSheet open={inviting} podId={id} onClose={() => setInviting(false)} />
    </>
  );
}
