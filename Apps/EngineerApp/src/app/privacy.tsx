import { Database, Lock, MapPin, UserCheck } from 'lucide-react-native';
import { InfoPage, InfoSections } from '@/components/InfoPage';

export default function Privacy() {
  return (
    <InfoPage title="Privacy Policy" subtitle="How your data and location are safeguarded">
      <InfoSections
        sections={[
          {
            icon: Database,
            title: '1. Information We Collect',
            paras: ['We collect the information needed to onboard you as a field engineer and to dispatch and pay for service jobs:'],
            bullets: [
              ['Account Identity:', 'Name, verified phone number, email and service city.'],
              ['KYC Documents:', 'Aadhaar card, driving licence and qualification certificates you upload for verification.'],
              ['Job Records:', 'Job photos, service reports (eFSR), customer sign-off and parts used.'],
              ['Earnings:', 'Wallet balance, payouts and withdrawal details.'],
            ],
          },
          {
            icon: MapPin,
            title: '2. How Location Data Is Used',
            paras: [
              'Your location is shared only while you are On Duty (Online), so we can offer you nearby jobs and show customers your arrival on an active visit. While you are Online, a persistent notification tells you that location is being shared, including when the app is in the background.',
              'Location sharing stops as soon as you go Offline. We do not sell location data to third parties.',
            ],
          },
          {
            icon: Lock,
            title: '3. Data Security & Encryption',
            paras: ['All communications, API endpoints, uploaded documents and session tokens are protected with industry-standard TLS encryption, strict role-based access control and audited database backups. KYC documents are visible only to the admins who verify them.'],
          },
          {
            icon: UserCheck,
            title: '4. Your Rights & Account Deletion',
            paras: ['You may update your profile details or permanently delete your account anytime from the Profile screen. Deletion is available once you have no open jobs and no pending wallet balance; your personal details are then anonymised.'],
          },
        ]}
      />
    </InfoPage>
  );
}
