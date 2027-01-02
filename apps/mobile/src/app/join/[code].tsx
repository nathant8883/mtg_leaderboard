import { Redirect, useLocalSearchParams } from 'expo-router';
import { useEffect } from 'react';

import { keepJoinCode } from '@/features/join/useJoinLink';
import { useAuth } from '@/lib/auth/AuthProvider';

/** A pod's join link, or its QR code. The code is kept; the root navigator uses it once there is somebody signed in. */
export default function JoinRoute() {
  const { code } = useLocalSearchParams<{ code: string }>();
  const { status } = useAuth();
  useEffect(() => {
    if (code) keepJoinCode(code);
  }, [code]);
  // Signed in, joining leaves this page by itself
  return status === 'signedIn' ? null : <Redirect href="/login" />;
}
