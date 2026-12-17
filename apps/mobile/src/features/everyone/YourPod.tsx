import type { PendingPodInvite } from '@podpal/api-client';
import { View, type StyleProp, type ViewStyle } from 'react-native';

import { InviteList } from '@/features/manage/pods/InviteList';
import { makeStyles, useTheme } from '@/theme';
import { Button, elevationStyle, Icon, Text } from '@/ui';

export interface YourPodProps {
  /** Pod invites waiting for this player: a row each under the buttons. */
  invites: readonly PendingPodInvite[];
  onStart: () => void;
  onJoin: () => void;
  style?: StyleProp<ViewStyle>;
}

/** The top of Everyone: the place a pod will be, with Start a pod and Join, and any invites waiting. */
export function YourPod({ invites, onStart, onJoin, style }: YourPodProps) {
  const styles = useStyles();
  const { colors, name } = useTheme();
  // An invite waiting is the way in: Start a pod steps back beside Join
  const invited = invites.length > 0;
  return (
    <View style={[styles.card, elevationStyle(name, 1), style]} testID="your-pod">
      <View style={styles.head}>
        <View style={styles.ring}>
          <Icon name="users" size={20} color={colors.textTertiary} />
        </View>
        <Text style={styles.title} accessibilityRole="header">
          Your pod
        </Text>
      </View>
      <View style={styles.actions}>
        <Button variant={invited ? 'secondary' : 'primary'} icon="plus" onPress={onStart} style={styles.action} testID="everyone-start">
          Start a pod
        </Button>
        <Button variant="secondary" icon="link" onPress={onJoin} style={styles.action} testID="everyone-join">
          Join
        </Button>
      </View>
      {invited ? <InviteList invites={invites} rowStyle={styles.invite} /> : null}
    </View>
  );
}

const useStyles = makeStyles(({ colors, radius, space, type }) => ({
  card: { padding: space[4], borderRadius: radius.md, backgroundColor: colors.bgSurface },
  head: { flexDirection: 'row', alignItems: 'center', gap: space[3], marginBottom: 14 },
  ring: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center', borderRadius: radius.full, borderWidth: 2, borderColor: colors.lineStrong },
  title: { fontFamily: type.displayM.fontFamily, fontSize: 19, lineHeight: 24, color: colors.textPrimary },
  actions: { flexDirection: 'row', gap: 10 },
  // Half the card each; room for the words on a narrow phone
  action: { flex: 1, minWidth: 0, paddingHorizontal: space[3] },
  // Row's own padding is set by side, so this is too
  invite: { marginTop: space[3], paddingVertical: space[3], paddingHorizontal: space[3], borderRadius: radius.sm, backgroundColor: colors.bgRaised },
}));
