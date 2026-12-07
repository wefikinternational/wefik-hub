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
      <div className={`${card} p-6`}>
        {q.isLoading ? (
          <div className="flex justify-center py-10"><Loader2 className="w-6 h-6 animate-spin text-slate-400" /></div>
        ) : q.isError ? (
          <p className="text-sm text-slate-600">Could not check the certificate right now. Please try again later.</p>
        ) : q.data?.valid ? (
          <>
            <div className="flex items-center gap-2 text-green-700"><BadgeCheck className="w-6 h-6" /><h1 className="text-xl font-bold">Valid certificate</h1></div>
            <dl className="mt-5 grid grid-cols-[auto,1fr] gap-x-6 gap-y-2 text-sm">
              <dt className="text-slate-500">Awarded to</dt><dd className="font-semibold text-slate-900">{q.data.employeeName}</dd>
              <dt className="text-slate-500">Course</dt><dd className="text-slate-900">{q.data.courseTitle}</dd>
              <dt className="text-slate-500">Issued by</dt><dd className="text-slate-900">{q.data.orgName}</dd>
              <dt className="text-slate-500">Completed on</dt><dd className="text-slate-900">{fmtDate(q.data.completedAt)}</dd>
              <dt className="text-slate-500">Certificate ID</dt><dd className="font-mono text-slate-900">{q.data.code}</dd>
            </dl>
          </>
        ) : q.data?.revoked ? (
          <>
            <div className="flex items-center gap-2 text-red-600"><XCircle className="w-6 h-6" /><h1 className="text-xl font-bold">Certificate revoked</h1></div>
            <p className="text-sm text-slate-600 mt-2">
              Certificate <span className="font-mono">{q.data.code}</span> was revoked by the issuing company on {fmtDate(q.data.revokedAt)} and is no longer valid.
            </p>
          </>
        ) : (
          <>
            <div className="flex items-center gap-2 text-red-600"><XCircle className="w-6 h-6" /><h1 className="text-xl font-bold">No certificate found</h1></div>
            <p className="text-sm text-slate-500 mt-2">No certificate has the ID <span className="font-mono">{raw}</span>. Check the ID and try again.</p>
            <VerifyForm initial={raw} />
          </>
        )}
      </div>
    </VerifyFrame>
  );
}
