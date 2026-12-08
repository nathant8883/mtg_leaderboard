/** Linking the player's Discord account, from the link the Pod Pal bot sends in Discord. */
import { discordLinkMutation, discordLinkPreviewOptions } from '@podpal/api-client/query';
import { useMutation, useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { View } from 'react-native';

import { apiErrorMessage } from '@/features/manage/apiError';
import { useAuth } from '@/lib/auth/AuthProvider';
import { makeStyles } from '@/theme';
import { Avatar, Button, EmptyState, Loading, Screen, showToast, Text } from '@/ui';

export function DiscordLink({ token }: { token: string }) {
  const styles = useStyles();
  const { refreshPlayer } = useAuth();
  const preview = useQuery({ ...discordLinkPreviewOptions({ query: { t: token } }), enabled: !!token, retry: false });
  const link = useMutation({
    ...discordLinkMutation(),
    onSuccess: async () => {
      await refreshPlayer();
      showToast('Discord linked');
      router.replace('/me/settings');
    },
    onError: (error) => showToast(apiErrorMessage(error, "Couldn't link Discord")),
  });

  if (!token || preview.isError) {
    return (
      <Screen>
        <EmptyState icon="link" title={token ? apiErrorMessage(preview.error, "This link isn't valid") : "This link isn't valid"} style={styles.empty}>
          <Button size="s" onPress={() => router.replace('/')}>
            Home
          </Button>
        </EmptyState>
      </Screen>
    );
  }

  if (!preview.data) {
    return (
      <Screen>
        <Loading />
      </Screen>
    );
  }

  const name = preview.data.discord_username;
  return (
    <Screen>
      <View style={styles.who}>
        <Avatar name={name} size="l" decorative />
        <Text variant="displayM" align="center">
          {name}
        </Text>
      </View>
      <Button block style={styles.action} loading={link.isPending} onPress={() => link.mutate({ body: { token } })}>
        Link
      </Button>
    </Screen>
  );
}

const useStyles = makeStyles(({ space }) => ({
  empty: { marginTop: space[4] },
  who: { alignItems: 'center', gap: space[3], marginTop: space[8] },
  action: { marginTop: space[8] },
}));
