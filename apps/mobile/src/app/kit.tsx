import { Redirect, useLocalSearchParams } from 'expo-router';

import { DEV_LOGIN_ENABLED } from '@/lib/config';
import { KitGallery } from '@/ui/gallery/KitGallery';

/**
 * The kit gallery, for the build team: development builds, and the browser preview
 * (which is built with the dev login on). `/kit?t=1500` holds the pulse strip at that moment.
 */
export default function KitRoute() {
  const { t } = useLocalSearchParams<{ t?: string }>();
  if (!__DEV__ && !DEV_LOGIN_ENABLED) return <Redirect href="/" />;
  const pulseAt = t != null && t !== '' && Number.isFinite(Number(t)) ? Number(t) : undefined;
  return <KitGallery pulseAt={pulseAt} />;
}
