import { PageTitle, card } from '@/components/ui';
import VerifyFrame from './VerifyFrame';
import VerifyForm from './VerifyForm';

export const metadata = { title: 'Check a certificate · WEFIK Learning' };

export default function VerifyPage() {
  return (
    <VerifyFrame>
      <PageTitle title="Is this certificate real?" subtitle="Enter the certificate ID printed on it." />
      <div className={`${card} mt-8 p-5 sm:p-7`}><VerifyForm /></div>
      <p className="mt-4 px-1 text-[14px] text-fg-muted">A number that starts with WFK-CRS is checked at <a className="font-medium text-brand-600 underline underline-offset-2" href="https://www.wefik.in/verify">wefik.in/verify</a>.</p>
    </VerifyFrame>
  );
}
