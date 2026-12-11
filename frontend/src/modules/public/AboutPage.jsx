import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  BadgeCheck, Building2, ClipboardCheck, Cpu, Dumbbell, Eye, Factory, FileText, Home, Hospital, IndianRupee, Mail, Menu,
  Phone, ScanLine, ShieldCheck, Smartphone, Sparkles, Target, Wrench, X, Zap,
} from 'lucide-react';
import { useBrand } from '@/shared/components/BrandMark';

/**
 * Public About page (Play Store "Website" link). /about shows both apps; /about/customer and /about/engineer put that
 * app first and point the main buttons at it. Responsive: one column on phones, grids from sm / lg up.
 */

const EMAIL = 'servoshaktiapp@gmail.com';
const PHONE = '+91 1800 200 4567';

const APPS = {
  customer: {
    name: 'Aftenza', pkg: 'com.aftenza.customer', tag: 'For product owners',
    text: 'Register your products, keep warranty and invoices in one place, book a verified engineer, approve the repair quote in the app, pay online and track the visit live.',
    points: ['Scan the product label to add it in seconds', 'Fixed visit charge, quote before any work', 'Warranty, AMC and service history together'],
    links: [['Terms', '/customer/terms'], ['Privacy', '/customer/privacy'], ['Support', '/customer/support'], ['Delete account', '/delete-account/customer']],
  },
  engineer: {
    name: 'Aftenza Engineer', pkg: 'com.aftenza.engineer', tag: 'For service engineers',
    text: 'Get nearby job offers, navigate to the site, verify the product, send quotes, file the service report and get paid to your wallet.',
    points: ['Job offers that ring, even when the phone is locked', 'Quote labour and parts on site', 'Clear earnings and fast withdrawals'],
    links: [['Terms', '/engineer/terms'], ['Privacy', '/engineer/privacy'], ['Support', '/engineer/support'], ['Delete account', '/delete-account/engineer']],
  },
};

const STATS = [
  ['3', 'Product categories'],
  ['5', 'Kinds of sites served'],
  ['30 min', 'To approve a quote'],
  ['24 hrs', 'Support response'],
];

const STEPS = [
  [Smartphone, 'Add your product', 'Scan the label or barcode — brand, model and serial number fill in by themselves.'],
  [Wrench, 'Book a visit', 'Pay only the fixed visit charge for your area. A verified engineer near you accepts the job.'],
  [ClipboardCheck, 'Approve the quote', 'The engineer checks the product and sends a quote in the app. Nothing starts without your approval.'],
  [BadgeCheck, 'Done & recorded', 'Close with your OTP, get the invoice and keep the repair in the product\'s history.'],
];

const VALUES = [
  [IndianRupee, 'Transparent prices', 'Fixed visit charge, itemised quotes and in-app bills — no surprises.'],
  [ShieldCheck, 'Verified engineers', 'Every engineer passes document checks before taking a job.'],
  [ScanLine, 'Every product on record', 'Serial numbers, invoices, warranty and service history in one place.'],
  [Zap, 'Fast response', 'Jobs go to the nearest available engineers at once.'],
];

const SERVED = [[Home, 'Home'], [Building2, 'Office'], [Factory, 'Factory'], [Dumbbell, 'Gym'], [Hospital, 'Hospital']];
const CATEGORIES = [[Zap, 'Electrical'], [Cpu, 'Electronics'], [Wrench, 'Machinery']];

const Container = ({ className = '', children }) => <div className={`mx-auto w-full max-w-6xl px-4 sm:px-6 lg:px-8 ${className}`}>{children}</div>;
const Eyebrow = ({ children }) => <p className="text-[12px] font-bold uppercase tracking-[0.18em] text-[#1456d8]">{children}</p>;

function Nav({ primary }) {
  const { name, logo } = useBrand('customer');
  const [open, setOpen] = useState(false);
  const links = [['About', '#about'], ['How it works', '#how'], ['Our apps', '#apps'], ['Contact', '#contact']];
  return (
    <header className="sticky top-0 z-30 border-b border-[#e8edf5] bg-white/90 backdrop-blur">
      <Container className="flex h-16 items-center justify-between">
        <a href="#top" className="flex items-center gap-2.5">
          {logo ? <img src={logo} alt={name} className="h-9 w-9 rounded-lg object-contain" /> : <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#1456d8] font-bold text-white">A</span>}
          <span className="text-[17px] font-extrabold tracking-tight text-[#0b1324]">Aftenza</span>
        </a>
        <nav className="hidden items-center gap-7 md:flex">
          {links.map(([l, h]) => <a key={h} href={h} className="text-[14px] font-medium text-[#475467] hover:text-[#1456d8]">{l}</a>)}
          <a href={`https://play.google.com/store/apps/details?id=${primary.pkg}`} className="rounded-full bg-[#1456d8] px-4 py-2 text-[13px] font-semibold text-white hover:bg-[#1149b8]">Get the app</a>
        </nav>
        <button type="button" className="rounded-lg p-2 text-[#0b1324] md:hidden" onClick={() => setOpen(!open)} aria-label="Menu">{open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}</button>
      </Container>
      {open && (
        <div className="border-t border-[#e8edf5] bg-white md:hidden">
          <Container className="flex flex-col py-2">
            {links.map(([l, h]) => <a key={h} href={h} onClick={() => setOpen(false)} className="py-2.5 text-[15px] font-medium text-[#344054]">{l}</a>)}
          </Container>
        </div>
      )}
    </header>
  );
}

function AppCard({ app, highlight }) {
  return (
    <div className={`flex flex-col rounded-3xl border p-6 sm:p-8 ${highlight ? 'border-[#1456d8] bg-white shadow-[0_20px_50px_-20px_rgba(20,86,216,0.35)]' : 'border-[#e5ebf5] bg-white'}`}>
      <span className="self-start rounded-full bg-[#eef4ff] px-3 py-1 text-[12px] font-semibold text-[#1456d8]">{app.tag}</span>
      <h3 className="mt-4 text-[22px] font-extrabold tracking-tight text-[#0b1324]">{app.name}</h3>
      <p className="mt-2 text-[14.5px] leading-relaxed text-[#5d667a]">{app.text}</p>
      <ul className="mt-4 space-y-2">
        {app.points.map((p) => <li key={p} className="flex gap-2 text-[14px] text-[#344054]"><BadgeCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />{p}</li>)}
      </ul>
      <div className="mt-6 flex flex-wrap gap-2">
        {app.links.map(([l, h]) => <Link key={h} to={h} className="rounded-lg border border-[#e2e8f0] px-3 py-1.5 text-[12.5px] font-semibold text-[#344054] hover:border-[#1456d8] hover:text-[#1456d8]">{l}</Link>)}
      </div>
      <a href={`https://play.google.com/store/apps/details?id=${app.pkg}`} className="mt-6 inline-flex items-center justify-center gap-2 rounded-xl bg-[#0b1324] px-5 py-3 text-[14px] font-semibold text-white hover:bg-[#1d2848] sm:self-start">
        <Smartphone className="h-4 w-4" /> Get it on Google Play
      </a>
    </div>
  );
}

export default function About() {
  const { app } = useParams();
  const order = app === 'engineer' ? ['engineer', 'customer'] : ['customer', 'engineer'];
  const primary = APPS[order[0]];
  const year = new Date().getFullYear();

  return (
    <div id="top" className="min-h-screen bg-white text-[#0b1324]">
      <Nav primary={primary} />

      {/* hero */}
      <section className="relative overflow-hidden bg-gradient-to-br from-[#0b1d4d] via-[#1243b0] to-[#1456d8] text-white">
        <div className="pointer-events-none absolute -right-24 -top-24 h-80 w-80 rounded-full bg-white/10 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-32 -left-20 h-96 w-96 rounded-full bg-sky-300/20 blur-3xl" />
        <Container className="relative grid items-center gap-10 py-16 sm:py-20 lg:grid-cols-2 lg:py-28">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-[12px] font-semibold"><Sparkles className="h-3.5 w-3.5" /> About {primary.name}</span>
            <h1 className="mt-5 text-[34px] font-extrabold leading-[1.1] tracking-tight sm:text-[44px] lg:text-[54px]">Service and repairs you can trust, from booking to bill.</h1>
            <p className="mt-5 max-w-xl text-[16px] leading-relaxed text-white/85 sm:text-[17px]">
              Aftenza connects product owners with verified engineers and authorised service companies — with fixed visit charges, quotes you approve and every repair on record.
            </p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <a href="#apps" className="rounded-xl bg-white px-6 py-3.5 text-center text-[15px] font-semibold text-[#1456d8] hover:bg-[#eef4ff]">Explore our apps</a>
              <a href="#contact" className="rounded-xl border border-white/40 px-6 py-3.5 text-center text-[15px] font-semibold text-white hover:bg-white/10">Contact us</a>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:gap-4">
            {STATS.map(([v, l]) => (
              <div key={l} className="rounded-2xl border border-white/15 bg-white/10 p-5 backdrop-blur sm:p-6">
                <p className="text-[28px] font-extrabold sm:text-[34px]">{v}</p>
                <p className="mt-1 text-[13px] text-white/80 sm:text-[14px]">{l}</p>
              </div>
            ))}
          </div>
        </Container>
      </section>

      {/* who we are */}
      <section id="about" className="scroll-mt-16 py-16 sm:py-20">
        <Container className="grid gap-10 lg:grid-cols-2 lg:gap-16">
          <div>
            <Eyebrow>Who we are</Eyebrow>
            <h2 className="mt-3 text-[28px] font-extrabold leading-tight tracking-tight sm:text-[36px]">One platform for warranty, service and repairs</h2>
            <p className="mt-4 text-[15.5px] leading-relaxed text-[#5d667a]">
              Aftenza brings product owners, field engineers, service companies and manufacturers together. Customers register their products and
              book service in a few taps; engineers get nearby jobs, quote on site and get paid on time; manufacturers see warranty work as it happens.
            </p>
            <p className="mt-4 text-[15.5px] leading-relaxed text-[#5d667a]">
              Every visit, quote, bill and warranty record stays in the app — so prices are fair, work is verified and nothing gets lost.
            </p>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="rounded-3xl bg-[#f4f7fc] p-6 sm:p-7">
              <Target className="h-8 w-8 text-[#1456d8]" />
              <h3 className="mt-4 text-[18px] font-bold">Our mission</h3>
              <p className="mt-2 text-[14.5px] leading-relaxed text-[#5d667a]">Make after-sales service simple, honest and fast for every product owner, wherever the product is installed.</p>
            </div>
            <div className="rounded-3xl bg-[#0b1324] p-6 text-white sm:p-7">
              <Eye className="h-8 w-8 text-sky-300" />
              <h3 className="mt-4 text-[18px] font-bold">Our vision</h3>
              <p className="mt-2 text-[14.5px] leading-relaxed text-white/75">A trusted service network where every engineer is verified and every repair is on record.</p>
            </div>
          </div>
        </Container>
      </section>

      {/* what we service */}
      <section className="bg-[#f7f9fd] py-16 sm:py-20">
        <Container>
          <div className="mx-auto max-w-2xl text-center">
            <Eyebrow>What we service</Eyebrow>
            <h2 className="mt-3 text-[28px] font-extrabold tracking-tight sm:text-[36px]">Electrical, electronics and machinery — wherever they run</h2>
          </div>
          <div className="mt-10 grid grid-cols-1 gap-4 sm:grid-cols-3">
            {CATEGORIES.map(([Icon, l]) => (
              <div key={l} className="flex items-center gap-4 rounded-2xl border border-[#e5ebf5] bg-white p-5">
                <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#eef4ff]"><Icon className="h-6 w-6 text-[#1456d8]" /></span>
                <span className="text-[17px] font-bold">{l}</span>
              </div>
            ))}
          </div>
          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-5">
            {SERVED.map(([Icon, l]) => (
              <div key={l} className="flex flex-col items-center gap-2 rounded-2xl border border-[#e5ebf5] bg-white px-3 py-5">
                <Icon className="h-6 w-6 text-[#475467]" />
                <span className="text-[14px] font-semibold text-[#344054]">{l}</span>
              </div>
            ))}
          </div>
        </Container>
      </section>

      {/* how it works */}
      <section id="how" className="scroll-mt-16 py-16 sm:py-20">
        <Container>
          <div className="mx-auto max-w-2xl text-center">
            <Eyebrow>How it works</Eyebrow>
            <h2 className="mt-3 text-[28px] font-extrabold tracking-tight sm:text-[36px]">From problem to fixed in four steps</h2>
          </div>
          <div className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {STEPS.map(([Icon, t, d], i) => (
              <div key={t} className="relative rounded-3xl border border-[#e5ebf5] bg-white p-6">
                <span className="absolute right-5 top-5 text-[40px] font-extrabold leading-none text-[#eef2f8]">{String(i + 1).padStart(2, '0')}</span>
                <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#1456d8]"><Icon className="h-6 w-6 text-white" /></span>
                <h3 className="mt-5 text-[17px] font-bold">{t}</h3>
                <p className="mt-2 text-[14px] leading-relaxed text-[#5d667a]">{d}</p>
              </div>
            ))}
          </div>
        </Container>
      </section>

      {/* why aftenza */}
      <section className="bg-[#0b1324] py-16 text-white sm:py-20">
        <Container>
          <div className="max-w-2xl">
            <p className="text-[12px] font-bold uppercase tracking-[0.18em] text-sky-300">Why Aftenza</p>
            <h2 className="mt-3 text-[28px] font-extrabold tracking-tight sm:text-[36px]">Built on trust, transparency and speed</h2>
          </div>
          <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {VALUES.map(([Icon, t, d]) => (
              <div key={t} className="rounded-3xl border border-white/10 bg-white/5 p-6">
                <Icon className="h-7 w-7 text-sky-300" />
                <h3 className="mt-4 text-[17px] font-bold">{t}</h3>
                <p className="mt-2 text-[14px] leading-relaxed text-white/70">{d}</p>
              </div>
            ))}
          </div>
        </Container>
      </section>

      {/* apps */}
      <section id="apps" className="scroll-mt-16 bg-[#f7f9fd] py-16 sm:py-20">
        <Container>
          <div className="mx-auto max-w-2xl text-center">
            <Eyebrow>Our apps</Eyebrow>
            <h2 className="mt-3 text-[28px] font-extrabold tracking-tight sm:text-[36px]">One app for owners, one for engineers</h2>
          </div>
          <div className="mt-10 grid gap-6 lg:grid-cols-2">
            {order.map((k, i) => <AppCard key={k} app={APPS[k]} highlight={!!app && i === 0} />)}
          </div>
        </Container>
      </section>

      {/* contact */}
      <section id="contact" className="scroll-mt-16 py-16 sm:py-20">
        <Container>
          <div className="grid gap-8 rounded-[28px] bg-gradient-to-br from-[#1456d8] to-[#0b1d4d] p-8 text-white sm:p-12 lg:grid-cols-2 lg:items-center">
            <div>
              <h2 className="text-[26px] font-extrabold tracking-tight sm:text-[34px]">Need help or have a question?</h2>
              <p className="mt-3 text-[15.5px] text-white/80">Our team replies within 24 hours, Monday to Saturday.</p>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <a href={`mailto:${EMAIL}`} className="rounded-2xl bg-white/10 p-5 hover:bg-white/15">
                <Mail className="h-5 w-5 text-sky-300" />
                <p className="mt-3 text-[13px] text-white/70">Email</p>
                <p className="break-all text-[15px] font-semibold">{EMAIL}</p>
              </a>
              <a href={`tel:${PHONE.replace(/\s/g, '')}`} className="rounded-2xl bg-white/10 p-5 hover:bg-white/15">
                <Phone className="h-5 w-5 text-sky-300" />
                <p className="mt-3 text-[13px] text-white/70">Phone · Mon–Sat 9 AM – 7 PM</p>
                <p className="text-[15px] font-semibold">{PHONE}</p>
              </a>
            </div>
          </div>
        </Container>
      </section>

      {/* footer */}
      <footer className="border-t border-[#e8edf5] bg-white py-10">
        <Container className="grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
          <div className="lg:col-span-2">
            <p className="text-[17px] font-extrabold">Aftenza</p>
            <p className="mt-2 max-w-sm text-[13.5px] leading-relaxed text-[#5d667a]">Warranty, service and repairs for electrical, electronics and machinery products.</p>
          </div>
          {order.map((k) => (
            <div key={k}>
              <p className="text-[13px] font-bold uppercase tracking-wide text-[#0b1324]">{APPS[k].name}</p>
              <ul className="mt-3 space-y-2">
                {APPS[k].links.map(([l, h]) => <li key={h}><Link to={h} className="text-[13.5px] text-[#5d667a] hover:text-[#1456d8]">{l}</Link></li>)}
              </ul>
            </div>
          ))}
        </Container>
        <Container className="mt-8 flex flex-col gap-2 border-t border-[#eef1f6] pt-6 text-[12.5px] text-[#8a94a6] sm:flex-row sm:justify-between">
          <span>© {year} Aftenza. All rights reserved.</span>
          <span className="flex items-center gap-1.5"><FileText className="h-3.5 w-3.5" /> aftenza.com</span>
        </Container>
      </footer>
    </div>
  );
}
