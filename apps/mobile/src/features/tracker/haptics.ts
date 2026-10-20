import { COMMANDER_DAMAGE_LETHAL, type ActiveGameState } from '@podpal/core';
import * as Haptics from 'expo-haptics';

/** Fire-and-forget: haptics are best-effort (unsupported devices reject) */
function fire(promise: Promise<void>) {
  promise.catch(() => {});
}

export function lifeTickHaptic() {
  fire(Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light));
}

export function holdTickHaptic() {
  fire(Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium));
}

export function lethalHaptic() {
  fire(Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning));
}

export function eliminationHaptic() {
  fire(Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error));
}

export function selectionHaptic() {
  fire(Haptics.selectionAsync());
}

/** Haptic for the transition prev -> next: elimination beats lethal beats a tick */
export function hapticForTransition(prev: ActiveGameState, next: ActiveGameState, isHold: boolean) {
  const positions = Object.keys(next.playerStates).map(Number);
  if (positions.some((p) => next.playerStates[p].eliminated && !prev.playerStates[p]?.eliminated)) {
    eliminationHaptic();
    return;
  }
  const crossedLethal = positions.some((p) =>
    Object.entries(next.playerStates[p].commanderDamage ?? {}).some(
      ([from, damage]) =>
        damage >= COMMANDER_DAMAGE_LETHAL && (prev.playerStates[p]?.commanderDamage?.[from] ?? 0) < COMMANDER_DAMAGE_LETHAL,
    ),
  );
  if (crossedLethal) {
    lethalHaptic();
    return;
  }
  if (isHold) holdTickHaptic();
  else lifeTickHaptic();
}
