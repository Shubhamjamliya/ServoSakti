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
            paras: ['We collect personal information necessary to deliver OEM warranty and field engineering services:'],
            bullets: [
              ['Account Identity:', 'Customer name and verified phone number.'],
              ['Equipment Data:', 'Brand, model, serial number, purchase date, and uploaded invoices.'],
              ['Service Locations:', 'Precise GPS coordinates and street addresses saved for equipment sites.'],
            ],
          },
          {
            icon: MapPin,
            title: '2. How Location Data Is Used',
            paras: [
              'Your location data is only accessed when an active service request is created. It is shared solely with the certified field engineer dispatched to your site to ensure accurate, timely navigation.',
              'We do not track your device background location continuously or sell location data to third parties.',
            ],
          },
          {
            icon: Lock,
            title: '3. Data Security & Encryption',
            paras: ['All communications, API endpoints, uploaded invoices, and customer tokens are protected with industry-standard TLS encryption, strict role-based access control, and audited database backups.'],
          },
          {
            icon: UserCheck,
            title: '4. Your Rights & Account Deletion',
            paras: ['You retain full ownership of your data. You may edit your profile details or permanently delete your account and associated product passports anytime from your Account Profile screen.'],
          },
        ]}
      />
    </InfoPage>
  );
}
