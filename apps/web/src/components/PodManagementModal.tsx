import { canManagePodMember, homeFace, podMemberRole } from '@podpal/core';
import { useId, useRef, useState, type FormEvent } from 'react';

import { usePod } from '../contexts/PodContext';
import { podApi, type Pod, type PodMember } from '../services/api';
import { Avatar, Button, Field, Icon, Row, Section, Sheet, showToast, TextField } from '../ui';
import { apiDetail } from './home/apiDetail';
import { ConfirmSheet } from './pod/ConfirmSheet';
import { holdFocus } from './pod/holdFocus';
import { PodPictureField } from './pod/PodPictureField';

interface PodManagementModalProps {
  open: boolean;
  pod: Pod;
  members: readonly PodMember[];
  /** The signed-in player's id. */
  meId: string | null;
  onClose: () => void;
  /** Something about the pod or its members changed: load them again. */
  onUpdate: () => void | Promise<void>;
  /** Invite was pressed (admins). */
  onInvite: () => void;
  /** The player left the pod, or deleted it. */
  onGone: () => void;
}

type Asking = { kind: 'remove'; member: PodMember } | { kind: 'leave' } | { kind: 'delete' };

/**
 * Pod management, from the pencil on the pod page. An admin renames the pod, sets its picture
 * and description, invites, promotes, demotes and removes members; the creator deletes the pod;
 * everyone else leaves it. A member who is not an admin sees only Leave pod.
 */
export function PodManagementModal({ open, pod, members, meId, onClose, onUpdate, onInvite, onGone }: PodManagementModalProps) {
  const { refreshPods } = usePod();
  const descriptionId = useId();
  const inside = useRef<HTMLDivElement>(null);
  const isAdmin = Boolean(pod.is_admin);
  const [name, setName] = useState(pod.name);
  const [description, setDescription] = useState(pod.description ?? '');
  const [picture, setPicture] = useState(pod.custom_image ?? '');
  const [saving, setSaving] = useState(false);
  const [member, setMember] = useState<PodMember | null>(null);
  const [asking, setAsking] = useState<Asking | null>(null);
  const [busy, setBusy] = useState(false);

  // Each time it opens the form starts from the pod as it is
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setName(pod.name);
      setDescription(pod.description ?? '');
      setPicture(pod.custom_image ?? '');
    }
  }

  const changes = {
    name: name.trim() !== pod.name ? name.trim() : undefined,
    description: description.trim() !== (pod.description ?? '') ? description.trim() : undefined,
    // An empty picture takes the pod's away
    picture: picture !== (pod.custom_image ?? '') ? picture : undefined,
  };
  const dirty = changes.name !== undefined || changes.description !== undefined || changes.picture !== undefined;

  // The sheets that open over this one keep out of the browser's history (two of them closing at
  // once, or one giving way to another, would leave entries behind): back closes them all here.
  const close = () => {
    setMember(null);
    setAsking(null);
    onClose();
  };

  const save = async (event: FormEvent) => {
    event.preventDefault();
    if (!pod.id || !dirty || !name.trim() || saving) return;
    const release = holdFocus(inside.current);
    try {
      setSaving(true);
      await podApi.update(pod.id, changes.name, changes.description, changes.picture);
      showToast('Pod updated');
      await refreshPods();
      await onUpdate();
    } catch (error) {
      console.error('Error updating pod:', error);
      showToast(apiDetail(error) ?? "Couldn't update the pod");
    } finally {
      setSaving(false);
      release();
    }
  };

  /** One change to a member, then the lists again. */
  const change = async (work: () => Promise<unknown>, done: string, failed: string) => {
    const release = holdFocus(inside.current);
    try {
      setBusy(true);
      await work();
      showToast(done);
      setMember(null);
      setAsking(null);
      await refreshPods();
      await onUpdate();
    } catch (error) {
      console.error('Error changing member:', error);
      showToast(apiDetail(error) ?? failed);
    } finally {
      setBusy(false);
      release();
    }
  };

  /** Leaving or deleting: the pod is no longer this player's. */
  const go = async (work: () => Promise<unknown>, done: string, failed: string) => {
    const release = holdFocus(inside.current);
    try {
      setBusy(true);
      await work();
      showToast(done);
      close();
      await refreshPods();
      onGone();
    } catch (error) {
      console.error('Error leaving pod:', error);
      showToast(apiDetail(error) ?? failed);
      setAsking(null);
    } finally {
      setBusy(false);
      release();
    }
  };

  const confirm = () => {
    if (!pod.id || !asking) return;
    const podId = pod.id;
    if (asking.kind === 'remove') {
      const { player_id, player_name } = asking.member;
      change(() => podApi.removeMember(podId, player_id), `${player_name} removed`, "Couldn't remove them");
    } else if (asking.kind === 'leave') {
      go(() => podApi.leave(podId), `Left ${pod.name}`, "Couldn't leave the pod");
    } else {
      go(() => podApi.delete(podId), `${pod.name} deleted`, "Couldn't delete the pod");
    }
  };

  // A sheet on its way out keeps the words it had
  const [shownMember, setShownMember] = useState(member);
  if (member && member !== shownMember) setShownMember(member);
  const [shownAsking, setShownAsking] = useState(asking);
  if (asking && asking !== shownAsking) setShownAsking(asking);

  const question =
    shownAsking?.kind === 'remove'
      ? `Remove ${shownAsking.member.player_name}?`
      : shownAsking?.kind === 'leave'
        ? `Leave ${pod.name}?`
        : `Delete ${pod.name}?`;
  const answer = shownAsking?.kind === 'remove' ? 'Remove' : shownAsking?.kind === 'leave' ? 'Leave pod' : 'Delete pod';

  return (
    <>
      <Sheet open={open} onClose={close} title={isAdmin ? 'Manage pod' : pod.name}>
        <div ref={inside} />
        {isAdmin ? (
          <>
            <form className="home-form" onSubmit={save}>
              <PodPictureField name={name} value={picture} onChange={setPicture} disabled={saving} />
              <TextField label="Pod name" value={name} onChange={(event) => setName(event.target.value)} maxLength={50} disabled={saving} />
              <Field label="Description" htmlFor={descriptionId}>
                <textarea
                  id={descriptionId}
                  className="home-textarea"
                  value={description}
                  onChange={(event) => setDescription(event.target.value)}
                  maxLength={200}
                  rows={2}
                  disabled={saving}
                />
              </Field>
              <Button type="submit" block disabled={!dirty || saving || !name.trim()}>
                Save
              </Button>
            </form>

            <Section title="Members" className="mt-6">
              {members.map((one) => {
                const manageable = canManagePodMember(one, meId, isAdmin);
                return (
                  <Row
                    key={one.player_id}
                    className="px-0"
                    leading={<Avatar name={one.player_name} src={homeFace(one)} me={one.player_id === meId} decorative />}
                    title={one.player_name}
                    sub={podMemberRole(one)}
                    chevron={manageable}
                    onClick={manageable ? () => setMember(one) : undefined}
                  />
                );
              })}
              <Row
                className="px-0"
                leading={
                  <Avatar name="Invite" decorative className="bg-transparent">
                    <Icon name="plus" size={20} />
                  </Avatar>
                }
                title="Invite"
                onClick={onInvite}
              />
            </Section>
          </>
        ) : null}

        <div className={isAdmin ? 'mt-6' : 'mt-3'}>
          {pod.is_creator ? (
            <Button variant="danger" block onClick={() => setAsking({ kind: 'delete' })}>
              Delete pod
            </Button>
          ) : (
            <Button variant="danger" block onClick={() => setAsking({ kind: 'leave' })}>
              Leave pod
            </Button>
          )}
        </div>
      </Sheet>

      <Sheet open={member != null && asking == null} onClose={() => setMember(null)} title={shownMember?.player_name} closeOnBack={false}>
        {shownMember ? (
          <div className="home-confirm">
            {shownMember.is_admin ? (
              <Button
                variant="secondary"
                block
                disabled={busy}
                onClick={() =>
                  change(() => podApi.demoteFromAdmin(pod.id!, shownMember.player_id), `${shownMember.player_name} is no longer an admin`, "Couldn't change them")
                }
              >
                Remove admin
              </Button>
            ) : (
              <Button
                variant="secondary"
                block
                disabled={busy}
                onClick={() => change(() => podApi.promoteToAdmin(pod.id!, shownMember.player_id), `${shownMember.player_name} is now an admin`, "Couldn't change them")}
              >
                Make admin
              </Button>
            )}
            <Button variant="danger" block disabled={busy} onClick={() => setAsking({ kind: 'remove', member: shownMember })}>
              Remove from pod
            </Button>
          </div>
        ) : null}
      </Sheet>

      <ConfirmSheet
        open={asking != null}
        title={question}
        confirm={answer}
        onConfirm={confirm}
        onClose={() => setAsking(null)}
        busy={busy}
        closeOnBack={false}
      />
    </>
  );
}
