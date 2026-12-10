import { Clock, FileCheck2, MapPin, ShieldAlert, ShieldCheck } from 'lucide-react-native';
import { InfoPage, InfoSections } from '@/components/InfoPage';

export default function Terms() {
  return (
    <InfoPage title="Terms & Conditions" subtitle="Aftenza FieldForce Service Network Policies">
      <InfoSections
        sections={[
          {
            icon: Clock,
            title: '1. Service Level Agreements (SLA & TAT)',
            paras: ['Our partner network operates with standard SLA response and turnaround windows based on the urgency of the breakdown:'],
            bullets: [
              ['Urgent Priority:', 'Response within 8 hours.'],
              ['High Priority:', 'Response within 24 hours.'],
              ['Medium Priority:', 'Response within 48 hours.'],
              ['Low Priority / Routine Service:', 'Response within 72 hours.'],
            ],
          },
          {
            icon: ShieldCheck,
            title: '2. Warranty Verification & Genuine Parts',
            paras: [
              'Warranty coverage is validated against the registered product passport, equipment serial number, and verified purchase invoice.',
              'All replacement spares installed by certified field engineers are 100% genuine OEM-approved parts with direct manufacturer backing.',
            ],
          },
          {
            icon: MapPin,
            title: '3. Service Zones & Site Access',
            paras: ['Field engineer visits are scheduled to verified site locations picked on the map. Customers must provide reasonable and safe site access for engineers during normal operational hours.'],
          },
          {
            icon: FileCheck2,
            title: '4. Service Sign-off & Closure OTP',
            paras: ['Job completion is certified via a secure 4-digit OTP provided by the customer at the site. Providing the OTP verifies that equipment testing and maintenance have met satisfactory standards.'],
          },
          {
            icon: ShieldAlert,
            title: '5. Warranty Exclusions',
            paras: ['Warranty does not cover damages caused by external electrical surges, improper installation by uncertified technicians, water logging, physical impact, or unapproved modifications.'],
          },
        ]}
      />
    </InfoPage>
  );
}
