import { podsGetInviteCodeOptions } from '@podpal/api-client/query';
import { inviteShareText, joinLink, qrPath } from '@podpal/core';
import { useQuery } from '@tanstack/react-query';
import * as Clipboard from 'expo-clipboard';
import { useMemo, useState } from 'react';
import { Share, View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { useUserPods } from '@/features/manage/pods/userPods';
import { useAuth } from '@/lib/auth/AuthProvider';
import { API_URL } from '@/lib/config';
import { makeStyles, useTheme } from '@/theme';
import { Button, elevationStyle, IconButton, Sheet, showToast, Text } from '@/ui';

function useInviteCode(podId: string): string | undefined {
  return useQuery({ ...podsGetInviteCodeOptions({ path: { pod_id: podId } }), retry: false }).data?.invite_code;
}

export interface PodCodeProps {
  podId: string;
  podName: string;
  /** On a sheet: raised off it. */
  raised?: boolean;
  /** Draws the button that opens the QR code. Default true. */
  qr?: boolean;
  style?: StyleProp<ViewStyle>;
}

/** The pod's invite code with its QR code and Share, for any member to pass on. */
export function PodCode({ podId, podName, raised = false, qr = true, style }: PodCodeProps) {
  const styles = useStyles();
  const { name: theme } = useTheme();
  const code = useInviteCode(podId);
  const [open, setOpen] = useState(false);
  if (!code) return null;

  const share = async () => {
    const message = `${inviteShareText(podName, code)} ${joinLink(API_URL, code)}`;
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
    <View style={[styles.code, raised ? styles.raised : elevationStyle(theme, 1), style]}>
      <Text style={styles.codeText} selectable accessibilityLabel={`Invite code ${code}`}>
        {code}
      </Text>
      <View style={styles.acts}>
        {qr ? <IconButton icon="qr" label="QR code" variant="secondary" size="s" iconSize={18} onPress={() => setOpen(true)} testID="pod-qr" /> : null}
        <Button variant="secondary" size="s" icon="share" iconSize={16} onPress={() => void share()}>
          Share
        </Button>
      </View>
      {qr ? <PodQrSheet open={open} onClose={() => setOpen(false)} podId={podId} podName={podName} /> : null}
    </View>
  );
}

/** The pod's name, its QR code as wide as the sheet, and the code with Share. */
export function PodQrSheet({ open, onClose, podId, podName }: { open: boolean; onClose: () => void; podId: string; podName: string }) {
  const styles = useStyles();
  const code = useInviteCode(podId);
  return (
    <Sheet open={open} onClose={onClose} title={podName} contentStyle={styles.sheet} testID="qr-sheet">
      {code ? <QrPanel link={joinLink(API_URL, code)} label={`QR code for ${podName}`} /> : null}
      <PodCode podId={podId} podName={podName} raised qr={false} />
    </Sheet>
  );
}

/** Dark on light in both themes: scanners look for that. */
function QrPanel({ link, label }: { link: string; label: string }) {
  const styles = useStyles();
  const { colors, name } = useTheme();
  const { side, d } = useMemo(() => qrPath(link), [link]);
  const night = name === 'night';
  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={label}
      style={[styles.qr, { backgroundColor: night ? colors.textPrimary : colors.bgSurface }]}
    >
      <Svg width="100%" height="100%" viewBox={`0 0 ${side} ${side}`}>
        <Path d={d} fill={night ? colors.textInverse : colors.textPrimary} />
      </Svg>
    </View>
  );
}

/** Holding the Play disc: the current pod's code, wherever you are. */
export function PodCodeSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { player } = useAuth();
  const podId = player?.current_pod_id ?? null;
  const pod = useUserPods().pods.find((one) => one.id === podId);
  if (!podId || !pod) return null;
  return <PodQrSheet open={open} onClose={onClose} podId={podId} podName={pod.name} />;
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
    marginTop: 14,
    paddingVertical: 10,
    paddingRight: 10,
    paddingLeft: space[4],
    borderRadius: radius.sm,
    backgroundColor: colors.bgSurface,
  },
  raised: { backgroundColor: colors.bgRaised },
  codeText: { flexShrink: 1, fontFamily: type.statL.fontFamily, fontSize: 22, lineHeight: 26, letterSpacing: 1.3, color: colors.textPrimary, fontVariant: ['tabular-nums'] },
  acts: { flexDirection: 'row', gap: space[2] },
  sheet: { paddingBottom: space[4] },
  qr: { width: '100%', maxWidth: 350, aspectRatio: 1, alignSelf: 'center', marginTop: space[2], borderRadius: radius.sm, overflow: 'hidden' },
}));
