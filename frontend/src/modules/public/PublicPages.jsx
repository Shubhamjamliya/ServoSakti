import { useParams } from 'react-router-dom';
import { BadgeCheck, Clock, Database, ExternalLink, FileCheck2, Mail, Phone, ShieldCheck, Trash2, Wallet, Wrench } from 'lucide-react';
import { ContentBody, useContentPage } from './contentPage';

/**
 * Public pages linked from the Play Store / App Store listings (no login): the engineer app's terms, privacy policy and
 * support, and the account-deletion page for both apps. Same text as the in-app screens (Apps/EngineerApp/src/app).
 */

const PHONE = '+91 1800 200 4567';
const EMAIL = 'servoshaktiapp@gmail.com'; // receives support and account-deletion requests
const APPS = { customer: 'Aftenza', engineer: 'Aftenza Engineer' };

function Shell({ app = 'Aftenza Engineer', title, subtitle, children }) {
  return (
    <div className="min-h-screen bg-[#f6f8fc]">
      <div className="mx-auto max-w-2xl space-y-4 px-4 py-8">
        <div className="border-b border-[#e2e8f0] pb-3">
          <p className="text-[12px] font-semibold uppercase tracking-wide text-[#1456d8]">{app}</p>
          <h1 className="text-[22px] font-bold tracking-tight text-[#0b1324]">{title}</h1>
          {subtitle && <p className="text-[13px] text-[#5d667a]">{subtitle}</p>}
        </div>
        {children}
        <p className="pt-2 text-center text-[11.5px] text-[#8a94a6]">© Aftenza · aftenza.com</p>
      </div>
    </div>
  );
}

export function Sections({ sections }) {
  return (
    <div className="space-y-3">
      {sections.map(({ icon: Icon, title, paras = [], bullets = [] }) => (
        <section key={title} className="space-y-2 rounded-2xl border border-[#e5ebf5] bg-white p-4">
          <h2 className="flex items-center gap-2 text-[14.5px] font-bold text-[#0b1324]"><Icon className="h-4 w-4 text-[#1456d8]" />{title}</h2>
          {paras.map((p) => <p key={p} className="text-[13px] leading-relaxed text-[#5d667a]">{p}</p>)}
          {bullets.length > 0 && (
            <ul className="list-disc space-y-1 pl-5 text-[13px] text-[#5d667a]">
              {bullets.map(([b, rest]) => <li key={b}><b className="text-[#0b1324]">{b}</b> {rest}</li>)}
            </ul>
          )}
        </section>
      ))}
    </div>
  );
}

const Contact = () => (
  <div className="grid gap-2 sm:grid-cols-2">
    <a href={`tel:${PHONE.replace(/\s/g, '')}`} className="rounded-xl border border-[#e2e8f0] bg-white p-3">
      <p className="flex items-center gap-1.5 text-[12px] font-bold text-[#1456d8]"><Phone className="h-4 w-4" />Phone Support</p>
      <p className="text-[13px] font-semibold text-[#0b1324]">{PHONE}</p>
      <p className="text-[11px] text-[#8a94a6]">Mon - Sat: 9 AM - 7 PM</p>
    </a>
    <a href={`mailto:${EMAIL}`} className="rounded-xl border border-[#e2e8f0] bg-white p-3">
      <p className="flex items-center gap-1.5 text-[12px] font-bold text-[#1456d8]"><Mail className="h-4 w-4" />Email Support</p>
      <p className="text-[13px] font-semibold text-[#0b1324]">{EMAIL}</p>
      <p className="text-[11px] text-[#8a94a6]">Response within 24 hrs</p>
    </a>
  </div>
);

export function EngineerTerms() {
  return (
    <Shell title="Terms & Conditions" subtitle="Aftenza FieldForce engineer partner policies">
      <Sections sections={[
        { icon: BadgeCheck, title: '1. Onboarding & Verification', paras: ['You can accept jobs only after an admin has verified your KYC documents and approved your profile. Keep your documents and skills up to date; changes to your profile are reviewed again before they apply.'] },
        { icon: Clock, title: '2. Job Offers & Response Times', paras: ['Job offers reach you while you are On Duty. Accept or decline each offer within the time shown. Once you accept, reach the customer site within the agreed slot and keep the job status updated in the app.'] },
        { icon: ShieldCheck, title: '3. Genuine Parts, Quotes & Safe Work', paras: ['Install only genuine parts and record every part used against the job. Quote repair work and parts only through the app, and start the work only after the customer approves the quote. Never agree a price or payment outside the app.', 'Follow safe working practices on site and respect the customer’s premises and equipment.'] },
        { icon: FileCheck2, title: '4. Service Report & Closure OTP', paras: ['Complete the electronic service report (eFSR) with photos for every visit. A job is closed only with the 4-digit OTP the customer gives you after they are satisfied. Never ask for the OTP before the work is done.'] },
        { icon: Wallet, title: '5. Earnings & Payouts', paras: ['Earnings for a job are credited to your wallet after the job is approved, after Aftenza’s commission. Cash collected from customers is adjusted against your wallet. Withdrawals are processed by the admin to your registered account.'] },
      ]} />
    </Shell>
  );
}

export function EngineerPrivacy() {
  const state = useContentPage('privacy-engineer');
  return (
    <Shell title={state.page?.title || 'Privacy Policy'} subtitle={state.subtitle}>
      <ContentBody state={state} Sections={Sections} />
    </Shell>
  );
}

const FAQS = [
  ['How do I join as an engineer?', 'Enter your mobile number on the login screen, verify the OTP, fill in your profile and upload your KYC documents. You can sign in once an admin approves your profile.'],
  ['Why am I not receiving job offers?', 'Offers reach you only while you are On Duty. Switch Online from the header, allow location and notifications, and make sure your service city and skills are correct in your profile.'],
  ['How do I send a quote?', 'At the site, verify the product (nameplate photo and serial number), then add labour and parts in the job screen and send the quote. The customer approves it in their app before you start the work.'],
  ['How do I close a job?', 'Fill in the service report (eFSR) with photos and parts used, then ask the customer for the 4-digit closure OTP shown in their app once they are satisfied with the work.'],
  ['When are my earnings credited?', 'Earnings are credited to your wallet after the job is approved. Cash you collect from customers is adjusted against your wallet. Request a withdrawal from the Earnings tab.'],
  ['How do I delete my account?', 'Go to Profile and tap Delete Account. You need to finish or hand back open jobs and settle any wallet balance first.'],
];

export function EngineerSupport() {
  return (
    <Shell title="Help & Support" subtitle="Frequently asked questions & engineer support">
      <Contact />
      <div className="space-y-2 rounded-2xl border border-[#e5ebf5] bg-white p-4">
        <h2 className="text-[14.5px] font-bold text-[#0b1324]">Frequently Asked Questions</h2>
        {FAQS.map(([q, a]) => (
          <details key={q} className="border-t border-[#f0f4fa] pt-2 first-of-type:border-0">
            <summary className="cursor-pointer text-[13px] font-semibold text-[#0b1324]">{q}</summary>
            <p className="mt-1.5 text-[12.5px] leading-relaxed text-[#5d667a]">{a}</p>
          </details>
        ))}
      </div>
    </Shell>
  );
}

/** /delete-account/customer and /delete-account/engineer: how to delete the account, in the app or by email. */
export function DeleteAccount() {
  const { app } = useParams();
  const engineer = app === 'engineer';
  const name = APPS[engineer ? 'engineer' : 'customer'];
  const subject = encodeURIComponent(`Account deletion request - ${name}`);
  const body = encodeURIComponent('Please delete my account.\nRegistered mobile number: \nName: ');
  return (
    <Shell app={name} title="Delete your account" subtitle={`How to delete your ${name} account and data`}>
      <Sections sections={[
        {
          icon: Trash2, title: 'Delete from the app',
          bullets: [
            ['1.', `Open the ${name} app and sign in.`],
            ['2.', 'Go to Profile.'],
            ['3.', 'Tap Delete Account and confirm.'],
          ],
          paras: [engineer
            ? 'Finish or hand back any open jobs and settle your wallet balance first.'
            : 'Open service requests must be completed or cancelled and any amount due must be paid first.'],
        },
        {
          icon: Mail, title: 'Or request deletion by email',
          paras: [`Send an email to ${EMAIL} from any address with your registered mobile number. We verify the request and delete the account within 30 days.`],
        },
        {
          icon: Database, title: 'What is deleted and what is kept',
          bullets: [
            ['Deleted:', engineer
              ? 'Your name, phone number, email, profile photo, KYC documents, bank details and location history.'
              : 'Your name, phone number, email, saved addresses and profile photo. Your login is closed.'],
            ['Kept:', 'Invoices, payment and job records, without your personal details, for as long as tax and accounting law requires (up to 8 years).'],
          ],
        },
      ]} />
      <a href={`mailto:${EMAIL}?subject=${subject}&body=${body}`} className="block rounded-xl bg-[#1456d8] px-4 py-3 text-center text-[14px] font-semibold text-white">Email a deletion request</a>
      <Contact />
    </Shell>
  );
}

const ABOUT_APPS = [
  {
    key: 'customer', name: 'Aftenza', pkg: 'com.aftenza.customer',
    text: 'For owners of appliances and equipment at home, office, factory, gym or hospital. Register your products, keep warranty and invoices in one place, book a verified engineer, approve the repair quote in the app, pay online and track the visit live.',
    links: [['Terms & Conditions', '/customer/terms'], ['Privacy Policy', '/customer/privacy'], ['Help & Support', '/customer/support'], ['Delete account', '/delete-account/customer']],
  },
  {
    key: 'engineer', name: 'Aftenza Engineer', pkg: 'com.aftenza.engineer',
    text: 'For verified service engineers and service-company technicians. Get nearby job offers, navigate to the site, verify the product, send quotes, file the service report and get paid to your wallet.',
    links: [['Terms & Conditions', '/engineer/terms'], ['Privacy Policy', '/engineer/privacy'], ['Help & Support', '/engineer/support'], ['Delete account', '/delete-account/engineer']],
  },
];

/**
 * /about/customer and /about/engineer: one app's page for its Play Store "Website" link; /about shows both.
 * Who we are, what the app does and every policy link.
 */
export function About() {
  const { app } = useParams();
  const apps = ABOUT_APPS.filter((a) => !app || a.key === app);
  const one = apps.length === 1 ? apps[0] : null;
  return (
    <Shell app={one?.name || 'Aftenza'} title={`About ${one?.name || 'Aftenza'}`} subtitle="Warranty, service and repairs for your appliances and equipment">
      <section className="space-y-2 rounded-2xl border border-[#e5ebf5] bg-white p-4">
        <h2 className="flex items-center gap-2 text-[14.5px] font-bold text-[#0b1324]"><Wrench className="h-4 w-4 text-[#1456d8]" />What we do</h2>
        <p className="text-[13px] leading-relaxed text-[#5d667a]">
          Aftenza connects product owners with verified service engineers and authorised service companies for installation, servicing and
          repair of electrical, electronic and machinery products. Every visit, quote, bill and warranty record stays in the app, so customers
          get transparent prices and engineers get paid on time.
        </p>
      </section>
      {apps.map((a) => (
        <section key={a.key} className="space-y-2 rounded-2xl border border-[#e5ebf5] bg-white p-4">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-[15px] font-bold text-[#0b1324]">{a.name}</h2>
            <a href={`https://play.google.com/store/apps/details?id=${a.pkg}`} className="flex items-center gap-1 text-[12px] font-semibold text-[#1456d8]">Google Play <ExternalLink className="h-3.5 w-3.5" /></a>
          </div>
          <p className="text-[13px] leading-relaxed text-[#5d667a]">{a.text}</p>
          <div className="flex flex-wrap gap-2 pt-1">
            {a.links.map(([label, href]) => <a key={href} href={href} className="rounded-lg border border-[#e2e8f0] px-2.5 py-1 text-[12px] font-semibold text-[#344054] hover:bg-[#f8fafc]">{label}</a>)}
          </div>
        </section>
      ))}
      <Contact />
    </Shell>
  );
}
