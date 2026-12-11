import { useNavigate } from 'react-router-dom';
import { ChevronLeft } from 'lucide-react';
import { Sections } from '@/modules/public/PublicPages';
import { ContentBody, useContentPage } from '@/modules/public/contentPage';

export default function Privacy() {
  const state = useContentPage('privacy-customer');
  const nav = useNavigate();

  const handleBack = () => {
    if (window.history.length > 1) nav(-1);
    else nav('/customer/login');
  };

  return (
    <div className="w-full max-w-full overflow-hidden space-y-4">
      {/* Header */}
      <div className="flex items-center gap-2.5 border-b border-[#e2e8f0] pb-3">
        <button
          type="button"
          onClick={handleBack}
          className="flex h-9 w-9 items-center justify-center rounded-xl bg-white border border-[#e2e8f0] text-[#5d667a] hover:bg-[#f8fafc] transition"
          aria-label="Back"
        >
          <ChevronLeft className="h-5 w-5" />
        </button>
        <div>
          <h1 className="text-[20px] font-bold tracking-tight text-[#0b1324]">Privacy Policy</h1>
          <p className="text-[12px] text-[#5d667a]">{state.subtitle || 'How we collect, use and protect your data'}</p>
        </div>
      </div>

      <ContentBody state={state} Sections={Sections} />
    </div>
  );
}
