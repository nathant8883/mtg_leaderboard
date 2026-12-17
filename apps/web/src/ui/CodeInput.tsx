import { type ClipboardEvent, type CSSProperties, type InputHTMLAttributes, type Ref, type SyntheticEvent } from 'react';

import { cx } from './internal/cx';

export interface CodeInputProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange' | 'size' | 'maxLength' | 'type'> {
  /** How many characters the code has: one box each. */
  length: number;
  /** The characters so far, without separators. */
  value: string;
  /** Called with the characters: letters and digits in capitals, at most `length`. */
  onChange: (value: string) => void;
  /** Draws the error outline on every box. */
  invalid?: boolean;
  ref?: Ref<HTMLInputElement>;
}

/** Letters and digits only, in capitals. */
function clean(raw: string): string {
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, '');
}

/** Keeps the caret after the last character: the code is typed and rubbed out from its end. */
function caretToEnd(event: SyntheticEvent<HTMLInputElement>) {
  const input = event.currentTarget;
  const end = input.value.length;
  if (input.selectionStart !== end || input.selectionEnd !== end) input.setSelectionRange(end, end);
}

/**
 * A short code typed into a row of boxes, one character each. One real input lies over the
 * boxes, so typing, backspace, paste, autofill and the phone's keyboard all work as in any
 * field; a pasted code with separators ("KTR-492") fills the boxes from the start.
 */
export function CodeInput({ length, value, onChange, invalid, disabled, className, style, ref, onFocus, onSelect, onPaste, ...rest }: CodeInputProps) {
  const chars = clean(value).slice(0, length);
  // The box the next character goes in, ringed while the field has focus; the last once all are full
  const next = Math.min(chars.length, length - 1);

  const paste = (event: ClipboardEvent<HTMLInputElement>) => {
    onPaste?.(event);
    if (event.defaultPrevented) return;
    const pasted = clean(event.clipboardData.getData('text'));
    if (!pasted) return;
    event.preventDefault();
    // A whole code replaces what is there; a piece carries on from it
    onChange((pasted.length >= length ? pasted : chars + pasted).slice(0, length));
  };

  return (
    <div
      className={cx('pp-code', invalid && 'pp-code--error', disabled && 'pp-code--disabled', className)}
      style={{ ...style, ['--pp-code-length' as string]: length } as CSSProperties}
    >
      {Array.from({ length }, (_, index) => (
        <span key={index} className={cx('pp-code__box', index === next && 'pp-code__box--next')} aria-hidden="true">
          {chars[index] ?? ''}
        </span>
      ))}
      <input
        ref={ref}
        className="pp-code__control"
        type="text"
        value={chars}
        disabled={disabled}
        aria-invalid={invalid || undefined}
        autoCapitalize="characters"
        autoComplete="off"
        autoCorrect="off"
        spellCheck={false}
        {...rest}
        onChange={(event) => onChange(clean(event.target.value).slice(0, length))}
        onPaste={paste}
        onFocus={(event) => {
          caretToEnd(event);
          onFocus?.(event);
        }}
        onSelect={(event) => {
          caretToEnd(event);
          onSelect?.(event);
        }}
      />
    </div>
  );
}
