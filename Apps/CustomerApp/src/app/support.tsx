import { useState } from 'react';
import { Linking, Pressable, View } from 'react-native';
import { router } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { ChevronDown, ChevronRight, ChevronUp, Mail, Phone, Sparkles } from 'lucide-react-native';
import { useAuth } from '@aftenza/shared/context/AuthContext';
import { cn } from '@aftenza/shared/lib/utils';
import { C, Text } from '@aftenza/shared/ui';
import { InfoPage } from '@/components/InfoPage';

const FAQS = [
  { q: 'How do I raise a service request for my equipment?', a: 'Tap the + button in the bottom bar or "Book Service" on any registered equipment in "My Products". Select the issue, choose your saved address or current GPS, and submit.' },
  { q: 'How many service addresses can I save?', a: 'You can save up to 3 verified service locations (e.g. Home, Office, Site/Plant). Each address is pinned on the map so technicians arrive directly at your equipment.' },
  { q: 'What is the AI Complaint Assistant?', a: 'The AI Assistant lets you describe equipment issues by typing or speaking. It summarises the issue, registers an official complaint with the OEM customer care, and tracks turnaround time (TAT).' },
  { q: 'How do I track my engineer in real time?', a: 'Once a service request is assigned and the engineer starts their visit, open "Track Service" or tap the request in "Active Requests" to see its live status.' },
  { q: 'What is the service closure verification OTP?', a: 'At the end of a service visit, the engineer will ask for a 4-digit OTP shown in your app. Only give this code once you are fully satisfied with the inspection and repair.' },
  { q: 'What if my product warranty has expired?', a: 'You can still raise service requests for expired products. Certified partner engineers are dispatched with OEM rate cards and a transparent estimate you approve before repairs.' },
];

const PHONE = '+91 1800 200 4567';
const EMAIL = 'support@aftenza.com';

export default function Support() {
  const { user } = useAuth();
  const [openFaq, setOpenFaq] = useState(0);

  return (
    <InfoPage title="Help & Support" subtitle="Frequently asked questions & customer care">
      {user && (
        <LinearGradient colors={['#1456d8', '#1e61ea']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={{ borderRadius: 16, padding: 16, gap: 8 }}>
          <View className="flex-row items-center gap-2">
            <View className="h-8 w-8 items-center justify-center rounded-xl bg-white/20"><Sparkles size={16} color="#fff" /></View>
            <Text className="text-[15px] font-bold text-white">AI Complaint Assistant</Text>
          </View>
          <Text className="text-[12px] leading-relaxed text-blue-100">Need help registering an official complaint with an OEM brand? Describe your issue and we register it automatically.</Text>
          <Pressable onPress={() => router.push('/complaints')} className="flex-row items-center gap-1.5 self-start rounded-xl bg-white px-3 py-1.5">
            <Text className="text-[12px] font-bold text-[#1456d8]">Open AI Assistant</Text>
            <ChevronRight size={14} color={C.primary} />
          </Pressable>
        </LinearGradient>
      )}

      <View className="gap-3 rounded-2xl border border-[#e5ebf5] bg-white p-4">
        <Text className="text-[14px] font-bold">Direct Support Channels</Text>
        <View className="flex-row gap-2">
          <Pressable onPress={() => Linking.openURL(`tel:${PHONE.replace(/\s/g, '')}`)} className="flex-1 gap-1 rounded-xl border border-[#e2e8f0] bg-[#fafbfd] p-3">
            <View className="flex-row items-center gap-1.5"><Phone size={16} color={C.primary} /><Text className="text-[12px] font-bold text-[#1456d8]">Phone Support</Text></View>
            <Text className="text-[12px] font-semibold">{PHONE}</Text>
            <Text className="text-[11px] text-[#8a94a6]">Mon - Sat: 9 AM - 7 PM</Text>
          </Pressable>
          <Pressable onPress={() => Linking.openURL(`mailto:${EMAIL}`)} className="flex-1 gap-1 rounded-xl border border-[#e2e8f0] bg-[#fafbfd] p-3">
            <View className="flex-row items-center gap-1.5"><Mail size={16} color={C.primary} /><Text className="text-[12px] font-bold text-[#1456d8]">Email Support</Text></View>
            <Text className="truncate text-[12px] font-semibold">{EMAIL}</Text>
            <Text className="text-[11px] text-[#8a94a6]">Response within 24 hrs</Text>
          </Pressable>
        </View>
      </View>

      <View className="gap-3 rounded-2xl border border-[#e5ebf5] bg-white p-4">
        <Text className="text-[14px] font-bold">Frequently Asked Questions</Text>
        <View>
          {FAQS.map((faq, i) => {
            const isOpen = openFaq === i;
            return (
              <View key={faq.q} className={cn('py-2.5', i > 0 && 'border-t border-[#f0f4fa]')}>
                <Pressable onPress={() => setOpenFaq(isOpen ? -1 : i)} className="flex-row items-center justify-between gap-2">
                  <Text className={cn('flex-1 text-[12.5px] font-semibold', isOpen && 'text-[#1456d8]')}>{faq.q}</Text>
                  {isOpen ? <ChevronUp size={16} color={C.primary} /> : <ChevronDown size={16} color="#8a94a6" />}
                </Pressable>
                {isOpen && <Text className="mt-1.5 text-[12px] leading-relaxed text-[#5d667a]">{faq.a}</Text>}
              </View>
            );
          })}
        </View>
      </View>
    </InfoPage>
  );
}
