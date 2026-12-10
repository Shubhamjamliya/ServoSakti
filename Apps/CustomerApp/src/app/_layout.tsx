import '../global.css';
import { Stack } from 'expo-router';
import { AppRoot } from '@aftenza/shared/AppRoot';

export default function RootLayout() {
  return (
    <AppRoot role="customer" apiUrl={process.env.EXPO_PUBLIC_API_URL} mapsKey={process.env.EXPO_PUBLIC_GOOGLE_MAPS_KEY}>
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: '#f7f9fd' } }} />
    </AppRoot>
  );
}
