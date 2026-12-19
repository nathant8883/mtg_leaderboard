import * as AppleAuthentication from 'expo-apple-authentication';
import { router } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { Image } from 'expo-image';
import { LAUNCH_INKS, LAUNCH_WORDMARK, launchLayout, launchWordmarkSize } from '@podpal/core';
import { useEffect, useState } from 'react';
import { useWindowDimensions, View, type LayoutChangeEvent } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { LoginCards } from '@/features/launch/LoginCards';
import { useAuth } from '@/lib/auth/AuthProvider';
import { API_URL, DEV_LOGIN_ENABLED, GOOGLE_SIGN_IN_ENABLED } from '@/lib/config';
import { makeStyles, useTheme } from '@/theme';
import { Button, Press, showToast, Text } from '@/ui';
import { evenSides } from '@/ui/internal/sideInsets';

const WIZARD = require('@/assets/images/wizard.png');

export default function LoginScreen() {
  const styles = useStyles();
  const { name, radius, colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { signInWithApple, signInWithGoogle, signInDev } = useAuth();
  const [appleAvailable, setAppleAvailable] = useState(false);
  const [busy, setBusy] = useState(false);
  // The screen's size and the height of the words and buttons, for laying out the cards
  const screen = useWindowDimensions();
  const [footHeight, setFootHeight] = useState(0);
  const layout = launchLayout(screen.width, screen.height, footHeight);
  const em = launchWordmarkSize(screen.width);
  const { rule, wizard: pal, taglineType } = LAUNCH_WORDMARK;
  const ruleStyle = { width: rule.width, height: rule.height, backgroundColor: colors.accent };
  // Cream on the night canvas, the page's own ink by day
  const ink = name === 'night' ? LAUNCH_INKS.cream : undefined;
  const word = [styles.word, { fontSize: em, lineHeight: em * LAUNCH_WORDMARK.lineHeight, letterSpacing: em * LAUNCH_WORDMARK.letterSpacing, color: ink ?? colors.textPrimary }];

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
      <LoginCards scene={layout.scene} width={screen.width} height={screen.height} />

      <View
        onLayout={(e: LayoutChangeEvent) => setFootHeight(e.nativeEvent.layout.height)}
        style={[
          styles.foot,
          {
            top: layout.footTop,
            opacity: footHeight ? 1 : 0,
            paddingBottom: insets.bottom,
            paddingLeft: Math.max(24, evenSides(insets).left),
            paddingRight: Math.max(24, evenSides(insets).right),
          },
        ]}
      >
        <View style={styles.wordmark} accessible accessibilityRole="header" accessibilityLabel="PodPal">
          <Text style={word}>P</Text>
          <Image
            source={WIZARD}
            style={{
              width: em * pal.width,
              height: em * pal.height,
              marginLeft: em * pal.before,
              marginRight: em * pal.after,
              zIndex: 1,
              // Its foot sits `drop` below the baseline; the words' line reaches `descent` below it
              marginBottom: em * (LAUNCH_WORDMARK.descent - pal.drop),
            }}
          />
          <Text style={word}>dPal</Text>
        </View>
        <View
          style={[
            styles.tagline,
            { gap: rule.gap, marginTop: (LAUNCH_WORDMARK.taglineTop * em) / LAUNCH_WORDMARK.fontSize, marginBottom: LAUNCH_WORDMARK.taglineBottom },
          ]}
        >
          <View style={ruleStyle} />
          <Text
            style={[
              styles.taglineWords,
              {
                fontSize: taglineType.fontSize,
                lineHeight: taglineType.lineHeight,
                letterSpacing: taglineType.fontSize * taglineType.tracking,
                // The spacing after the last letter, taken back so the line sits centred
                marginRight: -taglineType.fontSize * taglineType.tracking,
                color: ink ?? colors.textSecondary,
              },
            ]}
            numberOfLines={1}
          >
            {LAUNCH_WORDMARK.tagline}
          </Text>
          <View style={ruleStyle} />
        </View>

        <View style={styles.actions}>
          {GOOGLE_SIGN_IN_ENABLED ? (
            <Button icon="google" iconSize={20} loading={busy} onPress={() => void run(signInWithGoogle)}>
              Continue with Google
            </Button>
          ) : null}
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
  // The words and buttons, from the top of the wordmark down (top from @podpal/core launchLayout)
  foot: { position: 'absolute', left: 0, right: 0 },
  // PodPal, with the wizard for its "o" (sizes from @podpal/core LAUNCH_WORDMARK)
  wordmark: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'center' },
  word: { fontFamily: type.life.fontFamily },
  tagline: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
  taglineWords: { fontFamily: type.label.fontFamily, flexShrink: 0, textTransform: 'uppercase' },
  actions: { gap: space[3] },
  apple: { height: 52 },
  legal: { height: 56, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space[5] },
}));
