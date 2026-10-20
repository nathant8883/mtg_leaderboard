/** Form rules shared with web's ProfileEditModal, CreatePodModal and DeckForm */

export const NAME_MIN = 3;
export const NAME_MAX = 50;
export const MAX_KILL_MESSAGES = 5;
export const KILL_MESSAGE_MAX = 50;

/** Error for a profile name, or null when valid */
export function profileNameError(value: string): string | null {
  if (!value || value.trim().length < NAME_MIN) return `Name must be at least ${NAME_MIN} characters`;
  if (value.length > NAME_MAX) return `Name must be less than ${NAME_MAX} characters`;
  return null;
}

/** Kill messages after adding `draft`, or null when it can't be added */
export function addKillMessage(messages: string[], draft: string): string[] | null {
  const trimmed = draft.trim();
  if (!trimmed || trimmed.length > KILL_MESSAGE_MAX || messages.length >= MAX_KILL_MESSAGES) return null;
  return [...messages, trimmed];
}

export function deckFormError(name: string, commander: string): string | null {
  if (!name.trim()) return 'Deck name is required';
  if (!commander.trim()) return 'Commander is required';
  return null;
}

export function podNameError(name: string): string | null {
  return name.trim() ? null : 'Pod name is required';
}

export function isEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
}
