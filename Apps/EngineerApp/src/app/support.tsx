import { useState } from 'react';
import { Linking, Pressable, View } from 'react-native';
import { ChevronDown, ChevronUp, Mail, Phone } from 'lucide-react-native';
import { cn } from '@aftenza/shared/lib/utils';
import { C, Text } from '@aftenza/shared/ui';
import { InfoPage } from '@/components/InfoPage';

const FAQS = [
  { q: 'How do I join as an engineer?', a: 'Enter your mobile number on the login screen, verify the OTP, fill in your profile and upload your KYC documents. You can sign in once an admin approves your profile.' },
  { q: 'Why am I not receiving job offers?', a: 'Offers reach you only while you are On Duty. Switch Online from the header, allow location and notifications, and make sure your service city and skills are correct in your profile.' },
  { q: 'How do I close a job?', a: 'Fill in the service report (eFSR) with photos and parts used, then ask the customer for the 4-digit closure OTP shown in their app once they are satisfied with the work.' },
  { q: 'When are my earnings credited?', a: 'Earnings are credited to your wallet after the job is approved. Cash you collect from customers is adjusted against your wallet. Request a withdrawal from the Earnings tab.' },
  { q: 'How do I scan a product QR?', a: 'Use Scan to read the QR code on the equipment. It confirms the serial number and shows the product’s warranty and service history.' },
  { q: 'How do I delete my account?', a: 'Go to Profile and tap Delete Account. You need to finish or hand back open jobs and settle any wallet balance first.' },
];

const PHONE = '+91 1800 200 4567';
const EMAIL = 'support@aftenza.com';

export default function Support() {
  const [openFaq, setOpenFaq] = useState(0);

  return (
    <InfoPage title="Help & Support" subtitle="Frequently asked questions & engineer support">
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
