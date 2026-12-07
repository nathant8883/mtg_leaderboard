import { Redirect } from 'expo-router';

/** Your decks are on your profile now. */
export default function MyDecksScreen() {
  return <Redirect href="/me" />;
}
