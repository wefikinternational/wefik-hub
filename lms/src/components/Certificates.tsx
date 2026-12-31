'use client';
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Award, Download, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { btnGhost, btnPrimary, card, heading } from '@/components/ui';
import api, { downloadFile, errMsg, unwrap } from '@/lib/api';
import { fmtDate } from '@/lib/format';

export type Certificate = { id: string; code: string; number?: string | null; verifyCode?: string | null; courseId: string; courseTitle: string; completedAt: string; issuedAt: string; revokedAt?: string | null };

export const useMyCertificates = (enabled = true) =>
  useQuery({
    queryKey: ['my-certificates'],
    queryFn: async () => unwrap<Certificate[]>(await api.get('/learning/me/certificates')),
    enabled,
    staleTime: 0, // a course finished a moment ago must show its certificate
  });

const fileName = (c: Certificate) => `certificate-${c.number ?? c.code}.pdf`;

export function DownloadCertificateButton({ cert, primary }: { cert: Certificate; primary?: boolean }) {
  const [busy, setBusy] = useState(false);
  if (cert.revokedAt) {
    return <span className="inline-flex h-7 items-center rounded-full bg-red-50 px-3 text-[13px] font-medium text-red-700">Cancelled</span>;
  }
  const go = async () => {
    setBusy(true);
    try { await downloadFile(`/learning/me/certificates/${cert.id}/pdf`, fileName(cert)); }
    catch (e) { toast.error(errMsg(e, 'Could not download the certificate')); }
    finally { setBusy(false); }
  };
  return (
    <button onClick={go} disabled={busy} className={primary ? btnPrimary : btnGhost}>
      {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />} Certificate
    </button>
  );
}

/** Every certificate the employee has earned. */
export function CertificateList() {
  const q = useMyCertificates();
  const list = q.data ?? [];
  if (q.isLoading) return <div className="flex justify-center py-16"><Loader2 className="h-6 w-6 animate-spin text-fg-subtle" aria-label="Loading" /></div>;
  if (!list.length) return <div className={`${card} px-6 py-16 text-center`}><p className={heading}>No certificates yet</p><p className="mx-auto mt-2 max-w-[44ch] text-[16px] text-fg-muted">Finish a course and its certificate appears here by itself.</p></div>;
  return (
    <ul className={`${card} divide-y divide-line px-5 sm:px-8`}>
      {list.map((c) => (
        <li key={c.id} className="flex flex-wrap items-center gap-x-5 gap-y-4 py-5">
          <span className="area-learning area grid h-12 w-12 shrink-0 place-items-center rounded-full"><Award className="h-6 w-6" strokeWidth={1.7} /></span>
          <div className="min-w-[200px] flex-1">
            <p className="text-[17px] font-semibold tracking-[-0.01em] text-fg">{c.courseTitle}</p>
            <p className="mt-0.5 text-[14px] text-fg-muted">Finished {fmtDate(c.completedAt)}</p>
            <p className="text-[14px] text-fg-muted">{c.number ?? c.code}
              {c.number && c.verifyCode && !c.revokedAt && <>, security code {c.verifyCode.slice(0, 3)}-{c.verifyCode.slice(3)}. <a className="font-medium text-brand-600 underline underline-offset-2" target="_blank" rel="noopener noreferrer" href={`https://www.wefik.in/verify?n=${c.number}&c=${c.verifyCode}`}>Check it</a></>}
            </p>
            {c.revokedAt && <p className="mt-0.5 text-[14px] text-red-600">Cancelled by your company on {fmtDate(c.revokedAt)}. Ask HR if you think this is a mistake.</p>}
          </div>
          <DownloadCertificateButton cert={c} />
        </li>
      ))}
    </ul>
  );
}

/** Home page section, only when there is something in it. */
export function MyCertificates() {
  const q = useMyCertificates();
  if (!q.data?.length) return null;
  return <section className="mt-14"><h2 className={`${heading} mb-5`}>Certificates</h2><CertificateList /></section>;
}
