import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';

import { CreatePodModal } from '../components/CreatePodModal';
import { PodManagementModal } from '../components/PodManagementModal';
import { usePod } from '../contexts/PodContext';
import { routes } from '../routes';
import { Avatar, Button, Group, Icon, IconButton, Row, Section, TopBar } from '../ui';

const members = (count: number) => `${count} ${count === 1 ? 'member' : 'members'}`;

/**
 * PLACEHOLDER for the home team. Everything the pod drawer did before the header went: switch
 * pods, answer invites, start a pod, manage the current one. The pod page of the design
 * (members, counts, invite code) replaces it.
 */
export function PodPage() {
  const navigate = useNavigate();
  const { currentPod, userPods, pendingInvites, switchPod, acceptInvite, declineInvite } = usePod();
  const [creating, setCreating] = useState(false);
  const [managing, setManaging] = useState(false);
  const [answering, setAnswering] = useState<string | null>(null);

  const choose = async (podId: string) => {
    try {
      if (podId !== currentPod?.id) await switchPod(podId);
      navigate(routes.home());
    } catch (error) {
      console.error('Error switching pod:', error);
    }
  };

  const answer = async (inviteId: string, accept: boolean, podName?: string) => {
    try {
      setAnswering(inviteId);
      if (accept) {
        await acceptInvite(inviteId);
        toast.success(podName ? `Joined ${podName}` : 'Joined');
      } else {
        await declineInvite(inviteId);
        toast.success('Invite declined');
      }
    } catch (error) {
      console.error('Error answering invite:', error);
      const detail = (error as { response?: { data?: { detail?: string } } }).response?.data?.detail;
      toast.error(detail || (accept ? 'Could not join' : 'Could not decline'));
    } finally {
      setAnswering(null);
    }
  };

  return (
    <>
      <TopBar title="Pods" backTo={routes.home()} />

      {userPods.length > 0 && (
        <Group className="mt-4">
          {userPods.map((pod) => {
            const current = pod.id === currentPod?.id;
            const count = members(pod.member_count || pod.member_ids?.length || 0);
            return (
              <Row
                key={pod.id}
                leading={<Avatar name={pod.name} src={pod.custom_image} decorative />}
                title={pod.name}
                sub={pod.is_admin ? `${count} · Admin` : count}
                trailing={current ? <Icon name="check" size={20} className="text-accent" /> : null}
                aria-current={current ? 'true' : undefined}
                onClick={() => choose(pod.id!)}
              />
            );
          })}
        </Group>
      )}

      {pendingInvites.length > 0 && (
        <Section title="Invites">
          <Group>
            {pendingInvites.map((invite) => (
              <Row
                key={invite.id}
                leading={<Avatar name={invite.pod_name || 'Pod'} decorative />}
                title={invite.pod_name}
                sub={invite.inviter_name}
                trailing={
                  <span className="flex flex-none items-center gap-1">
                    <Button size="s" disabled={answering === invite.id} onClick={() => answer(invite.id!, true, invite.pod_name)}>
                      Join
                    </Button>
                    <IconButton
                      icon="close"
                      label="Decline"
                      variant="plain"
                      size="s"
                      disabled={answering === invite.id}
                      onClick={() => answer(invite.id!, false)}
                    />
                  </span>
                }
              />
            ))}
          </Group>
        </Section>
      )}

      <Group className="mt-6">
        <Row plain leading={<Icon name="plus" />} title="New pod" onClick={() => setCreating(true)} />
        {currentPod && <Row plain leading={<Icon name="sliders" />} title="Manage pod" onClick={() => setManaging(true)} />}
      </Group>

      {creating && <CreatePodModal onClose={() => setCreating(false)} />}

      {managing && currentPod && (
        <PodManagementModal pod={currentPod} onClose={() => setManaging(false)} onUpdate={() => window.dispatchEvent(new Event('podSwitched'))} />
      )}
    </>
  );
}
