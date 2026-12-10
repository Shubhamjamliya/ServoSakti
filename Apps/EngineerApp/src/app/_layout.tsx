import '../global.css';
// registers the background location task before anything renders
import '@/features/backgroundLocation';
// registers the job-offer push task (offer card + ring while the app is closed)
import { OfferAlertsBridge } from '@/features/offerAlerts';
import { Stack } from 'expo-router';
import { AppRoot } from '@aftenza/shared/AppRoot';

export default function RootLayout() {
  return (
    <AppRoot role="engineer" apiUrl={process.env.EXPO_PUBLIC_API_URL} mapsKey={process.env.EXPO_PUBLIC_GOOGLE_MAPS_KEY}>
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: '#f7f9fd' } }} />
      <OfferAlertsBridge />
    </AppRoot>
  );
}
