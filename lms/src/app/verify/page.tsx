import { card } from '@/components/ui';
import VerifyFrame from './VerifyFrame';
import VerifyForm from './VerifyForm';

export const metadata = { title: 'Check a certificate · WEFIK Learning' };

export default function VerifyPage() {
  return (
    <VerifyFrame>
      <div className={`${card} p-6`}>
        <h1 className="text-xl font-bold text-slate-900">Check a certificate</h1>
        <p className="text-sm text-slate-500 mt-1">Enter the certificate ID printed at the bottom right of the certificate.</p>
        <VerifyForm />
      </div>
    </VerifyFrame>
  );
}
