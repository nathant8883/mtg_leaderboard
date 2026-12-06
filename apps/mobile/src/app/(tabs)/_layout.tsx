import { legacyColors as colors } from '@podpal/tokens';
import { NativeTabs } from 'expo-router/native-tabs';
import { Gamepad2, House, Trophy, UserRound, UsersRound, type LucideIcon } from 'lucide-react-native';

import { usePendingCounts } from '@/features/manage/queries';

// Same icon set on iOS and Android (no SF Symbols / Material split) so both look identical
function tabIcon(Icon: LucideIcon) {
  return <Icon color={colors.textMuted} size={24} />;
}

export default function TabsLayout() {
  const { pendingDecks, pendingInvites } = usePendingCounts();
  return (
    <NativeTabs
      backgroundColor={colors.surface}
      iconColor={{ default: colors.textMuted, selected: colors.primary }}
      labelStyle={{ default: { color: colors.textMuted }, selected: { color: colors.text } }}
    >
      <NativeTabs.Trigger name="index">
        <NativeTabs.Trigger.Label>Home</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon src={tabIcon(House)} renderingMode="template" />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="leaderboard">
        <NativeTabs.Trigger.Label>Leaderboard</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon src={tabIcon(Trophy)} renderingMode="template" />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="track">
        <NativeTabs.Trigger.Label>Track</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon src={tabIcon(Gamepad2)} renderingMode="template" />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="pods">
        <NativeTabs.Trigger.Label>Pods</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon src={tabIcon(UsersRound)} renderingMode="template" />
        <NativeTabs.Trigger.Badge hidden={!pendingInvites}>{String(pendingInvites)}</NativeTabs.Trigger.Badge>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="me">
        <NativeTabs.Trigger.Label>Me</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon src={tabIcon(UserRound)} renderingMode="template" />
        <NativeTabs.Trigger.Badge hidden={!pendingDecks}>{String(pendingDecks)}</NativeTabs.Trigger.Badge>
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}
