import { shortDate, toLocalDateString } from '@podpal/core';

import type { Pod } from '../services/api';
import { Avatar, Button, EmptyState, Group, IconButton, Row } from '../ui';

interface PodsListProps {
  pods: Pod[];
  onEdit: (pod: Pod) => void;
  onDelete: (pod: Pod) => void;
  onAdd: () => void;
  isLoading?: boolean;
}

/** Admin: every pod, to edit or delete. */
function PodsList({ pods, onEdit, onDelete, onAdd, isLoading = false }: PodsListProps) {
  if (isLoading && pods.length === 0) {
    return (
      <div className="grid place-items-center py-16">
        <span className="pp-spinner" role="status" aria-label="Loading" />
      </div>
    );
  }

  if (pods.length === 0) {
    return (
      <EmptyState icon="home" title="No pods yet">
        <Button size="s" onClick={onAdd}>
          Add pod
        </Button>
      </EmptyState>
    );
  }

  const today = toLocalDateString();

  return (
    <Group>
      {pods.map((pod) => {
        const members = pod.member_count || pod.member_ids?.length || 0;
        return (
          <Row
            key={pod.id}
            leading={<Avatar name={pod.name} src={pod.custom_image} decorative />}
            title={pod.name}
            sub={[`${members} ${members === 1 ? 'member' : 'members'}`, shortDate(pod.created_at, today), pod.description].filter(Boolean).join(' · ')}
            trailing={
              <span className="flex flex-none items-center gap-1">
                <IconButton icon="edit" label={`Edit ${pod.name}`} variant="plain" size="s" onClick={() => onEdit(pod)} />
                <Button variant="danger" size="s" onClick={() => onDelete(pod)}>
                  Delete
                </Button>
              </span>
            }
          />
        );
      })}
    </Group>
  );
}

export default PodsList;
