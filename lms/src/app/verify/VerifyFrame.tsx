import Link from 'next/link';
import { GraduationCap } from 'lucide-react';

/** Public frame (no sign-in): used by the certificate check pages. */
export default function VerifyFrame({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen flex flex-col items-center px-4 py-12">
      <Link href="/verify" className="flex items-center gap-2 font-bold text-slate-900">
        <span className="w-8 h-8 rounded-lg bg-brand-600 text-white flex items-center justify-center"><GraduationCap className="w-4.5 h-4.5" /></span>
        WEFIK Learning
      </Link>
      <div className="w-full max-w-lg mt-8">{children}</div>
    </div>
  );
}
