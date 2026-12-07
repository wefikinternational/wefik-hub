'use client';
import { useParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import axios from 'axios';
import { BadgeCheck, Loader2, XCircle } from 'lucide-react';
import { Eyebrow } from '@/components/ui';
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
      <div className="cf-frame bg-surface">
        <span className="cf-corner-b" aria-hidden />
        {q.isLoading ? (
          <div className="flex justify-center py-10"><Loader2 className="w-6 h-6 animate-spin text-fg-subtle" /></div>
        ) : q.isError ? (
          <p className="text-sm text-fg-2 p-6">Could not check the certificate right now. Please try again later.</p>
        ) : q.data?.valid ? (
          <>
            <div className="p-6 sm:p-8 border-b border-line">
              <Eyebrow>Certificate check</Eyebrow>
              <div className="flex items-center gap-3 mt-4">
                <span className="w-10 h-10 rounded-full bg-green-50 text-green-700 flex items-center justify-center shrink-0"><BadgeCheck className="w-5 h-5" /></span>
                <h1 className="text-[28px] leading-tight font-light tracking-[-0.02em] text-fg">Valid certificate</h1>
              </div>
            </div>
            <dl className="divide-y divide-line text-sm">
              {[
                ['Awarded to', <span key="n" className="text-[17px] text-fg">{q.data.employeeName}</span>],
                ['Course', q.data.courseTitle],
                ['Issued by', q.data.orgName],
                ['Completed on', fmtDate(q.data.completedAt)],
                ['Certificate ID', <span key="c" className="font-mono">{q.data.code}</span>],
              ].map(([k, v]) => (
                <div key={k as string} className="grid grid-cols-[140px_1fr] gap-4 px-6 sm:px-8 py-3.5 items-baseline">
                  <dt className="eyebrow">{k}</dt><dd className="text-fg">{v}</dd>
                </div>
              ))}
            </dl>
          </>
        ) : q.data?.revoked ? (
          <div className="p-6 sm:p-8">
            <Eyebrow>Certificate check</Eyebrow>
            <div className="flex items-center gap-3 mt-4"><span className="w-10 h-10 rounded-full bg-red-50 text-red-600 flex items-center justify-center shrink-0"><XCircle className="w-5 h-5" /></span><h1 className="text-[28px] leading-tight font-light tracking-[-0.02em] text-fg">Certificate revoked</h1></div>
            <p className="text-sm text-fg-2 mt-4">
              Certificate <span className="font-mono">{q.data.code}</span> was revoked by the issuing company on {fmtDate(q.data.revokedAt)} and is no longer valid.
            </p>
          </div>
        ) : (
          <div className="p-6 sm:p-8">
            <Eyebrow>Certificate check</Eyebrow>
            <div className="flex items-center gap-3 mt-4"><span className="w-10 h-10 rounded-full bg-red-50 text-red-600 flex items-center justify-center shrink-0"><XCircle className="w-5 h-5" /></span><h1 className="text-[28px] leading-tight font-light tracking-[-0.02em] text-fg">No certificate found</h1></div>
            <p className="text-sm text-fg-muted mt-4 mb-5">No certificate has the ID <span className="font-mono">{raw}</span>. Check the ID and try again.</p>
            <VerifyForm initial={raw} />
          </div>
        )}
      </div>
    </VerifyFrame>
  );
}
