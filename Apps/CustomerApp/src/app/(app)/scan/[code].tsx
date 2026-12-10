import { View } from 'react-native';
import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { Ban, Lock, QrCode, SearchX } from 'lucide-react-native';
import { useApi } from '@aftenza/shared/lib/useApi';
import { Button, C, Page, Panel, Screen, Skeleton, Text, type IconType } from '@aftenza/shared/ui';

const MESSAGES: Record<string, [IconType, string, string]> = {
  unregistered: [QrCode, 'Not registered yet', 'This product has not been registered. Ask your service engineer to scan the sticker and register it on your number.'],
  disabled: [Ban, 'Sticker no longer valid', 'This QR sticker was replaced. Ask your service engineer for a new one.'],
  invalid: [SearchX, 'Unknown QR code', 'This QR code does not belong to one of our products.'],
};

/** Where a scanned sticker lands after login: straight to the product for the owner / shared numbers. */
export default function ScanOpen() {
  const { code } = useLocalSearchParams<{ code: string }>();
  const { data, loading, error } = useApi(`/qr/open/${code}`);

  if (data?.status === 'ok') return <Redirect href={`/products/${data.passportId}`} />;
  const [Icon, title, text] = data?.status === 'denied'
    ? [Lock as IconType, 'No access to this product', `It is registered to another mobile number (${data.owner}). Ask the owner to add your number from their app, then scan again.`]
    : MESSAGES[data?.status] || [SearchX as IconType, 'Could not open this QR', error];

  return (
    <Page>
      <Screen back="/" title="Scanned product">
        {loading ? <Skeleton className="h-40" /> : (
          <Panel className="items-center gap-3 py-6">
            <View className="h-12 w-12 items-center justify-center rounded-2xl bg-[#eef4ff]"><Icon size={24} color={C.primary} /></View>
            <Text className="text-center text-[16px] font-bold">{title}</Text>
            <Text className="text-center text-[13px] text-[#5d667a]">{text}</Text>
            <Text className="text-[12px] tracking-wider text-[#8a93a5]">{code}</Text>
            <Button className="self-stretch" onPress={() => router.replace('/products')}>Go to my products</Button>
          </Panel>
        )}
      </Screen>
    </Page>
  );
}
