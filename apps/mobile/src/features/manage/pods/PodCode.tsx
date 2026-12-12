import { podsGetInviteCodeOptions, podsGetUserPodsOptions } from '@podpal/api-client/query';
import { inviteShareText } from '@podpal/core';
import { useQuery } from '@tanstack/react-query';
import * as Clipboard from 'expo-clipboard';
import { Share, View, type StyleProp, type ViewStyle } from 'react-native';

import { useAuth } from '@/lib/auth/AuthProvider';
import { API_URL } from '@/lib/config';
import { makeStyles, useTheme } from '@/theme';
import { Button, elevationStyle, Sheet, showToast, Text } from '@/ui';

/** The pod's invite code with Share, for any member to pass on. */
export function PodCode({ podId, podName, style }: { podId: string; podName: string; style?: StyleProp<ViewStyle> }) {
  const styles = useStyles();
  const { name: theme } = useTheme();
  const code = useQuery({ ...podsGetInviteCodeOptions({ path: { pod_id: podId } }), retry: false }).data?.invite_code;
  if (!code) return null;

  const share = async () => {
    const message = `${inviteShareText(podName, code)} ${API_URL}`;
    try {
      // The words and the link go in `message` alone: iOS would show a `url` beside it twice
      await Share.share({ message });
      return;
    } catch {
      // No share sheet here: copy it instead
    }
    try {
      await Clipboard.setStringAsync(message);
      showToast('Invite copied');
    } catch {
      showToast("Couldn't copy the invite");
    }
  };

  return (
    <View style={[styles.code, elevationStyle(theme, 1), style]}>
      <Text style={styles.codeText} selectable accessibilityLabel={`Invite code ${code}`}>
        {code}
      </Text>
      <Button variant="secondary" size="s" icon="share" onPress={() => void share()}>
        Share
      </Button>
    </View>
  );
}

/** Holding the Play disc: the current pod's code, wherever you are. */
export function PodCodeSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const styles = useStyles();
  const { player } = useAuth();
  const podId = player?.current_pod_id ?? null;
  const pods = useQuery({ ...podsGetUserPodsOptions(), enabled: !!podId });
  const pod = pods.data?.find((one) => one.id === podId);
  if (!podId || !pod) return null;
  return (
    <Sheet open={open} onClose={onClose} title={pod.name} contentStyle={styles.sheet}>
      <PodCode podId={podId} podName={pod.name} style={styles.inSheet} />
    </Sheet>
  );
}

/** Whether holding the disc has a pod code to show. */
export function useHasPodCode(): boolean {
  const { player } = useAuth();
  return !!player?.current_pod_id;
}

const useStyles = makeStyles(({ colors, radius, space, type }) => ({
  code: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space[3],
    marginTop: 26,
    paddingVertical: space[3],
    paddingRight: space[3],
    paddingLeft: space[4],
    borderRadius: radius.sm,
    backgroundColor: colors.bgSurface,
  },
  codeText: { flexShrink: 1, fontFamily: type.statL.fontFamily, fontSize: 24, lineHeight: 28, letterSpacing: 1.4, color: colors.textPrimary, fontVariant: ['tabular-nums'] },
  sheet: { paddingTop: space[2], paddingBottom: space[4] },
  inSheet: { marginTop: 0 },
}));
