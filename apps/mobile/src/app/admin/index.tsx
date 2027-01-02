import { Redirect, useLocalSearchParams } from 'expo-router';

/** Admin's old address. */
export default function AdminRoute() {
  const params = useLocalSearchParams();
  return <Redirect href={{ pathname: '/all-pods', params }} />;
}
