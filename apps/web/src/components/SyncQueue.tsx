import { useState, useEffect } from 'react';
import offlineQueue, { ERROR_STRATEGIES } from '../services/offlineQueue';
import type { QueuedMatch } from '@podpal/core';
import { Button, EmptyState, Icon, type IconName, Sheet, SheetActions, Spinner } from '../ui';

interface SyncQueueProps {
  onClose: () => void;
  onEditMatch?: (match: QueuedMatch) => void;
  onReauth?: () => void;
}

const STATUS_WORDS: Record<QueuedMatch['status'], string> = {
  pending: 'Waiting',
  syncing: 'Syncing',
  error: 'Failed',
};

const STATUS_ICONS: Record<QueuedMatch['status'], IconName> = {
  pending: 'timer',
  syncing: 'refresh',
  error: 'warning',
};

/**
 * SyncQueue Component
 *
 * The games saved on this device that the server does not have yet, each with what can be
 * done about it: sync it now, the fix its error calls for (edit it, sign in again), or
 * remove it.
 */
function SyncQueue({ onClose, onEditMatch, onReauth }: SyncQueueProps) {
  const [queuedMatches, setQueuedMatches] = useState<QueuedMatch[]>([]);
  const [loading, setLoading] = useState(true);
  const [syncingIds, setSyncingIds] = useState<Set<string>>(new Set());

  // Load queued matches on mount and set up polling
  useEffect(() => {
    loadQueue();
    const interval = setInterval(loadQueue, 2000); // Poll every 2 seconds
    return () => clearInterval(interval);
  }, []);

  const loadQueue = async () => {
    try {
      const matches = await offlineQueue.getPendingMatches();
      setQueuedMatches(matches);
    } catch (err) {
      console.error('Error loading queue:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleRetry = async (matchId: string) => {
    setSyncingIds(prev => new Set(prev).add(matchId));

    const settle = () => {
      setSyncingIds(prev => {
        const next = new Set(prev);
        next.delete(matchId);
        return next;
      });
      loadQueue();
    };
    await offlineQueue.syncMatch(matchId, { onSuccess: settle, onError: settle });
  };

  const handleRetryAll = async () => {
    // Sync every queued match (all are pending/error here). Sequential to
    // avoid hammering the server and to keep ordering stable.
    for (const match of queuedMatches) {
      await handleRetry(match.id);
    }
  };

  const handleDeleteAll = async () => {
    const count = queuedMatches.length;
    if (confirm(`Delete ${count === 1 ? 'this unsynced game' : `all ${count} unsynced games`}?`)) {
      await offlineQueue.clearAll();
      loadQueue();
      onClose(); // Close after clearing
    }
  };

  const handleRemove = async (matchId: string) => {
    if (confirm('Remove this game?')) {
      await offlineQueue.deleteMatch(matchId);
      loadQueue();
    }
  };

  const handleEdit = (match: QueuedMatch) => {
    if (onEditMatch) {
      onEditMatch(match);
      onClose();
    }
  };

  const handleReauth = () => {
    if (onReauth) {
      onReauth();
      onClose();
    }
  };

  const formatDate = (timestamp: number): string => {
    const date = new Date(timestamp);
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffMins = Math.floor(diffMs / 60000);

    if (diffMins < 1) return 'Just now';
    if (diffMins < 60) return `${diffMins}m ago`;
    if (diffMins < 1440) return `${Math.floor(diffMins / 60)}h ago`;
    return `${Math.floor(diffMins / 1440)}d ago`;
  };

  // Sync is always there, so any stuck game can be pushed through by hand, including ones
  // recovered from an interrupted sync. This is the extra action some errors call for.
  const contextualButton = (match: QueuedMatch) => {
    if (!match.lastError) return null;
    const strategy = ERROR_STRATEGIES[match.lastError.code];
    switch (strategy?.userAction) {
      case 'edit':
        return (
          <Button size="s" variant="secondary" icon="edit" onClick={() => handleEdit(match)}>
            Edit game
          </Button>
        );
      case 'reauth':
        return (
          <Button size="s" variant="secondary" onClick={handleReauth}>
            Sign in again
          </Button>
        );
      default:
        return null;
    }
  };

  return (
    <Sheet open onClose={onClose} title="Unsynced games">
      {loading ? (
        <Spinner size="m" className="mx-auto my-6" />
      ) : queuedMatches.length === 0 ? (
        <EmptyState icon="check" title="All synced" />
      ) : (
        <>
          <div className="play-queue">
            {queuedMatches.map((match) => {
              const winner = match.metadata.playerSnapshots.find(
                p => p.id === match.matchData.winner_player_id
              );
              const winnerDeck = match.metadata.deckSnapshots.find(
                d => d.id === match.matchData.winner_deck_id
              );
              const names = match.matchData.player_deck_pairs.map(
                (pair) => match.metadata.playerSnapshots.find(p => p.id === pair.player_id)?.name || 'Unknown'
              );
              const syncing = syncingIds.has(match.id) || match.status === 'syncing';

              return (
                <div key={match.id} className="play-queue__game">
                  <div className="play-queue__head">
                    <div className="play-queue__who">
                      <div className="play-queue__winner">{winner?.name || 'Unknown'} won</div>
                      <div className="play-queue__sub">{winnerDeck?.name || 'Unknown deck'}</div>
                      <div className="play-queue__sub">{names.join(', ')}</div>
                    </div>
                    <div className="play-queue__when">
                      <div className={`play-queue__status play-queue__status--${syncing ? 'syncing' : match.status}`}>
                        <Icon name={STATUS_ICONS[syncing ? 'syncing' : match.status]} size={14} />
                        {STATUS_WORDS[syncing ? 'syncing' : match.status]}
                      </div>
                      <div>{formatDate(match.metadata.queuedAt)}</div>
                      {match.retryCount > 0 && (
                        <div>
                          {match.retryCount} {match.retryCount === 1 ? 'retry' : 'retries'}
                        </div>
                      )}
                    </div>
                  </div>

                  {match.lastError && <div className="play-queue__error">{match.lastError.message}</div>}

                  <div className="play-queue__acts">
                    <Button size="s" variant="secondary" onClick={() => handleRetry(match.id)} disabled={syncingIds.has(match.id)}>
                      Sync
                    </Button>
                    {contextualButton(match)}
                    <span className="play-queue__gap" />
                    <Button size="s" variant="danger" onClick={() => handleRemove(match.id)}>
                      Remove
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>

          <SheetActions>
            <Button onClick={handleRetryAll}>Sync all</Button>
            <Button variant="danger" onClick={handleDeleteAll}>
              Delete all
            </Button>
          </SheetActions>
        </>
      )}
    </Sheet>
  );
}

export default SyncQueue;
