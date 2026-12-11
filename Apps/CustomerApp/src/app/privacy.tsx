import { useContentPage } from '@aftenza/shared/components/contentPage';
import { Button, ErrorNote, Skeleton } from '@aftenza/shared/ui';
import { InfoPage, InfoSections } from '@/components/InfoPage';

/** Privacy policy, edited by the admin (Admin → Legal Pages) and loaded live. */
export default function Privacy() {
  const { page, sections, subtitle, loading, error, reload } = useContentPage('privacy-customer');
  return (
    <InfoPage title={page?.title || 'Privacy Policy'} subtitle={subtitle || 'How we collect, use and protect your data'}>
      {loading && !page ? <><Skeleton className="h-32" /><Skeleton className="h-32" /></> : null}
      {error ? <><ErrorNote>{error}</ErrorNote><Button variant="secondary" onPress={reload}>Try again</Button></> : null}
      {page ? <InfoSections sections={sections} /> : null}
    </InfoPage>
  );
}
