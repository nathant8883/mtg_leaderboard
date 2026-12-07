/**
 * Same table: the last saved game's table, kept on the device (one per pod), with the pod's
 * most recent game standing in when nothing is kept. The web keeps the same thing in
 * localStorage under the same keys.
 */
import { matchesGetRecentMatchesOptions } from '@podpal/api-client/query';
import {
  lastTableFromMatch,
  lastTableFromState,
  lastTableKey,
  parseLastTable,
  restoreLastTable,
  serializeLastTable,
  tableFaces,
  type LastTable,
  type MatchState,
} from '@podpal/core';
import { useQuery } from '@tanstack/react-query';
import Storage from 'expo-sqlite/kv-store';
import { useCallback, useEffect, useMemo, useState } from 'react';

import { usePodData } from '@/features/tracker/assign/podData';
import { avatarSrc, type AvatarStackPerson } from '@/ui';

/** The table kept on this device for a pod, or the one kept before the pod was known */
async function readLastTable(podId: string | null): Promise<LastTable | null> {
  try {
    return parseLastTable(await Storage.getItemAsync(lastTableKey(podId))) ?? parseLastTable(await Storage.getItemAsync(lastTableKey()));
  } catch {
    return null;
  }
}

/**
 * `table` is the last table checked against the pod as it is now, ready for seat assignment,
 * or null when there is none; `faces` are its players for the chip. `keep` stores the table
 * of a game being saved. Nothing is read or fetched unless `enabled` (a signed-in player
 * setting up a game in a pod).
 */
export function useSameTable(podId: string | null, enabled: boolean) {
  const pod = usePodData(enabled);
  const recent = useQuery({ ...matchesGetRecentMatchesOptions({ query: { limit: 1 } }), enabled });
  const [kept, setKept] = useState<LastTable | null>(null);

  useEffect(() => {
    let stale = false;
    void readLastTable(podId).then((table) => {
      if (!stale) setKept(table);
    });
    return () => {
      stale = true;
    };
  }, [podId]);

  const { players, decks } = pod;
  const table = useMemo(() => {
    if (!enabled) return null;
    return restoreLastTable(kept, { players, decks }) ?? restoreLastTable(lastTableFromMatch(recent.data?.[0]), { players, decks });
  }, [enabled, kept, recent.data, players, decks]);

  const faces = useMemo<AvatarStackPerson[] | null>(
    () =>
      table
        ? tableFaces(table, players).map((face) => {
            const player = face.playerId ? players.find((candidate) => candidate.id === face.playerId) : undefined;
            return { key: face.key, name: face.name, src: avatarSrc(player?.custom_avatar, player?.picture) };
          })
        : null,
    [table, players],
  );

  const keep = useCallback(
    (state: MatchState) => {
      const next = lastTableFromState(state);
      setKept(next);
      return Storage.setItemAsync(lastTableKey(podId), serializeLastTable(next)).catch(() => {});
    },
    [podId],
  );

  return { table, faces, keep };
}
