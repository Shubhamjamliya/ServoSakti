import { BadgeCheck, Clock, FileCheck2, ShieldCheck, Wallet } from 'lucide-react-native';
import { InfoPage, InfoSections } from '@/components/InfoPage';

export default function Terms() {
  return (
    <InfoPage title="Terms & Conditions" subtitle="Aftenza FieldForce engineer partner policies">
      <InfoSections
        sections={[
          {
            icon: BadgeCheck,
            title: '1. Onboarding & Verification',
            paras: ['You can accept jobs only after an admin has verified your KYC documents and approved your profile. Keep your documents and skills up to date; changes to your profile are reviewed again before they apply.'],
          },
          {
            icon: Clock,
            title: '2. Job Offers & Response Times',
            paras: ['Job offers reach you while you are On Duty. Accept or decline each offer within the time shown. Once you accept, reach the customer site within the agreed slot and keep the job status updated in the app.'],
          },
          {
            icon: ShieldCheck,
            title: '3. Genuine Parts & Safe Work',
            paras: [
              'Install only genuine OEM-approved spare parts and record every part used against the job.',
              'Follow safe working practices on site and respect the customer’s premises and equipment.',
            ],
          },
          {
            icon: FileCheck2,
            title: '4. Service Report & Closure OTP',
            paras: ['Complete the electronic service report (eFSR) with photos for every visit. A job is closed only with the 4-digit OTP the customer gives you after they are satisfied. Never ask for the OTP before the work is done.'],
          },
          {
            icon: Wallet,
            title: '5. Earnings & Payouts',
            paras: ['Earnings for a job are credited to your wallet after the job is approved. Cash collected from customers is adjusted against your wallet. Withdrawals are processed by the admin to your registered account.'],
          },
        ]}
      />
    </InfoPage>
  );
}
