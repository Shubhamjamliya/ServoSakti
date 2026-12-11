module.exports = {
  ROLES: ['admin', 'oem', 'vendor_owner', 'engineer', 'customer'],
  COMPANY_TYPES: ['oem', 'vendor'],
  JOB_TYPES: ['pm', 'breakdown', 'installation', 'uninstallation', 'inspection', 'other'],
  COVERAGE: ['none', 'warranty', 'amc', 'cmc'],
  SLOTS: ['scheduled', 'same_day', 'urgent'],
  WARRANTY: ['warranty', 'non_warranty'],
  SR_STATUS: ['created', 'verified', 'assigned', 'accepted', 'in_progress', 'completed', 'under_review', 'approved', 'rejected', 'closed'],
  // dispatch priority: 1 same-company local, 2 same-city independent, 3 nearby partner, 4 backup/emergency
  DISPATCH_PRIORITY: [1, 2, 3, 4],
  MIN_APPROVED_CALLS_FOR_RECHARGE: 5,
  RECHARGE_DAYS: 28,
  // where a product is installed, and the top-level product groups above Subtype.category
  PRODUCT_AREAS: ['Home', 'Office', 'Factory', 'Gym', 'Hospital'],
  PRODUCT_GROUPS: ['Electrical', 'Electronics', 'Machinery'],
  // KYC documents collected at sign-up. Engineers need Aadhaar + driving licence + one of ITI certificate / experience letter.
  ENGINEER_KYC: ['Aadhaar card', 'Driving licence', 'ITI certificate', 'Experience letter'],
  ENGINEER_KYC_ANY_OF: ['ITI certificate', 'Experience letter'],
  VENDOR_KYC: ['GST certificate', 'PAN card', 'Company registration', 'Address proof', 'Authorization letter'],
};
