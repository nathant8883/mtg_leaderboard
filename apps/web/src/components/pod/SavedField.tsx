import { useEffect, useRef, useState } from 'react';

import { TextField, type TextFieldProps } from '../../ui';

export interface SavedFieldProps extends Omit<TextFieldProps, 'value' | 'onChange' | 'onBlur' | 'onKeyDown'> {
  /** What is saved now. */
  value: string;
  /** Saves it. False when it could not be: the field goes back to what is saved. */
  onSave: (value: string) => Promise<boolean>;
  /** An empty field goes back to what is saved. */
  required?: boolean;
}

/** A text field that saves when it is left: by pressing elsewhere, by Enter, or with its page or sheet. */
export function SavedField({ value, onSave, required, ...rest }: SavedFieldProps) {
  const [text, setText] = useState(value);
  // What was last sent, so leaving twice doesn't send twice
  const sent = useRef(value);

  const leave = () => {
    const next = text.trim();
    if (next === sent.current) return;
    if (!next && required) {
      setText(sent.current);
      return;
    }
    const before = sent.current;
    sent.current = next;
    void onSave(next).then((saved) => {
      if (saved) return;
      sent.current = before;
      setText(before);
    });
  };

  // Gone without a blur (Back, Escape): saved all the same
  const latest = useRef(leave);
  useEffect(() => {
    latest.current = leave;
  });
  useEffect(() => () => latest.current(), []);

  return (
    <TextField
      {...rest}
      value={text}
      onChange={(event) => setText(event.target.value)}
      onBlur={leave}
      onKeyDown={(event) => {
        if (event.key === 'Enter') event.currentTarget.blur();
      }}
    />
  );
}
