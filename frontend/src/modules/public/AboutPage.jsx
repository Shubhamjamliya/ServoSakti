import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  AlertTriangle, ArrowLeft, Building2, CheckCircle2, Clock, Factory, HelpCircle, Info, Mail, Phone, Trash2, User, Wrench, XCircle,
} from 'lucide-react';

/**
 * Public About page (Play Store "Website" link). /about/customer and /about/engineer show that app; /about shows the
 * customer app with a tab for the engineer one. Contact, support and how to delete an account, per app.
 */

const EMAIL = 'servoshaktiapp@gmail.com';
const PHONE = '+91 1800 200 4567';
const HOURS = 'Monday to Saturday, 9:00 AM – 7:00 PM';

const APPS = {
  customer: {
    name: 'Aftenza', logo: '/images/brand/aftenza-customer.png', tagline: 'Service you can trust',
    text: 'Aftenza is a service platform that connects owners of electrical, electronic and machinery products with verified engineers and authorised service companies — with fixed visit charges, quotes you approve in the app and every repair on record.',
    support: '/customer/support',
  },
  engineer: {
    name: 'Aftenza Engineer', logo: '/images/brand/aftenza-engineer.png', tagline: 'Work smarter, get paid on time',
    text: 'Aftenza Engineer is the partner app for verified service engineers and service-company technicians: nearby job offers, on-site quotes, digital service reports and earnings paid to your wallet.',
    support: '/engineer/support',
  },
};

const OFFERS = [
  { icon: User, title: 'Customers', text: 'Register products by scanning the label, book service at a fixed visit charge, approve quotes and keep warranty and history in one place.', tone: 'bg-emerald-50', ink: 'text-emerald-600' },
  { icon: Wrench, title: 'Engineers', text: 'Get nearby job offers, verify the product on site, send quotes and get paid to the wallet with regular withdrawals.', tone: 'bg-blue-50', ink: 'text-blue-600' },
  { icon: Building2, title: 'Service Companies', text: 'Manage your engineers, assign calls in your area and receive earnings for every job your team completes.', tone: 'bg-violet-50', ink: 'text-violet-600' },
  { icon: Factory, title: 'Manufacturers', text: 'Approve warranty calls for your products, track service quality and settle warranty claims monthly.', tone: 'bg-orange-50', ink: 'text-orange-600' },
];

const DELETION = {
  customer: {
    where: 'In the Aftenza app',
    steps: ['Log in with your registered mobile number.', 'Open the Profile tab from the bottom bar.', 'Scroll down and tap “Delete Account”.', 'Confirm to delete your account permanently.'],
    before: ['Deleting also removes your registered products and their warranty records from your account. Download any invoices you need first.'],
    deleted: ['Your profile: name, mobile number, email and photo', 'Your saved service addresses', 'Your registered products and their warranty records', 'Your notifications and app notification tokens'],
    kept: ['Past service requests, invoices and payment records, as required for tax, accounting and legal purposes.', 'Records needed to resolve disputes, refunds or fraud checks.'],
  },
  engineer: {
    where: 'In the Aftenza Engineer app',
    steps: ['Log in with your registered mobile number.', 'Open the Profile tab from the bottom bar.', 'Scroll down and tap “Delete Account”.', 'Confirm to delete your account permanently.'],
    before: ['Finish or hand back all open jobs.', 'Withdraw your wallet balance and hand over any customer cash you hold.', 'Wait for any urgent-job hold to be returned to you.'],
    deleted: ['Your name, email, photo and bank details are removed (anonymised)', 'Your KYC documents and location history', 'Your mobile number is freed, so it can be used again', 'Your notification tokens'],
    kept: ['Job, service report, payout and invoice records, as required for tax, accounting and legal purposes. They are no longer linked to your name.', 'Records needed to resolve disputes, refunds or fraud checks.'],
  },
};

const Card = ({ className = '', children }) => <section className={`rounded-3xl border border-[#e6ebf3] bg-white p-5 sm:p-8 ${className}`}>{children}</section>;
const CardTitle = ({ icon: Icon, tone = 'text-[#1456d8]', children }) => (
  <h2 className="flex items-center gap-2.5 text-[18px] font-bold text-[#0b1324] sm:text-[20px]"><Icon className={`h-5 w-5 shrink-0 ${tone}`} />{children}</h2>
);

export default function About() {
  const { app: param } = useParams();
  const nav = useNavigate();
  const appKey = param === 'engineer' ? 'engineer' : 'customer';
  const app = APPS[appKey];
  const [tab, setTab] = useState(appKey);
  const del = DELETION[tab];
  const back = () => (window.history.length > 1 ? nav(-1) : nav('/'));

  return (
    <div className="min-h-screen bg-[#f7f9fc] text-[#0b1324]">
      <div className="mx-auto w-full max-w-6xl space-y-6 px-4 py-6 sm:space-y-8 sm:px-6 sm:py-10 lg:px-8">
        {/* title */}
        <div className="flex items-center gap-3 sm:gap-4">
          <button type="button" onClick={back} aria-label="Back" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-[#e2e8f0] bg-white hover:bg-[#f1f5f9] sm:h-14 sm:w-14">
            <ArrowLeft className="h-5 w-5" />
          </button>
          <h1 className="text-[26px] font-extrabold tracking-tight sm:text-[38px]">About {app.name}</h1>
        </div>

        {/* hero */}
        <section className="rounded-3xl bg-gradient-to-br from-[#0b2a6b] via-[#1243b0] to-[#1456d8] p-6 text-white sm:p-10">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:gap-8">
            <img src={app.logo} alt={`${app.name} logo`} className="h-24 w-24 shrink-0 rounded-3xl bg-white object-contain p-1 shadow-lg sm:h-36 sm:w-36" />
            <div className="min-w-0">
              <p className="text-[30px] font-extrabold leading-tight tracking-tight sm:text-[44px]">{app.name}</p>
              <p className="text-[15px] font-semibold text-sky-300 sm:text-[18px]">{app.tagline}</p>
              <p className="mt-3 max-w-4xl text-[15px] leading-relaxed text-white/90 sm:text-[18px]">{app.text}</p>
            </div>
          </div>
        </section>

        {/* what we offer */}
        <Card>
          <CardTitle icon={Info}>What Aftenza offers</CardTitle>
          <div className="mt-5 grid gap-4 sm:mt-6 sm:grid-cols-2 lg:grid-cols-4">
            {OFFERS.map(({ icon: Icon, title, text, tone, ink }) => (
              <div key={title} className={`rounded-2xl p-5 ${tone}`}>
                <Icon className={`h-7 w-7 ${ink}`} />
                <h3 className="mt-4 text-[16.5px] font-bold">{title}</h3>
                <p className="mt-2 text-[14px] leading-relaxed text-[#5d667a]">{text}</p>
              </div>
            ))}
          </div>
        </Card>

        <div className="grid gap-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,9fr)] lg:items-start sm:gap-8">
          {/* contact */}
          <Card>
            <CardTitle icon={HelpCircle} tone="text-emerald-600">Contact &amp; Support</CardTitle>
            <div className="mt-5 space-y-4">
              <a href={`tel:${PHONE.replace(/\s/g, '')}`} className="flex items-center gap-4 rounded-2xl border border-emerald-200 bg-emerald-50 p-4 hover:bg-emerald-100/60">
                <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-emerald-600"><Phone className="h-5 w-5 text-white" /></span>
                <span className="min-w-0">
                  <span className="block text-[12px] font-bold uppercase tracking-wide text-emerald-700">Support phone</span>
                  <span className="block text-[18px] font-extrabold text-emerald-900">{PHONE}</span>
                </span>
              </a>
              <a href={`mailto:${EMAIL}`} className="flex items-center gap-4 rounded-2xl border border-blue-200 bg-blue-50 p-4 hover:bg-blue-100/60">
                <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[#1456d8]"><Mail className="h-5 w-5 text-white" /></span>
                <span className="min-w-0">
                  <span className="block text-[12px] font-bold uppercase tracking-wide text-blue-700">Support email</span>
                  <span className="block break-all text-[17px] font-extrabold text-[#0b2a6b]">{EMAIL}</span>
                </span>
              </a>
              <p className="flex gap-2 text-[14px] text-[#475467]"><Clock className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" /><span>Support hours: <b className="text-[#0b1324]">{HOURS}</b></span></p>
              <p className="text-[14px] text-[#5d667a]">
                For FAQs and service help, visit <Link to={app.support} className="font-semibold text-emerald-700 underline">Help &amp; Support</Link>.
                Policies: <Link to={`/${appKey}/terms`} className="font-semibold text-[#1456d8] underline">Terms</Link> · <Link to={`/${appKey}/privacy`} className="font-semibold text-[#1456d8] underline">Privacy</Link>.
              </p>
            </div>
          </Card>

          {/* delete account */}
          <Card className="border-red-200">
            <CardTitle icon={Trash2} tone="text-red-600">How to delete your account</CardTitle>
            <p className="mt-4 text-[14.5px] leading-relaxed text-[#475467]">
              You can delete your Aftenza account yourself at any time from inside the app. Deletion is permanent and cannot be undone. Choose your account type to see the steps:
            </p>
            <div className="mt-4 flex flex-wrap gap-2.5">
              {[['customer', 'Customer'], ['engineer', 'Engineer']].map(([k, l]) => (
                <button key={k} type="button" onClick={() => setTab(k)} className={`rounded-full border px-5 py-2 text-[14.5px] font-semibold ${tab === k ? 'border-red-500 bg-red-50 text-red-600' : 'border-[#e2e8f0] bg-white text-[#344054] hover:bg-[#f8fafc]'}`}>{l}</button>
              ))}
            </div>
            <p className="mt-5 text-[14px] text-[#5d667a]">{del.where}:</p>
            <ol className="mt-2 list-decimal space-y-1.5 pl-6 text-[15px] text-[#0b1324]">
              {del.steps.map((s) => <li key={s}>{s}</li>)}
            </ol>
            <Link to={`/delete-account/${tab}`} className="mt-5 inline-flex items-center gap-2 rounded-xl bg-red-600 px-5 py-3 text-[15px] font-bold text-white hover:bg-red-700">
              <Trash2 className="h-4 w-4" /> Delete my account
            </Link>
            <p className="mt-2 text-[13px] text-[#5d667a]">Can't open the app? Request deletion by email with your registered mobile number — we verify it and delete the account within 30 days.</p>

            <div className="mt-5 rounded-2xl border border-amber-200 bg-amber-50 p-4">
              <p className="flex items-center gap-2 text-[14.5px] font-bold text-amber-800"><AlertTriangle className="h-4 w-4" /> Before you delete</p>
              <ul className="mt-2 list-disc space-y-1 pl-6 text-[14px] text-amber-900">
                {del.before.map((b) => <li key={b}>{b}</li>)}
              </ul>
            </div>

            <div className="mt-6 grid gap-6 sm:grid-cols-2">
              <div>
                <h3 className="text-[15.5px] font-bold">What is deleted</h3>
                <ul className="mt-3 space-y-2.5">
                  {del.deleted.map((d) => <li key={d} className="flex gap-2.5 text-[14px] text-[#344054]"><XCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-500" />{d}</li>)}
                </ul>
              </div>
              <div>
                <h3 className="text-[15.5px] font-bold">What is kept</h3>
                <ul className="mt-3 space-y-2.5">
                  {del.kept.map((d) => <li key={d} className="flex gap-2.5 text-[14px] text-[#344054]"><CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />{d}</li>)}
                </ul>
              </div>
            </div>
          </Card>
        </div>

        <p className="pb-4 text-center text-[12.5px] text-[#8a94a6]">© {new Date().getFullYear()} Aftenza · aftenza.com</p>
      </div>
    </div>
  );
}
