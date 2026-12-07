import { useId, useRef, type InputHTMLAttributes, type MouseEvent, type ReactNode, type Ref } from 'react';

import { Icon, type IconName } from './Icon';
import { cx } from './internal/cx';

export interface FieldProps {
  label: ReactNode;
  /** The id of the control inside, so the label focuses it. */
  htmlFor?: string;
  /** What is wrong with the value. Shown under the control. */
  error?: ReactNode;
  /** The id given to the error line, for the control's aria-describedby. */
  errorId?: string;
  className?: string;
  children: ReactNode;
}

/** A label over a control, with the error under it. `TextField` is this around an `Input`. */
export function Field({ label, htmlFor, error, errorId, className, children }: FieldProps) {
  return (
    <div className={cx('pp-field', className)}>
      <label className="pp-field__label" htmlFor={htmlFor}>
        {label}
      </label>
      {children}
      {error ? (
        <span className="pp-field__error" id={errorId} role="alert">
          {error}
        </span>
      ) : null}
    </div>
  );
}

export interface InputProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'size'> {
  /** An icon at the start: search, link. */
  icon?: IconName;
  /** After the text: an arrow, a clear button. */
  trailing?: ReactNode;
  /** Draws the error outline. */
  invalid?: boolean;
  ref?: Ref<HTMLInputElement>;
}

/** A text input in its box. `className` styles the box; everything else an `<input>` takes goes straight to it. */
export function Input({ icon, trailing, invalid, className, disabled, ref, ...rest }: InputProps) {
  const input = useRef<HTMLInputElement | null>(null);

  const setRef = (node: HTMLInputElement | null) => {
    input.current = node;
    if (typeof ref === 'function') ref(node);
    else if (ref) ref.current = node;
  };

  // A press anywhere on the box goes to the input, except on a control placed inside it
  const onBoxClick = (event: MouseEvent<HTMLDivElement>) => {
    const target = event.target as HTMLElement;
    if (target !== input.current && !target.closest('button, a, input, select, textarea')) input.current?.focus();
  };

  return (
    <div className={cx('pp-input', invalid && 'pp-input--error', disabled && 'pp-input--disabled', className)} onClick={onBoxClick}>
      {icon ? <Icon name={icon} size={18} className="pp-input__icon" /> : null}
      <input ref={setRef} className="pp-input__control" disabled={disabled} aria-invalid={invalid || undefined} {...rest} />
      {trailing}
    </div>
  );
}

export interface TextFieldProps extends InputProps {
  label: ReactNode;
  /** What is wrong with the value. Shown under the input, which gets the error outline. */
  error?: ReactNode;
  /** Class for the whole field (label, box and error). */
  fieldClassName?: string;
}

/** A labelled text input with its error message. */
export function TextField({ label, error, fieldClassName, id, ...input }: TextFieldProps) {
  const generated = useId();
  const inputId = id ?? generated;
  const errorId = `${inputId}-error`;
  return (
    <Field label={label} htmlFor={inputId} error={error} errorId={errorId} className={fieldClassName}>
      <Input {...input} id={inputId} invalid={Boolean(error) || input.invalid} aria-describedby={error ? errorId : input['aria-describedby']} />
    </Field>
  );
}
