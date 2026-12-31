'use client';
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Award, Download, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { btnGhost, btnPrimary } from '@/components/ui';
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
    return <span className="inline-flex items-center rounded-full bg-red-50 px-2.5 py-1 text-xs font-medium text-red-700">Certificate revoked</span>;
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
    <section className="mt-10">
      <h2 className="eyebrow flex items-center gap-2"><span className="w-1.5 h-1.5 bg-brand-500" />My certificates</h2>
      <div className="cf-frame bg-surface mt-4 divide-y divide-line">
        <span className="cf-corner-b" aria-hidden />
        {list.map((c) => (
          <div key={c.id} className="flex flex-wrap items-center gap-4 px-5 py-4">
            <span className="w-9 h-9 rounded-full border border-line flex items-center justify-center text-brand-500 shrink-0"><Award className="w-4 h-4" /></span>
            <div className="flex-1 min-w-[200px]">
              <p className="text-[15px] text-fg">{c.courseTitle}</p>
              <p className="text-xs text-fg-muted">Completed {fmtDate(c.completedAt)} · {c.number ? 'Number' : 'ID'} <span className="font-mono">{c.number ?? c.code}</span></p>
              {c.number && c.verifyCode && !c.revokedAt && (
                <p className="text-xs text-fg-muted mt-0.5">Security code <span className="font-mono">{c.verifyCode.slice(0, 3)}-{c.verifyCode.slice(3)}</span> · <a className="underline" target="_blank" rel="noopener noreferrer" href={`https://www.wefik.in/verify?n=${c.number}&c=${c.verifyCode}`}>Verify</a></p>
              )}
              {c.revokedAt && <p className="text-xs text-red-600 mt-0.5">Revoked by your company on {fmtDate(c.revokedAt)}. Ask HR if you think this is a mistake.</p>}
            </div>
            <DownloadCertificateButton cert={c} />
          </div>
        ))}
      </div>
    </section>
  );
}
