'use client';
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Award, Download, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { btnGhost, btnPrimary, card } from '@/components/ui';
import api, { downloadFile, errMsg, unwrap } from '@/lib/api';
import { fmtDate } from '@/lib/format';

export type Certificate = { id: string; code: string; courseId: string; courseTitle: string; completedAt: string; issuedAt: string; revokedAt?: string | null };

export const useMyCertificates = (enabled = true) =>
  useQuery({
    queryKey: ['my-certificates'],
    queryFn: async () => unwrap<Certificate[]>(await api.get('/learning/me/certificates')),
    enabled,
    staleTime: 0, // a course finished a moment ago must show its certificate
  });

const fileName = (c: Certificate) => `certificate-${c.code}.pdf`;

export function DownloadCertificateButton({ cert, primary }: { cert: Certificate; primary?: boolean }) {
  const [busy, setBusy] = useState(false);
  if (cert.revokedAt) {
    return <span className="inline-flex items-center rounded-full bg-red-50 px-2.5 py-1 text-xs font-semibold text-red-700">Certificate revoked</span>;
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

/** Dashboard section: every certificate the employee has earned. */
export function MyCertificates() {
  const q = useMyCertificates();
  const list = q.data ?? [];
  if (q.isLoading || list.length === 0) return null;
  return (
    <section className="mt-8">
      <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2"><Award className="w-5 h-5 text-amber-500" /> My certificates</h2>
      <div className={`${card} mt-3 divide-y divide-slate-100`}>
        {list.map((c) => (
          <div key={c.id} className="flex flex-wrap items-center gap-3 px-5 py-3">
            <div className="flex-1 min-w-[200px]">
              <p className="font-medium text-slate-900">{c.courseTitle}</p>
              <p className="text-xs text-slate-500">Completed {fmtDate(c.completedAt)} · ID <span className="font-mono">{c.code}</span></p>
              {c.revokedAt && <p className="text-xs text-red-600 mt-0.5">Revoked by your company on {fmtDate(c.revokedAt)}. Ask HR if you think this is a mistake.</p>}
            </div>
            <DownloadCertificateButton cert={c} />
          </div>
        ))}
      </div>
    </section>
  );
}
