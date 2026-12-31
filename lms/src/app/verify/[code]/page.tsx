'use client';
import { useParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import axios from 'axios';
import { BadgeCheck, Loader2, XCircle } from 'lucide-react';
import { card } from '@/components/ui';
import { unwrap } from '@/lib/api';
import { fmtDate } from '@/lib/format';
import VerifyFrame from '../VerifyFrame';
import VerifyForm from '../VerifyForm';

type Result = { valid: boolean; revoked?: boolean; revokedAt?: string; code?: string; employeeName?: string; courseTitle?: string; orgName?: string; completedAt?: string; issuedAt?: string };

export default function VerifyResultPage() {
  const { code } = useParams<{ code: string }>();
  const raw = decodeURIComponent(code ?? '');
  // Plain axios: this page is public and must never send a stored token.
  const q = useQuery({
    queryKey: ['verify', raw],
    queryFn: async () => unwrap<Result>(await axios.get(`/api/v1/learning/verify/${encodeURIComponent(raw)}`)),
    retry: false,
  });

  return (
    <VerifyFrame>
      <div className={`${card} overflow-hidden`}>
        {q.isLoading ? (
          <div className="flex justify-center py-10"><Loader2 className="w-6 h-6 animate-spin text-fg-subtle" /></div>
        ) : q.isError ? (
          <p className="text-[15px] text-fg-2 p-6">Could not check the certificate right now. Please try again later.</p>
        ) : q.data?.valid ? (
          <>
            <div className="p-6 sm:p-8 border-b border-line">
              <div className="flex items-center gap-3">
                <span className="w-10 h-10 rounded-full area area-learning flex items-center justify-center shrink-0"><BadgeCheck className="w-5 h-5" /></span>
                <h1 className="text-[28px] leading-tight font-semibold tracking-[-0.02em] text-fg">Valid certificate</h1>
              </div>
            </div>
            <dl className="divide-y divide-line text-[15px]">
              {[
                ['Awarded to', <span key="n" className="text-[17px] text-fg">{q.data.employeeName}</span>],
                ['Course', q.data.courseTitle],
                ['Issued by', q.data.orgName],
                ['Completed on', fmtDate(q.data.completedAt)],
                ['Certificate ID', <span key="c" className="tabular-nums">{q.data.code}</span>],
              ].map(([k, v]) => (
                <div key={k as string} className="grid grid-cols-[140px_1fr] gap-4 px-6 sm:px-8 py-3.5 items-baseline">
                  <dt className="text-fg-muted">{k}</dt><dd className="text-fg">{v}</dd>
                </div>
              ))}
            </dl>
          </>
        ) : q.data?.revoked ? (
          <div className="p-6 sm:p-8">
            <div className="flex items-center gap-3"><span className="w-10 h-10 rounded-full bg-red-50 text-red-600 flex items-center justify-center shrink-0"><XCircle className="w-5 h-5" /></span><h1 className="text-[28px] leading-tight font-semibold tracking-[-0.02em] text-fg">Certificate cancelled</h1></div>
            <p className="text-[15px] text-fg-2 mt-4">
              Certificate <span className="tabular-nums">{q.data.code}</span> was cancelled by the issuing company on {fmtDate(q.data.revokedAt)} and is no longer valid.
            </p>
          </div>
        ) : (
          <div className="p-6 sm:p-8">
            <div className="flex items-center gap-3"><span className="w-10 h-10 rounded-full bg-red-50 text-red-600 flex items-center justify-center shrink-0"><XCircle className="w-5 h-5" /></span><h1 className="text-[28px] leading-tight font-semibold tracking-[-0.02em] text-fg">No certificate found</h1></div>
            <p className="text-[15px] text-fg-muted mt-4 mb-5">No certificate has the ID <span className="tabular-nums">{raw}</span>. Check the ID and try again.</p>
            <VerifyForm initial={raw} />
          </div>
        )}
      </div>
    </VerifyFrame>
  );
}
