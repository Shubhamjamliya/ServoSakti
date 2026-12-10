import { Redirect, useLocalSearchParams } from 'expo-router';

/** QR sticker link (https://aftenza.com/p/<code>) opened in the app: show the product (login first if needed). */
export default function QrEntry() {
  const { code } = useLocalSearchParams<{ code: string }>();
  return <Redirect href={`/scan/${code}`} />;
}
