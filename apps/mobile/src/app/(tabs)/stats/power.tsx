import { Redirect, useLocalSearchParams } from 'expo-router';

/** The rankings' old address, `/stats/power?deck=`, now Stats' Power tab. */
export default function PowerRoute() {
  const { deck } = useLocalSearchParams<{ deck?: string }>();
  return <Redirect href={{ pathname: '/stats', params: deck ? { tab: 'power', deck } : { tab: 'power' } }} />;
}
