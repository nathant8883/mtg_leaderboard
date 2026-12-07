import { Redirect } from 'expo-router';

/** Adding a deck is a sheet over your profile. */
export default function NewDeckScreen() {
  return <Redirect href={{ pathname: '/me', params: { deck: 'new' } }} />;
}
