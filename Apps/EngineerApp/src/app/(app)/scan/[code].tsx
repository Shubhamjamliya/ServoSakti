import { useLocalSearchParams } from 'expo-router';
import ScanScreen from '@/features/ScanScreen';

export default function ScannedCode() {
  const { code } = useLocalSearchParams<{ code: string }>();
  return <ScanScreen code={code} />;
}
