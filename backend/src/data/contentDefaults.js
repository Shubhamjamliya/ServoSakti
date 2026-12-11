/**
 * Seed text of the admin-editable content pages (models/ContentPage). Used by `npm run seed:content` and to create a
 * page the first time it is requested. Edit live text in Admin → Legal Pages, not here.
 */

const CONTACT = 'servoshaktiapp@gmail.com';
const b = (label, text) => ({ label, text });

const SHARING = [
  b('Google Firebase:', 'delivers push notifications (device token only).'),
  b('Google Maps:', 'shows maps, searches addresses and plans routes.'),
  b('Google Gemini (AI):', 'reads the product label / invoice photos you choose to scan, to fill the product form. Photos are not used to identify you.'),
  b('Razorpay:', 'processes online payments. Card, UPI and bank details are entered with Razorpay and never stored by us.'),
  b('SMS provider:', 'sends login and service OTPs to your phone number.'),
  b('Cloud storage:', 'stores uploaded photos and documents securely.'),
];

const tail = (deletionUrl) => [
  {
    icon: 'Lock', title: 'Data Security',
    paras: ['All traffic is encrypted with TLS. Access to data is limited by role (customer, engineer, service company, manufacturer, admin) and every sensitive admin action is logged. Passwords and OTPs are stored only as one-way hashes.'],
  },
  {
    icon: 'FileClock', title: 'How Long We Keep Data',
    bullets: [
      b('Account and profile:', 'while your account is active.'),
      b('After deletion:', 'personal details are deleted or anonymised within 30 days.'),
      b('Invoices, payments and job records:', 'kept without your personal details for up to 8 years, as Indian tax and accounting law requires.'),
      b('Notifications and OTP records:', 'deleted automatically after they expire.'),
    ],
  },
  {
    icon: 'UserCheck', title: 'Your Rights',
    paras: ['Under India\'s Digital Personal Data Protection Act, 2023 you can:'],
    bullets: [
      b('Access & correct:', 'see and edit your details in Profile, or ask us for a copy.'),
      b('Delete:', `delete your account in Profile → Delete Account, or at ${deletionUrl}.`),
      b('Withdraw consent:', 'turn off location, camera, microphone or notifications in your phone settings at any time (some features will then stop working).'),
      b('Complain:', 'write to our Grievance Officer (below); we reply within 7 working days.'),
    ],
  },
  { icon: 'Baby', title: 'Children', paras: ['The app is meant for people aged 18 and above. We do not knowingly collect data from children.'] },
  { icon: 'RefreshCw', title: 'Changes to This Policy', paras: ['We will tell you in the app before any important change takes effect. The date this policy was last updated is shown at the top.'] },
  { icon: 'Mail', title: 'Contact & Grievance Officer', paras: [`Aftenza, Grievance Officer — email ${CONTACT}. Website: aftenza.com.`] },
];

const privacyCustomer = {
  key: 'privacy-customer',
  title: 'Privacy Policy',
  subtitle: 'How we collect, use and protect your data',
  sections: [
    {
      icon: 'Database', title: 'Information We Collect',
      paras: ['We collect only what we need to register your products and deliver service:'],
      bullets: [
        b('Account:', 'name, verified mobile number and, if you add it, email.'),
        b('Addresses & location:', 'service addresses and their map pin; your current location only when you choose "Use current location".'),
        b('Products:', 'brand, model, serial number, product type, category, area (home, office…), purchase date, invoices and label photos.'),
        b('Service requests:', 'the problem you describe (typed or spoken), photos, bills, quotes you approve or reject, ratings, feedback and disputes.'),
        b('Payments & wallet:', 'amounts, payment status, refunds and wallet balance (not your card or UPI details).'),
        b('Device:', 'a notification token and basic app/device information used to fix crashes.'),
      ],
    },
    {
      icon: 'Target', title: 'Why We Use It',
      bullets: [
        b('Service:', 'to book visits, send an engineer, show you quotes and bills, and close the job.'),
        b('Warranty & plans:', 'to check warranty and AMC / CMC cover on your products, with the manufacturer where needed.'),
        b('Safety & fraud prevention:', 'to verify products and visits, and to protect you from work or payments outside the app.'),
        b('Updates:', 'to tell you about your requests, payments and warranty expiry.'),
      ],
      paras: ['We do not sell your data and do not use it for third-party advertising.'],
    },
    {
      icon: 'MapPin', title: 'Location',
      paras: ['Location is used only in the foreground: to pin your service address and match it to a service zone. Your address and pin are shared only with the engineer assigned to your visit. The app never tracks your location in the background.'],
    },
    {
      icon: 'Smartphone', title: 'Permissions We Ask For',
      bullets: [
        b('Camera:', 'scan product QR codes and barcodes, and photograph labels and invoices.'),
        b('Photos:', 'through the system photo picker — we see only the photos you pick.'),
        b('Location (while using the app):', 'set your service address.'),
        b('Microphone:', 'only when you tap the mic to describe a problem by voice.'),
        b('Notifications:', 'service, payment and warranty updates.'),
      ],
    },
    {
      icon: 'Share2', title: 'Who We Share It With',
      paras: ['Only what each party needs:'],
      bullets: [
        b('Assigned engineer and their service company:', 'your name, phone, address and product details for the visit.'),
        b('Manufacturer (OEM):', 'product and service details for warranty claims on their products.'),
        ...SHARING,
        b('Authorities:', 'only when the law requires it.'),
      ],
    },
    ...tail('aftenza.com/delete-account/customer'),
  ],
};

const privacyEngineer = {
  key: 'privacy-engineer',
  title: 'Privacy Policy',
  subtitle: 'How we collect, use and protect your data',
  sections: [
    {
      icon: 'Database', title: 'Information We Collect',
      paras: ['We collect what we need to verify you, send you jobs and pay you:'],
      bullets: [
        b('Account:', 'name, verified mobile number, email, service city, skills and profile photo.'),
        b('KYC documents:', 'Aadhaar, driving licence and qualification or experience certificates you upload.'),
        b('Bank details:', 'account number, IFSC and UPI ID for withdrawals.'),
        b('Location:', 'while you are On Duty (see below), and at check-in at the customer site.'),
        b('Job records:', 'product label and serial photos, quotes, parts used, service reports (eFSR), before/after photos and customer sign-off.'),
        b('Earnings:', 'payouts, commission, cash collected, wallet balance and withdrawals.'),
        b('Device:', 'a notification token and basic app/device information used to fix crashes.'),
      ],
    },
    {
      icon: 'Target', title: 'Why We Use It',
      bullets: [
        b('Verification:', 'to approve you as a service partner and keep customers safe.'),
        b('Jobs:', 'to offer you nearby jobs, guide you to the site and record the work.'),
        b('Payments:', 'to calculate your earnings and pay withdrawals to your account.'),
        b('Quality & fraud prevention:', 'to check visits, quotes and job hand-backs, and to prevent work or payments outside the app.'),
      ],
      paras: ['We do not sell your data and do not use it for third-party advertising.'],
    },
    {
      icon: 'MapPin', title: 'Location, Including in the Background',
      paras: [
        'Your location is collected only while you are On Duty (Online), including when the app is closed or not in use, so we can offer you nearby jobs and show the customer your arrival on an active visit. A permanent notification is shown the whole time location is being shared.',
        'Location collection stops as soon as you go Offline or your working day closes. Location history is used for dispatch and job records only and is never sold.',
      ],
    },
    {
      icon: 'Smartphone', title: 'Permissions We Ask For',
      bullets: [
        b('Location (all the time):', 'only while On Duty, as described above.'),
        b('Camera:', 'scan QR stickers and barcodes, and take job, label and profile photos.'),
        b('Photos:', 'through the system photo picker — we see only the photos you pick.'),
        b('Notifications:', 'job offers (with ringing), job updates and payments.'),
        b('Display over other apps (optional):', 'shows the job offer card on top of other apps so you do not miss offers. You turn it on yourself in settings.'),
      ],
    },
    {
      icon: 'Share2', title: 'Who We Share It With',
      paras: ['Only what each party needs:'],
      bullets: [
        b('Customers you serve:', 'your name, photo, phone and live arrival location during their visit.'),
        b('Your service company:', 'your profile, jobs, location while on duty and performance (company engineers).'),
        b('Admins who verify you:', 'your KYC documents — no one else sees them.'),
        ...SHARING,
        b('Authorities:', 'only when the law requires it.'),
      ],
    },
    ...tail('aftenza.com/delete-account/engineer'),
  ],
};

module.exports = { 'privacy-customer': privacyCustomer, 'privacy-engineer': privacyEngineer };
