import { Link, Navigate, useParams } from 'react-router-dom';
import { Ban, Lock, QrCode, SearchX } from 'lucide-react';
import { Panel, Screen, primaryBtn } from '@/shared/components/Mobile';
import { useApi } from '@/shared/lib/useApi';

const MESSAGES = {
  unregistered: [QrCode, 'Not registered yet', 'This product has not been registered. Ask your service engineer to scan the sticker and register it on your number.'],
  disabled: [Ban, 'Sticker no longer valid', 'This QR sticker was replaced. Ask your service engineer for a new one.'],
  invalid: [SearchX, 'Unknown QR code', 'This QR code does not belong to one of our products.'],
};

/** Where a scanned sticker lands after login: straight to the product for the owner / shared numbers. */
export default function ScanOpen() {
  const { code } = useParams();
  const { data, loading, error } = useApi(`/qr/open/${code}`);

  if (data?.status === 'ok') return <Navigate to={`/customer/product-passport/${data.passportId}`} replace />;
  const [Icon, title, text] = data?.status === 'denied'
    ? [Lock, 'No access to this product', `It is registered to another mobile number (${data.owner}). Ask the owner to add your number from their app, then scan again.`]
    : MESSAGES[data?.status] || [SearchX, 'Could not open this QR', error];

  return (
    <Screen back="/customer/home" title="Scanned product">
      {loading ? (
        <div className="h-40 animate-pulse rounded-[18px] bg-[#e8eef8]" />
      ) : (
        <Panel className="space-y-3 py-6 text-center">
          <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#eef4ff] text-[#1456d8]"><Icon className="h-6 w-6" /></span>
          <p className="text-[16px] font-bold text-[#0b1324]">{title}</p>
          <p className="text-[13px] text-[#5d667a]">{text}</p>
          <p className="font-mono text-[12px] tracking-wider text-[#8a93a5]">{code}</p>
          <Link to="/customer/product-passport" className={primaryBtn}>Go to my products</Link>
        </Panel>
      )}
    </Screen>
  );
}
