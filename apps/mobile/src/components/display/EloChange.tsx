import { EloDelta } from '@/ui';

/** A rating's change as a signed figure in the gain or loss colour; nothing for no change. New screens use `EloDelta`. */
export function EloChange({
  change,
}: {
  change: number | null | undefined;
  /** The sign says which way it went; there is no arrow any more. */
  arrow?: boolean;
}) {
  if (change === null || change === undefined || Math.round(change) === 0) return null;
  return <EloDelta value={Math.round(change)} />;
}
