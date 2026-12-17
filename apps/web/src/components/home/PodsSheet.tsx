import { podPlayersLabel } from '@podpal/core';
import { useState } from 'react';

import { usePod } from '../../contexts/PodContext';
import { routes } from '../../routes';
import type { PodInvite } from '../../services/api';
import { Avatar, Button, Icon, IconButton, Row, Section, Sheet, showToast } from '../../ui';
import { apiDetail } from './apiDetail';

export interface PodInvitesProps {
  invites: readonly PodInvite[];
  /** Called with the pod just joined, after the invite is accepted. */
  onJoined?: (podId: string, podName: string | undefined) => void;
  className?: string;
}

/** Pending pod invites as rows, each with Join and a decline button. */
export function PodInviteRows({ invites, onJoined, className }: PodInvitesProps) {
  const { acceptInvite, declineInvite } = usePod();
  const [answering, setAnswering] = useState<string | null>(null);

  const answer = async (invite: PodInvite, accept: boolean) => {
    if (!invite.id) return;
    try {
      setAnswering(invite.id);
      if (accept) {
        await acceptInvite(invite.id);
        showToast(invite.pod_name ? `Joined ${invite.pod_name}` : 'Joined');
        onJoined?.(invite.pod_id, invite.pod_name);
      } else {
        await declineInvite(invite.id);
        showToast('Invite declined');
      }
    } catch (error) {
      console.error('Error answering invite:', error);
      showToast(apiDetail(error) ?? (accept ? "Couldn't join" : "Couldn't decline"));
    } finally {
      setAnswering(null);
    }
  };

  return (
    <>
      {invites.map((invite) => (
        <Row
          key={invite.id}
          className={className}
          leading={<Avatar name={invite.pod_name || 'Pod'} decorative />}
          title={invite.pod_name}
          sub={invite.inviter_name}
          trailing={
            <span className="flex flex-none items-center gap-1">
              <Button size="s" disabled={answering === invite.id} onClick={() => answer(invite, true)} aria-label={`Join ${invite.pod_name ?? 'pod'}`}>
                Join
              </Button>
              <IconButton
                icon="close"
                label={`Decline ${invite.pod_name ?? 'invite'}`}
                variant="plain"
                size="s"
                disabled={answering === invite.id}
                onClick={() => answer(invite, false)}
              />
            </span>
          }
        />
      ))}
    </>
  );
}

export interface PodsSheetProps {
  open: boolean;
  onClose: () => void;
  /** New pod was pressed. The sheet has already been asked to close. */
  onNewPod: () => void;
}

/**
 * The pod switcher: your pods with the current one checked, New pod, and any invites waiting.
 * Pressing another pod switches to it; pressing the current one opens its page.
 */
export function PodsSheet({ open, onClose, onNewPod }: PodsSheetProps) {
  const { currentPod, userPods, pendingInvites, switchPod } = usePod();
  const [switching, setSwitching] = useState<string | null>(null);

  const choose = async (podId: string) => {
    try {
      setSwitching(podId);
      await switchPod(podId);
      onClose();
    } catch (error) {
      console.error('Error switching pod:', error);
      showToast(apiDetail(error) ?? "Couldn't switch pods");
    } finally {
      setSwitching(null);
    }
  };

  return (
    <Sheet open={open} onClose={onClose} title="Pods">
      {userPods.map((pod) => {
        const current = pod.id === currentPod?.id;
        const sub = podPlayersLabel(pod.member_count ?? pod.member_ids?.length ?? 0);
        const face = <Avatar name={pod.name} src={pod.custom_image} decorative className={current ? 'bg-accent text-text-inverse' : undefined} />;
        return current ? (
          <Row
            key={pod.id}
            className="px-0"
            leading={face}
            title={pod.name}
            sub={sub}
            trailing={<Icon name="check" size={20} className="flex-none text-accent" />}
            aria-current="true"
            to={routes.pod()}
          />
        ) : (
          <Row key={pod.id} className="px-0" leading={face} title={pod.name} sub={sub} disabled={switching != null} onClick={() => choose(pod.id!)} />
        );
      })}
      <Row
        className="px-0"
        leading={
          <Avatar name="New pod" decorative className="bg-transparent">
            <Icon name="plus" size={20} />
          </Avatar>
        }
        title="New pod"
        onClick={() => {
          onClose();
          onNewPod();
        }}
      />

      {pendingInvites.length > 0 ? (
        <Section title="Invites" className="mt-5">
          <PodInviteRows invites={pendingInvites} className="px-0" />
        </Section>
      ) : null}
    </Sheet>
  );
}
