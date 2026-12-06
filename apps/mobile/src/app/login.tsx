import { legacyColors as colors, legacyRadii as radii, legacySpacing as spacing } from '@podpal/tokens';
import * as AppleAuthentication from 'expo-apple-authentication';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText, Button, Screen } from '@/components/ui';
import { useAuth } from '@/lib/auth/AuthProvider';
import { API_URL, DEV_LOGIN_ENABLED } from '@/lib/config';

export default function LoginScreen() {
  const { signInWithApple, signInDev } = useAuth();
  const [appleAvailable, setAppleAvailable] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    AppleAuthentication.isAvailableAsync().then(setAppleAvailable);
  }, []);

  const run = async (signIn: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await signIn();
    } catch (e) {
      // Cancelling the Apple sheet isn't an error worth showing
      if ((e as { code?: string }).code !== 'ERR_REQUEST_CANCELED') {
        setError('Sign in failed. Check your connection and try again.');
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen scroll={false}>
      <View style={styles.hero}>
        <Image source={require('@/assets/images/icon.png')} style={styles.logo} contentFit="contain" />
        <AppText variant="title">Pod Pal</AppText>
        <AppText variant="muted">Track your Commander games and compete with friends</AppText>
      </View>

      <View style={styles.actions}>
        {appleAvailable && (
          <AppleAuthentication.AppleAuthenticationButton
            buttonType={AppleAuthentication.AppleAuthenticationButtonType.SIGN_IN}
            buttonStyle={AppleAuthentication.AppleAuthenticationButtonStyle.WHITE}
            cornerRadius={radii.md}
            style={styles.appleButton}
            onPress={() => run(signInWithApple)}
          />
        )}
        {DEV_LOGIN_ENABLED && <Button label="Dev Login" variant="secondary" loading={busy} onPress={() => run(signInDev)} />}
        <Button
          label="Quick Play"
          variant="ghost"
          onPress={() => router.push({ pathname: '/tracker', params: { mode: 'quick' } })}
        />
        {error && <AppText style={styles.error}>{error}</AppText>}
      </View>

      <View style={styles.links}>
        <Pressable onPress={() => WebBrowser.openBrowserAsync(`${API_URL}/privacy`)}>
          <AppText variant="muted">Privacy</AppText>
        </Pressable>
        <Pressable onPress={() => WebBrowser.openBrowserAsync(`${API_URL}/terms`)}>
          <AppText variant="muted">Terms</AppText>
        </Pressable>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  hero: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.sm },
  logo: { width: 120, height: 120, marginBottom: spacing.md },
  actions: { gap: spacing.md, paddingBottom: spacing.xl },
  appleButton: { height: 48 },
  error: { color: colors.danger, textAlign: 'center' },
  links: { flexDirection: 'row', justifyContent: 'center', gap: spacing.xl, paddingBottom: spacing.md },
});
