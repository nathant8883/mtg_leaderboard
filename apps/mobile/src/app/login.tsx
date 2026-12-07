import * as AppleAuthentication from 'expo-apple-authentication';
import { router } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ArtWall } from '@/features/launch/ArtWall';
import { Knot } from '@/features/launch/Knot';
import { useAuth } from '@/lib/auth/AuthProvider';
import { API_URL, DEV_LOGIN_ENABLED } from '@/lib/config';
import { makeStyles, useTheme } from '@/theme';
import { Button, showToast, Text } from '@/ui';

export default function LoginScreen() {
  const styles = useStyles();
  const { name, radius } = useTheme();
  const insets = useSafeAreaInsets();
  const { signInWithApple, signInDev } = useAuth();
  const [appleAvailable, setAppleAvailable] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void AppleAuthentication.isAvailableAsync().then(setAppleAvailable);
  }, []);

  const run = async (signIn: () => Promise<void>) => {
    setBusy(true);
    try {
      await signIn();
    } catch (e) {
      // Cancelling the Apple sheet isn't an error worth showing
      if ((e as { code?: string }).code !== 'ERR_REQUEST_CANCELED') showToast("Couldn't sign in");
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={styles.screen}>
      <ArtWall />

      <View style={[styles.foot, { paddingBottom: insets.bottom, paddingLeft: Math.max(24, insets.left), paddingRight: Math.max(24, insets.right) }]}>
        <View style={styles.brand}>
          <Knot size={84} style={styles.logo} />
          <Text style={styles.wordmark} accessibilityRole="header">
            PodPal
          </Text>
        </View>

        <View style={styles.actions}>
          {appleAvailable ? (
            // Apple's own button, in the shape and the ink of the app's primary button
            <AppleAuthentication.AppleAuthenticationButton
              buttonType={AppleAuthentication.AppleAuthenticationButtonType.CONTINUE}
              buttonStyle={
                name === 'night'
                  ? AppleAuthentication.AppleAuthenticationButtonStyle.WHITE
                  : AppleAuthentication.AppleAuthenticationButtonStyle.BLACK
              }
              cornerRadius={radius.sm}
              style={styles.apple}
              onPress={() => void run(signInWithApple)}
            />
          ) : null}
          {DEV_LOGIN_ENABLED ? (
            <Button variant="secondary" loading={busy} onPress={() => void run(signInDev)}>
              Dev login
            </Button>
          ) : null}
          <Button variant="secondary" onPress={() => router.push({ pathname: '/tracker', params: { mode: 'quick' } })}>
            Play without signing in
          </Button>
        </View>

        <View style={styles.legal}>
          <Pressable accessibilityRole="link" hitSlop={12} onPress={() => void WebBrowser.openBrowserAsync(`${API_URL}/privacy`)}>
            <Text variant="caption" color="textTertiary">
              Privacy
            </Text>
          </Pressable>
          <Pressable accessibilityRole="link" hitSlop={12} onPress={() => void WebBrowser.openBrowserAsync(`${API_URL}/terms`)}>
            <Text variant="caption" color="textTertiary">
              Terms
            </Text>
          </Pressable>
        </View>
      </View>
    </View>
  );
}

const useStyles = makeStyles(({ colors, space, type }) => ({
  screen: { flex: 1, overflow: 'hidden', backgroundColor: colors.bgCanvas },
  foot: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  brand: { marginHorizontal: space[1], marginBottom: 38 },
  logo: { marginBottom: 14 },
  wordmark: { fontFamily: type.life.fontFamily, fontSize: 64, lineHeight: 58, letterSpacing: -1.28, color: colors.textPrimary },
  actions: { gap: space[3] },
  apple: { height: 52 },
  legal: { height: 56, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space[5] },
}));
