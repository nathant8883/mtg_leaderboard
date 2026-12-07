import { seasonsGetSeasonRecapOptions } from '@podpal/api-client/query';
import { nightColors } from '@podpal/tokens';
import { useQuery } from '@tanstack/react-query';
import { Redirect, router, Stack, useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';

import { RecapView } from '@/features/stats/RecapView';

/** A season's recap at its own address. 0 is the Founder's Season. */
export default function SeasonRecapScreen() {
  const { season } = useLocalSearchParams<{ season: string }>();
  const number = Number(season);
  const known = season != null && season !== '' && Number.isInteger(number) && number >= 0;
  const recap = useQuery({ ...seasonsGetSeasonRecapOptions({ path: { season_number: known ? number : 0 } }), enabled: known, retry: false });

  if (!known || (recap.isError && !recap.data)) return <Redirect href="/seasons" />;

  // Back to where it was opened from; opened cold, to the seasons list
  const close = () => (router.canGoBack() ? router.back() : router.replace('/seasons'));

  return (
    <>
      <Stack.Screen options={{ headerShown: false, animation: 'fade' }} />
      {recap.data ? <RecapView recap={recap.data} onClose={close} /> : <View style={{ flex: 1, backgroundColor: nightColors.bgCanvas }} />}
    </>
  );
}
