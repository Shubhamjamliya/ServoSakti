import { Navigate, Route, Routes, useParams } from 'react-router-dom';
import Login from './modules/auth/pages/Login.jsx';
import { AUTH_ROLES } from './shared/constants/authRoles.js';
import { oemRoutes } from './modules/oem/routes.jsx';
import { vendorRoutes } from './modules/vendor/routes.jsx';
import { adminRoutes } from './modules/admin/routes.jsx';
import { engineerRoutes } from './modules/engineer/routes.jsx';
import { customerRoutes } from './modules/customer/routes.jsx';
import { DeleteAccount, EngineerPrivacy, EngineerSupport, EngineerTerms } from './modules/public/PublicPages.jsx';
import About from './modules/public/AboutPage.jsx';

/**
 * QR sticker link (<site>/p/<code>) read by a phone camera / Google Lens: always the customer side (login first if
 * needed). Engineers scan from the scanner inside their app, which reads the code straight from the link.
 */
function QrEntry() {
  const { code } = useParams();
  return <Navigate to={`/customer/scan/${code}`} replace />;
}

export default function App() {
  return (
    <Routes>
      {Object.entries(AUTH_ROLES).map(([portal, r]) => (
        <Route key={portal} path={`${r.base}/login`} element={<Login portal={portal} />} />
      ))}
      {/* public pages for the store listings (no login) */}
      <Route path="/engineer/terms" element={<EngineerTerms />} />
      <Route path="/engineer/privacy" element={<EngineerPrivacy />} />
      <Route path="/engineer/support" element={<EngineerSupport />} />
      <Route path="/delete-account/:app" element={<DeleteAccount />} />
      <Route path="/about" element={<About />} />
      <Route path="/about/:app" element={<About />} />
      {oemRoutes}
      {vendorRoutes}
      {adminRoutes}
      {engineerRoutes}
      {customerRoutes}
      <Route path="/p/:code" element={<QrEntry />} />
      <Route path="/" element={<Navigate to="/customer" replace />} />
      <Route path="*" element={<div className="grid min-h-screen place-items-center text-sm text-neutral-500">Page not found</div>} />
    </Routes>
  );
}
