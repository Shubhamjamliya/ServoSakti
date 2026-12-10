import '../global.css';
// registers the background location task before anything renders
import '@/features/backgroundLocation';
import { Stack } from 'expo-router';
import { AppRoot } from '@aftenza/shared/AppRoot';

export default function RootLayout() {
  return (
    <AppRoot role="engineer" apiUrl={process.env.EXPO_PUBLIC_API_URL} mapsKey={process.env.EXPO_PUBLIC_GOOGLE_MAPS_KEY}>
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: '#f7f9fd' } }} />
    </AppRoot>
  );
}
