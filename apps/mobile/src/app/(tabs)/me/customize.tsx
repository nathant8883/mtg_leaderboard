import { authSetDiceMutation } from '@podpal/api-client/query';
import { canPickDie, dieOf, type DieId } from '@podpal/core';
import { useMutation } from '@tanstack/react-query';
import { Redirect, Stack } from 'expo-router';
import { useState } from 'react';

import { DiePreview, DieRails, SeatCard } from '@/features/dice/DicePicker';
import { useAuth } from '@/lib/auth/AuthProvider';
import { makeStyles } from '@/theme';
import { Screen, showToast, Text } from '@/ui';

/** Customize: what a player puts on their own seat. For now, the die they roll for first player. */
export default function CustomizeScreen() {
  const styles = useStyles();
  const { player, refreshPlayer } = useAuth();
  const [open, setOpen] = useState<DieId | null>(null);

  const save = useMutation({
    ...authSetDiceMutation(),
    onSuccess: async () => {
      await refreshPlayer();
      setOpen(null);
    },
    onError: () => showToast("Couldn't save"),
  });

  if (!player) return <Redirect href="/me/settings" />;
  const mine = dieOf(player.dice);
  const picker = { hasPlus: player.has_plus === true, current: player.dice };
  const locked = (die: DieId) => !canPickDie(die, picker);

  return (
    <Screen contentStyle={styles.content}>
      <Stack.Screen options={{ title: '' }} />
      <Text variant="displayL" accessibilityRole="header">
        Customize
      </Text>

      <SeatCard name={player.name} die={mine} />
      <DieRails current={mine} locked={locked} onOpen={setOpen} />

      <DiePreview
        die={open}
        current={mine}
        locked={open != null && locked(open)}
        saving={save.isPending}
        onClose={() => setOpen(null)}
        onUse={(die) => save.mutate({ body: { dice: die } })}
      />
    </Screen>
  );
}

const useStyles = makeStyles(({ space }) => ({
  content: { paddingBottom: space[8] },
}));
