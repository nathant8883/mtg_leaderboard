import { podsJoinPod } from '@podpal/api-client';
import { podsGetPendingInvitesOptions, podsGetUserPodsOptions } from '@podpal/api-client/query';
import { formatInviteCode } from '@podpal/core';
import { useQuery } from '@tanstack/react-query';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { KNOT } from '@/features/home/parts';
import { apiErrorMessage } from '@/features/manage/apiError';
import { InviteList } from '@/features/manage/pods/InviteList';
import { NewPodSheet } from '@/features/manage/pods/PodForm';
import { useSwitchPod } from '@/features/manage/podSwitch';
import { useAuth } from '@/lib/auth/AuthProvider';
import { makeStyles, useTheme } from '@/theme';
import { Button, Group, IconButton, Input, Screen, showToast, Text } from '@/ui';

/**
 * Home for a signed-in player with no pod: the knot, Start a pod, the invite code field and
 * Quick game. The screen has neither header nor tab bar, so it also carries any invites
 * waiting and the way to settings (where signing out is).
 */
export function WelcomeScreen() {
  const styles = useStyles();
  const { colors, space } = useTheme();
  const insets = useSafeAreaInsets();
  const { player } = useAuth();
  const pods = useQuery(podsGetUserPodsOptions());
  const invites = useQuery(podsGetPendingInvitesOptions());
  const { mutateAsync: switchTo } = useSwitchPod();
  const [creating, setCreating] = useState(false);
  const [code, setCode] = useState('');
  const [joining, setJoining] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const podId = player?.current_pod_id ?? null;
  const inPod = !!podId;
  // In a pod already but with none current (a first invite accepted elsewhere): go into it
  const first = !inPod && pods.isFetchedAfterMount && !pods.isFetching ? (pods.data?.[0]?.id ?? null) : null;

  // Once there is a pod, home takes over
  useEffect(() => {
    if (inPod) router.replace('/');
  }, [inPod]);

  const entered = useRef<string | null>(null);
  useEffect(() => {
    if (!first || entered.current === first) return;
    entered.current = first;
    switchTo({ query: { pod_id: first } }).catch(() => {});
  }, [first, switchTo]);

  const join = async () => {
    if (!code.trim() || joining) return;
    setJoining(true);
    setError(null);
    try {
      const { data, error: problem, response } = await podsJoinPod({ body: { code } });
      if (!data) {
        setError(response?.status === 404 ? 'No pod has this code' : apiErrorMessage(problem, "Couldn't join"));
        return;
      }
      showToast(`Joined ${data.pod_name}`);
      await switchTo({ query: { pod_id: data.pod_id } });
    } catch (problem) {
      setError(apiErrorMessage(problem, "Couldn't join"));
    } finally {
      setJoining(false);
    }
  };

  const waiting = invites.data ?? [];

  return (
    <>
      <Screen
        edges={['top', 'left', 'right', 'bottom']}
        testID="welcome"
        // The design has the last button 60 above the screen's edge
        contentStyle={[styles.content, { paddingBottom: Math.max(space[4], 60 - insets.bottom) }]}
        scrollProps={{ automaticallyAdjustKeyboardInsets: true, keyboardDismissMode: 'on-drag' }}
      >
        <View style={styles.settings}>
          <IconButton icon="sliders" label="Settings" variant="plain" href="/me/settings" />
        </View>
        {/* The knot sits 247 down a screen 844 tall, status bar included, and closer on a shorter one */}
        <View style={styles.top}>
          <View style={{ flexBasis: Math.max(0, 247 - insets.top), flexShrink: 1 }} />
          <Image source={KNOT} style={styles.knot} contentFit="contain" accessibilityLabel="PodPal" />
        </View>

        <View style={styles.actions}>
          {waiting.length > 0 ? (
            <Group>
              <InviteList invites={waiting} />
            </Group>
          ) : null}

          <Button icon="plus" block onPress={() => setCreating(true)} testID="welcome-start">
            Start a pod
          </Button>

          <View style={styles.code}>
            <Input
              style={styles.codeBox}
              inputStyle={styles.codeText}
              accessibilityLabel="Invite code"
              placeholder="Invite code"
              value={code}
              onChangeText={(value) => {
                setCode(formatInviteCode(value));
                setError(null);
              }}
              invalid={error != null}
              editable={!joining}
              autoCapitalize="characters"
              autoComplete="off"
              autoCorrect={false}
              spellCheck={false}
              returnKeyType="go"
              onSubmitEditing={() => void join()}
              testID="welcome-code"
              trailing={
                <IconButton
                  icon="arrow"
                  label="Join"
                  variant="plain"
                  size="s"
                  iconSize={20}
                  disabled={joining}
                  onPress={() => void join()}
                  style={[styles.go, !code && styles.goIdle]}
                />
              }
            />
            {error ? (
              <Text variant="caption" style={{ color: colors.signalLoss }} accessibilityRole="alert" accessibilityLiveRegion="polite">
                {error}
              </Text>
            ) : null}
          </View>

          <Button variant="ghost" icon="play" block href={{ pathname: '/tracker', params: { mode: 'quick' } }}>
            Quick game
          </Button>
        </View>
      </Screen>

      <NewPodSheet open={creating} onClose={() => setCreating(false)} />
    </>
  );
}

const useStyles = makeStyles(({ space }) => ({
  content: { flexGrow: 1, paddingHorizontal: space.gutter + space[1] },
  settings: { position: 'absolute', top: 6, right: space[2], zIndex: 1 },
  top: { flexGrow: 1, flexShrink: 1, flexBasis: 0, alignItems: 'center', minHeight: 176 + space[6], paddingBottom: space[6] },
  knot: { width: 176, height: 176 },
  actions: { gap: space[3] },
  code: { gap: 6 },
  codeBox: { height: 52 },
  codeText: { letterSpacing: 1, fontVariant: ['tabular-nums'] },
  go: { marginRight: -6 },
  goIdle: { opacity: 0.5 },
}));
