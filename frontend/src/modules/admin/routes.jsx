import { Navigate, Route } from 'react-router-dom';
import AppLayout from '@/shared/layout/AppLayout.jsx';
import Dashboard from './pages/Dashboard.jsx';
import CompanyList from './pages/CompanyList.jsx';
import Engineers from './pages/Engineers.jsx';
import Customers from './pages/Customers.jsx';
import ServiceRequests from './pages/ServiceRequests.jsx';
import Dispatch from './pages/Dispatch.jsx';
import Zones from './pages/Zones.jsx';
import Quality from './pages/Quality.jsx';
import Disputes from './pages/Disputes.jsx';
import RateCards from './pages/RateCards.jsx';
import Payouts from './pages/Payouts.jsx';
import Settlements from './pages/Settlements.jsx';
import Incentives from './pages/Incentives.jsx';
import Mis from './pages/Mis.jsx';
import Settings from './pages/Settings.jsx';
import BusinessSetup from './pages/BusinessSetup.jsx';
import CustomerApp from './pages/CustomerApp.jsx';
import Broadcast from './pages/Broadcast.jsx';
import DeveloperSettings from './pages/DeveloperSettings.jsx';
import PricingCatalog from './pages/PricingCatalog.jsx';
import Payments from './pages/Payments.jsx';
import ProductApprovals from './pages/ProductApprovals.jsx';
import WarrantyClaims from '../oem/pages/WarrantyClaims.jsx';
import Coupons from './pages/Coupons.jsx';
import Refunds from './pages/Refunds.jsx';
import Withdrawals from './pages/Withdrawals.jsx';
import Wallets from './pages/Wallets.jsx';
import QrTags from './pages/QrTags.jsx';
import QuoteApprovals from './pages/QuoteApprovals.jsx';
import LegalPages from './pages/LegalPages.jsx';

export const adminRoutes = (
  <Route path="/admin" element={<AppLayout panel="admin" />}>
    <Route index element={<Dashboard />} />
    <Route path="oems" element={<CompanyList type="oem" />} />
    <Route path="oems/approvals" element={<CompanyList type="oem" pending />} />
    <Route path="vendors" element={<CompanyList type="vendor" />} />
    <Route path="vendors/approvals" element={<CompanyList type="vendor" pending />} />
    <Route path="engineers" element={<Engineers />} />
    <Route path="engineers/approvals" element={<Engineers pending />} />
    <Route path="companies" element={<Navigate to="/admin/oems" replace />} />
    <Route path="approvals" element={<Navigate to="/admin/oems/approvals" replace />} />
    <Route path="customers" element={<Customers />} />
    <Route path="service-requests" element={<ServiceRequests />} />
    <Route path="dispatch" element={<Dispatch />} />
    <Route path="zones" element={<Zones />} />
    <Route path="quality" element={<Quality />} />
    <Route path="disputes" element={<Disputes />} />
    <Route path="quote-approvals" element={<QuoteApprovals />} />
    <Route path="rate-cards" element={<RateCards />} />
    <Route path="pricing" element={<PricingCatalog />} />
    <Route path="payments" element={<Payments />} />
    <Route path="product-approvals" element={<ProductApprovals />} />
    <Route path="qr-stickers" element={<QrTags />} />
    <Route path="warranty-claims" element={<WarrantyClaims />} />
    <Route path="coupons" element={<Coupons />} />
    <Route path="refunds" element={<Refunds />} />
    <Route path="withdrawals" element={<Withdrawals />} />
    <Route path="wallets" element={<Wallets />} />
    <Route path="payouts" element={<Payouts />} />
    <Route path="settlements" element={<Settlements />} />
    <Route path="incentives" element={<Incentives />} />
    <Route path="mis" element={<Mis />} />
    <Route path="broadcast" element={<Broadcast />} />
    <Route path="settings" element={<Settings />} />
    <Route path="legal-pages" element={<LegalPages />} />
    <Route path="business-setup" element={<BusinessSetup />} />
    <Route path="customer-app" element={<CustomerApp />} />
    <Route path="developer" element={<DeveloperSettings />} />
  </Route>
);
