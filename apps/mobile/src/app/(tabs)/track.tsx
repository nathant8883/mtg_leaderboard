import { AppText, EmptyState, Screen } from '@/components/ui';

// The match tracker lands in Phase 4 (built on @podpal/core's game reducer)
export default function TrackScreen() {
  return (
    <Screen>
      <AppText variant="title">Track</AppText>
      <EmptyState title="Match tracker coming soon" />
    </Screen>
  );
}
