/**
 * What the tab bar's play disc does. With nothing saved it starts a game at once: a new game
 * for a player in a pod, Quick Play for one without. With a game saved it asks first, with
 * the choices the Track tab had: Resume, New game, Quick Play. Starting over a saved game
 * still asks before discarding it.
 */
import { router } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { Alert } from 'react-native';

import { clearSavedMatch, loadSavedMatch } from '@/features/tracker/savedMatch';
import type { TrackerMode } from '@/features/tracker/TrackerSession';
import { useAuth } from '@/lib/auth/AuthProvider';
import { makeStyles } from '@/theme';
import { Button, Sheet } from '@/ui';

function openTracker(mode: TrackerMode) {
  router.push({ pathname: '/tracker', params: { mode } });
}

/** `onPlay` goes on the disc; `sheet` is mounted beside the tabs. */
export function usePlayEntry(): { onPlay: () => void; sheet: ReactNode } {
  const styles = useStyles();
  const { player } = useAuth();
  const [choosing, setChoosing] = useState(false);
  const hasPod = !!player?.current_pod_id;

  const onPlay = () => {
    void loadSavedMatch().then((saved) => {
      if (saved) setChoosing(true);
      else openTracker(hasPod ? 'new' : 'quick');
    });
  };

  const go = (mode: TrackerMode) => {
    setChoosing(false);
    openTracker(mode);
  };

  /** A new game replaces the saved one, so confirm first */
  const startOver = (mode: 'new' | 'quick') =>
    Alert.alert('Discard saved game?', undefined, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Discard', style: 'destructive', onPress: () => void clearSavedMatch().then(() => go(mode)) },
    ]);

  const sheet = (
    <Sheet open={choosing} onClose={() => setChoosing(false)} title="Play" contentStyle={styles.choices}>
      <Button onPress={() => go('resume')}>Resume</Button>
      {hasPod ? (
        <Button variant="secondary" onPress={() => startOver('new')}>
          New game
        </Button>
      ) : null}
      <Button variant="secondary" onPress={() => startOver('quick')}>
        Quick Play
      </Button>
    </Sheet>
  );

  return { onPlay, sheet };
}

const useStyles = makeStyles(({ space }) => ({
  choices: { gap: space[3], paddingTop: space[2] },
}));
