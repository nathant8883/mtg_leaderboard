import * as AppleAuthentication from 'expo-apple-authentication';
import { router } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { LAUNCH_INKS, LAUNCH_WORDMARK, launchFootLift, launchScene, launchWordmarkSize } from '@podpal/core';
import { useEffect, useState } from 'react';
import { useWindowDimensions, View, type LayoutChangeEvent } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { LoginCards } from '@/features/launch/LoginCards';
import { useAuth } from '@/lib/auth/AuthProvider';
import { API_URL, DEV_LOGIN_ENABLED } from '@/lib/config';
import { makeStyles, useTheme } from '@/theme';
import { Button, Mascot, Press, showToast, Text } from '@/ui';

export default function LoginScreen() {
  const styles = useStyles();
  const { name, radius, colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { signInWithApple, signInDev } = useAuth();
  const [appleAvailable, setAppleAvailable] = useState(false);
  const [busy, setBusy] = useState(false);
  // The screen's size and where the words start, for laying out the cards
  const screen = useWindowDimensions();
  const [wordsTop, setWordsTop] = useState(screen.height);
  const em = launchWordmarkSize(screen.width);
  const { rule } = LAUNCH_WORDMARK;
  const ruleStyle = { width: rule.width, height: rule.height, backgroundColor: colors.accent };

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
      <LoginCards scene={launchScene(screen.width, screen.height, wordsTop)} width={screen.width} height={screen.height} />

      <View
        onLayout={(e: LayoutChangeEvent) => setWordsTop(e.nativeEvent.layout.y)}
        style={[
          styles.foot,
          {
            paddingBottom: Math.max(insets.bottom, launchFootLift(screen.width, screen.height)),
            paddingLeft: Math.max(24, insets.left),
            paddingRight: Math.max(24, insets.right),
          },
        ]}
      >
        <View style={styles.brand}>
          <View style={styles.wordmark} accessible accessibilityRole="header" accessibilityLabel="PodPal">
            {/* Cream on the night canvas, the page's own ink by day */}
            <Text style={[styles.word, { fontSize: em, lineHeight: em * 1.05, letterSpacing: em * -0.01, color: name === 'night' ? LAUNCH_INKS.cream : colors.textPrimary }]}>
              P
            </Text>
            <Mascot
              size={em * LAUNCH_WORDMARK.mascot}
              style={{
                marginLeft: em * LAUNCH_WORDMARK.before,
                marginRight: em * LAUNCH_WORDMARK.after,
                transform: [{ translateY: em * LAUNCH_WORDMARK.drop }],
              }}
            />
            <Text style={[styles.word, { fontSize: em, lineHeight: em * 1.05, letterSpacing: em * -0.01, color: name === 'night' ? LAUNCH_INKS.cream : colors.textPrimary }]}>
              dPal
            </Text>
          </View>
          <View style={[styles.tagline, { gap: rule.gap }]}>
            <View style={ruleStyle} />
            <Text style={styles.taglineWords} numberOfLines={1}>
              {LAUNCH_WORDMARK.tagline}
            </Text>
            <View style={ruleStyle} />
          </View>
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
          <Press role="link" hitSlop={12} onPress={() => void WebBrowser.openBrowserAsync(`${API_URL}/privacy`)}>
            <Text variant="caption" color="textTertiary">
              Privacy
            </Text>
          </Press>
          <Press role="link" hitSlop={12} onPress={() => void WebBrowser.openBrowserAsync(`${API_URL}/terms`)}>
            <Text variant="caption" color="textTertiary">
              Terms
            </Text>
          </Press>
        </View>
      </View>
    </View>
  );
}

const useStyles = makeStyles(({ colors, space, type }) => ({
  screen: { flex: 1, overflow: 'hidden', backgroundColor: colors.bgCanvas },
  foot: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  brand: { marginBottom: 38 },
  // PodPal, with the wizard for its "o" (sizes from @podpal/core LAUNCH_WORDMARK)
  wordmark: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'center' },
  word: { fontFamily: type.life.fontFamily },
  tagline: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', marginTop: 6 },
  taglineWords: {
    ...type.label,
    flexShrink: 0,
    textTransform: 'uppercase',
    letterSpacing: type.label.fontSize * 0.32,
    // The spacing after the last letter, taken back so the line sits centred
    marginRight: type.label.fontSize * -0.32,
    color: colors.textSecondary,
  },
  actions: { gap: space[3] },
  apple: { height: 52 },
  legal: { height: 56, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space[5] },
}));
