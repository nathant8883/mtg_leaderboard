import { Segmented } from '@/ui';

/** A segmented control that switches what is shown. New screens use `Segmented` (or `Tabs`) from the kit. */
export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
}: {
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
}) {
  return <Segmented options={options} value={value} onChange={onChange} kind="tabs" />;
}
