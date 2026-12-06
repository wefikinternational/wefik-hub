'use client';
import { useEffect, useRef, useState } from 'react';
import { GraduationCap, Loader2 } from 'lucide-react';
import Topbar from '@/components/layout/Topbar';
import api from '@/lib/api';
import { errMsg, unwrap } from '@/components/learning/shared';

/**
 * "My Learning": opens lms.wefik.in without a second login.
 * The API issues a single-use 60-second code; it travels in the URL *fragment*
 * (never sent to servers or in Referer) and the LMS swaps it for its own tokens.
 */
export default function OpenLmsPage() {
  const [error, setError] = useState<string | null>(null);
  const [lmsUrl, setLmsUrl] = useState<string | null>(null);
  const started = useRef(false);

  const go = async () => {
    setError(null);
    try {
      const r = unwrap(await api.post('/auth/lms-code'));
      setLmsUrl(r.lmsUrl);
      window.location.assign(`${r.lmsUrl}/handoff#code=${encodeURIComponent(r.code)}`);
    } catch (e) {
      setError(errMsg(e, 'Could not open Learning'));
    }
  };

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    go();
  }, []);

  return (
    <div>
      <Topbar title="My Learning" breadcrumb={['Learning', 'My Learning']} />
      <div className="flex flex-col items-center justify-center py-24 text-center px-6">
        <div className="w-14 h-14 rounded-2xl bg-brand-50 flex items-center justify-center mb-4">
          <GraduationCap className="w-7 h-7 text-brand-600" />
        </div>
        {error ? (
          <>
            <p className="font-semibold text-gray-800">{error}</p>
            <button className="mt-4 px-4 py-2 rounded-md bg-brand-600 text-white text-sm font-semibold" onClick={go}>Try again</button>
          </>
        ) : (
          <>
            <p className="font-semibold text-gray-800 flex items-center gap-2"><Loader2 className="w-4 h-4 animate-spin" /> Opening WEFIK Learning…</p>
            {lmsUrl && <p className="text-xs text-gray-400 mt-2">If nothing happens, open <a className="text-brand-600 underline" href={lmsUrl}>{lmsUrl}</a> and sign in.</p>}
          </>
        )}
      </div>
    </div>
  );
}
