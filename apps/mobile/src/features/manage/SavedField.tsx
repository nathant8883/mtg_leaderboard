import { useEffect, useRef, useState } from 'react';

import { TextField, type TextFieldProps } from '@/ui';

export interface SavedFieldProps extends Omit<TextFieldProps, 'value' | 'onChangeText' | 'onBlur'> {
  /** What is saved now. */
  value: string;
  /** Saves it; false when it didn't. */
  onSave: (value: string) => Promise<boolean>;
  /** Left empty, it goes back to what it was. */
  required?: boolean;
  /** As it is typed: the initial beside it. */
  onDraft?: (value: string) => void;
}

/** A text field that saves when it is left: by another field, by the keyboard, or by its page closing. */
export function SavedField({ value, onSave, required = false, onDraft, ...field }: SavedFieldProps) {
  // null is the saved value, untouched
  const [draft, setDraft] = useState<string | null>(null);
  const sending = useRef<string | null>(null);

  const commit = async () => {
    if (draft == null) return;
    const next = draft.trim();
    if (next === value.trim() || (required && !next)) {
      setDraft(null);
      onDraft?.(value);
      return;
    }
    if (sending.current === next) return;
    sending.current = next;
    const saved = await onSave(next);
    sending.current = null;
    // Typed on meanwhile: that is the next thing to save
    if (saved) setDraft((now) => (now === draft ? null : now));
  };

  const latest = useRef(commit);
  useEffect(() => {
    latest.current = commit;
  });
  useEffect(() => () => void latest.current(), []);

  return (
    <TextField
      {...field}
      value={draft ?? value}
      onChangeText={(text) => {
        setDraft(text);
        onDraft?.(text);
      }}
      onBlur={() => void commit()}
    />
  );
}
