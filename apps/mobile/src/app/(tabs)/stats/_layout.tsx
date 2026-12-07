import { PageStack } from '@/ui';

export const unstable_settings = { anchor: 'index' };

/** The Stats tab. */
export default function StatsLayout() {
  return <PageStack home="/stats" />;
}
