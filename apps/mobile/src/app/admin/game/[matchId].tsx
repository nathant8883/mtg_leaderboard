import { useLocalSearchParams } from 'expo-router';

import { GameEditScreen } from '@/features/admin/GameEditScreen';

/** Edit game; "new" records one. The game page's Edit opens this too. */
export default function AdminGameRoute() {
  const { matchId, podId } = useLocalSearchParams<{ matchId: string; podId?: string }>();
  return <GameEditScreen key={matchId} matchId={matchId} podId={podId} />;
}
