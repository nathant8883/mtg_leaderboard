import { useRef, type KeyboardEvent, type ReactNode } from 'react';

import { cx } from './internal/cx';

export interface ChoiceOption<T extends string | number = string> {
  value: T;
  /** Words, a numeral or an icon. Default: the value. */
  label?: ReactNode;
  /** Names an icon-only option for screen readers. */
  ariaLabel?: string;
  disabled?: boolean;
}

type OptionInput<T extends string | number> = ChoiceOption<T> | T;

function normalise<T extends string | number>(options: readonly OptionInput<T>[]): ChoiceOption<T>[] {
  return options.map((option) => (typeof option === 'object' ? option : { value: option }));
}

/** Arrow keys, Home and End move the choice along, skipping disabled options. */
function useRovingKeys<T extends string | number>(options: ChoiceOption<T>[], value: T, onChange: (value: T) => void) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);

  const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    const enabled = options.map((option, index) => ({ option, index })).filter(({ option }) => !option.disabled);
    if (enabled.length === 0) return;
    const at = enabled.findIndex(({ option }) => option.value === value);
    let next: number;
    switch (event.key) {
      case 'ArrowRight':
      case 'ArrowDown':
        next = (at + 1) % enabled.length;
        break;
      case 'ArrowLeft':
      case 'ArrowUp':
        next = (at - 1 + enabled.length) % enabled.length;
        break;
      case 'Home':
        next = 0;
        break;
      case 'End':
        next = enabled.length - 1;
        break;
      default:
        return;
    }
    event.preventDefault();
    const target = enabled[next];
    refs.current[target.index]?.focus();
    if (target.option.value !== value) onChange(target.option.value);
  };

  return { refs, onKeyDown };
}

export interface SegmentedProps<T extends string | number = string> {
  /** The choices: values, or `{ value, label }` for other words or an icon. */
  options: readonly OptionInput<T>[];
  value: T;
  onChange: (value: T) => void;
  /** The big-numeral form: 20, 30, 40. */
  big?: boolean;
  /**
   * `radio` when it sets a value (life, players); `tabs` when it switches what is shown below
   * (Decks, Games, Rivals). Changes only what screen readers are told.
   */
  kind?: 'radio' | 'tabs';
  /** Names the control for screen readers. */
  label?: string;
  /**
   * With `kind="tabs"`: each option is given the id `${idBase}-tab-${value}` and points at a
   * panel with the id `${idBase}-panel-${value}`.
   */
  idBase?: string;
  className?: string;
}

/** A segmented control: a few choices side by side, one of them on. */
export function Segmented<T extends string | number = string>({
  options,
  value,
  onChange,
  big,
  kind = 'radio',
  label,
  idBase,
  className,
}: SegmentedProps<T>) {
  const items = normalise(options);
  const { refs, onKeyDown } = useRovingKeys(items, value, onChange);
  const tabs = kind === 'tabs';
  const hasValue = items.some((item) => item.value === value && !item.disabled);

  return (
    <div className={cx('pp-seg', big && 'pp-seg--big', className)} role={tabs ? 'tablist' : 'radiogroup'} aria-label={label} onKeyDown={onKeyDown}>
      {items.map((item, index) => {
        const on = item.value === value;
        return (
          <button
            key={String(item.value)}
            ref={(node) => {
              refs.current[index] = node;
            }}
            type="button"
            role={tabs ? 'tab' : 'radio'}
            aria-selected={tabs ? on : undefined}
            aria-checked={tabs ? undefined : on}
            aria-label={item.ariaLabel}
            id={tabs && idBase ? `${idBase}-tab-${item.value}` : undefined}
            aria-controls={tabs && idBase ? `${idBase}-panel-${item.value}` : undefined}
            tabIndex={on || (!hasValue && index === 0) ? 0 : -1}
            disabled={item.disabled}
            className={cx('pp-seg__opt', on && 'pp-seg__opt--on')}
            onClick={() => {
              if (!on) onChange(item.value);
            }}
          >
            {item.label ?? item.value}
          </button>
        );
      })}
    </div>
  );
}

export interface TabsProps<T extends string | number = string> {
  /** The tabs: values, or `{ value, label }` for other words. */
  tabs: readonly OptionInput<T>[];
  value: T;
  onChange: (value: T) => void;
  /** Names the tab list for screen readers. */
  label?: string;
  /** Each tab is given the id `${idBase}-tab-${value}` and points at a panel with the id `${idBase}-panel-${value}`. */
  idBase?: string;
  className?: string;
}

/** Text tabs with an accent underline, as on Stats: Trends, Decks, Combat, Rivals, Insights. */
export function Tabs<T extends string | number = string>({ tabs, value, onChange, label, idBase, className }: TabsProps<T>) {
  const items = normalise(tabs);
  const { refs, onKeyDown } = useRovingKeys(items, value, onChange);
  const hasValue = items.some((item) => item.value === value && !item.disabled);

  return (
    <div className={cx('pp-tabs', className)} role="tablist" aria-label={label} onKeyDown={onKeyDown}>
      {items.map((item, index) => {
        const on = item.value === value;
        return (
          <button
            key={String(item.value)}
            ref={(node) => {
              refs.current[index] = node;
            }}
            type="button"
            role="tab"
            aria-selected={on}
            aria-label={item.ariaLabel}
            id={idBase ? `${idBase}-tab-${item.value}` : undefined}
            aria-controls={idBase ? `${idBase}-panel-${item.value}` : undefined}
            tabIndex={on || (!hasValue && index === 0) ? 0 : -1}
            disabled={item.disabled}
            className={cx('pp-tabs__tab', on && 'pp-tabs__tab--on')}
            onClick={() => {
              if (!on) onChange(item.value);
            }}
          >
            {item.label ?? item.value}
          </button>
        );
      })}
    </div>
  );
}
