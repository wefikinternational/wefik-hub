import { Eyebrow } from '@/components/ui';
import VerifyFrame from './VerifyFrame';
import VerifyForm from './VerifyForm';

export const metadata = { title: 'Check a certificate · WEFIK Learning' };

export default function VerifyPage() {
  return (
    <VerifyFrame>
      <Eyebrow>Certificate check</Eyebrow>
      <h1 className="mt-3 text-[34px] sm:text-[40px] leading-[1.08] font-light tracking-[-0.03em] text-fg">Is this certificate real?</h1>
      <p className="text-[15px] text-fg-muted mt-3">Enter the certificate ID printed at the bottom right of the certificate.</p>
      <div className="cf-frame bg-surface p-5 mt-8">
        <span className="cf-corner-b" aria-hidden />
        <VerifyForm />
      </div>
    </VerifyFrame>
  );
}
